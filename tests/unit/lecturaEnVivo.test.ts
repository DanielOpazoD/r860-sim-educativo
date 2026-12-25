import { describe, expect, it } from 'vitest';
import { Simulator, type EngineFrame } from '../../src/engine/simulator';
import { defaultInit, REFERENCE_PROFILE } from '../../src/profiles';
import { findScenario } from '../../src/scenarios';
import { appendSamples, type Point, type WaveBreath } from '../../src/render/plots';
import type { EffortParams } from '../../src/domain/types';
import { PATIENT_PROFILES, profileState } from '../../src/ui/patientProfiles';
import { benchSim } from '../helpers';
import {
  flujoAtrapado,
  HISTORIAL_LECTURA,
  lecturaAtrapamiento,
  lecturaAutoPeep,
  lecturaFinEspiracion,
  lecturaSinEsfuerzo,
  lecturaSinNombre,
  lecturasDeLaLinea,
  lecturasDeRespiracion,
  peepMedida,
  type ContextoLectura,
  type Lectura,
  SIN_RESPIRACION_S,
} from '../../src/ui/lecturaEnVivo';

// La lectura en vivo se calcula sobre lo que publica el motor, como lo recibe la interfaz: la traza cuadro a cuadro,
// las respiraciones terminadas y las detecciones de disparo. Cada caso usa el escenario que produce esa asincronía.

/** `linea`: lo que muestra la línea bajo el equipo tras leer cada respiración, como hace la interfaz. */
type Resultado = { lecturas: Lectura[]; atrapado: (number | null)[]; linea: Lectura[][]; sim: Simulator };

function leer(sim: Simulator, hastaMs: number, perturbar?: (sim: Simulator) => void): Resultado {
  const puntos: Point[] = [];
  const disparos: number[] = [];
  let ultimaSeq = 0;
  while (sim.simTimeMs < hastaMs) {
    for (let k = 0; k < 25; k++) {
      sim.step();
      perturbar?.(sim);
    }
    const fr: EngineFrame = sim.frame();
    for (const e of fr.eventsTail) {
      if (e.kind !== 'breath' || e.sequence <= ultimaSeq) continue;
      ultimaSeq = e.sequence;
      if (typeof (e.payload as { trigger?: unknown }).trigger === 'number') disparos.push(e.simTimeMs / 1000);
    }
    appendSamples(puntos, fr.samples);
  }
  const fr = sim.frame();
  const c: ContextoLectura = {
    mode: fr.settings.mode,
    peep: fr.settings.peep === 'off' ? 0 : fr.settings.peep,
    flowTriggerLpm: fr.settings.triggerByPressure ? null : fr.settings.flowTrigger * 60,
    pmax: fr.settings.pmax,
    expTriggerPct: fr.settings.expTriggerPct,
    peepi: fr.truth.peepiEndExp,
    contraccionEvocada: (fr.truth.effort.reverse?.amplitude ?? 0) > 0,
  };
  const respiraciones: WaveBreath[] = sim.breaths.map((b) => ({
    breathId: b.breathId,
    startSimTimeMs: b.startSimTimeMs,
    endSimTimeMs: b.endSimTimeMs,
    tInspS: b.tInspS,
    ppeak: b.ppeak,
    pplatCycle: b.pplatCycle,
    tauExpS: b.tauExpS ?? null,
    cyclingCause: b.cyclingCause,
    type: b.type,
  }));
  const lecturas: Lectura[] = [];
  const atrapado: (number | null)[] = [];
  const linea: Lectura[][] = [];
  respiraciones.forEach((b, i) => {
    lecturas.push(
      ...lecturasDeRespiracion(
        b,
        respiraciones[i - 1] ?? null,
        puntos,
        disparos,
        c,
        respiraciones.slice(Math.max(0, i - 1 - HISTORIAL_LECTURA), Math.max(0, i - 1)),
      ),
    );
    atrapado.push(flujoAtrapado(b, puntos, c.peepi));
    linea.push(lecturasDeLaLinea(lecturas, b.endSimTimeMs / 1000, 24));
  });
  return { lecturas, atrapado, linea, sim };
}

function escenario(id: string, settings: Record<string, unknown> = {}, effort: Partial<EffortParams> = {}): Simulator {
  const e = findScenario(id)!;
  const base = defaultInit({});
  return new Simulator(
    defaultInit({
      patient: { ...e.patient },
      effort: { ...e.effort, ...effort },
      sensors: { ...e.sensors },
      settings: { ...base.settings, ...(e.settings ?? {}), ...settings },
      initialV: e.initialV ?? 'equilibrium',
    }),
    REFERENCE_PROFILE,
  );
}
const cuenta = (ls: Lectura[], kind: Lectura['kind'], desdeS = 0): number => ls.filter((l) => l.kind === kind && l.t >= desdeS).length;
/** Aplica las perturbaciones del escenario (paciente y esfuerzo) a su hora, como el anfitrión del motor. */
function perturbaciones(id: string): (sim: Simulator) => void {
  const pendientes = [...findScenario(id)!.perturbations];
  return (sim) => {
    while (pendientes.length && sim.simTimeMs >= pendientes[0]!.atSimTimeMs) {
      const p = pendientes.shift()!;
      if (p.patient) sim.command({ type: 'setPatient', params: p.patient });
      if (p.effort) sim.command({ type: 'setEffort', params: p.effort });
    }
  };
}
/** Respiraciones distintas con al menos una lectura de ese tipo. */
const respiracionesCon = (ls: Lectura[], kind: Lectura['kind']): number =>
  new Set(ls.filter((l) => l.kind === kind).map((l) => l.breathId)).size;
const NUEVAS: Lectura['kind'][] = ['hambre', 'cicladoPrecoz', 'cicladoTardio', 'reverso'];

describe('LEC-V · la lectura en vivo nombra lo que pasa en la curva', () => {
  it('banco pasivo (SC-01): nada que anotar y el flujo vuelve a cero', () => {
    const r = leer(escenario('SC-01'), 40_000);
    expect(r.lecturas).toEqual([]);
    expect(r.atrapado.length).toBeGreaterThan(8);
    expect(r.atrapado.every((q) => q === null)).toBe(true);
    expect(lecturaAutoPeep(null)).toBeNull();
  });

  it('SC-18: Ti neural 2 s frente a Ti mecánico 1 s da dobles disparos; con Rexp 75 ninguno vuelve a disparar', () => {
    const e = findScenario('SC-18')!;
    const pendientes = [...e.perturbations];
    const r = leer(escenario('SC-18'), 120_000, (sim) => {
      while (pendientes.length && sim.simTimeMs >= pendientes[0]!.atSimTimeMs) {
        const p = pendientes.shift()!;
        if (p.patient) sim.command({ type: 'setPatient', params: p.patient });
      }
    });
    expect(cuenta(r.lecturas, 'doble')).toBeGreaterThanOrEqual(3);
    expect(r.lecturas.filter((l) => l.kind === 'doble' && l.t < 40).length).toBeGreaterThanOrEqual(3);
    expect(cuenta(r.lecturas, 'inefectivo', 45)).toBeGreaterThanOrEqual(10);
    expect(r.sim.breaths.filter((b) => b.type === 'assisted' && b.startSimTimeMs > 45_000)).toEqual([]);
    expect(cuenta(r.lecturas, 'autodisparo')).toBe(0);
    const doble = r.lecturas.find((l) => l.kind === 'doble')!;
    expect(doble.porque).toMatch(/seguía inspirando/);
    expect(doble.porque).toMatch(/\d,\d\d s/); // coma decimal: es texto, no el monitor
  });

  it('un esfuerzo regular a 48–50/min no es un doble disparo: espira 0,76–0,81 s, el doble que las apiladas de SC-18', () => {
    for (const ratePerMin of [48, 50]) {
      const r = leer(escenario('SC-19', {}, { ratePerMin, variability: undefined }), 60_000);
      expect(r.sim.breaths.length, `FR ${ratePerMin}`).toBeGreaterThan(40);
      expect(cuenta(r.lecturas, 'doble', 10), `FR ${ratePerMin}`).toBe(0); // ya con el patrón asentado
    }
  });

  it('«Esfuerzo inefectivo» (Pmus 3 a 20/min, Rexp 35): esfuerzos inefectivos, sin dobles ni autodisparos', () => {
    const { patient, effort } = profileState(PATIENT_PROFILES.find((p) => p.id === 'weak')!);
    const base = defaultInit({});
    const sim = new Simulator(
      defaultInit({ patient, effort, settings: { ...base.settings, rr: 15, flowTrigger: 2 / 60 } }),
      REFERENCE_PROFILE,
    );
    const r = leer(sim, 60_000);
    expect(cuenta(r.lecturas, 'inefectivo')).toBeGreaterThanOrEqual(5);
    expect(cuenta(r.lecturas, 'doble')).toBe(0);
    expect(cuenta(r.lecturas, 'autodisparo')).toBe(0);
    expect(r.lecturas.find((l) => l.kind === 'inefectivo')!.porque).toMatch(/auto-PEEP/);
  });

  it('SC-22: la fuga dispara respiraciones que nadie pidió', () => {
    const r = leer(escenario('SC-22'), 60_000);
    expect(cuenta(r.lecturas, 'autodisparo')).toBeGreaterThanOrEqual(3);
    expect(cuenta(r.lecturas, 'inefectivo')).toBe(0);
    expect(r.lecturas.find((l) => l.kind === 'autodisparo')!.porque).toMatch(/fuga/);
  });

  it('SC-09: desde la oclusión, cada inspiración se corta por Pmáx', () => {
    const e = findScenario('SC-09')!;
    const pendientes = [...e.perturbations];
    const r = leer(escenario('SC-09'), 30_000, (sim) => {
      while (pendientes.length && sim.simTimeMs >= pendientes[0]!.atSimTimeMs) {
        const p = pendientes.shift()!;
        if (p.patient) sim.command({ type: 'setPatient', params: p.patient });
      }
    });
    expect(cuenta(r.lecturas, 'pmax', 12)).toBeGreaterThanOrEqual(3);
    expect(r.lecturas.filter((l) => l.kind === 'pmax' && l.t < 11).length).toBe(0);
    expect(r.lecturas.find((l) => l.kind === 'pmax')!.porque).toMatch(/Pmáx 40/);
  });

  it('CC-02: el flujo espiratorio no vuelve a cero y la lectura manda a medir la PEEP total', () => {
    const r = leer(escenario('CC-02'), 30_000);
    const q = r.atrapado.at(-1)!;
    expect(q).toBeLessThan(-3);
    expect(lecturaAutoPeep(q)).toMatch(/aire atrapado.*bloqueo espiratorio/);
    // La línea bajo el equipo pide el bloqueo; medido, dice lo que dio en vez de volver a pedirlo.
    expect(lecturaAtrapamiento(q, null)).toMatch(/no vuelve a 0 .*\. Mide la PEEP total con un bloqueo espiratorio\.$/);
    expect(lecturaAtrapamiento(q, { total: 7.2, intrinseca: 2.14 })).toMatch(
      /no vuelve a 0 .*\. Medido: PEEP total 7 y PEEPi 2,1 cmH₂O\.$/,
    );
    expect(lecturaAtrapamiento(q, 'otra')).toMatch(/no vuelve a 0 .*\. Repite el bloqueo espiratorio: lo que mediste ya no vale\.$/);
    expect(lecturaAtrapamiento(null, { total: 7, intrinseca: 2 })).toBeNull();
    // Con FR 14 sigue habiéndolo (auto-PEEP 5): se dice en todas las respiraciones, con cualquier fase del latido.
    const menos = leer(escenario('CC-02', { rr: 14 }), 60_000);
    expect(menos.atrapado.slice(3).every((x) => x !== null)).toBe(true);
  });

  it('lo medido vale mientras la PEEP total siga siendo ésa: caduca por lo que la mueve, no por un ajuste cualquiera', () => {
    const medir = (sim: Simulator): void => {
      expect(sim.command({ type: 'requestHold', kind: 'expHold', durationS: 3 }).accepted).toBe(true);
      sim.run(10_000);
      expect(sim.frame().procedure.last.expHold!.quality).toBe('valid');
    };
    const ajustar = (sim: Simulator, changes: Parameters<typeof escenario>[1]): void => {
      expect(sim.command({ type: 'confirmSettings', changes: changes! }).accepted).toBe(true);
      sim.run(15_000);
    };
    const sim = escenario('SC-03');
    sim.run(30_000);
    expect(peepMedida(sim.frame())).toBeNull();
    medir(sim);
    const { total, intrinseca } = peepMedida(sim.frame()) as { total: number; intrinseca: number };
    expect(total).toBeCloseTo(14.5, 1);
    expect(intrinseca).toBeCloseTo(8.6, 1);
    // La FiO₂ no la mueve; tampoco el tiempo, aunque el cuadro ya no guarde las respiraciones de entonces.
    ajustar(sim, { fio2: 0.4 });
    sim.run(20 * 60_000);
    expect(peepMedida(sim.frame())).toEqual({ total, intrinseca });
    // Otra FR sí; medida enseguida, a medio asentar, tampoco vale.
    ajustar(sim, { rr: 15 });
    expect(peepMedida(sim.frame())).toBe('otra');
    medir(sim);
    expect((peepMedida(sim.frame()) as { intrinseca: number }).intrinseca).toBeCloseTo(3.9, 1);
    expect(sim.command({ type: 'confirmSettings', changes: { rr: 35 } }).accepted).toBe(true);
    sim.run(3_000);
    medir(sim);
    sim.run(20_000);
    expect(peepMedida(sim.frame())).toBe('otra');
    // Tras la espera el pulmón vuelve a llenarse: lo medido a la segunda respiración se queda corto.
    medir(sim);
    expect(peepMedida(sim.frame())).not.toBe('otra');
    sim.command({ type: 'enterStandby' });
    sim.run(10_000);
    sim.command({ type: 'startVentilation' });
    sim.run(2_000);
    medir(sim);
    sim.run(20_000);
    expect(peepMedida(sim.frame())).toBe('otra');
  });

  it('con flujo limitado, otra PEEP caduca la medida aunque la total no se mueva: la intrínseca es otra', () => {
    const sim = escenario('SC-16', { rr: 24, peep: 3 });
    const medir = (): { total: number; intrinseca: number } => {
      expect(sim.command({ type: 'requestHold', kind: 'expHold', durationS: 6 }).accepted).toBe(true);
      sim.run(15_000);
      return peepMedida(sim.frame()) as { total: number; intrinseca: number };
    };
    sim.run(60_000);
    const antes = medir();
    expect(sim.command({ type: 'confirmSettings', changes: { peep: 8 } }).accepted).toBe(true);
    sim.run(45_000);
    expect(peepMedida(sim.frame())).toBe('otra');
    const despues = medir();
    expect(Math.abs(despues.total - antes.total)).toBeLessThan(1);
    expect(antes.intrinseca - despues.intrinseca).toBeGreaterThan(3);
  });

  it('resuelto, el latido no hace pasar por aire atrapado lo que el caso da por bueno', () => {
    // El latido lleva el flujo final hasta −5 L/min con 0,4–1,2 cmH₂O de auto-PEEP: avisaba en 13–44 % de las respiraciones,
    // y en CC-05 junto al ✓ de «Sin atrapamiento».
    for (const [id, ajustes] of [
      ['CC-05', { vt: 0.5, rr: 14 }],
      ['CC-05', { vt: 0.4, rr: 22 }],
      ['CC-03', { vt: 0.4, rr: 28 }],
    ] as const) {
      const r = leer(escenario(id, ajustes), 60_000);
      expect(r.atrapado.length, id).toBeGreaterThan(12);
      expect(
        r.atrapado.slice(2).filter((q) => q !== null),
        `${id} ${JSON.stringify(ajustes)}`,
      ).toEqual([]);
    }
  });

  it('CC-06 y CC-08 sin responder: las asincronías se marcan como «Asincronía», sin su nombre, su porqué ni su remedio', () => {
    for (const id of ['CC-06', 'CC-08']) {
      const r = leer(escenario(id), 30_000);
      const asincronias = r.lecturas.filter((l) => l.kind === 'inefectivo' || l.kind === 'cicladoTardio');
      expect(asincronias.length, id).toBeGreaterThan(0);
      for (const l of asincronias) {
        const anonima = lecturaSinNombre(l);
        // La marca sigue en el mismo instante de la curva: dice dónde mirar, no qué es.
        expect(anonima.t).toBe(l.t);
        expect(anonima.titulo).toBe('Asincronía');
        expect(`${anonima.titulo} ${anonima.porque}`, id).not.toMatch(/inefectiv|tard|auto-PEEP|ciclado|ciclaje|disparo de|soporte/i);
      }
    }
    // Las del equipo no son el diagnóstico: no cambian.
    const pmax: Lectura = { kind: 'pmax', t: 1, breathId: 'b', titulo: 'Corte por Pmáx', porque: 'x' };
    expect(lecturaSinNombre(pmax)).toBe(pmax);
  });

  it('CC-02 sin responder: la lectura dice lo que hace el flujo, sin nombrar el aire atrapado ni mandar a medirlo', () => {
    const r = leer(escenario('CC-02'), 30_000);
    const texto = lecturaFinEspiracion(r.atrapado.at(-1)!)!;
    expect(texto).toMatch(/no vuelve a 0 \(-?\d+ L\/min/);
    expect(texto).not.toMatch(/atrapad|PEEP|bloqueo/i);
    expect(lecturaFinEspiracion(null)).toBeNull();
  });

  it('SC-20: el soporte sigue cuando el esfuerzo ya terminó y la lectura dice «ciclado tardío» y que se suba el % de ciclado', () => {
    const r = leer(escenario('SC-20'), 60_000);
    const total = r.sim.breaths.length;
    expect(total).toBeGreaterThanOrEqual(14);
    expect(respiracionesCon(r.lecturas, 'cicladoTardio')).toBeGreaterThanOrEqual(Math.ceil((10 / 14) * total));
    expect(cuenta(r.lecturas, 'cicladoPrecoz')).toBe(0);
    const l = r.lecturas.find((x) => x.kind === 'cicladoTardio')!;
    expect(l.titulo).toBe('Ciclado tardío');
    expect(l.porque).toMatch(/\d,\d\d s antes/);
    expect(l.porque).toMatch(/Sube el % de ciclado/);
  });

  it('SC-24: cada mandatoria evoca una contracción («disparo reverso»), y la apilada no se atribuye a que el paciente siguiera inspirando', () => {
    const r = leer(escenario('SC-24'), 60_000, perturbaciones('SC-24'));
    const mandatorias = r.sim.breaths.filter((b) => b.type === 'mandatory');
    expect(mandatorias.length).toBeGreaterThanOrEqual(20);
    const conReverso = new Set(r.lecturas.filter((l) => l.kind === 'reverso').map((l) => l.breathId));
    expect(mandatorias.filter((b) => conReverso.has(b.breathId)).length).toBeGreaterThanOrEqual(0.8 * mandatorias.length);
    // Latencia 0,5 s y, tras la perturbación de los 40 s, 0,8 s: la frase da la de esa respiración.
    expect(r.lecturas.find((l) => l.kind === 'reverso' && l.t < 40)!.porque).toMatch(/0,5\d s tras cada insuflación.*sedación/);
    expect(r.lecturas.find((l) => l.kind === 'reverso' && l.t > 42)!.porque).toMatch(/0,8\d s tras cada insuflación/);
    // Tras los 40 s la contracción sobrevive al ciclado y dispara apiladas: doble disparo, por disparo reverso.
    const dobles = r.lecturas.filter((l) => l.kind === 'doble');
    expect(dobles.length).toBeGreaterThanOrEqual(3);
    for (const d of dobles) {
      expect(d.porque).not.toMatch(/seguía inspirando/);
      expect(d.porque).toMatch(/disparo reverso/);
    }
    expect(r.lecturas.some((l) => /seguía inspirando/.test(l.porque))).toBe(false);
  });

  it('VC con VT 400 y Pmus 12: el paciente pide más flujo del que entrega el equipo («hambre de flujo»)', () => {
    const sim = escenario(
      'SC-01',
      { vt: 0.4 },
      { enabled: true, amplitude: 12, ratePerMin: 18, tiS: 0.8, phaseS: 0.5, shape: 'riseRelax' },
    );
    const r = leer(sim, 60_000);
    expect(r.sim.breaths.length).toBe(18);
    expect(respiracionesCon(r.lecturas, 'hambre')).toBeGreaterThanOrEqual(15);
    const l = r.lecturas.find((x) => x.kind === 'hambre')!;
    expect(l.titulo).toBe('Hambre de flujo');
    expect(l.porque).toMatch(/se hunde \d+,\d cmH₂O/);
    expect(l.porque).toMatch(/[Ss]ube el flujo.*presión control/);
    // En presión control el flujo lo pide el paciente: con el mismo esfuerzo no hay hambre que leer.
    const pc = leer(
      escenario(
        'SC-01',
        { mode: 'AC_PC', pinsp: 10, riseMs: 100 },
        { enabled: true, amplitude: 12, ratePerMin: 18, tiS: 0.8, phaseS: 0.5, shape: 'riseRelax' },
      ),
      60_000,
    );
    expect(cuenta(pc.lecturas, 'hambre')).toBe(0);
  });

  it('SC-10: el esfuerzo que llega 0,2 s después de la mandatoria hunde la Pva desde lo que ya había subido («hambre de flujo»)', () => {
    // La Pva sube hasta ≈ 13 cmH₂O con la carga elástica y el esfuerzo la hunde a ≈ 11,3 con el flujo constante: apenas
    // baja de su valor a los 0,1 s, así que hay que medir desde su máximo.
    const r = leer(escenario('SC-10'), 90_000);
    const mandatorias = r.sim.breaths.filter((b) => b.type === 'mandatory');
    expect(mandatorias.length).toBeGreaterThanOrEqual(20);
    const conHambre = new Set(r.lecturas.filter((l) => l.kind === 'hambre').map((l) => l.breathId));
    expect(mandatorias.filter((b) => conHambre.has(b.breathId)).length).toBeGreaterThanOrEqual(0.8 * mandatorias.length);
    expect(r.lecturas.find((l) => l.kind === 'hambre')!.porque).toMatch(/se hunde 1,\d cmH₂O/);
  });

  it('PS con ciclado al 60 % y Ti neural 1,4 s: el soporte corta mientras el paciente sigue inspirando («ciclado precoz»)', () => {
    const r = leer(escenario('SC-19', { expTriggerPct: 0.6 }, { tiS: 1.4 }), 60_000);
    expect(r.sim.breaths.length).toBe(15);
    expect(respiracionesCon(r.lecturas, 'cicladoPrecoz')).toBeGreaterThanOrEqual(12);
    expect(cuenta(r.lecturas, 'cicladoTardio')).toBe(0);
    const l = r.lecturas.find((x) => x.kind === 'cicladoPrecoz')!;
    expect(l.titulo).toBe('Ciclado precoz');
    expect(l.porque).toMatch(/Baja el % de ciclado/);
  });

  it('CC-08: con ciclado al 5 % la lectura dice «ciclado tardío»; con el 25 % de la solución, casi nunca', () => {
    const tardio = leer(escenario('CC-08'), 60_000);
    const n5 = tardio.sim.breaths.length;
    expect(respiracionesCon(tardio.lecturas, 'cicladoTardio')).toBeGreaterThanOrEqual(0.8 * n5);
    const resuelto = leer(escenario('CC-08', { expTriggerPct: 0.25 }), 60_000);
    expect(respiracionesCon(resuelto.lecturas, 'cicladoTardio')).toBeLessThanOrEqual(0.1 * resuelto.sim.breaths.length);
  });

  it('CC-08 con ciclado al 5 %: la línea bajo el equipo sigue diciendo «Esfuerzo inefectivo» aunque la misma respiración cicle tarde', () => {
    // El inefectivo vive en la espiración anterior y el ciclado tardío en la propia respiración: salen a la vez, y si
    // la línea mostrase sólo la última lectura el ciclado taparía siempre al inefectivo.
    const r = leer(escenario('CC-08'), 90_000);
    const mostradas = r.linea.flat();
    const conInefectivo = r.linea.filter((ls) => ls.some((l) => l.kind === 'inefectivo')).length;
    expect(conInefectivo).toBeGreaterThanOrEqual(5);
    expect(mostradas.some((l) => l.kind === 'cicladoTardio')).toBe(true);
    // Una por tipo y como mucho dos a la vez; el inefectivo, antes que el ciclado.
    for (const ls of r.linea) {
      expect(ls.length).toBeLessThanOrEqual(2);
      expect(new Set(ls.map((l) => l.kind)).size).toBe(ls.length);
      const kinds = ls.map((l) => l.kind);
      if (kinds.includes('inefectivo') && kinds.includes('cicladoTardio')) expect(kinds).toEqual(['inefectivo', 'cicladoTardio']);
    }
  });

  it('controles negativos: SC-01, SC-13 y SC-19 no dan lecturas nuevas en 60 s; el disparo reverso nunca sale en SC-18, CC-06 ni CC-08', () => {
    for (const id of ['SC-01', 'SC-13', 'SC-19']) {
      const r = leer(escenario(id), 60_000, perturbaciones(id));
      expect(
        r.lecturas.filter((l) => NUEVAS.includes(l.kind)),
        id,
      ).toEqual([]);
    }
    for (const id of ['SC-18', 'CC-06', 'CC-08']) {
      const r = leer(escenario(id), 90_000, perturbaciones(id));
      expect(
        r.sim.breaths.some((b) => b.type === 'assisted' || b.type === 'spontaneous'),
        id,
      ).toBe(true);
      expect(cuenta(r.lecturas, 'reverso'), id).toBe(0);
    }
  });

  it('el disparo reverso no se afirma sobre esfuerzos propios que caen a latencia fija al tocar la FR; con acoplamiento 1:2 sí', () => {
    // Ninguno de estos pacientes tiene contracciones evocadas: con la FR igual o conmensurable con la del paciente, sus
    // esfuerzos caen siempre a la misma latencia tras la mandatoria, igual que un reflejo, y la curva no los distingue.
    const { patient, effort } = profileState(PATIENT_PROFILES.find((p) => p.id === 'weak')!);
    const base = defaultInit({});
    const casos: [string, Simulator][] = [
      ['SC-05 FR 18 VC', escenario('SC-05', { rr: 18 })],
      ['SC-05 FR 18 PC', escenario('SC-05', { mode: 'AC_PC', rr: 18 })],
      ['SC-18 FR 18', escenario('SC-18', { rr: 18 })],
      ['SC-19 A/C VC FR 16', escenario('SC-19', { mode: 'AC_VC', rr: 16 })],
      ['CC-08 A/C VC FR 22', escenario('CC-08', { mode: 'AC_VC', rr: 22 })],
      [
        'Esfuerzo inefectivo FR 20',
        new Simulator(defaultInit({ patient, effort, settings: { ...base.settings, rr: 20, flowTrigger: 2 / 60 } }), REFERENCE_PROFILE),
      ],
    ];
    for (const [nombre, sim] of casos) {
      const r = leer(sim, 90_000);
      expect(r.sim.breaths.filter((b) => b.type === 'mandatory').length, nombre).toBeGreaterThanOrEqual(15);
      expect(cuenta(r.lecturas, 'reverso'), nombre).toBe(0);
    }
    // Con una contracción evocada en una de cada dos mandatorias, las mandatorias sin contracción no rompen la cadena.
    const mitad = leer(escenario('SC-24', {}, { reverse: { amplitude: 8, delayS: 0.5, ratio: 2 } }), 60_000);
    const mandatorias = mitad.sim.breaths.filter((b) => b.type === 'mandatory').length;
    expect(respiracionesCon(mitad.lecturas, 'reverso')).toBeGreaterThanOrEqual(0.8 * (mandatorias / 2));
  });

  it('el frenazo del flujo espiratorio con el esfuerzo vivo también delata el ciclado precoz (traza sintética)', () => {
    // Soporte que cicla a los 0,5 s con la Pmus aún en el 38 % de un pico que llega a los 1,5 s: el flujo sale a −30 L/min
    // y el esfuerzo lo frena hasta −10 (67 %). Ningún escenario lo produce hoy sin cumplir antes la regla del 50 %.
    const puntos: Point[] = [];
    for (let k = 0; k <= 300; k++) {
      const t = k / 100;
      const pmus = t < -0.1 ? 0 : t <= 1.5 ? (10 * (t + 0.1)) / 1.6 : Math.max(0, 10 - 50 * (t - 1.5));
      const flujo = t < 0.5 ? 30 : t < 0.6 ? -30 : t < 1.0 ? -30 + 50 * (t - 0.6) : t < 1.7 ? -10 : -10 * Math.exp(-(t - 1.7) / 0.5);
      puntos.push([t, 10, flujo, 0, pmus, 1]);
    }
    const b: WaveBreath = {
      breathId: 'b1',
      startSimTimeMs: 0,
      endSimTimeMs: 3000,
      tInspS: 0.5,
      ppeak: 15,
      pplatCycle: null,
      tauExpS: null,
      cyclingCause: 'flow',
      type: 'spontaneous',
    };
    const c: ContextoLectura = {
      mode: 'CPAP_PS',
      peep: 5,
      flowTriggerLpm: 2,
      pmax: 40,
      expTriggerPct: 0.5,
      peepi: 0,
      contraccionEvocada: false,
    };
    const ls = lecturasDeRespiracion(b, null, puntos, [0], c);
    expect(ls.map((l) => l.kind)).toEqual(['cicladoPrecoz']);
    expect(ls[0]!.porque).toMatch(/se frenó un 67 %.*Baja el % de ciclado/);
  });

  it('en soporte sin esfuerzo la curva plana se explica; con esfuerzo, frecuencia mínima, respaldo o en A/C, calla', () => {
    const sim = benchSim();
    const avanzar = (ms: number): void => {
      for (const fin = sim.simTimeMs + ms; sim.simTimeMs < fin;) sim.step();
    };
    const linea = (cambio: Partial<EngineFrame> = {}): string | null =>
      lecturaSinEsfuerzo({ ...sim.frame(), ...cambio }, SIN_RESPIRACION_S);
    avanzar(6000);
    expect(linea()).toBeNull();
    sim.command({ type: 'confirmSettings', changes: { mode: 'CPAP_PS' } });
    avanzar(8000);
    const { settings, truth } = sim.frame();
    expect(settings.mode).toBe('CPAP_PS');
    expect(linea()).toMatch(/la dispara el paciente, y éste no hace fuerza/);
    expect(lecturaSinEsfuerzo(sim.frame(), SIN_RESPIRACION_S - 1)).toBeNull();
    expect(linea({ truth: { ...truth, effort: { ...truth.effort, enabled: true, amplitude: 8 } } })).toBeNull();
    expect(linea({ settings: { ...settings, minRate: 0.2 } })).toBeNull();
    expect(linea({ ventilation: 'standby' })).toBeNull();
    // A los 30 s entra el respaldo: respira el equipo y la frase dejaría de ser verdad.
    avanzar(35_000);
    expect(sim.frame().live.respaldo).not.toBeNull();
    expect(linea()).toBeNull();
  });

  it('los rótulos sobre la curva son cortos', () => {
    const r = leer(escenario('SC-22'), 30_000);
    for (const l of r.lecturas) expect(l.titulo.length).toBeLessThanOrEqual(20);
  });
});
