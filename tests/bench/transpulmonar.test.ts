import { describe, expect, it } from 'vitest';
import type { PatientParams, ProcedureResult } from '../../src/domain/types';
import { CARDIAC_REFERENCE } from '../../src/domain/mechanicsPresets';
import { pleuralTransmission } from '../../src/engine/circulation';
import {
  alveolarPressure,
  cardiacPressure,
  chestWallCompliance,
  esophagealPressure,
  PES_OFFSET_CMH2O,
  transpulmonaryPressure,
} from '../../src/engine/patient';
import { Simulator } from '../../src/engine/simulator';
import { REFERENCE_PROFILE, defaultInit } from '../../src/profiles';
import { findScenario } from '../../src/scenarios';
import { BENCH_PATIENT, BENCH_SETTINGS, benchSim } from '../helpers';

// BM-PL · pulmón y pared torácica por separado. La presión esofágica y la transpulmonar son un canal DERIVADO: se leen
// del estado del modelo y no lo realimentan (la huella HUE-01 no cambia). Pes = pesOffset + V/Ccw − Pmus (con el latido
// en la Pmus) y PL = Palv − Pes. Con la pared lineal, un cambio pasivo de presión se reparte ΔPL = ΔP·(1 − Crs/Ccw).

type Bloqueo = ProcedureResult;
function bloqueo(sim: Simulator, kind: 'inspHold' | 'expHold', durationS: number): Bloqueo {
  const previo = sim.procedures.last[kind];
  expect(sim.command({ type: 'requestHold', kind, durationS }).accepted).toBe(true);
  for (let i = 0; i < 20_000 && sim.procedures.last[kind] === previo; i++) sim.step();
  return sim.procedures.last[kind]!;
}
const valor = (b: Bloqueo, k: string): number => {
  const s = b.values[k];
  expect(s?.quality, `${k}: ${s?.reason}`).toBe('valid');
  return s!.value!;
};

/** El caso CC-03 con su mecánica y sus ajustes, VT 600 mL y la pared indicada (L/cmH₂O). */
function cc03(ccwL: number): Simulator {
  const sc = findScenario('CC-03')!;
  const base = defaultInit();
  return new Simulator(
    defaultInit({
      patient: { ...sc.patient, circulation: { chestWallComplianceL: ccwL } },
      effort: sc.effort,
      sensors: sc.sensors,
      settings: { ...base.settings, ...sc.settings, vt: 0.6 },
    }),
    REFERENCE_PROFILE,
  );
}

describe('BM-PL-01 · funciones puras', () => {
  it('Pes = pesOffset + V/Ccw − Pmus; Palv = Pel − Pmus; PL = Palv − Pes', () => {
    expect(PES_OFFSET_CMH2O).toBeLessThan(0);
    expect(esophagealPressure(0.5, 0.2, 0)).toBeCloseTo(PES_OFFSET_CMH2O + 2.5, 12);
    expect(esophagealPressure(0.5, 0.2, 4)).toBeCloseTo(PES_OFFSET_CMH2O + 2.5 - 4, 12);
    expect(alveolarPressure(15, 4)).toBe(11);
    expect(transpulmonaryPressure(11, 2)).toBe(9);
    // La Pmus (y el latido) actúa sobre la pleura: se cancela en la PL, que sólo depende del volumen.
    const pl = (pmus: number): number => transpulmonaryPressure(alveolarPressure(10, pmus), esophagealPressure(0.5, 0.2, pmus));
    expect(pl(7)).toBeCloseTo(pl(0), 12);
    expect(cardiacPressure({}, 0.3)).toBe(0);
    expect(cardiacPressure({ cardiac: { hz: 1, amplitude: 0.5 } }, 0.25)).toBeCloseTo(0.5, 12);
  });
  it('la pared es un solo parámetro: el de la circulación, con el adulto por omisión', () => {
    expect(chestWallCompliance({})).toBe(0.2);
    expect(chestWallCompliance({ circulation: { chestWallComplianceL: 0.067 } })).toBe(0.067);
  });
});

describe('BM-PL-02 · VC pasiva: ΔPL = ΔP·(1 − Crs/Ccw)', () => {
  for (const ccw of [0.2, 0.1, 0.067])
    it(`banco lineal, Crs 50 y Ccw ${ccw * 1000} mL/cmH₂O: error < 1e-9`, () => {
      const sim = benchSim({ patient: { ...BENCH_PATIENT, circulation: { chestWallComplianceL: ccw } } });
      sim.run(10_000);
      const esp = bloqueo(sim, 'expHold', 3);
      sim.run(2_000);
      const ins = bloqueo(sim, 'inspHold', 2);
      const dp = valor(ins, 'driving');
      expect(ins.values.driving!.reason).toContain('PEEPtot');
      const cociente = 1 - BENCH_PATIENT.crs / ccw;
      expect(Math.abs(valor(ins, 'deltaPl') - dp * cociente)).toBeLessThan(1e-9);
      expect(Math.abs(valor(ins, 'plPlat') - valor(ins, 'pplat') * cociente)).toBeLessThan(1e-9);
      // ΔPes/ΔP es la fracción de la presión alveolar que llega a la pleura: la misma transmisión de la circulación.
      const transmision = (valor(ins, 'pesPlat') - valor(esp, 'pesEe')) / dp;
      expect(Math.abs(transmision - pleuralTransmission(BENCH_PATIENT.crs, ccw))).toBeLessThan(1e-9);
      expect(Math.abs(transmision - sim.frame().truth.circ!.transmission)).toBeLessThan(1e-9);
      // PL teleespiratoria por el método directo: PEEPtot − Pes,ee, y con P0 = 0 es (V/Crs − V/Ccw) − pesOffset.
      expect(valor(esp, 'plEe')).toBeCloseTo(valor(esp, 'peepTot') - valor(esp, 'pesEe'), 12);
      expect(valor(esp, 'plEe')).toBeGreaterThan(0);
    });
});

describe('BM-PL-03 · CC-03 con VT 600: la misma Pplat, otra PL según la pared', () => {
  const medir = (ccw: number): Bloqueo => {
    const sim = cc03(ccw);
    sim.run(20_000);
    return bloqueo(sim, 'inspHold', 3);
  };
  const normal = medir(0.2),
    rigida = medir(0.067);
  for (const [ccw, b] of [
    [0.2, normal],
    [0.067, rigida],
  ] as const)
    it(`Ccw ${Math.round(ccw * 1000)} mL/cmH₂O: ΔPL = ΔP·(1 − Cstat/Ccw) y PL,plat = Pplat·(1 − Cstat/Ccw)`, () => {
      const cstat = valor(b, 'cstat');
      expect(Math.abs(valor(b, 'deltaPl') - valor(b, 'driving') * (1 - cstat / ccw))).toBeLessThan(1e-6);
      expect(Math.abs(valor(b, 'plPlat') - valor(b, 'pplat') * (1 - cstat / ccw))).toBeLessThan(1e-6);
    });
  it('la Pplat y la ΔP no cambian con la pared; la PL sí: ≈ 29 con la pared normal y ≈ 20,4 con la rígida', () => {
    expect(valor(rigida, 'pplat')).toBe(valor(normal, 'pplat'));
    expect(valor(normal, 'pplat')).toBeCloseTo(33.3, 1);
    expect(valor(normal, 'plPlat')).toBeCloseTo(29.0, 1);
    expect(valor(rigida, 'plPlat')).toBeCloseTo(20.4, 1);
    expect(valor(rigida, 'deltaPl')).toBeLessThan(valor(normal, 'deltaPl'));
  });
});

describe('BM-PL-04 · PS con esfuerzo: el pulmón ve más que la vía aérea (P-SILI)', () => {
  /** Excursiones de la última ventana de 8 s, paso a paso, del cuadro del motor. */
  function excursiones(amplitude: number): { dPaw: number; dPl: number; dPes: number } {
    const sim = benchSim({
      settings: { ...BENCH_SETTINGS, mode: 'CPAP_PS', psupport: 5, peep: 5 },
      effort: { enabled: amplitude > 0, amplitude, ratePerMin: 15, tiS: 1, phaseS: 0.5, shape: 'riseRelax' },
    });
    sim.run(20_000);
    const pl: number[] = [],
      pes: number[] = [],
      paw: number[] = [];
    for (let i = 0; i < 8_000 / sim.clock.dtMs; i++) {
      sim.step();
      const f = sim.frame();
      pl.push(f.truth.pl);
      pes.push(f.truth.pes);
      paw.push(f.live.paw);
    }
    const rango = (x: number[]): number => Math.max(...x) - Math.min(...x);
    return { dPaw: Math.max(...paw) - 5, dPl: rango(pl), dPes: rango(pes) };
  }
  it('Pmus 15 y PS 5: ΔPL > ΔPva, y la Pes baja con el músculo', () => {
    const e = excursiones(15);
    expect(e.dPaw).toBeCloseTo(5, 1);
    expect(e.dPl).toBeGreaterThan(e.dPaw);
    expect(e.dPl).toBeGreaterThan(10);
    expect(e.dPes).toBeGreaterThan(5);
  });
});

describe('BM-PL-05 · sin músculo, la Pes sólo sigue al volumen y al latido', () => {
  it('Pes − (pesOffset + V/Ccw) es exactamente −latido en cada paso de la VC pasiva', () => {
    const sim = benchSim({ patient: { ...BENCH_PATIENT, cardiac: CARDIAC_REFERENCE } });
    let peor = 0;
    for (let i = 0; i < 4_000; i++) {
      sim.step();
      const t = sim.frame().truth;
      const resto = t.pes - (PES_OFFSET_CMH2O + t.vAbsL / t.chestWallL);
      peor = Math.max(peor, Math.abs(resto + cardiacPressure(t.patient, sim.simTimeMs / 1000)));
    }
    expect(peor).toBeLessThan(1e-12);
  });
  for (const [nombre, cardiac] of [
    ['sin latido', undefined],
    ['con latido', CARDIAC_REFERENCE],
  ] as const)
    it(`en una oclusión espiratoria larga, ${nombre}: la Pes no se mueve salvo el latido`, () => {
      const patient: PatientParams = { ...BENCH_PATIENT, ...(cardiac ? { cardiac } : {}) };
      const sim = benchSim({ patient });
      sim.run(10_000);
      sim.command({ type: 'requestHold', kind: 'expHold', durationS: 6 });
      for (let i = 0; i < 5_000 && sim.frame().live.phase !== 'holdExp'; i++) sim.step();
      sim.run(2_000); // la espiración ya terminó de vaciar: el volumen está quieto
      const pes: number[] = [];
      for (let i = 0; i < 3_000 / sim.clock.dtMs; i++) {
        sim.step();
        expect(sim.frame().live.phase).toBe('holdExp');
        pes.push(sim.frame().truth.pes);
      }
      const rango = Math.max(...pes) - Math.min(...pes);
      if (cardiac) expect(rango).toBeCloseTo(2 * cardiac.amplitude, 2);
      else expect(rango).toBeLessThan(1e-6);
    });
});

describe('BM-PL-06 · la transmisión pleural de la circulación no cambia', () => {
  // Gasto de CC-04 a los 90 s medido ANTES de este cambio (motor 0.9.1, mismo código de circulación): la circulación
  // lee la misma pared que la Pes y sus números no se mueven.
  for (const [ccw, gasto, transmision] of [
    [undefined, 5.1363314716, 0.15],
    [0.067, 4.44643963596, 0.44776119403],
  ] as const)
    it(`CC-04 ${ccw ? 'con pared rígida' : 'con la pared por omisión'}: GC ${gasto} L/min`, () => {
      const sc = findScenario('CC-04')!;
      const base = defaultInit();
      const sim = new Simulator(
        defaultInit({
          patient: ccw ? { ...sc.patient, circulation: { chestWallComplianceL: ccw } } : sc.patient,
          effort: sc.effort,
          sensors: sc.sensors,
          settings: { ...base.settings, ...sc.settings },
        }),
        REFERENCE_PROFILE,
      );
      sim.run(90_000);
      const f = sim.frame();
      expect(f.truth.circ!.cardiacOutputLMin).toBeCloseTo(gasto, 9);
      expect(f.truth.circ!.transmission).toBeCloseTo(transmision, 9);
      expect(f.truth.chestWallL).toBe(ccw ?? 0.2);
    });
  it('endurecer la pared con una orden mueve a la vez la Pes y la transmisión pleural', () => {
    const sim = benchSim();
    sim.run(4_000);
    const antes = sim.frame().truth;
    sim.command({ type: 'setPatient', params: { circulation: { chestWallComplianceL: 0.067 } } });
    sim.step();
    const despues = sim.frame().truth;
    expect(despues.chestWallL).toBe(0.067);
    expect(despues.circ!.transmission).toBeCloseTo(pleuralTransmission(0.05, 0.067), 12);
    expect(despues.circ!.transmission).toBeGreaterThan(antes.circ!.transmission);
    expect(despues.pes - PES_OFFSET_CMH2O).toBeCloseTo(despues.vAbsL / 0.067, 9);
  });
});

describe('BM-PL-07 · la PL no se publica cuando la oclusión no separa pulmón y pared', () => {
  it('con músculo durante la oclusión: la PEEPtot del equipo sí, la PL no (esfuerzoDuranteBloqueo)', () => {
    const sim = benchSim({ effort: { enabled: true, amplitude: 0.5, ratePerMin: 60, tiS: 0.5, phaseS: 0, shape: 'halfSine' } });
    sim.run(10_000);
    const b = bloqueo(sim, 'expHold', 3);
    expect(b.passiveMechanicsValid).toBe(false);
    expect(b.values.plEe!.value).toBeNull();
    expect(b.values.plEe!.reason).toBe(b.quality === 'valid' ? 'esfuerzoDuranteBloqueo' : b.reason);
  });
  it('con una pared tan distensible como el sistema entero: paredFueraDelModelo', () => {
    const sim = benchSim({ patient: { ...BENCH_PATIENT, circulation: { chestWallComplianceL: 0.05 } } });
    sim.run(10_000);
    const ins = bloqueo(sim, 'inspHold', 2);
    expect(ins.values.pplat!.quality).toBe('valid');
    expect(ins.values.deltaPl!.value).toBeNull();
    expect(ins.values.plPlat!.reason).toBe('paredFueraDelModelo');
  });
});
