import type { ProcedureResult } from '../domain/types';
import { formatNumber as format } from '../domain/units';
import { alfa, AYUDA, MON, MON_CSS, MON_FS, type PasoTipo, PLOT_TEXT_COLORS } from './monitorPalette';
import { context, line, nice, text } from './canvas';
import {
  cajaPunto,
  cajaVelo,
  colocarMeseta,
  type ColocacionMeseta,
  elegirSitio,
  type Estorbos,
  type GeometriaMeseta,
  HUECO_BARRIDO,
  type LabelBox,
  pisaAlguno,
  pisaHueco,
  repartirPresiones,
  traceSpan,
} from './rotulos';
import { type Point, visiblePoints } from './signal';

/** Curvas de presión, flujo y volumen: escalas estables, marcas y rótulos de fase, cursor y el dibujo de las tres curvas. */

export interface Bounds {
  pressure: number;
  flow: number;
  volume: number;
  minPressure: number;
  minVolume: number;
}

export interface WaveBreath {
  breathId: string;
  startSimTimeMs: number;
  endSimTimeMs: number;
  tInspS: number;
  ppeak: number;
  pplatCycle: number | null;
  tauExpS: number | null;
  cyclingCause: string;
  /** Tipo de respiración del registro (mandatory, assisted, spontaneous, backup, manual); '' si no se conoce. */
  type?: string;
}

/** `lectura`: anotación de la lectura en vivo (doble disparo, esfuerzo inefectivo…), arriba del panel de Pva. */
export type WaveMarkerKind = 'start' | 'cycle' | 'ppeak' | 'pplat' | 'peeptot' | 'end' | 'lectura';

export interface WaveMarker {
  kind: WaveMarkerKind;
  t: number;
  label: string;
  value?: number;
}

/** Orden en que se escriben los rótulos: el primero elige sitio; una fase que no quepa se queda en su línea, sin nombre. */
const PRIORIDAD_ROTULO: Record<WaveMarkerKind, number> = {
  pplat: 0,
  peeptot: 0,
  ppeak: 1,
  lectura: 2,
  cycle: 3,
  start: 4,
  end: 5,
};
/**
 * Meseta anotada: la ecuación de movimiento escrita sobre la respiración del último bloqueo inspiratorio válido. Pplat y
 * ΔP son las del resultado del bloqueo (`ProcedureResult`), y la PEEP es la que ese resultado restó (Pplat − ΔP: la PEEPe
 * o, si hubo un bloqueo espiratorio con la misma mecánica, la total). El resultado no trae la Ppico: sale del registro de
 * esa misma respiración, la cifra que ya rotula «Ppico» sobre la curva. Aquí no se recalcula nada sobre la traza.
 */
export interface MesetaAnotada {
  /** Inicio de la respiración del bloqueo, de la oclusión y fin de la oclusión (s de simulación). */
  tInicio: number;
  tOclusion: number;
  tFin: number;
  ppico: number;
  pplat: number;
  /** La PEEP que restó la ΔP del bloqueo. */
  peep: number;
  /** De qué PEEP se trata: la total si el bloqueo la tomó de un bloqueo espiratorio previo; si no, la PEEPe. */
  peepRotulo: 'PEEPe' | 'PEEPtot';
  /** Carga resistiva: Ppico − Pplat. */
  rq: number;
  /** Carga elástica: la ΔP del bloqueo (Pplat − PEEP). */
  dp: number;
}

/**
 * La meseta que se puede anotar, o null. Sólo con un bloqueo inspiratorio válido, de un paciente pasivo (con músculo
 * activo la meseta del equipo puede ser estable y aun así no separar R·Q de ΔP: la descomposición mentiría) y con su
 * respiración conocida.
 */
export function mesetaAnotada(h: ProcedureResult | null | undefined, breath: WaveBreath | null): MesetaAnotada | null {
  if (!h || h.kind !== 'inspHold' || h.quality !== 'valid' || h.passiveMechanicsValid === false) return null;
  if (!breath || h.breathId !== breath.breathId || h.startedAtMs === null || h.completedAtMs === null) return null;
  const pplat = h.values.pplat,
    driving = h.values.driving;
  if (pplat?.quality !== 'valid' || driving?.quality !== 'valid') return null;
  if (typeof pplat.value !== 'number' || typeof driving.value !== 'number') return null;
  if (![pplat.value, driving.value, breath.ppeak].every(Number.isFinite) || breath.ppeak < pplat.value) return null;
  return {
    tInicio: breath.startSimTimeMs / 1000,
    tOclusion: h.startedAtMs / 1000,
    tFin: h.completedAtMs / 1000,
    ppico: breath.ppeak,
    pplat: pplat.value,
    peep: pplat.value - driving.value,
    peepRotulo: driving.reason?.startsWith('Pplat − PEEPtot') ? 'PEEPtot' : 'PEEPe',
    rq: breath.ppeak - pplat.value,
    dp: driving.value,
  };
}

/** Rótulos de la meseta anotada: los dos corchetes, con su resta o sólo la cifra si no hay ancho, y la marca de la PEEP. */
export function rotulosMeseta(m: MesetaAnotada, cortos = false): { rq: string; dp: string; peep: string } {
  return {
    rq: cortos ? `R·Q ${format(m.rq, 1)}` : `R·Q = Ppico − Pplat = ${format(m.rq, 1)}`,
    dp: cortos ? `ΔP ${format(m.dp, 1)}` : `ΔP = Pplat − PEEP = ${format(m.dp, 1)}`,
    peep: `${m.peepRotulo} ${format(m.peep, 1)}`,
  };
}

export interface WaveformFeatures {
  ppeak: number;
  minPressure: number;
  peakInspFlow: number;
  peakExpFlow: number;
  maxVolume: number;
  minVolume: number;
}

export function expandBounds(current: Bounds, measured: Bounds): Bounds {
  return {
    pressure: Math.max(current.pressure, measured.pressure),
    flow: Math.max(current.flow, measured.flow),
    volume: Math.max(current.volume, measured.volume),
    minPressure: Math.min(current.minPressure, measured.minPressure),
    minVolume: Math.min(current.minVolume, measured.minVolume),
  };
}

export function cursorMeasurements(a: Point, b: Point): { deltaP: number; deltaT: number; tauExp: number | null } {
  const deltaT = Math.abs(b[0] - a[0]);
  const q1 = Math.abs(a[2]);
  const q2 = Math.abs(b[2]);
  const bothExpiratory = a[2] < -1 && b[2] < -1;
  const tauExp = bothExpiratory && q1 > q2 && deltaT > 0 ? deltaT / Math.log(q1 / q2) : null;
  return { deltaP: Math.abs(b[1] - a[1]), deltaT, tauExp: tauExp !== null && Number.isFinite(tauExp) ? tauExp : null };
}

export function waveformFeatures(points: Point[]): WaveformFeatures {
  return {
    ppeak: points.length ? Math.max(...points.map((p) => p[1])) : 0,
    minPressure: points.length ? Math.min(...points.map((p) => p[1])) : 0,
    peakInspFlow: points.length ? Math.max(...points.map((p) => p[2])) : 0,
    peakExpFlow: points.length ? Math.min(...points.map((p) => p[2])) : 0,
    maxVolume: points.length ? Math.max(...points.map((p) => p[3])) : 0,
    minVolume: points.length ? Math.min(...points.map((p) => p[3])) : 0,
  };
}

export function waveMarkers(
  points: Point[],
  breath: WaveBreath | null,
  hold: { breathId: string | null; startedAtMs: number | null; completedAtMs: number | null; pplat: number } | null,
): WaveMarker[] {
  if (!breath) return [];
  const start = breath.startSimTimeMs / 1000;
  const cycle = start + breath.tInspS;
  const end = breath.endSimTimeMs / 1000;
  // La Ppico es la de la insuflación: al soltar un bloqueo, o si el paciente relaja durante él, la curva pasa más alta (SC-02, SC-19).
  const enBloqueo = hold?.breathId === breath.breathId && hold.startedAtMs !== null ? hold.startedAtMs / 1000 : cycle;
  const ppeakPoint = points
    .filter((p) => p[0] >= start && p[0] <= enBloqueo + 0.02)
    .reduce<Point | null>((best, p) => (!best || p[1] > best[1] ? p : best), null);
  const markers: WaveMarker[] = [
    { kind: 'start', t: start, label: 'Inicio' },
    { kind: 'cycle', t: cycle, label: 'Ciclado' },
    { kind: 'end', t: end, label: 'Fin esp.' },
  ];
  if (ppeakPoint) markers.push({ kind: 'ppeak', t: ppeakPoint[0], label: `Ppico ${format(breath.ppeak, 0)}`, value: breath.ppeak });
  if (hold?.breathId === breath.breathId && hold.startedAtMs !== null)
    markers.push({ kind: 'pplat', t: hold.startedAtMs / 1000, label: `Pplat ${format(hold.pplat, 0)}`, value: hold.pplat });
  return markers;
}

/** Topes de los ejes: su mitad también se rotula, así que tiene que ser un número entero (con 25 se leía 13 en 12,5). */
const ESCALA_PRESION = [20, 30, 40, 50, 60, 80, 100, 120];
const ESCALA_FLUJO = [40, 60, 80, 100, 120, 160, 180, 200, 240, 320];
const ESCALA_VOLUMEN = [300, 400, 600, 800, 1000, 1500, 2000, 2500, 4000];
/** El suelo del volumen empieza en 100: bajar 33 mL (SC-20) no puede costar 300 de panel vacío. */
const SUELO_VOLUMEN = [100, ...ESCALA_VOLUMEN];

/**
 * Hasta dónde llega la señal: sus extremos crudos, sin margen ni redondeo, en la misma forma que `Bounds` (el flujo,
 * en valor absoluto). Es lo que decide si un eje congelado tiene que crecer: un pico que toca el techo se recorta.
 * Un valor no finito no cuenta.
 */
export function signalExtent(points: Point[]): Bounds {
  let maxP = -Infinity,
    minP = Infinity,
    maxF = 0,
    maxV = -Infinity,
    minV = Infinity;
  for (const p of points) {
    if (Number.isFinite(p[1])) {
      maxP = Math.max(maxP, p[1]);
      minP = Math.min(minP, p[1]);
    }
    if (Number.isFinite(p[2])) maxF = Math.max(maxF, Math.abs(p[2]));
    if (Number.isFinite(p[3])) {
      maxV = Math.max(maxV, p[3]);
      minV = Math.min(minV, p[3]);
    }
  }
  return { pressure: maxP, flow: maxF, volume: maxV, minPressure: minP, minVolume: minV };
}

export function getBounds(points: Point[], peep: number, vtMl: number): Bounds {
  // Un valor no finito no entra en la escala (`signalExtent` lo salta): Math.max(x, NaN) es NaN, y con la histéresis
  // de stableBounds el eje se quedaba en NaN aun después de que el dato volviera a ser finito.
  const alcance = signalExtent(points);
  const maxP = Math.max(peep + 10, 16, alcance.pressure),
    maxV = Math.max(vtMl || 450, alcance.volume),
    minP = Math.min(0, alcance.minPressure),
    minV = Math.min(0, alcance.minVolume);
  const volume = nice(maxV * 1.1, ESCALA_VOLUMEN);
  // El suelo del eje de volumen tiene que caber el mínimo REAL, no un porcentaje fijo de la escala superior. La traza
  // es el volumen desde el inicio de la respiración, así que baja de cero cuando el pulmón devuelve gas que no
  // recibió en ese ciclo: apilamiento, espiración activa o liberación de aire atrapado. Con el suelo fijo, la señal
  // que más enseña —la curva de volumen hundiéndose bajo la línea de base— se dibujaba como una barra plana
  // recortada: en el escenario de doble disparo la traza llega a −516 mL contra un suelo de −60.
  const holgura = -volume * 0.05;
  const pressure = nice(maxP * 1.12, ESCALA_PRESION);
  return {
    pressure,
    flow: nice(alcance.flow * 1.15, ESCALA_FLUJO),
    volume,
    // Un pulmón pasivo nunca baja de 0 cmH₂O: el suelo fijo de −10 dejaba vacío un cuarto del panel. Sólo baja
    // cuando la señal lo hace (esfuerzo del paciente); en reposo queda un margen del 5 % para que la línea de base
    // no se pegue al marco.
    minPressure: minP >= -0.5 ? -pressure * 0.05 : Math.min(-5, Math.floor(minP / 5) * 5),
    minVolume: minV < holgura ? -nice(-minV * 1.12, SUELO_VOLUMEN) : holgura,
  };
}

/** Estado de la escala de dibujo de un lienzo entre un cuadro y el siguiente. */
/** Panel de las curvas cuyo eje puede crecer: el de presión, el de flujo o el de volumen. */
export type PanelCurva = 'pressure' | 'flow' | 'volume';

export interface ScaleState {
  bounds: Bounds;
  /** Desde qué instante (s de simulación) lo visible cabría en una escala menor; null mientras no quepa. */
  shrinkSinceS: number | null;
  /** Instante del cuadro anterior: para saber si el barrido acaba de volver al origen. */
  lastEndS: number;
  /** Con los ejes congelados, los paneles cuyo eje tuvo que crecer en este cuadro: su rótulo lo avisa. */
  crecidos?: PanelCurva[];
}

/**
 * Escala de dibujo con histéresis (P: decisión de legibilidad; el rango sigue saliendo de los datos).
 *
 * `getBounds` recalcula la escala cada cuadro sobre lo visible, y el eje saltaba en mitad del barrido: al salir de la
 * ventana la última respiración alta, la traza ya dibujada cambiaba de tamaño bajo el ojo del alumno. En SC-18 el eje
 * de flujo pasaba de ±160 a ±60 en tres saltos en 300 ms, con el barrido al 15 %. La regla:
 *
 *   - crecer SIEMPRE en el acto: una señal recortada contra el techo se lee como una meseta que no existe;
 *   - encoger sólo cuando lo visible lleva una ventana entera cabiendo en una escala menor, y en barrido además al
 *     volver el cursor al origen, que es cuando la traza empieza a redibujarse desde la izquierda.
 *
 * Con `alcance` (hasta dónde llega la señal, `signalExtent`) los ejes quedan **congelados**: es lo que pide la
 * comparación «Antes/Después». Si el eje creciera con el margen de `getBounds` cada vez que la señal sube, la curva
 * más alta ocuparía menos panel que la de antes: al subir el VT un 25 % en SC-01 los ejes (con los topes de entonces)
 * pasaban de 25/60/600 a 30/80/800 y el pico de volumen bajaba del 83 % al 78 % del panel. Congelados, ningún eje encoge,
 * y uno crece —en el acto, hasta la escala de lo que se ve— sólo si la señal toca su techo o su suelo; los paneles que
 * crecieron quedan en `crecidos`.
 */
export function stableBounds(
  prev: ScaleState | null,
  measured: Bounds,
  endS: number,
  win: number,
  style: 'sweep' | 'scroll',
  alcance: Bounds | null = null,
): ScaleState {
  // Sin historia, o con el tiempo hacia atrás (escenario nuevo, sesión importada): la escala de lo que se ve.
  if (!prev || endS < prev.lastEndS) return { bounds: measured, shrinkSinceS: null, lastEndS: endS };
  const p = prev.bounds;
  if (alcance) {
    // Tocar el borde ya recorta (el trazo se pinta dentro del marco): basta con llegar, no hace falta pasarse.
    const b: Bounds = {
      pressure: alcance.pressure >= p.pressure ? Math.max(p.pressure, measured.pressure) : p.pressure,
      flow: alcance.flow >= p.flow ? Math.max(p.flow, measured.flow) : p.flow,
      volume: alcance.volume >= p.volume ? Math.max(p.volume, measured.volume) : p.volume,
      minPressure: alcance.minPressure <= p.minPressure ? Math.min(p.minPressure, measured.minPressure) : p.minPressure,
      minVolume: alcance.minVolume <= p.minVolume ? Math.min(p.minVolume, measured.minVolume) : p.minVolume,
    };
    const crecidos: PanelCurva[] = [];
    if (b.pressure !== p.pressure || b.minPressure !== p.minPressure) crecidos.push('pressure');
    if (b.flow !== p.flow) crecidos.push('flow');
    if (b.volume !== p.volume || b.minVolume !== p.minVolume) crecidos.push('volume');
    return { bounds: b, shrinkSinceS: null, lastEndS: endS, crecidos };
  }
  const grown: Bounds = {
    pressure: Math.max(p.pressure, measured.pressure),
    flow: Math.max(p.flow, measured.flow),
    volume: Math.max(p.volume, measured.volume),
    minPressure: Math.min(p.minPressure, measured.minPressure),
    minVolume: Math.min(p.minVolume, measured.minVolume),
  };
  const cabeEnMenos =
    measured.pressure < grown.pressure ||
    measured.flow < grown.flow ||
    measured.volume < grown.volume ||
    measured.minPressure > grown.minPressure ||
    measured.minVolume > grown.minVolume;
  if (!cabeEnMenos) return { bounds: grown, shrinkSinceS: null, lastEndS: endS };
  const desde = prev.shrinkSinceS ?? endS;
  const enOrigen = style === 'scroll' || Math.floor(endS / win) > Math.floor(prev.lastEndS / win);
  if (endS - desde >= win && enOrigen) return { bounds: measured, shrinkSinceS: null, lastEndS: endS };
  return { bounds: grown, shrinkSinceS: desde, lastEndS: endS };
}

/** Rótulos del eje de tiempo: en barrido, la fase dentro de la ventana; en continuo, el tiempo de simulación. */
export function timeAxisLabels(style: 'sweep' | 'scroll', end: number, win: number, divisions = 3): number[] {
  return Array.from({ length: divisions + 1 }, (_, k) =>
    style === 'sweep' ? (k * win) / divisions : Math.max(0, end - win + (k * win) / divisions),
  );
}

/**
 * Instante bajo una fracción horizontal de la ventana (0 = borde izquierdo, 1 = derecho), con la misma geometría con
 * que se dibuja la traza, para que cursor y lector nunca se separen del dibujo. En continuo el borde derecho es `end`.
 * En barrido la posición es la fase de la pasada: a la izquierda de la unión están los datos de la pasada en curso y a
 * la derecha los de la anterior.
 */
export function cursorTimeAt(ratio: number, style: 'sweep' | 'scroll', end: number, win: number): number {
  // En barrido el borde derecho es la fase 1, que coincide con la 0: se queda justo antes para no saltar a la izquierda.
  const r = Math.max(0, Math.min(style === 'sweep' ? 1 - 1e-9 : 1, ratio));
  if (style === 'scroll') return end - win + r * win;
  const t = Math.floor(end / win) * win + r * win;
  return t > end ? t - win : t;
}

/** Márgenes horizontales de la rejilla de curvas: el puntero los necesita para convertir su posición en tiempo. */
export const WAVE_MARGIN = { left: 47, right: 9 } as const;

/**
 * Desplazamiento temporal (s) con que se dibuja la respiración de referencia: su inicio queda alineado con el de la
 * respiración visible más reciente, que es con la que el alumno la compara. El inicio real del ciclo se busca en la
 * traza completa —su primera muestra puede haber quedado fuera de la ventana—. null cuando no hay con qué alinearla
 * (sin muestras a la vista o sin respiración asignada).
 */
export function referenceShift(visible: Point[], all: Point[], ref: Point[]): number | null {
  if (!ref.length || !visible.length) return null;
  const id = visible[visible.length - 1]![5];
  if (id <= 0) return null;
  for (const p of all) if (p[5] === id) return p[0] - ref[0]![0];
  return null;
}

export interface WaveOptions {
  window?: number;
  style?: 'sweep' | 'scroll';
  single?: boolean;
  frozen?: boolean;
  /** Hasta dónde tapa la franja del título la cinta sobre las curvas (px del lienzo), o null si no se ve. */
  cinta?: number | null;
  cursorTime?: number | null;
  cursorTimeB?: number | null;
  markers?: WaveMarker[];
  /** Ciclo medido guardado como referencia: se dibuja tenue bajo la traza, alineado al inicio de la última respiración visible. */
  reference?: Point[] | null;
  /** Escala ya decidida por quien llama (con histéresis, `stableBounds`); sin ella, la de lo visible en este cuadro. */
  bounds?: Bounds;
  /** Techo de presión Pmáx del ajuste vigente: se dibuja como línea de referencia en el panel de Pva. */
  pmax?: number;
  /** Instantes en que el sensor detectó un disparo (s). Es la detección del equipo, no prueba de esfuerzo del paciente: una fuga que cruce el umbral también cuenta (autodisparo). */
  triggerDetectionsS?: number[];
  /** Ayudas sobre las curvas (líneas de PEEP y Pmáx, marcas de disparo). Apagadas, la curva queda como en el equipo. */
  aids?: boolean;
  /** Instantes en que el equipo empezó a ventilar en otro modo, con el nombre del modo nuevo (es una ayuda: el equipo no lo marca). */
  modeChanges?: ModeChangeMark[];
  /** Paneles cuyo eje congelado acaba de crecer: su rótulo dice «escala ↑», para que la curva más baja no engañe. */
  scaleRaised?: PanelCurva[];
  /**
   * Instantes (s) en que se cambió el paciente: una línea fina «cambio de paciente» en la respiración de transición,
   * que no cuenta para la escala y puede quedar recortada (es una ayuda).
   */
  patientChanges?: number[];
  /**
   * Cuarto panel con la presión esofágica y la transpulmonar SIMULADAS (canal del modelo; el equipo no las mide).
   * Apagado por omisión: se enciende en «Personalizar vista».
   */
  pesPl?: boolean;
  /**
   * Meseta anotada del último bloqueo inspiratorio válido (`mesetaAnotada`): marcas de PEEP, Pplat y Ppico y los corchetes
   * R·Q y ΔP en el panel de presión. Es una ayuda: quien llama la apaga en examen y sin ayudas.
   */
  meseta?: MesetaAnotada | null;
}

/** Rectángulo en píxeles del lienzo (lo que se puede pulsar de la meseta anotada). */
export interface CajaLienzo {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Lo que devuelve `drawWave`: la geometría horizontal y, si se dibujó la meseta anotada, sus partes pulsables. */
export interface WaveLayout {
  left: number;
  right: number;
  plotW: number;
  win: number;
  meseta: { cajas: CajaLienzo[]; colocacion: ColocacionMeseta } | null;
  /** Rótulos escritos sobre la Pva (marcas, cambios, leyenda, PEEP, Pmáx, cursores): las pruebas comprueban que no se pisan. */
  rotulos: LabelBox[];
}

/**
 * Escala del panel Pes/PL (cmH₂O): de 5 en 5, con el cero siempre a la vista, al menos de −5 a 20. Sale de lo visible; la
 * Pes de un paciente que respira baja de cero, y la PL de un pulmón distendido pasa de 20.
 */
export function pesPlBounds(points: Point[]): { min: number; max: number } {
  let lo = -5,
    hi = 20;
  for (const p of points)
    for (const v of [p[6], p[7]])
      if (typeof v === 'number' && Number.isFinite(v)) {
        lo = Math.min(lo, Math.floor(v / 5) * 5);
        hi = Math.max(hi, Math.ceil(v / 5) * 5);
      }
  return { min: lo, max: hi };
}

export interface ModeChangeMark {
  /** Instante en que el equipo aplicó el modo nuevo (s): el inicio de su primera respiración o, en CPAP/PS, el de la espera del primer disparo. */
  t: number;
  label: string;
}

/** Lo que `dibujarMeseta` necesita del panel de presión. */
interface PanelPresion {
  xfn: (t: number) => number;
  yf: (v: number) => number;
  left: number;
  right: number;
  ytop: number;
  ybottom: number;
}

/**
 * Dibuja la meseta anotada en el panel de presión: guías a la altura de Ppico y de la PEEP, los dos corchetes en una
 * columna (como las llaves del Aula: cada uno abarca su tramo de presión) y sus rótulos en el color de cada carga, sobre
 * una caja del fondo para que se lean encima de la traza o del relleno. `alColocar` recibe el sitio antes de dibujarla.
 * Devuelve lo que se puede pulsar.
 */
function dibujarMeseta(
  ctx: CanvasRenderingContext2D,
  m: MesetaAnotada,
  p: PanelPresion,
  ocupados: LabelBox[],
  fases: LabelBox[],
  segments: { x: number; y: number }[][],
  alColocar: (c: ColocacionMeseta) => void,
): { cajas: CajaLienzo[]; colocacion: ColocacionMeseta } {
  let rot = rotulosMeseta(m);
  const anchos = (r: typeof rot): GeometriaMeseta['anchos'] => {
    const mide = (s: string, peso: string): number => {
      ctx.font = `${peso} ${MON_FS.xs}px Arial,sans-serif`;
      return ctx.measureText(s).width;
    };
    return { rq: mide(r.rq, '700'), dp: mide(r.dp, '700'), peep: mide(r.peep, 'normal') };
  };
  const g: GeometriaMeseta = {
    xInicio: p.xfn(m.tInicio),
    xOclusion: p.xfn(m.tOclusion),
    xFin: p.xfn(m.tFin),
    yPico: p.yf(m.ppico),
    yPlat: p.yf(m.pplat),
    yPeep: p.yf(m.peep),
    anchos: anchos(rot),
    conPeepTotal: m.peepRotulo === 'PEEPtot',
    alto: MON_FS.xs,
    x0: p.left,
    x1: p.right,
    ytop: p.ytop,
    ybottom: p.ybottom,
  };
  const colocar = (r: typeof rot, evitar: LabelBox[]): ColocacionMeseta =>
    colocarMeseta({ ...g, anchos: anchos(r) }, evitar, (x0, x1) => traceSpan(segments, x0, x1));
  // En el teléfono la resta entera no cabe y basta la cifra. Si aun así estorba, ceden «Inicio», «Ciclado» y «Fin esp.»: la
  // cuenta de la meseta es lo que se ha pedido ver.
  const cortos = rotulosMeseta(m, true);
  let c = colocar(rot, [...ocupados, ...fases]);
  for (const [r, evitar] of [
    [cortos, [...ocupados, ...fases]],
    [rot, ocupados],
    [cortos, ocupados],
  ] as [typeof rot, LabelBox[]][]) {
    if (c.choques === 0) break;
    const otra = colocar(r, evitar);
    // Si estorban lo mismo, la corta tapa menos curva; pero callar las fases sin ganar nada, no.
    if (otra.choques < c.choques || (otra.choques === c.choques && r === cortos && rot !== cortos)) [c, rot] = [otra, r];
  }
  alColocar(c);
  const xc = c.xCorchete,
    // Los brazos del corchete miran hacia la meseta cuando sus rótulos van a la derecha, y al revés.
    brazo = c.lado === 'derecha' ? -5 : 5;
  // Guías finas de los niveles hasta la columna: Ppico desde su punto, la PEEP desde el final de la meseta.
  ctx.save();
  ctx.setLineDash([2, 3]);
  const guia = (desde: number, y: number, color: string): void => {
    // Se interrumpe en los nombres que encuentra: la de la Ppico tachaba el suyo.
    let tramos: [number, number][] = [[Math.min(desde, xc), Math.max(desde, xc)]];
    for (const b of ocupados)
      if (!b.alto && y > b.y - g.alto && y < b.y + 1)
        tramos = tramos.flatMap(([a, z]): [number, number][] => [
          [a, Math.min(z, b.x0 - 2)],
          [Math.max(a, b.x1 + 2), z],
        ]);
    for (const [a, z] of tramos) if (z > a) line(ctx, a, y, z, y, alfa(color, 'b0'), 0.9);
  };
  guia(g.xOclusion, g.yPico, PLOT_TEXT_COLORS.mesetaResistiva);
  guia(g.xFin, g.yPlat, PLOT_TEXT_COLORS.mesetaElastica);
  guia(g.xFin, g.yPeep, PLOT_TEXT_COLORS.mesetaPeep);
  ctx.restore();
  const corchete = (ya: number, yb: number, color: string): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(xc + brazo, ya + 0.5);
    ctx.lineTo(xc, ya + 0.5);
    ctx.lineTo(xc, yb - 0.5);
    ctx.lineTo(xc + brazo, yb - 0.5);
    ctx.stroke();
  };
  corchete(g.yPico, g.yPlat, PLOT_TEXT_COLORS.mesetaResistiva);
  corchete(g.yPlat, g.yPeep, PLOT_TEXT_COLORS.mesetaElastica);
  // Marcas de los tres niveles sobre la columna.
  for (const [y, color] of [
    [g.yPico, PLOT_TEXT_COLORS.marcaPpico],
    [g.yPlat, PLOT_TEXT_COLORS.marcaPplat],
    [g.yPeep, PLOT_TEXT_COLORS.mesetaPeep],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(xc, y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const rotulo = (s: string, b: LabelBox, color: string, weight = 'normal'): void => {
    ctx.fillStyle = alfa(MON_CSS.pantalla, 'd9');
    ctx.fillRect(b.x0 - 2, b.y - g.alto, b.x1 - b.x0 + 4, g.alto + 4);
    text(ctx, s, b.x0, b.y, 'xs', color, 'left', weight);
  };
  if (c.rq) rotulo(rot.rq, c.rq, PLOT_TEXT_COLORS.mesetaResistiva, '700');
  if (c.dp) rotulo(rot.dp, c.dp, PLOT_TEXT_COLORS.mesetaElastica, '700');
  if (c.peep) rotulo(rot.peep, c.peep, PLOT_TEXT_COLORS.mesetaPeep);
  const cajaRotulo = (b: LabelBox): CajaLienzo => ({ x0: b.x0 - 2, y0: b.y - g.alto - 1, x1: b.x1 + 2, y1: b.y + 4 });
  return {
    cajas: [
      // Los dos corchetes, con un margen para poder acertarles con el dedo.
      { x0: xc - 7, y0: g.yPico - 3, x1: xc + 7, y1: g.yPeep + 3 },
      ...[c.rq, c.dp].filter((b) => b !== null).map(cajaRotulo),
    ],
    colocacion: c,
  };
}

/** En qué parte de su línea se escribió «PEEP» en el último cuadro de cada lienzo: 0, a la derecha; 1, a la izquierda. */
const partePeep = new WeakMap<HTMLCanvasElement, number>();

/** Tres curvas apiladas (o sólo Pva con `single`) con relleno degradado y barrido con hueco por delante del cursor. */
export function drawWave(
  canvas: HTMLCanvasElement,
  all: Point[],
  end: number,
  peep: number,
  vtMl: number,
  options: WaveOptions = {},
): WaveLayout {
  const o = context(canvas),
    { ctx, w, h } = o,
    win = options.window ?? 12,
    style = options.style ?? 'sweep';
  const points = visiblePoints(all, end, win, style === 'sweep' ? 0 : 0.05);
  const ref = options.reference?.length ? options.reference : null,
    refShift = ref ? referenceShift(points, all, ref) : null;
  const range = options.bounds ?? getBounds(points, peep, vtMl),
    single = options.single ?? false;
  type Spec = {
    label: string;
    unit: string;
    index: 1 | 2 | 3 | 6;
    min: number;
    max: number;
    ticks: number[];
    color: string;
    /** 'none': el panel Pes/PL del modelo, sólo líneas. */
    fill: 'pressure' | 'flow' | 'volume' | 'none';
  };
  const specs: Spec[] = single
    ? [
        {
          label: 'Pva',
          unit: 'cmH₂O',
          index: 1,
          min: range.minPressure,
          max: range.pressure,
          ticks: [0, range.pressure / 2, range.pressure],
          color: MON_CSS.texto,
          fill: 'pressure',
        },
      ]
    : [
        {
          label: 'Pva',
          unit: 'cmH₂O',
          index: 1,
          min: range.minPressure,
          max: range.pressure,
          // Con suelo negativo hace falta su marca, como en el volumen: la excursión se ve pero también se mide.
          ticks:
            range.minPressure < -range.pressure * 0.05
              ? [range.minPressure, 0, range.pressure / 2, range.pressure]
              : [0, range.pressure / 2, range.pressure],
          color: MON_CSS.texto,
          fill: 'pressure',
        },
        {
          label: 'Flujo',
          unit: 'L/min',
          index: 2,
          min: -range.flow,
          max: range.flow,
          ticks: [-range.flow, 0, range.flow],
          color: MON_CSS.texto,
          fill: 'flow',
        },
        {
          label: 'Volumen',
          unit: 'mL',
          index: 3,
          min: range.minVolume,
          max: range.volume,
          // Con suelo negativo hace falta su marca: si no, la excursión bajo la línea de base se ve pero no se mide.
          ticks: range.minVolume < -range.volume * 0.15 ? [range.minVolume, 0, range.volume] : [0, range.volume / 2, range.volume],
          color: MON_CSS.texto,
          fill: 'volume',
        },
      ];
  if (options.pesPl && !single) {
    const esc = pesPlBounds(points);
    specs.push({
      label: 'Pes · PL',
      unit: 'cmH₂O',
      index: 6,
      min: esc.min,
      max: esc.max,
      ticks: [esc.min, 0, esc.max],
      color: PLOT_TEXT_COLORS.pes,
      fill: 'none',
    });
  }
  const left = WAVE_MARGIN.left,
    right = WAVE_MARGIN.right,
    plotW = w - left - right,
    rowH = h / specs.length;
  const xfn = (t: number): number => left + (style === 'sweep' ? (((t % win) + win) % win) / win : (t - (end - win)) / win) * plotW;
  let mesetaDibujada: WaveLayout['meseta'] = null;
  let rotulosPva: LabelBox[] = [];
  specs.forEach((sp, i) => {
    // Lo que ya tiene sitio antes de colocar las marcas: el título, la leyenda y Pmáx.
    const fijos: LabelBox[] = [];
    /** Lo que se escribe en la franja del título, fuera del recorte de la curva. */
    const franja: (() => void)[] = [];
    const ytop = i * rowH + 21,
      ybottom = (i + 1) * rowH - (i === specs.length - 1 ? 13 : 7),
      ph = ybottom - ytop;
    const yf = (v: number): number => ybottom - ((v - sp.min) / (sp.max - sp.min)) * ph;
    // Rótulo blanco en negrita y unidad gris, como en las capturas del manual; rejilla discreta y línea de cero clara.
    if (sp.fill === 'none') {
      // Cada rótulo en el color de su traza; «simulada» dice que no es del equipo.
      text(ctx, 'Pes', left + 1, i * rowH + 16, 'sm', PLOT_TEXT_COLORS.pes, 'left', '700');
      text(ctx, 'PL', left + 31, i * rowH + 16, 'sm', PLOT_TEXT_COLORS.pl, 'left', '700');
      // Con la pared más distensible que el sistema el motor no publica la PL (NaN): el rótulo dice por qué falta.
      const fuera = points.some((p) => p[7] !== undefined && !Number.isFinite(p[7]));
      text(
        ctx,
        fuera ? 'simuladas · modelo · pared fuera del modelo' : 'simuladas · modelo',
        left + 54,
        i * rowH + 16,
        '2xs',
        PLOT_TEXT_COLORS.tickCurvas,
        'left',
      );
    } else text(ctx, sp.label, left + 1, i * rowH + 16, 'sm', MON_CSS.texto, 'left', '700');
    const mide = (rotulo: string, peso = 'normal', paso: PasoTipo = '2xs'): number => {
      ctx.font = `${peso} ${MON_FS[paso]}px Arial,sans-serif`;
      return ctx.measureText(rotulo).width;
    };
    const yTitulo = i * rowH + 16;
    // La lectura del punto tocado, cuando es larga, llega a la unidad y ya la dice.
    if (i > 0 || (options.cinta ?? 0) < w - right - mide(sp.unit) - 2)
      text(ctx, sp.unit, w - right, yTitulo, '2xs', PLOT_TEXT_COLORS.tickCurvas, 'right');
    let finTitulo = left + 1 + mide(sp.label, '700', 'sm');
    if (sp.fill !== 'none' && options.scaleRaised?.includes(sp.fill)) {
      text(ctx, 'escala ↑', finTitulo + 6, yTitulo, '2xs', PLOT_TEXT_COLORS.lectura);
      finTitulo += 6 + mide('escala ↑');
    }
    const anchoLeyenda = mide('Antes') + 7 + mide('Después');
    let leyendaDentro = false;
    const escribirLeyenda = (x0: number, y: number): void => {
      fijos.push({ x0, x1: x0 + anchoLeyenda, y, texto: 'Antes · Después' });
      franja.push(() => {
        text(ctx, 'Antes', x0, y, '2xs', PLOT_TEXT_COLORS.antes);
        text(ctx, 'Después', x0 + anchoLeyenda, y, '2xs', sp.color, 'right');
      });
    };
    if (i === 0) {
      // La cinta («Curvas congeladas», la lectura del punto tocado) ocupa la franja a la derecha del título.
      finTitulo = Math.max(finTitulo, options.cinta ?? 0);
      const xUnidad = w - right - mide(sp.unit);
      fijos.push({ x0: left, x1: finTitulo, y: yTitulo }, { x0: xUnidad, x1: w - right, y: yTitulo });
      if (ref && refShift !== null) {
        // «Antes · Después», en la franja del título: dentro del panel la curva la tacha.
        const x0 = xUnidad - 12 - anchoLeyenda;
        leyendaDentro = x0 <= finTitulo + 4;
        if (!leyendaDentro) escribirLeyenda(x0, yTitulo);
      }
    }
    for (let k = 0; k <= 6; k++) line(ctx, left + (k * plotW) / 6, ytop, left + (k * plotW) / 6, ybottom, MON.rejilla, 0.65);
    // De arriba abajo: con el panel bajo (teléfono con Pes/PL), «−5» se montaba con «0»; baja lo justo para leerse.
    let anterior = -Infinity;
    for (const val of [...sp.ticks].reverse()) {
      const y = yf(val);
      line(ctx, left, y, w - right, y, val === 0 ? MON.cero : MON.rejillaSuave, val === 0 ? 1 : 0.6);
      anterior = Math.max(y + 3, anterior + MON_FS.xs - 1);
      text(ctx, String(val), left - 7, anterior, 'xs', PLOT_TEXT_COLORS.tickCurvas, 'right');
    }
    line(ctx, left, ytop, left, ybottom, MON.marco);
    line(ctx, w - right, ytop, w - right, ybottom, MON.marco);
    line(ctx, left, ybottom, w - right, ybottom, MON.marco);
    /** Tramos de la traza del canal `idx`: se cortan al volver el barrido y, en el volumen, al cambiar de respiración. */
    const trazos = (idx: 1 | 2 | 3 | 6 | 7): { x: number; y: number }[][] => {
      const out: { x: number; y: number }[][] = [];
      let segment: { x: number; y: number }[] = [];
      let prevX = -1,
        prevId: number | null = null;
      for (const p of points) {
        const x = xfn(p[0]);
        const v = p[idx];
        if (x < left - 0.5 || x > w - right + 0.5 || v === undefined) continue;
        // Un valor no finito (NaN: el canal del modelo apagado con la pared fuera del modelo) corta la traza: no se
        // une a través del hueco.
        if (!Number.isFinite(v)) {
          if (segment.length) out.push(segment);
          segment = [];
          continue;
        }
        if (segment.length && (x < prevX - plotW * 0.5 || (idx === 3 && prevId !== p[5]))) {
          out.push(segment);
          segment = [];
        }
        segment.push({ x, y: yf(v) });
        prevX = x;
        prevId = p[5];
      }
      if (segment.length) out.push(segment);
      return out;
    };
    const segments = trazos(sp.index);
    // El panel Pes/PL lleva dos trazas: la esofágica (la principal) y la transpulmonar.
    const segmentsPl = sp.fill === 'none' ? trazos(7) : [];
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, ytop, plotW, ph);
    ctx.clip();
    const hueco = style === 'sweep' && !options.frozen ? xfn(end) : null;
    if (sp.index === 1 && options.aids !== false) {
      // Referencias del panel de presión: PEEP programada y techo Pmáx (P: legibilidad de la curva).
      ctx.save();
      ctx.setLineDash([4, 4]);
      if (peep > 0) {
        line(ctx, left, yf(peep), w - right, yf(peep), AYUDA.peepLinea, 0.9);
      }
      if (typeof options.pmax === 'number' && Number.isFinite(options.pmax) && options.pmax > sp.min && options.pmax < sp.max) {
        line(ctx, left, yf(options.pmax), w - right, yf(options.pmax), AYUDA.pmaxLinea, 0.9);
        // 3 px sobre la línea: con 2, a la escala de «Curvas grandes», el rótulo la tocaba. Pegada al techo del panel, debajo.
        const yLinea = yf(options.pmax),
          y = yLinea - 3 - MON_FS['2xs'] < ytop ? yLinea + 2 + MON_FS['2xs'] : yLinea - 3;
        const caja = { x0: w - right - 2 - mide('Pmáx'), x1: w - right - 2, y, texto: 'Pmáx' };
        fijos.push(caja);
        if (!pisaHueco(caja.x0, caja.x1, hueco)) text(ctx, 'Pmáx', caja.x0, y, '2xs', PLOT_TEXT_COLORS.marcaPpico);
      }
      ctx.restore();
      // Cada disparo detectado por el sensor queda marcado en el borde inferior; no distingue esfuerzo de autodisparo por fuga.
      for (const t of options.triggerDetectionsS ?? []) {
        if (t < end - win || t > end) continue;
        const x = xfn(t);
        if (x < left || x > w - right) continue;
        ctx.fillStyle = AYUDA.peep;
        ctx.beginPath();
        ctx.moveTo(x, ybottom - 1);
        ctx.lineTo(x - 3.5, ybottom - 7);
        ctx.lineTo(x + 3.5, ybottom - 7);
        ctx.closePath();
        ctx.fill();
      }
    }
    const gradient = ctx.createLinearGradient(0, ytop, 0, ybottom);
    // Rellenos de fábrica del equipo en las capturas del manual SW10: presión amarilla que se aclara hacia la base (como
    // en la foto P1), flujo verde y volumen blanco que se apaga hacia la base. El equipo deja cambiarlos (URM 23-6).
    if (sp.fill === 'pressure') {
      gradient.addColorStop(0, MON.presion[0]);
      gradient.addColorStop(0.45, MON.presion[1]);
      gradient.addColorStop(1, MON.presion[2]);
    } else if (sp.fill === 'flow') {
      gradient.addColorStop(0, MON.flujo[0]);
      gradient.addColorStop(0.5, MON.flujo[1]);
      gradient.addColorStop(1, MON.flujo[0]);
    } else {
      gradient.addColorStop(0, MON.volumen[0]);
      gradient.addColorStop(1, MON.volumen[1]);
    }
    // El panel del modelo va sin relleno: dos líneas que no se confunden con las curvas del equipo.
    for (const seg of sp.fill === 'none' ? [] : segments) {
      if (seg.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(seg[0]!.x, yf(0));
      for (const p of seg) ctx.lineTo(p.x, p.y);
      ctx.lineTo(seg[seg.length - 1]!.x, yf(0));
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();
    }
    // Respiración de referencia: atenuada, sobre el relleno y bajo el trazo de la curva actual, como el fantasma de
    // los monitores. Se compara de forma, no de fase — si el ciclo actual cambió de duración la referencia no se
    // estira, y esa diferencia es justo lo que se quiere ver.
    if (ref && refShift !== null && sp.fill !== 'none') {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = AYUDA.referenciaCurva;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      let refStarted = false,
        refPrevX = 0;
      for (const p of ref) {
        const x = xfn(p[0] + refShift);
        if (x < left - 0.5 || x > w - right + 0.5) continue;
        const y = yf(p[sp.index] as number);
        if (!refStarted || x < refPrevX - plotW * 0.5) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        refStarted = true;
        refPrevX = x;
      }
      ctx.stroke();
      ctx.restore();
    }
    for (const [lista, color] of [
      [segments, sp.color],
      [segmentsPl, PLOT_TEXT_COLORS.pl],
    ] as const)
      for (const seg of lista) {
        if (seg.length < 2) continue;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        seg.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
      }
    const velar = (x0: number, x1: number, y: number, pie?: number): void => {
      const c = cajaVelo(segments, x0, x1, y, pie);
      if (!c) return;
      ctx.fillStyle = alfa(MON_CSS.pantalla, 'b3');
      ctx.fillRect(c.x, c.y, c.w, c.h);
    };
    const escritos: LabelBox[] = [];
    const punto = (x: number, y: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 2.8, 0, Math.PI * 2);
      ctx.fill();
    };
    const rotular = (s: string, x: number, y: number, color: string, pie?: number): void => {
      const x1 = x + mide(s);
      escritos.push({ x0: x, x1, y, texto: s });
      if (y < ytop) franja.push(() => text(ctx, s, x, y, '2xs', color));
      else if (!pisaHueco(x, x1, hueco)) {
        velar(x, x1, y, pie);
        text(ctx, s, x, y, '2xs', color);
      }
    };
    // Primero lo que se lee (lecturas y presiones) y después las fases: si no caben todos, falta «Inicio» y no el hallazgo.
    const enOrden = (options.markers ?? [])
      // Con FR 15 una de cada tres respiraciones empieza justo al volver el barrido, y el redondeo del reloj (11,999…) la
      // llevaba al otro borde: el inicio abre la pasada nueva y el fin cierra la anterior.
      .map((marca) => ({ marca, x: xfn(marca.t + (marca.kind === 'end' ? -1e-6 : 1e-6)) }))
      .filter(({ marca, x }) => marca.t >= end - win && marca.t <= end && x >= left && x <= w - right)
      .sort((a, b) => PRIORIDAD_ROTULO[a.marca.kind] - PRIORIDAD_ROTULO[b.marca.kind]);
    const alto = MON_FS['2xs'],
      linea = alto + 3;
    /** Los puntos de Ppico y Pplat están donde están: ningún nombre los tapa. */
    const puntos = new Map(
      enOrden
        .filter(({ marca }) => ['pplat', 'peeptot', 'ppeak'].includes(marca.kind))
        .map(({ marca, x }) => [marca, cajaPunto(x, yf(marca.value ?? sp.min))]),
    );
    // El barrido no cuenta para el sitio: al pasar por encima, el nombre saltaría.
    const estorbos = (arriba = ytop): Estorbos => ({
      escritos: [...puntos.values(), ...escritos, ...fijos],
      segments,
      x0: left,
      x1: w - right - 2,
      ytop: arriba,
      ybottom: ybottom - 3,
      alto,
    });
    const m = i === 0 && sp.index === 1 ? options.meseta : null;
    const conMeseta =
      !!m &&
      m.tOclusion >= end - win &&
      m.tFin <= end &&
      xfn(m.tOclusion) >= left &&
      xfn(m.tFin) <= w - right &&
      xfn(m.tOclusion) < xfn(m.tFin);
    /** El sitio natural de los corchetes de la meseta, con `ancho` px para sus rótulos: lo que se escribe antes lo deja libre si puede. */
    const columnaPrevista = (ancho: number): LabelBox[] => {
      if (!m || !conMeseta) return [];
      const x0 = xfn(m.tFin) + 6;
      return [{ x0, x1: x0 + ancho, y: yf(m.peep) + 3, alto: yf(m.peep) - yf(m.ppico) + 6 }];
    };
    // Con la cinta en la franja del título, «Antes · Después» baja al panel, donde no tape nada.
    if (leyendaDentro) {
      const sitios = [0, 1, 2].flatMap((k) =>
        [w - right - 4 - anchoLeyenda, w - right - 40 - anchoLeyenda, left + (plotW - anchoLeyenda) / 2, left + 4].map((x0) => ({
          x0,
          x1: x0 + anchoLeyenda,
          y: ytop + 11 + k * linea,
        })),
      );
      const sitio =
        elegirSitio(sitios, { ...estorbos(), escritos: [...estorbos().escritos, ...columnaPrevista(8 + mide('R·Q 10.0', '700'))] }) ??
        elegirSitio(sitios, estorbos());
      if (sitio) escribirLeyenda(sitio.x0, sitio.y);
    }
    // Los cambios de modo y de paciente reservan su sitio antes que nada: arriba del panel, a la derecha de su línea o a su
    // izquierda, o una línea más abajo. Se escriben después del hueco del barrido, que si no taparía el rótulo justo al cambiar.
    const cambios = [
      ...(options.modeChanges ?? []).map((c) => ({ ...c, trazo: AYUDA.cambioModo, grosor: 1.4, color: PLOT_TEXT_COLORS.cambioModo })),
      // Más discreta que la del modo; su respiración puede quedar recortada contra el eje.
      ...(options.patientChanges ?? []).map((t) => ({
        t,
        label: 'cambio de paciente',
        trazo: AYUDA.marca,
        grosor: 0.8,
        color: PLOT_TEXT_COLORS.anotacion,
      })),
    ]
      .map((c) => ({ ...c, x: xfn(c.t), sitio: null as LabelBox | null }))
      .filter(({ t, x }) => options.aids !== false && t >= end - win && t <= end && x >= left && x <= w - right);
    if (i === 0)
      for (const c of cambios) {
        const ancho = mide(c.label);
        c.sitio = elegirSitio(
          [ytop + 10, ytop + 10 + linea].flatMap((y) =>
            [c.x + 3, c.x - 3 - ancho].map((x0) => ({ x0, x1: x0 + ancho, y, texto: c.label })),
          ),
          estorbos(),
        );
        if (c.sitio) escritos.push(c.sitio);
      }
    // Las presiones tienen el sitio atado a su punto: van antes que las lecturas, que caben en varias líneas.
    if (i === 0) {
      const presiones = enOrden
        .filter(({ marca }) => puntos.has(marca))
        .map((p) => ({ ...p, y: yf(p.marca.value ?? sp.min), ancho: mide(p.marca.label) }));
      const repartir = (extra: LabelBox[]): (LabelBox | null)[] =>
        repartirPresiones(presiones, { ...estorbos(), escritos: [...escritos, ...fijos, ...extra] });
      const escribe = (r: (LabelBox | null)[]): number => r.filter((b) => b !== null).length;
      const todos = repartir([]),
        aparte = conMeseta ? repartir(columnaPrevista(0)) : todos;
      const sitios = escribe(aparte) < escribe(todos) ? todos : aparte;
      for (const [k, { marca, x, y }] of presiones.entries()) {
        const color = marca.kind === 'ppeak' ? PLOT_TEXT_COLORS.marcaPpico : PLOT_TEXT_COLORS.marcaPplat;
        punto(x, y, color);
        if (sitios[k]) rotular(marca.label, sitios[k].x0, sitios[k].y, color);
      }
    }
    if (i === 0) {
      // Las lecturas en vivo, en la franja del título, donde no hay curva, o en la primera línea limpia del panel: a la derecha de
      // su punto o a su izquierda. Si hay dos distintas, cada una empieza por su línea: compartiéndola, una dejaba a la otra sin
      // nombre. El barrido no cuenta para nadie: al pasar por encima, el nombre saltaría.
      const lecturas = enOrden.filter(({ marca }) => marca.kind === 'lectura');
      const nombradas = new Set<string>();
      const titulos = [...new Set(lecturas.map(({ marca }) => marca.label))].sort();
      const lineas = ph < 90 ? [-1, 0, 1] : [-1, 0, 1, 2];
      const ponerPunto = (x: number, y: number, visible = true): void => {
        if (y < ytop) franja.push(() => punto(x, y - 3, PLOT_TEXT_COLORS.lectura));
        else if (visible) punto(x, y - 3, PLOT_TEXT_COLORS.lectura);
        escritos.push(cajaPunto(x, y - 3));
      };
      const nombrar = ({ marca, x }: (typeof lecturas)[number], cruzando: boolean): boolean => {
        const ancho = mide(marca.label);
        const sitio = elegirSitio(
          // La única de su clase, donde sea.
          [...new Set([lineas[titulos.indexOf(marca.label) % 3]!, ...lineas, ...(cruzando ? [2, 3] : [])])].flatMap((k) =>
            [x + 5, x - 5 - ancho].map((a) => ({
              a,
              // Con su punto, que en el borde del panel sale recortado: por eso no se queda sin nombre.
              x0: a < x ? a : Math.max(left, x - 3),
              x1: a < x ? Math.min(w - right - 2, x + 3) : a + ancho,
              y: k < 0 ? yTitulo : ytop + 10 + k * linea,
            })),
          ),
          estorbos(i * rowH),
          cruzando,
        );
        if (!sitio) return false;
        const { a, y } = sitio;
        // Dentro del panel, el punto y su nombre se callan a la vez al pasar el barrido: solo, parecería una medida de presión.
        ponerPunto(x, y, !pisaHueco(a, a + ancho, hueco));
        rotular(marca.label, a, y, PLOT_TEXT_COLORS.lectura);
        nombradas.add(marca.label);
        return true;
      };
      // La que no cabe limpia deja a lo sumo su punto si su nombre ya está escrito; si no, se escribe una vez, en la más reciente.
      for (const l of lecturas.filter((candidata) => !nombrar(candidata, false)).reverse()) {
        if (!nombradas.has(l.marca.label) && nombrar(l, true)) continue;
        // Sólo arriba y fuera de la curva: más abajo se leía como una medida de presión.
        const x = Math.min(Math.max(l.x, left + 1), w - right - 3);
        const sitio = elegirSitio(
          [yTitulo, ytop + 10].map((y) => ({ x0: x - 1, x1: x + 1, y })),
          estorbos(i * rowH),
          false,
        );
        if (sitio) ponerPunto(l.x, sitio.y);
      }
    }
    // «PEEP», sobre el relleno (en amarillo sobre amarillo no se leía) y en el extremo derecho de su línea, encima o debajo; si la
    // traza lo tacha o hay otro rótulo, en otro punto de la línea, que es larga.
    const escribirPeep = (): void => {
      if (i !== 0 || options.aids === false || peep <= 0) return;
      const x0 = w - right - 2 - mide('PEEP'),
        y = yf(peep) - 2,
        // Con la PEEP pegada al suelo del panel, el rótulo se apoya en él.
        bajo = Math.min(y + linea, ybottom - 3);
      // En trazado continuo la curva pasa por debajo: se queda donde estaba mientras siga limpio, o saltaría de lado a lado.
      const previo = style === 'scroll' ? partePeep.get(canvas) : undefined;
      const partes = [0, 1, 0.25, 0.5, 0.75];
      const sitio = elegirSitio(
        (previo === undefined ? partes : [previo, ...partes]).flatMap((parte) => {
          const x = x0 + parte * (left + 2 - x0),
            x1 = x + mide('PEEP');
          const alzado = (traceSpan(segments, x - 2, x1 + 2)?.[0] ?? y) - 3;
          return [y, ...(bajo > y + alto ? [bajo] : []), ...(alzado > y - 12 ? [alzado] : [])].map((yy) => ({ x0: x, x1, y: yy, parte }));
        }),
        estorbos(),
      );
      if (sitio) {
        partePeep.set(canvas, sitio.parte);
        rotular('PEEP', sitio.x0, sitio.y, PLOT_TEXT_COLORS.lineaPeep, 0);
      }
    };
    // Con la meseta anotada, «PEEP» y las fases se escriben después de colocarla: si no caben, ceden ellas.
    if (!conMeseta) escribirPeep();
    const fases: LabelBox[] = [];
    for (const { marca: marker, x } of enOrden) {
      const ancho = mide(marker.label);
      if (marker.kind === 'start' || marker.kind === 'cycle' || marker.kind === 'end') {
        ctx.save();
        ctx.setLineDash([2, 4]);
        line(ctx, x, ytop, x, ybottom, marker.kind === 'cycle' ? AYUDA.ciclado : AYUDA.marca, 0.8);
        ctx.restore();
        if (i === 0) {
          const labelY = marker.kind === 'start' ? ytop + 10 : marker.kind === 'cycle' ? ybottom - 18 : Math.min(ybottom - 5, yf(0) - 5);
          // «Fin esp.» va a la izquierda de su línea, dentro de la espiración que termina; las demás, a la derecha. Donde la traza
          // cruza su banda —en SC-09 la PEEP queda justo a la altura de «Ciclado»—, encima o debajo de ella.
          const lados = [x + 3, x - 3 - ancho];
          const sitio = elegirSitio(
            (marker.kind === 'end' ? lados.reverse() : lados).flatMap((x0) => {
              const span = traceSpan(segments, x0 - 1, x0 + ancho + 1);
              return [labelY, ...(span ? [span[0] - 3, span[1] + alto + 2] : [])].map((y) => ({
                x0,
                x1: x0 + ancho,
                y,
                texto: marker.label,
              }));
            }),
            { ...estorbos(), escritos: [...estorbos().escritos, ...fases] },
            false,
          );
          if (!sitio) continue;
          if (!conMeseta) rotular(marker.label, sitio.x0, sitio.y, PLOT_TEXT_COLORS.anotacion);
          else if (!pisaHueco(sitio.x0, sitio.x1, hueco)) fases.push(sitio);
        }
      }
    }
    if (style === 'sweep' && !options.frozen) {
      const cursor = xfn(end);
      ctx.fillStyle = MON.barrido;
      ctx.fillRect(cursor, ytop, HUECO_BARRIDO + 1, ph);
      line(ctx, cursor, ytop, cursor, ybottom, MON.cursorBarrido, 0.8);
    } else if (style === 'sweep') {
      // Congeladas en barrido: a la izquierda de esta línea está la pasada nueva y a la derecha la anterior. Sin marca,
      // el salto de la señal en la unión se lee como un defecto de la curva.
      const union = xfn(end);
      ctx.save();
      ctx.setLineDash([3, 3]);
      line(ctx, union, ytop, union, ybottom, AYUDA.union, 0.9);
      ctx.restore();
    }
    // Cambio de modo o de paciente: línea continua en los tres paneles y su nombre arriba.
    for (const { x, trazo, grosor, color, sitio } of cambios) {
      line(ctx, x, ytop, x, ybottom, trazo, grosor);
      if (!sitio) continue;
      velar(sitio.x0, sitio.x1, sitio.y);
      text(ctx, sitio.texto!, sitio.x0, sitio.y, '2xs', color);
    }
    // Meseta anotada: ve los cambios, las presiones y las lecturas ya escritos; «PEEP», las fases y las letras de los cursores van tras ella.
    if (m && conMeseta)
      mesetaDibujada = dibujarMeseta(
        ctx,
        m,
        { xfn, yf, left, right: w - right, ytop, ybottom },
        [...puntos.values(), ...escritos, ...fijos],
        fases,
        segments,
        (c) => {
          escritos.push(c.columna, ...[c.rq, c.dp, c.peep].filter((b) => b !== null));
          escribirPeep();
          for (const f of fases)
            if (!pisaAlguno(escritos, f.x0, f.x1, f.y, MON_FS.xs)) rotular(f.texto!, f.x0, f.y, PLOT_TEXT_COLORS.anotacion);
        },
      );
    // Los cursores y su letra, que cabe en cualquier punto de su línea: elige sitio la última.
    for (const [letra, t, color, trazo] of [
      ['A', options.cursorTime, MON_CSS.texto, AYUDA.cursor],
      ['B', options.cursorTimeB, PLOT_TEXT_COLORS.marcaPplat, alfa(PLOT_TEXT_COLORS.marcaPplat, 'd0')],
    ] as const) {
      if (typeof t !== 'number' || !Number.isFinite(t)) continue;
      const x = xfn(t),
        ancho = mide(letra, '600');
      line(ctx, x, ytop, x, ybottom, trazo, 0.8);
      if (i !== 0) continue;
      const cajas = Array.from({ length: Math.floor((ph - 3) / linea) }, (_, k) => ytop + 11 + k * linea).flatMap((y) =>
        [x + 3, x - 3 - ancho].map((x0): LabelBox => ({ x0, x1: x0 + ancho, y, texto: letra })),
      );
      // Tampoco sobre la línea del otro cursor, que parecería la suya.
      const otro = letra === 'A' ? options.cursorTimeB : options.cursorTime;
      const ajena =
        typeof otro === 'number' && Number.isFinite(otro) ? [{ x0: xfn(otro) + 2, x1: xfn(otro) - 2, y: ybottom, alto: ph }] : [];
      const caja = elegirSitio(cajas, { ...estorbos(), escritos: [...estorbos().escritos, ...ajena] });
      if (!caja) continue;
      text(ctx, letra, caja.x0, caja.y, '2xs', color, 'left', '600');
      escritos.push(caja);
    }
    if (i === 0) rotulosPva = [...escritos, ...fijos].filter((b) => b.texto !== undefined);
    ctx.restore();
    for (const escribir of franja) escribir();
    if (i === specs.length - 1)
      timeAxisLabels(style, end, win, 6).forEach((val, k) =>
        text(
          ctx,
          format(val, 0) + ' s',
          left + (k * plotW) / 6,
          h - 1,
          'xs',
          PLOT_TEXT_COLORS.ejeTiempo,
          k === 6 ? 'right' : k === 0 ? 'left' : 'center',
        ),
      );
  });
  return { left, right, plotW, win, meseta: mesetaDibujada, rotulos: rotulosPva };
}
