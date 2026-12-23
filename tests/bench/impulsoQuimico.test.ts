import { describe, expect, it } from 'vitest';
import { Simulator } from '../../src/engine/simulator';
import { GasExchange } from '../../src/engine/gasExchange';
import { REFERENCE_PROFILE, defaultInit } from '../../src/profiles';
import type { EffortParams, PatientParams, VcSettings } from '../../src/domain/types';

/**
 * BM-IQ · banco previo, AISLADO del motor: ¿un controlador químico sencillo que acople la amplitud de la Pmus a la PaCO₂
 * del modelo es estable y hace lo que se espera de la sobreasistencia y la infraasistencia?
 *
 * El motor (0.9.4) tiene un esfuerzo de amplitud fija: en CPAP/PS con Pmus 8 a 15/min, subir el soporte de 5 a 20 lleva
 * la PaCO₂ de equilibrio de 48 a 16 mmHg sin que el esfuerzo baje. Aquí el banco mueve la amplitud desde fuera, entre
 * un esfuerzo y el siguiente, con la gasometría del modelo tal como está:
 *
 *   PaCO₂ vista = PaCO₂ arterial del modelo retrasada `retardoS` (pulmón → quimiorreceptor) y filtrada con `tauS`
 *   factor      = 1 + (PaCO₂ vista − PaCO₂ eupneica) / brecha,   acotado a [0, factorMax]
 *   Pmus        = amplitud eupneica · factor, fijada al empezar cada esfuerzo; frecuencia neural fija
 *
 * Es la recta de respuesta al CO₂ con su corte en el umbral apneico (PaCO₂ eupneica − brecha): bajo el umbral no hay
 * esfuerzo. Respirando sin ayuda, la ventilación es proporcional a la Pmus, así que la pendiente es V̇E eupneica /
 * brecha. Fuentes (resúmenes de PubMed leídos el 10-12-2026):
 * - Umbral apneico 3–6 Torr bajo la PETCO₂ del sueño NREM (Skatrud y Dempsey 1983, PMID 6415011), 1,5–5,8 Torr bajo la
 *   eupneica con PS durante el sueño (Meza 1998, PMID 9804601); −5 mmHg en perros dormidos (Nakayama 2002, PMID
 *   11991874). Brecha por omisión 6 mmHg: el borde alto de esos rangos (P, por la estabilidad: ver abajo).
 * - Pendiente hipercápnica en sanos despiertos, S 2,69 ± 0,19 (media ± EEM; Hirshman 1975, PMID 1141125; las unidades no
 *   están en el resumen). Con V̇E ≈ 7,5 L/min y brecha 6 la del banco es ≈ 1,2 L/min/mmHg: la parte baja del rango, como
 *   se espera en sedados (P).
 * - Retardo pulmón-quimiorreceptor y ganancia del controlador: la estabilidad cae al alargar el retardo y subir la
 *   sensibilidad, mejora con depósitos pulmonares grandes y depende poco de los tisulares (Khoo 1982, PMID 7129986). El
 *   valor de 6 s es P (el resumen no da cifras), igual que τ 20 s, entre la respuesta rápida periférica y la lenta central.
 * - Sobreasistencia: con PS durante el sueño, 11 de 12 sanos hicieron respiración periódica con apneas centrales (Meza
 *   1998); en críticos, la PS produjo apneas centrales en 6 de 11 por la hipocapnia, sin frecuencia de respaldo
 *   (Parthasarathy y Tobin 2002, PMID 12406837). Bajar la PS de 20 a 13 no cambió el esfuerzo ni la PaCO₂ y acabó con los
 *   esfuerzos inefectivos (Thille 2008, PMID 18437356).
 *
 * Lo que el banco encontró, y que pasa al motor si se implementa:
 * - Con brecha 6 (y retardo 6, τ 5–120 s) la zona rítmica (PS 5–10, A/C VC) no oscila. Con brecha 3–4, o retardo 15 s,
 *   aparece respiración periódica ya con PS 5–10. Con los depósitos de CO₂ de un adulto real (aceleración 1) la brecha 4
 *   es estable: la oscilación la pone la aceleración docente de la cinética del CO₂ (ACELERACION_TEJIDOS 20), que
 *   achica el depósito lento y agranda la ganancia de la planta en la banda de la respiración periódica.
 * - Sobreasistencia (PS ≥ 12 en este paciente): el esfuerzo cae hacia el umbral, aparecen apneas y, si llegan al tiempo
 *   de apnea, el respaldo A/C PC del equipo; en el respaldo el patrón queda estable con esfuerzos débiles. Si las apneas
 *   no llegan al tiempo de apnea (PS 12 con 30 s), queda una respiración periódica sostenida: la de Meza, fisiológica, no
 *   una inestabilidad del controlador en la zona rítmica.
 */

interface ParamsQuimio {
  /** PaCO₂ a la que el esfuerzo vale la amplitud programada (mmHg). */
  eupneaMmHg: number;
  /** Distancia del umbral apneico bajo la eupneica (mmHg); fija también la pendiente. */
  brechaMmHg: number;
  retardoS: number;
  tauS: number;
  factorMax: number;
}
const QUIMIO: ParamsQuimio = { eupneaMmHg: 40, brechaMmHg: 6, retardoS: 6, tauS: 20, factorMax: 3 };

class Quimiorreflejo {
  private cola: number[] = [];
  private vista: number;
  constructor(
    readonly p: ParamsQuimio,
    private readonly dtS: number,
  ) {
    this.vista = p.eupneaMmHg; // parte de la eupnea: el primer esfuerzo vale la amplitud programada
  }
  paso(paco2: number): void {
    this.cola.push(paco2);
    const n = Math.round(this.p.retardoS / this.dtS);
    const retrasada = this.cola.length > n ? this.cola.shift()! : this.cola[0]!;
    this.vista += (retrasada - this.vista) * (1 - Math.exp(-this.dtS / this.p.tauS));
  }
  factor(): number {
    return Math.max(0, Math.min(this.p.factorMax, 1 + (this.vista - this.p.eupneaMmHg) / this.p.brechaMmHg));
  }
}

/** Paciente de mecánica normal (la de SC-19) con un esfuerzo periódico sin variabilidad: los recuentos son exactos. */
const SANO: PatientParams = { crs: 0.05, rInsp: 10, rExp: 10, r2: 0, p0: 0 };
const FR_NEURAL = 15;
const FASE_S = 0.5;
const A0 = 8;
// Isométrico: este banco fijó los parámetros del controlador con un músculo que no perdía fuerza (hasta el motor 0.9.7) y
// es su registro. Es el caso menos estable: con la fuerza-velocidad (E-148) el esfuerzo pesa menos en el volumen y el lazo
// oscila menos. El lazo con el músculo de hoy lo prueban IQ-03 (tests/unit/impulsoQuimico.test.ts) y CC-11.
const esfuerzo = (amplitude: number): EffortParams => ({
  enabled: true,
  amplitude,
  ratePerMin: FR_NEURAL,
  tiS: 0.8,
  phaseS: FASE_S,
  shape: 'riseRelax',
  isometrico: true,
});
const PS = (psupport: number, apneaTimeS = 20): Partial<VcSettings> => ({
  mode: 'CPAP_PS',
  psupport,
  expTriggerPct: 0.25,
  riseMs: 100,
  peep: 5,
  pmax: 40,
  flowTrigger: 2 / 60,
  biasFlow: 4 / 60,
  minRate: 'off',
  apneaTimeS,
  backupPinsp: 12,
  backupTinspS: 1,
});
const VC: Partial<VcSettings> = { mode: 'AC_VC', vt: 0.5, rr: 12, ie: 1 / 2, peep: 5, flowTrigger: 2 / 60 };
const PC: Partial<VcSettings> = { mode: 'AC_PC', pinsp: 12, rr: 12, ie: 1 / 2, peep: 5, flowTrigger: 2 / 60 };

interface Resultado {
  paco2: number;
  paco2Min: number;
  paco2Max: number;
  amp: number;
  ampMin: number;
  ampMax: number;
  vtMl: number;
  frVent: number;
  esfuerzos: number;
  inefectivos: number;
  /** Segundos tras el cambio a los que entró el respaldo, o null. */
  respaldoS: number | null;
  breaths: Simulator['breaths'];
}

/**
 * Protocolo: el paciente respira `previoS` con PS 8 (con el controlador, cerca de su eupnea); al confirmar el modo con
 * la programación de prueba (lo que también termina un respaldo) se miden los últimos `postS`/2 de `postS`.
 */
function correr(
  prog: Partial<VcSettings>,
  quimio: ParamsQuimio | null,
  o: { aceleracion?: number; previoS?: number; postS?: number } = {},
): Resultado {
  const previoS = o.previoS ?? 300,
    postS = o.postS ?? 600;
  const base = defaultInit({});
  const sim = new Simulator(
    defaultInit({
      patient: { ...SANO },
      effort: esfuerzo(A0),
      sensors: { fio2TauS: 6, fio2Bias: 0, flowNoiseFraction: 0 },
      settings: { ...base.settings, ...PS(8) },
    }),
    REFERENCE_PROFILE,
  );
  if (o.aceleracion !== undefined) (sim as unknown as { gas: GasExchange }).gas = new GasExchange('equilibrium', o.aceleracion);
  const dt = sim.clock.dtMs / 1000;
  const q = quimio ? new Quimiorreflejo(quimio, dt) : null;
  const desdeS = previoS + postS / 2,
    finS = previoS + postS;
  const paco2: number[] = [];
  const inicios: { t: number; a: number }[] = [];
  let respaldoS: number | null = null;
  let k = -1;
  const n = Math.round(finS / dt);
  for (let i = 0; i < n; i++) {
    if (i === Math.round(previoS / dt)) sim.command({ type: 'confirmSettings', changes: prog });
    sim.step();
    const t = sim.simTimeMs / 1000;
    // La amplitud sólo cambia entre esfuerzos (Pmus 0): cada esfuerzo lleva la del instante en que empieza.
    if (q) {
      q.paso(sim.gas.paco2);
      if (sim.effort.pmusAt(t) === 0) sim.effort.params.amplitude = A0 * q.factor();
    }
    if (t > previoS && respaldoS === null && sim.controller.respaldoActivo) respaldoS = t - previoS;
    if (t > desdeS && i % Math.round(1 / dt) === 0) paco2.push(sim.gas.paco2);
    const kk = Math.floor((t - FASE_S) / (60 / FR_NEURAL));
    if (kk !== k && t > FASE_S) {
      k = kk;
      const tInicio = FASE_S + (kk * 60) / FR_NEURAL;
      // La respiración sólo se registra al terminar: el último esfuerzo cuenta si cabe entero antes del final.
      if (tInicio > desdeS && tInicio + 60 / FR_NEURAL < finS) inicios.push({ t: tInicio, a: sim.effort.params.amplitude });
    }
  }
  const br = sim.breaths.filter((b) => b.startSimTimeMs >= desdeS * 1000);
  const disparadas = br.filter((b) => b.type === 'spontaneous' || b.type === 'assisted').map((b) => b.startSimTimeMs / 1000);
  // Un esfuerzo cuenta desde 0,5 cmH₂O (el umbral de la lectura en vivo); es efectivo si dispara en su primer segundo.
  const reales = inicios.filter((e) => e.a >= 0.5);
  const inefectivos = reales.filter((e) => !disparadas.some((t) => t >= e.t && t <= e.t + 1)).length;
  const media = (a: number[]): number => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
  const amps = inicios.map((e) => e.a);
  return {
    paco2: media(paco2),
    paco2Min: Math.min(...paco2),
    paco2Max: Math.max(...paco2),
    amp: media(amps),
    ampMin: Math.min(...amps),
    ampMax: Math.max(...amps),
    vtMl: media(br.map((b) => b.vtExp)) * 1000,
    frVent: br.length / (postS / 2 / 60),
    esfuerzos: reales.length,
    inefectivos,
    respaldoS,
    breaths: sim.breaths,
  };
}
/** La tabla del banco sólo se imprime a petición: `BANCO_TABLA=1 npx vitest run tests/bench/impulsoQuimico.test.ts`. */
const imprimir = (linea: string): void => {
  if (process.env.BANCO_TABLA) console.warn(linea);
};
const pp = (r: Resultado): number => r.paco2Max - r.paco2Min;
const fila = (nombre: string, r: Resultado): string =>
  `${nombre.padEnd(22)} PaCO₂ ${r.paco2.toFixed(1)} [${r.paco2Min.toFixed(1)}–${r.paco2Max.toFixed(1)}]  ` +
  `Pmus ${r.amp.toFixed(1)} [${r.ampMin.toFixed(1)}–${r.ampMax.toFixed(1)}]  VT ${r.vtMl.toFixed(0)}  ` +
  `FR vent ${r.frVent.toFixed(1)}  inefectivos ${r.inefectivos}/${r.esfuerzos}  respaldo ${r.respaldoS === null ? '—' : `${r.respaldoS.toFixed(0)} s`}`;

describe('BM-IQ · impulso químico (banco aislado del motor)', () => {
  const sin = new Map<string, Resultado>(),
    con = new Map<string, Resultado>();
  const casos: [string, Partial<VcSettings>][] = [
    ['PS 5', PS(5)],
    ['PS 8', PS(8)],
    ['PS 10', PS(10)],
    ['PS 12', PS(12)],
    ['PS 15', PS(15)],
    ['PS 20', PS(20)],
    ['A/C VC 500 × 12', VC],
    ['A/C PC 12 × 12', PC],
  ];
  for (const [nombre, prog] of casos) {
    sin.set(nombre, correr(prog, null));
    con.set(nombre, correr(prog, QUIMIO));
  }

  it('tabla: antes (amplitud fija) y después (controlador químico)', () => {
    for (const [nombre] of casos) {
      imprimir(fila(`${nombre} antes`, sin.get(nombre)!));
      imprimir(fila(`${nombre} después`, con.get(nombre)!));
    }
    expect(sin.size).toBe(casos.length);
  });

  it('apagado: el banco sin controlador es el motor de hoy, respiración a respiración', () => {
    const base = defaultInit({});
    const sim = new Simulator(
      defaultInit({
        patient: { ...SANO },
        effort: esfuerzo(A0),
        sensors: { fio2TauS: 6, fio2Bias: 0, flowNoiseFraction: 0 },
        settings: { ...base.settings, ...PS(8) },
      }),
      REFERENCE_PROFILE,
    );
    sim.run(300_000);
    sim.command({ type: 'confirmSettings', changes: PS(15) });
    sim.run(600_000);
    expect(sin.get('PS 15')!.breaths).toEqual(sim.breaths);
  });

  it('zona rítmica estable: PS 5, 8 y 10 y A/C VC sin oscilación sostenida ni apnea', () => {
    for (const nombre of ['PS 5', 'PS 8', 'PS 10', 'A/C VC 500 × 12']) {
      const r = con.get(nombre)!;
      expect(pp(r), nombre).toBeLessThan(2);
      expect(r.ampMax - r.ampMin, nombre).toBeLessThan(0.25 * r.amp);
      expect(r.respaldoS, nombre).toBeNull();
      expect(r.inefectivos, nombre).toBe(0);
    }
  });

  it('infraasistencia (PS 5): el esfuerzo sube y la PaCO₂ sube mucho menos que con amplitud fija', () => {
    const a = sin.get('PS 5')!,
      d = con.get('PS 5')!;
    expect(a.paco2).toBeGreaterThan(47); // amplitud fija: 48
    expect(d.paco2).toBeLessThan(42.5); // con el controlador: ≈ 41
    expect(d.amp).toBeGreaterThan(1.1 * A0);
  });

  it('sobreasistencia (PS 15 y 20): la PaCO₂ baja poco, el esfuerzo cae y la apnea lleva al respaldo, estable', () => {
    for (const nombre of ['PS 15', 'PS 20']) {
      const a = sin.get(nombre)!,
        d = con.get(nombre)!;
      expect(a.paco2, nombre).toBeLessThan(21); // amplitud fija: 20 y 16
      expect(d.paco2, nombre).toBeGreaterThan(34); // umbral apneico: 34
      expect(d.amp, nombre).toBeLessThan(0.3 * A0);
      expect(d.respaldoS, nombre).not.toBeNull();
      expect(pp(d), nombre).toBeLessThan(4);
    }
  });

  it('A/C PC por encima de lo que pide: esfuerzos débiles, parte inefectivos, sin respiración periódica', () => {
    const d = con.get('A/C PC 12 × 12')!;
    expect(sin.get('A/C PC 12 × 12')!.paco2).toBeLessThan(25);
    expect(d.paco2).toBeGreaterThan(34);
    expect(d.amp).toBeLessThan(0.3 * A0);
    expect(d.inefectivos).toBeGreaterThan(5);
    expect(pp(d)).toBeLessThan(4);
  });

  // Con 30 s de apnea (motor 0.9.5) no llegaba al respaldo; con el disparo de 65 ms (E-146) una de las pausas llega a los
  // 30 s a los 511 s. Con 45 s el vaivén se sostiene: es el mismo fenómeno, con el equipo esperando más.
  it('respiración periódica de la sobreasistencia: PS 12 con tiempo de apnea 45 s (Meza 1998), sin respaldo', () => {
    const r = correr(PS(12, 45), QUIMIO);
    imprimir(fila('PS 12 apnea 45 s', r));
    expect(r.respaldoS).toBeNull();
    expect(pp(r)).toBeGreaterThan(8);
    expect(r.ampMin).toBe(0);
  });

  it('límites: brecha 4 o retardo 15 s oscilan ya en la zona rítmica; con los depósitos reales la brecha 4 no', () => {
    const brecha4 = correr(PS(5), { ...QUIMIO, brechaMmHg: 4 });
    const retardo15 = correr(PS(8), { ...QUIMIO, retardoS: 15 });
    const real = correr(PS(5), { ...QUIMIO, brechaMmHg: 4 }, { aceleracion: 1, previoS: 2400, postS: 2400 });
    imprimir(fila('PS 5 brecha 4', brecha4));
    imprimir(fila('PS 8 retardo 15 s', retardo15));
    imprimir(fila('PS 5 brecha 4 acel. 1', real));
    expect(pp(brecha4)).toBeGreaterThan(10);
    expect(pp(retardo15)).toBeGreaterThan(5);
    expect(pp(real)).toBeLessThan(0.5);
    // τ del quimiorreceptor de 5 a 120 s con brecha 6: estable.
    for (const tauS of [5, 120]) expect(pp(correr(PS(5), { ...QUIMIO, tauS })), `τ ${tauS}`).toBeLessThan(2.5);
  });
});
