import { describe, expect, it } from 'vitest';
import type { ProcedureResult } from '../../src/domain/types';
import type { EngineFrame } from '../../src/engine/simulator';
import { Simulator } from '../../src/engine/simulator';
import { defaultInit, REFERENCE_PROFILE } from '../../src/profiles';
import { SCENARIOS, type LessonTask } from '../../src/scenarios';
import { LESSON_TESTS, nextCompletedTask, type LessonContext } from '../../src/ui/lesson';
import { runUntilBreath } from '../helpers';

// Un objetivo que no se puede cumplir es peor que no tener objetivo: el alumno cree que hace mal lo que hace bien.
// Tres escenarios tenían uno —SC-04, SC-05 y SC-17— y, como sólo se evaluaba el primer pendiente, bloqueaban también
// a los que venían detrás: SC-04 quedaba en 0 de 3 alcanzables. Aquí se recorre cada lección haciendo lo que pide.

function simular(id: string) {
  const e = SCENARIOS.find((s) => s.id === id)!;
  const base = defaultInit({});
  return new Simulator(
    defaultInit({
      patient: { ...e.patient },
      effort: { ...e.effort },
      sensors: { ...e.sensors },
      settings: { ...base.settings, ...(e.settings ?? {}) },
      initialV: e.initialV ?? 'equilibrium',
    }),
    REFERENCE_PROFILE,
  );
}

/** Alumno virtual: acumula banderas como lo hace la interfaz y marca los objetivos que se van cumpliendo. */
class Alumno {
  readonly hechos = new Set<string>();
  readonly flags: Record<string, unknown> = {};
  settingsChangeMs = -1;
  constructor(
    private readonly id: string,
    private readonly tareas: LessonTask[],
  ) {}
  mirar(frame: EngineFrame): void {
    const perturbaciones = SCENARIOS.find((s) => s.id === this.id)?.perturbations ?? [];
    const ctx: LessonContext = {
      frame,
      scenarioId: this.id,
      lessonStartMs: 0,
      patientChangeMs: -1,
      settingsChangeMs: this.settingsChangeMs,
      perturbationMs: perturbaciones.length ? Math.min(...perturbaciones.map((p) => p.atSimTimeMs)) : undefined,
      flags: this.flags,
    };
    for (let i = 0; i < this.tareas.length; i++) {
      const t = nextCompletedTask(this.tareas, this.hechos, ctx);
      if (!t) break;
      this.hechos.add(t.id);
    }
  }
  /** Anota un bloqueo válido como hace el panel de bloqueo, para el objetivo que compara mesetas. */
  anotarBloqueo(frame: EngineFrame): void {
    const h = frame.procedure.last.inspHold;
    if (!h || h.quality !== 'valid' || h.values.pplat?.value === null || h.values.pplat?.value === undefined) return;
    const previos = (this.flags.inspHolds as { d: number; p: number }[] | undefined) ?? [];
    this.flags.inspHolds = [...previos, { d: h.requestedDurationS ?? 0, p: h.values.pplat.value }];
  }
}

/** Corre un bloqueo inspiratorio de la duración pedida y devuelve el cuadro cuando termina. */
function bloqueo(sim: Simulator, durationS: number): EngineFrame {
  sim.command({ type: 'requestHold', kind: 'inspHold', durationS });
  for (let i = 0; i < 80_000 && sim.frame().procedure.current; i++) sim.step();
  for (let i = 0; i < 80_000 && !sim.frame().procedure.last.inspHold; i++) sim.step();
  return sim.frame();
}

describe('OBJ · las lecciones se pueden terminar', () => {
  it('SC-15 · la Cstat pasa por un máximo: a PEEP 18 ya no llega a 70 y a PEEP 15 sí; los tres objetivos se cumplen', () => {
    const esc = SCENARIOS.find((s) => s.id === 'SC-15')!;
    const sim = simular('SC-15');
    const a = new Alumno('SC-15', esc.lesson!.tasks);
    const cstat = (peep: number): number => {
      sim.command({ type: 'confirmSettings', changes: { peep } });
      sim.run(30_000);
      sim.procedures.last.inspHold = null;
      const frame = bloqueo(sim, 3);
      a.mirar(frame);
      expect(frame.procedure.last.inspHold!.quality, `PEEP ${peep}`).toBe('valid');
      return frame.procedure.last.inspHold!.values.cstat!.value! * 1000;
    };
    expect(cstat(5)).toBeCloseTo(43.4, 0);
    expect([...a.hechos]).toEqual(['medir']);
    expect(cstat(18)).toBeLessThan(70);
    expect([...a.hechos]).toEqual(['medir', 'subir']);
    expect(cstat(15)).toBeGreaterThan(74);
    expect([...a.hechos]).toEqual(['medir', 'subir', 'mejor']);
  });
  it('SC-16 · la PEEP total la fija el colapso: con PEEP 3 y con 8 queda entre 9 y 10, y la intrínseca cae de ≈ 6 a menos de 2', () => {
    // Antes de E-154, con la vía aérea más resistente que el tramo que colapsa, subía de 9,1 a 11,0.
    const total = (peep: number): number => {
      const sim = simular('SC-16');
      sim.command({ type: 'confirmSettings', changes: { peep } });
      sim.run(90_000);
      sim.command({ type: 'requestHold', kind: 'expHold', durationS: 3 });
      for (let i = 0; i < 80_000 && !sim.frame().procedure.last.expHold; i++) sim.step();
      const { quality, values } = sim.frame().procedure.last.expHold!;
      expect(quality, `PEEP ${peep}`).toBe('valid');
      return values.peepTot!.value!;
    };
    const con3 = total(3),
      con8 = total(8);
    for (const t of [con3, con8]) {
      expect(t).toBeGreaterThan(9);
      expect(t).toBeLessThan(10);
    }
    expect(Math.abs(con8 - con3)).toBeLessThan(0.6);
    expect(con3 - 3).toBeGreaterThan(5.5);
    expect(con8 - 8).toBeLessThan(2);
  });
  it('SC-04 · Plimit recorta la entrega: los tres objetivos se cumplen', () => {
    const esc = SCENARIOS.find((s) => s.id === 'SC-04')!;
    const sim = simular('SC-04');
    const a = new Alumno('SC-04', esc.lesson!.tasks);
    runUntilBreath(sim, 4);
    // La perturbación de los 20 s: la resistencia inspiratoria sube.
    sim.command({ type: 'setPatient', params: { rInsp: esc.perturbations?.[0]?.patient?.rInsp as number } });
    runUntilBreath(sim, 12);
    a.mirar(sim.frame());
    // Objetivo 1: el VTesp cae por debajo del programado de forma visible, no por un pelo.
    const vte = (sim.frame().metrics.vte?.value as number) * 1000;
    expect(vte, `VTesp ${vte.toFixed(0)} mL`).toBeLessThan((sim.frame().settings.vt as number) * 900);
    expect(a.hechos.has('observe'), `VTesp ${vte.toFixed(0)} mL contra un umbral de 450`).toBe(true);
    // Objetivo 2: subir Plimit.
    a.flags.plimitChanged = true;
    runUntilBreath(sim, 14);
    a.mirar(sim.frame());
    expect(a.hechos.has('plimit')).toBe(true);
    // Objetivo 3: un bloqueo inspiratorio válido.
    runUntilBreath(sim, 16);
    a.mirar(bloqueo(sim, 3));
    expect(a.hechos.has('hold')).toBe(true);
    expect(a.hechos.size).toBe(esc.lesson!.tasks.length);
  });

  it('SC-05 · esfuerzos que no disparan: los tres objetivos se cumplen', () => {
    const esc = SCENARIOS.find((s) => s.id === 'SC-05')!;
    const sim = simular('SC-05');
    const a = new Alumno('SC-05', esc.lesson!.tasks);
    runUntilBreath(sim, 3);
    a.mirar(sim.frame());
    expect(a.hechos.size, 'sin tocar nada no debería haber ningún objetivo cumplido').toBe(0);
    // Objetivo 1: bajar el disparo por flujo a 1 L/min, que es lo que pide la tarea.
    expect(sim.command({ type: 'confirmSettings', changes: { flowTrigger: 1 / 60 } }).accepted).toBe(true);
    a.settingsChangeMs = sim.simTimeMs;
    // Objetivo 2: basta con conseguir UNA asistida, no con mover la media de ocho respiraciones.
    for (let n = 5; n <= 14; n++) {
      runUntilBreath(sim, n);
      a.mirar(sim.frame());
    }
    const asistidas = sim.breaths.filter((b) => b.type === 'assisted').length;
    expect(asistidas, 'el disparo bajado tiene que producir asistidas').toBeGreaterThan(0);
    expect(a.hechos.has('trig')).toBe(true);
    expect(a.hechos.has('assisted'), `${asistidas} asistidas y el objetivo sin marcar`).toBe(true);
    // Objetivo 3: intentar un bloqueo, válido o no.
    a.mirar(bloqueo(sim, 3));
    expect(a.hechos.size).toBe(esc.lesson!.tasks.length);
  });

  it('SC-19 · presión de soporte: espontáneas, PS a 15 y apnea con recuperación', () => {
    const esc = SCENARIOS.find((s) => s.id === 'SC-19')!;
    const sim = simular('SC-19');
    const a = new Alumno('SC-19', esc.lesson!.tasks);
    runUntilBreath(sim, 6);
    a.mirar(sim.frame());
    expect(sim.breaths.every((b) => b.type === 'spontaneous')).toBe(true);
    expect(a.hechos.has('spont')).toBe(true);
    expect(a.hechos.size, 'PS sigue en 10 y no hubo apnea').toBe(1);
    // Objetivo 2: PS 15 → el VT sube claramente (≈ 750 mL con C 50 y Pmus 8).
    expect(sim.command({ type: 'confirmSettings', changes: { psupport: 15 } }).accepted).toBe(true);
    runUntilBreath(sim, 14);
    a.mirar(sim.frame());
    expect(sim.frame().metrics.vte!.value!).toBeGreaterThan(0.65);
    expect(a.hechos.has('ps')).toBe(true);
    // Objetivo 3: apnea (el evento del panel apaga el esfuerzo) → alarma; deshacerla → espontánea → resuelta.
    expect(sim.command({ type: 'setEffort', params: { enabled: false } }).accepted).toBe(true);
    sim.run(26_000);
    a.mirar(sim.frame());
    expect(sim.alarms.get('apnea')!.conditionActive).toBe(true);
    expect(a.hechos.has('apnea'), 'con la alarma activa el objetivo aún no está cumplido').toBe(false);
    expect(sim.command({ type: 'setEffort', params: { enabled: true } }).accepted).toBe(true);
    sim.run(10_000);
    a.mirar(sim.frame());
    expect(sim.alarms.get('apnea')!.conditionActive).toBe(false);
    expect(a.hechos.has('apnea')).toBe(true);
    expect(a.hechos.size).toBe(esc.lesson!.tasks.length);
  });

  it('SC-20 · ciclado tardío: el Ti supera al esfuerzo hasta subir el ciclaje al 50 %', () => {
    const esc = SCENARIOS.find((s) => s.id === 'SC-20')!;
    const sim = simular('SC-20');
    const a = new Alumno('SC-20', esc.lesson!.tasks);
    runUntilBreath(sim, 6);
    a.mirar(sim.frame());
    const ti = sim.breaths.at(-1)!.tInspS;
    expect(ti, `Ti ${ti.toFixed(2)} s frente a un esfuerzo de 0,6 s`).toBeGreaterThan(0.9);
    expect(a.hechos.has('late')).toBe(true);
    expect(a.hechos.size).toBe(1);
    expect(sim.command({ type: 'confirmSettings', changes: { expTriggerPct: 0.5 } }).accepted).toBe(true);
    runUntilBreath(sim, 12);
    a.mirar(sim.frame());
    const ti2 = sim.breaths.at(-1)!.tInspS;
    expect(ti2, `Ti ${ti2.toFixed(2)} s con ciclaje al 50 %`).toBeLessThan(0.7);
    expect(a.hechos.has('ets')).toBe(true);
    expect(a.hechos.has('fixed')).toBe(true);
    expect(a.hechos.size).toBe(esc.lesson!.tasks.length);
  });

  it('SC-21 · ventilación protectora: ΔP alta, VT reducido con ΔP < 15 y potencia bajo 15 J/min', () => {
    const esc = SCENARIOS.find((s) => s.id === 'SC-21')!;
    const sim = simular('SC-21');
    const a = new Alumno('SC-21', esc.lesson!.tasks);
    runUntilBreath(sim, 4);
    a.mirar(sim.frame());
    expect(a.hechos.size, 'sin medir nada no hay objetivo cumplido').toBe(0);
    const primero = bloqueo(sim, 3);
    expect(primero.procedure.last.inspHold?.values.driving?.value ?? 0).toBeGreaterThanOrEqual(15);
    expect(sim.frame().metrics.mechPower!.value!).toBeGreaterThan(18);
    a.mirar(primero);
    expect(a.hechos.has('dp')).toBe(true);
    expect(sim.command({ type: 'confirmSettings', changes: { vt: 0.35 } }).accepted).toBe(true);
    a.settingsChangeMs = sim.simTimeMs;
    // La potencia se promedia como VMesp: el último minuto más una respiración (URM SW10 13-23). Hay que esperar ese minuto.
    sim.run(65_000);
    a.mirar(bloqueo(sim, 3));
    expect(a.hechos.has('vt')).toBe(true);
    expect(a.hechos.has('mp')).toBe(true);
    expect(sim.frame().metrics.mechPower!.value!).toBeLessThan(15);
    expect(a.hechos.size).toBe(esc.lesson!.tasks.length);
  });

  it('SC-22 · fuga: se ve en la tabla, dispara sola y se calla subiendo el umbral', () => {
    const esc = SCENARIOS.find((s) => s.id === 'SC-22')!;
    const sim = simular('SC-22');
    const a = new Alumno('SC-22', esc.lesson!.tasks);
    for (let n = 2; n <= 8; n++) {
      runUntilBreath(sim, n);
      a.mirar(sim.frame());
    }
    expect(sim.frame().metrics.leakPct!.value!).toBeGreaterThan(0.15);
    expect(
      sim.breaths.some((b) => b.type === 'assisted'),
      'autodisparo con el esfuerzo apagado',
    ).toBe(true);
    expect(a.hechos.has('leak')).toBe(true);
    expect(a.hechos.has('auto')).toBe(true);
    expect(a.hechos.has('trig')).toBe(false);
    expect(sim.command({ type: 'confirmSettings', changes: { flowTrigger: 4 / 60 } }).accepted).toBe(true);
    a.settingsChangeMs = sim.simTimeMs; // como lessonTracker al confirmar un ajuste
    const antes = sim.breaths.length;
    runUntilBreath(sim, antes + 7);
    a.mirar(sim.frame());
    expect(
      sim.breaths.slice(antes + 2).every((b) => b.type === 'mandatory'),
      'sin autodisparo por encima de la fuga',
    ).toBe(true);
    expect(a.hechos.size).toBe(esc.lesson!.tasks.length);
  });

  it('SC-23 · desconexión: alarma, reconexión que la resuelve y reconocimiento que limpia la banda', () => {
    const esc = SCENARIOS.find((s) => s.id === 'SC-23')!;
    const sim = simular('SC-23');
    const a = new Alumno('SC-23', esc.lesson!.tasks);
    runUntilBreath(sim, 3);
    a.mirar(sim.frame());
    expect(a.hechos.size).toBe(0);
    sim.command({ type: 'setPatient', params: { disconnected: true } });
    runUntilBreath(sim, 6);
    a.mirar(sim.frame());
    expect(a.hechos.has('disc')).toBe(true);
    expect(a.hechos.has('back')).toBe(false);
    sim.command({ type: 'setPatient', params: { disconnected: false } });
    runUntilBreath(sim, 9);
    a.mirar(sim.frame());
    expect(a.hechos.has('back')).toBe(true);
    expect(a.hechos.has('ack'), 'la banda gris no es azul').toBe(false);
    a.flags.alarmSeen = true; // abrió la lista de alarmas
    sim.command({ type: 'acknowledgeAlarms' });
    sim.step();
    a.mirar(sim.frame());
    expect(a.hechos.has('ack')).toBe(true);
    expect(a.hechos.size).toBe(esc.lesson!.tasks.length);
  });

  it('SC-17 · pendelluft: la meseta corta que se pide es una que el equipo acepta', () => {
    const esc = SCENARIOS.find((s) => s.id === 'SC-17')!;
    const sim = simular('SC-17');
    const a = new Alumno('SC-17', esc.lesson!.tasks);
    runUntilBreath(sim, 3);
    // Una oclusión de 2 s no da meseta válida en este pulmón: la presión sigue cayendo. Eso es correcto y por eso la
    // tarea pide 4 s, que es la más corta que el equipo da por asentada.
    const corta2 = bloqueo(sim, 2);
    expect(corta2.procedure.last.inspHold?.quality).toBe('invalid');

    runUntilBreath(sim, 8);
    const corta = bloqueo(sim, 4);
    expect(corta.procedure.last.inspHold?.quality).toBe('valid');
    a.anotarBloqueo(corta);
    a.mirar(corta);
    expect(a.hechos.has('corto')).toBe(true);

    runUntilBreath(sim, 14);
    const larga = bloqueo(sim, 15);
    expect(larga.procedure.last.inspHold?.quality).toBe('valid');
    a.anotarBloqueo(larga);
    a.mirar(larga);
    const pCorta = corta.procedure.last.inspHold!.values.pplat!.value as number;
    const pLarga = larga.procedure.last.inspHold!.values.pplat!.value as number;
    expect(pLarga, `corta ${pCorta} · larga ${pLarga}`).toBeLessThan(pCorta - 0.5);
    expect(a.hechos.has('largo')).toBe(true);

    a.flags.truthOpen = true;
    a.mirar(sim.frame());
    expect(a.hechos.size).toBe(esc.lesson!.tasks.length);
  });

  it('un objetivo que no se cumple ya no bloquea a los que vienen detrás', () => {
    // La regla anterior evaluaba sólo el primer pendiente y devolvía sin mirar los demás, así que un objetivo
    // imposible dejaba muertos a todos los siguientes: SC-04 quedaba en 0 de 3 alcanzables.
    const tareas: LessonTask[] = [
      { id: 'imposible', text: 'nunca', test: 'noExisteEsteTest' as never },
      { id: 'alcanzable', text: 'sí', test: 'truthOpen' },
    ];
    const sim = simular('SC-01');
    runUntilBreath(sim, 2);
    const ctx: LessonContext = {
      frame: sim.frame(),
      scenarioId: 'SC-01',
      lessonStartMs: 0,
      patientChangeMs: -1,
      settingsChangeMs: -1,
      flags: { truthOpen: true },
    };
    expect(LESSON_TESTS['noExisteEsteTest']).toBeUndefined();
    expect(nextCompletedTask(tareas, new Set(), ctx)?.id).toBe('alcanzable');
  });
  it('SC-09 · la lección de alarmas sigue siendo terminable con los límites puestos', () => {
    // Con límites configurados, un ventilador que entrega 0 mL alarma por Pmáx y además por VTesp y VMesp bajos. La
    // banda no vuelve a verde hasta reconocer también esas dos: el objetivo «vuelve a verde» tiene que seguir siendo
    // alcanzable, que es justo lo que se rompió en otros escenarios.
    const esc = SCENARIOS.find((s) => s.id === 'SC-09')!;
    const sim = simular('SC-09');
    const a = new Alumno('SC-09', esc.lesson!.tasks);
    runUntilBreath(sim, 4);
    sim.command({ type: 'setPatient', params: { rInsp: esc.perturbations?.[0]?.patient?.rInsp as number } });
    for (let n = 6; n <= 16; n++) runUntilBreath(sim, n);
    expect(
      sim.frame().alarms.some((x) => x.conditionActive),
      'la perturbación tiene que alarmar',
    ).toBe(true);
    a.flags.alarmSeen = true; // el alumno abre la lista con la alarma activa
    a.mirar(sim.frame());
    expect(a.hechos.has('alarm')).toBe(true);
    sim.command({ type: 'acknowledgeAlarms' });
    a.mirar(sim.frame());
    expect(a.hechos.has('ack')).toBe(true);
    // Deshacer el evento y reconocer lo que se activó después: la banda vuelve a verde.
    sim.command({ type: 'setPatient', params: { rInsp: esc.patient.rInsp } });
    for (let n = 18; n <= 34; n++) runUntilBreath(sim, n);
    sim.command({ type: 'acknowledgeAlarms' });
    for (let n = 35; n <= 38; n++) runUntilBreath(sim, n);
    a.mirar(sim.frame());
    expect(
      sim.frame().alarmBar.color,
      JSON.stringify(sim.frame().alarms.map((x) => [x.id, x.conditionActive, x.acknowledgedAtMs !== null])),
    ).toBe('green');
    expect(a.hechos.size).toBe(esc.lesson!.tasks.length);
  });
});

describe('ALM · los límites por omisión vigilan sin molestar', () => {
  it('ninguno viene en Off salvo la PEEP espiratoria, como en las fotografías', () => {
    // Un ventilador de enseñanza cuyo estado inicial es «no se evalúa ninguna alarma» enseña lo contrario de lo que
    // debe: el alumno nunca se topa con una alarma que no haya provocado él a propósito.
    const l = defaultInit({}).alarmLimits;
    const enOff = Object.entries(l)
      .filter(([, v]) => v === 'off')
      .map(([k]) => k);
    expect(enOff.sort()).toEqual(['peepeHigh', 'peepeLow']);
  });

  it('sólo el escenario de asincronías alarma, y por lo que debe', () => {
    // Los valores están dimensionados sobre los ajustes por omisión. Esta prueba fija el resultado del ajuste: que
    // trece escenarios recorran su lección sin ruido y que el del doble disparo sí avise.
    const ruidosos: string[] = [];
    for (const e of SCENARIOS) {
      if (e.id === 'SC-P') continue;
      const base = defaultInit({});
      const sim = new Simulator(
        defaultInit({
          patient: { ...e.patient },
          effort: { ...e.effort },
          sensors: { ...e.sensors },
          settings: { ...base.settings, ...(e.settings ?? {}) },
          alarmLimits: { ...base.alarmLimits, ...(e.alarmLimits ?? {}) },
          initialV: e.initialV ?? 'equilibrium',
        }),
        REFERENCE_PROFILE,
      );
      const vistas = new Set<string>();
      for (let n = 6; n <= 22; n++) {
        runUntilBreath(sim, n);
        for (const a of sim.frame().alarms) if (a.conditionActive) vistas.add(a.id);
      }
      if (vistas.size) ruidosos.push(`${e.id}: ${[...vistas].sort().join(',')}`);
    }
    // Los casos alarman cuando su problema es justo ése, y la viñeta lo cuenta: la hipoventilación de CC-05 (volumen
    // minuto bajo) y el soporte excesivo de CC-06 (VT espirado alto). Las dos fugas (CC-07 y SC-22) ya no avisan: con la
    // ley del orificio escapa menos gas a la presión pico que con la lineal y devuelven 267–278 mL, por encima del
    // límite de 250, aunque pierden ≈ 45 % del VTi; la fuga se ve en la tabla y en el autodisparo. CC-08 tampoco: con
    // el lazo de presión del equipo el soporte no hace el pico de flujo inicial de la fuente ideal, el ciclado por
    // flujo deja de cortar antes de tiempo las respiraciones de esfuerzo débil y ninguna sale bajo 250 mL.
    // SC-18 ya no da VTesp bajo: sus respiraciones apiladas bajan del límite una a una, nunca tres seguidas, y el equipo
    // exige tres (URM SW10 8-25). CC-11 alarma de apnea y pasa al respaldo: es su viñeta
    // (la sobreasistencia apaga el impulso químico, E-140).
    expect(ruidosos.sort()).toEqual(['CC-05: mveLow', 'CC-06: vteHigh', 'CC-11: apnea,backup', 'SC-18: vteHigh']);
  });
});

// Auditoría (hallazgo 6): un bloqueo a los 25 s completaba «antes de los 20» y «después» a la vez; cambiar la PEEP a
// 4 cerraba la tarea que pide 8; y en SC-25 bastaban dos puntos a PEEP distintas para declarar la histéresis sin que
// hubiera apertura de por medio. Estas pruebas fijan la cronología: qué medición precede a qué.
describe('OBJ · las comparaciones exigen la cronología que piden', () => {
  const meseta = (completedAtMs: number): ProcedureResult =>
    ({ kind: 'inspHold', phase: 'done', quality: 'valid', completedAtMs, values: {} }) as unknown as ProcedureResult;
  const ctxCon = (h: ProcedureResult | null, peep = 5, over: Partial<LessonContext> = {}): LessonContext =>
    ({
      frame: { procedure: { last: { inspHold: h, expHold: null } }, settings: { peep } } as unknown as EngineFrame,
      scenarioId: 'SC-02',
      lessonStartMs: 0,
      patientChangeMs: -1,
      settingsChangeMs: -1,
      perturbationMs: 20_000,
      flags: {},
      ...over,
    }) as LessonContext;

  it('SC-02 · «antes del cambio» rechaza una meseta medida después (el falso logro)', () => {
    const tarde = ctxCon(meseta(25_000));
    expect(LESSON_TESTS.holdBeforePatient!(tarde)).toBe(false);
    expect(LESSON_TESTS.holdAfter20!(tarde)).toBe(true);
    expect(LESSON_TESTS.holdBeforePatient!(ctxCon(meseta(15_000)))).toBe(true);
    // Si la mecánica cambió por otra vía (panel del paciente) a los 30 s, el «antes» se mide contra ese instante.
    expect(LESSON_TESTS.holdBeforePatient!(ctxCon(meseta(25_000), 5, { patientChangeMs: 30_000 }))).toBe(true);
  });

  it('SC-02 · la tarea de PEEP exige llegar a 8 y medir la meseta después del ajuste', () => {
    const hold = meseta(30_000);
    // PEEP quedó en 4: no es lo pedido aunque haya bloqueo posterior.
    expect(LESSON_TESTS.peep8YHold!(ctxCon(hold, 4, { flags: { peepChangedMs: 25_000 } }))).toBe(false);
    // PEEP a 8 pero el bloqueo es anterior al ajuste.
    expect(LESSON_TESTS.peep8YHold!(ctxCon(meseta(10_000), 8, { flags: { peepChangedMs: 25_000 } }))).toBe(false);
    // PEEP a 8 y meseta posterior: cumple.
    expect(LESSON_TESTS.peep8YHold!(ctxCon(hold, 8, { flags: { peepChangedMs: 25_000 } }))).toBe(true);
    // Sin el registro del cambio no hay secuencia que comprobar.
    expect(LESSON_TESTS.peep8YHold!(ctxCon(hold, 8))).toBe(false);
  });

  it('SC-25 · la decremental exige una medida previa a la apertura y otra posterior', () => {
    const titulacion = (puntos: { peep: number; cstat: number; t?: number }[], recruitedAltaMs?: number) => ({
      flags: { titulacion: puntos, recruitedAltaMs },
    });
    // Dos puntos a PEEP distintas sin apertura completa de por medio: el falso logro de la auditoría.
    expect(
      LESSON_TESTS.cstatDecremental!(
        ctxCon(
          null,
          10,
          titulacion([
            { peep: 5, cstat: 30, t: 1_000 },
            { peep: 10, cstat: 45, t: 2_000 },
          ]),
        ),
      ),
    ).toBe(false);
    // Con apertura a los 1,5 s simulados: el punto de PEEP 10 posterior supera al previo → histéresis demostrada.
    expect(
      LESSON_TESTS.cstatDecremental!(
        ctxCon(
          null,
          10,
          titulacion(
            [
              { peep: 5, cstat: 30, t: 1_000 },
              { peep: 10, cstat: 45, t: 2_000 },
            ],
            1_500,
          ),
        ),
      ),
    ).toBe(true);
    // Sin punto previo a la apertura no hay comparación.
    expect(
      LESSON_TESTS.cstatDecremental!(
        ctxCon(
          null,
          11,
          titulacion(
            [
              { peep: 10, cstat: 45, t: 2_000 },
              { peep: 11, cstat: 50, t: 3_000 },
            ],
            1_500,
          ),
        ),
      ),
    ).toBe(false);
    // La ganancia tiene que ser clara (≥ 30 %), no cualquier diferencia.
    expect(
      LESSON_TESTS.cstatDecremental!(
        ctxCon(
          null,
          10,
          titulacion(
            [
              { peep: 5, cstat: 40, t: 1_000 },
              { peep: 10, cstat: 45, t: 2_000 },
            ],
            1_500,
          ),
        ),
      ),
    ).toBe(false);
  });

  it('SC-25 · la medida «dereclutada» deja de contar una vez abierto el pulmón', () => {
    expect(LESSON_TESTS.holdDereclutada!(ctxCon(meseta(5_000)))).toBe(true);
    expect(LESSON_TESTS.holdDereclutada!(ctxCon(meseta(5_000), 5, { flags: { recruitedAltaMs: 4_000 } }))).toBe(false);
  });

  it('SC-02 en el simulador: medir sólo después de los 20 s deja «antes» sin cumplir', () => {
    const esc = SCENARIOS.find((s) => s.id === 'SC-02')!;
    const sim = simular('SC-02');
    const a = new Alumno('SC-02', esc.lesson!.tasks);
    runUntilBreath(sim, 8); // ≈ 32 s a FR 15: la hora del cambio programado ya pasó
    a.mirar(bloqueo(sim, 3));
    expect(sim.frame().procedure.last.inspHold!.completedAtMs!).toBeGreaterThan(20_000);
    expect(a.hechos.has('meseta')).toBe(false);
    expect(a.hechos.has('after')).toBe(true);
    // Con la medición de verdad antes del cambio, «antes» sí se cumple.
    const sim2 = simular('SC-02');
    const a2 = new Alumno('SC-02', esc.lesson!.tasks);
    a2.mirar(bloqueo(sim2, 3));
    expect(sim2.frame().procedure.last.inspHold!.completedAtMs!).toBeLessThan(20_000);
    expect(a2.hechos.has('meseta')).toBe(true);
  });
});
