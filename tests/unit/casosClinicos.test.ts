// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Simulator } from '../../src/engine/simulator';
import { PES_OFFSET_CMH2O, pesOffset } from '../../src/engine/patient';
import { REFERENCE_PROFILE, defaultInit } from '../../src/profiles';
import { SCENARIOS, findScenario, type Scenario } from '../../src/scenarios';
import {
  CASE_TESTS,
  CHECK_INTERVAL_MS,
  RESPIRACIONES_EQUILIBRIO,
  checkWaitMs,
  diagnosticoPendiente,
  equilibrioLegible,
  evaluateCase,
  mecanicaOculta,
  pesPlAlAbrir,
  respuestaJuzgada,
  type CaseContext,
  type CaseResult,
} from '../../src/ui/caseEvaluation';
import { updateLessonFlags } from '../../src/ui/lesson';
import {
  CASES_KEY,
  loadCaseProgress,
  progressLabel,
  recordCaseCheck,
  recordSolutionSeen,
  recordValuesShown,
} from '../../src/ui/caseProgress';
import { caseDevelopmentNodes, sinCortes } from '../../src/ui/caseView';
import { displaySetting } from '../../src/ui/labels';
import type { SettingsKey, VcSettings } from '../../src/domain/types';

/** Simulador con la mecánica y los ajustes del caso, como lo carga la interfaz. */
function simular(sc: Scenario): Simulator {
  const base = defaultInit();
  return new Simulator(
    defaultInit({ patient: sc.patient, effort: sc.effort, sensors: sc.sensors, settings: { ...base.settings, ...sc.settings } }),
    REFERENCE_PROFILE,
  );
}
const contexto = (sim: Simulator, settingsChangeMs = -1): CaseContext => ({
  frame: sim.frame(),
  scenarioId: 'CC',
  lessonStartMs: 0,
  patientChangeMs: -1,
  settingsChangeMs,
  flags: {},
});
function bloqueoInspiratorio(sim: Simulator): void {
  sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 3 }); // 3 s, lo que ofrece el panel por omisión
  for (let i = 0; i < 5000 && !sim.procedures.last.inspHold; i++) sim.step();
}

describe('CAS-00 · formato', () => {
  const casos = SCENARIOS.filter((s) => s.clinical);
  it('cada caso declara tema, viñeta, pregunta, criterios con pruebas existentes y referencias verificadas', () => {
    expect(casos.length).toBeGreaterThan(0);
    for (const sc of casos) {
      const c = sc.clinical!;
      expect(c.theme && c.vignette && c.question && c.reveal, sc.id).toBeTruthy();
      expect(c.references.length, sc.id).toBeGreaterThan(0);
      for (const r of c.references)
        expect(r.url, sc.id).toMatch(/^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/\d+\/$|^https:\/\/www\.ardsnet\.org\/files\/[\w.-]+\.pdf$/);
      for (const cr of c.criteria) expect(cr.test.startsWith('lesson:') || cr.test in CASE_TESTS, `${sc.id}/${cr.id}`).toBe(true);
      if (c.kind !== 'ajuste')
        expect(
          c.options?.filter((o) => o.correct),
          sc.id,
        ).toHaveLength(1);
      // Un mixto pide nombrar el problema y además corregirlo: tiene opciones y criterios.
      if (c.kind === 'mixto') expect(c.criteria.length, sc.id).toBeGreaterThan(0);
    }
  });
  it('los casos no tienen lección guiada: se evalúan al entregar', () => {
    for (const sc of casos) expect(sc.lesson, sc.id).toBeUndefined();
  });
});

describe('CAS-01 · presión pico alta por resistencia', () => {
  const sc = findScenario('CC-01')!;
  it('la mecánica produce la viñeta: Ppico ≈ 29 con Pplat normal (≈ 15)', () => {
    const sim = simular(sc);
    sim.run(20_000);
    expect(sim.frame().metrics.ppeak!.value!).toBeGreaterThan(28);
    expect(sim.frame().metrics.ppeak!.value!).toBeLessThan(30);
    bloqueoInspiratorio(sim);
    const h = sim.procedures.last.inspHold!;
    expect(h.quality).toBe('valid');
    // Pplat = PEEP + auto-PEEP + VT/C: la meseta incluye la pequeña PEEP intrínseca del Te disponible.
    const peepi = sim.frame().truth.peepiEndExp;
    expect(h.values.pplat!.value!).toBeCloseTo(5 + peepi + 0.45 / 0.05, 0);
    // La auto-PEEP es pequeña: la opción «auto-PEEP» es falsa en el modelo, no sólo en el texto.
    expect(peepi).toBeLessThan(1.5);
  });
  it('sin medir la meseta no se resuelve, aunque la respuesta sea correcta', () => {
    const sim = simular(sc);
    sim.run(20_000);
    const r = evaluateCase(sc.clinical!, contexto(sim), 'r');
    expect(r.criteria[0]!.ok).toBe(false);
    expect(r.answer).toEqual({ id: 'r', ok: true });
    expect(r.passed).toBe(false);
  });
  it('midiendo y respondiendo bien se resuelve; con otra respuesta, no', () => {
    const sim = simular(sc);
    sim.run(20_000);
    bloqueoInspiratorio(sim);
    expect(evaluateCase(sc.clinical!, contexto(sim), 'r').passed).toBe(true);
    expect(evaluateCase(sc.clinical!, contexto(sim), 'c').passed).toBe(false);
  });
  it('un bloqueo anterior al último ajuste ya no cuenta', () => {
    const sim = simular(sc);
    sim.run(20_000);
    bloqueoInspiratorio(sim);
    expect(CASE_TESTS.inspHold!(contexto(sim, sim.simTimeMs + 1), {})).toBe(false);
  });
});

describe('CAS-02 · progreso', () => {
  it('cuenta los intentos y un caso resuelto no vuelve a «intentado»', () => {
    localStorage.removeItem(CASES_KEY);
    recordCaseCheck('CC-01', false);
    expect(loadCaseProgress()['CC-01']).toEqual({
      intentos: 1,
      resuelto: false,
      sinAyuda: false,
      solucionVista: false,
      respuestaFallida: false,
      valoresVistos: false,
    });
    expect(progressLabel(loadCaseProgress()['CC-01'])).toBe('Intentado');
    recordCaseCheck('CC-01', true);
    recordCaseCheck('CC-01', false);
    expect(loadCaseProgress()['CC-01']).toEqual({
      intentos: 3,
      resuelto: true,
      sinAyuda: true,
      solucionVista: false,
      respuestaFallida: false,
      valoresVistos: false,
    });
    expect(progressLabel(loadCaseProgress()['CC-01'])).toBe('Resuelto');
  });
  it('resolverlo tras ver la solución es «resuelto con ayuda»; verla después no quita lo resuelto sin ayuda', () => {
    localStorage.removeItem(CASES_KEY);
    recordCaseCheck('CC-02', false);
    recordSolutionSeen('CC-02');
    expect(progressLabel(loadCaseProgress()['CC-02'])).toBe('Intentado');
    recordCaseCheck('CC-02', true);
    expect(loadCaseProgress()['CC-02']).toEqual({
      intentos: 2,
      resuelto: true,
      sinAyuda: false,
      solucionVista: true,
      respuestaFallida: false,
      valoresVistos: false,
    });
    expect(progressLabel(loadCaseProgress()['CC-02'])).toBe('Resuelto con ayuda');
    recordCaseCheck('CC-03', true);
    recordSolutionSeen('CC-03');
    expect(progressLabel(loadCaseProgress()['CC-03'])).toBe('Resuelto');
  });
  it('en un diagnóstico, acertar después de que se juzgara mala la respuesta es «resuelto con ayuda»', () => {
    localStorage.removeItem(CASES_KEY);
    recordCaseCheck('CC-01', false, true);
    expect(loadCaseProgress()['CC-01']).toEqual({
      intentos: 1,
      resuelto: false,
      sinAyuda: false,
      solucionVista: false,
      respuestaFallida: true,
      valoresVistos: false,
    });
    recordCaseCheck('CC-01', true);
    expect(loadCaseProgress()['CC-01']).toMatchObject({ resuelto: true, sinAyuda: false, respuestaFallida: true });
    expect(progressLabel(loadCaseProgress()['CC-01'])).toBe('Resuelto con ayuda');
    // Lo resuelto sin ayuda no se pierde por fallar después (al repetir el caso).
    recordCaseCheck('CC-02', true);
    recordCaseCheck('CC-02', false, true);
    expect(progressLabel(loadCaseProgress()['CC-02'])).toBe('Resuelto');
  });
  it('«Mostrar valores» cuenta como ayuda: resolverlo después es «resuelto con ayuda»', () => {
    localStorage.removeItem(CASES_KEY);
    recordValuesShown('CC-01');
    expect(loadCaseProgress()['CC-01']).toMatchObject({ valoresVistos: true, intentos: 0 });
    recordCaseCheck('CC-01', true);
    expect(loadCaseProgress()['CC-01']).toMatchObject({ resuelto: true, sinAyuda: false, valoresVistos: true });
    expect(progressLabel(loadCaseProgress()['CC-01'])).toBe('Resuelto con ayuda');
    localStorage.removeItem(CASES_KEY);
  });
  it('lee el formato anterior (entregar revelaba la solución) y descarta lo que no entiende', () => {
    localStorage.setItem(CASES_KEY, '{"CC-01":"otro","CC-02":"intentado","CC-03":"resuelto","CC-04":[1]}');
    expect(loadCaseProgress()).toEqual({
      'CC-02': { intentos: 1, resuelto: false, sinAyuda: false, solucionVista: true, respuestaFallida: false, valoresVistos: false },
      'CC-03': { intentos: 1, resuelto: true, sinAyuda: true, solucionVista: false, respuestaFallida: false, valoresVistos: false },
    });
    localStorage.removeItem(CASES_KEY);
  });
});

/** Cifras de la solución de un caso tal como las ve el alumno (en las unidades de la tecla, con coma o punto). */
function cifrasDeLaSolucion(sc: Scenario): Set<number> {
  const rules = REFERENCE_PROFILE.rules;
  const c = sc.clinical!;
  const ajustes = [...c.solution.steps.flatMap((p) => (p.kind === 'ajuste' ? [p.changes] : [])), ...(c.solution.alternatives ?? [])];
  const cifras = new Set<number>();
  for (const cambio of ajustes)
    for (const [k, v] of Object.entries(cambio) as [SettingsKey, VcSettings[SettingsKey]][]) {
      if (typeof v !== 'number') continue;
      for (const n of numeros(displaySetting(rules, k, v))) cifras.add(n);
    }
  return cifras;
}
const numeros = (texto: string): number[] => [...texto.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));

describe('CAS-PIS · cada criterio tiene una pista que no da la cifra de la solución', () => {
  const casos = SCENARIOS.filter((s) => s.clinical);
  it('los once casos, con una pista por criterio (y por respuesta en los de diagnóstico)', () => {
    expect(casos).toHaveLength(11);
    for (const sc of casos) {
      for (const cr of sc.clinical!.criteria) expect(cr.hint?.trim().length ?? 0, `${sc.id}/${cr.id}`).toBeGreaterThan(10);
      if (sc.clinical!.kind !== 'ajuste') expect(sc.clinical!.answerHint?.trim().length ?? 0, sc.id).toBeGreaterThan(10);
    }
  });
  it('ninguna pista contiene una cifra de la solución ni de sus alternativas', () => {
    // La lista se calcula: CC-03 da 400 y 28; CC-05, 500, 14, 400 y 22; CC-07, 6; CC-08, 25…
    expect(cifrasDeLaSolucion(findScenario('CC-03')!)).toEqual(new Set([400, 28]));
    for (const sc of casos) {
      const prohibidas = cifrasDeLaSolucion(sc);
      const pistas = [...sc.clinical!.criteria.map((cr) => cr.hint), sc.clinical!.answerHint ?? ''];
      for (const pista of pistas)
        expect(
          numeros(pista).filter((n) => prohibidas.has(n)),
          `${sc.id}: ${pista}`,
        ).toEqual([]);
    }
  });
  it('evaluar devuelve la pista de cada criterio y no toca el progreso ni el caso', () => {
    localStorage.removeItem(CASES_KEY);
    const sc = findScenario('CC-03')!;
    const sim = simular(sc);
    sim.run(20_000);
    const ctx = contexto(sim);
    const antes = JSON.stringify(ctx);
    const r = evaluateCase(sc.clinical!, ctx, null);
    expect(r.passed).toBe(false);
    expect(r.criteria.map((x) => x.hint)).toEqual(sc.clinical!.criteria.map((cr) => cr.hint));
    expect(r.criteria.filter((x) => !x.ok).every((x) => typeof x.hint === 'string' && x.hint.length > 10)).toBe(true);
    expect(JSON.stringify(ctx)).toBe(antes);
    expect(localStorage.getItem(CASES_KEY)).toBeNull();
  });
});

describe('CAS-ESP · entre dos comprobaciones hay una espera corta de tiempo simulado', () => {
  it(`hasta ${CHECK_INTERVAL_MS / 1000} s simulados tras la última comprobación no se puede volver a comprobar`, () => {
    expect(CHECK_INTERVAL_MS).toBe(5000);
    expect(checkWaitMs(null, 12_000)).toBe(0);
    expect(checkWaitMs(10_000, 10_000)).toBe(5000);
    expect(checkWaitMs(10_000, 13_000)).toBe(2000);
    expect(checkWaitMs(10_000, 15_000)).toBe(0);
    // Si el reloj retrocede (caso reiniciado, sesión importada) no queda bloqueado.
    expect(checkWaitMs(10_000, 1_000)).toBe(0);
  });
});

/** Un caso en marcha, como lo juzga la interfaz al entregar: ajustes con su instante y banderas por cuadro. */
class Caso {
  readonly sim: Simulator;
  readonly flags: Record<string, unknown> = {};
  settingsChangeMs = -1;
  constructor(readonly sc: Scenario) {
    this.sim = simular(sc);
    this.correr(20_000);
  }
  correr(ms: number): void {
    const fin = this.sim.simTimeMs + ms;
    while (this.sim.simTimeMs < fin) {
      this.sim.run(500);
      updateLessonFlags(this.sim.frame(), this.flags);
    }
  }
  ajustar(changes: Record<string, unknown>): void {
    expect(this.sim.command({ type: 'confirmSettings', changes }).accepted).toBe(true);
    this.settingsChangeMs = this.sim.simTimeMs;
  }
  /** Bloqueo como el panel: si es válido y pasivo, anota el punto de titulación. */
  bloqueo(kind: 'inspHold' | 'expHold'): void {
    const previo = this.sim.procedures.last[kind];
    // Inspiratorio de 3 s (lo que ofrece el panel); espiratorio de 4: con latido y tejido viscoelástico 3 no se asienta. En la
    // EPOC de CC-02 el tejido pesa cinco veces más (E-149): 6, como dice su desarrollo.
    this.sim.command({ type: 'requestHold', kind, durationS: kind === 'inspHold' ? 3 : this.sc.id === 'CC-02' ? 6 : 4 });
    for (let i = 0; i < 6000 && this.sim.procedures.last[kind] === previo; i++) this.sim.step();
    const h = this.sim.procedures.last[kind]!;
    const cstat = h.values.cstat?.value;
    if (kind === 'inspHold' && h.quality === 'valid' && h.passiveMechanicsValid !== false && typeof cstat === 'number') {
      const puntos = (this.flags.titulacion as { peep: number; cstat: number; t?: number }[] | undefined) ?? [];
      this.flags.titulacion = [...puntos, { peep: this.sim.frame().settings.peep as number, cstat: cstat * 1000, t: h.completedAtMs ?? 0 }];
    }
    updateLessonFlags(this.sim.frame(), this.flags);
  }
  /**
   * Evaluación al comprobar. En un caso con opciones responde por omisión la correcta: así cada prueba juzga el ajuste, y
   * las que juzgan la respuesta la pasan explícita.
   */
  resultado(answer: string | null = this.sc.clinical!.options?.find((o) => o.correct)?.id ?? null) {
    const c: CaseContext = {
      frame: this.sim.frame(),
      scenarioId: this.sc.id,
      lessonStartMs: 0,
      patientChangeMs: -1,
      settingsChangeMs: this.settingsChangeMs,
      flags: this.flags,
    };
    return evaluateCase(this.sc.clinical!, c, answer);
  }
  get gas() {
    return this.sim.frame().truth.gas!;
  }
}
const caso = (id: string): Caso => new Caso(findScenario(id)!);
const phEq = (k: Caso): number => k.gas.phTarget!;
/** Lo que dice un criterio cada medio segundo durante `ms`, sin repetir: «espera», «mal» o «bien». */
function dichos(k: Caso, criterio: string, ms: number): string[] {
  const todos: string[] = [];
  for (let t = 0; t < ms; t += 500) {
    k.correr(500);
    const c = k.resultado().criteria.find((x) => x.id === criterio)!;
    const dice = c.espera ? 'espera' : c.ok ? 'bien' : 'mal';
    if (todos.at(-1) !== dice) todos.push(dice);
  }
  return todos;
}

describe('CAS-02 · EPOC: atrapamiento', () => {
  it('la viñeta: PEEP intrínseca ≈ 8 y pH de equilibrio ≈ 7,49 (hipocapnia aguda tamponada); no se resuelve sin tocar nada', () => {
    const k = caso('CC-02');
    k.correr(40_000);
    expect(k.sim.frame().truth.peepiEndExp).toBeGreaterThan(6.5);
    expect(k.sim.frame().truth.peepiEndExp).toBeLessThan(9);
    expect(phEq(k)).toBeCloseTo(7.49, 1);
    k.bloqueo('expHold');
    expect(k.resultado().passed).toBe(false);
  });
  it('recién abierto, el pH de equilibrio espera: no se da por bueno el de las primeras respiraciones', () => {
    const k = new Caso(findScenario('CC-02')!);
    const reciente = simular(findScenario('CC-02')!);
    reciente.run(3_000);
    const ph = evaluateCase(findScenario('CC-02')!.clinical!, contexto(reciente), null).criteria.find((c) => c.id === 'ph')!;
    expect([ph.ok, ph.espera]).toEqual([false, 'pH de equilibrio: espera unas respiraciones.']);
    expect(dichos(k, 'ph', 60_000).filter((d) => d !== 'espera')).toEqual(['mal']);
  });
  it('FR 12 e I:E 1:4 lo resuelve; alargar sólo el I:E o bajar el VT, no', () => {
    const bien = caso('CC-02');
    bien.ajustar({ rr: 12, ie: 1 / 4 });
    bien.correr(60_000);
    bien.bloqueo('expHold');
    expect(bien.resultado().criteria.map((c) => [c.id, c.ok])).toEqual([
      ['mide', true],
      ['peeptot', true],
      ['ph', true],
    ]);
    const soloIe = caso('CC-02');
    soloIe.ajustar({ ie: 1 / 4 });
    soloIe.correr(60_000);
    soloIe.bloqueo('expHold');
    expect(soloIe.resultado().criteria.find((c) => c.id === 'peeptot')!.ok).toBe(false);
    const vtBajo = caso('CC-02');
    vtBajo.ajustar({ vt: 0.4, rr: 14, ie: 1 / 4 });
    vtBajo.correr(60_000);
    vtBajo.bloqueo('expHold');
    // El espacio muerto de la vía aérea se paga: con VT 400 la acidosis de equilibrio sale del rango.
    expect(vtBajo.resultado().criteria.find((c) => c.id === 'ph')!.ok).toBe(false);
  });
  it('sin ventilar menos no se resuelve: quitar la PEEP baja la total a ≈ 10, pero la intrínseca sube y el pH sigue en 7,49', () => {
    const tras = (cambios: Record<string, unknown>) => {
      const k = caso('CC-02');
      k.ajustar(cambios);
      k.correr(60_000);
      k.bloqueo('expHold');
      return { k, tot: k.sim.procedures.last.expHold!.values.peepTot!.value!, peepi: k.sim.frame().truth.peepiEndExp };
    };
    const con5 = tras({ fio2: 0.22 }),
      sin = tras({ peep: 'off' });
    expect(Math.abs(con5.tot - 13.2)).toBeLessThan(0.3);
    expect(Math.abs(sin.tot - 9.9)).toBeLessThan(0.3);
    expect(sin.peepi - con5.peepi).toBeGreaterThan(1);
    // Con pH ≤ 7,50 aprobaba (9,93 y 7,494): el atajo que encontró la revisión de E-149.
    for (const cambios of [{ peep: 'off' }, { peep: 3 }, { peep: 'off', ie: 1 / 4 }, { peep: 3, ie: 1 / 6 }]) {
      const r = tras(cambios).k.resultado();
      expect(r.criteria.find((c) => c.id === 'ph')!.ok, JSON.stringify(cambios)).toBe(false);
      expect(r.passed, JSON.stringify(cambios)).toBe(false);
    }
  });
});

describe('CAS-02b · EPOC con limitación al flujo: la PEEP externa hasta la presión crítica no infla', () => {
  /** PEEP total medida con FR 12 e I:E 1:4 y la PEEP externa dada. */
  const peepTot = (peep: number | 'off'): number => {
    const k = caso('CC-02');
    k.ajustar({ rr: 12, ie: 1 / 4, peep });
    k.correr(60_000);
    k.bloqueo('expHold');
    return k.sim.procedures.last.expHold!.values.peepTot!.value!;
  };
  it('bajo la presión crítica (6) la PEEP externa casi no infla (Ranieri 1993): con la frecuencia corregida, 7,3 sin ella y 8,0 con 5; por encima se suma', () => {
    const p0 = peepTot('off'),
      p5 = peepTot(5),
      p7 = peepTot(7),
      p11 = peepTot(11);
    expect(Math.abs(p0 - 7.3)).toBeLessThan(0.3);
    expect(Math.abs(p5 - 8)).toBeLessThan(0.3);
    expect(p5 - p0).toBeLessThan(0.25 * 5); // cinco de PEEP externa añaden menos de la cuarta parte
    expect(p11 - p7).toBeGreaterThan(0.95 * 4); // y cuatro más, casi enteros
  });
});

describe('CAS-03 · SDRA: VT protector', () => {
  /** Meseta, presión motriz y Cstat de un bloqueo de 3 s tras 30 s con el ajuste dado. */
  const medir = (ajuste: Record<string, number>) => {
    const k = caso('CC-03');
    k.ajustar(ajuste);
    k.correr(30_000);
    k.bloqueo('inspHold');
    const h = k.sim.procedures.last.inspHold!;
    return { k, pplat: h.values.pplat!.value!, dp: h.values.driving!.value!, cstat: h.values.cstat!.value! };
  };
  it('la viñeta: con VT 600 la meseta pasa el codo superior (Pplat ≈ 33, ΔP ≈ 23) y el pH es 7,40', () => {
    const k = caso('CC-03');
    k.bloqueo('inspHold');
    const h = k.sim.procedures.last.inspHold!;
    expect(h.values.pplat!.value!).toBeGreaterThan(32);
    expect(h.values.pplat!.value!).toBeLessThan(35);
    expect(h.values.driving!.value!).toBeCloseTo(23.3, 0);
    expect(phEq(k)).toBeCloseTo(7.4, 1);
    expect(k.resultado().passed).toBe(false);
  });
  it('6 mL/kg todavía deja la presión motriz en 15 o más (Terragni); 400 mL con FR 28 lo resuelve; sin subir la FR, acidosis', () => {
    const seis = medir({ vt: 0.425, rr: 28 });
    expect(seis.dp).toBeGreaterThan(15.1);
    expect(seis.k.resultado().criteria.find((c) => c.id === 'dp')!.ok).toBe(false);
    const bien = medir({ vt: 0.4, rr: 28 });
    expect(bien.dp).toBeCloseTo(14.3, 0);
    expect(bien.dp).toBeLessThan(14.8);
    expect(bien.pplat).toBeCloseTo(24.4, 0);
    expect(bien.k.resultado().passed).toBe(true);
    const sinFr = caso('CC-03');
    sinFr.ajustar({ vt: 0.4 });
    sinFr.correr(30_000);
    sinFr.bloqueo('inspHold');
    expect(sinFr.gas.paco2Target!).toBeGreaterThan(68);
    expect(sinFr.resultado().criteria.find((c) => c.id === 'ph')!.ok).toBe(false);
    // VD/VT en el rango que Nuckton midió en el SDRA (0,58 ± 0,09): más alto con el VT protector.
    expect(sinFr.gas.vdVt!).toBeGreaterThan(0.55);
    expect(sinFr.gas.vdVt!).toBeLessThan(0.67);
  });
  it('curva no lineal: la Cstat cae al subir el VT o la PEEP, y la PEEP alta sube la presión motriz (Roupie, Grasso)', () => {
    const v600 = medir({}),
      v400 = medir({ vt: 0.4, rr: 28 }),
      peep14 = medir({ vt: 0.4, rr: 28, peep: 14 });
    // En un pulmón lineal la Cstat no depende del VT ni de la PEEP y la presión motriz no cambia con la PEEP.
    expect(v400.cstat - v600.cstat).toBeGreaterThan(0.0015);
    expect(v400.cstat - peep14.cstat).toBeGreaterThan(0.003);
    expect(peep14.dp - v400.dp).toBeGreaterThan(2);
    // Bajar la PEEP no es un atajo: este pulmón no se recluta y el caso exige la PEEP de la viñeta.
    const atajo = medir({ vt: 0.425, rr: 28, peep: 8 });
    expect(atajo.dp).toBeLessThan(15);
    expect(atajo.k.resultado().criteria.find((c) => c.id === 'peep')!.ok).toBe(false);
  });
  it('el índice de estrés sube con el VT y con la PEEP, y con el latido se lee igual que sin él', () => {
    const indice = (k: ReturnType<typeof caso>) => k.sim.frame().metrics.stressIndex!.value!;
    const v600 = medir({}),
      v400 = medir({ vt: 0.4, rr: 28 }),
      peep14 = medir({ vt: 0.4, rr: 28, peep: 14 });
    expect(indice(v600.k)).toBeGreaterThan(indice(v400.k) + 0.02);
    expect(indice(peep14.k)).toBeGreaterThan(indice(v400.k) + 0.02);
    // Rango normal de Grasso (0,9–1,1) con el VT protector.
    expect(indice(v400.k)).toBeGreaterThan(0.95);
    expect(indice(v400.k)).toBeLessThan(1.1);
    // Respiración a respiración no salta con la fase del latido.
    const ultimos = v400.k.sim.breaths.slice(-6).map((b) => b.stressIndex!);
    expect(Math.max(...ultimos) - Math.min(...ultimos)).toBeLessThan(0.03);
  });
});

describe('CAS-04 · PEEP decremental', () => {
  it('medir, abrir con PEEP 20 y volver a 11 lo resuelve; sin abrir, no', () => {
    const k = caso('CC-04');
    k.bloqueo('inspHold');
    k.ajustar({ peep: 20 });
    k.correr(30_000);
    k.ajustar({ peep: 11 });
    k.correr(20_000);
    k.bloqueo('inspHold');
    const puntos = k.flags.titulacion as { cstat: number }[];
    expect(puntos.at(-1)!.cstat / puntos[0]!.cstat).toBeGreaterThan(1.3);
    expect(k.resultado().criteria.map((c) => [c.id, c.ok])).toEqual([
      ['antes', true],
      ['abre', true],
      ['despues', true],
      ['peep', true],
      ['oxigena', true],
      ['do2', true],
    ]);
    const sinAbrir = caso('CC-04');
    sinAbrir.bloqueo('inspHold');
    sinAbrir.ajustar({ peep: 11 });
    sinAbrir.correr(20_000);
    sinAbrir.bloqueo('inspHold');
    expect(sinAbrir.resultado().passed).toBe(false);
  });
  it('el bloqueo que cierra la solución baja la DO₂ un momento: la línea espera, no dice que esté mal', () => {
    for (const peep of [11, 12]) {
      const k = caso('CC-04');
      k.bloqueo('inspHold');
      k.ajustar({ peep: 20 });
      k.correr(30_000);
      k.ajustar({ peep });
      k.correr(30_000);
      k.bloqueo('inspHold');
      // Antes, «mal» entre los 2,3 y los 5,6 s tras el bloqueo.
      expect(dichos(k, 'do2', 15_000), `PEEP ${peep}`).toEqual(['bien', 'espera', 'bien']);
    }
    // Sin haber tocado nada, esperar no resuelve nada: la DO₂ sigue mal.
    const intacto = caso('CC-04');
    intacto.correr(30_000);
    intacto.bloqueo('inspHold');
    expect(dichos(intacto, 'do2', 15_000)).toEqual(['mal']);
  });
});

describe('CAS-05 · hipercapnia', () => {
  it('la viñeta: PaCO₂ 87 y pH 7,14 de equilibrio (con el bicarbonato de la hipercapnia aguda)', () => {
    const k = caso('CC-05');
    expect(Math.abs(k.gas.paco2Target! - 87)).toBeLessThan(1.5);
    expect(phEq(k)).toBeCloseTo(7.14, 1);
    expect(k.resultado().passed).toBe(false);
  });
  it('VT 500 con FR 14 o VT 400 con FR 22 lo resuelven; FR 18 sola no basta; VT 600 se pasa de 8 mL/kg', () => {
    const res = (changes: Record<string, unknown>) => {
      const k = caso('CC-05');
      k.ajustar(changes);
      k.correr(30_000);
      return k;
    };
    expect(res({ vt: 0.5, rr: 14 }).resultado().passed).toBe(true);
    expect(res({ vt: 0.4, rr: 22 }).resultado().passed).toBe(true);
    const fr18 = res({ rr: 18 });
    expect(fr18.gas.paco2Target!).toBeCloseTo(49, -1);
    expect(fr18.resultado().passed).toBe(false);
    expect(
      res({ vt: 0.6 })
        .resultado()
        .criteria.find((c) => c.id === 'vt')!.ok,
    ).toBe(false);
  });
});

describe('CAS-06 · esfuerzos inefectivos', () => {
  /** Respiraciones, VT espirado medio (mL/kg de peso predicho) y V̇A del último minuto con un soporte dado. */
  const conSoporte = (psupport: number | null) => {
    const k = caso('CC-06');
    k.ajustar(psupport === null ? {} : { psupport });
    k.correr(65_000);
    const ultimas = k.sim.frame().trends.filter((t) => t.tMs > k.sim.simTimeMs - 60_000);
    const vt = ultimas.reduce((s, t) => s + t.vte, 0) / ultimas.length;
    return { k, disparan: ultimas.length / k.sim.frame().truth.effort.ratePerMin, mlKg: (vt * 1000) / pbw170, va: k.gas.vaLMin! };
  };
  const pbw170 = 50 + 0.91 * (170 - 152.4);
  it('como en Thille: con soporte 20 cerca de la mitad de los esfuerzos no dispara con VT ≈ 10 mL/kg; con 13 disparan todos con ≈ 6', () => {
    // Thille 2008: inefectivos 45 % (RIC 36–52) y VT 10,2 mL/kg (7,2–11,5) con soporte 20; 0 % y 5,9 (4,9–6,7) con 13.
    const inicio = conSoporte(null);
    expect(1 - inicio.disparan).toBeGreaterThan(0.36);
    expect(1 - inicio.disparan).toBeLessThanOrEqual(0.52);
    expect(inicio.mlKg).toBeGreaterThan(7.2);
    expect(inicio.mlKg).toBeLessThan(11.5);
    expect(inicio.k.resultado().criteria.find((c) => c.id === 'disparo')!.ok).toBe(false);
    const bien = conSoporte(13);
    expect(bien.disparan).toBe(1);
    expect(bien.mlKg).toBeGreaterThan(4.9);
    expect(bien.mlKg).toBeLessThan(6.7);
    // Con 13 disparan todos, pero el VTe medio (≈ 5,1 mL/kg) queda en el límite del criterio: la solución es 14 (abajo).
    expect(bien.k.resultado().criteria.find((c) => c.id === 'disparo')!.ok).toBe(true);
    const poco = conSoporte(6);
    expect(poco.k.resultado().criteria.find((c) => c.id === 'vt')!.ok).toBe(false);
  });
  it('bajar de más: a los tres minutos hace más fuerza y el VT ya pasa de 5 mL/kg, pero la acidemia lo suspende (E-151)', () => {
    const { k } = conSoporte(8);
    const ok = (id: string) => k.resultado().criteria.find((c) => c.id === id)!.ok;
    let vt = 0;
    for (let s = 65; s < 240; s += 5) {
      k.correr(5_000);
      if (ok('vt') && ok('disparo')) vt++;
      expect(ok('ph') && ok('vt'), `a los ${s} s`).toBe(false);
    }
    expect(vt).toBeGreaterThan(3);
    expect(k.gas.paco2).toBeGreaterThan(60);
  });
  it('la ventilación alveolar cambia mucho menos que el VT: con 12–13 queda en su equilibrio de EPOC y con 20 sólo algo más baja', () => {
    const inicio = conSoporte(null),
      bien = conSoporte(13);
    expect(bien.mlKg / inicio.mlKg).toBeLessThan(0.65);
    expect(bien.va / inicio.va).toBeGreaterThan(0.6);
    expect(inicio.k.sc.patient.gas?.hco3).toBe(32);
    expect(inicio.k.gas.paco2Target!).toBeGreaterThan(33);
    expect(inicio.k.gas.paco2Target!).toBeLessThan(43);
    expect(phEq(inicio.k)).toBeLessThan(7.62);
    for (const k of [bien.k, conSoporte(12).k]) {
      expect(k.gas.paco2Target!).toBeGreaterThan(46);
      expect(k.gas.paco2Target!).toBeLessThan(63); // con 12, 61,6 y pH 7,34 (E-146); con 13, 56,5 y 7,37
      expect(phEq(k)).toBeGreaterThan(7.33);
      expect(phEq(k)).toBeLessThan(7.45);
    }
  });
  it('la solución (soporte 14) aprueba en cualquier instante: el VT se juzga con la media del último minuto', () => {
    const k = caso('CC-06');
    k.ajustar({ psupport: 14 });
    k.correr(65_000);
    const umbral = 5 * (50 + 2.3 * (170 / 2.54 - 60)); // 5 mL/kg de peso predicho, como el criterio
    const ultimas: number[] = [];
    for (let i = 0; i < 60; i++) {
      expect(k.resultado().passed, `a los ${k.sim.simTimeMs} ms`).toBe(true);
      ultimas.push(k.sim.frame().metrics.vte!.value! * 1000);
      k.correr(2_000);
    }
    // Juzgada por la última respiración habría suspendido a veces: el VTe varía entre ciclos más que el margen.
    expect(Math.min(...ultimas)).toBeLessThan(umbral);
  });
  it('antes de un minuto tras el último ajuste no se puede juzgar la sincronía: pendiente, no mal', () => {
    const k = caso('CC-06');
    k.ajustar({ psupport: 14 });
    k.correr(30_000);
    const pendientes = () => k.resultado().criteria.filter((c) => c.espera);
    expect(pendientes().map((c) => [c.id, c.ok])).toEqual([
      ['disparo', false],
      ['vt', false],
      ['ph', false],
    ]);
    for (const c of pendientes()) expect(c.espera).toMatch(/: falta que pase un minuto\.$/);
    expect(k.resultado()).toMatchObject({ passed: false, soloEspera: true });
    // Con la respuesta equivocada sí hay algo mal: no basta con esperar.
    expect(k.resultado('doble').soloEspera).toBe(false);
    k.correr(35_000);
    expect(pendientes()).toEqual([]);
    expect(k.resultado().passed).toBe(true);
  });
  it('sin haber tocado nada, la espera pide ajustar: el minuto solo no resuelve el caso', () => {
    const esperas = (id: string) =>
      caso(id)
        .resultado()
        .criteria.flatMap((c) => c.espera ?? []);
    expect(esperas('CC-06')).toHaveLength(3);
    for (const e of [...esperas('CC-06'), ...esperas('CC-08')]) expect(e).toMatch(/: ajusta y espera un minuto\.$/);
    expect(esperas('CC-11')).toHaveLength(3);
    for (const e of esperas('CC-11')) expect(e).toMatch(/: ajusta y espera 3 minutos\.$/);
  });
});

describe(`CAS-EQ · un valor de equilibrio no se juzga hasta ${RESPIRACIONES_EQUILIBRIO} respiraciones después del ajuste`, () => {
  const historia = (id: string, criterio: string, cambios: Record<string, unknown>, ms = 40_000): string[] => {
    const k = caso(id);
    k.ajustar(cambios);
    return dichos(k, criterio, ms);
  };
  it('la solución no pasa por «mal» ni parpadea, y un ajuste malo no pasa por «bien»', () => {
    // Antes: CC-05, mal hasta los 14–17 s; CC-02, bien a los 5 s, mal a los 6 y bien a los 11.
    expect(historia('CC-05', 'paco2', { vt: 0.5, rr: 14 })).toEqual(['espera', 'bien']);
    expect(historia('CC-02', 'ph', { rr: 12, ie: 1 / 4 })).toEqual(['espera', 'bien']);
    // Bajar sólo el VT en CC-03 daba el pH por bueno los primeros 10 s.
    expect(historia('CC-03', 'ph', { vt: 0.4 })).toEqual(['espera', 'mal']);
    // Con FR 10 en CC-02 el aire atrapado que aún se vacía daba 7,36 de los 19 a los 31 s; el equilibrio es 7,28.
    expect(historia('CC-02', 'ph', { rr: 10 }, 75_000)).toEqual(['espera', 'mal']);
  });
  it('CC-02 con FR 10 y la PEEP total medida no se resuelve en ningún momento', () => {
    const k = caso('CC-02');
    k.ajustar({ rr: 10 });
    k.correr(7_000);
    k.bloqueo('expHold');
    expect(k.sim.procedures.last.expHold!.quality).toBe('valid');
    for (let t = 0; t < 75_000; t += 1_000) {
      k.correr(1_000);
      expect(k.resultado().passed, `a los ${k.sim.simTimeMs - k.settingsChangeMs} ms`).toBe(false);
    }
    expect(phEq(k)).toBeCloseTo(7.28, 2);
  });
  it('con el ventilador en espera no llegará ninguna respiración: no se cumple, y no se pide esperar', () => {
    for (const [id, cambios] of [
      ['CC-05', { vt: 0.5, rr: 14 }],
      ['CC-07', { flowTrigger: 6 / 60 }],
    ] as const) {
      const k = caso(id);
      k.ajustar(cambios);
      expect(k.resultado().soloEspera, id).toBe(true);
      expect(k.sim.command({ type: 'enterStandby' }).accepted).toBe(true);
      k.correr(90_000);
      expect(k.resultado().criteria[0], id).toMatchObject({ ok: false });
      expect(k.resultado().criteria[0]!.espera, id).toBeUndefined();
    }
  });
  it('pasar por la espera no resuelve nada: las siete respiraciones se cuentan desde que se reanuda', () => {
    // La V̇A de las primeras respiraciones tras un minuto de espera dejaba CC-05 aprobado sin tocar un ajuste.
    const k = caso('CC-05');
    k.correr(40_000);
    expect(k.sim.command({ type: 'enterStandby' }).accepted).toBe(true);
    k.correr(60_000);
    expect(k.sim.command({ type: 'startVentilation' }).accepted).toBe(true);
    const visto = new Set<string>();
    for (let t = 0; t < 60_000; t += 500) {
      k.correr(500);
      const c = k.resultado().criteria.find((x) => x.id === 'paco2')!;
      expect(k.resultado().passed, `a los ${t} ms de reanudar`).toBe(false);
      visto.add(c.espera ? 'espera' : c.ok ? 'bien' : 'mal');
    }
    expect([...visto]).toEqual(['espera', 'mal']);
  });
  it('también se cuentan desde un cambio del paciente', () => {
    const k = caso('CC-02');
    k.correr(30_000);
    const c: CaseContext = {
      frame: k.sim.frame(),
      scenarioId: 'CC-02',
      lessonStartMs: 0,
      patientChangeMs: -1,
      settingsChangeMs: -1,
      flags: k.flags,
    };
    expect(equilibrioLegible(c)).toBe(true);
    expect(equilibrioLegible({ ...c, patientChangeMs: k.sim.simTimeMs - 5_000 })).toBe(false);
  });
  it('al cumplirse dice la cifra y la de ahora', () => {
    const k = caso('CC-05');
    k.ajustar({ vt: 0.5, rr: 14 });
    k.correr(5_000);
    expect(k.resultado()).toMatchObject({ passed: false, soloEspera: true });
    k.correr(30_000);
    const c = k.resultado().criteria.find((x) => x.id === 'paco2')!;
    expect(c.cifra).toMatch(/^PaCO₂ de equilibrio 4\d mmHg \(ahora 7\d, bajando\)$/);
  });
  it('fuera de rango dice también adónde va: la PaCO₂ de ahora puede estar de paso por el objetivo', () => {
    // CC-05 con 500 × 18 acaba en 33; de camino pasa por 35–45, y el × «fuera de rango» contradecía a la pantalla.
    const k = caso('CC-05');
    k.ajustar({ vt: 0.5, rr: 18 });
    const frases = new Set<string>();
    let dePaso = 0;
    for (let t = 0; t < 150_000; t += 2_000) {
      k.correr(2_000);
      const c = k.resultado().criteria.find((x) => x.id === 'paco2')!;
      if (c.espera) continue;
      expect(c).toMatchObject({
        ok: false,
        hint: expect.stringMatching(/^PaCO₂ de equilibrio 3[234] mmHg, fuera de 35–45 \(ahora \d\d\)\. Cuenta la ventilación alveolar\.$/),
      });
      frases.add(c.hint);
      if (k.gas.paco2 >= 35 && k.gas.paco2 <= 45) dePaso++;
    }
    expect(dePaso, 'la PaCO₂ pasa por el objetivo').toBeGreaterThan(5);
    expect(frases.size).toBeGreaterThan(5);
    const ph = caso('CC-02');
    ph.ajustar({ rr: 10 });
    ph.correr(75_000);
    expect(ph.resultado().criteria.find((x) => x.id === 'ph')!.hint).toMatch(
      /^pH de equilibrio 7,28, fuera de 7,30–7,45 \(ahora 7,\d\d\)\. Revisa cuánto ventilas\.$/,
    );
  });
  it('un valor que al redondear parecería dentro del rango lleva un decimal más; sin equilibrio que leer queda la pista', () => {
    const k = caso('CC-05');
    k.ajustar({ vt: 0.5, rr: 14 });
    k.correr(30_000);
    const c: CaseContext = {
      frame: k.sim.frame(),
      scenarioId: 'CC-05',
      lessonStartMs: 0,
      patientChangeMs: -1,
      settingsChangeMs: k.settingsChangeMs,
      flags: k.flags,
    };
    const con = (paco2Target: number | null, paco2: number): string => {
      const gas = { ...c.frame.truth.gas!, paco2Target, paco2 };
      const r = evaluateCase(k.sc.clinical!, { ...c, frame: { ...c.frame, truth: { ...c.frame.truth, gas } } }, null);
      return r.criteria.find((x) => x.id === 'paco2')!.hint;
    };
    expect(con(34.8, 40)).toBe('PaCO₂ de equilibrio 34,8 mmHg, fuera de 35–45 (ahora 40). Cuenta la ventilación alveolar.');
    expect(con(45.3, 45.3)).toBe('PaCO₂ de equilibrio 45,3 mmHg, fuera de 35–45 (ahora 45). Cuenta la ventilación alveolar.');
    expect(con(33.1, 33.2)).toBe('PaCO₂ de equilibrio 33 mmHg, fuera de 35–45. Cuenta la ventilación alveolar.');
    // Pegado al límite, se redondea hacia fuera: con un decimal, 34,97 volvía a ser 35,0.
    expect(con(34.97, 40)).toContain('34,9 mmHg, fuera de 35–45');
    expect(con(45.04, 40)).toContain('45,1 mmHg, fuera de 35–45');
    expect(con(null, 90)).toBe(k.sc.clinical!.criteria.find((x) => x.id === 'paco2')!.hint);
  });
  it('en espera no da cifra: la de «equilibrio» crece sin ventilación, y dentro del rango salía «fuera de 35–45»', () => {
    const k = caso('CC-05');
    k.ajustar({ vt: 0.5, rr: 14 });
    k.correr(45_000);
    const paco2 = () => k.resultado().criteria.find((x) => x.id === 'paco2')!;
    expect(paco2().ok).toBe(true);
    expect(k.sim.command({ type: 'enterStandby' }).accepted).toBe(true);
    for (const ms of [500, 5_000, 20_000]) {
      k.correr(ms);
      expect(paco2()).toMatchObject({ ok: false, hint: k.sc.clinical!.criteria.find((x) => x.id === 'paco2')!.hint });
    }
  });
  it('P/F y DO₂ no dicen su cifra al fallar: la PEEP se buscaría a base de comprobar', () => {
    const k = caso('CC-04');
    k.correr(60_000);
    const c = k.sc.clinical!.criteria.filter((x) => ['pafiEqMin', 'do2EqMin'].includes(x.test));
    expect(c).toHaveLength(2);
    for (const { id, hint } of c)
      expect(
        k.resultado().criteria.find((x) => x.id === id),
        id,
      ).toMatchObject({ ok: false, hint });
  });
});

describe('CAS-07 · autodisparo por fuga', () => {
  it('fuga y latido: con 5 L/min sigue el autodisparo, con 6 cesa; con 8 L/min también, pero se insensibiliza de más', () => {
    const inicio = caso('CC-07');
    expect(inicio.sim.breaths.some((b) => b.type === 'assisted')).toBe(true);
    const corto = caso('CC-07');
    corto.ajustar({ flowTrigger: 5 / 60 });
    corto.correr(30_000);
    expect(corto.resultado().criteria.find((c) => c.id === 'auto')!.ok).toBe(false);
    const bien = caso('CC-07');
    bien.ajustar({ flowTrigger: 6 / 60 });
    bien.correr(30_000);
    expect(bien.resultado().passed).toBe(true);
    const demas = caso('CC-07');
    demas.ajustar({ biasFlow: 10 / 60, flowTrigger: 8 / 60 }); // el disparo no puede superar el flujo de base
    demas.correr(30_000);
    const r = demas.resultado();
    expect(r.criteria.find((c) => c.id === 'auto')!.ok).toBe(true);
    expect(r.criteria.find((c) => c.id === 'trig')!.ok).toBe(false);
  });
  it('tras corregir el umbral, los disparos del anterior no dicen «Aún hay autodisparo»', () => {
    const historia = (lpm: number): string[] => {
      const k = caso('CC-07');
      k.ajustar({ flowTrigger: lpm / 60 });
      return dichos(k, 'auto', 60_000);
    };
    // Antes, con 6 L/min, «mal» de los 10 a los 20 s, cuando ya no quedaba ninguno.
    expect(historia(6)).toEqual(['espera', 'bien']);
    for (const lpm of [3, 5]) expect(historia(lpm), `${lpm} L/min`).toEqual(['espera', 'mal']);
  });
});

describe('CAS-08 · ciclado tardío', () => {
  it('con 5 % el ventilador insufla más de 1 s de más; con 25 % termina con la paciente y disparan todos', () => {
    const inicio = caso('CC-08');
    inicio.ajustar({});
    inicio.correr(65_000);
    const tiMec =
      inicio.sim
        .frame()
        .trends.slice(-10)
        .reduce((s, t) => s + t.tInspS, 0) / 10;
    expect(tiMec - inicio.sim.frame().truth.effort.tiS).toBeGreaterThan(1);
    expect(inicio.resultado().passed).toBe(false);
    const bien = caso('CC-08');
    bien.ajustar({ expTriggerPct: 0.25 });
    bien.correr(65_000);
    expect(bien.resultado().passed).toBe(true);
  });
  it('el pH se juzga en la sangre, un minuto entero: tras un soporte 5 largo, corregir aprueba cuando la PaCO₂ lleva un minuto baja', () => {
    const k = caso('CC-08');
    k.ajustar({ psupport: 5 });
    k.correr(240_000);
    const g = () => k.sim.frame().truth.gas!;
    expect(g().paco2!).toBeGreaterThan(68); // 75; con el esfuerzo fijo pasaba de 250
    expect(g().paco2!).toBeLessThan(90);
    k.ajustar({ psupport: 18, expTriggerPct: 0.25 });
    const ph = () => k.resultado().criteria.find((c) => c.id === 'ph')!.ok;
    k.correr(20_000);
    expect(g().phTarget!).toBeGreaterThan(7.35);
    expect(g().ph!).toBeLessThan(7.35);
    expect(ph()).toBe(false);
    k.correr(40_000); // al minuto la sangre ya está bien, pero no lo estuvo todo ese minuto
    expect(g().ph!).toBeGreaterThan(7.35);
    expect(ph()).toBe(false);
    k.correr(60_000);
    expect(k.resultado().passed).toBe(true);
  });
  it('bajar el soporte un rato y volver a subirlo, sin tocar el ciclaje, no resuelve el caso', () => {
    // La sangre se normaliza antes que el esfuerzo: durante unos segundos ella aún hace más fuerza, cicla a tiempo y el pH
    // ya es bueno. Con el pH del instante aprobaba hasta volviendo al soporte inicial (revisión de E-150).
    for (const psupport of [15, 18]) {
      const k = caso('CC-08');
      k.ajustar({ psupport: 5 });
      k.correr(90_000);
      k.ajustar({ psupport });
      for (let s = 60; s <= 95; s += 5) {
        k.correr(s === 60 ? 60_000 : 5_000);
        expect(k.resultado().passed, `soporte ${psupport}, ${s} s`).toBe(false);
      }
    }
  });
});

describe('CAS-09 · obesidad mórbida: la meseta no es la del pulmón', () => {
  /** Bloqueo espiratorio y después inspiratorio, como lo pide el caso; con `ajuste`, tras 30 s con él. */
  const medir = (ajuste?: Record<string, number>) => {
    const k = caso('CC-09');
    if (ajuste) {
      k.ajustar(ajuste);
      k.correr(30_000);
    }
    k.bloqueo('expHold');
    k.bloqueo('inspHold');
    const e = k.sim.procedures.last.expHold!;
    const i = k.sim.procedures.last.inspHold!;
    const v = (h: typeof e, key: string): number => h.values[key]!.value!;
    return {
      k,
      pesEe: v(e, 'pesEe'),
      plEe: v(e, 'plEe'),
      pplat: v(i, 'pplat'),
      dp: v(i, 'driving'),
      cstat: v(i, 'cstat') * 1000,
      pesPlat: v(i, 'pesPlat'),
      plPlat: v(i, 'plPlat'),
      dPl: v(i, 'deltaPl'),
      ok: (id: string) => k.resultado().criteria.find((c) => c.id === id)!.ok,
    };
  };
  it('la viñeta: Pplat 32–33 con PL de meseta < 20 y PL teleespiratoria < 0 (Pes,ee ≈ 17); sin tocar nada no se resuelve', () => {
    const m = medir();
    expect(m.pplat).toBeGreaterThan(30.5);
    expect(m.pplat).toBeLessThan(33.5);
    expect(m.pplat).toBeCloseTo(32.5, 0);
    expect(m.plPlat).toBeLessThan(20);
    expect(m.plPlat).toBeCloseTo(18.3, 0);
    expect(m.plEe).toBeLessThan(0);
    // Un bloqueo suelto se aparta hasta 0,12 de la media de 40 por la fase del latido (E-155).
    expect(Math.abs(m.plEe + 3)).toBeLessThan(0.15);
    expect(Math.abs(m.pesEe - 17.3)).toBeLessThan(0.15);
    expect(m.dPl).toBeCloseTo(10.3, 0);
    expect(m.dp).toBeCloseTo(18.3, 0);
    expect(m.cstat).toBeCloseTo(22, 0);
    // La pared se lleva el 44 % de la presión motriz: ΔPes/ΔP = Crs/Ccw.
    expect((m.pesPlat - m.pesEe) / m.dp).toBeCloseTo(0.44, 2);
    // Con la pleura de reposo alta la PL de meseta directa (Pplat − Pes de la meseta = PL,ee + ΔPL) es mucho menor.
    expect(Math.abs(m.pplat - m.pesPlat - 7.25)).toBeLessThan(0.15);
    expect(m.pplat - m.pesPlat).toBeCloseTo(m.plEe + m.dPl, 6);
    expect(phEq(m.k)).toBeCloseTo(7.39, 2);
    const r = m.k.resultado();
    expect(r.criteria.map((c) => [c.id, c.ok])).toEqual([
      ['plee', false],
      ['plplat', true],
      ['vt', true],
    ]);
    expect(r.passed).toBe(false);
    // El gasto de equilibrio (el que cita el desarrollo); a los 20 s todavía se lee 5,4.
    m.k.correr(60_000);
    expect(m.k.sim.frame().truth.circ!.cardiacOutputLMin).toBeCloseTo(5.3, 1);
  });
  it('la pleura de reposo alta es un parámetro del canal esofágico (Pes de reposo 11; Behazin: 12,5 ± 3,9), no un P0 que mueva el volumen', () => {
    const p = findScenario('CC-09')!.patient;
    const ccw = p.circulation!.chestWallComplianceL!;
    expect(pesOffset(p)).toBe(11);
    expect(p.crs / ccw).toBeCloseTo(0.44, 2);
    // P0 = 0: el volumen absoluto que ve el panel docente es el del pulmón sobre su relajación, PEEP total × Crs
    // (≈ 0,31 L), no los ≈ 1,0 L de la versión con P0 = −32, que daba la misma Pes con 0,70 L ficticios.
    expect(p.p0).toBe(0);
    const k = caso('CC-09');
    k.bloqueo('expHold');
    const peepTot = k.sim.procedures.last.expHold!.values.peepTot!.value!;
    expect(k.sim.frame().truth.vAbsL).toBeCloseTo(p.crs * peepTot, 2);
    // Y el canal continuo y el bloqueo usan la misma Pes de reposo: Pes,ee = 11 + V/Ccw.
    expect(k.sim.procedures.last.expHold!.values.pesEe!.value!).toBeCloseTo(11 + (p.crs * peepTot) / ccw, 1);
    // Los demás escenarios conservan la del adulto.
    for (const sc of SCENARIOS.filter((x) => x.id !== 'CC-09')) expect(pesOffset(sc.patient)).toBe(PES_OFFSET_CMH2O);
  });
  it('subir la PEEP a 22 lo resuelve: PL,ee ≈ +1,5 y PL de meseta ≈ 22,8 (11,7 la directa) con Pplat ≈ 40,5; la mecánica no cambia', () => {
    const m = medir({ peep: 22 });
    expect(m.plEe).toBeGreaterThan(0);
    expect(Math.abs(m.plEe - 1.45)).toBeLessThan(0.12);
    expect(Math.abs(m.pplat - m.pesPlat - 11.7)).toBeLessThan(0.12);
    expect(m.plPlat).toBeCloseTo(22.8, 0);
    expect(m.plPlat).toBeLessThan(25);
    expect(m.pplat).toBeCloseTo(40.5, 0);
    expect(m.cstat).toBeCloseTo(22, 0);
    expect(m.dp).toBeCloseTo(18.3, 0);
    expect(m.k.sim.frame().truth.circ!.cardiacOutputLMin).toBeCloseTo(5.0, 1);
    expect(m.k.resultado().passed).toBe(true);
    // Con 20 la PL,ee apenas llega a 0.
    expect(Math.abs(medir({ peep: 20 }).plEe - 0.33)).toBeLessThan(0.15);
  });
  it('bajar el VT sin tocar la PEEP no lo resuelve: la meseta baja de 30 pero la PL,ee sigue negativa, y sube la PaCO₂', () => {
    const m = medir({ vt: 0.3 });
    expect(m.pplat).toBeLessThan(30);
    expect(m.pplat).toBeCloseTo(27.9, 0);
    expect(Math.abs(m.plEe + 3.05)).toBeLessThan(0.15);
    expect(m.ok('plee')).toBe(false);
    expect(m.ok('vt')).toBe(false);
    expect(m.k.resultado().passed).toBe(false);
    expect(Math.abs(m.k.gas.paco2Target! - 71)).toBeLessThan(1.5);
    expect(phEq(m.k)).toBeCloseTo(7.2, 1);
    // Con la PEEP bien puesta, bajar el VT tampoco: el criterio pide no bajar de 6 mL/kg.
    const ambos = medir({ vt: 0.3, peep: 22 });
    expect(ambos.ok('plee')).toBe(true);
    expect(ambos.ok('vt')).toBe(false);
    expect(ambos.k.resultado().passed).toBe(false);
  });
  it('subir la PEEP de más no lo resuelve: con 27 la PL de meseta pasa de 25', () => {
    const m = medir({ peep: 27 });
    expect(m.plEe).toBeGreaterThan(0);
    expect(m.plPlat).toBeGreaterThan(25);
    expect(m.ok('plplat')).toBe(false);
    expect(m.k.resultado().passed).toBe(false);
    expect(medir({ peep: 28 }).plPlat).toBeCloseTo(26, 0);
  });
  it('los bloqueos tienen que ser posteriores al último ajuste', () => {
    const k = caso('CC-09');
    k.ajustar({ peep: 22 });
    k.correr(30_000);
    k.bloqueo('expHold');
    k.bloqueo('inspHold');
    expect(k.resultado().passed).toBe(true);
    k.ajustar({ rr: 22 });
    k.correr(5_000);
    expect(
      k
        .resultado()
        .criteria.filter((c) => !c.ok)
        .map((c) => c.id),
    ).toEqual(['plee', 'plplat']);
  });
});

// CAS-AUD · atajos que la auditoría encontró para «resolver» un caso de sincronía sin resolverlo.
describe('CAS-10 · SDRA reclutable: la PEEP por la Cstat máxima de la decremental, y un poco por encima', () => {
  /** Los pasos de la solución hasta el índice `hasta` (excluido), como los haría el alumno. */
  const hastaPaso = (hasta?: number): Caso => {
    const k = caso('CC-10');
    for (const p of findScenario('CC-10')!.clinical!.solution.steps.slice(0, hasta)) {
      if (p.kind === 'bloqueo') k.bloqueo(p.which);
      else {
        k.ajustar(p.changes);
        k.correr(p.waitS * 1000);
      }
    }
    return k;
  };
  const ok = (k: Caso) => Object.fromEntries(k.resultado().criteria.map((c) => [c.id, c.ok]));
  const pf = (k: Caso): number => k.sim.frame().truth.oxy!.pafiTarget!;
  it('la viñeta: a PEEP 8, Cstat ≈ 32, presión motriz ≈ 12, PaO₂/FiO₂ ≈ 130 y < 1 cmH₂O de PEEP intrínseca; sin tocar nada no se resuelve', () => {
    const k = caso('CC-10');
    k.bloqueo('expHold');
    expect(k.sim.procedures.last.expHold!.values.peepTot!.value!).toBeCloseTo(8.7, 1);
    expect(k.sim.frame().truth.peepiEndExp).toBeLessThan(1);
    k.bloqueo('inspHold');
    const v = k.sim.procedures.last.inspHold!.values;
    expect(Math.abs(v.cstat!.value! * 1000 - 31)).toBeLessThan(1.5);
    expect(Math.abs(v.driving!.value! - 12)).toBeLessThan(0.5);
    expect(Math.abs(v.pplat!.value! - 20.5)).toBeLessThan(0.5);
    expect(Math.abs(pf(k) - 130)).toBeLessThan(3);
    expect(k.sim.frame().settings.fio2).toBe(0.6);
    expect(k.resultado().passed).toBe(false);
  });
  it('la decremental de la solución pasa por un máximo en 12 (≈ 37,3) y vuelve a caer a 10, con el cierre ya empezado', () => {
    const k = hastaPaso(14);
    const puntos = (k.flags.titulacion as { peep: number; cstat: number }[]).slice(1);
    expect(puntos.map((p) => p.peep)).toEqual([20, 18, 16, 14, 12, 10]);
    const medidas = [30.1, 32.9, 35.3, 36.6, 37.3, 36.7];
    puntos.forEach((p, i) => expect(Math.abs(p.cstat - medidas[i]!), `PEEP ${p.peep}`).toBeLessThan(0.3));
    expect(puntos.reduce((a, b) => (b.cstat > a.cstat ? b : a)).peep).toBe(12);
    expect(k.sim.frame().truth.recruited).toBeLessThan(0.8); // a 10 ya se cerró parte de lo ganado (≈ 74 %)
    expect(ok(k)).toMatchObject({ abre: true, titula: true });
  });
  it('estado estable tras reabrir: con la PEEP del máximo (12) se pierde lo que dos por encima (14) sostiene', () => {
    // Si esta diferencia desaparece, la lección del caso deja de ser cierta: la ventana de la PEEP sería sólo una regla.
    const estable = (peep: number) => {
      const q = hastaPaso(-1); // titulado y reabierto con 26
      q.ajustar({ peep });
      q.correr(300_000);
      const a = { r: q.sim.frame().truth.recruited, pf: pf(q) };
      q.correr(900_000); // a los 20 min apenas cambia (< 0,01)
      expect(Math.abs(q.sim.frame().truth.recruited - a.r), `PEEP ${peep}`).toBeLessThan(0.01);
      return a;
    };
    const [m, m1, m2, m3] = [12, 13, 14, 15].map(estable) as [{ r: number; pf: number }, ...{ r: number; pf: number }[]];
    expect(m2!.r - m.r).toBeGreaterThanOrEqual(0.05);
    expect(m2!.pf - m.pf).toBeGreaterThanOrEqual(10);
    // Medido: 12 → 0,78 y 166; 13 → 0,89 y 180; 14 → 0,89 y 179; 15 → 1,00 y 196.
    expect(Math.abs(m.r - 0.78)).toBeLessThan(0.02);
    expect(Math.abs(m.pf - 166)).toBeLessThan(3);
    expect(Math.abs(m1!.r - 0.89)).toBeLessThan(0.02);
    expect(Math.abs(m2!.r - 0.89)).toBeLessThan(0.02);
    expect(Math.abs(m2!.pf - 179)).toBeLessThan(3);
    expect(m3!.r).toBeGreaterThan(0.99);
    expect(Math.abs(m3!.pf - 196)).toBeLessThan(3);
  });
  it('la solución (reabrir, fijar 14 y esperar) aprueba; con 13, 15 o 16 también; con 12 no por sí misma; con 18, por el margen', () => {
    const k = hastaPaso();
    expect(Math.abs(k.sim.frame().truth.recruited - 0.89)).toBeLessThan(0.02);
    expect(Math.abs(pf(k) - 179)).toBeLessThan(3);
    expect(k.resultado().passed).toBe(true);
    // Recién ajustada no se juzga: a los 30 s todavía no se asentó.
    const pronto = hastaPaso(-1);
    pronto.ajustar({ peep: 14 });
    pronto.correr(30_000);
    expect(ok(pronto)).toMatchObject({ abierto: false });
    const tras = (peep: number) => {
      const q = hastaPaso(-1);
      q.ajustar({ peep });
      q.correr(180_000);
      return q;
    };
    for (const peep of [13, 15, 16]) expect(tras(peep).resultado().passed, `PEEP ${peep}`).toBe(true);
    // 12: a los 3 min queda 0,80 abierto y P/F 168; no lo rechaza sólo el margen sobre el máximo.
    expect(ok(tras(12))).toMatchObject({ peep: false, abierto: false, oxigena: false });
    // 18 sostiene todo (P/F ≈ 191), pero sobredistiende (Cstat ≈ 33 en la decremental): fuera del margen.
    expect(ok(tras(18))).toMatchObject({ peep: false, abierto: true, oxigena: true });
  });
  it('la P/F de equilibrio no se da por buena antes de los tres minutos; si no llega, se dice enseguida', () => {
    const historia = (peep: number): string[] => {
      const q = hastaPaso(-1);
      q.ajustar({ peep });
      return dichos(q, 'oxigena', 200_000);
    };
    expect(historia(14)).toEqual(['espera', 'bien']);
    // Con la PEEP del máximo, a los 9 s decía «✓ P/F de equilibrio 190» y acababa en 166.
    expect(historia(12)).toEqual(['espera', 'mal']);
    const sinReabrir = hastaPaso(-2);
    sinReabrir.ajustar({ peep: 14 });
    sinReabrir.correr(30_000);
    expect(dichos(sinReabrir, 'oxigena', 500)).toEqual(['mal']);
  });
  it('sin volver a abrir, fijar 14 tras titular no lo resuelve: lo cerrado al bajar no se reabre (≈ 73 %, P/F ≈ 158)', () => {
    const k = hastaPaso(-2);
    k.ajustar({ peep: 14 });
    k.correr(180_000);
    expect(Math.abs(k.sim.frame().truth.recruited - 0.73)).toBeLessThan(0.02);
    expect(Math.abs(pf(k) - 158)).toBeLessThan(3);
    expect(ok(k)).toMatchObject({ abre: true, titula: true, peep: true, abierto: false, oxigena: false });
  });
  it('sin abrir, la titulación no cuenta; y una decremental que no baja del máximo no lo encuadra', () => {
    const k = caso('CC-10');
    for (const peep of [14, 12, 10]) {
      k.ajustar({ peep });
      k.correr(30_000);
      k.bloqueo('inspHold');
    }
    k.ajustar({ peep: 14 });
    expect(ok(k)).toMatchObject({ abre: false, titula: false, peep: false });
    const q = hastaPaso(8); // abre y baja sólo hasta 16
    q.ajustar({ peep: 18 });
    expect(ok(q)).toMatchObject({ abre: true, titula: false, peep: false });
  });
  it('subiendo la PEEP la Cstat apenas cambia hasta 16; tras abrir, la misma PEEP da hasta un 20 % más; la PEEP cuesta gasto', () => {
    const sube = caso('CC-10');
    const inc: number[] = [];
    for (const peep of [8, 10, 12, 14, 16]) {
      sube.ajustar({ peep });
      sube.correr(30_000);
      sube.bloqueo('inspHold');
      inc.push((sube.flags.titulacion as { cstat: number }[]).at(-1)!.cstat);
    }
    expect(Math.max(...inc) - Math.min(...inc)).toBeLessThan(2);
    const baja = hastaPaso(14);
    const dec = new Map((baja.flags.titulacion as { peep: number; cstat: number }[]).slice(1).map((p) => [p.peep, p.cstat]));
    expect(dec.get(12)! / inc[2]!).toBeGreaterThan(1.15);
    expect(dec.get(10)! / inc[1]!).toBeGreaterThan(1.15);
    // Gasto: ≈ 5,0 L/min a PEEP 8, ≈ 4,8 a 14 y ≈ 4,4 durante la apertura a 26.
    const gasto = (k: Caso): number => k.sim.frame().truth.circ!.cardiacOutputLMin;
    expect(Math.abs(gasto(caso('CC-10')) - 5.0)).toBeLessThan(0.1);
    const ap = hastaPaso(2);
    expect(Math.abs(gasto(ap) - 4.4)).toBeLessThan(0.1);
    expect(Math.abs(gasto(hastaPaso()) - 4.8)).toBeLessThan(0.1);
  });
});

describe('CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140)', () => {
  const pbw175 = 50 + 2.3 * (175 / 2.54 - 60);
  /** Corre en pasos de 0,5 s y anota la PaCO₂ mínima, el factor mínimo del impulso y cuándo entró el respaldo. */
  const seguir = (k: Caso, ms: number) => {
    const t0 = k.sim.simTimeMs;
    let paMin = Infinity,
      fMin = Infinity,
      respaldoS: number | null = null;
    while (k.sim.simTimeMs < t0 + ms) {
      k.correr(500);
      paMin = Math.min(paMin, k.sim.gas.paco2);
      fMin = Math.min(fMin, k.sim.effort.chemoFactor);
      if (respaldoS === null && k.sim.controller.respaldoActivo) respaldoS = (k.sim.simTimeMs - t0) / 1000;
    }
    return { paMin, fMin, respaldoS };
  };
  /** Tipos de las respiraciones del último minuto. */
  const tipos = (k: Caso) => {
    const r: Record<string, number> = {};
    for (const b of k.sim.breaths.filter((x) => x.startSimTimeMs > k.sim.simTimeMs - 60_000)) r[b.type] = (r[b.type] ?? 0) + 1;
    return r;
  };
  const ok = (k: Caso, id: string) => k.resultado().criteria.find((c) => c.id === id)!.ok;
  /** Pmus máxima en los 10 s siguientes: la real, con la fuerza que pierde el músculo (E-148). */
  const pmusPico = (k: Caso) => {
    let pico = 0;
    for (const fin = k.sim.simTimeMs + 10_000; k.sim.simTimeMs < fin;) {
      k.sim.run(20);
      pico = Math.max(pico, k.sim.frame().truth.pmus);
    }
    return pico;
  };
  /** Desde el respaldo (100 s después del calentamiento), confirmar CPAP/PS con estos cambios. */
  const desdeRespaldo = (cambios: Partial<VcSettings>) => {
    const k = caso('CC-11');
    k.correr(100_000);
    expect(k.sim.controller.respaldoActivo).toBe('apnea');
    k.ajustar({ mode: 'CPAP_PS', ...cambios });
    return k;
  };
  it('como en la viñeta: con soporte 18, VT ≈ 11 mL/kg, la PaCO₂ cae, el impulso se apaga y salta el respaldo por apnea', () => {
    const k = caso('CC-11');
    const vt = k.sim.breaths.reduce((a, b) => a + b.vtExp, 0) / k.sim.breaths.length;
    expect((vt * 1000) / pbw175).toBeGreaterThan(10);
    expect((vt * 1000) / pbw175).toBeLessThan(12);
    const s = seguir(k, 100_000);
    expect(s.paMin).toBeGreaterThan(28); // el desarrollo: ≈ 30
    expect(s.paMin).toBeLessThan(32);
    expect(s.fMin).toBe(0); // bajo el umbral apneico: la Pmus queda plana
    expect(k.sim.controller.respaldoActivo).toBe('apnea');
    expect(s.respaldoS! + 20).toBeGreaterThan(70); // ≈ 1,3 min desde el inicio
    expect(s.respaldoS! + 20).toBeLessThan(90);
    // En el respaldo la PaCO₂ vuelve a ≈ 39 y los esfuerzos (≈ 5 cmH₂O) disparan respiraciones asistidas.
    k.correr(150_000);
    expect(k.sim.gas.paco2).toBeGreaterThan(36);
    expect(k.sim.gas.paco2).toBeLessThan(43);
    const pico = pmusPico(k);
    expect(pico).toBeGreaterThan(4.5);
    expect(pico).toBeLessThan(6.5);
    expect(tipos(k).assisted).toBeGreaterThan(12);
    expect(k.resultado().passed).toBe(false);
  });
  it('la PaCO₂ parte de la habitual, no de un equilibrio con el esfuerzo fijo, y el receptor la ve con retardo', () => {
    const k = new Caso(findScenario('CC-11')!); // ya corrió 20 s
    expect(k.sim.gas.fijandoEquilibrio).toBe(false);
    const sim = simular(findScenario('CC-11')!);
    expect(sim.gas.paco2).toBe(40);
    sim.run(5_000);
    expect(sim.gas.paco2).toBeGreaterThan(39); // antes: ≈ 22,5, el equilibrio de un soporte alto con la Pmus programada
    expect(sim.effort.chemoPaco2!).toBeCloseTo(40, 1);
  });
  it('desde el respaldo: volver a CPAP/PS con 18 lo repite; con 16 a veces; con 14 o 15 oscila; con 13 o menos respira sin pausas', () => {
    const d18 = desdeRespaldo({ psupport: 18 });
    const s18 = seguir(d18, 180_000);
    expect(s18.respaldoS).not.toBeNull();
    expect(s18.respaldoS!).toBeLessThan(110); // el desarrollo: ≈ 1,3 min
    for (const ps of [14, 15, 16]) {
      const d = desdeRespaldo({ psupport: ps });
      const s = seguir(d, 300_000);
      if (ps < 16) expect(s.respaldoS, `PS ${ps}`).toBeNull();
      expect(s.fMin, `PS ${ps}`).toBeLessThan(0.1); // en los valles del vaivén el impulso casi se apaga
    }
    for (const ps of [13, 12, 8]) {
      const d = desdeRespaldo({ psupport: ps });
      const s = seguir(d, 300_000);
      expect(s.respaldoS, `PS ${ps}`).toBeNull();
      expect(d.resultado().passed, `PS ${ps}`).toBe(true);
    }
  });
  it('el vaivén no aprueba: con 14, 15 o 16, ni a 1 min ni a 3 ni en ningún momento de 10 min; con 8 aprueba a los 3 min', () => {
    // Revisión física: con un minuto, PS 14 aprobaba 81 de 180 comprobaciones y PS 15 38, las dos ya a los 65 s.
    for (const ps of [14, 15, 16]) {
      const k = desdeRespaldo({ psupport: ps });
      k.correr(65_000);
      expect(k.resultado().passed, `PS ${ps} a 1 min`).toBe(false);
      k.correr(120_000);
      expect(k.resultado().passed, `PS ${ps} a 3 min`).toBe(false);
      for (let i = 0; i < 84; i++) {
        k.correr(5_000);
        expect(k.resultado().passed, `PS ${ps} a ${(k.sim.simTimeMs - k.settingsChangeMs) / 1000} s`).toBe(false);
      }
    }
    const bien = desdeRespaldo({ psupport: 8 });
    bien.correr(65_000);
    expect(bien.resultado().passed).toBe(false); // aún no hay 3 min que juzgar
    bien.correr(130_000);
    expect(bien.resultado().passed).toBe(true);
  });
  it('un disparo sensible no aprueba: con 1 L/min el latido dispara sin esfuerzo, también con soporte 8', () => {
    // Revisión física: con PS 16 y 1 L/min el impulso se apagaba, el latido disparaba ≈ 15/min y el caso aprobaba.
    const comprobar = (k: Caso) => {
      for (const t of [185_000, 120_000, 300_000]) {
        k.correr(t);
        const r = k.resultado();
        expect(r.passed).toBe(false);
        expect(ok(k, 'esfuerzo')).toBe(false);
      }
    };
    const alEmpezar = caso('CC-11');
    alEmpezar.ajustar({ flowTrigger: 1 / 60 });
    comprobar(alEmpezar);
    expect(alEmpezar.sim.effort.chemoFactor).toBe(0);
    expect(ok(alEmpezar, 'disparo')).toBe(false);
    const respaldo18 = desdeRespaldo({ psupport: 18, flowTrigger: 1 / 60 });
    comprobar(respaldo18);
    expect(ok(respaldo18, 'disparo')).toBe(false);
    // Con soporte 8 hay esfuerzos, pero el latido dispara 0,16 s antes de cada uno: tampoco los pide el paciente.
    comprobar(desdeRespaldo({ psupport: 8, flowTrigger: 1 / 60 }));
  });
  it('con soporte 8, cinco minutos después: PaCO₂ ≈ 40, Pmus ≈ 6 cmH₂O y VT ≈ 6,5 mL/kg', () => {
    const k = caso('CC-11');
    k.ajustar({ psupport: 8 });
    k.correr(120_000);
    k.ajustar({ mode: 'CPAP_PS' });
    k.correr(300_000);
    expect(k.sim.gas.paco2).toBeGreaterThan(38.5);
    expect(k.sim.gas.paco2).toBeLessThan(42);
    const pico = pmusPico(k);
    expect(pico).toBeGreaterThan(5);
    expect(pico).toBeLessThan(7);
    const ult = k.sim.breaths.filter((b) => b.startSimTimeMs > k.sim.simTimeMs - 60_000);
    const vt = ult.reduce((a, b) => a + b.vtExp, 0) / ult.length;
    expect((vt * 1000) / pbw175).toBeGreaterThan(5.8);
    expect((vt * 1000) / pbw175).toBeLessThan(7.2);
    expect(Object.keys(tipos(k))).toEqual(['spontaneous']);
    expect(tipos(k).spontaneous).toBeGreaterThanOrEqual(15);
  });
  it('bajar el soporte no saca del respaldo: hay que confirmar el modo; ni la frecuencia mínima ni quedarse en él resuelven', () => {
    const k = caso('CC-11');
    k.correr(100_000);
    expect(k.sim.controller.respaldoActivo).toBe('apnea');
    k.ajustar({ psupport: 8 });
    k.correr(185_000);
    expect(k.sim.controller.respaldoActivo).toBe('apnea');
    const r = k.resultado();
    expect(r.criteria.find((c) => c.id === 'soporte')!.ok).toBe(false);
    expect(r.passed).toBe(false);
    const m = caso('CC-11');
    m.ajustar({ minRate: 16, backupPinsp: 10, backupTinspS: 1 });
    m.correr(180_000);
    expect(m.resultado().passed).toBe(false);
  });
  describe('cada condición de los criterios cuenta por sí sola', () => {
    // Un estado que aprueba (soporte 8, en CPAP/PS desde hace 3 min) y una sola condición rota cada vez.
    const base = desdeRespaldo({ psupport: 8 });
    base.correr(200_000);
    const f0 = base.sim.frame();
    const juzgar = (frame: typeof f0) =>
      Object.fromEntries(
        evaluateCase(
          base.sc.clinical!,
          { frame, scenarioId: 'CC-11', lessonStartMs: 0, patientChangeMs: -1, settingsChangeMs: base.settingsChangeMs, flags: {} },
          'sobreasistencia',
        ).criteria.map((c) => [c.id, c.ok]),
      );
    const tramo = f0.trends.filter((t) => t.tMs > f0.simTimeMs - 180_000);
    const conTrends = (cambiar: (t: (typeof tramo)[number], i: number) => (typeof tramo)[number]) => ({
      ...f0,
      trends: f0.trends.map((t) => (tramo.includes(t) ? cambiar(t, tramo.indexOf(t)) : t)),
    });
    it('el estado de partida aprueba los tres', () => {
      expect(juzgar(f0)).toEqual({ soporte: true, disparo: true, esfuerzo: true });
    });
    it('respaldo activo ahora: falla «soporte»', () => {
      expect(juzgar({ ...f0, live: { ...f0.live, respaldo: 'apnea' } }).soporte).toBe(false);
    });
    it('otro modo: falla «soporte»', () => {
      expect(juzgar({ ...f0, settings: { ...f0.settings, mode: 'AC_PC' } }).soporte).toBe(false);
    });
    it('una respiración asistida (del respaldo) en la ventana: falla «soporte»', () => {
      const r = juzgar(conTrends((t, i) => (i === 3 ? { ...t, type: 'assisted' } : t)));
      expect(r.soporte).toBe(false);
      expect(r.esfuerzo).toBe(true);
    });
    it('una obligatoria en la ventana: falla «soporte»', () => {
      expect(juzgar(conTrends((t, i) => (i === 3 ? { ...t, type: 'backup' } : t))).soporte).toBe(false);
    });
    it('una respiración sin esfuerzo (autodisparo): falla «esfuerzo» y no «disparo»', () => {
      const r = juzgar(conTrends((t, i) => (i === 3 ? { ...t, pmusAlDisparo: 0.3 } : t)));
      expect(r.esfuerzo).toBe(false);
      expect(r.disparo).toBe(true);
      expect(r.soporte).toBe(true);
    });
    it('todas sin esfuerzo: fallan «disparo» y «esfuerzo» aunque el equipo las llame espontáneas', () => {
      const r = juzgar(conTrends((t) => ({ ...t, pmusAlDisparo: 0 })));
      expect(r.disparo).toBe(false);
      expect(r.esfuerzo).toBe(false);
      expect(r.soporte).toBe(true);
    });
    it('faltan esfuerzos (un 10 % sin respiración): falla «disparo»', () => {
      const quitar = new Set(tramo.filter((_, i) => i % 10 === 0));
      expect(juzgar({ ...f0, trends: f0.trends.filter((t) => !quitar.has(t)) }).disparo).toBe(false);
    });
  });
});

describe('CAS-AUD · los casos de sincronía no se resuelven con atajos', () => {
  const tras = (id: string, cambios: Partial<VcSettings>, ms = 65_000) => {
    const k = caso(id);
    k.ajustar(cambios);
    k.correr(ms);
    const r = k.resultado();
    return { r, ok: (c: string) => r.criteria.find((x) => x.id === c)!.ok };
  };
  it('imponer una frecuencia mínima no cuenta como esfuerzos que disparan (CC-06, CC-08)', () => {
    // Antes: 26 respiraciones obligatorias del respaldo, 0 disparadas por el paciente, y «Caso resuelto».
    const c06 = tras('CC-06', { minRate: 26, backupPinsp: 15, backupTinspS: 1 });
    expect(c06.ok('disparo')).toBe(false);
    expect(c06.r.passed).toBe(false);
    const c08 = tras('CC-08', { minRate: 22, backupPinsp: 12, backupTinspS: 1 });
    expect(c08.ok('disparo')).toBe(false);
    expect(c08.r.passed).toBe(false);
  });
  it('CC-08: bajar el soporte hasta la acidosis o ciclar antes que la paciente no resuelve el caso', () => {
    // Disparan todos y no sobra inspiración, pero la PaCO₂ sube a 62-73 mmHg aunque haga más fuerza. 14 y 15 quedan más cerca
    // y se miden segundo a segundo, desde varios instantes, en BM-IE.
    for (const psupport of [6, 12, 13]) {
      const poco = tras('CC-08', { psupport });
      expect(poco.ok('ph'), `soporte ${psupport}`).toBe(false);
      expect(poco.r.passed, `soporte ${psupport}`).toBe(false);
    }
    const precoz = tras('CC-08', { expTriggerPct: 0.8 });
    expect(precoz.ok('ets')).toBe(false);
    expect(precoz.r.passed).toBe(false);
  });
  it('CC-06: soporte alto con ciclado precoz no resuelve el caso', () => {
    const r = tras('CC-06', { psupport: 20, expTriggerPct: 0.8 });
    expect(r.ok('ets')).toBe(false);
    expect(r.r.passed).toBe(false);
  });
  it('CC-07: apagar el disparo asistido o pasar a CPAP/PS no elimina el autodisparo «a la buena»', () => {
    const apagado = tras('CC-07', { assistControl: false }, 30_000);
    expect(apagado.ok('trig')).toBe(false);
    expect(apagado.r.passed).toBe(false);
    const cpap = tras('CC-07', { mode: 'CPAP_PS' }, 30_000);
    expect(cpap.r.passed).toBe(false);
  });
});

describe('CAS-SOL · la solución que muestra el desarrollo resuelve el caso', () => {
  const casos = SCENARIOS.filter((s) => s.clinical);
  /** Los pasos de la solución, como los haría el alumno; con `alternativa`, ésta sustituye los cambios del último ajuste. */
  const resolver = (sc: Scenario, alternativa?: Partial<VcSettings>) => {
    const k = new Caso(sc);
    const pasos = sc.clinical!.solution.steps;
    const ultimo = pasos.map((p) => p.kind).lastIndexOf('ajuste');
    pasos.forEach((p, i) => {
      if (p.kind === 'bloqueo') k.bloqueo(p.which);
      else {
        k.ajustar(alternativa && i === ultimo ? alternativa : p.changes);
        k.correr(p.waitS * 1000);
      }
    });
    return k.resultado(sc.clinical!.options?.find((o) => o.correct)?.id ?? null);
  };
  it('cada caso declara pasos, y los de ajuste cambian la programación', () => {
    for (const sc of casos) {
      const pasos = sc.clinical!.solution.steps;
      expect(pasos.length, sc.id).toBeGreaterThan(0);
      if (sc.clinical!.kind !== 'diagnostico')
        expect(
          pasos.some((p) => p.kind === 'ajuste'),
          sc.id,
        ).toBe(true);
      if (sc.clinical!.solution.alternatives)
        expect(
          pasos.some((p) => p.kind === 'ajuste'),
          sc.id,
        ).toBe(true);
    }
  });
  for (const sc of casos)
    it(`${sc.id}: la solución y sus alternativas aprueban todos los criterios`, () => {
      const r = resolver(sc);
      expect(r.criteria.filter((c) => !c.ok).map((c) => c.id)).toEqual([]);
      expect(r.passed).toBe(true);
      for (const alt of sc.clinical!.solution.alternatives ?? []) expect(resolver(sc, alt).passed, JSON.stringify(alt)).toBe(true);
    });
});

describe('CAS-SOL · en un caso mixto, el ajuste correcto no basta: también hay que nombrar el problema', () => {
  const mixtos = SCENARIOS.filter((s) => s.clinical?.kind === 'mixto');
  it('CC-02, CC-06, CC-07, CC-08, CC-09, CC-10 y CC-11 son mixtos', () => {
    expect(mixtos.map((s) => s.id)).toEqual(['CC-02', 'CC-06', 'CC-07', 'CC-08', 'CC-09', 'CC-10', 'CC-11']);
  });
  for (const sc of mixtos)
    it(`${sc.id}: con la solución aprueba la respuesta correcta y no aprueba ninguna equivocada`, () => {
      const k = new Caso(sc);
      for (const p of sc.clinical!.solution.steps) {
        if (p.kind === 'bloqueo') k.bloqueo(p.which);
        else {
          k.ajustar(p.changes);
          k.correr(p.waitS * 1000);
        }
      }
      const correcta = sc.clinical!.options!.find((o) => o.correct)!;
      const bien = k.resultado(correcta.id);
      expect(bien.passed).toBe(true);
      expect(respuestaJuzgada(sc.clinical!, bien)).toBe(true);
      for (const o of sc.clinical!.options!.filter((x) => !x.correct)) {
        const mal = k.resultado(o.id);
        // Los criterios del ajuste se cumplen; la respuesta, juzgada como un criterio más, no.
        expect(
          mal.criteria.every((c) => c.ok),
          `${sc.id}/${o.id}`,
        ).toBe(true);
        expect(mal.answer, `${sc.id}/${o.id}`).toEqual({ id: o.id, ok: false });
        expect(mal.passed, `${sc.id}/${o.id}`).toBe(false);
        expect(respuestaJuzgada(sc.clinical!, mal)).toBe(true);
      }
      // Sin respuesta tampoco.
      expect(k.resultado(null).passed).toBe(false);
    });
  it('en un mixto la respuesta se juzga aunque falte el ajuste; en CC-01 (diagnóstico) sólo con lo medido', () => {
    const k = caso('CC-06');
    const r = k.resultado('doble');
    expect(r.criteria.some((c) => !c.ok)).toBe(true);
    expect(respuestaJuzgada(k.sc.clinical!, r)).toBe(true);
    const cc01 = caso('CC-01');
    expect(respuestaJuzgada(cc01.sc.clinical!, cc01.resultado('c'))).toBe(false);
    cc01.bloqueo('inspHold');
    expect(respuestaJuzgada(cc01.sc.clinical!, cc01.resultado('c'))).toBe(true);
  });
});

describe('CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran', () => {
  const casos = SCENARIOS.filter((s) => s.clinical);
  it('ocho de once casos evalúan el diagnóstico (antes, uno: CC-01)', () => {
    const conDiagnostico = casos.filter((s) => s.clinical!.kind !== 'ajuste' && (s.clinical!.options?.length ?? 0) > 1);
    expect(conDiagnostico.map((s) => s.id)).toEqual(['CC-01', 'CC-02', 'CC-06', 'CC-07', 'CC-08', 'CC-09', 'CC-10', 'CC-11']);
    expect(casos).toHaveLength(11);
  });
  // Lo que el alumno lee antes de responder: título, tema, descripción, viñeta y objetivo.
  const NOMBRES =
    /atrap|auto-?PEEP|PEEP intr|hiperinfl|inefectiv|no disparan|autodisparo|ciclad[oa] (tard|precoz)|asincron|doble disparo|fuga|sincron|colaps|atelect|se cierra|sobredist|sobreasist|soporte de más|apnea central|umbral (de )?apnea|hipocapn|PL teleespiratoria (es |queda )?negativa/i;
  for (const id of ['CC-02', 'CC-06', 'CC-07', 'CC-08', 'CC-09', 'CC-10', 'CC-11'])
    it(`${id}: título, tema, descripción, viñeta y objetivo no nombran el problema`, () => {
      const sc = findScenario(id)!;
      const c = sc.clinical!;
      for (const texto of [sc.name, c.theme, sc.description, c.vignette, c.question]) expect(texto, id).not.toMatch(NOMBRES);
    });
  it('el objetivo de CC-06 y CC-08 no dice qué mando tocar', () => {
    for (const id of ['CC-06', 'CC-08'])
      expect(findScenario(id)!.clinical!.question, id).not.toMatch(/soporte|ciclad|ciclaje|disparo|umbral/i);
  });
  it('mientras no se responde, el diagnóstico queda pendiente; se resuelve al juzgar la respuesta, ver la solución o aprobar', () => {
    const c = findScenario('CC-06')!.clinical!;
    expect(diagnosticoPendiente(c, {})).toBe(true);
    expect(diagnosticoPendiente(c, { caseAnswer: 'inefectivos' })).toBe(true); // elegir no es responder
    expect(diagnosticoPendiente(c, { caseAnswerJudged: true })).toBe(false);
    expect(diagnosticoPendiente(c, { caseSolutionSeen: true })).toBe(false);
    expect(diagnosticoPendiente(c, { caseCheck: { passed: true } })).toBe(false);
    expect(diagnosticoPendiente(findScenario('CC-03')!.clinical, {})).toBe(false);
    expect(diagnosticoPendiente(undefined, {})).toBe(false);
  });
  it('la mecánica se oculta en examen siempre y en un caso sin resolver hasta «Mostrar valores» o la solución', () => {
    const c = findScenario('CC-01')!.clinical!;
    expect(mecanicaOculta(true, undefined, {})).toBe(true);
    expect(mecanicaOculta(true, c, { caseValuesShown: true })).toBe(true);
    expect(mecanicaOculta(false, undefined, {})).toBe(false);
    expect(mecanicaOculta(false, c, {})).toBe(true);
    expect(mecanicaOculta(false, c, { caseValuesShown: true })).toBe(false);
    expect(mecanicaOculta(false, c, { caseSolutionSeen: true })).toBe(false);
    expect(mecanicaOculta(false, c, { caseCheck: { passed: true } })).toBe(false);
  });
});

describe('CAS-OPC · lo que dicen las opciones de los mixtos es cierto en el modelo', () => {
  it('CC-11: más soporte adelanta la apnea; durante ella la Pmus es plana; con 2 L/min el latido dispara al ventilador', () => {
    const apneaS = (psupport: number) => {
      const sc = findScenario('CC-11')!;
      const sim = simular({ ...sc, settings: { ...sc.settings, psupport } });
      while (!sim.controller.respaldoActivo && sim.simTimeMs < 200_000) sim.run(100);
      return sim.simTimeMs / 1000;
    };
    expect(apneaS(20)).toBeLessThan(apneaS(18));
    expect(apneaS(18)).toBeLessThan(apneaS(12));
    const k = caso('CC-11');
    while (k.sim.effort.chemoFactor > 0) k.correr(500);
    let pmus = 0;
    for (let i = 0; i < 2500; i++) {
      k.sim.step();
      pmus = Math.max(pmus, k.sim.effort.pmusAt(k.sim.simTimeMs / 1000));
    }
    expect(pmus).toBeLessThan(0.5); // 10 s sin un esfuerzo que la lectura en vivo cuente (ESFUERZO_MIN_CMH2O)
    const sc = findScenario('CC-11')!;
    const sensible = simular({ ...sc, settings: { ...sc.settings, flowTrigger: 2 / 60 } });
    sensible.run(180_000);
    // La PaCO₂ queda en el umbral apneico (≈ 33): sin esfuerzo que valga, el latido dispara y no hay alarma de apnea.
    expect(sensible.effort.chemoFactor).toBeLessThan(0.2);
    expect(sensible.controller.respaldoActivo).toBeNull();
    expect(sensible.breaths.filter((b) => b.startSimTimeMs > 120_000).length).toBeGreaterThanOrEqual(8);
  });
  it('CC-02: sin fuga (el VT espirado es el inspirado) y la PEEP de 5 queda bajo la presión crítica', () => {
    const k = caso('CC-02');
    const m = k.sim.frame().metrics;
    expect(Math.abs(m.vte!.value! - m.vti!.value!) / m.vti!.value!).toBeLessThan(0.05);
    expect(k.sc.patient.efl!.pcrit).toBeGreaterThan(5);
    expect(k.sim.frame().truth.effort.enabled).toBe(false);
  });
  it('CC-06: el ventilador cuenta menos respiraciones que esfuerzos (no hay doble disparo) y el VT pasa de 8 mL/kg', () => {
    const k = caso('CC-06');
    k.correr(60_000);
    const minuto = k.sim.frame().trends.filter((t) => t.tMs > k.sim.simTimeMs - 60_000);
    expect(minuto.length).toBeLessThan(k.sim.frame().truth.effort.ratePerMin);
    const vte = minuto.reduce((a, b) => a + b.vte, 0) / minuto.length;
    expect((vte * 1000) / (50 + 2.3 * (170 / 2.54 - 60))).toBeGreaterThan(8);
  });
  it('CC-08: el ventilador cuenta menos respiraciones que sus esfuerzos (la viñeta) y la insuflación dura más que su esfuerzo', () => {
    const k = caso('CC-08');
    k.correr(60_000);
    const minuto = k.sim.frame().trends.filter((t) => t.tMs > k.sim.simTimeMs - 60_000);
    expect(minuto.length).toBeLessThan(k.sim.frame().truth.effort.ratePerMin);
    const ti = minuto.reduce((a, b) => a + b.tInspS, 0) / minuto.length;
    expect(ti - k.sim.frame().truth.effort.tiS).toBeGreaterThan(0.5);
  });
  it('CC-09: la PL teleespiratoria es negativa con la programación inicial; sin PEEP intrínseca que sume a la meseta; con PEEP 10 se hunde más (≈ −5); y la mecánica no cambia con la PEEP (no hay cierre ni reclutamiento)', () => {
    const correcta = findScenario('CC-09')!.clinical!.options!.find((o) => o.correct)!;
    expect(correcta.text).toMatch(/PL teleespiratoria negativa/);
    // La opción correcta no afirma un cierre que el modelo no tiene: su porqué lo declara.
    expect(correcta.text).not.toMatch(/colaps|cierr|cerr/i);
    expect(correcta.why).toMatch(/este modelo no representa el cierre/);
    const k = caso('CC-09');
    k.bloqueo('expHold');
    expect(k.sim.procedures.last.expHold!.values.plEe!.value!).toBeLessThan(0);
    expect(Math.abs(k.sim.procedures.last.expHold!.values.peepTot!.value! - 14.25)).toBeLessThan(0.2);
    // El tope sube con la fase del latido: en 40 bloqueos la PEEP intrínseca va de 0,1 a 0,35.
    expect(k.sim.frame().truth.peepiEndExp).toBeLessThan(0.4);
    expect(k.sim.frame().truth.effort.enabled).toBe(false);
    k.ajustar({ peep: 10 });
    k.correr(30_000);
    k.bloqueo('expHold');
    expect(Math.abs(k.sim.procedures.last.expHold!.values.plEe!.value! + 5.26)).toBeLessThan(0.15);
    // Cstat y presión motriz iguales con PEEP 10, 14, 22 y 28: el pulmón ni se cierra al espirar ni se recluta. Según la
    // fase del latido un bloqueo da de 17,9 a 18,6 y de 21,5 a 22,3 (E-155).
    for (const peep of [10, 14, 22, 28]) {
      const q = caso('CC-09');
      if (peep !== 14) {
        q.ajustar({ peep });
        q.correr(30_000);
      }
      q.bloqueo('expHold');
      q.bloqueo('inspHold');
      const v = q.sim.procedures.last.inspHold!.values;
      expect(Math.abs(v.cstat!.value! * 1000 - 21.9)).toBeLessThan(0.45);
      expect(Math.abs(v.driving!.value! - 18.3)).toBeLessThan(0.4);
    }
  });
  it('CC-10: tras abrir, la Cstat a PEEP 24 cae a ≈ 24 (la sobredistensión está arriba) y la de PEEP 8 es mayor que antes; la PEEP intrínseca es < 1', () => {
    const op = findScenario('CC-10')!.clinical!.options!;
    expect(op.find((o) => o.id === 'sobredistension')!.why).toMatch(/con PEEP 24 la Cstat cae a ≈ 24/);
    expect(op.find((o) => o.id === 'atrapamiento')!.why).toMatch(/≈ 8,7/);
    const k = caso('CC-10');
    k.bloqueo('expHold');
    expect(k.sim.procedures.last.expHold!.values.peepTot!.value!).toBeCloseTo(8.7, 1);
    k.bloqueo('inspHold');
    const antes = k.sim.procedures.last.inspHold!.values.cstat!.value! * 1000;
    k.ajustar({ peep: 26 });
    k.correr(30_000);
    k.ajustar({ peep: 24 });
    k.correr(30_000);
    k.bloqueo('inspHold');
    expect(Math.abs(k.sim.procedures.last.inspHold!.values.cstat!.value! * 1000 - 24)).toBeLessThan(1);
    k.ajustar({ peep: 8 });
    k.correr(30_000);
    k.bloqueo('inspHold');
    expect(k.sim.procedures.last.inspHold!.values.cstat!.value! * 1000).toBeGreaterThan(antes * 1.05);
  });
  it('CC-07: las respiraciones de más no las pide nadie (sin esfuerzo en el modelo) y la fuga supera el umbral', () => {
    const k = caso('CC-07');
    const fr = k.sim.frame();
    expect(fr.truth.effort.enabled).toBe(false);
    const disparadas = fr.trends.filter((t) => t.type === 'assisted');
    expect(disparadas.length).toBeGreaterThan(0);
  });
});

describe('CAS-SOL · el desarrollo muestra la solución en una tabla', () => {
  it('la explicación, un párrafo por bloque separado por una línea en blanco, siempre como texto', () => {
    const base = findScenario('CC-05')!;
    const parrafos = (reveal: string): string[] => {
      const raiz = document.createElement('div');
      const sc = { ...base, clinical: { ...base.clinical!, reveal } };
      raiz.append(...caseDevelopmentNodes(sc, null, entregar(sc, {}), inicial(sc), rules));
      expect(raiz.querySelectorAll('.case-reveal')).toHaveLength(1);
      return [...raiz.querySelectorAll('.case-reveal > p')].map((p) => p.textContent!);
    };
    expect(parrafos('Uno.')).toEqual(['Uno.']);
    expect(parrafos('Uno.\n\n<b>Dos</b>.')).toEqual(['Uno.', '<b>Dos</b>.']);
    expect(parrafos('Con 400 mL.')).toEqual(['Con 400\u00a0mL.']);
  });
  it('el renglón no parte un signo de su cifra ni una cifra de su unidad', () => {
    // «_» en lugar del espacio duro, para verlo.
    const visto = (t: string): string => sinCortes(t).replace(/\u00a0/g, '_');
    expect(visto('V̇A = (VT − VD) × FR ≈ 2,3 s')).toBe('V̇A =_(VT − VD) × FR ≈_2,3_s');
    expect(visto('6 mL/kg, 71 mmHg, 8 cmH₂O, 5 L/min, 30 % y ≤ 30')).toBe('6_mL/kg, 71_mmHg, 8_cmH₂O, 5_L/min, 30_% y ≤_30');
    // Una palabra que empieza como una unidad no lo es.
    expect(visto('de 10 sanos, 3 minutos, 5 mm')).toBe('de 10 sanos, 3 minutos, 5 mm');
  });
  const rules = REFERENCE_PROFILE.rules;
  const inicial = (sc: Scenario): VcSettings => ({ ...REFERENCE_PROFILE.defaults.settings, ...sc.settings });
  const entregar = (sc: Scenario, cambios: Partial<VcSettings>): CaseResult => ({
    criteria: [],
    answer: null,
    passed: false,
    atSimMs: 0,
    settings: { ...inicial(sc), ...cambios },
  });
  const celdas = (fila: Element): string[] => [...fila.children].map((c) => c.textContent!.trim());
  it('CC-05: inicio, tu entrega, la solución y la otra válida, con los pasos en orden', () => {
    const sc = findScenario('CC-05')!;
    const raiz = document.createElement('div');
    raiz.append(...caseDevelopmentNodes(sc, null, entregar(sc, { rr: 18 }), inicial(sc), rules));
    const tabla = raiz.querySelector('.case-solution table')!;
    expect(celdas(tabla.querySelector('thead tr')!)).toEqual(['Ajuste', 'Al inicio', 'Tu entrega', 'Solución', 'También vale']);
    const filas = [...tabla.querySelectorAll('tbody tr')].map(celdas);
    expect(filas).toEqual([
      ['Volumen corriente', '400 mL', '400 mL', '500 mL ↑', '400 mL'],
      ['Frecuencia', '10 /min', '18 /min ↑', '14 /min ↑', '22 /min ↑'],
    ]);
    // Lo que cambió el alumno se marca, igual que lo que cambia la solución.
    expect(tabla.querySelector('tbody tr:nth-child(2) td.tuyo')!.classList.contains('cambia')).toBe(true);
    const pasos = [...raiz.querySelectorAll('.case-steps li')].map((li) => [...li.children].map((c) => c.textContent));
    expect(pasos).toEqual([
      ['Volumen corriente 400 mL → 500 mL · Frecuencia 10 /min → 14 /min', 'más VT con casi el mismo volumen minuto · espera ≈ 35 s'],
    ]);
    // La solución va antes de la explicación: es lo primero que se revisa.
    expect(raiz.querySelector('.case-solution')!.compareDocumentPosition(raiz.querySelector('.case-reveal')!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
  it('CC-02: la auto-PEEP y cómo medirla se ven desde el inicio, con su esquema; la solución sólo al entregar', () => {
    const sc = findScenario('CC-02')!;
    const antes = document.createElement('div');
    antes.append(...caseDevelopmentNodes(sc, null, null, inicial(sc), rules));
    expect(antes.querySelector('.case-concept h3')!.textContent).toBe('La auto-PEEP: qué es y cómo se mide');
    expect(antes.querySelector('.case-concept svg[role="img"]')!.getAttribute('aria-label')).toContain('PEEP total');
    expect(antes.querySelectorAll('.case-concept li')).toHaveLength(5);
    expect(antes.querySelector('.case-solution')).toBeNull();
    const despues = document.createElement('div');
    despues.append(...caseDevelopmentNodes(sc, null, entregar(sc, {}), inicial(sc), rules));
    expect(despues.querySelector('.case-solution')).not.toBeNull();
    expect(despues.querySelector('.case-concept')).not.toBeNull();
    // Mientras el caso espera que el alumno nombre el problema, el concepto lo nombraría por él: no se muestra.
    const pendiente = document.createElement('div');
    pendiente.append(...caseDevelopmentNodes(sc, null, null, inicial(sc), rules, 'comprobado', true));
    expect(pendiente.querySelector('.case-concept')).toBeNull();
    expect(pendiente.textContent).not.toMatch(/auto-PEEP/i);
    expect(pendiente.textContent).toContain('Cuando respondas');
  });
  it('«Lo que el modelo sabía» dice la variable que enseña el caso, con coma decimal', () => {
    const verdad = (id: string): Record<string, string> => {
      const sc = findScenario(id)!;
      const sim = simular(sc);
      sim.run(20_000);
      const raiz = document.createElement('div');
      raiz.append(...caseDevelopmentNodes(sc, sim.frame(), entregar(sc, {}), inicial(sc), rules));
      return Object.fromEntries(
        [...raiz.querySelectorAll('.case-truth dl > div')].map((d) => [d.children[0]!.textContent, d.children[1]!.textContent]),
      );
    };
    const cc02 = verdad('CC-02');
    expect(cc02['Compliance']).toBe('54 mL/cmH₂O');
    expect(cc02['Presión crítica (limitación al flujo)']).toBe('6 cmH₂O');
    expect(cc02['Auto-PEEP verdadera']).toMatch(/^\d+,\d cmH₂O$/);
    const cc05 = verdad('CC-05');
    expect(cc05['Espacio muerto']).toMatch(/^vía aérea 200 mL · fracción alveolar 0,12 · VD\/VT 0,\d\d$/);
    expect(cc05['Presión crítica (limitación al flujo)']).toBeUndefined();
    expect(Object.keys(cc05)).not.toContain('Distensibilidad');
    // La pared y la pleura de reposo, sólo donde el caso las cambia (CC-09).
    expect(Object.keys(cc05)).not.toContain('Pared torácica y pleura (modelo)');
    expect(verdad('CC-09')['Pared torácica y pleura (modelo)']).toBe('50 mL/cmH₂O · Pes en reposo 11 cmH₂O');
  });
  it('CC-09 enciende la curva Pes/PL al abrirse, sin tocar la preferencia; los demás escenarios siguen la elegida', () => {
    expect(pesPlAlAbrir(findScenario('CC-09')!.clinical, undefined)).toBe(true);
    expect(pesPlAlAbrir(findScenario('CC-09')!.clinical, false)).toBe(true);
    for (const sc of SCENARIOS.filter((s) => s.id !== 'CC-09')) {
      expect(pesPlAlAbrir(sc.clinical, undefined), sc.id).toBe(false);
      expect(pesPlAlAbrir(sc.clinical, true), sc.id).toBe(true);
    }
  });
  it('CC-04: los pasos dicen el camino (5 → 20 → 11) y la tabla, la PEEP final', () => {
    const sc = findScenario('CC-04')!;
    const raiz = document.createElement('div');
    raiz.append(...caseDevelopmentNodes(sc, null, entregar(sc, {}), inicial(sc), rules));
    expect([...raiz.querySelectorAll('.case-solution tbody tr')].map(celdas)).toEqual([['PEEP', '5 cmH₂O', '5 cmH₂O', '11 cmH₂O ↑']]);
    expect([...raiz.querySelectorAll('.case-steps li b')].map((b) => b.textContent)).toEqual([
      'Bloqueo inspiratorio',
      'PEEP 5 cmH₂O → 20 cmH₂O',
      'PEEP 20 cmH₂O → 11 cmH₂O',
      'Bloqueo inspiratorio',
    ]);
  });
  it('CC-01: sin ajustes que cambiar, lo dice y deja sólo la medición; un cambio de modo del alumno aparece', () => {
    const sc = findScenario('CC-01')!;
    const raiz = document.createElement('div');
    raiz.append(...caseDevelopmentNodes(sc, null, entregar(sc, {}), inicial(sc), rules));
    expect(raiz.querySelector('.case-solution table')).toBeNull();
    expect(raiz.querySelector('.case-solution')!.textContent).toContain('se resuelve midiendo');
    const otro = document.createElement('div');
    otro.append(...caseDevelopmentNodes(sc, null, entregar(sc, { mode: 'AC_PC' }), inicial(sc), rules));
    expect([...otro.querySelectorAll('.case-solution tbody tr')].map(celdas)).toEqual([['Modo', 'A/C VC', 'A/C PC', 'A/C VC']]);
  });
});

describe('OXI-09 · CC-04: abrir el pulmón mejora la oxigenación, y volver a cerrarlo la pierde', () => {
  const pafi = (k: Caso): number => k.sim.frame().truth.oxy!.pafi;
  /** El pulmón abierto y en PEEP 11, como en la solución. */
  const abierto = (): Caso => {
    const k = caso('CC-04');
    k.ajustar({ peep: 20 });
    k.correr(30_000);
    k.ajustar({ peep: 11 });
    k.correr(120_000);
    return k;
  };
  const oxigena = (k: Caso): boolean => k.resultado().criteria.find((c) => c.id === 'oxigena')!.ok;

  it('desreclutado a PEEP 5 está bajo 200; abierto y a PEEP 11 sube al menos un 50 %, y el caso lo exige', () => {
    const inicio = caso('CC-04');
    const antes = pafi(inicio);
    expect(antes).toBeLessThan(200);
    expect(antes).toBeCloseTo(124, -1);
    expect(inicio.sim.frame().truth.oxy!.pao2).toBeCloseTo(63, 0);
    expect(oxigena(inicio)).toBe(false);
    const k = abierto();
    expect(pafi(k) / antes).toBeGreaterThanOrEqual(1.5);
    expect(pafi(k)).toBeCloseTo(198, -1);
    expect(oxigena(k)).toBe(true);
  });
  it('de vuelta a PEEP 5 cae otra vez, y no al instante: con el desreclutamiento y la muestra arterial', () => {
    const k = abierto();
    const arriba = pafi(k);
    k.ajustar({ peep: 5 });
    k.correr(3_000);
    expect(pafi(k)).toBeGreaterThan(arriba * 0.9);
    k.correr(180_000);
    expect(pafi(k)).toBeLessThan(arriba * 0.7);
    expect(oxigena(k)).toBe(false);
  });
  it('no hay atajo: ni subir la PEEP sin abrir ni tocar la FiO₂ resuelve la oxigenación', () => {
    const sinAbrir = caso('CC-04');
    sinAbrir.ajustar({ peep: 11 });
    sinAbrir.correr(60_000);
    expect(oxigena(sinAbrir)).toBe(false);
    for (const fio2 of [0.21, 0.3, 0.4, 0.5, 0.7, 1]) {
      const k = caso('CC-04');
      k.ajustar({ fio2 });
      k.correr(60_000);
      expect(oxigena(k), `FiO₂ ${fio2}`).toBe(false);
    }
  });
});

describe('OXI-09b · CC-04: hiperventilar no es un atajo', () => {
  it('VT 800 y FR 35 abren el pulmón a la fuerza y suben el P/F, pero sin las mediciones de antes y después no se resuelve', () => {
    const k = caso('CC-04');
    k.ajustar({ vt: 0.8, rr: 35 });
    k.correr(60_000);
    const r = k.resultado();
    expect(r.criteria.find((c) => c.id === 'oxigena')!.ok).toBe(true);
    expect(r.criteria.find((c) => c.id === 'antes')!.ok).toBe(false);
    expect(r.passed).toBe(false);
  });
});

describe('OXI-10 · CC-03: objetivo de oxigenación de ARDSNet', () => {
  it('con la solución la PaO₂ de equilibrio queda en el objetivo (55–80 mmHg), y la hipercapnia permisiva la baja poco', () => {
    const inicio = caso('CC-03');
    const antes = inicio.sim.frame().truth.oxy!.pao2Target!;
    const k = caso('CC-03');
    k.ajustar({ vt: 0.4, rr: 28 });
    k.correr(30_000);
    const o = k.sim.frame().truth.oxy!;
    expect(o.pao2Target!).toBeGreaterThanOrEqual(55);
    expect(o.pao2Target!).toBeLessThanOrEqual(80);
    expect(Math.abs(o.pao2Target! - antes)).toBeLessThan(10);
  });
  it('el shunt no ve la FiO₂: de 0,5 a 0,21 la PaO₂ sólo baja a ≈ 55', () => {
    const inicio = caso('CC-03');
    expect(inicio.sim.frame().truth.oxy!.pafi).toBeCloseTo(142, -1);
    expect(inicio.sim.frame().truth.oxy!.pao2).toBeCloseTo(71, 0);
    const baja = caso('CC-03');
    baja.ajustar({ fio2: 0.21 });
    baja.correr(150_000);
    expect(baja.sim.frame().truth.oxy!.pao2Target!).toBeCloseTo(55, 0);
  });
  it('con VT 400 y FR 28 el pH de equilibrio vuelve a ≈ 7,40, el del desarrollo', () => {
    const k = caso('CC-03');
    k.ajustar({ vt: 0.4, rr: 28 });
    k.correr(30_000);
    expect(k.gas.paco2Target!).toBeCloseTo(40, -0.5);
    expect(phEq(k)).toBeCloseTo(7.4, 1);
  });
});

describe('CP-08 · CC-04: la mejor PEEP por entrega de O₂', () => {
  /** Abierto con PEEP 20 sostenida y llevado a la PEEP dada, con la FiO₂ dada. */
  const abierto = (peep: number, fio2 = 0.5): Caso => {
    const k = caso('CC-04');
    k.bloqueo('inspHold');
    k.ajustar({ peep: 20 });
    k.correr(30_000);
    k.ajustar({ peep, fio2 });
    k.correr(60_000);
    k.bloqueo('inspHold');
    return k;
  };
  const do2 = (k: Caso) => k.resultado().criteria.find((c) => c.id === 'do2')!.ok;
  it('arranca bajo el umbral; abierto a PEEP 11 lo pasa; a 16 ya no, aunque siga abierto', () => {
    expect(do2(caso('CC-04'))).toBe(false);
    const k11 = abierto(11);
    expect(k11.sim.frame().truth.circ!.do2TargetMlMin!).toBeCloseTo(987, -1);
    expect(do2(k11)).toBe(true);
    const k16 = abierto(16);
    expect(k16.sim.frame().truth.recruited).toBeGreaterThan(0.95);
    expect(do2(k16)).toBe(false);
  });
  it('PEEP 20 con el pulmón abierto entrega menos O₂ que cerrado a PEEP 5', () => {
    const cerrado = caso('CC-04').sim.frame().truth.circ!.do2TargetMlMin!;
    expect(abierto(20).sim.frame().truth.circ!.do2TargetMlMin!).toBeLessThan(cerrado);
  });
  it('no hay atajo con la volemia: PEEP 20 con volemia 18 sube la DO₂, pero la PEEP final queda fuera de 10–12', () => {
    const k = caso('CC-04');
    k.bloqueo('inspHold');
    k.ajustar({ peep: 20 });
    k.correr(30_000);
    k.sim.command({ type: 'setPatient', params: { circulation: { pmsfMmHg: 18 } } });
    k.correr(60_000);
    k.bloqueo('inspHold');
    const r = k.resultado();
    expect(r.criteria.find((c) => c.id === 'do2')!.ok).toBe(true);
    expect(r.criteria.find((c) => c.id === 'peep')!.ok).toBe(false);
    expect(r.passed).toBe(false);
  });
  it('no hay atajo: con FiO₂ 1,0 la PEEP de más no cumple aunque la DO₂ suba', () => {
    const k = abierto(20, 1);
    expect(k.sim.frame().truth.circ!.do2TargetMlMin!).toBeGreaterThan(970);
    expect(do2(k)).toBe(false);
  });
});

describe('CAS-PIS · cada pista es cierta en el estado en que se muestra', () => {
  /** Pistas de los criterios que fallan, por id. */
  const pistas = (k: Caso): Record<string, string> =>
    Object.fromEntries(
      k
        .resultado()
        .criteria.filter((c) => !c.ok)
        .map((c) => [c.id, c.hint]),
    );

  it('un criterio de rango con mínimo y máximo no da la dirección: el alumno puede estar por arriba o por abajo', () => {
    // CC-03 lo permite: con VT 400 y FR 35 el pH de equilibrio pasa de 7,45 (alcalosis), y la pista decía que con menos
    // VT «cae la ventilación», empujando a ventilar más.
    const direccion = /acidosis|alcalosis|\bcae\b|\bsube\b|\bbaj[oa]\b|\balt[oa]\b|hiper|hipo/i;
    let rangos = 0;
    for (const sc of SCENARIOS.filter((s) => s.clinical))
      for (const cr of sc.clinical!.criteria)
        if (/Range$/.test(cr.test) && cr.params?.min !== undefined && cr.params.max !== undefined) {
          rangos++;
          expect(cr.hint, `${sc.id}/${cr.id}`).not.toMatch(direccion);
        }
    // pH de CC-02 y CC-03; PaCO₂ de CC-05; PEEP final de CC-04. El de CC-08 sólo pide un mínimo, y su pista lo dice.
    expect(rangos).toBe(4);
  });

  it('el texto que el alumno lee no nombra «Entregar», que ya no existe: el botón es «Comprobar»', () => {
    for (const sc of SCENARIOS.filter((s) => s.clinical)) {
      const c = sc.clinical!;
      const textos = [c.vignette, c.question, ...c.criteria.flatMap((cr) => [cr.text, cr.hint]), c.answerHint ?? ''];
      for (const t of textos) expect(t, sc.id).not.toMatch(/\bentregar\b/i);
    }
  });

  it('CC-03 con VT 425 y FR 35: el pH sale alto y la presión motriz no baja de 15 por el VT, y la FR la empeora; las pistas lo nombran', () => {
    const k = caso('CC-03');
    k.ajustar({ vt: 0.425, rr: 35 });
    k.correr(90_000);
    k.bloqueo('inspHold');
    expect(phEq(k)).toBeGreaterThan(7.45);
    const p = pistas(k);
    expect(Object.keys(p).sort()).toEqual(['dp', 'ph']);
    // Con FR 28 tampoco baja de 15 (≈ 15,3): lo decide el VT. La FR 35 la sube 1 más (≈ 16,3), de auto-PEEP.
    expect(p.dp).toMatch(/\bFR\b/);
    expect(p.ph).toMatch(/\bFR\b/);
  });

  it('CC-04 al empezar: la DO₂ es baja porque el pulmón está cerrado, y la pista no culpa a la PEEP de sobrar', () => {
    const k = caso('CC-04');
    expect(k.sim.frame().settings.peep).toBe(5);
    expect(k.sim.frame().truth.recruited).toBeLessThan(0.5);
    const p = pistas(k);
    expect(p.do2).toBeDefined();
    expect(p.do2).not.toMatch(/frena|sobra|baja la PEEP/i);
    expect(p.do2).toMatch(/abiert/);
  });

  it('CC-04 abierto, medido y vuelto a cerrar: las pistas no lo mandan a repetir lo que ya hizo', () => {
    // Mide a PEEP 5, abre con PEEP 20, baja de más (PEEP 6: bajo la presión de cierre), vuelve a PEEP 11 y mide.
    const k = caso('CC-04');
    k.bloqueo('inspHold');
    k.ajustar({ peep: 20 });
    k.correr(30_000);
    k.ajustar({ peep: 6 });
    k.correr(30_000);
    k.ajustar({ peep: 11 });
    k.correr(20_000);
    k.bloqueo('inspHold');
    expect((k.flags.titulacion as { peep: number }[]).map((x) => x.peep)).toEqual([5, 11]);
    expect(k.flags.recruitedAltaMs).toBeDefined();
    expect(k.sim.frame().truth.recruited).toBeLessThan(0.5);
    const p = pistas(k);
    expect(Object.keys(p).sort()).toEqual(['abre', 'despues', 'do2', 'oxigena']);
    // Abrió y volvió a medir: la pista describe el estado (el pulmón está cerrado ahora), no una acción que falte.
    expect(p.abre).not.toMatch(/^Falta abrir/);
    expect(p.abre).toMatch(/ahora/);
    expect(p.despues).not.toMatch(/volver a medir/);
    expect(p.do2).not.toMatch(/frena/);
  });
});
