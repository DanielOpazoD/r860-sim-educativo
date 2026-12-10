import { COMMAND_TYPES, HOLD_KINDS, type Command, type CommandLogEntry } from '../domain/commands';
import type { Actor, BreathRecord } from '../domain/types';
import { Simulator, type SimulatorInit } from '../engine/simulator';
import { ACCEPTED_ENGINE_VERSIONS, ENGINE_VERSION, SESSION_SCHEMA_VERSION } from '../engine/version';
import { findProfile, profileFor } from '../profiles';
import {
  validateDomains,
  validateEffort,
  validatePatientParams,
  validateSensors,
  validateSettingsKeys,
  validateVcSettings,
} from '../domain/validation';

export interface SessionFile {
  schemaVersion: string;
  engineVersion: string;
  profileId: string;
  profileVersion: string;
  banner: string;
  exportedAtIso: string;
  init: SimulatorInit;
  commands: { simTimeMs: number; actor: Actor; command: Command }[];
  finalSimTimeMs: number;
  breaths: BreathRecord[];
}

export const MAX_SESSION_BYTES = 2 * 1024 * 1024;
export const MAX_COMMANDS = 10_000;
/** Tope de duración reproducible (4 h de tiempo simulado) para que un archivo no pueda bloquear el motor. */
export const MAX_REPLAY_MS = 4 * 3600_000;
/**
 * Tope de pasos reproducibles: los de 4 h al paso de 4 ms. El coste de reproducir es por paso, no por hora: con el paso
 * mínimo admitido (0,5 ms), un archivo de 1 kB de 4 h bloqueaba el motor 16 s y, sin Worker, la página entera.
 */
export const MAX_REPLAY_STEPS = MAX_REPLAY_MS / 4;

/**
 * Apagar un componente del paciente o del esfuerzo es mandar su clave con `undefined` (`{ sigmoid: undefined }`), y
 * JSON no conserva `undefined`: el archivo guardaba `{}` y la reproducción lo dejaba encendido, con otras respiraciones
 * y otra gasometría, sin aviso (auditoría). En el archivo la clave apagada va como null y al reproducir vuelve a ser
 * `undefined`.
 */
const BORRAN_CLAVES = new Set<Command['type']>(['setPatient', 'setEffort']);
function mapearParams(cmd: Command, de: unknown, a: unknown): Command {
  if (!BORRAN_CLAVES.has(cmd.type) || !('params' in cmd) || !cmd.params || typeof cmd.params !== 'object') return cmd;
  const params = Object.fromEntries(Object.entries(cmd.params).map(([k, v]) => [k, v === de ? a : v]));
  return { ...cmd, params } as Command;
}
const paraArchivo = (cmd: Command): Command => mapearParams(cmd, undefined, null);
const desdeArchivo = (cmd: Command): Command => mapearParams(cmd, null, undefined);

export function exportSession(sim: Simulator): SessionFile {
  return {
    schemaVersion: SESSION_SCHEMA_VERSION,
    engineVersion: ENGINE_VERSION,
    profileId: sim.profile.profileId,
    profileVersion: sim.profile.profileVersion,
    banner: sim.profile.banner,
    exportedAtIso: new Date(sim.wallTimeMs).toISOString(),
    init: JSON.parse(JSON.stringify(sim.init)) as SimulatorInit,
    commands: sim.commandLog
      .filter((c: CommandLogEntry) => c.accepted)
      .map((c) => ({ simTimeMs: c.simTimeMs, actor: c.actor, command: paraArchivo(c.command) })),
    finalSimTimeMs: sim.simTimeMs,
    breaths: sim.breaths.map((b) => ({ ...b })),
  };
}

/** «4 h 2 min»: redondea hacia arriba, para que una sesión apenas pasada del tope no se lea «4,0 h», dentro de él. */
function duracionLegible(ms: number): string {
  const min = Math.ceil(ms / 60_000);
  const h = Math.floor(min / 60);
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

export type ImportResult = { ok: true; session: SessionFile; warnings: string[] } | { ok: false; errors: string[] };

/**
 * Lo que impediría reabrir un archivo recién exportado, con el mismo validador que la importación: si el tope de
 * exportar y el de importar pudieran discrepar, el alumno descubriría el problema cuando ya no tiene arreglo (una
 * clase de 2 h a 2× se guardaba sin aviso y la propia app la rechazaba después).
 */
export function reopenProblems(file: SessionFile): string[] {
  const r = importSession(JSON.stringify(file));
  if (r.ok) return [];
  // Pasado el tope, cada orden posterior añade «commands[i].simTimeMs fuera de rango»: derivan del mismo motivo.
  const propios = r.errors.filter((e) => !/^commands\[\d+\]\.simTimeMs fuera de rango$/.test(e));
  return propios.length ? propios : r.errors.slice(0, 1);
}

function allFinite(x: unknown, path: string, errors: string[], depth = 0): void {
  if (depth > 12) {
    errors.push(`${path}: anidamiento excesivo`);
    return;
  }
  if (typeof x === 'number') {
    if (!Number.isFinite(x)) errors.push(`${path}: número no finito`);
    return;
  }
  if (typeof x === 'string') {
    if (x.length > 2000) errors.push(`${path}: cadena demasiado larga`);
    return;
  }
  if (typeof x === 'function') {
    errors.push(`${path}: función no permitida`);
    return;
  }
  if (Array.isArray(x)) {
    if (x.length > 20_000) {
      errors.push(`${path}: arreglo demasiado largo`);
      return;
    }
    x.forEach((v, i) => allFinite(v, `${path}[${i}]`, errors, depth + 1));
    return;
  }
  if (x && typeof x === 'object') {
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) allFinite(v, `${path}.${k}`, errors, depth + 1);
  }
}

/** Importación robusta (SEC-03): tamaño, esquema, tipos, números finitos, comandos permitidos; nunca ejecuta código. */
export function importSession(text: string): ImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (typeof text !== 'string') return { ok: false, errors: ['Entrada no textual'] };
  if (new TextEncoder().encode(text).length > MAX_SESSION_BYTES)
    return { ok: false, errors: [`Archivo mayor que ${MAX_SESSION_BYTES} bytes`] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['JSON inválido'] };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['El documento raíz debe ser un objeto'] };
  const o = raw as Record<string, unknown>;
  const allowed = new Set([
    'schemaVersion',
    'engineVersion',
    'profileId',
    'profileVersion',
    'banner',
    'exportedAtIso',
    'init',
    'commands',
    'finalSimTimeMs',
    'breaths',
  ]);
  for (const k of Object.keys(o)) if (!allowed.has(k)) errors.push(`Clave desconocida: ${k}`);
  if (o.schemaVersion !== SESSION_SCHEMA_VERSION) errors.push(`schemaVersion no soportada: ${String(o.schemaVersion)}`);
  const profile = typeof o.profileId === 'string' ? findProfile(o.profileId) : null;
  if (!profile) errors.push(`profileId desconocido: ${String(o.profileId)}`);
  // Sin versión no se sabe con qué física se grabó; de otra versión aceptada se reproduce con la física de hoy, avisando
  // (U-46). La interfaz deja el aviso a la vista mientras la sesión esté cargada.
  if (typeof o.engineVersion !== 'string') errors.push('engineVersion ausente: no se sabe con qué motor se grabó la sesión');
  else if (o.engineVersion !== ENGINE_VERSION) {
    if (ACCEPTED_ENGINE_VERSIONS.includes(o.engineVersion))
      warnings.push(
        `Sesión grabada con el motor ${o.engineVersion} y reproducida con el ${ENGINE_VERSION}: la física cambió entre una versión y otra, así que la reproducción puede no ser idéntica (curvas, mediciones o gasometría).`,
      );
    else errors.push(`engineVersion no soportada: ${o.engineVersion} (se aceptan ${ACCEPTED_ENGINE_VERSIONS.join(', ')})`);
  }
  const init = o.init as Record<string, unknown> | undefined;
  if (!init || typeof init !== 'object') errors.push('init ausente');
  else {
    for (const k of ['dtMs', 'startWallTimeMs', 'seed'] as const) if (typeof init[k] !== 'number') errors.push(`init.${k} debe ser número`);
    if (typeof init.dtMs === 'number' && (init.dtMs < 0.5 || init.dtMs > 20)) errors.push('init.dtMs fuera de 0.5–20 ms');
    for (const k of ['patient', 'effort', 'sensors', 'settings', 'alarmLimits'] as const)
      if (!init[k] || typeof init[k] !== 'object') errors.push(`init.${k} ausente`);
    if (init.settings && typeof init.settings === 'object') {
      const st = init.settings as SimulatorInit['settings'];
      // Una sesión de un motor anterior no trae los ajustes que se añadieron después (CPAP/PS en 0.4.0). Como los
      // modos que sí conocía no los usan, completar con el valor por omisión reproduce exactamente la misma física.
      if (profile) {
        const faltan = (Object.keys(profile.defaults.settings) as (keyof SimulatorInit['settings'])[]).filter((k) => !(k in st));
        for (const k of faltan) (st as unknown as Record<string, unknown>)[k] = profile.defaults.settings[k];
        if (faltan.length) warnings.push(`Ajustes ausentes completados con el valor por omisión del perfil: ${faltan.join(', ')}`);
      }
      const ke = validateSettingsKeys(st as unknown as Record<string, unknown>, profile?.rules ?? {});
      if (ke.length) errors.push(...ke.map((r) => `init.settings: ${r}`));
      else if (profile) {
        errors.push(...validateDomains(st, profile.rules).map((r) => `init.settings: ${r}`));
        errors.push(...validateVcSettings(st, profile.crossLimits).reasons.map((r) => `init.settings: ${r}`));
      }
    }
    if (init.effort && typeof init.effort === 'object')
      errors.push(...validateEffort(init.effort as SimulatorInit['effort']).map((r) => `init.${r}`));
    if (init.sensors && typeof init.sensors === 'object')
      errors.push(...validateSensors(init.sensors as SimulatorInit['sensors']).map((r) => `init.${r}`));
    if (init.patient && typeof init.patient === 'object')
      errors.push(...validatePatientParams(init.patient as SimulatorInit['patient']).map((r) => `init.patient: ${r}`));
    if (!(init.initialV === 'equilibrium' || (typeof init.initialV === 'number' && init.initialV >= -1 && init.initialV <= 5)))
      errors.push('init.initialV inválido');
  }
  if (typeof o.finalSimTimeMs !== 'number' || !Number.isFinite(o.finalSimTimeMs) || o.finalSimTimeMs < 0)
    errors.push(`finalSimTimeMs debe ser un número entre 0 y ${MAX_REPLAY_MS} ms`);
  else if (o.finalSimTimeMs > MAX_REPLAY_MS)
    errors.push(
      `La sesión dura ${duracionLegible(o.finalSimTimeMs)} de tiempo simulado: el simulador sólo reabre sesiones de hasta ${MAX_REPLAY_MS / 3600_000} h.`,
    );
  else if (typeof init?.dtMs === 'number' && init.dtMs > 0 && o.finalSimTimeMs / init.dtMs > MAX_REPLAY_STEPS)
    errors.push(
      `Con un paso de ${String(init.dtMs).replace('.', ',')} ms, el simulador sólo reabre sesiones de hasta ${Math.floor((MAX_REPLAY_STEPS * init.dtMs) / 60_000)} min de tiempo simulado.`,
    );
  if (!Array.isArray(o.breaths)) errors.push('breaths debe ser un arreglo');
  const cmds = o.commands;
  if (!Array.isArray(cmds)) errors.push('commands debe ser un arreglo');
  else {
    if (cmds.length > MAX_COMMANDS) errors.push(`Más de ${MAX_COMMANDS} comandos`);
    cmds.forEach((c, i) => {
      const e = c as Record<string, unknown>;
      if (!e || typeof e !== 'object') {
        errors.push(`commands[${i}] inválido`);
        return;
      }
      if (typeof e.simTimeMs !== 'number') errors.push(`commands[${i}].simTimeMs`);
      const cmd = e.command as Record<string, unknown> | undefined;
      if (!cmd || typeof cmd.type !== 'string' || !COMMAND_TYPES.has(cmd.type)) errors.push(`commands[${i}].command.type no permitido`);
      else if (typeof e.simTimeMs === 'number' && (e.simTimeMs < 0 || e.simTimeMs > MAX_REPLAY_MS))
        errors.push(`commands[${i}].simTimeMs fuera de rango`);
      else if (['confirmSettings', 'setAlarmLimits'].includes(cmd.type) && (!cmd.changes || typeof cmd.changes !== 'object'))
        errors.push(`commands[${i}]: changes ausente`);
      else if (['setPatient', 'setEffort', 'setSensors'].includes(cmd.type) && (!cmd.params || typeof cmd.params !== 'object'))
        errors.push(`commands[${i}]: params ausente`);
      else if (['setPatient', 'setEffort'].includes(cmd.type) && cmd.replace !== undefined && typeof cmd.replace !== 'boolean')
        errors.push(`commands[${i}]: replace debe ser booleano`);
      else if (
        cmd.type === 'requestHold' &&
        (typeof cmd.durationS !== 'number' || !(HOLD_KINDS as readonly string[]).includes(String(cmd.kind)))
      )
        errors.push(`commands[${i}]: bloqueo inválido`);
      if (!['learner', 'instructor', 'scenario', 'system', 'controller'].includes(String(e.actor)))
        errors.push(`commands[${i}].actor inválido`);
    });
  }
  allFinite(o, 'session', errors);
  if (errors.length) return { ok: false, errors };
  return { ok: true, session: o as unknown as SessionFile, warnings };
}

/** Reproduce una sesión: misma inicialización y mismos comandos a los mismos tiempos simulados (TIM-02). */
export function replaySession(session: SessionFile, untilMs = session.finalSimTimeMs): Simulator {
  const init = JSON.parse(JSON.stringify(session.init)) as SimulatorInit;
  const sim = new Simulator(init, profileFor({ profileId: init.profileId ?? session.profileId }));
  const cmds = [...session.commands].sort((a, b) => a.simTimeMs - b.simTimeMs);
  let i = 0;
  while (sim.simTimeMs < untilMs - 1e-9) {
    while (i < cmds.length && (cmds[i] as { simTimeMs: number }).simTimeMs <= sim.simTimeMs + 1e-9) {
      const c = cmds[i] as { actor: Actor; command: Command };
      sim.command(desdeArchivo(c.command), c.actor);
      i += 1;
    }
    sim.step();
  }
  // El vaciado final llega sólo hasta untilMs: un comando con hora posterior no ocurrió dentro de la ventana
  // pedida. Antes se aplicaban todos igual — reproducir 30 s ejecutaba lo previsto para 60 (auditoría).
  while (i < cmds.length && (cmds[i] as { simTimeMs: number }).simTimeMs <= untilMs + 1e-9) {
    const c = cmds[i] as { actor: Actor; command: Command };
    sim.command(desdeArchivo(c.command), c.actor);
    i += 1;
  }
  return sim;
}
