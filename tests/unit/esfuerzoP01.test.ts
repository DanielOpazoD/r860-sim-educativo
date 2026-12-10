import { describe, expect, it } from 'vitest';
import type { EffortParams, VcSettings } from '../../src/domain/types';
import { EffortGenerator } from '../../src/engine/effort';
import type { Simulator } from '../../src/engine/simulator';
import { SCENARIOS } from '../../src/scenarios';
import { humanReason } from '../../src/ui/humanize';
import { BENCH_SETTINGS, benchSim } from '../helpers';

// P01-01 · el esfuerzo de cada escenario es coherente con su impulso. Telias et al. 2020 (C15): P0.1 ≤ 1,0 cmH₂O
// identifica esfuerzo bajo (PTP esofágico ≤ 50 cmH₂O·s/min) y P0.1 > 3,5 esfuerzo alto (PTP ≥ 200). El P0.1 implícito es
// la Pmus a los 100 ms de empezar el esfuerzo (vía aérea ocluida, sin flujo) y el PTP, la integral de la Pmus positiva en
// un minuto. Un escenario no puede tener las dos medidas en franjas opuestas, salvo la excepción registrada (U-55).

type Franja = 'bajo' | 'intermedio' | 'alto';
const porP01 = (p: number): Franja => (p <= 1 ? 'bajo' : p > 3.5 ? 'alto' : 'intermedio');
const porPtp = (p: number): Franja => (p <= 50 ? 'bajo' : p >= 200 ? 'alto' : 'intermedio');
/** Excepciones conocidas, cada una con su vacío: si se recalibra el escenario, hay que sacarlo de aquí. */
const EXCEPCIONES: Record<string, string> = { 'SC-18': 'U-55' };

const conEsfuerzo = SCENARIOS.filter((s) => s.effort?.enabled && s.effort.amplitude > 0);

function medir(id: string) {
  const e = SCENARIOS.find((s) => s.id === id)!.effort!;
  const g = new EffortGenerator({ ...e, variability: undefined }, 1);
  const p01 = g.pmusAt(e.phaseS + 0.1);
  let ptp = 0;
  for (let t = e.phaseS; t < e.phaseS + 60; t += 0.001) ptp += Math.max(0, g.pmusAt(t)) * 0.001;
  return { p01, ptp };
}

describe('P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020)', () => {
  it('hay escenarios con esfuerzo que comprobar', () => expect(conEsfuerzo.length).toBeGreaterThanOrEqual(5));
  for (const s of conEsfuerzo)
    it(`${s.id} · ${s.name}`, () => {
      const { p01, ptp } = medir(s.id);
      const a = porP01(p01),
        b = porPtp(ptp);
      const opuestas = (a === 'bajo' && b === 'alto') || (a === 'alto' && b === 'bajo');
      expect(opuestas, `P0.1 ${p01.toFixed(2)} (${a}) frente a PTP ${ptp.toFixed(0)} (${b})`).toBe(s.id in EXCEPCIONES);
    });
  it('el esfuerzo débil (SC-05) es bajo por las dos medidas', () => {
    const { p01, ptp } = medir('SC-05');
    expect(porP01(p01)).toBe('bajo');
    expect(porPtp(ptp)).toBe('bajo');
  });
});

// P01-02 · la maniobra P0.1 del equipo (URM SW10 7-10, E-136): la vía se ocluye en la espiración con el flujo casi
// anulado, el inicio del esfuerzo se busca en la Pva y la P0.1 es lo que cae en los 100 ms siguientes. Sin flujo la Pva
// es Pel(V) − Pmus con V constante, así que la P0.1 medida debe ser la del perfil del esfuerzo a 100 ms de su inicio.
const PS: VcSettings = { ...BENCH_SETTINGS, mode: 'CPAP_PS', psupport: 10, biasFlow: 4 / 60 };

/** Pide la P0.1 pasado el arranque y avanza hasta su resultado. */
function medirP01(sim: Simulator, esperaS = 5) {
  sim.run(6_000);
  const r = sim.command({ type: 'requestHold', kind: 'p01', durationS: esperaS });
  expect(r.accepted, r.reason).toBe(true);
  const t0 = sim.simTimeMs;
  while (!sim.procedures.last.p01 && sim.simTimeMs - t0 < 30_000) sim.step();
  return sim.procedures.last.p01!;
}

describe('P01-02 · la P0.1 medida con la vía ocluida es la del esfuerzo a 100 ms', () => {
  // El inicio del esfuerzo cae entre dos pasos del motor (fase 2,5013 s, no múltiplo de 4 ms): así se prueba también
  // que el inicio se sitúa dentro del paso y no en la muestra anterior, que restaba hasta 0,06 cmH₂O.
  const base: EffortParams = { enabled: true, amplitude: 8, ratePerMin: 15, tiS: 0.8, phaseS: 2.5013 };
  const casos = [
    // riseRelax: A·sin(πτ/2Ti) hasta el pico (effort.ts, riseRelaxPulse) → 8·sin(π·0,1/1,6) = 1,5607
    { forma: 'riseRelax' as const, esperada: 8 * Math.sin((Math.PI * 0.1) / (2 * 0.8)) },
    // halfSine: A·sin(πτ/Ti) (effort.ts, pulse) → 8·sin(π·0,1/0,8) = 3,0615
    { forma: 'halfSine' as const, esperada: 8 * Math.sin((Math.PI * 0.1) / 0.8) },
  ];
  for (const { forma, esperada } of casos)
    for (const [modo, settings] of [
      ['A/C VC', BENCH_SETTINGS],
      ['CPAP/PS', PS],
    ] as const)
      it(`${forma} de 8 cmH₂O y Ti 0,8 s en ${modo}: P0.1 ${esperada.toFixed(2)} ± 0,05`, () => {
        const effort = { ...base, shape: forma };
        // La referencia también sale del generador del motor: así la cifra analítica y el perfil no pueden separarse.
        expect(new EffortGenerator(effort, 1).pmusAt(base.phaseS + 0.1)).toBeCloseTo(esperada, 6);
        const sim = benchSim({ effort, settings: { ...settings } });
        const h = medirP01(sim);
        expect(h.kind).toBe('p01');
        expect(h.quality, String(h.reason)).toBe('valid');
        expect(h.values.p01!.quality).toBe('valid');
        expect(Math.abs(h.values.p01!.value! - esperada)).toBeLessThanOrEqual(0.05);
        // La medida lleva su hora y una oclusión corta: 100 ms desde el inicio del esfuerzo, no la espera máxima.
        expect(h.wallTimeMs).toBeGreaterThan(0);
        expect(h.actualDurationS!).toBeLessThan(5);
        expect(h.actualDurationS! - h.values.p01OnsetS!.value!).toBeCloseTo(0.1, 2);
        // Y la ventilación sigue.
        const n = sim.breaths.length;
        sim.run(10_000);
        expect(sim.breaths.length - n).toBeGreaterThanOrEqual(2);
      });

  it('sin esfuerzo (Pmus 0) no hay P0.1: «sin esfuerzo detectado», y vuelve a ventilar tras la espera', () => {
    const sim = benchSim();
    const h = medirP01(sim, 3);
    expect(h.quality).toBe('invalid');
    expect(h.reason).toBe('sinEsfuerzoDetectado');
    expect(humanReason(h.reason)).toBe('sin esfuerzo detectado');
    expect(h.values.p01!.value).toBeNull();
    expect(h.actualDurationS!).toBeCloseTo(3, 6);
    const n = sim.breaths.length;
    sim.run(8_000);
    expect(sim.breaths.length - n).toBeGreaterThanOrEqual(2);
  });

  it('en CPAP/PS antes del primer ciclo se rechaza «sin respiración en curso», como el bloqueo espiratorio', () => {
    const sim = benchSim({ effort: { ...base, phaseS: 0.5, shape: 'riseRelax' }, settings: { ...PS } });
    const r = sim.command({ type: 'requestHold', kind: 'p01', durationS: 5 });
    expect(r.accepted).toBe(false);
    expect(r.reason).toMatch(/Sin respiración en curso/);
  });

  it('comparte la máquina de estados de los bloqueos: cola única, cancelación en cola y en curso, espera, duración validada', () => {
    const sim = benchSim();
    sim.run(6_000);
    expect(sim.command({ type: 'requestHold', kind: 'p01', durationS: 1 }).accepted).toBe(false); // fuera de 2–10 s
    expect(sim.command({ type: 'requestHold', kind: 'p01', durationS: 11 }).accepted).toBe(false);
    expect(sim.command({ type: 'requestHold', kind: 'p01', durationS: 4 }).accepted).toBe(true);
    // Un segundo bloqueo, de cualquier tipo, no entra mientras la P0.1 espera en cola.
    expect(sim.command({ type: 'requestHold', kind: 'expHold', durationS: 3 }).accepted).toBe(false);
    expect(sim.command({ type: 'cancelProcedure' }).accepted).toBe(true);
    expect(sim.frame().procedure.hold).toBeNull();
    // En curso: cancelada con motivo.
    sim.command({ type: 'requestHold', kind: 'p01', durationS: 4 });
    while (sim.frame().procedure.hold?.phase !== 'running') sim.step();
    sim.command({ type: 'cancelProcedure' });
    expect(sim.procedures.last.p01!.phase).toBe('cancelled');
    expect(sim.procedures.last.p01!.reason).toBe('canceladoPorUsuario');
    // La espera la detiene igual que a los bloqueos.
    sim.command({ type: 'requestHold', kind: 'p01', durationS: 4 });
    while (sim.frame().procedure.hold?.phase !== 'running') sim.step();
    sim.command({ type: 'enterStandby' });
    expect(sim.procedures.last.p01!.reason).toBe('cancelledByStandby');
    expect(sim.frame().procedure.hold).toBeNull();
  });
});

// P01-03 · el bloqueo espiratorio con esfuerzo no da PEEPi, pero sí la ΔPocc (Bertoni 2019, C20): la mayor caída de la
// Pva bajo la PEEP total con la vía ocluida. El fisiólogo midió −7,94 y el motor la descartaba como meseta perturbada.
describe('P01-03 · ΔPocc del bloqueo espiratorio con esfuerzo', () => {
  it('con Pmus 8 la ΔPocc es válida e igual a la Pva mínima menos la PEEP total; la PEEPi sigue inválida con motivo', () => {
    const effort: EffortParams = { enabled: true, amplitude: 8, ratePerMin: 12, tiS: 0.8, phaseS: 2.5, shape: 'riseRelax' };
    const sim = benchSim({ effort });
    sim.run(4_000);
    expect(sim.command({ type: 'requestHold', kind: 'expHold', durationS: 6 }).accepted).toBe(true);
    // Lo que se ve en la curva: la Pva de cada paso de la oclusión, y el esfuerzo del modelo en ese instante.
    const traza: { paw: number; pmus: number }[] = [];
    while (!sim.procedures.last.expHold) {
      sim.step();
      if (sim.controller.phase === 'holdExp') traza.push({ paw: sim.controller.paw, pmus: sim.effort.pmusAt(sim.simTimeMs / 1000) });
    }
    const e = sim.procedures.last.expHold;
    expect(e.quality).toBe('invalid');
    expect(e.reason).toBe('mesetaPerturbada');
    expect(e.values.peepi!.value).toBeNull();
    expect(e.values.peepi!.reason).toBe('mesetaPerturbada');
    // La oclusión (de 8 a 14 s) empieza a mitad de un esfuerzo (7,5 s) y contiene uno entero (12,5 s). PEEP total: la Pva
    // relajada justo antes del esfuerzo entero; mínimo: el de ese esfuerzo.
    const k = traza.findIndex((m, i) => i > 0 && traza[i - 1]!.pmus <= 1e-9 && m.pmus > 1e-9);
    expect(k).toBeGreaterThan(0);
    const peepTot = traza[k - 1]!.paw;
    const minimo = Math.min(...traza.slice(k).map((m) => m.paw));
    const d = e.values.dPocc!;
    expect(d.quality).toBe('valid');
    // Tolerancia 0,01: la ΔPocc y esta cuenta leen las mismas muestras de 4 ms (en la oclusión no hay sub-pasos) y la Pva
    // relajada de un compartimento lineal ocluido es plana; sólo el redondeo puede separarlas.
    expect(Math.abs(d.value! - (minimo - peepTot))).toBeLessThanOrEqual(0.01);
    // Sin compliance de circuito el músculo ocluido no mueve volumen: la caída es su pico entero.
    expect(d.value!).toBeCloseTo(-8, 1);
  });

  it('sin esfuerzo la PEEP total es válida y la ΔPocc no: «sin esfuerzo detectado»', () => {
    const sim = benchSim();
    sim.run(4_000);
    sim.command({ type: 'requestHold', kind: 'expHold', durationS: 3 });
    while (!sim.procedures.last.expHold) sim.step();
    const e = sim.procedures.last.expHold;
    expect(e.quality).toBe('valid');
    expect(e.values.dPocc!.quality).toBe('invalid');
    expect(e.values.dPocc!.reason).toBe('sinEsfuerzoDetectado');
  });
});
