import { describe, expect, it } from 'vitest';
import type { EffortParams, PatientParams } from '../../src/domain/types';
import { asincronia, cc08AntesE149, escenario, informe, mecanicaMalliotakis, veredictoDE, type Condiciones } from '../validacion/banco';

/**
 * BM-EP · la mecánica de la EPOC, de una fuente (E-149). ¿Por qué con soporte 15 y ciclaje al 5 % la paciente de CC-08
 * ciclaba 2,40 s tarde, si en los pacientes de Chiumello (2007) eran 0,93 ± 0,50 (VAL-08, z +2,95)?
 *
 * Diagnóstico: no era el disparo, ni el criterio de ciclado, ni el esfuerzo, sino el llenado: el flujo de un pulmón de
 * constante de tiempo larga tarda en caer al 5 % del pico. La paciente era una vía aérea estrecha con el tejido de un
 * pulmón SANO, y en la EPOC ventilada el tejido no lo es: Malliotakis (Crit Care 2008, C38, texto completo), diez EPOC
 * agudizados y pasivos, ΔR 7,7 ± 2,2 cmH₂O·s/L; la de CC-08 daba 1,4 (z −2,9). También se quedaba corta su PEEPi.
 *
 * Cambio: compliance, resistencia inspiratoria, tejido y presión crítica se ajustan a ese estudio, y sólo a él.
 * `mecanicaMalliotakis` repite su protocolo. Lo demás —VAL-04…09, VAL-13 y VAL-16— queda como comprobación.
 *
 * Lo que se vio antes de fijar los valores, para juzgar cuánto valen esas comprobaciones: un barrido del tejido y de la
 * resistencia ya mostraba que un tejido más pesado acercaba VAL-08. El barrido no eligió los valores, pero sí la idea.
 * Descartado: Rexp 40 (la de CC-02) también en CC-08, más cerca de Kondili 2011; con su esfuerzo fijo la PaCO₂ con soporte
 * 15 sube a 86–95 mmHg (53 ± 19 en los pacientes).
 */

const PUB = {
  ppico: [35, 5.1],
  p1: [22.3, 4.1],
  p2: [16.7, 3.1],
  peepi: [7.1, 1.6],
  rint: [17.6, 3.7],
  dr: [7.7, 2.2],
  rrs: [25.4, 4.1],
  cst: [54.3, 9],
} as const;
type Clave = keyof typeof PUB;
const zMalliotakis = (p: PatientParams): Record<Clave, number> => {
  const m = mecanicaMalliotakis(p);
  return Object.fromEntries((Object.keys(PUB) as Clave[]).map((k) => [k, veredictoDE(m[k], PUB[k][0], PUB[k][1]).z])) as Record<
    Clave,
    number
  >;
};

describe('BM-EP · la mecánica pasiva de la EPOC es la que se midió (Malliotakis 2008)', () => {
  it('CC-08: las ocho cifras a menos de 0,25 DE de la media publicada', () => {
    const p = escenario('CC-08').patient;
    informe('BM-EP CC-08', { medido: mecanicaMalliotakis(p), z: zMalliotakis(p) });
    for (const [k, z] of Object.entries(zMalliotakis(p))) expect(Math.abs(z), k).toBeLessThan(0.25);
  });
  it('CC-02, con más resistencia espiratoria (40): las ocho a menos de 0,6 DE', () => {
    const p = escenario('CC-02').patient;
    informe('BM-EP CC-02', { medido: mecanicaMalliotakis(p), z: zMalliotakis(p) });
    for (const [k, z] of Object.entries(zMalliotakis(p))) expect(Math.abs(z), k).toBeLessThan(0.6);
  });
  it('la CC-08 de antes, con el tejido sano y sin limitación al flujo, quedaba fuera: ΔR y PEEPi a más de −2,5 DE', () => {
    const z = zMalliotakis(cc08AntesE149().patient);
    informe('BM-EP antes', z);
    expect(z.dr).toBeLessThan(-2.5);
    expect(z.peepi).toBeLessThan(-2.5);
  });
});

// --- robustez de VAL-08 y VAL-09 -------------------------------------------------------------------------------------

/** Chiumello 2007 (C27), media y DE: retraso (s) y PEEPi (cmH₂O) con soporte 5 y 15, ciclaje 5 y 40 %. */
const RETRASO = { 5: [0.4, 0.2, 0.29, 0.16], 15: [0.93, 0.5, 0.52, 0.25] } as const;
const PEEPI = { 5: [3.9, 1.8, 3.1, 2.1], 15: [2.4, 2.0, 1.7, 1.4] } as const;
interface Variante {
  paciente?: Partial<PatientParams>;
  esfuerzo?: Partial<EffortParams>;
  medida?: typeof CORTA;
}
/**
 * Segundos de estabilización (los mismos con y sin impulso), de ventana, y de ventana con soporte 15 y 5 %. Con la corta las
 * cifras de las 17 variantes quedan a menos de 0,25 DE de las de la larga, que son las de docs/11; con 12/min hay pocos esfuerzos
 * por ventana y la caída de la PEEPi es tan pequeña (0,12) que sólo se ve con la larga.
 */
const CORTA = { estabilizaS: 240, s: 60, sLarga: 180 };
const LARGA = { estabilizaS: 300, s: 180, sLarga: 480 };
function chiumello(v: Variante): { peor: number; bajaRetraso: boolean; subida5: number; subida15: number; paco2: number[] } {
  const e = escenario('CC-08');
  const { estabilizaS, s, sLarga } = v.medida ?? CORTA;
  const medir = (ps: number, ets: number, ventanaS: number) => {
    const c: Condiciones = {
      patient: { ...e.patient, ...v.paciente },
      effort: { ...e.effort, ...v.esfuerzo },
      settings: { ...e.settings, psupport: ps, expTriggerPct: ets },
    };
    return asincronia(c, ventanaS, estabilizaS);
  };
  const m = { 5: [medir(5, 0.05, s), medir(5, 0.4, s)], 15: [medir(15, 0.05, sLarga), medir(15, 0.4, s)] } as const;
  const zs = ([5, 15] as const).flatMap((ps) =>
    ([0, 1] as const).flatMap((j) => [
      veredictoDE(m[ps][j].retrasoPes, RETRASO[ps][2 * j]!, RETRASO[ps][2 * j + 1]!).z,
      veredictoDE(m[ps][j].peepiDin, PEEPI[ps][2 * j]!, PEEPI[ps][2 * j + 1]!).z,
    ]),
  );
  return {
    peor: Math.max(...zs.map(Math.abs)),
    bajaRetraso: ([5, 15] as const).every((ps) => m[ps][1].retrasoPes < m[ps][0].retrasoPes),
    subida5: m[5][1].peepiDin - m[5][0].peepiDin,
    subida15: m[15][1].peepiDin - m[15][0].peepiDin,
    paco2: [...m[5], ...m[15]].map((x) => x.paco2),
  };
}
const A = escenario('CC-08').effort.amplitude;

describe('BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica', () => {
  // Con la mecánica de antes el sentido de la PEEPi con soporte 15 cambiaba con la amplitud y con la frecuencia (U-61).
  // Sin contar el caso sin variar, 16 variantes. Las DE de la mecánica son las de Malliotakis (Rint: la del paciente, ±3,7).
  const VARIANTES: Record<string, Variante> = {
    'Pmus × 0,8': { esfuerzo: { amplitude: 0.8 * A } },
    'Pmus × 0,9': { esfuerzo: { amplitude: 0.9 * A } },
    'Pmus × 1,25': { esfuerzo: { amplitude: 1.25 * A } },
    'Pmus × 1,5': { esfuerzo: { amplitude: 1.5 * A } },
    '12/min': { esfuerzo: { ratePerMin: 12 }, medida: LARGA },
    '15/min': { esfuerzo: { ratePerMin: 15 } },
    '26/min': { esfuerzo: { ratePerMin: 26 } },
    '30/min': { esfuerzo: { ratePerMin: 30 } },
    'Ti neural 0,65 s': { esfuerzo: { tiS: 0.65 } },
    'Ti neural 1 s': { esfuerzo: { tiS: 1 } },
    'compliance −1 DE': { paciente: { crs: 0.0453 } },
    'compliance +1 DE': { paciente: { crs: 0.0633 } },
    'ΔR −1 DE': { paciente: { eVisc: 11.2 } },
    'ΔR +1 DE': { paciente: { eVisc: 20.2 } },
    'Rint −1 DE': { paciente: { rInsp: 10.3 } },
    'Rint +1 DE': { paciente: { rInsp: 17.7 } },
  };
  for (const [nombre, v] of Object.entries(VARIANTES))
    it(`${nombre}: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes`, () => {
      const x = chiumello(v);
      informe(`BM-EP ${nombre}`, x);
      expect(x.peor).toBeLessThanOrEqual(2);
      expect(x.bajaRetraso).toBe(true);
      expect(x.subida5).toBeLessThan(0);
      // Con 12/min casi no cambia (−0,12); en las demás baja más de la mitad de lo publicado (0,7).
      expect(x.subida15).toBeLessThan(nombre === '12/min' ? 0 : -0.35);
    });
  it('sin el impulso de E-150 (esfuerzo fijo) la PaCO₂ con soporte 5 pasa de 270 mmHg, y el veredicto es el mismo', () => {
    const x = chiumello({ esfuerzo: { chemo: undefined } });
    informe('BM-EP sin impulso', x);
    for (const p of x.paco2.slice(0, 2)) expect(p).toBeGreaterThan(270); // 303 y 342
    expect(x.peor).toBeLessThanOrEqual(2);
    expect(x.bajaRetraso).toBe(true);
    expect(x.subida5).toBeLessThan(0);
    expect(x.subida15).toBeLessThan(-0.35);
  });
  // τ₂ es lo único del tejido que el estudio no da (P, 1,1 s). E2 recalculada para la misma ΔR.
  it('τ₂ de 0,6 a 2 s con la misma ΔR: el retraso con soporte 15 y 5 % sigue en ±2 DE; sin impulso, con 0,6 s no entraba', () => {
    const z = (tauViscS: number, eVisc: number, impulso = true): number => {
      const e = escenario('CC-08');
      const p = { ...e.patient, tauViscS, eVisc };
      expect(Math.abs(mecanicaMalliotakis(p).dr - 7.7)).toBeLessThan(0.1);
      const effort = impulso ? e.effort : { ...e.effort, chemo: undefined };
      const c = { patient: p, effort, settings: { ...e.settings, psupport: 15, expTriggerPct: 0.05 } };
      return veredictoDE(asincronia(c, CORTA.sLarga, CORTA.estabilizaS).retrasoPes, 0.93, 0.5).z;
    };
    const zs = { 0.6: z(0.6, 18.8), 0.8: z(0.8, 16.9), 1.5: z(1.5, 15.3), 2: z(2, 15.6) };
    informe('BM-EP τ₂', zs);
    for (const [t, x] of Object.entries(zs)) expect(Math.abs(x), `τ₂ ${t}`).toBeLessThanOrEqual(0.5);
    expect(z(0.6, 18.8, false)).toBeGreaterThan(2);
  });
});

describe('BM-EP · qué parte del cambio adelanta el ciclado (soporte 15)', () => {
  const nueva = escenario('CC-08').patient;
  const { patient, effort, settings } = cc08AntesE149();
  const medir = (cambio: Partial<PatientParams>, ciclaje: number) =>
    asincronia({ patient: { ...patient, ...cambio }, effort, settings: { ...settings, psupport: 15, expTriggerPct: ciclaje } }, 480);
  it('compliance y Rinsp, o el tejido, lo acortan por igual; la presión crítica, nada', () => {
    const r = {
      antes: medir({}, 0.05).retrasoPes,
      complianceYRinsp: medir({ crs: nueva.crs, rInsp: nueva.rInsp }, 0.05).retrasoPes,
      tejido: medir({ eVisc: nueva.eVisc }, 0.05).retrasoPes,
      presionCritica: medir({ efl: nueva.efl }, 0.05).retrasoPes,
    };
    informe('BM-EP partes', r);
    expect(Math.abs(r.antes - 2.4)).toBeLessThan(0.1);
    expect(Math.abs(r.complianceYRinsp - 1.6)).toBeLessThan(0.1);
    expect(Math.abs(r.tejido - 1.71)).toBeLessThan(0.1);
    expect(Math.abs(r.presionCritica - r.antes)).toBeLessThan(0.02);
  });
  it('que la PEEPi baje del 5 al 40 % lo decide el tejido: sin él, sube', () => {
    const cambio = (p: Partial<PatientParams>): number => medir(p, 0.4).peepiDin - medir(p, 0.05).peepiDin;
    expect(cambio({ crs: nueva.crs, rInsp: nueva.rInsp })).toBeGreaterThan(0);
    expect(cambio({ eVisc: nueva.eVisc })).toBeLessThan(-1);
  });
});

describe('BM-EP · la lección de CC-08', () => {
  it('con soporte 18 y 5 % cerca de la mitad de los esfuerzos no dispara; desde el 15 % disparan todos y la PEEPi sigue bajando', () => {
    const e = escenario('CC-08');
    // Con soporte 18 el factor del impulso es 1: no hace falta esperarlo.
    const a = (ets: number) =>
      asincronia({ patient: e.patient, effort: e.effort, settings: { ...e.settings, expTriggerPct: ets } }, 240, 60);
    const r = [0.05, 0.15, 0.25, 0.4, 0.5].map(a);
    informe('BM-EP lección', {
      peepi: r.map((x) => x.peepiDin),
      perdidos: r.map((x) => x.sinDisparoMin),
      retraso: r.map((x) => x.retrasoNeural),
    });
    expect(e.settings.psupport).toBe(18);
    expect(r[0]!.sinDisparoMin / 22).toBeGreaterThan(0.36);
    expect(r[0]!.sinDisparoMin / 22).toBeLessThan(0.6);
    expect(r[0]!.retrasoNeural).toBeGreaterThan(1);
    for (const x of r.slice(1)) expect(x.sinDisparoMin).toBe(0);
    for (let k = 2; k < r.length; k++) expect(r[k]!.peepiDin).toBeLessThan(r[k - 1]!.peepiDin);
  });
});
