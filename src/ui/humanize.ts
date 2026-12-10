/** Diccionario de textos para el alumno: la procedencia técnica (códigos, canales, motivos internos) vive en evidence.json y en el registro exportado. */
import type { SettingRule } from '../domain/settingRules';
import type { MetricSample, SessionEvent, SettingsKey, VcSettings, VentMode } from '../domain/types';
import { formatTexto } from '../domain/units';
import { DEFAULT_PROFILE } from '../profiles';
import { unitText } from './format';
import { displaySetting, MODE_LABEL, QUICK_LABEL } from './labels';

const REASONS: Record<string, string> = {
  volumenInspiradoInsuficiente: 'volumen inspirado insuficiente para calcular el porcentaje de fuga',
  noPause: 'sin pausa inspiratoria programada: requiere bloqueo',
  pauseTooShort: 'pausa demasiado corta para medir',
  insufficientSamples: 'muestras insuficientes',
  unstable: 'la presión aún no se asienta (oclusión demasiado corta)',
  disturbed: 'meseta perturbada (esfuerzo o fuga)',
  mesetaInestable: 'la presión aún no se asienta (oclusión demasiado corta)',
  mesetaPerturbada: 'meseta perturbada (esfuerzo o fuga)',
  sinEsfuerzoDetectado: 'sin esfuerzo detectado',
  esfuerzoEnCursoAlOcluir: 'esfuerzo en curso al ocluir: no se vio su inicio',
  baseCortaAntesDelEsfuerzo: 'el esfuerzo empezó sin base estable antes',
  baseOscilante: 'base oscilante: la presión ocluida no está quieta',
  fugaEnOclusion: 'fuga: la presión ocluida baja sola',
  baseEnAscenso:
    'la presión ocluida aún subía o se frenaba antes de caer: espiración activa, un esfuerzo que se relajaba o la presión que se equilibraba',
  presionNoRecuperada: 'la presión no volvió tras la caída: fuga o esfuerzo que no cupo',
  noOcclusion: 'en presión control no hay oclusión: requiere bloqueo',
  plimitReached: 'Plimit alcanzada: la pausa no fue una oclusión',
  endedByPmax: 'inspiración terminada por Pmáx',
  canceladoPorUsuario: 'cancelado por el usuario',
  cancelledByStandby: 'detenido al pasar a espera',
  pmaxDuranteBloqueo: 'Pmáx alcanzada durante el bloqueo',
  duracionInsuficiente: 'duración insuficiente',
  denominadorInsuficiente: 'Pplat − PEEP demasiado pequeña para estimar',
  sinRampaAFlujoConstante: 'sin rampa a flujo constante: la resta no mide resistencia',
  flujoInsuficienteParaR: 'flujo demasiado bajo para dividir por él',
  sinCaidaResistiva: 'sin caída al ocluir: nada que atribuir a la resistencia',
  esfuerzoDuranteBloqueo: 'esfuerzo durante el bloqueo: con el músculo activo la oclusión no separa pulmón y pared',
  paredFueraDelModelo: 'pared casi tan distensible como el sistema: la pared lineal del modelo no lo representa',
  sinPresionEsofagica: 'sin presión esofágica simulada de referencia (repite el bloqueo espiratorio)',
  esfuerzoDuranteLaEspiracion: 'el paciente sopla: el vaciamiento no es pasivo',
  espiracionInsuficienteParaAjustar: 'espiración demasiado corta para ajustar la pendiente',
  vaciamientoNoExponencial: 'no se vacía como un solo compartimento: la rama espiratoria no es una recta',
  sinRespiracionCompleta: 'esperando el primer ciclo completo',
  ventanaInsuficiente: 'esperando dos ciclos completos',
  sinRespiracionReciente: 'sin ciclos recientes: valor antiguo',
  sinRespiracionesEspontaneas: 'sin respiraciones espontáneas',
  standby: 'en espera',
  enCola: 'en cola',
  enCurso: 'en curso',
  twoCompartments: 'aprox.: dos unidades en paralelo, no equivale a un solo compartimento',
  fixture: 'transcripción de fotografía',
  presionRecortadaPorElTecho: 'inspiración recortada por Pmáx/Plimit: la curva no es interpretable',
  esfuerzoDuranteLaRampa: 'esfuerzo durante la rampa: el índice no se puede interpretar',
  inicio: 'inicio de la ventilación',
  valorNoFinito: 'resultado no finito',
  sensorNoFinito: 'lectura del sensor no finita',
  sinDato: 'sin dato',
  user: 'por acción del usuario',
  timeout: 'se agotó el tiempo de edición',
  locked: 'otro control mantiene la edición bloqueada',
  reselect: 'se eligió otro control',
};
/**
 * El mismo código significa cosas distintas según la medición: «sin rampa a flujo constante» impide leer la resistencia
 * (la resta Ppico − Pplat) y también el índice de estrés, pero a éste no le falta una resta sino el flujo constante.
 */
const REASONS_POR_MEDICION: Record<string, Record<string, string>> = {
  stressIndex: { sinRampaAFlujoConstante: 'sólo se mide con flujo constante (volumen control)' },
};
/**
 * Motivo en dos o tres palabras para la línea de una casilla del monitor, donde no cabe la frase. Se escriben a mano:
 * cortar la frase larga a un número fijo de letras dejaba «sin rampa a fluj…» e «inspiración reco…» a la vista.
 */
const REASONS_CORTOS: Record<string, string> = {
  sinRampaAFlujoConstante: 'Sólo en VC',
  presionRecortadaPorElTecho: 'Presión recortada',
  esfuerzoDuranteLaRampa: 'Hay esfuerzo',
  sinRespiracionCompleta: 'Primer ciclo',
  ventanaInsuficiente: 'Faltan ciclos',
  sinRespiracionReciente: 'Valor antiguo',
  sinRespiracionesEspontaneas: 'Sin espontáneas',
  volumenInspiradoInsuficiente: 'VT insuficiente',
  noPause: 'Sin pausa',
  noOcclusion: 'Sin oclusión',
  pauseTooShort: 'Pausa corta',
  plimitReached: 'Plimit alcanzada',
  endedByPmax: 'Cortada por Pmáx',
};
/** Tope de la línea de una casilla: con la unidad al lado, más letras se salen de su ancho. */
export const MOTIVO_CORTO_MAX = 17;
/** Nunca corta una palabra: un motivo sin forma breve se resume en «Sin dato» y la frase entera queda en la ayuda. */
export function shortReason(reason: string | null | undefined): string {
  if (!reason) return 'Sin dato';
  const corto = REASONS_CORTOS[reason];
  if (corto) return corto;
  const frase = humanReason(reason);
  // Un código sin traducción vuelve tal cual: tampoco se enseña.
  if (frase === reason || frase.length > MOTIVO_CORTO_MAX) return 'Sin dato';
  return frase.replace(/^./u, (inicial) => inicial.toLocaleUpperCase('es'));
}
/** `metric`: la clave de la medición a la que se refiere el motivo, si la frase depende de ella. */
export function humanReason(reason: string | null | undefined, metric?: string): string {
  if (!reason) return '';
  const propio = metric ? REASONS_POR_MEDICION[metric]?.[reason] : undefined;
  if (propio) return propio;
  if (REASONS[reason]) return REASONS[reason] as string;
  if (reason.startsWith('twoCompartments;'))
    return (
      'aprox.: dos unidades en paralelo, no equivale a un solo compartimento · ' + humanReason(reason.slice('twoCompartments;'.length))
    );
  // Origen de ΔP y Cstat: qué PEEP se restó. «denominador=…» es el de Cstat; «Pplat − …», el de ΔP.
  if (reason.startsWith('denominador=') || reason.startsWith('Pplat − PEEP')) {
    if (reason.includes('PEEPtot (bloqueo')) return 'con la PEEP total del bloqueo espiratorio previo';
    if (reason.includes('otra mecánica')) return 'con la PEEPe: la PEEP total previa es de otros ajustes o de otra mecánica';
    return 'con la PEEPe: sin PEEP total medida';
  }
  if (reason.startsWith('Inspiración terminada por Pmáx')) return 'no elegible: la inspiración terminó por Pmáx';
  if (reason.startsWith('fin:'))
    return reason
      .replace('fin:timer', 'terminó por tiempo')
      .replace('fin:user', 'detenido por el usuario')
      .replace('fin:standby', 'detenido al pasar a espera')
      .replace(';FiO2EditadaPorUsuario:noRestaurada', ' · se respetó la FiO₂ editada')
      .replace(';restaurada', ' · FiO₂ restaurada');
  return reason;
}
export const QUALITY: Record<MetricSample['quality'], string> = {
  valid: 'válido',
  stale: 'antiguo',
  unavailable: 'no disponible',
  invalid: 'no válido',
  inProgress: 'en curso',
};
export const SOURCE: Record<MetricSample['source'], string> = {
  ventilator: 'sensor del ventilador',
  airwayModule: 'módulo de vía aérea',
  procedure: 'maniobra',
  derivedModel: 'calculado',
  fixture: 'transcripción',
};
export const SOURCE_SHORT: Partial<Record<MetricSample['source'], string>> = {
  ventilator: 'Sensor',
  airwayModule: 'Módulo vía aérea',
  procedure: 'Maniobra',
  derivedModel: 'Calculado',
  fixture: 'Transcripción',
};
export const CHANNEL: Record<string, string> = {
  'ventilator.paw': 'presión de vía aérea',
  'ventilator.flow': 'flujo espirado',
  'ventilator.o2': 'sensor de O₂',
};
export const PRIORITY: Record<string, string> = { high: 'alta', medium: 'media', informational: 'informativa' };
/**
 * Título de la banda de alarmas. La prioridad va en palabras, no sólo en el color: sin ellas un lector de pantalla —o
 * quien no distingue rojo de ámbar— oye el mensaje sin saber cuánto urge. «Sin alarmas» y «Alarmas resueltas» son
 * estados, no alarmas, y no llevan prioridad.
 */
export function alarmBandLabel(bar: { color: string; message: string }): string {
  if (bar.color === 'green') return 'Sin alarmas';
  if (bar.color === 'grey') return 'Alarmas resueltas';
  const prioridad = bar.color === 'red' ? 'alta' : bar.color === 'yellow' ? 'media' : 'informativa';
  return `Prioridad ${prioridad} · ${learnerText(bar.message)}`;
}
/**
 * Un ajuste del registro con el nombre de su tecla y el valor como lo muestra el equipo, en su unidad: los mismos
 * rótulos y la misma escala que la barra de teclas rápidas (`labels.ts`), con coma decimal porque es texto.
 */
function settingText(rules: Record<SettingsKey, SettingRule>, k: string, v: unknown): string {
  if (k === 'mode') return MODE_LABEL[v as VentMode] ?? String(v);
  const rule = rules[k as SettingsKey];
  if (!rule) return typeof v === 'number' ? formatTexto(v, 2) : String(v);
  const texto = displaySetting(rules, k as SettingsKey, v as VcSettings[SettingsKey]).replace('.', ',');
  const unidad = typeof v === 'number' && k !== 'ie' ? unitText(rule.displayUnit) : '';
  return unidad ? `${texto} ${unidad}` : texto;
}
const settingName = (k: string): string => (k === 'mode' ? 'Modo' : (QUICK_LABEL[k as SettingsKey] ?? k));
const changesText = (rules: Record<SettingsKey, SettingRule>, ch: Record<string, unknown>): string =>
  Object.entries(ch)
    .map(([k, v]) => `${settingName(k)} → ${settingText(rules, k, v)}`)
    .join(', ');
const ACTOR: Record<string, string> = {
  learner: 'usuario',
  instructor: 'docente',
  controller: 'ventilador',
  scenario: 'escenario',
  system: 'sistema',
};

const PATIENT_FIELD_LABEL: Record<string, string> = {
  crs: 'compliance',
  rInsp: 'resistencia inspiratoria',
  rinsp: 'resistencia inspiratoria',
  raw: 'resistencia inspiratoria',
  rExp: 'resistencia espiratoria',
  rexp: 'resistencia espiratoria',
  r2: 'resistencia de Rohrer (K₂)',
  eVisc: 'relajación viscoelástica',
  tauViscS: 'constante viscoelástica (τ₂)',
  sigmoid: 'curva P-V',
  recruit: 'reclutamiento alveolar',
  efl: 'limitación al flujo espiratorio',
  rExpVolumeDep: 'estrechamiento al vaciarse',
  second: 'segunda unidad alveolar',
  p0: 'presión de referencia',
  rExpValve: 'resistencia de rama espiratoria',
  leakLpmAt10: 'fuga en la Y',
  circuitComplianceLPerCmH2O: 'compliance del circuito',
  disconnected: 'circuito desconectado',
  expValveOpenMs: 'apertura de la válvula espiratoria',
  pressureLoopGain: 'lazo de presión del equipo',
};

function patientFields(patient: unknown): string {
  if (!patient || typeof patient !== 'object') return 'otros parámetros';
  const labels = Object.keys(patient).map((key) => PATIENT_FIELD_LABEL[key] ?? 'otros parámetros');
  return [...new Set(labels)].join(', ') || 'otros parámetros';
}

/** Frase legible para el registro de eventos. */
function eventSentenceBody(e: SessionEvent, rules: Record<SettingsKey, SettingRule>): string {
  const p = (e.payload ?? {}) as Record<string, unknown>;
  const who = ACTOR[e.actor] ?? e.actor;
  switch (e.kind) {
    case 'setting':
      if (p.applied) return `Aplicado: ${changesText(rules, p.applied as Record<string, unknown>)}`;
      if (p.changes) return `${who} confirmó ${changesText(rules, p.changes as Record<string, unknown>)}`;
      return 'Ajuste';
    case 'breath': {
      if (p.plimitReached !== undefined) return `Plimit alcanzada a ${formatTexto(p.plimitReached as number, 1)} cmH₂O`;
      if (p.trigger !== undefined) return `Disparo del paciente (${formatTexto((p.trigger as number) * 60, 1)} L/min)`;
      const type: Record<string, string> = {
        mandatory: 'obligatoria',
        assisted: 'asistida',
        manual: 'manual',
        spontaneous: 'espontánea',
        backup: 'de respaldo',
      };
      return `Respiración ${String(p.breathId).replace('b', '')} ${type[String(p.type)] ?? ''} · VTesp ${Math.round((p.vte as number) * 1000)} mL · Ppico ${formatTexto(p.ppeak as number, 0)} cmH₂O${p.cause === 'pmax' ? ' · terminada por Pmáx' : p.cause === 'tiMax' ? ' · soporte cortado por Ti máximo' : p.cause === 'pressure' ? ' · soporte cortado por presión (PEEP + PS + 2,5)' : ''}`;
    }
    case 'alarm':
      if (p.pmaxReached !== undefined) return `Alarma: Pmáx alcanzada (${formatTexto(p.pmaxReached as number, 1)} cmH₂O)`;
      if (p.apnea !== undefined) return `Alarma: apnea (sin respiración en ${String(p.apnea)} s) · respaldo por presión`;
      if (p.apneaEnded !== undefined) return 'Apnea terminada: el paciente volvió a disparar (el respaldo sigue hasta confirmar el modo)';
      if (p.backupStarted !== undefined)
        return `Respaldo activo (${p.backupStarted === 'apnea' ? 'apnea' : 'VMesp bajo la mitad del límite bajo'}): A/C PC con los ajustes de respaldo`;
      if (p.backupEnded !== undefined) return 'Respaldo terminado: se confirmó el modo';
      if (p.acknowledge) return `${who} reconoció las alarmas`;
      if (p.limits) return `${who} cambió límites de alarma`;
      return 'Alarma';
    case 'procedure':
      if (p.type === 'holdStarted')
        return p.kind === 'p01'
          ? 'P0.1 en curso: vía ocluida'
          : `Bloqueo ${p.kind === 'inspHold' ? 'inspiratorio' : 'espiratorio'} en curso`;
      if (p.kind === 'p01') {
        const d = typeof p.durationS === 'number' && Number.isFinite(p.durationS) ? ` (espera máx. ${p.durationS} s)` : '';
        if (p.type === 'rejected') return `P0.1 no elegible: ${humanReason(String(p.reason))}`;
        if (p.cancel) return `${who} canceló la P0.1`;
        return `${who} solicitó la P0.1${d}`;
      }
      if (p.kind === 'inspHold' || p.kind === 'expHold') {
        const which = p.kind === 'inspHold' ? 'inspiratorio' : 'espiratorio';
        const d = typeof p.durationS === 'number' && Number.isFinite(p.durationS) ? ` de ${p.durationS} s` : '';
        if (p.type === 'rejected') return `Bloqueo ${which} no elegible: ${humanReason(String(p.reason))}`;
        if (p.cancel) return `${who} canceló el bloqueo ${which}`;
        return `${who} solicitó bloqueo ${which}${d}`;
      }
      if (p.holdEnded) return `Bloqueo terminado (${p.cancelled ? 'cancelado' : String(p.quality) === 'valid' ? 'válido' : 'no válido'})`;
      if (p.kind === 'manualBreath') return `${who} pidió una respiración manual`;
      if (p.kind === 'increaseO2')
        return p.phase === 'started'
          ? `↑O₂ iniciado (+${Math.round(Number(p.deltaFraction ?? 1) * 100)} % durante ${Math.round(Number(p.durationMs ?? 0) / 1000)} s)`
          : '↑O₂ detenido';
      if (p.cancel) return `${who} canceló el procedimiento`;
      if (p.type === 'rejected') return `Bloqueo no elegible: ${humanReason(String(p.reason))}`;
      return 'Procedimiento';
    case 'state':
      return p.ventilation === 'standby' ? `${who} pasó a espera` : 'Ventilación iniciada';
    case 'scenario':
      if (p.scenarioId) return `Escenario cargado: ${String(p.name)}`;
      if (p.patient) return `${who} cambió la mecánica (${patientFields(p.patient)})`;
      if (p.effort) return `${who} cambió el esfuerzo`;
      if (p.sensors) return `${who} cambió el sensor de O₂`;
      return 'Escenario';
    case 'pause': {
      const rawReason = typeof p.reason === 'string' ? p.reason : '';
      const reason = rawReason === 'user' ? '' : humanReason(rawReason);
      return p.paused ? `Simulación pausada${reason ? ` (${reason})` : ''}` : 'Simulación reanudada';
    }
    case 'audio':
      return `Pausa de audio ${Math.round(Number(p.pauseMs ?? 0) / 1000)} s`;
    case 'discontinuity':
      return `Tiempo descartado: ${Math.round((p.droppedMs as number) ?? 0)} ms`;
    case 'rejected':
      return `Orden rechazada: ${learnerText(String(p.reason))}`;
    case 'mode':
      return 'Cambio de modo';
    default:
      return e.kind;
  }
}

/** `rules`: las reglas del perfil en uso, que dan la escala y la unidad de cada ajuste. */
export function eventSentence(e: SessionEvent, rules: Record<SettingsKey, SettingRule> = DEFAULT_PROFILE.rules): string {
  return eventSentenceBody(e, rules).replace(/^./u, (first) => first.toLocaleUpperCase('es'));
}

/**
 * Texto apto para el alumno: elimina marcas de evidencia «(P)/(D)/(O)/(U)» (pertenecen a la documentación) y
 * sustituye la jerga de «rejilla» de los mensajes internos por palabras llanas. Idempotente.
 */
export function learnerText(s: string): string {
  return s
    .replace(/\s*\((?:P|D|O|U)\)/g, '')
    .replace(/no está en la rejilla de escalones/g, 'no es un valor admitido')
    .replace(/fuera de rango o rejilla/g, 'no es un valor admitido')
    .replace(/\(fuera de rango o de escalón\)/g, '(fuera de rango o no coincide con el paso admitido)')
    .replace(/rejilla de escalones/g, 'pasos admitidos')
    .replace(/rejilla/g, 'paso admitido')
    .replace(/\bTrigger flujo\b/g, 'Disparo por flujo')
    .replace(/\bml\b/g, 'mL')
    .trim();
}
/** Une motivos en frases completas separadas por punto (evita «...500 ml Ti 0,9 s...» encadenados). */
export function joinSentences(reasons: string[]): string {
  return reasons
    .map((r) => learnerText(r))
    .filter((r) => r.length > 0)
    .map((r) => (/[.!?…]$/.test(r) ? r : `${r}.`))
    .join(' ');
}
