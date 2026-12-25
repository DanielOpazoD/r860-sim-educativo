import { describe, expect, it } from 'vitest';
import { validatePatientParams } from '../../src/domain/validation';
import { Simulator } from '../../src/engine/simulator';
import { defaultInit, REFERENCE_PROFILE } from '../../src/profiles';
import { SCENARIOS } from '../../src/scenarios';
import { BENCH_PATIENT, BENCH_SETTINGS, benchSim, runUntilBreath } from '../helpers';

// Fuga en la pieza en Y (E-088): un orificio, Q = Q10·(Py/10)^0,56 (E-104). Lo que entrega el ventilador no es lo que
// recibe el pulmón, la PEEP depende del flujo de base y el sensor de flujo ve la fuga como si fuera el paciente.

/** 4,4 L/min a 10 cmH₂O: ≈ 3 L/min a la PEEP de 5 y ≈ 5,5 a 15, como un orificio. */
const FUGA = { ...BENCH_PATIENT, leakLpmAt10: 4.4 };
/** Mínimo de Pva y máximo de flujo «hacia el paciente» durante las espiraciones, tras `breaths` respiraciones. */
function espiraciones(sim: ReturnType<typeof benchSim>, breaths: number): { pawMin: number; qMax: number } {
  let pawMin = Infinity,
    qMax = -Infinity;
  while (sim.breaths.length < breaths) {
    sim.step();
    const f = sim.frame();
    if (f.live.phase === 'exp') {
      pawMin = Math.min(pawMin, f.live.paw);
      qMax = Math.max(qMax, f.live.flowLps);
    }
  }
  return { pawMin, qMax };
}

describe('LEAK-01 · lo entregado no es lo recibido', () => {
  it('VC con fuga 4,4 L/min a 10 cmH₂O: VTi es el programado, VTe lo que vuelve, y la diferencia es la fuga', () => {
    const sim = benchSim({ patient: FUGA, settings: { ...BENCH_SETTINGS, assistControl: true, biasFlow: 4 / 60, flowTrigger: 4 / 60 } });
    runUntilBreath(sim, 7);
    // Gas perdido por la fuga durante la respiración 8 entera, con la ley del orificio a la presión del nodo.
    let fugaL = 0;
    while (sim.breaths.length < 8) {
      sim.step();
      fugaL += sim.patient.leakFlow(sim.frame().live.paw) * 0.004;
    }
    const b = sim.breaths.at(-1)!;
    expect(b.vtInsp).toBeCloseTo(0.5, 6); // el ventilador entrega lo programado, fuga incluida
    expect(b.vtExp / b.vtInsp).toBeGreaterThan(0.48);
    expect(b.vtExp / b.vtInsp).toBeLessThan(0.58);
    const m = sim.frame().metrics;
    expect(m.leakPct!.value!).toBeGreaterThan(0.42);
    // En régimen el pulmón no acumula: VTi − VTe es toda la fuga del ciclo, la de la inspiración y la que se lleva el
    // flujo de base en la espiración (el sensor integra el flujo con su signo), no una parte de ella.
    const prev = sim.breaths.at(-2)!;
    expect(Math.abs(b.truthVStartL - prev.truthVStartL)).toBeLessThan(0.005);
    expect(Math.abs(b.vtInsp - b.vtExp - fugaL) / fugaL).toBeLessThan(0.03);
    // La presión pico baja: parte del flujo no llega al pulmón.
    expect(b.ppeak).toBeLessThan(18);
    expect(b.ppeak).toBeGreaterThan(14);
  });

  it('sin fuga nada cambia: el registro es el de siempre', () => {
    const con = benchSim({ patient: { ...BENCH_PATIENT, leakLpmAt10: 0 } });
    const sin = benchSim();
    runUntilBreath(con, 6);
    runUntilBreath(sin, 6);
    for (let i = 0; i < 6; i++) {
      const a = con.breaths[i]!,
        b = sin.breaths[i]!;
      expect(a.vtInsp).toBeCloseTo(b.vtInsp, 9);
      expect(a.vtExp).toBeCloseTo(b.vtExp, 9);
      expect(a.ppeak).toBeCloseTo(b.ppeak, 9);
      expect(a.peepe).toBeCloseTo(b.peepe, 9);
    }
    expect(con.frame().metrics.leakPct!.value!).toBeLessThan(1e-9);
  });
});

describe('LEAK-06 · la fuga es un orificio: crece con la raíz de la presión, no en proporción', () => {
  it('reproduce la curva presión-flujo publicada de un orificio calibrado (ResMed AirFit F20) con error ≤ 3 %', () => {
    // Guía de usuario de la mascarilla, «Pressure-flow curve» (C13): 37 L/min a 10 cmH₂O.
    const F20: [number, number][] = [
      [3, 19],
      [8, 32],
      [12, 41],
      [16, 48],
      [20, 54],
      [24, 60],
      [30, 69],
      [40, 82],
    ];
    const sim = benchSim({ patient: { ...BENCH_PATIENT, leakLpmAt10: 37 } });
    for (const [p, q] of F20) expect(Math.abs((sim.patient.leakFlow(p) * 60) / q - 1), `${p} cmH₂O`).toBeLessThan(0.03);
    // Una ley lineal con el mismo punto a 10 cmH₂O se equivoca en más de la mitad a 40.
    expect(Math.abs((37 * 40) / 10 / 82 - 1)).toBeGreaterThan(0.5);
  });

  it('es simétrica: si el nodo queda bajo el ambiente entra aire; sin fuga, nada', () => {
    const sim = benchSim({ patient: FUGA });
    expect(sim.patient.leakFlow(-5)).toBeCloseTo(-sim.patient.leakFlow(5), 12);
    expect(sim.patient.leakFlow(5) / sim.patient.leakFlow(10)).toBeCloseTo(Math.pow(0.5, 0.56), 12);
    expect(benchSim().patient.leakFlow(10)).toBe(0);
  });
});

describe('LEAK-07 · la curva de volumen es la del equipo: con fuga no vuelve a cero', () => {
  it('sube a lo entregado, termina la espiración en VTi − VTe y se reinicia al empezar la respiración siguiente', () => {
    const sim = benchSim({ patient: FUGA, settings: { ...BENCH_SETTINGS, assistControl: false, biasFlow: 4 / 60 } });
    runUntilBreath(sim, 5);
    let max = -Infinity,
      ultimo = 0,
      finEsp = 0;
    const n = sim.breaths.length;
    while (sim.breaths.length === n) {
      finEsp = ultimo;
      sim.step();
      ultimo = sim.frame().live.volTidalL;
      max = Math.max(max, ultimo);
    }
    const b = sim.breaths.at(-1)!;
    expect(max).toBeCloseTo(b.vtInsp, 3); // la curva llega a lo que entregó el ventilador, fuga incluida
    // Al empezar la respiración siguiente la curva ya se reinició; un paso antes valía lo que no volvió.
    expect(ultimo).toBeLessThan(0.01);
    expect(finEsp).toBeCloseTo(b.vtInsp - b.vtExp, 2);
    expect(finEsp).toBeGreaterThan(0.15);
    // Sin fuga, la curva vuelve a cero: es el volumen del pulmón.
    const sin = benchSim({ settings: { ...BENCH_SETTINGS, assistControl: false } });
    runUntilBreath(sin, 5);
    const bs = sin.breaths.at(-1)!;
    expect(bs.vtInsp - bs.vtExp).toBeLessThan(0.001);
  });
});

describe('LEAK-02 · la PEEP se sostiene mientras el flujo de base cubra la fuga', () => {
  it('con base 4 L/min y fuga de 3 a la PEEP la Pva espiratoria queda en 5; con base 2 cae por debajo de 4', () => {
    // Sin disparo asistido: se mira la espiración entera (con umbral ≤ fuga la fuga dispararía y la cortaría antes).
    const cubre = benchSim({ patient: FUGA, settings: { ...BENCH_SETTINGS, rr: 10, assistControl: false, biasFlow: 4 / 60 } });
    const noCubre = benchSim({ patient: FUGA, settings: { ...BENCH_SETTINGS, rr: 10, assistControl: false, biasFlow: 2 / 60 } });
    const a = espiraciones(cubre, 6),
      b = espiraciones(noCubre, 6);
    expect(a.pawMin).toBeGreaterThan(4.95);
    expect(cubre.breaths.at(-1)!.peepe).toBeCloseTo(5, 1);
    // Sin flujo de base suficiente el nodo baja hasta que la base iguala la fuga: 2 = 4,4·(Py/10)^0,56 → Py = 2,45 cmH₂O.
    // El pulmón alimenta la fuga mientras se vacía, así que en 4,5 s de espiración la Pva llega a ≈ 4,3 y sigue bajando.
    expect(b.pawMin).toBeLessThan(4.5);
    expect(b.pawMin).toBeGreaterThan(2.45);
    // Una fuga grande que el flujo de base no cubre (23 L/min a 10 cmH₂O, ≈ 15,6 a la PEEP) hunde la PEEP sólo hasta donde
    // el pulmón, al vaciarse, la sostiene; mientras
    // la Pva no caiga 3 bajo la programada el disparo sigue evaluándose y la fuga dispara sin parar (sin compensación, es lo que
    // pasa). La inhibición del disparo con el circuito sin presión la comprueba LEAK-05 con la desconexión.
    const grande = benchSim({
      patient: { ...BENCH_PATIENT, leakLpmAt10: 23 },
      settings: { ...BENCH_SETTINGS, rr: 10, assistControl: true, biasFlow: 2 / 60, flowTrigger: 2 / 60 },
    });
    const c = espiraciones(grande, 8);
    expect(c.pawMin).toBeLessThan(4);
    expect(grande.breaths.filter((x) => x.type === 'assisted').length).toBeGreaterThanOrEqual(4);
  });
});

describe('LEAK-03 · autodisparo: el sensor ve la fuga como si fuera el paciente', () => {
  it('paciente pasivo, fuga 3 L/min a la PEEP y umbral 2: asistidas; umbral 4: ninguna', () => {
    const auto = benchSim({ patient: FUGA, settings: { ...BENCH_SETTINGS, assistControl: true, biasFlow: 4 / 60, flowTrigger: 2 / 60 } });
    runUntilBreath(auto, 8);
    expect(auto.breaths.filter((b) => b.type === 'assisted').length).toBeGreaterThanOrEqual(5);
    expect(auto.frame().metrics.rr!.value!).toBeGreaterThan(17); // programadas 15/min
    const { qMax } = espiraciones(auto, 10);
    expect(qMax * 60).toBeGreaterThanOrEqual(2); // el flujo medido en espiración es la fuga
    const quieto = benchSim({ patient: FUGA, settings: { ...BENCH_SETTINGS, assistControl: true, biasFlow: 4 / 60, flowTrigger: 4 / 60 } });
    runUntilBreath(quieto, 8);
    expect(quieto.breaths.every((b) => b.type === 'mandatory')).toBe(true);
  });
});

describe('LEAK-04 · en soporte la fuga retrasa el ciclado: el flujo medido no cae al umbral', () => {
  it('la inspiración soportada dura más con fuga que sin ella', () => {
    const PS = {
      ...BENCH_SETTINGS,
      mode: 'CPAP_PS' as const,
      psupport: 10,
      expTriggerPct: 0.25,
      riseMs: 100,
      biasFlow: 4 / 60,
      flowTrigger: 3 / 60,
      backupPinsp: 12,
      backupTinspS: 1,
      apneaTimeS: 20,
    };
    const esfuerzo = { enabled: true, amplitude: 8, ratePerMin: 15, tiS: 0.8, phaseS: 0.5 };
    const ti = (patient: typeof BENCH_PATIENT): number => {
      const sim = benchSim({ effort: esfuerzo, settings: PS, patient });
      runUntilBreath(sim, 8);
      const b = sim.breaths.slice(3).filter((x) => x.type === 'spontaneous');
      expect(b.length).toBeGreaterThan(2);
      return b.reduce((a, x) => a + x.tInspS, 0) / b.length;
    };
    // El sensor ve el flujo del paciente más la fuga (≈ 5,5 L/min a 15 cmH₂O): tarda más en caer al 25 % del pico.
    expect(ti(FUGA)).toBeGreaterThan(ti(BENCH_PATIENT) + 0.03);
  });
});

describe('LEAK-05 · desconexión: sin presión, sin volumen, alarma alta que se resuelve al reconectar', () => {
  it('con el circuito abierto Ppico < 1 y VTe ≈ 0; la alarma se activa, y al cerrar el circuito se resuelve y queda por reconocer', () => {
    const sim = benchSim({ settings: { ...BENCH_SETTINGS, assistControl: true, biasFlow: 4 / 60, flowTrigger: 2 / 60 } });
    runUntilBreath(sim, 3);
    expect(sim.command({ type: 'setPatient', params: { disconnected: true } }).accepted).toBe(true);
    runUntilBreath(sim, 6);
    const b = sim.breaths.at(-1)!;
    expect(b.ppeak).toBeLessThan(1);
    expect(b.vtExp).toBeLessThan(0.005);
    expect(b.type).toBe('mandatory'); // sin PEEP en el circuito no se evalúa el disparo: nada de tormenta de autodisparos
    const a = sim.alarms.get('disconnect')!;
    expect(a.conditionActive).toBe(true);
    expect(a.priority).toBe('high');
    expect(sim.alarms.bar().color).toBe('red');
    expect(sim.alarms.get('vteLow')!.conditionActive).toBe(true);
    // El equipo la retira de la lista: la desconexión la explica (URM SW10 8-26, «Alarm filters»).
    expect(sim.frame().alarms.find((x) => x.id === 'vteLow')!.filteredBy).toBe('disconnect');
    expect(sim.command({ type: 'setPatient', params: { disconnected: false } }).accepted).toBe(true);
    runUntilBreath(sim, 9);
    expect(sim.alarms.get('disconnect')!.conditionActive).toBe(false);
    expect(sim.alarms.get('disconnect')!.resolvedAtMs).not.toBeNull();
    expect(sim.breaths.at(-1)!.vtExp).toBeGreaterThan(0.45);
    expect(sim.alarms.bar().color).toBe('grey');
    sim.command({ type: 'acknowledgeAlarms' });
    expect(sim.alarms.bar().color).toBe('green');
  });

  it('la fuga se valida en 0–60 L/min y la desconexión es booleana', () => {
    expect(validatePatientParams({ ...BENCH_PATIENT, leakLpmAt10: 70 }).join(' ')).toMatch(/Fuga/);
    expect(validatePatientParams({ ...BENCH_PATIENT, leakLpmAt10: 6 })).toEqual([]);
    expect(benchSim().command({ type: 'setPatient', params: { disconnected: 'sí' as unknown as boolean } }).accepted).toBe(false);
  });
});

describe('LEAK-08 · la fuga medida es la que escapa: un pulmón que se llena no la finge', () => {
  /** Cifra del monitor y gas que escapa de verdad (%), respiración a respiración, en las seis últimas juntas. */
  function medir(
    id: string,
    o: { fuga?: number; peep?: number; soporte?: boolean; espera?: boolean } = {},
  ): { vista: (number | null)[]; real: number[] } {
    const e = SCENARIOS.find((s) => s.id === id)!;
    const base = defaultInit();
    const sim = new Simulator(
      defaultInit({
        patient: { ...e.patient, ...(o.fuga ? { leakLpmAt10: o.fuga } : {}) },
        effort: e.effort,
        sensors: e.sensors,
        settings: { ...base.settings, ...e.settings },
        initialV: e.initialV ?? 'equilibrium',
      }),
      REFERENCE_PROFILE,
    );
    const vista: (number | null)[] = [],
      real: number[] = [],
      ultimas: [number, number][] = [];
    let n = 0,
      escapa = 0,
      cambiado = false,
      esperado = false;
    while (sim.simTimeMs < 100_000) {
      sim.step();
      escapa += sim.patient.leakFlow(sim.controller.paw) * 0.004;
      if (!cambiado && o.peep && sim.simTimeMs >= 40_000) {
        cambiado = true;
        const peep = (sim.frame().settings.peep as number) + o.peep;
        expect(sim.command({ type: 'confirmSettings', changes: { peep } }).accepted, id).toBe(true);
      }
      if (!cambiado && o.soporte && sim.simTimeMs >= 40_000) {
        cambiado = true;
        expect(sim.command({ type: 'confirmSettings', changes: { mode: 'CPAP_PS' } }).accepted, id).toBe(true);
      }
      if (!esperado && o.espera && sim.simTimeMs >= 70_000) {
        esperado = true;
        sim.command({ type: 'enterStandby' });
        sim.run(10_000);
        sim.command({ type: 'startVentilation' });
      }
      if (sim.breaths.length === n) continue;
      n = sim.breaths.length;
      ultimas.push([escapa, sim.breaths.at(-1)!.vtInsp]);
      escapa = 0;
      const [sale, entra] = ultimas.slice(-6).reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
      const v = sim.frame().metrics.leakPct!.value;
      vista.push(v === null ? null : 100 * v);
      real.push((100 * sale) / entra);
    }
    return { vista, real };
  }

  it('sin fuga es 0 con esfuerzos que se apilan, al subir la PEEP y al volver de la espera', () => {
    // VTi − VTe de la última respiración daba hasta 53 % en CC-06, 100 % en SC-18 y en CC-04 al subir la PEEP.
    for (const [id, peep] of [
      ['CC-06', 5],
      ['CC-08', 5],
      ['SC-18', 5],
      ['CC-02', 10],
      ['CC-04', 15],
      ['CC-10', 10],
    ] as const) {
      const { vista } = medir(id, { peep, espera: true });
      const dichas = vista.filter((v) => v !== null);
      expect(dichas.length, id).toBeGreaterThan(10);
      expect(Math.max(...dichas), id).toBeLessThan(0.5); // se escribe en enteros
    }
  });

  it('en apnea el pulmón se vacía sin que ninguna respiración lo cuente, y al entrar el respaldo tampoco es una fuga', () => {
    // CC-02 pasado a CPAP/PS sin esfuerzo: 395 mL salen en los 30 s sin respiraciones, y daban un 21 %.
    for (const id of ['CC-02', 'SC-03']) {
      const { vista } = medir(id, { soporte: true });
      expect(vista.length, id).toBeGreaterThan(15);
      expect(Math.max(...vista.map((v) => v ?? 0)), id).toBeLessThan(0.5);
    }
  });

  it('la cifra declara las respiraciones que junta', () => {
    const sim = benchSim({ patient: FUGA });
    for (const [n, juntas] of [
      [1, 1],
      [4, 4],
      [9, 6],
    ] as const) {
      runUntilBreath(sim, n);
      const rs = sim.breaths.slice(-juntas);
      const { quality, windowMs } = sim.frame().metrics.leakPct!;
      expect(quality).toBe('valid');
      expect(windowMs).toBeCloseTo(
        rs.reduce((s, r) => s + r.endSimTimeMs - r.startSimTimeMs, 0),
        6,
      );
    }
  });

  it('con fuga es el gas que escapa, también con esfuerzos y cuando en la espiración entra más del que sale', () => {
    // Al subir 10 la PEEP con 6 L/min el VTe de CC-05 es negativo: recortado a 0, la cifra decía 77 % y escapaba un 94 %.
    for (const [id, fuga, peep] of [
      ['SC-22', 4.4, 5],
      ['CC-06', 2, 5],
      ['CC-04', 6, 5],
      ['SC-18', 4.4, 5],
      ['CC-02', 0.5, 5],
      ['CC-05', 6, 10],
      ['SC-26', 4.4, 10],
    ] as const) {
      const { vista, real } = medir(id, { fuga, peep });
      expect(vista, id).not.toContain(null);
      const desvio = vista.map((v, i) => (i > 5 ? Math.abs(v! - Math.min(100, real[i]!)) : 0));
      expect(Math.max(...desvio), id).toBeLessThan(0.1);
    }
  });
});
