import type { ProcedureResult } from '../domain/types';
import { formatNumber as format } from '../domain/units';
import { alfa, AYUDA, MON, MON_CSS, MON_FS, PLOT_TEXT_COLORS } from './monitorPalette';
import { context, line, nice, text } from './canvas';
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
  lectura: 0,
  pplat: 1,
  peeptot: 1,
  ppeak: 2,
  cycle: 3,
  start: 4,
  end: 5,
};
/** Ancho del hueco que el barrido abre por delante de la traza (px del lienzo). */
const HUECO_BARRIDO = 8;

/**
 * ¿Toca un rótulo el hueco del barrido, que está en `cursor` (null si no lo hay)? El hueco borra lo que pisa y el rótulo se
 * leería cortado («in esp.»): se escribe entero cuando la traza ya lo ha dejado atrás.
 */
export const pisaHueco = (x0: number, x1: number, cursor: number | null): boolean =>
  cursor !== null && x0 < cursor + HUECO_BARRIDO + 2 && x1 > cursor - 2;

/** Caja de un rótulo ya escrito sobre la curva: extremos en x y línea base; `texto`, para las pruebas. */
export interface LabelBox {
  x0: number;
  x1: number;
  y: number;
  texto?: string;
}

/** ¿Pisa un rótulo de alto `height` con línea base `y`, entre x0 y x1, alguno de los ya escritos? (4 px de aire). */
function pisaAlguno(taken: LabelBox[], x0: number, x1: number, y: number, height: number): boolean {
  return taken.some((b) => x0 < b.x1 + 4 && x1 > b.x0 - 4 && Math.abs(y - b.y) < height + 2);
}

/**
 * Línea base de la leyenda «Antes · Después» de la curva de referencia. Su sitio es arriba a la izquierda y los demás
 * rótulos se lo dejan; si uno no cabe en otro (una lectura con todas sus líneas ocupadas), baja ella una línea, y otra,
 * hasta `lineas`, como la meseta anotada busca un sitio libre. Si no lo hay, se queda arriba.
 */
export function leyendaBaseline(
  taken: LabelBox[],
  x0: number,
  x1: number,
  preferred: number,
  linea: number,
  height: number,
  lineas = 3,
): number {
  for (let k = 0; k <= lineas; k++) if (!pisaAlguno(taken, x0, x1, preferred + k * linea, height)) return preferred + k * linea;
  return preferred;
}

/**
 * Línea base de un rótulo de marca (Ppico, Pplat) que no pise los ya escritos: el sitio preferido es encima
 * del punto; si ahí choca —en una oclusión Ppico cae justo en «Inicio», los dos arriba del todo—, va debajo del punto.
 */
export function labelBaseline(taken: LabelBox[], x0: number, x1: number, preferred: number, below: number, height: number): number {
  const choca = (y: number): boolean => pisaAlguno(taken, x0, x1, y, height);
  return choca(preferred) && !choca(below) ? below : preferred;
}

/**
 * Línea (0, 1, 2…) en que se escribe una lectura en vivo: la primera que no pisa otro rótulo ni cruza la traza; si todas la
 * cruzan, la primera sin otro rótulo encima. Su punto baja con ella: separados no se sabía de cuál era cada nombre.
 */
export function lineaLectura(
  taken: LabelBox[],
  segments: { x: number; y: number }[][],
  x0: number,
  x1: number,
  base: number,
  linea: number,
  height: number,
  lineas = 4,
): number {
  let libre = -1;
  for (let k = 0; k < lineas; k++) {
    const y = base + k * linea;
    if (pisaAlguno(taken, x0, x1, y, height)) continue;
    if (cajaVelo(segments, x0, x1, y)) return k;
    if (libre < 0) libre = k;
  }
  return Math.max(0, libre);
}

/** Alto que ocupa la traza (en píxeles del lienzo) entre x0 y x1, o null si allí no pasa: cuenta todo tramo que lo cruce. */
export function traceSpan(segments: { x: number; y: number }[][], x0: number, x1: number): [number, number] | null {
  let lo = Infinity,
    hi = -Infinity;
  for (const seg of segments)
    for (let k = 0; k < seg.length; k++) {
      const p = seg[k]!,
        q = seg[k + 1] ?? p;
      if (Math.max(p.x, q.x) < x0 || Math.min(p.x, q.x) > x1) continue;
      lo = Math.min(lo, p.y, q.y);
      hi = Math.max(hi, p.y, q.y);
    }
  return lo <= hi ? [lo, hi] : null;
}

/**
 * Caja del velo de un rótulo pequeño, o null si la traza pasa por ella: un texto claro sobre el relleno de la curva no se
 * lee, pero la curva manda y nada la tapa. `pie`: cuánto baja de la línea base (0 si el rótulo se apoya en una línea).
 */
export function cajaVelo(
  segments: { x: number; y: number }[][],
  x0: number,
  x1: number,
  y: number,
  pie = 3,
): { x: number; y: number; w: number; h: number } | null {
  const caja = { x: x0 - 2, y: y - MON_FS['2xs'] + 1, w: x1 - x0 + 4, h: MON_FS['2xs'] - 1 + pie };
  const span = traceSpan(segments, caja.x, caja.x + caja.w);
  // Media anchura del trazo (1,8 px) de margen.
  return span && span[0] < caja.y + caja.h + 1 && span[1] > caja.y - 1 ? null : caja;
}

/**
 * Línea base de un rótulo de fase («Inicio», «Ciclado», «Fin esp.») que no tache la traza. Si la traza cruza su banda —en
 * SC-09 la PEEP queda justo a la altura de «Ciclado»—, el rótulo sube por encima de ella, sobre el fondo; si no cabe, baja
 * por debajo; si tampoco, se queda donde estaba.
 */
export function phaseBaseline(span: [number, number] | null, preferred: number, height: number, ytop: number, ybottom: number): number {
  const tacha = (y: number): boolean => !!span && span[0] < y + 2 && span[1] > y - height;
  if (!span || !tacha(preferred)) return preferred;
  const encima = span[0] - 3,
    debajo = span[1] + height + 2;
  if (encima >= ytop + height && !tacha(encima)) return encima;
  if (debajo <= ybottom - 1 && !tacha(debajo)) return debajo;
  return preferred;
}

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

/** Rótulos de la meseta anotada: los dos corchetes y la marca de la PEEP. */
export function rotulosMeseta(m: MesetaAnotada): { rq: string; dp: string; peep: string } {
  return {
    rq: `R·Q = Ppico − Pplat = ${format(m.rq, 1)}`,
    dp: `ΔP = Pplat − PEEP = ${format(m.dp, 1)}`,
    peep: `${m.peepRotulo} ${format(m.peep, 1)}`,
  };
}

/** Geometría de la meseta en el panel de presión, en píxeles del lienzo. */
export interface GeometriaMeseta {
  xInicio: number;
  xOclusion: number;
  xFin: number;
  yPico: number;
  yPlat: number;
  yPeep: number;
  /** Anchos de los rótulos rq, dp y peep. */
  anchos: { rq: number; dp: number; peep: number };
  /** Alto de una línea de texto. */
  alto: number;
  /** Límites del área de trazado. */
  x0: number;
  x1: number;
  ytop: number;
  ybottom: number;
}

/** Dónde van los corchetes: su columna, el lado de sus rótulos y la caja de cada rótulo. */
export interface ColocacionMeseta {
  xCorchete: number;
  lado: 'derecha' | 'izquierda';
  rq: LabelBox;
  dp: LabelBox;
  peep: LabelBox;
  /** Choques que no se pudieron evitar (0 en la colocación buena). */
  choques: number;
}

/**
 * Regla de colocación de los corchetes. Se prueban tres columnas, en este orden: justo después de la meseta con los
 * rótulos a la derecha (el hueco de la espiración); al final de la meseta con los rótulos a la izquierda, encima y
 * debajo de la meseta; y antes del inicio de la respiración, con los rótulos a la izquierda. En cada una, cada rótulo
 * va a media altura de su corchete y, si pisa un rótulo ya escrito («Inicio», «Antes», «Después», «Ppico», la marca de
 * un modo o del cambio de paciente), la traza o el borde, se desplaza una o dos líneas. Gana la primera columna sin
 * choques; si ninguna lo logra, la de menos choques.
 */
export function colocarMeseta(
  g: GeometriaMeseta,
  ocupados: readonly LabelBox[],
  traza: (x0: number, x1: number) => [number, number] | null = () => null,
): ColocacionMeseta {
  const paso = g.alto + 3;
  const pisa = (a: LabelBox, b: LabelBox): boolean => a.x0 < b.x1 + 4 && a.x1 > b.x0 - 4 && Math.abs(a.y - b.y) < g.alto + 2;
  const choques = (c: LabelBox, propios: LabelBox[]): number => {
    let n = 0;
    if (c.x0 < g.x0 + 1 || c.x1 > g.x1 - 1 || c.y - g.alto < g.ytop || c.y > g.ybottom - 1) n++;
    n += [...ocupados, ...propios].filter((b) => pisa(c, b)).length;
    const span = traza(c.x0, c.x1);
    if (span && span[0] < c.y + 1 && span[1] > c.y - g.alto - 1) n++;
    return n;
  };
  const candidatas: { xCorchete: number; lado: 'derecha' | 'izquierda' }[] = [
    { xCorchete: g.xFin + 6, lado: 'derecha' },
    { xCorchete: g.xFin - 3, lado: 'izquierda' },
    { xCorchete: g.xInicio - 6, lado: 'izquierda' },
  ];
  let mejor: ColocacionMeseta | null = null;
  for (const c of candidatas) {
    const caja = (ancho: number, y: number): LabelBox =>
      c.lado === 'derecha'
        ? { x0: c.xCorchete + 8, x1: c.xCorchete + 8 + ancho, y }
        : { x0: c.xCorchete - 7 - ancho, x1: c.xCorchete - 7, y };
    // A media altura de cada corchete; si los dos tramos son cortos y los rótulos se tocarían, se separan.
    let yRq = (g.yPico + g.yPlat) / 2 + g.alto / 2 - 1,
      yDp = (g.yPlat + g.yPeep) / 2 + g.alto / 2 - 1;
    if (yDp - yRq < paso) {
      const medio = (yRq + yDp) / 2;
      yRq = medio - paso / 2;
      yDp = medio + paso / 2;
    }
    const colocados: LabelBox[] = [];
    let total = 0;
    const poner = (ancho: number, y: number, desplazamientos: number[]): LabelBox => {
      let elegido = caja(ancho, y),
        menor = Infinity;
      for (const d of desplazamientos) {
        const cand = caja(ancho, y + d);
        const n = choques(cand, colocados);
        if (n < menor) {
          menor = n;
          elegido = cand;
        }
        if (n === 0) break;
      }
      total += menor;
      colocados.push(elegido);
      return elegido;
    };
    const rq = poner(g.anchos.rq, yRq, [0, -paso, paso, -2 * paso]);
    const dp = poner(g.anchos.dp, yDp, [0, paso, -paso, 2 * paso]);
    // La marca de la PEEP, justo bajo su nivel; si no cabe, encima.
    const peep = poner(g.anchos.peep, g.yPeep + g.alto + 2, [0, -(g.alto + 5), paso]);
    const r: ColocacionMeseta = { xCorchete: c.xCorchete, lado: c.lado, rq, dp, peep, choques: total };
    if (total === 0) return r;
    if (!mejor || total < mejor.choques) mejor = r;
  }
  return mejor as ColocacionMeseta;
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
  const breathPoints = points.filter((p) => p[0] >= start && p[0] <= end);
  const ppeakPoint = breathPoints.reduce<Point | null>((best, p) => (!best || p[1] > best[1] ? p : best), null);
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
  /** Rótulos escritos sobre la Pva (marcas, cambios, leyenda, PEEP, Pmáx): las pruebas comprueban que no se pisan. */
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
 * una caja del fondo para que se lean encima de la traza o del relleno. Devuelve lo que se puede pulsar.
 */
function dibujarMeseta(
  ctx: CanvasRenderingContext2D,
  m: MesetaAnotada,
  p: PanelPresion,
  ocupados: LabelBox[],
  segments: { x: number; y: number }[][],
): { cajas: CajaLienzo[]; colocacion: ColocacionMeseta } {
  const rot = rotulosMeseta(m);
  ctx.font = `normal ${MON_FS.xs}px Arial,sans-serif`;
  const ancho = (s: string): number => ctx.measureText(s).width;
  const g: GeometriaMeseta = {
    xInicio: p.xfn(m.tInicio),
    xOclusion: p.xfn(m.tOclusion),
    xFin: p.xfn(m.tFin),
    yPico: p.yf(m.ppico),
    yPlat: p.yf(m.pplat),
    yPeep: p.yf(m.peep),
    anchos: { rq: ancho(rot.rq), dp: ancho(rot.dp), peep: ancho(rot.peep) },
    alto: MON_FS.xs,
    x0: p.left,
    x1: p.right,
    ytop: p.ytop,
    ybottom: p.ybottom,
  };
  const c = colocarMeseta(g, ocupados, (x0, x1) => traceSpan(segments, x0, x1));
  const xc = c.xCorchete,
    // Los brazos del corchete miran hacia la meseta cuando sus rótulos van a la derecha, y al revés.
    brazo = c.lado === 'derecha' ? -5 : 5;
  // Guías finas de los niveles hasta la columna: Ppico desde su punto, la PEEP desde el final de la meseta.
  ctx.save();
  ctx.setLineDash([2, 3]);
  line(ctx, Math.min(g.xOclusion, xc), g.yPico, Math.max(g.xOclusion, xc), g.yPico, alfa(PLOT_TEXT_COLORS.mesetaResistiva, 'b0'), 0.9);
  line(ctx, Math.min(g.xFin, xc), g.yPlat, Math.max(g.xFin, xc), g.yPlat, alfa(PLOT_TEXT_COLORS.mesetaElastica, 'b0'), 0.9);
  line(ctx, Math.min(g.xFin, xc), g.yPeep, Math.max(g.xFin, xc), g.yPeep, alfa(PLOT_TEXT_COLORS.mesetaPeep, 'b0'), 0.9);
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
  rotulo(rot.rq, c.rq, PLOT_TEXT_COLORS.mesetaResistiva, '700');
  rotulo(rot.dp, c.dp, PLOT_TEXT_COLORS.mesetaElastica, '700');
  rotulo(rot.peep, c.peep, PLOT_TEXT_COLORS.mesetaPeep);
  const cajaRotulo = (b: LabelBox): CajaLienzo => ({ x0: b.x0 - 2, y0: b.y - g.alto - 1, x1: b.x1 + 2, y1: b.y + 4 });
  return {
    cajas: [
      // Los dos corchetes, con un margen para poder acertarles con el dedo.
      { x0: xc - 7, y0: g.yPico - 3, x1: xc + 7, y1: g.yPeep + 3 },
      cajaRotulo(c.rq),
      cajaRotulo(c.dp),
    ],
    colocacion: c,
  };
}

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
    // Rótulos fijos del panel que no entran en `escritos` (no mueven las marcas de siempre), pero que la meseta anotada
    // tampoco debe pisar: «Antes · Después», PEEP y Pmáx.
    const fijos: LabelBox[] = [];
    let leyenda: string | null = null;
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
    text(ctx, sp.unit, w - right, i * rowH + 16, '2xs', PLOT_TEXT_COLORS.tickCurvas, 'right');
    if (sp.fill !== 'none' && options.scaleRaised?.includes(sp.fill)) {
      ctx.font = `700 ${MON_FS.sm}px Arial,sans-serif`;
      text(ctx, 'escala ↑', left + 1 + ctx.measureText(sp.label).width + 6, i * rowH + 16, '2xs', PLOT_TEXT_COLORS.lectura);
    }
    for (let k = 0; k <= 6; k++) line(ctx, left + (k * plotW) / 6, ytop, left + (k * plotW) / 6, ybottom, MON.rejilla, 0.65);
    for (const val of sp.ticks) {
      const y = yf(val);
      line(ctx, left, y, w - right, y, val === 0 ? MON.cero : MON.rejillaSuave, val === 0 ? 1 : 0.6);
      text(ctx, String(val), left - 7, y + 3, 'xs', PLOT_TEXT_COLORS.tickCurvas, 'right');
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
    if (sp.index === 1 && options.aids !== false) {
      // Referencias del panel de presión: PEEP programada y techo Pmáx (P: legibilidad de la curva).
      ctx.save();
      ctx.setLineDash([4, 4]);
      if (peep > 0) {
        line(ctx, left, yf(peep), w - right, yf(peep), AYUDA.peepLinea, 0.9);
        ctx.font = `normal ${MON_FS['2xs']}px Arial,sans-serif`;
        fijos.push({ x0: w - right - 2 - ctx.measureText('PEEP').width, x1: w - right - 2, y: yf(peep) - 2, texto: 'PEEP' });
      }
      if (typeof options.pmax === 'number' && Number.isFinite(options.pmax) && options.pmax > sp.min && options.pmax < sp.max) {
        line(ctx, left, yf(options.pmax), w - right, yf(options.pmax), AYUDA.pmaxLinea, 0.9);
        // 3 px sobre la línea: con 2, a la escala de «Curvas grandes», el rótulo la tocaba.
        text(ctx, 'Pmáx', w - right - 2, yf(options.pmax) - 3, '2xs', PLOT_TEXT_COLORS.marcaPpico, 'right');
        fijos.push({ x0: w - right - 2 - ctx.measureText('Pmáx').width, x1: w - right - 2, y: yf(options.pmax) - 3, texto: 'Pmáx' });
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
      // La leyenda «Antes · Después» se escribe al final, cuando ya se sabe dónde están las marcas.
      if (i === 0) leyenda = sp.color;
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
    // «PEEP» se escribe sobre el relleno, no debajo: en amarillo sobre amarillo no se leía.
    const rotuloPeep = fijos.find((f) => f.texto === 'PEEP');
    if (i === 0 && rotuloPeep) {
      // Si la espiración llega un poco por encima de la PEEP, la traza cruzaría el rótulo: pasa al otro lado de su línea.
      const debajo = rotuloPeep.y + MON_FS['2xs'] + 3;
      if (
        !cajaVelo(segments, rotuloPeep.x0, rotuloPeep.x1, rotuloPeep.y, 0) &&
        debajo < ybottom - 2 &&
        cajaVelo(segments, rotuloPeep.x0, rotuloPeep.x1, debajo, 1)
      )
        rotuloPeep.y = debajo;
      velar(rotuloPeep.x0, rotuloPeep.x1, rotuloPeep.y, 0);
      text(ctx, 'PEEP', rotuloPeep.x0, rotuloPeep.y, '2xs', PLOT_TEXT_COLORS.lineaPeep);
    }
    const escritos: LabelBox[] = [];
    const hueco = style === 'sweep' && !options.frozen ? xfn(end) : null;
    const rotular = (s: string, x: number, y: number, color: string): void => {
      ctx.font = `normal ${MON_FS['2xs']}px Arial,sans-serif`;
      const x1 = x + ctx.measureText(s).width;
      if (pisaHueco(x, x1, hueco)) return;
      velar(x, x1, y);
      text(ctx, s, x, y, '2xs', color);
      escritos.push({ x0: x, x1, y, texto: s });
    };
    // «Antes · Después» se escribe al final, pero su esquina ya está pedida: si cediera ella, saltaría en cada pasada del barrido.
    const sitioLeyenda: LabelBox[] = leyenda ? [{ x0: left + 5, x1: left + 90, y: ytop + 11 }] : [];
    // Primero lo que se lee (lecturas y presiones) y después las fases: si no caben todos, falta «Inicio» y no el hallazgo.
    const enOrden = (options.markers ?? [])
      .filter((m) => m.t >= end - win && m.t <= end)
      .sort((a, b) => PRIORIDAD_ROTULO[a.kind] - PRIORIDAD_ROTULO[b.kind]);
    for (const marker of enOrden) {
      // Con FR 15 una de cada tres respiraciones empieza justo al volver el barrido, y el redondeo del reloj (11,999…) la
      // llevaba al otro borde: el inicio abre la pasada nueva y el fin cierra la anterior.
      const x = xfn(marker.t + (marker.kind === 'end' ? -1e-6 : 1e-6));
      if (x < left || x > w - right) continue;
      ctx.font = `normal ${MON_FS['2xs']}px Arial,sans-serif`;
      const ancho = ctx.measureText(marker.label).width;
      if (marker.kind === 'start' || marker.kind === 'cycle' || marker.kind === 'end') {
        ctx.save();
        ctx.setLineDash([2, 4]);
        line(ctx, x, ytop, x, ybottom, marker.kind === 'cycle' ? AYUDA.ciclado : AYUDA.marca, 0.8);
        ctx.restore();
        if (i === 0) {
          const labelY = marker.kind === 'start' ? ytop + 10 : marker.kind === 'cycle' ? ybottom - 18 : Math.min(ybottom - 5, yf(0) - 5);
          // «Fin esp.» va a la izquierda de su línea, dentro de la espiración que termina; las demás, a la derecha si caben.
          const aLaIzquierda = marker.kind === 'end' ? x - 3 - ancho >= left : x + 3 + ancho > w - right - 2;
          const x0 = aLaIzquierda ? x - 3 - ancho : x + 3;
          const y = phaseBaseline(traceSpan(segments, x0, x0 + ancho), labelY, MON_FS['2xs'], ytop, ybottom);
          if (!pisaAlguno([...escritos, ...fijos, ...sitioLeyenda], x0, x0 + ancho, y, MON_FS['2xs']))
            rotular(marker.label, x0, y, PLOT_TEXT_COLORS.anotacion);
        }
      } else if (i === 0) {
        const value = marker.value ?? sp.min;
        const markerColor =
          marker.kind === 'pplat' || marker.kind === 'peeptot'
            ? PLOT_TEXT_COLORS.marcaPplat
            : marker.kind === 'ppeak'
              ? PLOT_TEXT_COLORS.marcaPpico
              : PLOT_TEXT_COLORS.lectura;
        // El rótulo va a la derecha de su marca; si ahí no cabe, a la izquierda (como el del cambio de modo).
        const x0 = x + 5 + ancho <= w - right - 2 ? x + 5 : x - 5 - ancho;
        let y: number, base: number;
        if (marker.kind === 'lectura') {
          // Arriba del panel, en la primera línea sin otro rótulo: tampoco pisa «Antes · Después» ni «Pmáx».
          const linea = MON_FS['2xs'] + 3,
            primera = ytop + 10;
          base =
            primera +
            linea *
              lineaLectura(
                [...escritos, ...fijos, ...sitioLeyenda],
                segments,
                Math.min(x - 3, x0),
                Math.max(x + 3, x0 + ancho),
                primera,
                linea,
                MON_FS['2xs'],
              );
          y = base - 3;
        } else {
          y = yf(value);
          base = labelBaseline(
            [...escritos, ...sitioLeyenda],
            x0,
            x0 + ancho,
            Math.max(ytop + 10, y - 4),
            Math.min(ybottom - 3, y + 13),
            MON_FS['2xs'],
          );
        }
        ctx.fillStyle = markerColor;
        ctx.beginPath();
        ctx.arc(x, y, 2.8, 0, Math.PI * 2);
        ctx.fill();
        rotular(marker.label, x0, base, markerColor);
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
    // Cambio de modo: línea continua en los tres paneles y el nombre del modo nuevo arriba, a su derecha (a la izquierda
    // si no cabe). Se dibuja después del hueco del barrido para que el rótulo no quede tapado justo al cambiar.
    if (options.aids !== false)
      for (const cambio of options.modeChanges ?? []) {
        if (cambio.t < end - win || cambio.t > end) continue;
        const x = xfn(cambio.t);
        if (x < left || x > w - right) continue;
        line(ctx, x, ytop, x, ybottom, AYUDA.cambioModo, 1.4);
        if (i !== 0) continue;
        ctx.font = `normal ${MON_FS['2xs']}px Arial,sans-serif`;
        const ancho = ctx.measureText(cambio.label).width;
        const x0 = x + 3 + ancho <= w - right - 2 ? x + 3 : x - 3 - ancho;
        const base = labelBaseline([...escritos, ...sitioLeyenda], x0, x0 + ancho, ytop + 10, ytop + 10 + MON_FS['2xs'] + 3, MON_FS['2xs']);
        rotular(cambio.label, x0, base, PLOT_TEXT_COLORS.cambioModo);
      }
    // Cambio de paciente: línea fina, más discreta que la del modo; su respiración puede quedar recortada contra el eje.
    if (options.aids !== false)
      for (const t of options.patientChanges ?? []) {
        if (t < end - win || t > end) continue;
        const x = xfn(t);
        if (x < left || x > w - right) continue;
        line(ctx, x, ytop, x, ybottom, AYUDA.marca, 0.8);
        if (i !== 0) continue;
        const rotulo = 'cambio de paciente';
        ctx.font = `normal ${MON_FS['2xs']}px Arial,sans-serif`;
        const ancho = ctx.measureText(rotulo).width;
        const x0 = x + 3 + ancho <= w - right - 2 ? x + 3 : x - 3 - ancho;
        const base = labelBaseline([...escritos, ...sitioLeyenda], x0, x0 + ancho, ytop + 10, ytop + 10 + MON_FS['2xs'] + 3, MON_FS['2xs']);
        rotular(rotulo, x0, base, PLOT_TEXT_COLORS.anotacion);
      }
    if (leyenda) {
      ctx.font = `normal ${MON_FS['2xs']}px Arial,sans-serif`;
      const x1 = left + 44 + ctx.measureText('Después').width;
      const base = leyendaBaseline([...escritos, ...fijos], left + 5, x1, ytop + 11, MON_FS['2xs'] + 3, MON_FS['2xs']);
      text(ctx, 'Antes', left + 5, base, '2xs', PLOT_TEXT_COLORS.antes);
      text(ctx, 'Después', left + 44, base, '2xs', leyenda);
      fijos.push({ x0: left + 5, x1, y: base, texto: 'Antes · Después' });
    }
    // Meseta anotada: va la última, para que su regla de colocación vea todos los rótulos ya escritos.
    if (i === 0 && sp.index === 1 && options.meseta) {
      const m = options.meseta;
      const visible =
        m.tOclusion >= end - win && m.tFin <= end && xfn(m.tOclusion) >= left && xfn(m.tFin) <= w - right && xfn(m.tOclusion) < xfn(m.tFin);
      if (visible)
        mesetaDibujada = dibujarMeseta(ctx, m, { xfn, yf, left, right: w - right, ytop, ybottom }, [...escritos, ...fijos], segments);
    }
    if (i === 0) rotulosPva = [...escritos, ...fijos];
    if (typeof options.cursorTime === 'number' && Number.isFinite(options.cursorTime)) {
      const x = xfn(options.cursorTime);
      line(ctx, x, ytop, x, ybottom, AYUDA.cursor, 0.8);
      if (i === 0) text(ctx, 'A', x + 3, ytop + 11, '2xs', MON_CSS.texto, 'left', '600');
    }
    if (typeof options.cursorTimeB === 'number' && Number.isFinite(options.cursorTimeB)) {
      const x = xfn(options.cursorTimeB);
      line(ctx, x, ytop, x, ybottom, alfa(PLOT_TEXT_COLORS.marcaPplat, 'd0'), 0.8);
      if (i === 0) text(ctx, 'B', x + 3, ytop + 11, '2xs', PLOT_TEXT_COLORS.marcaPplat, 'left', '600');
    }
    ctx.restore();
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
