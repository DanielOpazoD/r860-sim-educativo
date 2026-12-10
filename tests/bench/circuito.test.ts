import { describe, it, expect } from 'vitest';
import { benchSim, runUntilBreath, BENCH_PATIENT, BENCH_SETTINGS, BENCH_SENSORS } from '../helpers';
import { ACTUATOR_MAX_FLOW_LPS } from '../../src/engine/controller';

// BM-CC · compliance del circuito. Pulmón lineal C = 50 mL/cmH₂O, R = 10, PEEP 5, VC VT 500, Ti 1 s con pausa 0,3 s y
// circuito compresible Cc = 2 mL/cmH₂O. El sensor es de la máquina: el VTi mostrado sigue siendo el ajustado, pero el
// pulmón recibe menos y la Cstat medida por bloqueo sale ≈ C + Cc (punto docente del banco).
const simCc = () =>
  benchSim({
    patient: { ...BENCH_PATIENT, circuitComplianceLPerCmH2O: 0.002 },
    settings: { ...BENCH_SETTINGS, pausePct: 0.3 },
    sensors: { ...BENCH_SENSORS },
  });

describe('BM-CC circuito compresible', () => {
  it('el pulmón recibe ≈ VT·C/(C+Cc) y la meseta baja acorde', () => {
    const sim = simCc();
    runUntilBreath(sim, 4);
    const last = sim.breaths.length;
    expect(last).toBeGreaterThanOrEqual(4);
    // Volumen pulmonar por respiración: oscilación de vAbsL durante el último ciclo completo.
    const b = sim.breaths.at(-1)!;
    expect(b.pplatCycle).not.toBeNull();
    // ΔV pulmón = C·(Pplat − p0) − volumen base a PEEP: con p0 = 0 es C·(Pplat − PEEP)… mejor midiendo el balance:
    // entregado 500 mL = ΔV_pulmón + Cc·(Pplat − PEEP_exp). Con valores esperados: 480,8 + 2·9,62 ≈ 500.
    const vtPulmonMl = b.pplatCycle! * 0.05 * 1000 - (5 - 0) * 0.05 * 1000; // C·Pplat − C·PEEP
    expect(vtPulmonMl).toBeCloseTo((500 * 50) / 52, -1); // 480,8 mL ± ~1 % (tolerancia en la precisión del toBeCloseTo decimal)
    const pplatSobrePeep = b.pplatCycle! - 5;
    expect(pplatSobrePeep).toBeCloseTo(9.62, 1);
    // VTe de pantalla: el gas comprimido vuelve por la válvula espiratoria.
    expect(b.vtExp * 1000).toBeGreaterThan(500 * 0.98);
    expect(b.vtExp * 1000).toBeLessThan(500 * 1.02);
  });

  it('la Cstat del bloqueo inspiratorio sale ≈ C + Cc', () => {
    const sim = simCc();
    runUntilBreath(sim, 3);
    expect(sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 3 }).accepted).toBe(true);
    runUntilBreath(sim, 5);
    const r = sim.procedures.last.inspHold!;
    expect(r.values.cstat?.quality).toBe('valid');
    expect(r.values.cstat!.value! * 1000).toBeCloseTo(52, 0);
  });

  it('la descompresión al espirar nunca supera el tope del actuador', () => {
    const sim = simCc();
    runUntilBreath(sim, 2);
    // Vigila el primer tramo de la espiración siguiente: la salida del gas comprimido se reparte en varios pasos.
    const breathsAntes = sim.breaths.length;
    let qMin = 0;
    let enExp = false;
    for (let i = 0; i < 4000 && !(enExp && sim.breaths.length > breathsAntes); i++) {
      sim.step();
      if (sim.controller.phase === 'exp') {
        enExp = true;
        qMin = Math.min(qMin, sim.controller.q);
      }
    }
    expect(enExp).toBe(true);
    expect(Math.abs(qMin)).toBeLessThanOrEqual(ACTUATOR_MAX_FLOW_LPS + 1e-9);
  });
});

// BM-CC-VE · circuito compresible con tejido viscoelástico. Durante una oclusión el gas del pulmón más el del circuito
// no cambia: no entra ni sale nada. Antes el reparto partía de la Pva del paso anterior, que con E2 incluye la presión
// viscoelástica: cada paso de 4 ms metía Cc·Pvisc de gas que no venía de ninguna parte y el pulmón divergía.
describe('BM-CC-VE circuito compresible con tejido viscoelástico', () => {
  const simVe = (extra: Record<string, unknown> = {}) =>
    benchSim({
      patient: { ...BENCH_PATIENT, circuitComplianceLPerCmH2O: 0.002, eVisc: 3, tauViscS: 1.1 },
      settings: { ...BENCH_SETTINGS, ...extra },
      sensors: { ...BENCH_SENSORS },
    });
  const gas = (sim: ReturnType<typeof benchSim>): number => sim.patient.vTotal + sim.controller.vCirc;
  /** Recorre la oclusión en curso y devuelve la mayor desviación del gas respecto de su primer paso (mL). */
  function derivaEnOclusion(sim: ReturnType<typeof benchSim>, fases: string[]): { deriva: number; pasos: number } {
    for (let i = 0; i < 20_000 && !fases.includes(sim.controller.phase); i++) sim.step();
    sim.step(); // el primer paso equilibra circuito y pulmón
    const g0 = gas(sim);
    let deriva = 0,
      pasos = 0;
    while (fases.includes(sim.controller.phase) && pasos < 5000) {
      sim.step();
      deriva = Math.max(deriva, Math.abs(gas(sim) - g0) * 1000);
      pasos++;
    }
    return { deriva, pasos };
  }

  it('el bloqueo inspiratorio conserva el gas y la meseta cae hacia la estática', () => {
    const sim = simVe();
    runUntilBreath(sim, 3);
    expect(sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 3 }).accepted).toBe(true);
    const { deriva, pasos } = derivaEnOclusion(sim, ['holdInsp']);
    expect(pasos).toBeGreaterThan(500);
    expect(deriva).toBeLessThan(0.01);
    runUntilBreath(sim, 6);
    const r = sim.procedures.last.inspHold!;
    // Antes el bloqueo topaba Pmáx y salía inválido. Ahora es válido y la Cstat queda cerca de C + Cc = 52: algo por
    // debajo, porque al final de cada espiración el tejido aún no terminó de relajarse (51,1 con bloqueos de 5 a 15 s).
    expect(r.quality).toBe('valid');
    expect(r.values.cstat!.value! * 1000).toBeGreaterThan(50);
    expect(r.values.cstat!.value! * 1000).toBeLessThan(52.5);
  });

  it('el bloqueo espiratorio conserva el gas', () => {
    const sim = simVe();
    runUntilBreath(sim, 3);
    expect(sim.command({ type: 'requestHold', kind: 'expHold', durationS: 3 }).accepted).toBe(true);
    const { deriva, pasos } = derivaEnOclusion(sim, ['holdExp']);
    expect(pasos).toBeGreaterThan(500);
    expect(deriva).toBeLessThan(0.01);
  });

  it('con pausa en cada ciclo el VT espirado iguala al inspirado', () => {
    const sim = simVe({ pausePct: 0.3 });
    runUntilBreath(sim, 12);
    for (const b of sim.breaths.slice(-6)) expect(Math.abs(b.vtExp - b.vtInsp) * 1000).toBeLessThan(2);
  });
});
