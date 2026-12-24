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
import { HELP } from '../../src/ui/help';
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
  it('la Pplat y la ΔP no cambian con la pared; la PL sí: ≈ 29 con la pared normal y ≈ 20 con la rígida', () => {
    expect(valor(rigida, 'pplat')).toBe(valor(normal, 'pplat'));
    // Un bloqueo suelto: el latido llega a cada uno en otra fase (E-155). La media la fija BM-PL-09.
    expect(Math.abs(valor(normal, 'pplat') - 33.4)).toBeLessThan(0.3);
    expect(Math.abs(valor(normal, 'plPlat') - 29.1)).toBeLessThan(0.3);
    expect(Math.abs(valor(rigida, 'plPlat') - 20.4)).toBeLessThan(0.3);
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
  it('Pmus 20 ocluida y PS 5: ΔPL > ΔPva, y la Pes baja con el músculo', () => {
    const e = excursiones(20);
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
    [undefined, 5.14532755179, 0.15],
    [0.067, 4.47329360669, 0.44776119403],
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
  // Un esfuerzo débil y lento: la oclusión sale VÁLIDA para el equipo (la presión no se mueve lo bastante para
  // rechazarla) pero el músculo estuvo activo, así que sólo la regla `esfuerzoDuranteBloqueo` frena la PL. Con un esfuerzo
  // fuerte el propio bloqueo sale inválido y la prueba no distinguiría si la regla existe.
  const debil = { enabled: true, amplitude: 0.1, ratePerMin: 10, tiS: 0.5, phaseS: 0, shape: 'halfSine' } as const;
  it('bloqueo espiratorio válido con músculo: la PEEPtot del equipo sí, la PL,ee no (esfuerzoDuranteBloqueo)', () => {
    const sim = benchSim({ effort: debil });
    sim.run(10_000);
    const b = bloqueo(sim, 'expHold', 3);
    expect(b.quality).toBe('valid');
    expect(b.passiveMechanicsValid).toBe(false);
    expect(b.values.peepTot!.value).not.toBeNull();
    for (const k of ['pesEe', 'plEe']) {
      expect(b.values[k]!.value, k).toBeNull();
      expect(b.values[k]!.reason, k).toBe('esfuerzoDuranteBloqueo');
    }
  });
  it('bloqueo inspiratorio válido con músculo: la Pplat sí, la PL de meseta y la ΔPL no (esfuerzoDuranteBloqueo)', () => {
    // A 30/min el esfuerzo de 0,5 s cae dentro de cada oclusión de 2 s (a 10 o 20/min, con FR 15, cae siempre fuera).
    const sim = benchSim({ effort: { ...debil, ratePerMin: 30 } });
    sim.run(10_000);
    const b: Bloqueo | null = bloqueo(sim, 'inspHold', 2);
    expect(b!.quality).toBe('valid');
    expect(b!.passiveMechanicsValid).toBe(false);
    expect(b!.values.pplat!.value).not.toBeNull();
    for (const k of ['pesPlat', 'plPlat', 'deltaPl']) {
      expect(b!.values[k]!.value, k).toBeNull();
      expect(b!.values[k]!.reason, k).toBe('esfuerzoDuranteBloqueo');
    }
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

describe('BM-PL-08 · VC disparada por el paciente: la referencia de la Pes es la del músculo relajado', () => {
  // Sin bloqueo espiratorio previo, ΔPes se toma contra la Pes del inicio de la inspiración. Esa respiración la disparó
  // un esfuerzo, así que en ese instante la Pmus ya es > 0: la referencia debe leerse con el músculo relajado al mismo
  // volumen (la Pes,ee basal que toma el clínico), no con la Pmus del disparo, que inflaría ΔPes y hundiría la ΔPL.
  for (const amplitude of [4, 8])
    it(`Pmus ${amplitude}, oclusión pasiva de una respiración asistida: ΔPL = ΔP·(1 − Crs/Ccw)`, () => {
      const ccw = 0.2;
      const sim = benchSim({
        patient: { ...BENCH_PATIENT, circulation: { chestWallComplianceL: ccw } },
        settings: { ...BENCH_SETTINGS, assistControl: true, rr: 4, vt: 0.5, peep: 5 },
        effort: { enabled: true, amplitude, ratePerMin: 6, tiS: 0.5, phaseS: 0, shape: 'halfSine' },
      });
      sim.run(30_000);
      let ins: Bloqueo | null = null;
      for (let i = 0; i < 6 && !(ins?.quality === 'valid' && ins.passiveMechanicsValid); i++) ins = bloqueo(sim, 'inspHold', 2);
      expect(ins!.passiveMechanicsValid).toBe(true);
      sim.run(16_000); // el registro de la respiración se cierra al terminar su espiración
      expect(sim.breaths.find((r) => r.breathId === ins!.breathId)?.type).toBe('assisted');
      expect(ins!.values.deltaPl!.reason).toContain('inicio de esa inspiración');
      const dp = valor(ins!, 'driving');
      const cociente = 1 - BENCH_PATIENT.crs / ccw;
      // La diferencia que queda es la del volumen que el esfuerzo movió antes del disparo (centésimas).
      expect(Math.abs(valor(ins!, 'deltaPl') - dp * cociente)).toBeLessThan(0.1);
      expect(Math.abs(valor(ins!, 'plPlat') - valor(ins!, 'pplat') * cociente)).toBeLessThan(0.15);
    });
});

describe('BM-PL-09 · PL,ee + ΔPL es la PL de meseta directa; la de cociente de elastancias es otra cifra', () => {
  // Los dos métodos clínicos dan cifras distintas y la tabla lo dice. La PL,ee (directa) más la ΔPL es la PL de meseta
  // DIRECTA, Pplat − Pes,plat, la que dibuja la curva al final de la oclusión; la PL de meseta de la tabla es la del
  // cociente de elastancias, Pplat·(1 − ΔPes/ΔP), menor mientras la Pes,ee no sea cero.
  for (const ccw of [0.2, 0.067])
    it(`CC-03, VT 600, Ccw ${Math.round(ccw * 1000)}: identidad exacta y la curva coincide con la directa`, () => {
      const sim = cc03(ccw);
      sim.run(20_000);
      const esp = bloqueo(sim, 'expHold', 4);
      sim.run(2_000);
      const ins = bloqueo(sim, 'inspHold', 3);
      const directa = valor(ins, 'pplat') - valor(ins, 'pesPlat');
      expect(valor(esp, 'plEe') + valor(ins, 'deltaPl')).toBeCloseTo(directa, 9);
      expect(valor(ins, 'plPlat')).toBeLessThan(directa - 0.5);
      // La curva al final de la oclusión es la directa salvo el latido (CC-03 late con 0,45 cmH₂O).
      expect(Math.abs(sim.frame().truth.pl - directa)).toBeLessThan(0.5);
    });
  // Las cifras que citan la ayuda de la PL de meseta y docs/03 §8: la media de 24 pares de bloqueos en momentos distintos.
  // Cada uno se aparta hasta 0,3 por la fase del latido (E-155).
  for (const [ccw, ...cifras] of [
    [0.2, 11.6, 19.7, 31.3, 29],
    [0.067, 7.5, 13.8, 21.3, 20.3],
  ] as const)
    it(`CC-03, VT 600, Ccw ${Math.round(ccw * 1000)}: la media de 24 bloqueos es la de los textos, ${cifras.join(' · ')}`, () => {
      const suma = [0, 0, 0, 0];
      for (let i = 0; i < 24; i++) {
        const sim = cc03(ccw);
        sim.run(20_000 + i * 1_132);
        const esp = bloqueo(sim, 'expHold', 4);
        // La pausa entre los dos cambia, como las del alumno: con una fija, sus fases quedarían atadas.
        sim.run(2_000 + ((i * 7) % 24) * 332);
        const ins = bloqueo(sim, 'inspHold', 3);
        const directa = valor(ins, 'pplat') - valor(ins, 'pesPlat');
        [valor(esp, 'plEe'), valor(ins, 'deltaPl'), directa, valor(ins, 'plPlat')].forEach((x, k) => (suma[k]! += x / 24));
      }
      cifras.forEach((c, k) => expect(Math.abs(suma[k]! - c), `cifra ${k}: ${suma[k]!.toFixed(2)}`).toBeLessThan(0.1));
      if (ccw === 0.2) {
        const es = (x: number): string => String(x).replace('.', ',');
        expect(JSON.stringify(HELP)).toContain(`${es(cifras[0])} + ${es(cifras[1])} = ${es(cifras[2])}`);
      }
    });
});

describe('BM-PL-10 · con una pared más distensible que el sistema, la curva no publica un pulmón imposible', () => {
  // Pared lineal con Ccw ≤ Crs: la PL bajaría al inflar (compliance pulmonar negativa). El canal se apaga (NaN, la
  // curva no lo dibuja) con el mismo tope que la tabla y la transmisión pleural: Crs/Ccw ≥ 0,9.
  for (const ccw of [0.03, 0.05])
    it(`Crs 50, Ccw ${ccw * 1000}: Pes y PL son NaN en el cuadro y en el anillo; la PL,ee tampoco se publica`, () => {
      const sim = benchSim({ patient: { ...BENCH_PATIENT, circulation: { chestWallComplianceL: ccw } } });
      sim.run(8_000);
      const f = sim.frame();
      expect(Number.isNaN(f.truth.pl)).toBe(true);
      expect(Number.isNaN(f.truth.pes)).toBe(true);
      expect(Array.from(f.samples.pl).every((x) => Number.isNaN(x))).toBe(true);
      expect(Array.from(f.samples.pes).every((x) => Number.isNaN(x))).toBe(true);
      const esp = bloqueo(sim, 'expHold', 3);
      expect(esp.values.peepTot!.value).not.toBeNull();
      expect(esp.values.plEe!.value).toBeNull();
      expect(esp.values.plEe!.reason).toBe('paredFueraDelModelo');
    });
  it('en el límite de dentro (Crs/Ccw < 0,9) la PL sube con el volumen en toda la respiración', () => {
    const sim = benchSim({ patient: { ...BENCH_PATIENT, circulation: { chestWallComplianceL: 0.06 } } });
    sim.run(8_000);
    const pares: [number, number][] = [];
    for (let i = 0; i < 4_000 / sim.clock.dtMs; i++) {
      sim.step();
      pares.push([sim.frame().truth.vAbsL, sim.frame().truth.pl]);
    }
    pares.sort((a, b) => a[0] - b[0]);
    const [vMin, plMin] = pares[0]!,
      [vMax, plMax] = pares[pares.length - 1]!;
    expect(vMax - vMin).toBeGreaterThan(0.3);
    expect(plMax).toBeGreaterThan(plMin);
  });
});
