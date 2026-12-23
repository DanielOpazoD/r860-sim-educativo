/**
 * IQ · impulso químico del esfuerzo (`effort.chemo`, E-140). La amplitud de cada esfuerzo sigue a la PaCO₂ que ve un
 * quimiorreceptor con retardo y constante de tiempo: 1 a la PaCO₂ habitual, 0 en el umbral apneico (habitual − brecha)
 * y por debajo, con tope. El banco BM-IQ (tests/bench/impulsoQuimico.test.ts) eligió los valores por omisión con un
 * controlador fuera del motor; estas pruebas fijan el del motor: el generador aislado y el lazo cerrado.
 */
import { describe, expect, it } from 'vitest';
import { EffortGenerator, DEFAULT_CHEMO } from '../../src/engine/effort';
import { Simulator } from '../../src/engine/simulator';
import { REFERENCE_PROFILE, defaultInit } from '../../src/profiles';
import { validateEffort } from '../../src/domain/validation';
import type { EffortParams, PatientParams, VcSettings } from '../../src/domain/types';

const DT = 0.004;
/** Pmus con la vía ocluida; con flujo, ≈ 8 (E-148). */
const A0 = 9.6;
const FR = 15;
const FASE_S = 0.5;
const esfuerzo = (chemo?: EffortParams['chemo']): EffortParams => ({
  enabled: true,
  amplitude: A0,
  ratePerMin: FR,
  tiS: 0.8,
  phaseS: FASE_S,
  shape: 'riseRelax',
  ...(chemo ? { chemo } : {}),
});

/** Avanza el generador hasta `hastaS` con una PaCO₂ dada por `pa(t)`; devuelve el pico de Pmus de cada esfuerzo. */
function picos(g: EffortGenerator, pa: (t: number) => number, desdeS: number, hastaS: number): number[] {
  const periodo = 60 / FR;
  const out: number[] = [];
  let k = -1,
    pico = 0;
  for (let t = desdeS; t < hastaS; t += DT) {
    g.chemoStep(DT, pa(t), 40);
    const kk = Math.floor((t - FASE_S) / periodo);
    if (kk !== k) {
      if (k >= 0) out.push(pico);
      k = kk;
      pico = 0;
    }
    pico = Math.max(pico, g.pmusAt(t));
  }
  return out;
}

describe('IQ-01 · el quimiorreceptor del generador', () => {
  it('factor 1 a la PaCO₂ habitual, 0 en el umbral apneico y por debajo, lineal entre ambos y con tope', () => {
    const casos: [number, number][] = [
      [40, 1],
      [37, 0.5],
      [40 - DEFAULT_CHEMO.gapMmHg, 0],
      [30, 0],
      [43, 1.5],
      [70, DEFAULT_CHEMO.maxFactor],
    ];
    for (const [pa, f] of casos) {
      const g = new EffortGenerator(esfuerzo({}));
      for (let t = 0; t < 400; t += DT) g.chemoStep(DT, pa, 40);
      expect(g.chemoFactor, `PaCO₂ ${pa}`).toBeCloseTo(f, 3);
      expect(g.chemoPaco2!).toBeCloseTo(pa, 3);
    }
  });
  it('en el umbral apneico no hay esfuerzo: la Pmus queda plana', () => {
    const g = new EffortGenerator(esfuerzo({}));
    const p = picos(g, () => 33, 0, 400);
    expect(Math.max(...p.slice(-20))).toBe(0);
  });
  it('el receptor ve la PaCO₂ con retardo y luego la filtra con su constante de tiempo', () => {
    const g = new EffortGenerator(esfuerzo({ delayS: 6, tauS: 20 }));
    const pa = (t: number): number => (t < 10 ? 40 : 34);
    let t = 0;
    for (; t < 15.9; t += DT) g.chemoStep(DT, pa(t), 40);
    expect(g.chemoFactor).toBeCloseTo(1, 6); // 10 s + 6 de retardo: aún no lo ha visto
    for (; t < 36; t += DT) g.chemoStep(DT, pa(t), 40);
    expect(g.chemoFactor).toBeCloseTo(Math.exp(-1), 2); // una constante de tiempo después
  });
  it('el factor se fija al empezar cada esfuerzo: dentro de un pulso no cambia', () => {
    const conSalto = new EffortGenerator(esfuerzo({ delayS: 0, tauS: 0.5 }));
    const sinSalto = new EffortGenerator(esfuerzo({ delayS: 0, tauS: 0.5 }));
    // Esfuerzo que empieza en 20,5 s (fase 0,5, período 4): la PaCO₂ cae al umbral a mitad del pulso.
    for (let t = 0; t < 24.4; t += DT) {
      conSalto.chemoStep(DT, t < 20.8 ? 40 : 30, 40);
      sinSalto.chemoStep(DT, 40, 40);
      expect(conSalto.pmusAt(t), `t ${t.toFixed(3)}`).toBeCloseTo(sinSalto.pmusAt(t), 9);
    }
    // El siguiente esfuerzo (24,5 s) ya lleva el factor nuevo.
    let p = 0;
    for (let t = 24.4; t < 26; t += DT) {
      conSalto.chemoStep(DT, 30, 40);
      p = Math.max(p, conSalto.pmusAt(t));
    }
    expect(p).toBe(0);
  });
  it('sin `chemo` el generador no cambia: la misma Pmus con cualquier PaCO₂', () => {
    const a = new EffortGenerator(esfuerzo());
    const b = new EffortGenerator(esfuerzo());
    for (let t = 0; t < 60; t += DT) {
      a.chemoStep(DT, 20 + t, 40);
      expect(a.pmusAt(t)).toBe(b.pmusAt(t));
    }
    expect(a.chemoFactor).toBe(1);
    expect(a.chemoPaco2).toBeNull();
  });
});

describe('IQ-04 · lo que una mutación dejaba pasar (revisión física)', () => {
  it('los valores por omisión son los del banco: brecha 6, retardo 6 s, τ 20 s, tope 3 y sin piso', () => {
    expect(DEFAULT_CHEMO).toEqual({ gapMmHg: 6, delayS: 6, tauS: 20, maxFactor: 3, minFactor: 0 });
    const g = new EffortGenerator(esfuerzo({}));
    for (let t = 0; t < 400; t += DT) g.chemoStep(DT, 70, 40);
    expect(g.chemoFactor).toBeCloseTo(3, 6);
  });
  it('al encenderse, el receptor parte de la PaCO₂ habitual con su retardo lleno: la PaCO₂ de ahora llega a los 6 s', () => {
    // Revisión física: la cola del retardo se llenaba con la primera PaCO₂ y el retardo no existía al empezar.
    const g = new EffortGenerator(esfuerzo({}));
    for (let t = 0; t < 5.9; t += DT) g.chemoStep(DT, 25, 40);
    expect(g.chemoPaco2!).toBeCloseTo(40, 6);
    expect(g.chemoFactor).toBeCloseTo(1, 6);
    for (let t = 5.9; t < 20; t += DT) g.chemoStep(DT, 25, 40);
    expect(g.chemoPaco2!).toBeLessThan(35);
  });
  it('un tope que no es el de omisión se respeta', () => {
    for (const maxFactor of [1.5, 2]) {
      const g = new EffortGenerator(esfuerzo({ maxFactor }));
      for (let t = 0; t < 400; t += DT) g.chemoStep(DT, 70, 40);
      expect(g.chemoFactor).toBeCloseTo(maxFactor, 6);
    }
  });
  it('con variabilidad el impulso también escala cada esfuerzo: en el umbral apneico no hay ninguno', () => {
    const variable = (chemo?: EffortParams['chemo']): EffortParams => ({
      ...esfuerzo(chemo),
      variability: { amplitudeFrac: 0.12, periodFrac: 0.1 },
    });
    const g = new EffortGenerator(variable({}), 7);
    let max = 0;
    for (let t = 0; t < 400; t += DT) {
      g.chemoStep(DT, 33, 40);
      if (t > 300) max = Math.max(max, g.pmusAt(t));
    }
    expect(max).toBe(0);
    // A la PaCO₂ habitual, el mismo esfuerzo que sin impulso (misma semilla, mismos sorteos).
    const a = new EffortGenerator(variable({}), 7);
    const b = new EffortGenerator(variable(), 7);
    for (let t = 0; t < 120; t += DT) {
      a.chemoStep(DT, 40, 40);
      expect(a.pmusAt(t)).toBeCloseTo(b.pmusAt(t), 9);
    }
  });
  it('la contracción espiratoria activa se escala con el mismo factor que la inspiratoria', () => {
    const conEsp = (chemo: EffortParams['chemo']): EffortParams => ({ ...esfuerzo(chemo), expAmplitude: 2, expTiS: 0.6 });
    const minimo = (paco2: number): number => {
      const g = new EffortGenerator(conEsp({}));
      let min = 0;
      for (let t = 0; t < 400; t += DT) {
        g.chemoStep(DT, paco2, 40);
        if (t > 300) min = Math.min(min, g.pmusAt(t));
      }
      return min;
    };
    // El valle es la cola de la relajación más el pulso espiratorio: los dos escalan con f, así que f = 0,5 lo reduce a
    // la mitad (con el pulso espiratorio sin escalar, el valle bajaría más que eso).
    expect(minimo(40)).toBeLessThan(-1);
    expect(minimo(37)).toBeCloseTo(0.5 * minimo(40), 3);
    expect(minimo(33)).toBe(0); // en el umbral, tampoco espiración activa
  });
  it('la PaCO₂ habitual es la del paciente, no 40: un retenedor crónico (60) respira con su amplitud a 60', () => {
    const base = defaultInit({});
    const sim = new Simulator(
      defaultInit({
        patient: { ...SANO, gas: { paco2Basal: 60, hco3: 32 } },
        effort: esfuerzo({}),
        sensors: { fio2TauS: 6, fio2Bias: 0, flowNoiseFraction: 0 },
        settings: { ...base.settings, ...PS(8) },
      }),
      REFERENCE_PROFILE,
    );
    expect(sim.gas.paco2).toBe(60); // la gasometría parte de la habitual
    sim.run(10_000);
    expect(sim.effort.chemoPaco2!).toBeGreaterThan(58);
    expect(sim.effort.chemoFactor).toBeGreaterThan(0.8);
    expect(sim.effort.chemoFactor).toBeLessThan(1.2); // con 40 de referencia sería el tope (3)
  });
  it('si el impulso se enciende con la gasometría aún fijando su equilibrio, el receptor espera a que termine', () => {
    const base = defaultInit({});
    const sim = new Simulator(
      defaultInit({
        patient: { ...SANO },
        effort: esfuerzo(),
        sensors: { fio2TauS: 6, fio2Bias: 0, flowNoiseFraction: 0 },
        settings: { ...base.settings, ...PS(8) },
      }),
      REFERENCE_PROFILE,
    );
    expect(sim.gas.fijandoEquilibrio).toBe(true);
    sim.run(1_000);
    expect(sim.command({ type: 'setEffort', params: { chemo: {} } }).accepted).toBe(true);
    sim.run(9_000);
    expect(sim.effort.chemoPaco2).toBeNull(); // aún dentro de los 20 s
    sim.run(20_000);
    expect(sim.effort.chemoPaco2).not.toBeNull();
  });
});

describe('IQ-05 · piso de vigilia (`minFactor`, E-150)', () => {
  const factor = (chemo: EffortParams['chemo'], paco2: number): number => {
    const g = new EffortGenerator(esfuerzo(chemo));
    for (let t = 0; t < 400; t += DT) g.chemoStep(DT, paco2, 40);
    return g.chemoFactor;
  };
  it('con piso 1 la hipocapnia no baja el esfuerzo, y sobre la habitual sube con la misma pendiente', () => {
    for (const paco2 of [20, 34, 38, 40]) expect(factor({ minFactor: 1 }, paco2), `PaCO₂ ${paco2}`).toBeCloseTo(1, 3);
    for (const paco2 of [42, 46]) expect(factor({ minFactor: 1 }, paco2)).toBeCloseTo(factor({}, paco2), 6);
    expect(factor({ minFactor: 1, gapMmHg: 13 }, 53)).toBeCloseTo(2, 3);
  });
  it('un piso intermedio deja esfuerzo bajo el umbral apneico, y no cambia lo que hay entre ambos', () => {
    expect(factor({ minFactor: 0.4 }, 25)).toBeCloseTo(0.4, 6);
    expect(factor({ minFactor: 0.4 }, 38)).toBeCloseTo(factor({}, 38), 6);
  });
});

describe('IQ-02 · validación', () => {
  it('acepta los valores por omisión y rechaza los que salen de su rango', () => {
    expect(validateEffort(esfuerzo({}))).toEqual([]);
    expect(validateEffort(esfuerzo({ ...DEFAULT_CHEMO }))).toEqual([]);
    expect(validateEffort(esfuerzo({ gapMmHg: 1 })).join()).toMatch(/brecha/);
    expect(validateEffort(esfuerzo({ delayS: 31 })).join()).toMatch(/retardo/);
    expect(validateEffort(esfuerzo({ tauS: 0 })).join()).toMatch(/constante/);
    expect(validateEffort(esfuerzo({ maxFactor: 0.5 })).join()).toMatch(/factor/);
    expect(validateEffort(esfuerzo({ minFactor: 1 }))).toEqual([]);
    for (const minFactor of [-0.1, 1.1, Number.NaN]) expect(validateEffort(esfuerzo({ minFactor })).join()).toMatch(/piso/);
    expect(validateEffort({ ...esfuerzo(), chemo: 3 as never }).join()).toMatch(/objeto/);
  });
});

/** Paciente de mecánica normal (la de SC-19 y del banco), sin ruido ni variabilidad: los recuentos son exactos. */
const SANO: PatientParams = { crs: 0.05, rInsp: 10, rExp: 10, r2: 0, p0: 0 };
const PS = (psupport: number): Partial<VcSettings> => ({
  mode: 'CPAP_PS',
  psupport,
  expTriggerPct: 0.25,
  riseMs: 100,
  peep: 5,
  pmax: 40,
  flowTrigger: 2 / 60,
  biasFlow: 4 / 60,
  minRate: 'off',
  apneaTimeS: 20,
  backupPinsp: 12,
  backupTinspS: 1,
});
const VC: Partial<VcSettings> = { mode: 'AC_VC', vt: 0.5, rr: 12, ie: 1 / 2, peep: 5, flowTrigger: 2 / 60 };

interface Medida {
  paco2: number;
  paco2PP: number;
  amp: number;
  respaldo: boolean;
  /** Fracción de los esfuerzos (≥ 0,5 cmH₂O) que dispararon una respiración en su primer segundo. */
  disparados: number;
  breaths: Simulator['breaths'];
}

/** 300 s con PS 8, confirmar la programación de prueba, 600 s, y medir los últimos 300 (como el banco). */
function lazo(prog: Partial<VcSettings>, chemo: EffortParams['chemo'] | undefined, ef: EffortParams = esfuerzo(chemo)): Medida {
  const base = defaultInit({});
  const sim = new Simulator(
    defaultInit({
      patient: { ...SANO },
      effort: ef,
      sensors: { fio2TauS: 6, fio2Bias: 0, flowNoiseFraction: 0 },
      settings: { ...base.settings, ...PS(8) },
    }),
    REFERENCE_PROFILE,
  );
  const periodo = 60 / FR;
  sim.run(300_000);
  sim.command({ type: 'confirmSettings', changes: prog });
  sim.run(300_000);
  const pa: number[] = [];
  const amps: { t: number; a: number }[] = [];
  let respaldo = false;
  while (sim.simTimeMs < 900_000) {
    const t0 = sim.simTimeMs / 1000;
    const k = Math.floor((t0 - FASE_S) / periodo);
    let pico = 0;
    while (Math.floor((sim.simTimeMs / 1000 - FASE_S) / periodo) === k && sim.simTimeMs < 900_000) {
      sim.step();
      pico = Math.max(pico, sim.effort.pmusOcluidaAt(sim.simTimeMs / 1000));
      respaldo ||= Boolean(sim.controller.respaldoActivo);
    }
    pa.push(sim.gas.paco2);
    if (t0 > 600.5 && sim.simTimeMs < 900_000) amps.push({ t: FASE_S + (k * 60) / FR, a: pico });
  }
  const disparos = sim.breaths
    .filter((b) => b.startSimTimeMs >= 600_000 && (b.type === 'spontaneous' || b.type === 'assisted'))
    .map((b) => b.startSimTimeMs / 1000);
  const reales = amps.filter((e) => e.a >= 0.5);
  const ok = reales.filter((e) => disparos.some((t) => t >= e.t && t <= e.t + 1)).length;
  return {
    paco2: pa.reduce((s, x) => s + x, 0) / pa.length,
    paco2PP: Math.max(...pa) - Math.min(...pa),
    amp: amps.reduce((s, e) => s + e.a, 0) / Math.max(1, amps.length),
    respaldo,
    disparados: reales.length ? ok / reales.length : 0,
    breaths: sim.breaths,
  };
}

describe('IQ-03 · el lazo cerrado en el motor (valores por omisión)', () => {
  it('apagado: sin `chemo` (o con la clave vacía) el esfuerzo es el de siempre, aunque la PaCO₂ se aparte', () => {
    // La huella HUE-01 lo fija para los escenarios existentes; aquí, con una PaCO₂ lejos de la habitual (PS 12 ≈ 25).
    const a = lazo(PS(12), undefined);
    const b = lazo(PS(12), undefined, { ...esfuerzo(), chemo: undefined });
    expect(b.breaths).toEqual(a.breaths);
    expect(a.amp).toBeCloseTo(A0, 6);
    expect(a.paco2).toBeLessThan(28);
    const c = lazo(PS(12), {});
    expect(c.breaths).not.toEqual(a.breaths); // y con él, no
  });
  for (const [nombre, prog] of [
    ['PS 5', PS(5)],
    ['PS 8', PS(8)],
    ['PS 10', PS(10)],
    ['A/C VC 500 × 12', VC],
  ] as const)
    it(`zona rítmica estable, ${nombre}: sin respiración periódica, respaldo ni esfuerzos perdidos`, () => {
      const r = lazo(prog, {});
      expect(r.paco2PP, 'PaCO₂ pico a pico').toBeLessThan(2);
      expect(r.respaldo).toBe(false);
      expect(r.disparados).toBe(1);
      expect(r.paco2).toBeGreaterThan(36);
      expect(r.paco2).toBeLessThan(43);
    });
  it('infraasistencia (PS 5): el esfuerzo sube y la PaCO₂ sube menos que con el impulso fijo', () => {
    const fijo = lazo(PS(5), undefined);
    const quimico = lazo(PS(5), {});
    expect(fijo.paco2).toBeGreaterThan(46);
    expect(quimico.amp).toBeGreaterThan(1.1 * A0);
    expect(quimico.paco2).toBeLessThan(fijo.paco2 - 4);
    expect(quimico.paco2).toBeGreaterThan(40);
  });
  for (const ps of [15, 20])
    it(`sobreasistencia (PS ${ps}): el esfuerzo cae, llega la apnea y el respaldo, y la PaCO₂ apenas baja`, () => {
      const fijo = lazo(PS(ps), undefined);
      const quimico = lazo(PS(ps), {});
      expect(fijo.paco2).toBeLessThan(23); // 22,2 con soporte 15 (E-148)
      expect(fijo.respaldo).toBe(false);
      expect(quimico.respaldo).toBe(true);
      expect(quimico.amp).toBeLessThan(0.3 * A0);
      expect(quimico.paco2).toBeGreaterThan(34);
      expect(quimico.paco2).toBeLessThan(40);
    });
});
