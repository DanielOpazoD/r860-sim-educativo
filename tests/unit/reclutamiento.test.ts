import { describe, expect, it } from 'vitest';
import { PatientModel, equilibriumVolumeFor, recruitmentAtRest } from '../../src/engine/patient';
import { normalQuantile, recruitClasses } from '../../src/engine/recruitClasses';
import { Simulator } from '../../src/engine/simulator';
import { validatePatientParams } from '../../src/domain/validation';
import type { PatientParams } from '../../src/domain/types';
import { REFERENCE_PROFILE, defaultInit } from '../../src/profiles';
import { findScenario } from '../../src/scenarios';
import { BENCH_PATIENT } from '../helpers';

// RC-01 · reclutamiento con histéresis (U-47): una fracción de la capacidad elástica está cerrada hasta que la
// distensión supera pOpen; abierta, no se cierra hasta caer por debajo de pClose. La capacidad efectiva es
// C·(1 + r·frac), así que reclutar baja Pel al mismo volumen y sube la compliance medida.
const REC = { frac: 0.6, pOpen: 25, pClose: 9, tauOpenS: 0.6, tauCloseS: 8 };
const P = { crs: 0.03, rInsp: 10, rExp: 12, r2: 0, p0: 0 };

describe('RC-01 · modelo de reclutamiento con histéresis', () => {
  it('el equilibrio escala con la fracción reclutada: V(r) = C·(1 + r·frac)·(P − P0)', () => {
    const sinRec = equilibriumVolumeFor({ ...P, recruit: REC }, 15, 0);
    const aLaMitad = equilibriumVolumeFor({ ...P, recruit: REC }, 15, 0.5);
    const abierto = equilibriumVolumeFor({ ...P, recruit: REC }, 15, 1);
    expect(sinRec).toBeCloseTo(0.03 * 15, 12);
    expect(aLaMitad).toBeCloseTo(sinRec * 1.3, 12);
    expect(abierto).toBeCloseTo(sinRec * 1.6, 12);
  });

  it('al arrancar ventilado sólo nace abierto si la distensión ya supera pOpen', () => {
    expect(recruitmentAtRest({ ...P, recruit: REC }, 10)).toBe(0);
    expect(recruitmentAtRest({ ...P, recruit: REC }, 25)).toBe(0); // en la banda, sin historia: cerrado
    expect(recruitmentAtRest({ ...P, recruit: REC }, 30)).toBe(1);
    expect(recruitmentAtRest({ ...P }, 30)).toBe(0);
  });

  it('la banda pClose–pOpen conserva el estado: eso ES la histéresis', () => {
    const m = new PatientModel({ ...P, recruit: REC }, 0);
    // Sube hasta abrir: equilibrateTo a 30 recluta.
    m.equilibrateTo(30);
    expect(m.recruited).toBe(1);
    expect(m.v).toBeCloseTo(0.03 * 1.6 * 30, 10);
    // Baja a la banda: sigue abierto (a 12 un pulmón lineal valdría 0,36 L; este conserva 0,576).
    m.equilibrateTo(12);
    expect(m.recruited).toBe(1);
    expect(m.v).toBeCloseTo(0.03 * 1.6 * 12, 10);
    expect(m.pelStatic()).toBeCloseTo(12, 10);
    // Baja del cierre: se vacía.
    m.equilibrateTo(5);
    expect(m.recruited).toBe(0);
    expect(m.v).toBeCloseTo(0.03 * 5, 10);
  });

  it('reclutar baja la presión elástica al mismo volumen y sube la compliance local', () => {
    const m = new PatientModel({ ...P, recruit: REC }, 0.15);
    const cerrada = m.pelStatic();
    m.recruited = 1;
    expect(m.pelStatic()).toBeCloseTo(0.15 / (0.03 * 1.6), 12);
    expect(m.pelStatic()).toBeLessThan(cerrada);
    expect(m.compliance()).toBeCloseTo(0.03 * 1.6, 12);
  });

  it('quitar recruit devuelve la fracción abierta a 0', () => {
    const m = new PatientModel({ ...P, recruit: REC }, 0);
    m.equilibrateTo(30);
    expect(m.recruited).toBe(1);
    m.applyParams({ ...P });
    expect(m.recruited).toBe(0);
  });

  it('sin recruit el modelo es exactamente el de siempre', () => {
    const m = new PatientModel({ ...BENCH_PATIENT }, 0.25);
    expect(m.recruited).toBe(0);
    expect(m.pelStatic()).toBeCloseTo(0.25 / BENCH_PATIENT.crs, 12);
    expect(m.equilibriumVolume(5)).toBeCloseTo(BENCH_PATIENT.crs * 5, 12);
  });

  it('la validación exige 0 < frac ≤ 1, pClose < pOpen y constantes de tiempo en rango', () => {
    expect(validatePatientParams({ ...P, recruit: REC })).toEqual([]);
    expect(validatePatientParams({ ...P, recruit: { ...REC, frac: 0 } })).not.toEqual([]);
    expect(validatePatientParams({ ...P, recruit: { ...REC, frac: 1.2 } })).not.toEqual([]);
    expect(validatePatientParams({ ...P, recruit: { ...REC, pClose: 26 } })).not.toEqual([]);
    expect(validatePatientParams({ ...P, recruit: { ...REC, pClose: -1 } })).not.toEqual([]);
    expect(validatePatientParams({ ...P, recruit: { ...REC, tauOpenS: 0 } })).not.toEqual([]);
    expect(validatePatientParams({ ...P, recruit: { ...REC, tauCloseS: 1000 } })).not.toEqual([]);
  });
});

// RC-02 · reclutamiento distribuido (`recruit.dist`, E-139): n clases con umbrales repartidos en los cuantiles de dos
// normales. Sin `dist` (o con n = 1) el modelo es el de antes, aritmética incluida.
const DIST = { ...REC, pOpen: 26, pClose: 9, dist: { n: 9, pOpenSd: 10, pCloseSd: 4 } };

/** Simulador con la mecánica y la programación de un escenario, como lo abre la interfaz. */
function simDe(id: string, patient?: PatientParams): Simulator {
  const sc = findScenario(id)!;
  const base = defaultInit();
  return new Simulator(
    defaultInit({ patient: patient ?? sc.patient, effort: sc.effort, sensors: sc.sensors, settings: { ...base.settings, ...sc.settings } }),
    REFERENCE_PROFILE,
  );
}
/** Bloqueo inspiratorio de 3 s (el del panel): Cstat en mL/cmH₂O y fracción reclutada al terminar. */
function bloqueo(sim: Simulator): { cstat: number; r: number } {
  const previo = sim.procedures.last.inspHold;
  expect(sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 3 }).accepted).toBe(true);
  for (let i = 0; i < 6000 && sim.procedures.last.inspHold === previo; i++) sim.step();
  const h = sim.procedures.last.inspHold!;
  expect(h.quality).toBe('valid');
  return { cstat: h.values.cstat!.value! * 1000, r: sim.frame().truth.recruited };
}
/** Escalones de PEEP de 30 s, cada uno con su bloqueo. Con `apertura`, antes se sostiene esa PEEP 30 s. */
function titular(sim: Simulator, peeps: number[], apertura?: number): Map<number, { cstat: number; r: number }> {
  sim.run(20_000);
  if (apertura !== undefined) {
    expect(sim.command({ type: 'confirmSettings', changes: { peep: apertura } }).accepted).toBe(true);
    sim.run(30_000);
  }
  const out = new Map<number, { cstat: number; r: number }>();
  for (const peep of peeps) {
    expect(sim.command({ type: 'confirmSettings', changes: { peep } }).accepted).toBe(true);
    sim.run(30_000);
    out.set(peep, bloqueo(sim));
  }
  return out;
}
const BAJADA = [24, 22, 20, 18, 16, 14, 12, 10, 8, 6];
const SUBIDA = [...BAJADA].reverse();

describe('RC-02 · reclutamiento con umbrales dispersos', () => {
  it('sin dist, o con n = 1, una sola clase con el par de siempre; con n clases, cuantiles comonótonos de igual peso', () => {
    expect(recruitClasses(REC)).toEqual([{ w: 1, pOpen: 25, pClose: 9 }]);
    expect(recruitClasses({ ...REC, dist: { n: 1, pOpenSd: 10, pCloseSd: 4 } })).toEqual([{ w: 1, pOpen: 25, pClose: 9 }]);
    const c = recruitClasses(DIST);
    expect(c).toHaveLength(9);
    expect(c.reduce((s, x) => s + x.w, 0)).toBeCloseTo(1, 12);
    // Simétricas alrededor de la media: la clase central es el par declarado y las extremas, ± 1,59 DE.
    expect(c[4]!.pOpen).toBeCloseTo(26, 9);
    expect(c[4]!.pClose).toBeCloseTo(9, 9);
    expect(c[0]!.pOpen).toBeCloseTo(26 - 10 * 1.5932, 3);
    expect(c[8]!.pClose).toBeCloseTo(9 + 4 * 1.5932, 3);
    for (let i = 1; i < 9; i++) {
      expect(c[i]!.pOpen).toBeGreaterThan(c[i - 1]!.pOpen);
      expect(c[i]!.pClose).toBeGreaterThan(c[i - 1]!.pClose); // comonótonas: la que abre tarde cierra pronto
    }
    expect(normalQuantile(0.975)).toBeCloseTo(1.959964, 5);
    expect(normalQuantile(0.01)).toBeCloseTo(-2.326348, 4); // en las colas la aproximación pierde algo (1e-5)
    // Dispersión extrema: ninguna apertura baja de 1 y ningún cierre queda a menos de 1 de su apertura ni bajo 0.
    for (const x of recruitClasses({ ...REC, pOpen: 6, pClose: 5, dist: { n: 12, pOpenSd: 15, pCloseSd: 15 } })) {
      expect(x.pOpen).toBeGreaterThanOrEqual(1);
      expect(x.pClose).toBeGreaterThanOrEqual(0);
      expect(x.pClose).toBeLessThanOrEqual(x.pOpen - 1);
    }
  });

  it('cada clase con su histéresis: subir abre las de apertura baja, bajar cierra las de cierre alto', () => {
    const m = new PatientModel({ ...P, recruit: DIST }, 0);
    m.equilibrateTo(30);
    const abiertasA30 = m.recruitedByClass.filter((r) => r === 1).length;
    expect(abiertasA30).toBe(recruitClasses(DIST).filter((x) => x.pOpen < 30).length);
    expect(abiertasA30).toBeGreaterThan(0);
    expect(abiertasA30).toBeLessThan(9);
    m.equilibrateTo(45);
    expect(m.recruited).toBeCloseTo(1, 12);
    // A 10 se cierran sólo las de cierre por encima de 10; las demás conservan lo abierto.
    m.equilibrateTo(10);
    const cerradas = recruitClasses(DIST).filter((x) => x.pClose > 10).length;
    expect(m.recruitedByClass.filter((r) => r === 0)).toHaveLength(cerradas);
    expect(m.recruited).toBeCloseTo(1 - cerradas / 9, 12);
    expect(m.pelStatic()).toBeCloseTo(10, 9);
    // Al arrancar sin historia, abiertas las clases cuya apertura queda bajo la distensión de reposo.
    expect(recruitmentAtRest({ ...P, recruit: DIST }, 20)).toBeCloseTo(recruitClasses(DIST).filter((x) => x.pOpen < 20).length / 9, 12);
  });

  it('abrir y cerrar no crean ni destruyen volumen: una oclusión que recluta deja V igual y baja la presión', () => {
    const m = new PatientModel({ ...P, recruit: DIST }, 0);
    m.equilibrateTo(5);
    m.integrateFlowSource(0.5, 2); // +1 L: distensión por encima de varias aperturas
    const v = m.v,
      p = m.pelStatic(),
      r = m.recruited;
    m.integrateFlowSource(0, 3); // oclusión: sin flujo
    expect(m.v).toBe(v);
    expect(m.recruited).toBeGreaterThan(r);
    expect(m.pelStatic()).toBeLessThan(p);
    // Las clases abren una a una: unas del todo, otras nada.
    const porClase = m.recruitedByClass;
    expect(porClase.some((x) => x > 0.99) && porClase.some((x) => x === 0)).toBe(true);
    // Cambiar el número de clases (acción docente) conserva el volumen y la presión a ese volumen.
    const pAntes = m.pelStatic();
    m.applyParams({ ...P, recruit: { ...DIST, dist: { n: 5, pOpenSd: 10, pCloseSd: 4 } } });
    expect(m.v).toBe(v);
    expect(m.pelStatic()).toBeCloseTo(pAntes, 12);
    expect(m.recruitedByClass).toHaveLength(5);
  });

  it('con n = 1 CC-04 es el de siempre: incremental ≈ 28 y decremental ≈ 42, idénticas con y sin dist', () => {
    const cc04 = findScenario('CC-04')!.patient;
    const conN1 = { ...cc04, recruit: { ...cc04.recruit!, dist: { n: 1, pOpenSd: 10, pCloseSd: 4 } } };
    const sube = titular(simDe('CC-04'), [5, 8, 11, 14]);
    const baja = titular(simDe('CC-04'), [20, 16, 12, 8], 24);
    for (const x of sube.values()) expect(Math.abs(x.cstat - 28.5), JSON.stringify([...sube])).toBeLessThan(1);
    // Meseta: la misma Cstat de 20 a 8 (±1 por el latido), sin máximo que buscar.
    for (const x of baja.values()) expect(Math.abs(x.cstat - 42.5), JSON.stringify([...baja])).toBeLessThan(1);
    expect(titular(simDe('CC-04', conN1), [5, 8, 11, 14])).toEqual(sube);
    expect(titular(simDe('CC-04', conN1), [20, 16, 12, 8], 24)).toEqual(baja);
  });

  it('CC-10: la decremental tras abrir tiene un máximo interior de Cstat, ≥ 10 % sobre PEEP 20 y sobre PEEP 6', () => {
    const baja = titular(simDe('CC-10'), BAJADA, 26);
    let mejor = 24;
    for (const [peep, x] of baja) if (x.cstat > baja.get(mejor)!.cstat) mejor = peep;
    const cMax = baja.get(mejor)!.cstat;
    expect(mejor).toBeGreaterThan(6);
    expect(mejor).toBeLessThan(20);
    expect(cMax).toBeGreaterThan(1.1 * baja.get(20)!.cstat);
    expect(cMax).toBeGreaterThan(1.1 * baja.get(6)!.cstat);
    // El máximo llega con el cierre ya empezado (Hickling 2001) y el desreclutamiento es gradual, no un acantilado.
    expect(baja.get(mejor)!.r).toBeLessThan(0.99);
    const r = [14, 12, 10, 8, 6].map((p) => baja.get(p)!.r);
    for (let i = 1; i < r.length; i++) expect(r[i]!).toBeLessThan(r[i - 1]! - 0.05);
  });

  it('CC-10: histéresis — la incremental queda por debajo de la decremental en todo el rango', () => {
    const baja = titular(simDe('CC-10'), BAJADA, 26);
    const sube = titular(simDe('CC-10'), SUBIDA);
    for (const peep of SUBIDA) expect(sube.get(peep)!.cstat, `PEEP ${peep}`).toBeLessThan(baja.get(peep)!.cstat);
  });

  it('la validación de dist: n entero 1–12 y dispersiones 0–15', () => {
    expect(validatePatientParams({ ...P, recruit: DIST })).toEqual([]);
    for (const dist of [
      { n: 0, pOpenSd: 10, pCloseSd: 4 },
      { n: 13, pOpenSd: 10, pCloseSd: 4 },
      { n: 2.5, pOpenSd: 10, pCloseSd: 4 },
      { n: 9, pOpenSd: -1, pCloseSd: 4 },
      { n: 9, pOpenSd: 10, pCloseSd: 16 },
      { n: 9, pOpenSd: Number.NaN, pCloseSd: 4 },
    ])
      expect(validatePatientParams({ ...P, recruit: { ...DIST, dist } }), JSON.stringify(dist)).not.toEqual([]);
  });
});
