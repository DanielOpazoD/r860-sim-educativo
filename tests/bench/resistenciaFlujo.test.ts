import { describe, expect, it } from 'vitest';
import { PatientModel } from '../../src/engine/patient';
import type { EffortParams, PatientParams } from '../../src/domain/types';
import { Simulator } from '../../src/engine/simulator';
import { REFERENCE_PROFILE, defaultInit } from '../../src/profiles';
import {
  SENSORES_IDEALES,
  asincronia,
  cc08AntesE149,
  escenario,
  informe,
  media,
  oclusion,
  registrar,
  sc16AntesE154,
  simular,
  type Condiciones,
} from '../validacion/banco';

/**
 * BM-RF · banco previo, AISLADO del motor: ¿un término de Rohrer de la vía aérea del PACIENTE, R = K1 + K2·V̇, sobre el
 * tejido viscoelástico que ya tiene el modelo, da a la Rrs de la EPOC el mínimo interior en flujo de Tantucci 1991
 * (VAL-13), sin inestabilidad y sin cambiar nada con K2 = 0?
 *
 * Hoy el único término K2·V̇ es el del tubo (`r2`); la vía aérea del paciente es lineal (`rInsp`, `rExp`). Este banco no
 * toca `src/`: sustituye en el prototipo de `PatientModel`, sólo mientras mide, las tres funciones donde entra el K2
 * (`branch1Flow`, `pawForFlow` y `branchesLinear`) por la versión candidata, que suma un K2 del paciente (`rawK2`) al
 * del tubo en INSPIRACIÓN. Es exactamente la aritmética que llevaría el motor.
 *
 * Conclusión (motor 0.9.5, `VAL_INFORME=1 npx vitest run tests/bench/resistenciaFlujo.test.ts`):
 * - Sin el tubo, con K2 1 (K1 = Rinsp − 0,5) la Rrs de CC-08 baja de 17,8 a 16,36 en 1 L/s y vuelve a 16,56 en 1,6:
 *   mínimo interior en 1 L/s, dentro de 0,64–2,56. Hoy sólo baja (18,2 → 15,5). K2 de 0,6 a 1,5 lo ponen dentro; 2 y 3,
 *   en 0,6. El mínimo es poco profundo (0,2 cmH₂O·s/L entre 0,8 y 1,6 L/s): el tejido del caso es el sano.
 * - Con el tubo 7,5 del caso (K2 6) no hay mínimo con ningún K2 del paciente: la Rrs sube desde 0,1 L/s. La
 *   comparación con Tantucci sólo tiene sentido sin el tubo (su «cV» es la «airway resistance» del resumen; P).
 * - Ppico − P2 a 0,5 L/s igual que hoy (9,85); a 1 L/s, 21,85 → 22,35.
 * - VAL-03b (SC-16): retraso medio −0,077 → −0,055 s, tardío en 3/20 → 3/20; con K2 3, −0,018 y 4/20. La hipótesis
 *   va en el buen sentido pero no lo arregla.
 * - Con K2 0, trazas idénticas paso a paso; con K2 1 el paso de 4 ms y el de 1 ms dan las mismas respiraciones; no hay
 *   bisecciones nuevas en el nodo.
 *
 * Decisión: se probó en el motor (CC-02, CC-06, CC-08 y SC-16) y no se incorporó. Lo visible cambiaba un 0–3 %, el
 * tubo domina la dependencia del flujo y VAL-13 sin tubo pasaba por construcción. Ver docs/11 §6.
 *
 * Por qué sólo en inspiración (P): las fuentes (Tantucci 1991, Guérin 1993 y 2001) miden la dependencia del flujo en
 * insuflaciones a flujo constante; ninguna da un K2 espiratorio. En la espiración de la EPOC lo que manda es la
 * compresión dinámica (limitación al flujo), que el motor ya modela aparte (`efl`, CC-02, CC-06, SC-16) y que no es un
 * término K2·V̇; y la `rExp` de los casos ya es la resistencia espiratoria efectiva. Un K2 espiratorio movería la PEEPi
 * de todos los casos sin una cifra con que fijarlo: se declara fuera.
 */

type ConK2 = PatientParams & { rawK2?: number };
const k2Paciente = (p: PatientParams): number => (p as ConK2).rawK2 ?? 0;

/** Instala la versión candidata en el prototipo; devuelve la función que deja el motor como estaba. */
function instalarRohrerPaciente(): () => void {
  const proto = PatientModel.prototype as unknown as Record<string, unknown>;
  const orig = { rama: proto.branch1Flow, paw: proto.pawForFlow, lineal: proto.branchesLinear };
  type ConR1 = { r1For(q: number, v: number): number };
  proto.branch1Flow = function (this: PatientModel, paw: number, pmus: number, v: number = this.v, rSeries = 0): number {
    const dp = paw + pmus - this.pel(v);
    const r1 = (this as unknown as ConR1).r1For(dp >= 0 ? 1 : -1, v) + rSeries;
    const r2 = this.params.r2 + (dp >= 0 ? k2Paciente(this.params) : 0);
    const q = r2 <= 0 ? dp / r1 : Math.sign(dp) * ((-r1 + Math.sqrt(r1 * r1 + 4 * r2 * Math.abs(dp))) / (2 * r2));
    if (q >= 0) return q;
    const qMax = this.maxExpiratoryFlow(paw, v);
    return Number.isFinite(qMax) ? -Math.min(-q, qMax) : q;
  };
  proto.pawForFlow = function (this: PatientModel, q: number, pmus: number, v: number = this.v): number {
    if (this.hasSecond || this.params.efl || this.hasLeak) return this.nodePressureForFlow(q, pmus, v);
    const r = (this as unknown as ConR1).r1For(q, v) + (this.params.r2 + (q >= 0 ? k2Paciente(this.params) : 0)) * Math.abs(q);
    return this.pel(v) + r * q - pmus;
  };
  const lineal = orig.lineal as (this: PatientModel) => boolean;
  proto.branchesLinear = function (this: PatientModel): boolean {
    return lineal.call(this) && !(k2Paciente(this.params) > 0);
  };
  return () => {
    proto.branch1Flow = orig.rama;
    proto.pawForFlow = orig.paw;
    proto.branchesLinear = orig.lineal;
  };
}
function conCandidato<T>(f: () => T): T {
  const quitar = instalarRohrerPaciente();
  try {
    return f();
  } finally {
    quitar();
  }
}

/**
 * Valores del candidato (P). K2 de la EPOC: 1 cmH₂O·s²/L². No hay cifra legible de K2 en pacientes: Guérin 1993 (PMID
 * 8514671) y Guérin 2001 (PMID 11589346) dicen en el resumen que la Rint de la EPOC ventilada depende del flujo y se
 * ajusta a Rohrer (K1 + K2·V̇), sin dar los valores; el texto completo no se pudo leer. El valor sale de la ventana que
 * deja Tantucci con el tejido del modelo (mínimo a 0,64–2,56 L/s: K2 ≈ 0,6–1,5 en CC-08, medido abajo), redondo y sin
 * ajustarlo para dar 1,28: VAL-13 deja de ser independiente. Sano: K2 = 0 (D'Angelo 1994, PMID 8002543: la resistencia
 * de interrupción del pulmón, 1,5 ± 0,4, no dependía del flujo entre 0,24 y 1,12 L/s en anestesiados jóvenes).
 * K1 = Rinsp − K2·V̇ref, con V̇ref = 0,5 L/s: la resistencia a ese flujo, la de la lección, no cambia.
 */
const K2_EPOC = 1;
const V_REF = 0.5;
const conRohrer = (p: PatientParams, k2 = K2_EPOC): ConK2 => ({ ...p, rawK2: k2, rInsp: p.rInsp - k2 * V_REF });
const sinLatido = (id: string): PatientParams => ({ ...escenario(id).patient, cardiac: undefined });
/** La CC-08 de este banco es la de entonces, con el tejido sano (E-149). */
const cc08SinLatido = (): PatientParams => ({ ...cc08AntesE149().patient, cardiac: undefined });

const FLUJOS = [0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1, 1.28, 1.6];
const argmin = (r: number[]): number => FLUJOS[r.indexOf(Math.min(...r))]!;
const interior = (r: number[]): boolean => {
  const k = r.indexOf(Math.min(...r));
  return k > 0 && k < r.length - 1;
};

describe('BM-RF · Rrs de la EPOC frente al flujo (VAL-13, Tantucci 1991)', () => {
  // La misma medida que VAL-13 (`oclusion` de banco.ts): CC-08 sin latido, 0,5 L, PEEP 5, Rrs = (Ppico − P2)/V̇.
  const curva = (p: PatientParams): number[] => conCandidato(() => FLUJOS.map((f) => oclusion(p, 0.5, f, 5).rmax));
  const cc08 = cc08SinLatido();
  const hoySin = curva({ ...cc08, r2: 0 }),
    hoyCon = curva(cc08);
  const rfSin = curva(conRohrer({ ...cc08, r2: 0 })),
    rfCon = curva(conRohrer(cc08));
  // Barrido de K2 sin tubo: la ventana de Tantucci.
  const barrido = [0.3, 0.6, 1, 1.5, 2, 3].map((k2) => ({ k2, min: argmin(curva(conRohrer({ ...cc08, r2: 0 }, k2))) }));
  informe('BM-RF Rrs', { flujos: FLUJOS, hoySin, hoyCon, rfSin, rfCon, barrido });

  it('sin el tubo, con K2 = 1 la Rrs tiene un mínimo interior dentro de la tolerancia de Tantucci (0,64–2,56 L/s)', () => {
    expect(interior(hoySin)).toBe(false); // hoy sólo baja
    expect(interior(rfSin)).toBe(true);
    expect(argmin(rfSin)).toBeGreaterThanOrEqual(0.64);
    expect(argmin(rfSin)).toBeLessThanOrEqual(2.56);
  });
  it('la ventana de K2 que da el mínimo en tolerancia con el tejido de CC-08 es ≈ 0,6–1,5', () => {
    for (const b of barrido) {
      const dentro = b.min >= 0.64 && b.min <= 2.56 && b.min < FLUJOS.at(-1)!;
      expect(dentro, `K2 ${b.k2}: mínimo en ${b.min}`).toBe(b.k2 >= 0.6 && b.k2 <= 1.5);
    }
  });
  it('con el tubo 7,5 del caso (K2 6) no hay mínimo interior con ningún K2 del paciente: la comparación es sin tubo', () => {
    expect(interior(hoyCon)).toBe(false);
    expect(interior(rfCon)).toBe(false);
    expect(argmin(rfCon)).toBe(FLUJOS[0]);
  });
  it('con V̇ref 0,5 la Rrs a 0,5 L/s apenas cambia (≤ 0,3 cmH₂O·s/L) y a 1,6 L/s sube ≈ K2·(1,6 − 0,5)', () => {
    const r05 = (r: number[]): number => (r[3]! + r[4]!) / 2; // 0,4 y 0,6 L/s
    expect(Math.abs(r05(rfSin) - r05(hoySin))).toBeLessThanOrEqual(0.3);
    expect(rfSin.at(-1)! - hoySin.at(-1)!).toBeCloseTo(K2_EPOC * (1.6 - V_REF), 1);
  });
});

describe('BM-RF · Ppico − P2 en VC a flujo constante', () => {
  // EPOC (CC-08, con su tubo) y sano (CC-05, K2 del paciente 0: no cambia). 0,5 L a 0,5 y 1 L/s, PEEP 5, sin latido.
  const dp = (p: PatientParams, f: number): number =>
    conCandidato(() => {
      const o = oclusion(p, 0.5, f, 5);
      return o.ppico - o.p2;
    });
  const epoc = [0.5, 1].map((f) => ({ f, hoy: dp(cc08SinLatido(), f), rf: dp(conRohrer(cc08SinLatido()), f) }));
  const sano = [0.5, 1].map((f) => ({ f, hoy: dp(sinLatido('CC-05'), f) }));
  informe('BM-RF Ppico-P2', { epoc, sano });

  it('EPOC: a 0,5 L/s igual que hoy (±0,2) y a 1 L/s ≈ K2·(1 − 0,5)·1 = 0,5 cmH₂O más', () => {
    expect(Math.abs(epoc[0]!.rf - epoc[0]!.hoy)).toBeLessThanOrEqual(0.2);
    expect(epoc[1]!.rf - epoc[1]!.hoy).toBeCloseTo(0.5, 1);
  });
  // Rmax (Ppico − P2)/V̇ con el tubo: EPOC 18–24 cmH₂O·s/L y sano 12–17 (P: las cifras del caso, no de un estudio;
  // la EPOC queda por encima del sano a los dos flujos y su Rmax sube con el flujo, como la del tubo).
  it('Rmax con el tubo: EPOC 18–24 y sano 12–17 cmH₂O·s/L, la EPOC por encima del sano a los dos flujos', () => {
    for (const [i, f] of [0.5, 1].entries()) {
      const rEpoc = epoc[i]!.rf / f,
        rSano = sano[i]!.hoy / f;
      expect(rEpoc).toBeGreaterThan(18);
      expect(rEpoc).toBeLessThan(24);
      expect(rSano).toBeGreaterThan(12);
      expect(rSano).toBeLessThan(17);
      expect(rEpoc).toBeGreaterThan(rSano);
    }
  });
});

describe('BM-RF · ciclado del soporte en el obstructivo (VAL-03b, Tassaux 2002)', () => {
  // El banco activo de VAL-03 tal como era al medir este banco (disparoCiclado.test.ts antes de E-142): SC-16, PS 10–25 ×
  // Pmus 5–25, medio seno de 1 s a 15/min, PEEP 5, rampa 0, ciclaje 25 %, 30 s por condición. Retraso = ciclado − fin
  // del esfuerzo neural. Hoy VAL-03 usa un esfuerzo sostenido hasta 1 s (esfuerzoBancoTassaux; la causa, en BM-CO).
  const condicion = (patient: PatientParams, ps: number, amplitude: number): Condiciones => {
    const effort: EffortParams = { enabled: true, amplitude, ratePerMin: 15, tiS: 1, phaseS: 0.5, shape: 'halfSine' };
    return {
      patient,
      effort,
      settings: { mode: 'CPAP_PS', psupport: ps, peep: 5, riseMs: 0, expTriggerPct: 0.25, minRate: 'off', pmax: 45 },
    };
  };
  const rejilla = (p: PatientParams): number[] =>
    conCandidato(() => [10, 15, 20, 25].flatMap((ps) => [5, 10, 15, 20, 25].map((a) => asincronia(condicion(p, ps, a), 30).retrasoNeural)));
  const sc16 = sc16AntesE154();
  const hoy = rejilla(sc16),
    rf = rejilla(conRohrer(sc16)),
    rf3 = rejilla(conRohrer(sc16, 3));
  const resumen = (xs: number[]): { media: number; tardios: number } => ({ media: media(xs), tardios: xs.filter((x) => x > 0).length });
  informe('BM-RF ciclado SC-16', { hoy: resumen(hoy), k2_1: resumen(rf), k2_3: resumen(rf3) });

  it('el banco mide el ciclado en las 20 condiciones', () => {
    for (const x of [...hoy, ...rf, ...rf3]) expect(Number.isFinite(x)).toBe(true);
  });
  // Resultado, no requisito: la hipótesis era que una R que sube con el flujo alargara la cola del flujo inspiratorio.
  it('con K2 = 1 el ciclado del obstructivo apenas cambia: sigue sin ser tardío de media (VAL-03b no mejora)', () => {
    expect(Math.abs(resumen(rf).media - resumen(hoy).media)).toBeLessThan(0.03);
    expect(resumen(rf).media).toBeLessThan(0);
  });
});

describe('BM-RF · estabilidad, identidad con K2 = 0 y coste', () => {
  /** Traza de 20 s de un escenario (tras 10 s), con o sin el candidato instalado. */
  const traza = (p: PatientParams, settings: Condiciones['settings'], effort?: EffortParams, dtMs?: number) => {
    const base = defaultInit({});
    const sim = dtMs
      ? new Simulator(
          defaultInit({
            patient: structuredClone(p),
            effort: effort ? structuredClone(effort) : { ...base.effort, enabled: false },
            sensors: { ...SENSORES_IDEALES },
            settings: { ...base.settings, ...settings },
            initialV: 'equilibrium',
            dtMs,
          }),
          REFERENCE_PROFILE,
        )
      : simular({ patient: p, settings, effort });
    sim.run(10_000);
    return registrar(sim, 20_000);
  };
  const casos: [string, () => [PatientParams, Condiciones['settings'], EffortParams | undefined]][] = [
    [
      'CC-08 (soporte, tubo)',
      () => {
        const e = cc08AntesE149();
        return [e.patient, e.settings, e.effort];
      },
    ],
    [
      'SC-16 (VC, limitación al flujo)',
      () => {
        const e = escenario('SC-16');
        return [e.patient, e.settings, undefined];
      },
    ],
    [
      'SC-03 (VC, lineal: solución cerrada del nodo)',
      () => {
        const e = escenario('SC-03');
        return [e.patient, e.settings, undefined];
      },
    ],
    [
      'SC-19 (soporte, lineal)',
      () => {
        const e = escenario('SC-19');
        return [e.patient, e.settings, e.effort];
      },
    ],
  ];

  for (const [nombre, c] of casos)
    it(`${nombre}: con K2 del paciente 0 la traza es idéntica paso a paso a la del motor de hoy`, () => {
      const [p, s, e] = c();
      const hoy = traza(p, s, e);
      const cand = conCandidato(() => traza({ ...p, rawK2: 0 } as ConK2, s, e));
      for (const k of ['paw', 'q', 'v'] as const) expect(Array.from(cand[k])).toEqual(Array.from(hoy[k]));
    });

  it('CC-08 con K2 = 1: el flujo inspiratorio del soporte no añade oscilaciones', () => {
    const e = cc08AntesE149();
    const hoy = traza(e.patient, e.settings, e.effort);
    const a = conCandidato(() => traza(conRohrer(e.patient), e.settings, e.effort));
    const insp = (f: string | undefined): boolean => f === 'inspSupport' || f === 'inspPressure' || f === 'inspFlow';
    // Dientes: dos cambios de sentido de la pendiente del flujo a menos de 20 ms dentro de la inspiración. El pico y el
    // latido dan giros sueltos, y su número depende de dónde caiga cada esfuerzo; un diente sólo lo da el integrador.
    const dientes = (t: typeof a): number => {
      let n = 0,
        previo = -Infinity;
      for (let i = 2; i < t.q.length; i++)
        if (insp(t.fase[i]) && insp(t.fase[i - 1]) && insp(t.fase[i - 2]) && (t.q[i]! - t.q[i - 1]!) * (t.q[i - 1]! - t.q[i - 2]!) < 0) {
          if (t.t[i]! - previo < 0.02) n++;
          previo = t.t[i]!;
        }
      return n;
    };
    informe('BM-RF dientes', { hoy: dientes(hoy), k2: dientes(a) });
    expect(dientes(a)).toBeLessThanOrEqual(dientes(hoy));
  });

  /**
   * Convergencia con el paso: el paciente de CC-08 con K2 1 en presión control pasiva con rampa 0 (el cambio de presión
   * más brusco del equipo) y en soporte con un esfuerzo regular que dispara siempre, a 4 y a 1 ms. Respiración a
   * respiración, pareadas por inicio. CC-08 tal cual no sirve para esto: sus esfuerzos están en el umbral de disparo y
   * un paso distinto cambia qué esfuerzo dispara (lo hace también con K2 0), y desde ahí las secuencias divergen.
   */
  const respiraciones = (p: PatientParams, settings: Condiciones['settings'], effort: EffortParams | undefined, dtMs: number) => {
    const base = defaultInit({});
    const sim = new Simulator(
      defaultInit({
        patient: structuredClone(p),
        effort: effort ? structuredClone(effort) : { ...base.effort, enabled: false },
        sensors: { ...SENSORES_IDEALES },
        settings: { ...base.settings, ...settings },
        initialV: 'equilibrium',
        dtMs,
      }),
      REFERENCE_PROFILE,
    );
    sim.run(60_000);
    return sim.breaths.filter((x) => x.startSimTimeMs > 10_000);
  };
  const regular: EffortParams = { enabled: true, amplitude: 10, ratePerMin: 15, tiS: 1, phaseS: 0.5, shape: 'halfSine' };
  const pruebasPaso: [string, Condiciones['settings'], EffortParams | undefined][] = [
    ['presión control 15, rampa 0, pasiva', { mode: 'AC_PC', pinsp: 15, riseMs: 0, rr: 15, ie: 1 / 3, peep: 5, pmax: 60 }, undefined],
    [
      'soporte 12, rampa 0, esfuerzo regular',
      { mode: 'CPAP_PS', psupport: 12, riseMs: 0, peep: 5, expTriggerPct: 0.25, minRate: 'off', pmax: 45 },
      regular,
    ],
  ];
  for (const [nombre, s, ef] of pruebasPaso)
    it(`K2 = 1, ${nombre}: el paso de 4 ms da las mismas respiraciones que el de 1 ms (VT ± 1 %, Ti ± 8 ms)`, () => {
      const p = conRohrer(cc08AntesE149().patient);
      const r4 = conCandidato(() => respiraciones(p, s, ef, 4)),
        r1 = conCandidato(() => respiraciones(p, s, ef, 1));
      const pares = r4.map((x) => [x, r1.find((y) => Math.abs(y.startSimTimeMs - x.startSimTimeMs) <= 50)] as const);
      const dVt = Math.max(...pares.map(([x, y]) => (y ? Math.abs(x.vtInsp - y.vtInsp) / y.vtInsp : Infinity)));
      const dTi = Math.max(...pares.map(([x, y]) => (y ? Math.abs(x.tInspS - y.tInspS) : Infinity)));
      informe(`BM-RF paso ${nombre}`, { n: [r4.length, r1.length], vt: media(r4.map((x) => x.vtInsp)), dVtRel: dVt, dTiS: dTi });
      expect(r4.length).toBeGreaterThan(8);
      expect(r1.length).toBe(r4.length);
      expect(dVt).toBeLessThan(0.01);
      expect(dTi).toBeLessThanOrEqual(0.008);
    });

  it('en el cruce por flujo cero (oclusión y cambio de fase) la Pva no salta: K2·|V̇|·V̇ se anula con el flujo', () => {
    // VC con pausa: al pasar a la pausa el flujo cae a 0 en un paso; la Pva salta lo resistivo y nada más.
    const p = conRohrer(cc08SinLatido());
    const o = conCandidato(() => oclusion(p, 0.5, 1, 5));
    const hoy = oclusion(cc08SinLatido(), 0.5, 1, 5);
    expect(o.p2).toBeCloseTo(hoy.p2, 1); // la meseta no depende de K2
    expect(o.rmin - hoy.rmin).toBeCloseTo(K2_EPOC * (1 - V_REF), 1);
  });

  // El coste de reloj se mide en el motor (fase 2): aquí el candidato está cosido al prototipo y el compilador lo
  // desoptimiza, así que el tiempo no es representativo. Lo determinista es el trabajo del solucionador del nodo.
  it('coste: K2 del paciente no añade bisecciones donde ya había un término no lineal; en las ramas lineales, sí', () => {
    const evals = (p: PatientParams, s: Condiciones['settings'], e?: EffortParams): number => {
      const sim = simular({ patient: p, settings: s, effort: e });
      sim.run(10_000);
      const base = sim.patient.solverEvals;
      sim.run(20_000);
      return (sim.patient.solverEvals - base) / 5000;
    };
    const res: Record<string, [number, number]> = {};
    for (const [nombre, c] of casos) {
      const [p, s, e] = c();
      res[nombre] = conCandidato(() => [evals(p, s, e), evals(conRohrer(p), s, e)]);
    }
    informe('BM-RF evaluaciones del nodo por paso (hoy, K2 1)', res);
    // CC-08 y SC-16 ya tenían un término no lineal (tubo, limitación al flujo): mismo orden de trabajo.
    for (const k of ['CC-08 (soporte, tubo)', 'SC-16 (VC, limitación al flujo)'])
      expect(res[k]![1]).toBeLessThanOrEqual(1.5 * res[k]![0] + 1);
  });
});
