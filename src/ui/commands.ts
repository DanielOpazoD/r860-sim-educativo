/**
 * Registro de comandos de la interfaz: el único lugar donde se declara qué `data-action` existen.
 * `actions.ts` debe implementar exactamente uno por identificador (`Record<CommandId, …>`, comprobado por el compilador)
 * y la paleta ⌘K toma de aquí sus entradas, así que un botón, un atajo y la paleta nunca apuntan a acciones distintas.
 */
export const COMMAND_IDS = [
  // casos y espacio educativo
  'classroom',
  'classroomPressures',
  'caseDevelopment',
  'checkCase',
  'showSolution',
  'showValues',
  'restartCase',
  'freeExplore',
  'palette',
  // práctica «Reconocer curvas»
  'curves',
  'curvesAnswer',
  'curvesNext',
  // monitor y diálogos del equipo
  'home',
  'menu',
  'modes',
  'confirmModes',
  'scenarios',
  'welcome-free',
  'welcome-guided',
  'teacher',
  'pause',
  'freeze',
  'pantalla',
  'vista',
  'sound',
  'fullscreen',
  // alarmas
  'alarms',
  'alarmSetup',
  'confirmLimits',
  'mute',
  'acknowledge',
  // procedimientos
  'inspiratory',
  'expiratory',
  'p01',
  'closeHold',
  'runHold',
  'measureNow',
  'cancelHold',
  'manual',
  'oxygen',
  'startOxygen',
  'stopOxygen',
  // edición rápida y mando
  'cancelEdit',
  'confirmEdit',
  'editMinus',
  'editPlus',
  'knob',
  'lock',
  'unlock',
  // estado del equipo
  'standby',
  'confirmStandby',
  'startVentilation',
  'powerInfo',
  // paciente y curvas
  'patient',
  'panelPaciente',
  'datosModelo',
  'resetPatient',
  'undoEvent',
  'loopReference',
  'waveAids',
  'clearLoop',
  'waveReference',
  // evaluación y herramientas
  'exam',
  'examSubmit',
  'tools',
  'mechanics',
  // sesión, exportaciones y ayuda
  'session',
  'resetPrefs',
  'exportSession',
  'importSession',
  'csv',
  'signalCSV',
  'snapshot',
  'exportDebrief',
  'help',
  'model',
  'closeDialog',
] as const;

export type CommandId = (typeof COMMAND_IDS)[number];

const COMMAND_SET: ReadonlySet<string> = new Set(COMMAND_IDS);

export function isCommandId(value: string): value is CommandId {
  return COMMAND_SET.has(value);
}

export interface PaletteEntry {
  id: CommandId;
  label: string;
  keywords: string;
  /** Cambia de paciente y borra la sesión: «Buscar» la ofrece detrás de lo que no la toca. */
  otroPaciente?: boolean;
}

/** Los de la paleta cuyo resultado sale en el equipo: hay que llevarlo a la vista si se piden desde más abajo. */
export const EN_EL_EQUIPO: ReadonlySet<CommandId> = new Set(['freeze', 'waveAids', 'pantalla', 'home', 'inspiratory', 'expiratory', 'p01']);

/** Comandos que ofrece la paleta, en el orden en que se listan sin consulta. */
export const PALETTE_COMMANDS: readonly PaletteEntry[] = [
  { id: 'pause', label: 'Pausar o reanudar', keywords: 'detener parar play pausa continuar' },
  { id: 'freeze', label: 'Congelar o reanudar curvas', keywords: 'congelar inmovilizar ondas' },
  {
    id: 'waveAids',
    label: 'Ayudas sobre las curvas',
    keywords: 'referencia antes después previo marcas inicio ciclado ppico pico anotaciones',
  },
  {
    id: 'pantalla',
    label: 'Curvas grandes o equipo completo',
    keywords: 'pantalla vista ampliar agrandar ondas monitor ventilador simple minimalista',
  },
  {
    id: 'vista',
    label: 'Vista: ventana, trazado, escala y velocidad',
    keywords: 'personalizar rapidez acelerar tiempo segundos barrido color pes pl transpulmonar cifras',
  },
  { id: 'snapshot', label: 'Captura del monitor', keywords: 'foto png imagen captura pantalla' },
  { id: 'alarms', label: 'Alarmas activas', keywords: 'alarmas alertas límites' },
  { id: 'home', label: 'Volver a Curvas y datos', keywords: 'inicio casa principal vista' },
  { id: 'help', label: 'Guía y alcance', keywords: 'ayuda información instrucciones' },
  { id: 'fullscreen', label: 'Pantalla completa', keywords: 'completa maximizar' },
  {
    id: 'modes',
    label: 'Modo y ajustes del ventilador',
    keywords:
      'modo ventilación asistida controlada parámetros configuración ac vc pc cpap ps vcv pcv psv presión control soporte volumen corriente vt tidal frecuencia respiratoria fr peep fio2 oxígeno flujo i:e relación tiempo inspiratorio ti tinsp disparo trigger sensibilidad plimit pmáx rampa ciclado',
  },
  {
    id: 'panelPaciente',
    label: 'Paciente: gasometría, mecánica y esfuerzo',
    keywords:
      'gases co2 paco2 pco2 ph sao2 spo2 saturación compliance complacencia distensibilidad elastancia crs resistencia raw pmus músculo pulmón pulmonar perfil',
  },
  {
    id: 'datosModelo',
    label: 'Datos del modelo',
    keywords: 'gasometría pao2 pafi p/f pao2/fio2 shunt oxigenación gasto cardíaco pam do2 hemodinamia',
  },
  { id: 'scenarios', label: 'Elegir caso clínico', keywords: 'casos clínicos práctica simulación escenario catálogo' },
  {
    id: 'curves',
    label: 'Práctica: reconocer curvas',
    otroPaciente: true,
    keywords:
      'asincronía sincronía doble disparo esfuerzo inefectivo autodisparo aire atrapado hambre flujo ciclado precoz tardío reverso lectura',
  },
  {
    id: 'inspiratory',
    label: 'Bloqueo inspiratorio',
    keywords:
      'pausa inspiratoria oclusión pplat meseta plateau presión pico motriz driving pressure cstat compliance distensibilidad estática medir',
  },
  {
    id: 'expiratory',
    label: 'Bloqueo espiratorio',
    keywords: 'pausa espiratoria oclusión auto-peep peep total intrínseca peepi atrapamiento aire atrapado medir',
  },
  { id: 'p01', label: 'P0.1 · presión de oclusión', keywords: 'p01 0.1 0,1 impulso drive oclusión esfuerzo pocc' },
  { id: 'exam', label: 'Modo examen', keywords: 'evaluación estimaciones' },
  { id: 'standby', label: 'Pasar a espera o volver a ventilar', keywords: 'standby detener ventilación iniciar en espera' },
  { id: 'model', label: 'Acerca del simulador: modelo y límites', keywords: 'versión alcance limitaciones física motor' },
  { id: 'session', label: 'Sesión y archivos', keywords: 'guardar importar exportar' },
  { id: 'exportSession', label: 'Exportar sesión', keywords: 'json archivo descargar' },
  { id: 'exportDebrief', label: 'Resumen de práctica TXT', keywords: 'resumen práctica informe debriefing' },
  { id: 'classroom', label: 'Aula: fundamentos y reflexión', keywords: 'teoría fundamentos reflexión educación' },
  { id: 'teacher', label: 'Mostrar u ocultar el panel lateral', keywords: 'explorar casos paciente eventos instructor' },
  {
    id: 'freeExplore',
    label: 'Exploración libre · desde cero',
    keywords: 'empezar nuevo reiniciar todo explorar banco pasivo salir caso libre',
  },
  { id: 'undoEvent', label: 'Deshacer último perfil', keywords: 'revertir perfil paciente mecánica' },
  { id: 'sound', label: 'Audio de alarmas', keywords: 'sonido silenciar mute' },
  { id: 'resetPatient', label: 'Restablecer mecánica', keywords: 'reiniciar paciente valores' },
  { id: 'resetPrefs', label: 'Restablecer preferencias', keywords: 'borrar ajustes configuración' },
];

/** Atajos de teclado globales; la paleta los muestra junto al comando. */
export const SHORTCUTS: Readonly<Record<string, CommandId>> = {
  ' ': 'pause',
  c: 'freeze',
  f: 'snapshot',
  a: 'alarms',
  h: 'home',
  '?': 'help',
};

export function shortcutLabel(id: CommandId): string | undefined {
  const key = Object.keys(SHORTCUTS).find((candidate) => SHORTCUTS[candidate] === id);
  if (key === undefined) return undefined;
  return key === ' ' ? 'Espacio' : key.toUpperCase();
}

/** Las vistas, como las ofrece «Buscar». */
export const VIEW_LABELS: Record<string, string> = {
  waves: 'Curvas y datos',
  basic: 'Datos grandes',
  loops: 'Bucles',
  data: 'Tabla de mediciones',
  trends: 'Tendencias',
  log: 'Registro de eventos',
  teaching: 'Fundamentos',
};
/** Lo que se busca por su nombre y sólo está en una vista. */
export const VIEW_KEYWORDS: Record<string, string> = {
  waves: 'curva de presión curva de flujo curva de volumen curva presión curva flujo curva volumen',
  // También con su guion, que «Buscar» quita: «presión-volumen» se busca como «presionvolumen».
  loops: 'curva presión volumen curva flujo volumen curva presión-volumen curva flujo-volumen curva de presión volumen',
  data: 'fuga volumen minuto vmesp',
};
