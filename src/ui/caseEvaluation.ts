/**
 * Evaluación de casos clínicos: funciones puras sobre el cuadro, como las pruebas de lección, pero sobre RESULTADOS
 * (varias soluciones válidas) y con umbrales por caso. La verdad del modelo (esfuerzo, auto-PEEP verdadera, gasometría)
 * puede usarse para evaluar: no se muestra hasta aprobar o pedir la solución, salvo la cifra de un equilibrio que ya se
 * cumple y la de la PaCO₂ y el pH de equilibrio cuando quedan fuera de su rango (el Aula, en Ventilación, ya enseña la
 * primera durante el caso). Evaluar no tiene efectos: no marca el caso como intentado ni revela nada; eso lo decide quien
 * llama (`caseSpace.ts`).
 */
import type { ProcedureResult, VcSettings } from '../domain/types';
import { formatTexto as f } from '../domain/units';
import type { CaseCriterion, ClinicalCase } from '../scenarios';
import { LESSON_TESTS, phLeido, type LessonContext } from './lesson';
import { ESFUERZO_MIN_CMH2O } from './lecturaEnVivo';

export type CaseContext = LessonContext;
type Params = Record<string, number>;
/**
 * Se cumple o no; se cumple con esta cifra; no se cumple, y esto es lo que falla (delante de la pista del criterio); o falta
 * tiempo tras el último ajuste para juzgarlo, y qué hay que esperar.
 */
type Juicio = boolean | { cifra: string } | { falla: string } | { espera: string };
type CaseTest = (c: CaseContext, p: Params) => Juicio;

/** Ventana con que se juzga la sincronía (s): un minuto de respiraciones posteriores al último ajuste. */
export const SYNC_WINDOW_S = 60;

const despues = (r: ProcedureResult | null, desde: number): boolean => !!r && (r.completedAtMs ?? -1) >= desde;
/** Bloqueo útil como mecánica pasiva, medido después del último ajuste (o del inicio del caso). */
export function bloqueo(c: CaseContext, kind: 'inspHold' | 'expHold'): ProcedureResult | null {
  const h = c.frame.procedure.last[kind];
  const desde = Math.max(c.lessonStartMs, c.settingsChangeMs);
  return h && h.quality === 'valid' && h.passiveMechanicsValid !== false && despues(h, desde) ? h : null;
}
/**
 * Respiraciones de los últimos `segundos` (por omisión, un minuto), sólo si toda la ventana es posterior al último
 * ajuste; si no, null.
 */
function ventana(c: CaseContext, segundos = SYNC_WINDOW_S): { type: string; tInspS: number; vte: number; pmusAlDisparo?: number }[] | null {
  const ahora = c.frame.simTimeMs;
  const desde = ahora - segundos * 1000;
  if (desde < Math.max(c.lessonStartMs, c.settingsChangeMs)) return null;
  return c.frame.trends.filter((t) => t.tMs > desde);
}
/** Lo que `ventana` aún no puede juzgar: `que` nombra lo que mide el criterio. Sin ningún ajuste, esperar no resuelve nada. */
function faltaVentana(c: CaseContext, que: string, segundos = SYNC_WINDOW_S): Juicio {
  const minutos = segundos > 60 ? `${segundos / 60} minutos` : 'un minuto';
  if (c.settingsChangeMs < 0) return { espera: `${que}: ajusta y espera ${minutos}.` };
  return { espera: `${que}: falta que ${segundos > 60 ? 'pasen' : 'pase'} ${minutos}.` };
}
/**
 * Respiraciones terminadas tras el último cambio que necesita un valor de equilibrio. Sale de la V̇A de las tres últimas, y
 * el aire atrapado que aún se vacía la infla: con cuatro, CC-02 con FR 10 aprobaba con pH 7,36 y acababa en 7,28.
 */
export const RESPIRACIONES_EQUILIBRIO = 7;
const respiracionesDesde = (c: CaseContext, ms: number): number => c.frame.trends.filter((t) => t.tMs > ms).length;
/**
 * El valor de equilibrio ya se puede leer: han pasado bastantes respiraciones desde lo último que lo mueve, un ajuste, un
 * cambio del paciente o la vuelta de la espera (CC-05 se aprobaba sin tocar nada, con pasar por ella un minuto). Sin nada de
 * eso cuentan todas las del caso: CC-02 lleva cuatro al abrirse, con pH 7,43, y acaba en 7,49.
 */
export const equilibrioLegible = (c: CaseContext): boolean =>
  respiracionesDesde(c, Math.max(c.settingsChangeMs, c.patientChangeMs, (c.flags.sinVentilarMs as number | undefined) ?? -1)) >=
  RESPIRACIONES_EQUILIBRIO;
/** Lo que aún no tiene bastantes respiraciones. Con el ventilador en espera no llegará ninguna más: no se cumple. */
const faltanRespiraciones = (c: CaseContext, que: string): Juicio =>
  c.frame.ventilation === 'standby' ? false : { espera: `${que}: espera unas respiraciones.` };
interface ValorDeEquilibrio {
  que: string;
  unidad?: string;
  decimales?: number;
  meta: number | null | undefined;
  ahora: number | undefined;
}
/**
 * Juicio de un valor de equilibrio. Al cumplirse dice la cifra y la de ahora: la sangre tarda minutos en llegar, y un ✓ junto
 * a una PaCO₂ de 86 parecía un error.
 */
function equilibrio(c: CaseContext, v: ValorDeEquilibrio, cumple: (meta: number) => boolean): Juicio {
  if (!equilibrioLegible(c)) return faltanRespiraciones(c, `${v.que} de equilibrio`);
  const { meta, ahora } = v;
  if (typeof meta !== 'number' || typeof ahora !== 'number' || !cumple(meta)) return false;
  const [m, a] = [f(meta, v.decimales ?? 0), f(ahora, v.decimales ?? 0)];
  return {
    cifra: `${v.que} de equilibrio ${m}${v.unidad ?? ''}${m === a ? '' : ` (ahora ${a}, ${ahora > meta ? 'bajando' : 'subiendo'})`}`,
  };
}
/**
 * Lo mismo para un rango (PaCO₂ y pH), que también al fallar dice la cifra: con la PaCO₂ de paso por 43 mmHg hacia 33, un ×
 * «fuera de 35–45» contradecía a la pantalla. No lo hacen P/F ni DO₂: con su cifra en el × la PEEP se buscaría a base de
 * comprobar. En espera la cifra no es un equilibrio, sin ventilación que la sostenga: queda la pista. Si al redondear parece
 * dentro del rango (34,97 → 35), lleva un decimal más y se redondea hacia fuera (34,9).
 */
function equilibrioEnRango(c: CaseContext, v: ValorDeEquilibrio, min: number, max: number): Juicio {
  const dentro = (x: number): boolean => x >= min && x <= max;
  const j = equilibrio(c, v, dentro);
  const { meta, ahora } = v;
  if (j !== false || !equilibrioLegible(c) || typeof meta !== 'number' || typeof ahora !== 'number' || dentro(meta)) return j;
  const d = v.decimales ?? 0;
  const paso = 10 ** (d + 1);
  const haciaFuera = (meta < min ? Math.floor(meta * paso) : Math.ceil(meta * paso)) / paso;
  const [m, a] = [dentro(Number(meta.toFixed(d))) ? f(haciaFuera, d + 1) : f(meta, d), f(ahora, d)];
  return {
    falla: `${v.que} de equilibrio ${m}${v.unidad ?? ''}, fuera de ${f(min, d)}–${f(max, d)}${m === a ? '' : ` (ahora ${a})`}.`,
  };
}
type Punto = { peep: number; cstat: number; t?: number };
/**
 * Mejor Cstat de la titulación tras la primera apertura completa (CC-10), sólo si quedó ENCUADRADA: hay al menos una
 * medida a una PEEP mayor y otra a una menor, las dos con menos Cstat. Sin eso el alumno no sabe si pasó por el máximo
 * o sigue en una de sus laderas. Se lee del historial que anota el panel de bloqueos; null si no hay máximo encuadrado.
 */
function mejorCstatTrasAbrir(c: CaseContext): Punto | null {
  const tRec = c.flags.recruitedAltaMs as number | undefined;
  if (tRec === undefined) return null;
  const hist = (c.flags.titulacion as Punto[] | undefined) ?? [];
  const tras = hist.filter((p) => p.t !== undefined && p.t > tRec && p.t >= c.lessonStartMs);
  const mejor = tras.reduce<Punto | null>((m, p) => (m === null || p.cstat > m.cstat ? p : m), null);
  if (!mejor) return null;
  const arriba = tras.some((p) => p.peep > mejor.peep && p.cstat < mejor.cstat);
  const abajo = tras.some((p) => p.peep < mejor.peep && p.cstat < mejor.cstat);
  return arriba && abajo ? mejor : null;
}
const phEquilibrio = (c: CaseContext): number | null => {
  const g = c.frame.truth.gas;
  return g ? g.phTarget : null;
};

export const CASE_TESTS: Record<string, CaseTest> = {
  /** Midió una meseta válida (bloqueo inspiratorio) tras el último ajuste. */
  inspHold: (c) => bloqueo(c, 'inspHold') !== null,
  /** Midió la PEEP total (bloqueo espiratorio) tras el último ajuste. */
  expHold: (c) => bloqueo(c, 'expHold') !== null,
  /** VT programado ≤ p.mlPerKg × p.pbw (mL). */
  vtMaxPerKg: (c, p) => c.frame.settings.vt * 1000 <= p.mlPerKg! * p.pbw! + 1e-6,
  /** VT programado entre p.min y p.max mL/kg de p.pbw: ni de más ni por debajo de lo protector (CC-09). */
  vtRangePerKg: (c, p) => {
    const ml = c.frame.settings.vt * 1000;
    return ml >= p.min! * p.pbw! - 1e-6 && ml <= p.max! * p.pbw! + 1e-6;
  },
  /**
   * PL teleespiratoria del último bloqueo espiratorio válido tras el último ajuste ≥ p.min. Es del modelo (esofágica
   * simulada, PEEPtot − Pes,ee): el ventilador no la mide. Sin valor publicado (músculo activo, pared fuera del modelo), no.
   */
  plEeMin: (c, p) => {
    const v = bloqueo(c, 'expHold')?.values.plEe?.value;
    return typeof v === 'number' && v >= p.min!;
  },
  /** PL de meseta por cociente de elastancias del último bloqueo inspiratorio válido tras el último ajuste ≤ p.max. */
  plPlatMax: (c, p) => {
    const v = bloqueo(c, 'inspHold')?.values.plPlat?.value;
    return typeof v === 'number' && v <= p.max!;
  },
  /**
   * VT espirado medio del último minuto ≥ p.mlPerKg × p.pbw (mL): el soporte no se quedó corto. Se juzga la media de la
   * misma ventana que la sincronía, no la última respiración: con un esfuerzo variable el VTe salta ±50 mL entre ciclos.
   */
  vteMinPerKg: (c, p) => {
    const w = ventana(c);
    if (!w) return faltaVentana(c, 'VT espirado');
    if (!w.length) return false;
    return (w.reduce((s, b) => s + b.vte, 0) / w.length) * 1000 >= p.mlPerKg! * p.pbw!;
  },
  /** Pplat del último bloqueo válido ≤ p.max. */
  pplatMax: (c, p) => {
    const v = bloqueo(c, 'inspHold')?.values.pplat?.value;
    return typeof v === 'number' && v <= p.max!;
  },
  /** Presión motriz del último bloqueo válido < p.max. */
  drivingBelow: (c, p) => {
    const v = bloqueo(c, 'inspHold')?.values.driving?.value;
    return typeof v === 'number' && v < p.max!;
  },
  /** Auto-PEEP verdadera del modelo ≤ p.max. */
  autoPeepMax: (c, p) => c.frame.truth.peepiEndExp <= p.max!,
  /**
   * PEEP total medida (último bloqueo espiratorio válido tras el último ajuste) ≤ p.max. Con limitación al flujo la
   * diferencia PEEPtot − PEEP baja con sólo subir la PEEP externa, sin desinflar nada: lo que mide el atrapamiento es la total.
   */
  peepTotMax: (c, p) => {
    const v = bloqueo(c, 'expHold')?.values.peepTot?.value;
    return typeof v === 'number' && v <= p.max!;
  },
  /** pH de equilibrio con la ventilación actual en [p.min, p.max]. */
  phEqRange: (c, p) =>
    equilibrioEnRango(c, { que: 'pH', decimales: 2, meta: phEquilibrio(c), ahora: c.frame.truth.gas?.ph }, p.min!, p.max!),
  /**
   * El último minuto entero, posterior al último ajuste, sin acidemia en la gasometría (CC-06, CC-08). Un instante no
   * basta: al volver a subir el soporte la sangre se normaliza antes que el esfuerzo del paciente, y durante ese rato su
   * fuerza de más pasa por un ajuste correcto. Con `eqMin`, el pH de equilibrio también (CC-08): dice adónde lleva el
   * ajuste antes de que la sangre cambie, pero sale de tres respiraciones y oscila. CC-06 no lo necesita: con poco soporte
   * el VT ya es corto desde el principio.
   */
  sinAcidemia: (c, p) => {
    if (!ventana(c)) return faltaVentana(c, 'pH');
    if (((c.flags.acidemiaMs as number | undefined) ?? Number.NEGATIVE_INFINITY) >= c.frame.simTimeMs - SYNC_WINDOW_S * 1000) return false;
    const eq = phEquilibrio(c);
    return p.eqMin === undefined || (eq !== null && phLeido(eq) >= p.eqMin);
  },
  /** PaCO₂ de equilibrio con la ventilación actual en [p.min, p.max]. */
  paco2EqRange: (c, p) => {
    const g = c.frame.truth.gas;
    return equilibrioEnRango(c, { que: 'PaCO₂', unidad: ' mmHg', meta: g?.paco2Target, ahora: g?.paco2 }, p.min!, p.max!);
  },
  /**
   * Hay una Cstat medida (bloqueo pasivo, anotado en la titulación) antes de la primera apertura completa. Se lee de la
   * historia: al comprobar, el último bloqueo ya es el posterior a la apertura.
   */
  cstatBeforeOpening: (c) => {
    const hist = (c.flags.titulacion as { t?: number }[] | undefined) ?? [];
    const tRec = c.flags.recruitedAltaMs as number | undefined;
    return hist.some((p) => p.t !== undefined && p.t >= c.lessonStartMs && (tRec === undefined || p.t < tRec));
  },
  /**
   * PaO₂/FiO₂ de equilibrio ≥ p.min con FiO₂ programada ≥ p.fio2Min. Con shunt alto el cociente SUBE al bajar la FiO₂
   * (con shunt 30 %, 147 a FiO₂ 0,4 y 93 a FiO₂ 1,0): sin el mínimo, el caso se resolvería bajándola, sin abrir el pulmón.
   * Con p.afterS, llegar al mínimo no basta hasta que pasan esos segundos desde el último ajuste: el pulmón aún se cierra
   * (CC-10: con PEEP 12, 190 a los 9 s y 167 a los 3 min).
   */
  pafiEqMin: (c, p) => {
    const o = c.frame.truth.oxy;
    if (c.frame.settings.fio2 < p.fio2Min! - 1e-9) return false;
    const j = equilibrio(c, { que: 'P/F', meta: o?.pafiTarget, ahora: o?.pafi }, (v) => v >= p.min!);
    const pronto = p.afterS !== undefined && c.settingsChangeMs >= 0 && !ventana(c, p.afterS);
    return pronto && typeof j === 'object' && 'cifra' in j ? faltaVentana(c, 'P/F', p.afterS) : j;
  },
  /**
   * Entrega de O₂ de equilibrio ≥ p.min con la FiO₂ programada ≤ p.fio2Max. Sin el tope, subir la FiO₂ compensaría el
   * gasto que quita una PEEP de más (CC-04: con FiO₂ 1,0, PEEP 20 llega a la DO₂ de PEEP 11 con 0,5). Un bloqueo baja la
   * DO₂ durante una respiración: si no llega, se espera a que terminen dos.
   */
  do2EqMin: (c, p) => {
    const h = c.frame.truth.circ;
    if (c.frame.settings.fio2 > p.fio2Max! + 1e-9) return false;
    const j = equilibrio(c, { que: 'DO₂', unidad: ' mL/min', meta: h?.do2TargetMlMin, ahora: h?.do2MlMin }, (v) => v >= p.min!);
    const { inspHold, expHold } = c.frame.procedure.last;
    const tras = Math.max(inspHold?.completedAtMs ?? -1, expHold?.completedAtMs ?? -1);
    return j === false && c.settingsChangeMs >= 0 && tras >= 0 && respiracionesDesde(c, tras) < 2
      ? faltanRespiraciones(c, 'DO₂ de equilibrio')
      : j;
  },
  /**
   * El pulmón llegó alguna vez a la apertura completa (≥ 90 % reclutado) en este caso. Se lee de la historia y no del
   * cuadro: con umbrales dispersos la PEEP final correcta deja cerrarse la clase de cierre más alto (CC-10).
   */
  recruitedOnce: (c) => {
    const t = c.flags.recruitedAltaMs as number | undefined;
    return t !== undefined && t >= c.lessonStartMs;
  },
  /** Tras abrir, la titulación pasó por la Cstat máxima: hay medidas por encima y por debajo de su PEEP (CC-10). */
  decrementalMax: (c) => mejorCstatTrasAbrir(c) !== null,
  /**
   * PEEP programada entre p.min y p.max cmH₂O por encima de la de mayor Cstat medida tras abrir (CC-10). Es la del
   * propio alumno, no una cifra del caso: el máximo puede caer una PEEP más arriba o más abajo según cuánto esperó.
   */
  peepSobreMejorCstat: (c, p) => {
    const mejor = mejorCstatTrasAbrir(c);
    const peep = c.frame.settings.peep;
    if (!mejor || peep === 'off') return false;
    return peep - mejor.peep >= p.min! - 1e-9 && peep - mejor.peep <= p.max! + 1e-9;
  },
  /**
   * Fracción reclutada del modelo ≥ p.min: lo abierto no se perdió al fijar la PEEP (verdad del modelo, CC-10). Con
   * p.afterS, sólo cuando pasaron al menos esos segundos desde el último ajuste: el cierre de una clase cerca de su umbral
   * tarda minutos (en CC-10, con la PEEP del máximo la fracción sigue en 0,89 a los 30 s y llega a 0,78 a los 4 min), así
   * que se juzga el estado estable y no el de recién ajustada.
   */
  recruitedMin: (c, p) => {
    if (p.afterS !== undefined && !ventana(c, p.afterS)) return faltaVentana(c, 'Reclutamiento', p.afterS);
    return c.frame.truth.recruited >= p.min!;
  },
  /** PEEP programada ≥ p.min. */
  peepMin: (c, p) => c.frame.settings.peep !== 'off' && c.frame.settings.peep >= p.min!,
  /** PEEP programada en [p.min, p.max]. */
  peepRange: (c, p) => c.frame.settings.peep !== 'off' && c.frame.settings.peep >= p.min! && c.frame.settings.peep <= p.max!,
  /** Frecuencia programada ≤ p.max. */
  rrMax: (c, p) => c.frame.settings.rr <= p.max!,
  /**
   * En la ventana (p.ventanaS, por omisión el último minuto) disparan al menos p.fraction de los esfuerzos del paciente.
   * Cuentan sólo las respiraciones que disparó el paciente: con una frecuencia mínima igual a la suya, las obligatorias
   * del respaldo cumplían el criterio aunque el ventilador no viera ningún esfuerzo, y CC-06 y CC-08 se resolvían
   * imponiendo la frecuencia (auditoría). Y de ésas, sólo las que llevan un esfuerzo de verdad (Pmus del modelo ≥ 0,5
   * cmH₂O al disparar): en CC-11, con el impulso apagado, el latido autodisparaba ≈ 15/min con un umbral sensible y
   * el criterio se cumplía sin un solo esfuerzo (revisión física).
   */
  effortsTriggered: (c, p) => {
    const segundos = p.ventanaS ?? SYNC_WINDOW_S;
    const w = ventana(c, segundos);
    const e = c.frame.truth.effort;
    if (!e.enabled) return false;
    if (!w) return faltaVentana(c, 'Esfuerzos que disparan', segundos);
    const disparadas = w.filter(
      (b) => (b.type === 'spontaneous' || b.type === 'assisted') && (b.pmusAlDisparo ?? 0) >= ESFUERZO_MIN_CMH2O,
    ).length;
    return disparadas >= (p.fraction! * e.ratePerMin * segundos) / 60;
  },
  /**
   * Sin autodisparo en la ventana (p.ventanaS, por omisión un minuto): cada respiración que el equipo atribuye al
   * paciente llevó un esfuerzo de verdad (Pmus del modelo ≥ 0,5 cmH₂O al disparar), y hay al menos una (CC-11).
   */
  disparosConEsfuerzo: (c, p) => {
    const w = ventana(c, p.ventanaS);
    if (!w) return faltaVentana(c, 'Disparos con esfuerzo', p.ventanaS);
    const delPaciente = w.filter((b) => b.type === 'spontaneous' || b.type === 'assisted');
    return delPaciente.length > 0 && delPaciente.every((b) => (b.pmusAlDisparo ?? 0) >= ESFUERZO_MIN_CMH2O);
  },
  /**
   * El equipo ventila en CPAP/PS en su modo, sin respaldo, y todas las respiraciones de la ventana (p.ventanaS, por
   * omisión un minuto) las disparó el paciente (CC-11): ni el respaldo por apnea o por VMesp, ni la frecuencia mínima.
   * Las que dispara el paciente durante el respaldo se llaman asistidas: también delatan que el equipo no está en su
   * modo. Una ventana de varios minutos exige el estado estable: con soporte 14–15 la PaCO₂ oscila en ciclos de
   * ≈ 70–100 s, y con un minuto el caso aprobaba en las fases tranquilas (revisión física).
   */
  soporteSinRespaldo: (c, p) => {
    if (c.frame.settings.mode !== 'CPAP_PS' || c.frame.live.respaldo !== null) return false;
    const w = ventana(c, p.ventanaS);
    if (!w) return faltaVentana(c, 'CPAP/PS sin respaldo', p.ventanaS);
    return w.length > 0 && w.every((b) => b.type === 'spontaneous');
  },
  /** Criterio de ciclado espiratorio ≤ p.max (fracción del flujo pico): sin ciclado precoz. */
  etsMax: (c, p) => c.frame.settings.expTriggerPct <= p.max! + 1e-9,
  /** Ti mecánico medio del último minuto ≤ Ti neural + p.maxS (sin ciclado tardío). */
  cyclingDelayMax: (c, p) => {
    const w = ventana(c);
    if (!w) return faltaVentana(c, 'Duración de la inspiración');
    if (!w.length) return false;
    const media = w.reduce((s, b) => s + b.tInspS, 0) / w.length;
    return media - c.frame.truth.effort.tiS <= p.maxS!;
  },
  /**
   * Sin autodisparo: las tres últimas respiraciones tras el último ajuste no las disparó nadie (esfuerzo apagado). En
   * CPAP/PS las que dispara la fuga se llaman espontáneas, y también cuentan como disparadas. Pide cinco: las dos primeras
   * pueden ser aún disparos del umbral anterior (CC-07).
   */
  noAutotrigger: (c) => {
    if (c.settingsChangeMs < 0) return false;
    if (respiracionesDesde(c, c.settingsChangeMs) < 5) return faltanRespiraciones(c, 'Disparos');
    return c.frame.trends.slice(-3).every((t) => t.type !== 'assisted' && t.type !== 'spontaneous');
  },
  /**
   * Disparo asistido activo, en un modo asistido-controlado, por flujo y ≤ p.maxLpm: no se insensibiliza de más. Apagar
   * el disparo asistido es la insensibilización total y antes aprobaba, porque el umbral de flujo seguía en 2 L/min.
   */
  flowTriggerMax: (c, p) => {
    const s = c.frame.settings;
    return s.assistControl && s.mode !== 'CPAP_PS' && !s.triggerByPressure && s.flowTrigger * 60 <= p.maxLpm! + 1e-9;
  },
};

export interface CriterionResult {
  id: string;
  text: string;
  ok: boolean;
  /** Qué falta, sin la cifra de la solución: se muestra en lugar del texto si no se cumple. Es la del criterio o, en un rango
   * de equilibrio, a qué valor va a llegar. */
  hint: string;
  /** Al cumplirse, la cifra que lo dice; se muestra en lugar del texto. */
  cifra?: string;
  /** Pendiente: ni acierto ni error, y no aprueba. Qué hay que esperar; se muestra en lugar de la pista. */
  espera?: string;
}
export interface CaseResult {
  criteria: CriterionResult[];
  /** Opción elegida y si era correcta (sólo diagnóstico). */
  answer: { id: string; ok: boolean } | null;
  passed: boolean;
  /** No hay nada mal: lo único que falta es tiempo para juzgar el último ajuste. */
  soloEspera?: boolean;
  atSimMs: number;
  /** Programación al comprobar: el desarrollo la compara con la del inicio y con la solución. */
  settings: VcSettings;
}

function juzgar(criterion: CaseCriterion, c: CaseContext): Juicio {
  if (criterion.test.startsWith('lesson:')) return LESSON_TESTS[criterion.test.slice(7)]?.(c) ?? false;
  const test = CASE_TESTS[criterion.test];
  if (!test) throw new Error(`Prueba de caso desconocida: ${criterion.test}`);
  return test(c, criterion.params ?? {});
}

/**
 * Evalúa el caso con el cuadro de ahora. Pura: la misma entrada da el mismo resultado, y no toca nada. En un caso con
 * opciones (diagnóstico o mixto) aprueba sólo si, además de los criterios, la respuesta es la correcta: un mixto con el
 * ajuste bien hecho y el problema mal nombrado no está resuelto.
 */
export function evaluateCase(spec: ClinicalCase, c: CaseContext, answerId: string | null): CaseResult {
  const criteria = spec.criteria.map((cr): CriterionResult => {
    const j = juzgar(cr, c);
    const base = { id: cr.id, text: cr.text, hint: cr.hint };
    if (typeof j === 'boolean') return { ...base, ok: j };
    return 'falla' in j ? { ...base, hint: `${j.falla} ${cr.hint}`, ok: false } : { ...base, ok: 'cifra' in j, ...j };
  });
  const option = spec.kind === 'ajuste' ? undefined : spec.options?.find((o) => o.id === answerId);
  const answer = option ? { id: option.id, ok: option.correct } : null;
  const respondido = spec.kind === 'ajuste' || !!answer?.ok;
  const passed = respondido && criteria.every((x) => x.ok);
  // Sin haber tocado nada, el caso no espera: falta resolverlo.
  const soloEspera = respondido && !passed && c.settingsChangeMs >= 0 && criteria.every((x) => x.ok || x.espera);
  return { criteria, answer, passed, soloEspera, atSimMs: c.frame.simTimeMs, settings: { ...c.frame.settings } };
}

/**
 * Esta comprobación juzgó la respuesta. En un mixto, siempre que haya una elegida: es un criterio más. En un diagnóstico,
 * sólo con lo medido en regla (antes, un ✓ o un × dejaba probar las opciones sin medir).
 */
export function respuestaJuzgada(spec: ClinicalCase, result: CaseResult): boolean {
  if (spec.kind === 'ajuste' || !result.answer) return false;
  return spec.kind === 'mixto' || result.criteria.every((x) => x.ok);
}

/** Banderas de la lección que dicen en qué punto está el caso en curso (las escribe `caseSpace.ts`). */
type Banderas = Record<string, unknown>;
const resuelto = (flags: Banderas): boolean => !!(flags.caseCheck as CaseResult | undefined)?.passed;
const solucionVista = (flags: Banderas): boolean => flags.caseSolutionSeen === true;

/**
 * El caso pide nombrar el problema y el alumno todavía no lo ha hecho: ni se juzgó su respuesta, ni vio la solución, ni lo
 * resolvió. Mientras tanto, la lectura en vivo marca lo que pasa en la curva sin nombrarlo: nombrarlo era responder por él.
 */
export function diagnosticoPendiente(spec: ClinicalCase | undefined, flags: Banderas): boolean {
  if (!spec || spec.kind === 'ajuste' || !spec.options) return false;
  return !resuelto(flags) && !solucionVista(flags) && flags.caseAnswerJudged !== true;
}

/**
 * Los valores de la mecánica del paciente (panel Paciente y «Datos del modelo») se tapan con «?»: siempre en el modo
 * examen, y durante un caso sin resolver salvo que se pida «Mostrar valores» (cuenta como ayuda) o la solución. Con
 * C 50 y R 25 a la vista, CC-01 se respondía sin medir.
 */
export function mecanicaOculta(examMode: boolean, spec: ClinicalCase | undefined, flags: Banderas): boolean {
  if (examMode) return true;
  return !!spec && !resuelto(flags) && !solucionVista(flags) && flags.caseValuesShown !== true;
}

/**
 * Curva Pes/PL al abrir un escenario: la que el alumno eligió en «Personalizar vista» (`preferida`, apagada si falta), o
 * encendida si el caso se lee en ella (CC-09). El caso no la guarda como preferencia: al cargar otro escenario vuelve a la
 * elegida. Encenderla no regala nada: es una curva rotulada como del modelo y las cifras que juzga el caso piden bloqueos.
 */
export function pesPlAlAbrir(spec: ClinicalCase | undefined, preferida: boolean | undefined): boolean {
  return spec?.pesPlCurve === true || preferida === true;
}

/**
 * Tiempo simulado mínimo entre dos comprobaciones (ms). Comprobar no gasta el caso, así que sin espera se podría acertar
 * probando a ciegas: cambiar un ajuste, comprobar, cambiar otro. Cinco segundos simulados son dos o tres respiraciones,
 * lo mínimo para que un ajuste se vea en el monitor; un caso bien resuelto no lo nota.
 */
export const CHECK_INTERVAL_MS = 5000;

/** Cuánto falta (ms de simulación) para poder volver a comprobar; 0 si ya se puede o si no se ha comprobado. */
export function checkWaitMs(lastCheckSimMs: number | null, nowSimMs: number): number {
  if (lastCheckSimMs === null) return 0;
  const espera = lastCheckSimMs + CHECK_INTERVAL_MS - nowSimMs;
  // Si el reloj retrocede (sesión importada, caso reiniciado), no se bloquea: se vuelve a poder comprobar.
  return espera > 0 && espera <= CHECK_INTERVAL_MS ? espera : 0;
}
