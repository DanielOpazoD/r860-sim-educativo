import { describe, expect, it, vi } from 'vitest';
import { CARDIAC_REFERENCE } from '../../src/domain/mechanicsPresets';
import type { EffortParams, PatientParams, VcSettings } from '../../src/domain/types';
import { EffortGenerator } from '../../src/engine/effort';
import { Simulator } from '../../src/engine/simulator';
import { defaultInit, REFERENCE_PROFILE } from '../../src/profiles';
import * as analisis from '../../src/engine/breathAnalysis';
import { findScenario, SCENARIOS } from '../../src/scenarios';
import { humanReason } from '../../src/ui/humanize';
import { BENCH_PATIENT, BENCH_SETTINGS, benchSim } from '../helpers';

// La búsqueda del inicio, contada: «un solo inicio» (P01-08) comprueba que la publicación no la repite.
vi.mock('../../src/engine/breathAnalysis', async (original) => {
  const m = await original<typeof analisis>();
  return { ...m, occlusionEffortOnset: vi.fn(m.occlusionEffortOnset) };
});

// P01-01 · el esfuerzo de cada escenario es coherente con su impulso. Telias et al. 2020 (C15): P0.1 ≤ 1,0 cmH₂O
// identifica esfuerzo bajo (PTP esofágico ≤ 50 cmH₂O·s/min) y P0.1 > 3,5 esfuerzo alto (PTP ≥ 200). El P0.1 implícito es
// la Pmus a los 100 ms de empezar el esfuerzo (vía aérea ocluida, sin flujo) y el PTP, la integral de la Pmus positiva en
// un minuto. Un escenario no puede tener las dos medidas en franjas opuestas (SC-18 las tuvo hasta E-148: U-55).

type Franja = 'bajo' | 'intermedio' | 'alto';
const porP01 = (p: number): Franja => (p <= 1 ? 'bajo' : p > 3.5 ? 'alto' : 'intermedio');
const porPtp = (p: number): Franja => (p <= 50 ? 'bajo' : p >= 200 ? 'alto' : 'intermedio');
/** Excepciones conocidas, cada una con su vacío: si se recalibra el escenario, hay que sacarlo de aquí. */
const EXCEPCIONES: Record<string, string> = {};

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
  // que el inicio se sitúa dentro del paso y no en la muestra anterior.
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
      it(`${forma} de 8 cmH₂O y Ti 0,8 s en ${modo}: P0.1 ${esperada.toFixed(2)} ± 0,005`, () => {
        const effort = { ...base, shape: forma };
        // La referencia también sale del generador del motor: así la cifra analítica y el perfil no pueden separarse.
        expect(new EffortGenerator(effort, 1).pmusAt(base.phaseS + 0.1)).toBeCloseTo(esperada, 6);
        const sim = benchSim({ effort, settings: { ...settings } });
        const h = medirP01(sim);
        expect(h.kind).toBe('p01');
        expect(h.quality, String(h.reason)).toBe('valid');
        expect(h.values.p01!.quality).toBe('valid');
        // ± 0,005: sin prolongar la pendiente hasta la base, el inicio cae en la muestra anterior y la P0.1 sale hasta
        // 0,06 baja.
        expect(Math.abs(h.values.p01!.value! - esperada)).toBeLessThanOrEqual(0.005);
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

// P01-04 … P01-08 · lo que también mueve la Pva ocluida (revisión de E-136). Cada caso dejaba una P0.1 o una ΔPocc
// válida y falsa: el latido, una fuga, la espiración activa, un esfuerzo que ya venía en curso al ocluir. Ahora la
// lectura vale sólo con el inicio del esfuerzo a la vista sobre una base estable y sin latido; si no, se invalida con
// su motivo. «Nunca un falso válido»: o la cifra está cerca de la del músculo, o no se publica.

/** Paciente de un escenario o caso con cambios, como lo arranca la app. */
function escenario(
  id: string,
  cambios: { effort?: Partial<EffortParams>; patient?: Partial<PatientParams>; settings?: Partial<VcSettings> } = {},
) {
  const e = findScenario(id)!;
  return new Simulator(
    defaultInit({
      patient: { ...e.patient, ...cambios.patient },
      effort: { ...e.effort, ...cambios.effort },
      sensors: { ...e.sensors },
      settings: { ...defaultInit({}).settings, ...(e.settings ?? {}), ...cambios.settings },
      initialV: e.initialV ?? 'equilibrium',
    }),
    REFERENCE_PROFILE,
  );
}

/**
 * Pide el bloqueo tras `antesMs`, avanza hasta su resultado y devuelve el dato (P0.1 o ΔPocc) con el Pmus del músculo en
 * cada paso de la oclusión (para la referencia). `enLaOclusion` se llama una vez, `trasS` después de ocluir.
 */
function medirOclusion(
  sim: Simulator,
  kind: 'p01' | 'expHold',
  {
    duracionS = 5,
    antesMs = 6_000,
    trasS = 0,
    enLaOclusion,
  }: { duracionS?: number; antesMs?: number; trasS?: number; enLaOclusion?: (s: Simulator) => void } = {},
) {
  sim.run(antesMs);
  const r = sim.command({ type: 'requestHold', kind, durationS: duracionS });
  expect(r.accepted, r.reason).toBe(true);
  const pmus: number[] = [];
  let t0: number | null = null;
  const fin = sim.simTimeMs + 60_000;
  while (!sim.procedures.last[kind] && sim.simTimeMs < fin) {
    sim.step();
    if (sim.controller.phase !== 'holdExp') continue;
    t0 ??= sim.simTimeMs;
    pmus.push(sim.effort.pmusAt(sim.simTimeMs / 1000));
    if (enLaOclusion && sim.simTimeMs - t0 >= trasS * 1000) {
      enLaOclusion(sim);
      enLaOclusion = undefined;
    }
  }
  const res = sim.procedures.last[kind]!;
  const dato = kind === 'p01' ? res.values.p01 : res.values.dPocc;
  return { res, dato: dato!, pmus };
}

const A8: EffortParams = { enabled: true, amplitude: 8, ratePerMin: 15, tiS: 0.8, phaseS: 2.5013, shape: 'riseRelax' };
const P01_A8 = new EffortGenerator(A8, 1).pmusAt(A8.phaseS + 0.1); // 1,5607
const CON_LATIDO: PatientParams = { ...BENCH_PATIENT, cardiac: CARDIAC_REFERENCE };
const CON_FUGA: PatientParams = { ...BENCH_PATIENT, leakLpmAt10: 4.4 };
/** Motivos aceptables con latido: el inicio llegó antes de un ciclo cardíaco de base, o con el esfuerzo en curso. */
const MOTIVOS_LATIDO = ['baseCortaAntesDelEsfuerzo', 'esfuerzoEnCursoAlOcluir'];

describe('P01-04 · con latido la P0.1 se lee sin él, o no se publica', () => {
  // Antes: el retroceso hasta el inicio cruzaba el latido anterior y la caída lo incluía (CC-08: 0,195 frente a 1,527;
  // CC-06: 0,628 frente a 1,261), y el controlador y la publicación buscaban el inicio por separado (2 de 60 acababan en
  // «duración insuficiente»). Error ≤ 0,05 o inválida con motivo, en todas las fases del latido.
  it('banco con el latido de los casos (±0,45 cmH₂O, 80/min): 30 fases', () => {
    let validas = 0;
    for (let k = 0; k < 30; k++) {
      const { dato } = medirOclusion(benchSim({ effort: { ...A8, phaseS: 2.5 + k * 0.025 }, patient: { ...CON_LATIDO } }), 'p01');
      if (dato.quality === 'valid') {
        validas++;
        expect(Math.abs(dato.value! - P01_A8), `fase ${k}`).toBeLessThanOrEqual(0.05);
      } else expect(MOTIVOS_LATIDO, `fase ${k}`).toContain(dato.reason);
    }
    expect(validas).toBeGreaterThanOrEqual(8);
  });

  it('CC-08 (EPOC, dos compartimentos, latido) sin variabilidad: 30 fases del esfuerzo', () => {
    const e = findScenario('CC-08')!.effort!;
    const referencia = new EffortGenerator({ ...e, variability: undefined }, 1).pmusAt(e.phaseS + 0.1);
    let validas = 0;
    for (let k = 0; k < 30; k++) {
      const { dato } = medirOclusion(escenario('CC-08', { effort: { variability: undefined, phaseS: 0.3 + k * 0.09 } }), 'p01');
      if (dato.quality === 'valid') {
        validas++;
        expect(Math.abs(dato.value! - referencia), `fase ${k}`).toBeLessThanOrEqual(0.05);
      } else expect(MOTIVOS_LATIDO, `fase ${k}`).toContain(dato.reason);
    }
    expect(validas).toBeGreaterThanOrEqual(20);
  });

  it('esfuerzos de 1,2 y 1,5 cmH₂O con latido, en 20 fases: nunca «sin esfuerzo detectado», y la P0.1 es la del músculo', () => {
    // Antes, con la caída sin confirmar, el controlador rebajaba el máximo a la Pva ya hundida y el resto del esfuerzo no
    // volvía a caer 1 cmH₂O: 7 de 30 fases de 1,5 acababan «sin esfuerzo detectado» tras toda la espera.
    for (const amplitude of [1.2, 1.5]) {
      const referencia = new EffortGenerator({ ...A8, amplitude }, 1).pmusAt(A8.phaseS + 0.1);
      for (let k = 0; k < 20; k++) {
        const effort = { ...A8, amplitude, phaseS: 2.5 + k * 0.038 };
        const { dato } = medirOclusion(benchSim({ effort, patient: { ...CON_LATIDO } }), 'p01');
        expect(dato.reason, `A ${amplitude}, fase ${k}`).not.toBe('sinEsfuerzoDetectado');
        if (dato.quality === 'valid') expect(Math.abs(dato.value! - referencia), `A ${amplitude}, fase ${k}`).toBeLessThanOrEqual(0.005);
        else expect(MOTIVOS_LATIDO, `A ${amplitude}, fase ${k}`).toContain(dato.reason);
      }
    }
  });

  it('un esfuerzo de 0,3 cmH₂O bajo el latido no se confunde con él: «sin esfuerzo detectado»', () => {
    // Antes la caída del latido (0,9 de pico a pico) más la del esfuerzo pasaba el umbral y daba P0.1 ≈ 0,20 válida.
    // La CC-08 de antes de E-149 (tejido sano, sin limitación al flujo, soporte 12): con la de hoy un esfuerzo así ya no
    // dispara, y sin un primer ciclo no hay oclusión que pedir.
    const { dato } = medirOclusion(
      escenario('CC-08', {
        effort: { variability: undefined, amplitude: 0.3 },
        patient: { crs: 0.06, rInsp: 15, eVisc: 3, efl: undefined },
        settings: { psupport: 12 },
      }),
      'p01',
    );
    expect(dato.quality).toBe('invalid');
    expect(dato.reason).toBe('sinEsfuerzoDetectado');
  });
});

describe('P01-05 · con fuga la presión ocluida baja sola: «fuga», no esfuerzo', () => {
  const esFuga = (dato: { quality: string; reason: string | null; value: number | null }) => {
    expect(dato.quality, `valor ${dato.value}`).toBe('invalid');
    expect(dato.reason).toBe('fugaEnOclusion');
  };
  it('sin esfuerzo y con fuga de 4,4 L/min: ni P0.1 ni ΔPocc (banco, SC-22, CC-07)', () => {
    esFuga(medirOclusion(benchSim({ patient: { ...CON_FUGA } }), 'p01').dato);
    esFuga(medirOclusion(escenario('SC-22'), 'expHold', { duracionS: 6, antesMs: 4_000 }).dato);
    esFuga(medirOclusion(escenario('CC-07'), 'expHold', { duracionS: 6, antesMs: 4_000 }).dato);
    // La P0.1 de CC-07 se cierra a los 0,85 s, antes de un ciclo cardíaco de base: no se distingue la fuga del latido,
    // pero tampoco se publica.
    expect(medirOclusion(escenario('CC-07'), 'p01').dato.quality).toBe('invalid');
    expect(humanReason('fugaEnOclusion')).toMatch(/fuga/);
  });

  it('fuga pequeña (0,1 L/min, deriva tolerada) y esfuerzo de 1,5 cmH₂O, en 20 fases: válida y la del músculo', () => {
    // Antes 13 de 20 acababan «sin esfuerzo detectado»: la deriva retrasaba la confirmación y el máximo se rebajaba.
    const referencia = new EffortGenerator({ ...A8, amplitude: 1.5 }, 1).pmusAt(A8.phaseS + 0.1);
    for (let k = 0; k < 20; k++) {
      const effort = { ...A8, amplitude: 1.5, phaseS: 2.5 + k * 0.05 };
      const { dato } = medirOclusion(benchSim({ effort, patient: { ...BENCH_PATIENT, leakLpmAt10: 0.1 } }), 'p01');
      expect(dato.quality, `fase ${k}: ${dato.reason}`).toBe('valid');
      expect(Math.abs(dato.value! - referencia), `fase ${k}`).toBeLessThanOrEqual(0.005);
    }
  });

  it('fuga de 4,4 L/min con esfuerzos de 0,3–1,5 cmH₂O: nunca una P0.1 válida', () => {
    // La cola de relajación de un esfuerzo frena la bajada de la fuga 0,2 s: la base parecía quieta o subiendo despacio y
    // la bajada siguiente, otro esfuerzo (P0.1 «válida» de 0,08–0,09 con esfuerzos de 0,8–1,5 en estas fases).
    for (const amplitude of [0.3, 0.8, 1.2, 1.5])
      for (const settings of [BENCH_SETTINGS, PS])
        for (const k of [6, 7, 8, 14, 15, 16]) {
          const effort = { ...A8, amplitude, phaseS: 2.5 + k * 0.19 };
          const { dato } = medirOclusion(benchSim({ effort, settings, patient: { ...CON_FUGA } }), 'p01');
          expect(dato.quality, `A ${amplitude}, ${settings.mode}, fase ${k}: ${dato.value}`).toBe('invalid');
        }
  });

  it('una P0.1 pequeña no aguanta el sesgo de la base: fuga de 4,4 L/min y esfuerzo de 0,3 en CPAP/PS, inválida', () => {
    // La cola del esfuerzo anterior sobre la fuga deja una base que se frena: su sesgo en la lectura (0,034) es pequeño en
    // cmH₂O pero no frente a 0,06; sin el límite relativo la P0.1 salía válida, 0,078 frente a 0,059.
    const effort = { ...A8, amplitude: 0.3, phaseS: 2.5 + 2 * 0.61 };
    const { dato } = medirOclusion(benchSim({ effort, settings: { ...PS }, patient: { ...CON_FUGA, cardiac: CARDIAC_REFERENCE } }), 'p01');
    expect(dato.quality, `${dato.value}`).toBe('invalid');
    expect(dato.reason).toBe('baseEnAscenso');
  });

  it('esfuerzo de 8 cmH₂O con fuga en CPAP/PS: la P0.1 no sale válida (antes, 0,077 válida)', () => {
    esFuga(medirOclusion(benchSim({ effort: A8, settings: { ...PS }, patient: { ...CON_FUGA } }), 'p01').dato);
  });

  it('fuga o desconexión que empiezan con la vía ya ocluida, antes del esfuerzo o con él: inválida', () => {
    const fuga = (s: Simulator) => void s.command({ type: 'setPatient', params: { leakLpmAt10: 4.4 } });
    const desconexion = (s: Simulator) => void s.command({ type: 'setPatient', params: { disconnected: true } });
    // El esfuerzo empieza a 0,313 s de ocluir. Antes: 0,62 con la fuga previa, 1,90–2,08 con la fuga junto al esfuerzo y
    // 5,8 con la desconexión, todas válidas.
    for (const trasS of [0.05, 0.3, 0.32]) esFuga(medirOclusion(benchSim({ effort: A8 }), 'p01', { trasS, enLaOclusion: fuga }).dato);
    for (const trasS of [0.2, 0.36]) esFuga(medirOclusion(benchSim({ effort: A8 }), 'p01', { trasS, enLaOclusion: desconexion }).dato);
    // ΔPocc: fuga antes del esfuerzo (1 s) o durante su caída (4,6 s; el esfuerzo empieza a 4,5 s). Antes, −9,90 y −7,61.
    const pacienteP0103 = { effort: { ...A8, ratePerMin: 12, phaseS: 2.5 } };
    for (const trasS of [1, 4.6])
      esFuga(medirOclusion(benchSim(pacienteP0103), 'expHold', { duracionS: 6, antesMs: 4_000, trasS, enLaOclusion: fuga }).dato);
  });
});

describe('P01-06 · la Pva que sube antes de caer no es esfuerzo inspiratorio', () => {
  it('espiración activa de 4 cmH₂O durante la oclusión: inválida (antes, 0,69–0,71 válida frente a 1,56)', () => {
    let invalidas = 0;
    for (let k = 0; k < 15; k++) {
      const { dato } = medirOclusion(benchSim({ effort: { ...A8, phaseS: 2.5013 + k * 0.25, expAmplitude: 4 } }), 'p01');
      // Con la espiración activa lejos del inicio la base está quieta y la P0.1 es la del esfuerzo; cuando cae dentro
      // de la oclusión, la relajación del músculo espiratorio ya no puede pasar por P0.1.
      if (dato.quality === 'valid') expect(Math.abs(dato.value! - P01_A8), `fase ${k}`).toBeLessThanOrEqual(0.005);
      else {
        invalidas++;
        expect(['baseEnAscenso', 'baseCortaAntesDelEsfuerzo'], `fase ${k}`).toContain(dato.reason);
      }
    }
    expect(invalidas).toBeGreaterThanOrEqual(4);
    expect(humanReason('baseEnAscenso')).toMatch(/espiración activa/);
  });

  it('CC-06: la base que se asienta (tejido viscoelástico) no es espiración activa: P0.1 válida y la del músculo', () => {
    // Antes 0 de 30 válidas: 23 «la presión subía antes de caer» y 7 «base corta», sin espiración activa en el caso. La
    // base sube 0,05–0,38 cmH₂O/s porque el tejido se sigue asentando; la recta de la base se resta.
    const e = findScenario('CC-06')!.effort!;
    const referencia = new EffortGenerator({ ...e, variability: undefined }, 1).pmusAt(e.phaseS + 0.1);
    let validas = 0;
    for (let k = 0; k < 30; k++) {
      const { dato } = medirOclusion(escenario('CC-06', { effort: { variability: undefined, phaseS: 0.3 + k * 0.077 } }), 'p01');
      if (dato.quality === 'valid') {
        validas++;
        expect(Math.abs(dato.value! - referencia), `fase ${k}`).toBeLessThanOrEqual(0.01);
      } else expect(dato.reason, `fase ${k}`).toBe('baseCortaAntesDelEsfuerzo');
    }
    expect(validas).toBeGreaterThanOrEqual(20);
  });

  it('banco con tejido viscoelástico (E₂ 3, τ₂ 1,1 s, el sano de los casos): 10 fases válidas, error ≤ 0,005', () => {
    // Antes «la presión subía antes de caer» en las 10, y antes de esa regla 1,548 frente a 1,561 (sin restar la recta).
    for (let k = 0; k < 10; k++) {
      const patient = { ...BENCH_PATIENT, eVisc: 3, tauViscS: 1.1 };
      const { dato } = medirOclusion(benchSim({ effort: { ...A8, phaseS: 2.5 + k * 0.1 }, patient }), 'p01');
      expect(dato.quality, `fase ${k}: ${dato.reason}`).toBe('valid');
      expect(Math.abs(dato.value! - P01_A8), `fase ${k}`).toBeLessThanOrEqual(0.005);
    }
  });

  it('espiración activa de 1 cmH₂O con un esfuerzo de 0,3 y latido: su relajación nunca sale como P0.1', () => {
    for (const settings of [BENCH_SETTINGS, PS])
      for (let k = 0; k < 6; k++) {
        const effort = { ...A8, amplitude: 0.3, phaseS: 2.5 + k * 0.61, expAmplitude: 1 };
        const { dato } = medirOclusion(benchSim({ effort, settings, patient: { ...CON_LATIDO } }), 'p01');
        expect(dato.quality, `${settings.mode}, fase ${k}: ${dato.value}`).toBe('invalid');
      }
  });

  it('el esfuerzo que empieza a 0,11 s de ocluir no tiene 0,2 s de base: «el esfuerzo empezó sin base estable antes»', () => {
    // Con la fase de A8 el esfuerzo empieza a 0,313 s de ocluir; 0,2 s antes deja 0,113 s de base.
    const { dato } = medirOclusion(benchSim({ effort: { ...A8, phaseS: A8.phaseS - 0.2 } }), 'p01');
    expect(dato.quality).toBe('invalid');
    expect(dato.reason).toBe('baseCortaAntesDelEsfuerzo');
  });

  it('una base que oscila más de 0,3 cmH₂O de pico a pico (sin latido que restar) invalida el inicio: «base oscilante»', () => {
    // Pva sintética: base de 10 cmH₂O que alterna ±0,2 cmH₂O muestra a muestra (0,4 de pico a pico, sin pendiente ni
    // curvatura) y, desde 1 s, un esfuerzo brusco (8 cmH₂O en 50 ms) que la alternancia no corta al retroceder.
    const muestras = (oscila: number) =>
      Array.from({ length: 500 }, (_, i) => {
        const t = i * 0.004;
        const pmus = t >= 1 ? 8 * Math.sin((Math.PI * Math.min(t - 1, 0.05)) / 0.1) : 0;
        return { t, paw: 10 + (i % 2 ? oscila : -oscila) - pmus };
      });
    expect(analisis.occlusionEffortOnset(muestras(0)).onset?.motivo).toBeNull();
    expect(analisis.occlusionEffortOnset(muestras(0.2)).onset?.motivo).toBe('baseOscilante');
  });

  it('una base que baja a más de 0,1 cmH₂O/s (fuga sin salto) invalida el inicio: «fuga»', () => {
    // Pva sintética de 2 s (muy corta para juzgar el reposo por tramos): base que baja recta a 0,3 cmH₂O/s, sin
    // curvatura ni salto, y desde 1,5 s un esfuerzo de 3 cmH₂O. Sin el límite de bajada, la recta restada la haría válida.
    const muestras = (deriva: number) =>
      Array.from({ length: 500 }, (_, i) => {
        const t = i * 0.004;
        const pmus = t >= 1.5 ? 3 * Math.sin((Math.PI / 2) * Math.min(1, (t - 1.5) / 0.3)) : 0;
        return { t, paw: 10 - deriva * t - pmus };
      });
    expect(analisis.occlusionEffortOnset(muestras(0)).onset?.motivo).toBeNull();
    expect(analisis.occlusionEffortOnset(muestras(0.3)).onset?.motivo).toBe('fugaEnOclusion');
  });

  it('una base recta que sube a más de 0,5 cmH₂O/s invalida el inicio aunque no se frene: «subía antes de caer»', () => {
    // Pva sintética: base recta, sin curvatura ni ruido (sólo juzga la pendiente), y desde 1,5 s un esfuerzo de 3 cmH₂O.
    // A 0,3 cmH₂O/s es el tejido que se asienta (hasta 0,38 medido); a 0,8, ya no.
    const muestras = (pendiente: number) =>
      Array.from({ length: 500 }, (_, i) => {
        const t = i * 0.004;
        const pmus = t >= 1.5 ? 3 * Math.sin((Math.PI / 2) * Math.min(1, (t - 1.5) / 0.3)) : 0;
        return { t, paw: 10 + pendiente * t - pmus };
      });
    expect(analisis.occlusionEffortOnset(muestras(0.3)).onset?.motivo).toBeNull();
    expect(analisis.occlusionEffortOnset(muestras(0.8)).onset?.motivo).toBe('baseEnAscenso');
  });

  it('una base que se frena tanto que movería la lectura más de 0,05 cmH₂O invalida el inicio; una que se frena poco, no', () => {
    // Pva sintética: base con su máximo en medio de los 0,2 s de antes del esfuerzo (recta ajustada plana, sin ruido) y
    // desde 1,5 s un esfuerzo de 3 cmH₂O. La parábola −q·(t − 1,4)² se aparta de la recta 0,03·q en los 100 ms de la
    // lectura: con q = 1 (curvatura −2, como la cola de SC-10) 0,03; con q = 2, 0,06.
    const muestras = (q: number) =>
      Array.from({ length: 500 }, (_, i) => {
        const t = i * 0.004;
        const pmus = t >= 1.5 ? 3 * Math.sin((Math.PI / 2) * Math.min(1, (t - 1.5) / 0.3)) : 0;
        return { t, paw: 10 - q * (Math.min(t, 1.5) - 1.4) ** 2 - pmus };
      });
    const leve = analisis.occlusionEffortOnset(muestras(1)).onset!;
    expect(leve.motivo).toBeNull();
    expect(Math.abs(leve.sesgoCmH2O)).toBeCloseTo(0.03, 2);
    expect(analisis.occlusionEffortOnset(muestras(2)).onset?.motivo).toBe('baseEnAscenso');
  });

  it('SC-10 (30/min: la cola del esfuerzo anterior aún se relaja en la base): P0.1 y ΔPocc válidas en 10 fases', () => {
    // Antes, 0/10 y 0/10 «subía o se frenaba»: la curvatura de esa cola (−1,3 cmH₂O/s²) superaba el límite, aunque en
    // la lectura sólo mueve 0,02 cmH₂O. Ahora se juzga ese sesgo, no la curvatura.
    const e = findScenario('SC-10')!.effort!;
    const referencia = new EffortGenerator({ ...e, variability: undefined }, 1).pmusAt(e.phaseS + 0.1);
    for (let k = 0; k < 10; k++) {
      const sim = () => escenario('SC-10', { effort: { variability: undefined } });
      const p01 = medirOclusion(sim(), 'p01', { antesMs: 6_000 + k * 137 }).dato;
      expect(p01.quality, `P0.1, fase ${k}: ${p01.reason}`).toBe('valid');
      expect(Math.abs(p01.value! - referencia) / referencia, `P0.1, fase ${k}`).toBeLessThanOrEqual(0.01);
      const { dato, pmus } = medirOclusion(sim(), 'expHold', { antesMs: 6_000 + k * 137 });
      expect(dato.quality, `ΔPocc, fase ${k}: ${dato.reason}`).toBe('valid');
      expect(Math.abs(dato.value! + Math.max(...pmus)), `ΔPocc, fase ${k}`).toBeLessThanOrEqual(0.01);
    }
  });
});

describe('P01-07 · ΔPocc: sólo con el esfuerzo entero a la vista, desde la PEEP total sin latido', () => {
  it('la oclusión empieza con el esfuerzo en curso y no cabe otro: «esfuerzo en curso al ocluir»', () => {
    // El mismo paciente que P01-03, con 3 s de oclusión: sólo cabe la segunda mitad del esfuerzo.
    const { dato, pmus } = medirOclusion(benchSim({ effort: { ...A8, ratePerMin: 12, phaseS: 2.5 } }), 'expHold', {
      duracionS: 3,
      antesMs: 4_000,
    });
    expect(pmus[0]!).toBeGreaterThan(1); // de verdad empezó con el músculo contraído
    expect(dato.quality).toBe('invalid');
    expect(dato.reason).toBe('esfuerzoEnCursoAlOcluir');
  });

  it('el esfuerzo empieza al final y la oclusión termina antes de que la Pva vuelva: «la presión no volvió»', () => {
    // El esfuerzo empieza a 2,6 s de ocluir y la oclusión dura 3: el mínimo visto (≈ −5,6) no es el pico del músculo (8).
    const { dato } = medirOclusion(benchSim({ effort: { ...A8, ratePerMin: 12, phaseS: 0.6 } }), 'expHold', {
      duracionS: 3,
      antesMs: 4_000,
    });
    expect(dato.quality).toBe('invalid');
    expect(dato.reason).toBe('presionNoRecuperada');
  });

  it('reposo que cae: la fuga lo baja tramo a tramo; un esfuerzo que hunde el último tramo entero, no', () => {
    // Pva sintética de 4,5 s: con fuga baja 0,7 cmH₂O/s; sin fuga queda en 10 y un esfuerzo de 3 cmH₂O ocupa de 2,9 a 4,5 s.
    const pva = (f: (t: number) => number) => Array.from({ length: 1126 }, (_, i) => ({ t: i * 0.004, paw: f(i * 0.004) }));
    const conFuga = pva((t) => 10 - 0.7 * t);
    const esfuerzoAlFinal = pva((t) => (t < 2.9 ? 10 : 10 - 3 * Math.sin(Math.min(1, (t - 2.9) / 0.3) * (Math.PI / 2))));
    expect(analisis.occlusionEffortOnset(conFuga).restLevelFalls).toBe(true);
    // Antes (máximo del primer segundo contra el del último): «fuga».
    expect(analisis.occlusionEffortOnset(esfuerzoAlFinal).restLevelFalls).toBe(false);
  });

  it('SC-18 y CC-06 sin fuga, bloqueos de 5 y 10 s: nunca «fuga»; la ΔPocc válida es el pico del músculo', () => {
    // Antes el reposo se comparaba entre el primer y el último segundo: si el último caía dentro de un esfuerzo, «fuga»
    // (SC-18 6 de 20; CC-06 8–10 de 20).
    for (const id of ['SC-18', 'CC-06'])
      for (const duracionS of [5, 10])
        for (let k = 0; k < 10; k++) {
          const { dato, pmus } = medirOclusion(escenario(id), 'expHold', { duracionS, antesMs: 4_000 + k * 740 });
          expect(dato.reason, `${id}, ${duracionS} s, ${k}`).not.toBe('fugaEnOclusion');
          if (dato.quality !== 'valid') continue;
          const i = pmus.findIndex((p, j) => j > 0 && pmus[j - 1]! <= 1e-3 && p > 1e-3);
          const pico = Math.max(...pmus.slice(i, i + 600));
          expect(Math.abs(dato.value! + pico), `${id}, ${duracionS} s, ${k}`).toBeLessThanOrEqual(0.05);
        }
  });

  it('SC-20 (variabilidad) y CC-08 (latido): la ΔPocc es el pico del músculo en esa oclusión', () => {
    // En CC-08 el tejido de la EPOC (E-149) sigue redistribuyendo presión durante la oclusión: la base sube mientras el
    // músculo tira y la ΔPocc queda ≈ 0,14 cmH₂O corta (de 7,7: un 2 %).
    for (const [id, margen] of [
      ['SC-20', 0.05],
      ['CC-08', 0.2],
    ] as const) {
      const sim = escenario(id);
      const { dato, pmus } = medirOclusion(sim, 'expHold', { duracionS: 6, antesMs: 4_000 });
      // Referencia: el pico del esfuerzo que empieza dentro de la oclusión (el primero que sube desde el reposo).
      const k = pmus.findIndex((p, i) => i > 0 && pmus[i - 1]! <= 1e-3 && p > 1e-3);
      expect(k).toBeGreaterThan(0);
      const pico = Math.max(...pmus.slice(k, k + 500));
      expect(dato.quality, String(dato.reason)).toBe('valid');
      expect(Math.abs(dato.value! + pico), id).toBeLessThanOrEqual(margen);
    }
  });
});

describe('P01-08 · circuito, espera y fin de la maniobra', () => {
  it('con compliance de circuito la P0.1 es la del músculo por 1/(1 + Cc·E): la caída se reparte con el circuito', () => {
    // Con 2 mL/cmH₂O y E = 20 cmH₂O/L: 1,5607/1,04 = 1,5007. No es un error de la lectura: es lo que la Pva ve. Isométrico
    // para que la identidad sea exacta: el gas que cede el circuito acorta el músculo y le quita un 0,8 % más (E-148).
    const { dato } = medirOclusion(
      benchSim({ effort: { ...A8, isometrico: true }, patient: { ...BENCH_PATIENT, circuitComplianceLPerCmH2O: 0.002 } }),
      'p01',
    );
    expect(dato.quality).toBe('valid');
    expect(Math.abs(dato.value! - P01_A8 / (1 + 0.002 / 0.05))).toBeLessThanOrEqual(0.005);
  });

  it('con circuito y latido (Cc 2 y 5 mL/cmH₂O, esfuerzos de 1,5 y 3, 8 fases): válida y la del músculo por 1/(1 + Cc·E)', () => {
    // El latido también se reparte con el circuito: la Pva sólo recibe latido/(1 + Cc·E). Antes se restaba entero y
    // quedaba un rizo de 0,02–0,04 cmH₂O con pendiente de hasta 0,34 cmH₂O/s: «fuga» sin fuga, «subía o se frenaba» y
    // errores de hasta el 14 %.
    for (const cc of [0.002, 0.005])
      for (const amplitude of [1.5, 3]) {
        const referencia = new EffortGenerator({ ...A8, amplitude }, 1).pmusAt(A8.phaseS + 0.1) / (1 + cc / BENCH_PATIENT.crs);
        for (let k = 0; k < 8; k++) {
          const effort = { ...A8, amplitude, isometrico: true, phaseS: 2.5 + k * 0.095 };
          const patient = { ...CON_LATIDO, circuitComplianceLPerCmH2O: cc };
          const { dato } = medirOclusion(benchSim({ effort, patient }), 'p01');
          const caso = `Cc ${cc * 1000}, A ${amplitude}, fase ${k}`;
          expect(dato.quality, `${caso}: ${dato.reason}`).toBe('valid');
          expect(Math.abs(dato.value! - referencia) / referencia, caso).toBeLessThanOrEqual(0.01);
        }
      }
  });

  it('pasar a espera con una P0.1 o un bloqueo en cola lo cierra «detenido al pasar a espera»; después se puede pedir otro', () => {
    for (const kind of ['p01', 'expHold'] as const) {
      const sim = benchSim({ effort: A8 });
      sim.run(6_000);
      expect(sim.command({ type: 'requestHold', kind, durationS: 4 }).accepted).toBe(true);
      expect(sim.procedures.current?.phase).toBe('queued');
      sim.command({ type: 'enterStandby' });
      expect(sim.procedures.current).toBeNull();
      expect(sim.procedures.last[kind]!.phase).toBe('cancelled');
      expect(sim.procedures.last[kind]!.reason).toBe('cancelledByStandby');
      sim.command({ type: 'startVentilation' });
      sim.run(6_000);
      // Antes quedaba «en cola» para siempre y este pedido se rechazaba con PRC-05.
      const r = sim.command({ type: 'requestHold', kind, durationS: 4 });
      expect(r.accepted, r.reason).toBe(true);
    }
  });

  it('un solo inicio: la publicación usa el inicio con que el controlador cerró la oclusión, sin buscarlo otra vez', () => {
    // Si lo buscara otra vez con las muestras de después (hasta 100 ms más), una caída que aún no se confirmaba al cerrar
    // podría confirmarse entonces y la P0.1 publicada sería la de otro inicio que el de la oclusión.
    const busqueda = vi.mocked(analisis.occlusionEffortOnset);
    for (const patient of [BENCH_PATIENT, CON_LATIDO]) {
      const sim = benchSim({ effort: A8, patient: { ...patient } });
      sim.run(6_000);
      expect(sim.command({ type: 'requestHold', kind: 'p01', durationS: 5 }).accepted).toBe(true);
      const ctl = sim.controller as unknown as { hold: { p01FinS: number | null } | null };
      const limite = sim.simTimeMs + 30_000;
      while ((ctl.hold?.p01FinS ?? null) === null && !sim.procedures.last.p01 && sim.simTimeMs < limite) sim.step();
      expect(ctl.hold?.p01FinS ?? null).not.toBeNull();
      const llamadas = busqueda.mock.calls.length;
      while (!sim.procedures.last.p01 && sim.simTimeMs < limite) sim.step();
      expect(busqueda.mock.calls.length).toBe(llamadas);
      const res = sim.procedures.last.p01!;
      expect(res.values.p01!.quality).toBe('valid');
      // Y la oclusión terminó a los 100 ms de ese inicio (un paso de 4 ms de margen).
      expect(Math.abs(res.values.p01OnsetS!.value! + 0.1 - res.actualDurationS!)).toBeLessThanOrEqual(0.0041);
    }
  });

  it('tras la P0.1 la respiración siguiente es la del paciente: espontánea en CPAP/PS, asistida en A/C con disparo', () => {
    for (const [settings, tipo] of [
      [{ ...PS }, 'spontaneous'],
      [{ ...BENCH_SETTINGS, assistControl: true }, 'assisted'],
    ] as const) {
      const sim = benchSim({ effort: A8, settings });
      const { dato } = medirOclusion(sim, 'p01');
      expect(dato.quality).toBe('valid');
      const n = sim.breaths.length;
      while (sim.breaths.length === n) sim.step();
      expect(sim.breaths[n]!.type).toBe(tipo);
    }
  });

  it('si el paciente dispara antes de que el flujo se anule en 3 espiraciones, la P0.1 se rechaza con motivo', () => {
    // Taquipnea de 70/min en CPAP/PS: cada espiración termina por disparo antes de 0,5 s, sin flujo casi nulo.
    const sim = benchSim({ effort: { ...A8, ratePerMin: 70, tiS: 0.3 }, settings: { ...PS } });
    sim.run(6_000);
    expect(sim.command({ type: 'requestHold', kind: 'p01', durationS: 5 }).accepted).toBe(true);
    const n = sim.breaths.length;
    while (!sim.procedures.last.p01 && sim.simTimeMs < 30_000) sim.step();
    const r = sim.procedures.last.p01!;
    expect(r.phase).toBe('invalid');
    expect(r.reason).toMatch(/en 3 espiraciones: P0\.1 no elegible/);
    expect(sim.breaths.length - n).toBe(3);
    expect(sim.procedures.current).toBeNull();
  });
});
