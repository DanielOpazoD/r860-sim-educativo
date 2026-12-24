import { expect, it } from 'vitest';
import { findScenario } from '../../src/scenarios';
import { LESSON_TESTS, type LessonContext } from '../../src/ui/lesson';
import { tarjetas, estres } from '../../src/ui/teaching';
import { benchSim, runUntilBreath } from '../helpers';
import { Simulator } from '../../src/engine/simulator';
import { defaultInit, REFERENCE_PROFILE } from '../../src/profiles';

for (const [value, expected] of [
  [14.9, 'dentro'],
  [15, 'fuera'],
  [15.1, 'fuera'],
] as const) {
  it(`ΔP mostrada ${value} respeta el criterio exclusivo <15`, () => {
    const sim = benchSim();
    runUntilBreath(sim, 3);
    sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 2 });
    sim.run(5000);
    const frame = sim.frame();
    const h = frame.procedure.last.inspHold!;
    expect(h.quality).toBe('valid');
    h.values.driving!.value = value;
    expect(tarjetas(frame).find((t) => t.id === 'driving')?.estado).toBe(expected);
  });
}
it('el corte de 15 de la ΔP se rotula como del simulador: Amato no fijó ninguno', () => {
  const t = tarjetas(benchSim().frame()).find((x) => x.id === 'driving')!;
  expect(t.referencia!.texto).toMatch(/^< 15 cmH₂O, corte del simulador/);
  expect(t.referencia!.texto).not.toContain('Amato');
  expect(t.nota).toContain('Amato 2015 la asoció a la mortalidad sin fijar un corte');
});
it('b≈1 describe la forma global sin excluir procesos regionales', () => {
  const sim = benchSim();
  runUntilBreath(sim, 3);
  const result = estres(sim.frame());
  expect(result.regimen).toBe('recta');
  expect(result.lectura).toContain('no excluye');
  expect(result.lectura).not.toContain('ni sigue reclutándose ni se sobredistiende');
});

it('SC-04 declara práctica del ajuste, sin certificar un efecto', () => {
  const sim = benchSim();
  const ctx: LessonContext = {
    frame: sim.frame(),
    scenarioId: 'SC-04',
    lessonStartMs: 0,
    patientChangeMs: -1,
    settingsChangeMs: -1,
    flags: {},
  };
  expect(LESSON_TESTS.plimitChanged!(ctx)).toBe(false);
  ctx.flags.plimitChanged = true;
  expect(LESSON_TESTS.plimitChanged!(ctx)).toBe(true);
  const text = findScenario('SC-04')!.lesson!.tasks.find((t) => t.id === 'plimit')!.text;
  expect(text).toContain('Practica');
  expect(text).toMatch(/no su efecto/);
});

it('SC-22: el objetivo del disparo exige que el autodisparo cese, no sólo el ajuste', () => {
  const e = findScenario('SC-22')!;
  const sim = new Simulator(
    defaultInit({ patient: e.patient, effort: e.effort, sensors: e.sensors, settings: { ...defaultInit().settings, ...e.settings } }),
    REFERENCE_PROFILE,
  );
  sim.run(30_000);
  expect(sim.breaths.some((b) => b.type === 'assisted')).toBe(true); // la fuga dispara
  const cambio = sim.simTimeMs;
  sim.command({ type: 'confirmSettings', changes: { flowTrigger: 4 / 60 } });
  const ctx = (): LessonContext => ({
    frame: sim.frame(),
    scenarioId: 'SC-22',
    lessonStartMs: 0,
    patientChangeMs: -1,
    settingsChangeMs: cambio,
    flags: {},
  });
  // Recién ajustado todavía no hay tres ciclos que lo demuestren: el ajuste solo no basta.
  expect(LESSON_TESTS.trigger4!(ctx())).toBe(false);
  sim.run(30_000);
  expect(LESSON_TESTS.trigger4!(ctx())).toBe(true);
  // Con un disparo que la fuga sigue superando no se acredita, aunque pase el mismo tiempo.
  const otro = new Simulator(
    defaultInit({ patient: e.patient, effort: e.effort, sensors: e.sensors, settings: { ...defaultInit().settings, ...e.settings } }),
    REFERENCE_PROFILE,
  );
  otro.run(30_000);
  const t2 = otro.simTimeMs;
  otro.command({ type: 'confirmSettings', changes: { flowTrigger: 4 / 60 } });
  otro.command({ type: 'setPatient', params: { leakLpmAt10: 20 } }, 'instructor');
  otro.run(30_000);
  expect(
    LESSON_TESTS.trigger4!({
      frame: otro.frame(),
      scenarioId: 'SC-22',
      lessonStartMs: 0,
      patientChangeMs: -1,
      settingsChangeMs: t2,
      flags: {},
    }),
  ).toBe(false);
});

// HON-01 · Las marcas de evidencia (D/O/P/U, E-nnn, U-nn) y las notas de diseño pertenecen a evidence.json y a la
// documentación: en la advertencia de un escenario o en la ayuda de un control, el alumno las leía como jerga.
it('HON-01 · advertencias de escenario y ayudas sin marcas internas de evidencia', async () => {
  const { SCENARIOS } = await import('../../src/scenarios');
  const { HELP } = await import('../../src/ui/help');
  const MARCA = /\((?:[DOPU])(?:,[^)]*)?\)|\b[EU]-\d{2,3}\b/;
  const textos = [
    ...SCENARIOS.map((s) => [`${s.id} · advertencia`, s.caution] as const),
    ...Object.entries(HELP).flatMap(([clave, h]) => h.text.map((t, i) => [`${clave} · párrafo ${i + 1}`, t] as const)),
  ];
  for (const [donde, texto] of textos) expect(texto, donde).not.toMatch(MARCA);
});

// HON-02 · La nota de la presión motriz dice qué PEEP se restó. Buscaba 'PEEPtot' a secas, y los tres motivos del motor
// la nombran: decía «con PEEP total medida» también cuando se había restado la PEEPe, el error que la nota enseña.
it('HON-02 · la nota de ΔP dice PEEPe sin bloqueo espiratorio previo y PEEP total con él (CC-02)', async () => {
  const e = findScenario('CC-02')!;
  const base = defaultInit({});
  const sim = new Simulator(
    defaultInit({
      patient: { ...e.patient },
      effort: { ...e.effort },
      sensors: { ...e.sensors },
      settings: { ...base.settings, ...(e.settings ?? {}) },
      initialV: 'equilibrium',
    }),
    REFERENCE_PROFILE,
  );
  const nota = (): string => tarjetas(sim.frame()).find((t) => t.id === 'driving')!.nota;
  // 5 y 6 s: con el tejido de la EPOC (E-149) la meseta tarda más en asentarse.
  sim.run(40_000);
  expect(sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 5 }).accepted).toBe(true);
  sim.run(15_000);
  expect(nota()).toContain('Denominador con PEEPe');
  expect(sim.command({ type: 'requestHold', kind: 'expHold', durationS: 6 }).accepted).toBe(true);
  sim.run(15_000);
  expect(sim.procedures.last.expHold?.quality).toBe('valid');
  expect(sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 5 }).accepted).toBe(true);
  sim.run(15_000);
  expect(nota()).toContain('Denominador con PEEP total medida');
});
