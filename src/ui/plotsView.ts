/**
 * Curvas, bucles, tendencias y manómetro. Dueño de la traza (`points`), de la congelación con historia y cursor de
 * medición, del ciclo de referencia, de la escala de dibujo con histéresis y del planificador de dibujo
 * (requestAnimationFrame sólo dibuja cuando algo cambió).
 */
import type { EngineFrame } from '../engine/simulator';
import type { SessionEvent, VentMode } from '../domain/types';
import { formatNumber as f } from '../domain/units';
import {
  appendSamples,
  canvasLogicalHeight,
  canvasLogicalWidth,
  setCanvasLogicalSize,
  cursorTimeAt,
  cyclePoints,
  drawGauge,
  drawLoop,
  drawMuscle,
  drawMuscleLoop,
  drawTrends,
  drawWave,
  expandBounds,
  getBounds,
  cursorMeasurements,
  mesetaAnotada,
  nearestSample,
  signalExtent,
  stableBounds,
  sweepCut,
  visiblePoints,
  waveMarkers,
  WAVE_MARGIN,
  type Bounds,
  type CajaLienzo,
  type LabelBox,
  type MesetaAnotada,
  type ModeChangeMark,
  type PanelCurva,
  type Point,
  type ScaleState,
  type WaveBreath,
  type WaveMarker,
} from '../render/plots';
import { diagnosticoPendiente } from './caseEvaluation';
import type { AppContext } from './context';
import { LIENZO_EQUIPO } from './views';
import { $, element, icon, put } from './dom';
import {
  flujoAtrapado,
  HISTORIAL_LECTURA,
  lecturaAtrapamiento,
  lecturaFinEspiracion,
  lecturaSinEsfuerzo,
  lecturaSinNombre,
  peepMedida,
  lecturasDeLaLinea,
  lecturasDeRespiracion,
  type ContextoLectura,
  type Lectura,
  type LecturaKind,
} from './lecturaEnVivo';
import { clock } from './format';
import { fotoDeCifras, type CifrasAntes } from './cifrasAntes';
import { isMobile, MODE_LABEL } from './labels';

/**
 * Respiraciones completas para dar por asentado un cambio: el siguiente ya se compara con él. Varios toques seguidos
 * (PEEP 5 → 6 → 7) cuentan como uno solo y se comparan con lo que había antes del primero.
 */
const RESPIRACIONES_DE_UN_CAMBIO = 3;

/**
 * Cambios de modo que el equipo aplicó, leídos del registro: un ajuste aplicado cuyo `mode` difiere del vigente. El
 * motor aplica el modo al empezar la respiración siguiente, no al confirmar, y ése es el instante que se marca.
 * Confirmar el mismo modo (para salir del respaldo de CPAP/PS) no es un cambio.
 */
export function modeChangesFromEvents(
  events: readonly SessionEvent[],
  afterSeq: number,
  current: VentMode,
): { changes: { t: number; mode: VentMode }[]; lastSeq: number; mode: VentMode } {
  const changes: { t: number; mode: VentMode }[] = [];
  let lastSeq = afterSeq,
    mode = current;
  for (const e of events) {
    if (e.sequence <= afterSeq) continue;
    lastSeq = Math.max(lastSeq, e.sequence);
    if (e.kind !== 'setting') continue;
    const applied = (e.payload as { applied?: { mode?: unknown } } | null)?.applied;
    const next = applied?.mode;
    if (typeof next !== 'string' || !(next in MODE_LABEL) || next === mode) continue;
    mode = next as VentMode;
    changes.push({ t: e.simTimeMs / 1000, mode });
  }
  return { changes, lastSeq, mode };
}

/**
 * Cambios de paciente hechos por la persona (perfil, controles del panel, deshacer, restablecer, eventos súbitos),
 * leídos del registro: un evento `scenario` con `patient` cuyo actor no es el propio escenario. Las perturbaciones
 * programadas de un escenario (actor `scenario`) quedan fuera: son la lección, y su primera respiración tiene que poder
 * hacer crecer la escala como cualquier otra.
 */
export function patientChangesFromEvents(events: readonly SessionEvent[], afterSeq: number): { changes: number[]; lastSeq: number } {
  const changes: number[] = [];
  let lastSeq = afterSeq;
  for (const e of events) {
    if (e.sequence <= afterSeq) continue;
    lastSeq = Math.max(lastSeq, e.sequence);
    if (e.kind !== 'scenario' || e.actor === 'scenario') continue;
    const payload = e.payload as { patient?: unknown } | null;
    if (payload && typeof payload === 'object' && payload.patient) changes.push(e.simTimeMs / 1000);
  }
  return { changes, lastSeq };
}

/** Cambio de paciente con la respiración que estaba en curso en ese instante (null hasta que llegue su primera muestra). */
export interface PatientChange {
  t: number;
  breathId: number | null;
}

/**
 * Resuelve la respiración de transición de cada cambio: la que estaba en curso en el instante del cambio, que es la de
 * la primera muestra con t ≥ instante del cambio.
 */
export function resolveTransitionBreaths(changes: PatientChange[], points: readonly Point[]): void {
  for (const c of changes) {
    if (c.breathId !== null) continue;
    let k = points.length - 1;
    if (k < 0 || points[k]![0] < c.t) continue;
    while (k > 0 && points[k - 1]![0] >= c.t) k--;
    c.breathId = points[k]![5];
  }
}

/**
 * La traza sin las respiraciones de transición, para decidir la escala (se dibujan igual).
 *
 * El motor conserva el volumen absoluto al cambiar el paciente: el pulmón que estaba lleno con la compliance de antes
 * se vacía con la de ahora, y la respiración en curso en ese instante lleva un transitorio que no se repite. Con
 * «Restrictivo» aplicado al empezar la espiración, el flujo espiratorio de esa respiración llega a ≈ 109 L/min contra
 * 82 de las siguientes: el eje saltaba a ±160 y aplastaba la curva estable durante una ventana entera. Sólo esa
 * respiración —desde el instante del cambio hasta que termina— queda fuera; la siguiente ya es el paciente nuevo.
 */
export function withoutTransitionBreaths(points: Point[], changes: readonly PatientChange[]): Point[] {
  const resueltos = changes.filter((c) => c.breathId !== null);
  if (!resueltos.length) return points;
  return points.filter((p) => !resueltos.some((c) => p[5] === c.breathId && p[0] >= c.t));
}

/** Una respiración que acabó con aire atrapado: el flujo espiratorio que aún salía (L/min, negativo). */
export interface FinEspiracion {
  /** Fin de la respiración (s de simulación): donde va la marca. */
  t: number;
  flujoLpm: number;
}
/**
 * La práctica «Reconocer curvas» sobre las curvas. Mientras pregunta (`destacar` null) no hay lectura en vivo: ni la
 * línea bajo el equipo ni las marcas, que darían la respuesta. Al responder, sólo las marcas de lo que había, con su
 * nombre, aunque las ayudas sobre las curvas estén apagadas: son la retroalimentación.
 */
export interface PracticaCurvas {
  destacar: ReadonlySet<LecturaKind | 'atrapado'> | null;
}

export interface PlotsView {
  readonly points: Point[];
  /** Valor que muestra la columna de presión (con la amortiguación de presentación). */
  readonly gaugePaw: number | null;
  readonly frozen: boolean;
  readonly waveScaleMode: 'auto' | 'fixed';
  /** Ayudas sobre las curvas: curva previa, marcas de fase y de presión, líneas de PEEP/Pmáx y disparos. */
  readonly waveAids: boolean;
  /** Añade todas las muestras del cuadro a la traza y reinicia si el tiempo retrocedió. */
  ingest(prev: EngineFrame | null, fr: EngineFrame): void;
  /** Vacía la traza y el ciclo de referencia (escenario nuevo, sesión importada). */
  reset(): void;
  /** Vacía sólo la traza (fixture fotográfico). */
  clearPoints(): void;
  markDirty(): void;
  renderPlots(): void;
  toggleFreeze(): void;
  saveLoopReference(): void;
  clearLoopReference(): void;
  /** Guarda la última respiración completa como referencia dibujada atenuada bajo las curvas. */
  saveWaveReference(): void;
  /** Quita la referencia; no vuelve a fijarse sola al cambiar un ajuste o el paciente hasta que se pida otra vez. */
  clearWaveReference(): void;
  /** Instante de inicio de la respiración guardada como referencia (s), o null. */
  readonly waveRefAt: number | null;
  /** Escala de la última curva dibujada, los extremos de la señal que se ve y los paneles que avisan «escala ↑» (para las pruebas). */
  readonly waveScaleState: { bounds: Bounds; alcance: Bounds; avisos: PanelCurva[] } | null;
  /** Rótulos de las marcas de la lectura en vivo en la última curva dibujada (para las pruebas). */
  readonly lecturaLabels: string[];
  /** Lo que la lectura en vivo leyó en las últimas respiraciones, también con la práctica en curso (que no lo muestra). */
  readonly lecturasLeidas: { lecturas: readonly Lectura[]; finesEsp: readonly FinEspiracion[] };
  /** Práctica «Reconocer curvas»: sin lectura mientras pregunta, sólo la marca de lo que había al responder; null la apaga. */
  setPracticaCurvas(p: PracticaCurvas | null): void;
  /** Meseta anotada en la última curva dibujada (cifras y partes pulsables), o null (para las pruebas). */
  readonly mesetaPintada: { meseta: MesetaAnotada; cajas: CajaLienzo[] } | null;
  /** Rótulos escritos sobre la Pva en la última curva dibujada, con su caja (para las pruebas: no se pisan). */
  readonly rotulosPva: LabelBox[];
  setWaveWindow(s: number): void;
  setWaveStyle(style: 'sweep' | 'scroll'): void;
  setWaveScaleMode(mode: 'auto' | 'fixed'): void;
  setWaveAids(on: boolean): void;
  /** Curva Pes/PL del modelo (presión esofágica y transpulmonar simuladas): un cuarto panel, apagado por omisión. */
  readonly pesPl: boolean;
  setPesPl(on: boolean): void;
  /** Cifras del monitor cuando se fijó la curva «Antes», o null sin comparación o con las ayudas apagadas. */
  readonly cifrasAntes: CifrasAntes | null;
  /** Dibuja las curvas al tamaño de la pantalla del equipo mientras `usar` las lee (la captura PNG) y las devuelve al suyo. */
  conLienzoDelEquipo(usar: () => void): void;
  /** Deslizador de historia (0–1000) con las curvas congeladas. */
  slideHistory(value: number): void;
  /** Deslizadores A/B (0–1000) sobre la ventana congelada. */
  slideCursor(value: number, cursor: 'A' | 'B'): void;
  /** Arranca el bucle de animación y los oyentes de canvas. */
  start(): void;
}

export function createPlotsView(
  ctx: AppContext,
  deps: {
    teacherVisible: () => boolean;
    /** Lleva al Aula · Fundamentos en Presiones: lo pide pulsar un corchete de la meseta anotada. */
    abrirAulaPresiones?: () => void;
  },
): PlotsView {
  let points: Point[] = [];
  // Instantes de disparo detectado por el sensor (s de simulación): el marcador ámbar de la curva de presión.
  let triggerDetectionsS: number[] = [],
    frozenTriggerDetections: number[] = [],
    lastTriggerSeq = 0;
  let waveWindow = 12,
    waveAids = true,
    pesPl = false,
    waveStyle: 'sweep' | 'scroll' = 'sweep',
    waveScaleMode: 'auto' | 'fixed' = 'auto';
  let frozen = false,
    // La congeló un toque en pausa, no la persona con «Congelar curvas»: se suelta sola al reanudar.
    congeladaAlTocar = false,
    // Había un bloqueo en la ventana al congelar: la traza se veía en continuo y así se queda.
    bloqueoAlCongelar = false,
    frozenPoints: Point[] = [],
    freezeEnd = 0,
    reviewEnd = 0,
    cursorTime: number | null = null,
    cursorRatio: number | null = null,
    cursorTimeB: number | null = null,
    cursorRatioB: number | null = null,
    loopReference: Point[] | null = null,
    waveReference: Point[] | null = null,
    // El usuario quitó la comparación: no se vuelve a fijar sola hasta que la pida otra vez.
    waveRefDismissed = false,
    // La pidió él: se queda la suya. La que se fija sola se renueva con cada cambio (`RESPIRACIONES_DE_UN_CAMBIO`).
    waveRefPedida = false,
    cifrasAntes: CifrasAntes | null = null,
    respiracionesAlCambiar = 0,
    breaths: WaveBreath[] = [],
    markerCache: WaveMarker[] = [],
    markerCacheKey = '',
    mechanicsSignature = '';
  // Lectura en vivo: lo que pasó en cada respiración terminada (doble disparo, esfuerzo inefectivo…) y el estado de
  // atrapamiento que se lee en el flujo. Ayuda docente: se calcula aquí sobre lo publicado; en examen no se muestra.
  let lecturas: Lectura[] = [],
    flujoFinEsp: number | null = null,
    // Las respiraciones leídas que acabaron con aire atrapado, para marcarlo en la práctica.
    finesEsp: FinEspiracion[] = [],
    practica: PracticaCurvas | null = null,
    lecturaPintada = '',
    // Rótulos de las marcas de lectura de la última curva dibujada (para las pruebas).
    rotulosPintados: string[] = [];
  // La meseta anotada que se dibujó en el último cuadro, con sus partes pulsables en píxeles del lienzo.
  let mesetaPintada: { meseta: MesetaAnotada; cajas: CajaLienzo[] } | null = null;
  let rotulosPva: LabelBox[] = [];
  const resetLecturas = (): void => {
    lecturas = [];
    flujoFinEsp = null;
    finesEsp = [];
    renderLectura();
  };
  /** Un caso espera que el alumno nombre el problema: la lectura marca sin nombrar (`lecturaSinNombre`). */
  const sinNombre = (): boolean => diagnosticoPendiente(ctx.scenario.clinical, ctx.lesson.flags);
  const lecturaEncendida = (): boolean => waveAids && !practica && !ctx.examMode && !ctx.fixtureId;
  /** Por qué no respira en CPAP/PS, mientras dure, o null: la línea bajo el equipo y, en el teléfono, la cinta. */
  function sinEsfuerzo(): string | null {
    if (!ctx.frame || !lecturaEncendida() || sinNombre()) return null;
    return lecturaSinEsfuerzo(ctx.frame, ctx.simS() - (breaths.at(-1)?.endSimTimeMs ?? 0) / 1000);
  }
  /** La línea bajo el equipo: las lecturas recientes de la última respiración leída y, aparte, el atrapamiento mientras dure. */
  function renderLectura(): void {
    const caja = document.getElementById('live-reading');
    if (!caja) return;
    const anonimas = sinNombre();
    const recientes = lecturasDeLaLinea(lecturas, ctx.simS(), 2 * waveWindow).map((l) => (anonimas ? lecturaSinNombre(l) : l));
    const atrapado = anonimas ? lecturaFinEspiracion(flujoFinEsp) : lecturaAtrapamiento(flujoFinEsp, ctx.frame && peepMedida(ctx.frame));
    const quieto = sinEsfuerzo();
    const visible = lecturaEncendida() && (recientes.length > 0 || atrapado !== null || quieto !== null);
    const clave = visible
      ? `${recientes.map((l) => `${l.breathId}:${l.kind}:${l.titulo}`).join(',')}:${atrapado ?? ''}:${quieto ?? ''}`
      : '';
    if (clave === lecturaPintada) return;
    lecturaPintada = clave;
    caja.hidden = !visible;
    if (!visible) {
      caja.replaceChildren();
      return;
    }
    // Sin nombre, dos asincronías distintas dirían lo mismo: una línea basta.
    const lineas = new Map<string, HTMLElement>();
    if (quieto) lineas.set('quieto', element('p', '', element('b', '', 'Sin esfuerzo'), ` · ${quieto}`));
    for (const l of recientes)
      if (!lineas.has(`${l.titulo}|${l.porque}`))
        lineas.set(`${l.titulo}|${l.porque}`, element('p', '', element('b', '', l.titulo), ` · ${l.porque}`));
    if (atrapado)
      lineas.set('fin', element('p', '', element('b', '', anonimas ? 'Fin de la espiración' : 'Aire atrapado'), ` · ${atrapado}`));
    caja.replaceChildren(...lineas.values());
  }
  // Cambios de modo aplicados, con el modo vigente y el último evento leído; null hasta el primer cuadro de una sesión.
  let modeChanges: ModeChangeMark[] = [],
    modoVigente: VentMode | null = null,
    lastModeSeq = 0;
  const resetModeChanges = (): void => {
    modeChanges = [];
    modoVigente = null;
    lastModeSeq = 0;
  };
  // Cambios de paciente hechos por la persona, con su respiración de transición: no hace crecer la escala.
  let patientChanges: PatientChange[] = [],
    lastPatientSeq = 0;
  const resetPatientChanges = (): void => {
    patientChanges = [];
    lastPatientSeq = 0;
  };
  const fixedBounds: Record<'waves' | 'basic', Bounds | null> = { waves: null, basic: null };
  let dirty = true,
    lastPlot = 0,
    lastView = '';
  // Escala de dibujo por lienzo, con histéresis (`stableBounds`). Vive aquí y no en el renderizador para que éste siga
  // siendo una función de sus argumentos: quien fija el instante de una captura fija también su escala.
  const scales: Record<'waves' | 'basic', ScaleState | null> = { waves: null, basic: null };
  const resetScales = (): void => {
    scales.waves = null;
    scales.basic = null;
    avisoEscala = { pressure: -Infinity, flow: -Infinity, volume: -Infinity };
  };
  /**
   * Instante (s de simulación) en que cada eje congelado creció por última vez: su rótulo dice «escala ↑» durante
   * `AVISO_ESCALA_S`. En tiempo de simulación y no de pared, para que una captura en un instante fijo sea siempre la misma.
   */
  const AVISO_ESCALA_S = 1;
  let avisoEscala: Record<PanelCurva, number> = { pressure: -Infinity, flow: -Infinity, volume: -Infinity };
  let ultimaEscala: { bounds: Bounds; alcance: Bounds; avisos: PanelCurva[] } | null = null;
  const avisosVigentes = (end: number): PanelCurva[] =>
    (['pressure', 'flow', 'volume'] as const).filter((k) => end >= avisoEscala[k] && end - avisoEscala[k] < AVISO_ESCALA_S);
  // Amortiguación de presentación del manómetro (P): la apertura de la válvula espiratoria dura unas decenas de ms,
  // menos que el refresco de la pantalla, así que la columna se amortigua al bajar (0,07 s) para que la transición se
  // vea como un movimiento. Sólo afecta a la columna: curvas, métricas y alarmas usan la señal sin amortiguar.
  const GAUGE_FALL_TAU_S = 0.07;
  let gaugePaw: number | null = null,
    gaugeAt = 0,
    gaugeAnimating = false;

  function gaugeValue(target: number, live: boolean): number {
    const now = performance.now();
    const dt = Math.min(0.25, Math.max(0, (now - gaugeAt) / 1000));
    gaugeAt = now;
    if (gaugePaw === null || !live || target >= gaugePaw) gaugePaw = target;
    else gaugePaw += (1 - Math.exp(-dt / GAUGE_FALL_TAU_S)) * (target - gaugePaw);
    gaugeAnimating = Math.abs(target - gaugePaw) > 0.05;
    return gaugePaw;
  }

  function activeTrace(): { pts: Point[]; end: number } {
    return { pts: frozen ? frozenPoints : points, end: frozen ? reviewEnd : ctx.simS() };
  }
  /**
   * Al congelar se conserva el trazado elegido: congelar es capturar la imagen que se estaba mirando, y cambiarle la
   * geometría en ese instante la destruye. Sólo al recorrer la historia se dibuja en continuo: en barrido, arrastrar la
   * ventana hacía rotar la traza alrededor de la unión en vez de desplazarla, y el eje no podía decir qué tiempo se
   * estaba mirando. De vuelta al final de la historia, vuelve el trazado elegido.
   */
  const drawStyle = (): 'sweep' | 'scroll' =>
    (frozen ? bloqueoAlCongelar || reviewEnd < freezeEnd - 1e-9 : holdInWindow()) ? 'scroll' : waveStyle;
  /**
   * Un bloqueo se lee junto a la respiración que lo precede: en barrido, la unión de la pasada podía caer justo antes
   * de la meseta y borrar la inspiración previa, de modo que se veía la PEEP total sin la curva de la que sale. Mientras
   * un bloqueo empezado dentro de la ventana siga a la vista, la traza se dibuja en continuo.
   */
  function holdInWindow(): boolean {
    const proc = ctx.frame?.procedure;
    if (!proc) return false;
    const desdeMs = (ctx.simS() - waveWindow) * 1000;
    return [proc.current, proc.last.inspHold, proc.last.expHold].some(
      // Mientras espera el final de la espiración el bloqueo aún no tiene inicio: cuenta desde que se pidió.
      (h) => !!h && (h.kind === 'inspHold' || h.kind === 'expHold') && (h.startedAtMs ?? h.requestedAtMs) >= desdeMs,
    );
  }
  /** Rótulo «PEEPtot» sobre la meseta del último bloqueo espiratorio válido que sigue en la ventana. */
  function peepTotMarker(end: number): WaveMarker | null {
    const h = ctx.frame?.procedure.last.expHold;
    const value = h?.quality === 'valid' ? h.values.peepTot?.value : null;
    if (!h || typeof value !== 'number' || h.completedAtMs === null || h.completedAtMs < (end - waveWindow) * 1000) return null;
    return { kind: 'peeptot', t: h.completedAtMs / 1000 - 0.4, label: `PEEPtot ${f(value, 0)}`, value };
  }
  /** VT al que va la señal en volumen controlado: el vigente o, si ya se confirmó otro, el que entrará. null en presión. */
  function vtObjetivoMl(fr: EngineFrame): number | null {
    const modo = fr.pending?.mode ?? fr.settings.mode;
    if (modo !== 'AC_VC') return null;
    return Math.max(fr.settings.vt, fr.pending?.vt ?? 0) * 1000;
  }
  function waveBounds(canvas: 'waves' | 'basic', pts: Point[], end: number, peep: number, vtMl: number): Bounds {
    const visibles = withoutTransitionBreaths(visiblePoints(pts, end, waveWindow), patientChanges);
    // Con la respiración de referencia a la vista, los ejes se congelan: lo que se compara es la altura de la curva.
    const comparando = waveAids && waveReference !== null && !frozen && waveScaleMode === 'auto';
    const vtObjetivo = comparando && ctx.frame ? vtObjetivoMl(ctx.frame) : null;
    const measured = getBounds(visibles, peep, vtObjetivo ?? vtMl);
    const alcance = signalExtent(visibles);
    if (waveScaleMode === 'fixed') {
      fixedBounds[canvas] = fixedBounds[canvas] ? expandBounds(fixedBounds[canvas], measured) : (scales[canvas]?.bounds ?? measured);
      ultimaEscala = { bounds: fixedBounds[canvas], alcance, avisos: [] };
      return fixedBounds[canvas];
    }
    // Congelar no cambia la imagen: se queda la escala que tenía. Al recorrer la historia, la de lo que se ve, sin memoria.
    if (frozen) {
      const bounds = reviewEnd < freezeEnd - 1e-9 ? measured : (scales[canvas]?.bounds ?? measured);
      ultimaEscala = { bounds, alcance, avisos: [] };
      return bounds;
    }
    // Un VT confirmado que no cabe va a tocar el techo: el eje crece al confirmarlo, antes de que la curva se recorte.
    const techo = comparando ? { ...alcance, volume: Math.max(alcance.volume, vtObjetivo ?? -Infinity) } : null;
    const s = stableBounds(scales[canvas], measured, end, waveWindow, waveStyle, techo);
    scales[canvas] = s;
    for (const k of s.crecidos ?? []) avisoEscala[k] = end;
    ultimaEscala = { bounds: s.bounds, alcance, avisos: avisosVigentes(end) };
    return s.bounds;
  }
  /** Dibuja la vista abierta; `paraCaptura`, las curvas, sea cual sea. */
  function renderPlots(paraCaptura = false): void {
    const fr = ctx.frame;
    if (!fr) return;
    const view = paraCaptura ? 'waves' : ctx.view;
    if (!paraCaptura && view !== lastView) {
      // Al volver a una vista su escala guardada ya no describe lo que hay: se parte de lo visible.
      resetScales();
      lastView = view;
    }
    const { pts, end } = activeTrace();
    const peep = fr.settings.peep === 'off' ? 0 : fr.settings.peep,
      vtMl = fr.settings.vt * 1000;
    const style = drawStyle();
    // Con las ayudas, las curvas en barrido no mezclan dos modos: la pasada anterior al último cambio se oculta, con sus
    // marcas y sus disparos (los bucles no). Sin ayudas la curva queda como en el equipo, que no la oculta.
    const corte = style === 'sweep' && waveAids ? sweepCut(end, waveWindow, modeChanges.at(-1)?.t ?? null) : null;
    const ondas = corte === null ? pts : pts.filter((p) => p[0] >= corte);
    const disparos = (frozen ? frozenTriggerDetections : triggerDetectionsS).filter((t) => corte === null || t >= corte);
    const latestBreath = [...breaths].reverse().find((b) => b.endSimTimeMs <= end * 1000 + 1) ?? null;
    const lastHold = fr.procedure.last.inspHold;
    const pplat = lastHold?.quality === 'valid' ? lastHold.values.pplat?.value : null;
    const holdBreath =
      lastHold?.breathId && (lastHold.completedAtMs ?? 0) >= (end - waveWindow) * 1000
        ? (breaths.find((b) => b.breathId === lastHold.breathId) ?? null)
        : null;
    const annotatedBreath = holdBreath ?? latestBreath;
    const markerKey = `${annotatedBreath?.breathId ?? ''}:${lastHold?.procedureId ?? ''}:${typeof pplat === 'number' ? pplat : ''}`;
    if (markerKey !== markerCacheKey) {
      markerCacheKey = markerKey;
      markerCache = waveMarkers(
        ondas,
        annotatedBreath,
        lastHold && typeof pplat === 'number'
          ? {
              breathId: lastHold.breathId,
              startedAtMs: lastHold.startedAtMs,
              completedAtMs: lastHold.completedAtMs,
              pplat,
            }
          : null,
      );
    }
    const peepTot = peepTotMarker(end);
    const anonimas = sinNombre();
    const enVentana = (t: number): boolean => t >= end - waveWindow && t <= end;
    const destacar = practica?.destacar ?? null;
    const anotaciones: WaveMarker[] =
      ctx.examMode || (practica && !destacar)
        ? []
        : destacar
          ? [
              ...lecturas
                .filter((l) => destacar.has(l.kind) && enVentana(l.t))
                .map((l) => ({ kind: 'lectura' as const, t: l.t, label: l.titulo })),
              ...(destacar.has('atrapado')
                ? finesEsp.filter((x) => enVentana(x.t)).map((x) => ({ kind: 'lectura' as const, t: x.t, label: 'Aire atrapado' }))
                : []),
            ]
          : lecturas
              .filter((l) => enVentana(l.t))
              .map((l) => ({ kind: 'lectura', t: l.t, label: (anonimas ? lecturaSinNombre(l) : l).titulo }));
    // La marca de la práctica es la retroalimentación: se ve también con las ayudas apagadas.
    const conMarcas = waveAids || !!destacar;
    rotulosPintados = conMarcas ? anotaciones.map((m) => m.label) : [];
    // La línea bajo el equipo depende también de si el caso ya se respondió: se repinta con la curva (cuesta una comparación).
    renderLectura();
    syncFrozenChrome();
    // En examen, el nombre sin la cifra: «Ppico 20» sobre la curva respondía a la casilla que la tapa.
    const medidas = [...markerCache, ...(peepTot ? [peepTot] : [])].map((m) =>
      m.value !== undefined && ctx.examMode && (m.kind === 'peeptot' || ctx.examMasked(m.kind))
        ? { ...m, label: m.label.split(' ')[0]! }
        : m,
    );
    const markers = (waveAids ? [...medidas, ...anotaciones] : destacar ? anotaciones : []).filter((m) => corte === null || m.t >= corte);
    const cambiosVisibles = patientChanges.map((c) => c.t).filter((t) => corte === null || t >= corte);
    // La ecuación de movimiento sobre la meseta del último bloqueo inspiratorio válido: una ayuda, como la lectura en
    // vivo (fuera en examen, en la práctica y con las ayudas apagadas).
    const meseta = waveAids && !ctx.examMode && !practica ? mesetaAnotada(lastHold, holdBreath) : null;
    mesetaPintada = null;
    if (view === 'waves') {
      const trazado = drawWave($<HTMLCanvasElement>('#waves-canvas'), ondas, end, peep, vtMl, {
        window: waveWindow,
        style,
        frozen,
        cinta: paraCaptura ? null : finDeLaCinta('#waves-canvas'),
        cursorTime,
        cursorTimeB,
        markers,
        modeChanges,
        bounds: waveBounds('waves', ondas, end, peep, vtMl),
        scaleRaised: ultimaEscala?.avisos ?? [],
        patientChanges: cambiosVisibles,
        pmax: fr.settings.pmax,
        triggerDetectionsS: disparos,
        reference: waveAids ? waveReference : null,
        aids: waveAids,
        pesPl,
        meseta,
      });
      if (meseta && trazado.meseta) mesetaPintada = { meseta, cajas: trazado.meseta.cajas };
      rotulosPva = trazado.rotulos;
    } else if (view === 'basic')
      drawWave($<HTMLCanvasElement>('#basic-wave-canvas'), ondas, end, peep, vtMl, {
        window: waveWindow,
        style,
        frozen,
        cinta: finDeLaCinta('#basic-wave-canvas'),
        markers,
        modeChanges,
        bounds: waveBounds('basic', ondas, end, peep, vtMl),
        scaleRaised: ultimaEscala?.avisos ?? [],
        patientChanges: cambiosVisibles,
        pmax: fr.settings.pmax,
        triggerDetectionsS: disparos,
        reference: waveAids ? waveReference : null,
        aids: waveAids,
      });
    else if (view === 'loops') {
      drawLoop($<HTMLCanvasElement>('#pv-canvas'), pts, loopReference, peep, vtMl, 'pv', {
        vtMark: fr.settings.mode === 'AC_VC',
      });
      drawLoop($<HTMLCanvasElement>('#fv-canvas'), pts, loopReference, peep, vtMl, 'fv', {
        vtMark: fr.settings.mode === 'AC_VC',
      });
    } else if (view === 'trends')
      drawTrends(
        $<HTMLCanvasElement>('#trends-canvas'),
        fr.trends.map((t) => ({ t: t.tMs / 1000, ppeak: t.ppeak, peep: t.peepe, vte: t.vte * 1000, rr: t.rr })),
        ctx.simS(),
      );
    drawGauge($<HTMLCanvasElement>('#gauge-canvas'), {
      paw: gaugeValue(fr.live.paw, ctx.running && !frozen && fr.ventilation === 'ventilating'),
      pmax: fr.settings.pmax,
      ppeak: fr.metrics.ppeak?.value ?? fr.live.ppeakCurrent,
      peep,
      standby: fr.ventilation === 'standby',
      tapado: ctx.examMasked('vte'),
      vteMl: fr.metrics.vte?.value === null || fr.metrics.vte?.value === undefined ? null : fr.metrics.vte.value * 1000,
      fio2Pct: fr.metrics.fio2?.value === null || fr.metrics.fio2?.value === undefined ? null : fr.metrics.fio2.value * 100,
    });
    const muscleLoop = $<HTMLCanvasElement>('#muscle-loop-canvas');
    if (deps.teacherVisible() && muscleLoop.offsetParent !== null) {
      drawMuscle($<HTMLCanvasElement>('#muscle-canvas'), points, ctx.simS());
      drawMuscleLoop(muscleLoop, points);
    }
  }
  function tick(now: number): void {
    if (ctx.frame && !document.hidden && now - lastPlot > 32 && (dirty || gaugeAnimating)) {
      lastPlot = now;
      renderPlots();
      dirty = false;
    }
    requestAnimationFrame(tick);
  }
  /** Lo que marca el cursor A cuando está solo. Sin su instante: es el de la sesión, y el eje va de 0 a la ventana. */
  const lecturaDeUnPunto = (a: Point): string => `Pva ${f(a[1], 1)} cmH₂O · Flujo ${f(a[2], 1)} L/min · V ${f(a[3], 0)} mL`;
  function updateCursorReadout(): void {
    if (cursorTime === null) return;
    const a = nearestSample(frozenPoints, cursorTime) as Point;
    const parts = [
      cursorTimeB === null ? lecturaDeUnPunto(a) : `A · t ${f(a[0], 2)} s · Pva ${f(a[1], 1)} · Flujo ${f(a[2], 1)} · V ${f(a[3], 0)}`,
    ];
    if (cursorTimeB !== null) {
      const b = nearestSample(frozenPoints, cursorTimeB) as Point;
      const m = cursorMeasurements(a, b);
      parts.push(`B · t ${f(b[0], 2)} s · Pva ${f(b[1], 1)} · Flujo ${f(b[2], 1)} · V ${f(b[3], 0)}`);
      parts.push(`ΔP ${f(m.deltaP, 1)} cmH₂O · Ti/Δt ${f(m.deltaT, 2)} s · τesp ${m.tauExp === null ? '—' : f(m.tauExp, 2) + ' s'}`);
    }
    const lectura = parts.join('  |  ');
    put('#inspector-label', lectura);
    for (const id of ['#cursor-slider', '#cursor-b-slider']) document.querySelector(id)?.setAttribute('aria-valuetext', lectura);
    syncFrozenChrome();
  }
  function setCursorAt(ratio: number, cursor: 'A' | 'B' = 'A'): void {
    if (!frozen || !frozenPoints.length) return;
    const bounded = Math.max(0, Math.min(1, ratio));
    const time = cursorTimeAt(bounded, drawStyle(), reviewEnd, waveWindow);
    if (cursor === 'A') {
      cursorRatio = bounded;
      cursorTime = time;
    } else {
      cursorRatioB = bounded;
      cursorTimeB = time;
    }
    const slider = $<HTMLInputElement>(cursor === 'A' ? '#cursor-slider' : '#cursor-b-slider');
    slider.value = String(Math.round(bounded * 1000));
    updateCursorReadout();
    dirty = true;
  }
  function toggleFreeze(): void {
    bloqueoAlCongelar = !frozen && holdInWindow();
    congeladaAlTocar = false;
    frozen = !frozen;
    cursorTime = null;
    cursorRatio = null;
    cursorTimeB = null;
    cursorRatioB = null;
    const slider = $<HTMLInputElement>('#cursor-slider');
    const sliderB = $<HTMLInputElement>('#cursor-b-slider');
    slider.value = '350';
    sliderB.value = '650';
    slider.removeAttribute('aria-valuetext');
    sliderB.removeAttribute('aria-valuetext');
    if (frozen) {
      frozenPoints = points.map((x) => [...x] as Point);
      frozenTriggerDetections = [...triggerDetectionsS];
      freezeEnd = ctx.simS();
      reviewEnd = freezeEnd;
      ($('#history-slider') as HTMLInputElement).value = '1000';
      put('#inspector-label', 'Curvas congeladas tal como estaban; los números siguen en vivo. Mueve los cursores A y B para medir.');
      const latest = [...breaths].reverse().find((b) => b.endSimTimeMs <= freezeEnd * 1000 + 1);
      // La inversa de `cursorTimeAt`: con un bloqueo a la vista el barrido también se dibuja en continuo.
      const fraccion = (t: number): number =>
        drawStyle() === 'scroll'
          ? (t - (reviewEnd - waveWindow)) / waveWindow
          : (((t % waveWindow) + waveWindow) % waveWindow) / waveWindow;
      setCursorAt(latest ? fraccion(latest.startSimTimeMs / 1000) : 0.35, 'A');
      setCursorAt(latest ? fraccion(latest.startSimTimeMs / 1000 + latest.tInspS) : 0.65, 'B');
    } else frozenPoints = [];
    syncFrozenChrome();
    $('#freeze-button').innerHTML = icon(frozen ? 'play' : 'freeze') + `<span>${frozen ? 'Reanudar curvas' : 'Congelar curvas'}</span>`;
    $('#freeze-button').classList.toggle('active', frozen);
    $('#freeze-button').setAttribute('aria-pressed', String(frozen));
    $('#freeze-button').setAttribute('aria-label', frozen ? 'Reanudar curvas' : 'Congelar curvas');
    dirty = true;
  }
  /**
   * Lo que dice la cinta sobre las curvas, o null si no hace falta. Primero, que la curva congelada a propósito es vieja junto
   * a unos números que siguen en vivo. En el teléfono lleva además lo que se escribe bajo el equipo, que allí queda fuera de
   * la pantalla: la lectura del cursor tras tocar en pausa y por qué no respira.
   */
  function textoDeLaCinta(): string | null {
    if (!['waves', 'basic', 'loops'].includes(ctx.view)) return null;
    if (frozen && !congeladaAlTocar) return `Curvas congeladas · ${ctx.running ? 'La ventilación continúa' : 'Simulación en pausa'}`;
    const telefono = ctx.view === 'waves' && isMobile();
    if (frozen && telefono && cursorTime !== null) return lecturaDeUnPunto(nearestSample(frozenPoints, cursorTime) as Point);
    if (frozen) return 'Simulación en pausa';
    return telefono && sinEsfuerzo() ? 'Sin esfuerzo: el paciente no dispara' : null;
  }
  /** Cinta y cursores: la cinta en las vistas con trazo; los cursores, con las curvas congeladas, en Curvas y datos. */
  function syncFrozenChrome(): void {
    const texto = textoDeLaCinta();
    if (texto) put('#frozen-ribbon', texto);
    $('#frozen-ribbon').hidden = !texto;
    colocarCinta();
    $('#signal-inspector').hidden = !frozen || ctx.view !== 'waves';
  }
  /**
   * En el teléfono, con la página bajada, la cabecera fija taparía la cinta: baja lo justo para asomar bajo ella mientras
   * quede curva detrás. Más abajo está la columna de cifras, y ahí no la sigue.
   */
  function colocarCinta(): void {
    const cinta = $('#frozen-ribbon');
    const marco = cinta.hidden || !isMobile() ? null : (cinta.offsetParent as HTMLElement | null);
    const caja = marco?.getBoundingClientRect();
    const lienzo = marco?.querySelector('.device-view.active canvas:last-of-type')?.getBoundingClientRect();
    let arriba = '';
    if (marco && caja && lienzo) {
      const px = marco.offsetWidth / caja.width;
      const tapado = ($('.app-top').getBoundingClientRect().bottom - caja.top) * px;
      if (tapado > 0 && tapado < (lienzo.bottom - caja.top) * px - cinta.offsetHeight) arriba = `${tapado}px`;
    }
    cinta.style.top = arriba;
  }
  /** Hasta dónde llega la cinta, en píxeles lógicos del lienzo: los rótulos no se escriben detrás de ella. */
  function finDeLaCinta(lienzo: string): number | null {
    const cinta = $('#frozen-ribbon'),
      canvas = $<HTMLCanvasElement>(lienzo);
    const { left, width } = canvas.getBoundingClientRect();
    return cinta.hidden || !width ? null : ((cinta.getBoundingClientRect().right - left) / width) * canvasLogicalWidth(canvas);
  }
  /** Posición del puntero en píxeles lógicos del lienzo. */
  function enLienzo(e: MouseEvent): { x: number; y: number; w: number } {
    const canvas = e.currentTarget as HTMLCanvasElement;
    const rect = canvas.getBoundingClientRect();
    const w = canvasLogicalWidth(canvas) || 608,
      h = canvasLogicalHeight(canvas) || 491;
    return { x: ((e.clientX - rect.left) / rect.width) * w, y: ((e.clientY - rect.top) / rect.height) * h, w };
  }
  /** El puntero está sobre un corchete o un rótulo de la meseta anotada. */
  function sobreMeseta(e: MouseEvent): boolean {
    if (!mesetaPintada || !deps.abrirAulaPresiones) return false;
    const { x, y } = enLienzo(e);
    return mesetaPintada.cajas.some((c) => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1);
  }
  function onPointer(e: MouseEvent): void {
    // Pulsar un corchete lleva al Aula: no mueve el cursor A.
    if (sobreMeseta(e)) return;
    if (!frozen || !frozenPoints.length) return;
    const { x, w } = enLienzo(e);
    setCursorAt((x - WAVE_MARGIN.left) / (w - WAVE_MARGIN.left - WAVE_MARGIN.right));
  }
  function onClick(e: MouseEvent): void {
    if (sobreMeseta(e)) {
      deps.abrirAulaPresiones?.();
      return;
    }
    // En pausa, tocar la curva es querer leerla. «Reconocer curvas» pausa sola y pregunta por la forma: ahí no se mide. Al
    // soltar y no al apoyar: en el teléfono, arrastrar para desplazar la página también empieza sobre la curva.
    if (!frozen && !ctx.running && !practica && !ctx.fixtureId && points.length) {
      toggleFreeze();
      congeladaAlTocar = true;
      // Sólo el cursor A, en el punto tocado: B aparece al mover su deslizador.
      cursorTimeB = null;
      cursorRatioB = null;
      onPointer(e);
    }
    // En el teléfono la lectura va en la cinta: bajar hasta ella escondería la curva tocada.
    if (frozen && !isMobile()) traerLectura();
  }
  /** La lectura va bajo el equipo: si queda fuera de la ventana, la página baja lo justo para verla. */
  function traerLectura(): void {
    const falta = $('#inspector-label').getBoundingClientRect().bottom + 6 - window.innerHeight;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (falta > 0) window.scrollBy({ top: falta, behavior: quieto ? 'auto' : 'smooth' });
  }
  /** Sin ayudas el botón queda deshabilitado: su título dice cómo habilitarlo. */
  function waveRefTitle(): void {
    $<HTMLButtonElement>('#wave-ref-button').title = !waveAids
      ? 'Enciende las ayudas sobre las curvas para comparar'
      : waveReference
        ? 'Quita la respiración de referencia'
        : 'Superpone la última respiración completa para compararla con las siguientes';
  }
  /** La curva «Antes» y las cifras del mismo momento (`fr`): se leen juntas. */
  function setWaveReference(cyc: Point[], fr: EngineFrame): void {
    waveReference = cyc.map((x) => [...x] as Point);
    cifrasAntes = fotoDeCifras(fr);
    const btn = $<HTMLButtonElement>('#wave-ref-button');
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');
    btn.setAttribute('aria-label', 'Dejar de comparar la última respiración');
    (btn.querySelector('span') as HTMLElement).textContent = 'Dejar de comparar';
    waveRefTitle();
    dirty = true;
  }
  function olvidarReferencia(): void {
    waveReference = null;
    cifrasAntes = null;
    waveRefPedida = false;
    respiracionesAlCambiar = 0;
    const btn = $<HTMLButtonElement>('#wave-ref-button');
    btn.classList.remove('active');
    btn.setAttribute('aria-pressed', 'false');
    (btn.querySelector('span') as HTMLElement).textContent = 'Comparar última respiración';
    btn.setAttribute('aria-label', 'Comparar última respiración');
    waveRefTitle();
  }
  return {
    get gaugePaw() {
      return gaugePaw;
    },
    get points() {
      return points;
    },
    get frozen() {
      return frozen;
    },
    get waveScaleMode() {
      return waveScaleMode;
    },
    get waveAids() {
      return waveAids;
    },
    get pesPl() {
      return pesPl;
    },
    setPesPl(on) {
      pesPl = on;
      dirty = true;
    },
    setWaveAids(on) {
      waveAids = on;
      $<HTMLButtonElement>('#wave-ref-button').disabled = !on;
      waveRefTitle();
      const toggle = $<HTMLButtonElement>('#wave-aids-toggle');
      toggle.classList.toggle('active', on);
      toggle.setAttribute('aria-pressed', String(on));
      renderLectura();
      dirty = true;
    },
    ingest(prev, fr) {
      if (congeladaAlTocar && ctx.running) toggleFreeze();
      const nextMechanicsSignature = JSON.stringify([fr.settings, fr.truth.patient, fr.truth.effort, fr.truth.sensors]);
      if (prev && prev.simTimeMs > fr.simTimeMs) {
        // sesión nueva (escenario o importación): el historial anterior no debe filtrar las muestras nuevas
        points = [];
        triggerDetectionsS = [];
        lastTriggerSeq = 0;
        loopReference = null;
        olvidarReferencia();
        breaths = [];
        markerCache = [];
        markerCacheKey = '';
        fixedBounds.waves = null;
        fixedBounds.basic = null;
        resetScales();
        resetModeChanges();
        resetPatientChanges();
        resetLecturas();
      } else if (prev && mechanicsSignature !== '' && mechanicsSignature !== nextMechanicsSignature) {
        const asentado = fr.breathCount - respiracionesAlCambiar >= RESPIRACIONES_DE_UN_CAMBIO;
        if (!waveRefDismissed && !waveRefPedida && (!waveReference || asentado)) {
          const before = cyclePoints(points);
          if (before.length >= 3) setWaveReference(before, prev);
        }
        respiracionesAlCambiar = fr.breathCount;
      }
      const nuevas: WaveBreath[] = [];
      for (const e of fr.eventsTail) {
        if (e.kind !== 'breath' || e.sequence <= lastTriggerSeq) continue;
        const p = e.payload as Record<string, unknown>;
        if (typeof p.trigger === 'number') {
          triggerDetectionsS.push(e.simTimeMs / 1000);
          if (triggerDetectionsS.length > 200) triggerDetectionsS = triggerDetectionsS.slice(-200);
        }
        if (
          typeof p.breathId === 'string' &&
          typeof p.startSimTimeMs === 'number' &&
          typeof p.endSimTimeMs === 'number' &&
          typeof p.tInspS === 'number' &&
          typeof p.ppeak === 'number'
        ) {
          breaths.push({
            breathId: p.breathId,
            startSimTimeMs: p.startSimTimeMs,
            endSimTimeMs: p.endSimTimeMs,
            tInspS: p.tInspS,
            ppeak: p.ppeak,
            pplatCycle: typeof p.pplatCycle === 'number' ? p.pplatCycle : null,
            tauExpS: typeof p.tauExpS === 'number' ? p.tauExpS : null,
            cyclingCause: String(p.cause ?? ''),
            type: String(p.type ?? ''),
          });
          nuevas.push(breaths.at(-1) as WaveBreath);
          if (breaths.length > 200) breaths = breaths.slice(-200);
        }
        lastTriggerSeq = Math.max(lastTriggerSeq, e.sequence);
      }
      if (modoVigente === null) {
        // Primer cuadro de la sesión: el modo de partida no es un cambio, ni lo son los eventos anteriores.
        modoVigente = fr.settings.mode;
        lastModeSeq = Math.max(0, ...fr.eventsTail.map((e) => e.sequence));
      } else {
        const leidos = modeChangesFromEvents(fr.eventsTail, lastModeSeq, modoVigente);
        lastModeSeq = leidos.lastSeq;
        modoVigente = leidos.mode;
        for (const c of leidos.changes) modeChanges.push({ t: c.t, label: `Modo ${MODE_LABEL[c.mode]}` });
        if (modeChanges.length > 20) modeChanges = modeChanges.slice(-20);
      }
      const cambios = patientChangesFromEvents(fr.eventsTail, lastPatientSeq);
      lastPatientSeq = cambios.lastSeq;
      for (const t of cambios.changes) patientChanges.push({ t, breathId: null });
      appendSamples(points, fr.samples);
      resolveTransitionBreaths(patientChanges, points);
      if (patientChanges.length > 20) patientChanges = patientChanges.slice(-20);
      // Con la traza ya al día se lee cada respiración terminada: la anterior aporta la espiración donde viven los
      // esfuerzos que no dispararon.
      if (nuevas.length) {
        const contexto: ContextoLectura = {
          mode: fr.settings.mode,
          peep: fr.settings.peep === 'off' ? 0 : fr.settings.peep,
          flowTriggerLpm: fr.settings.triggerByPressure ? null : fr.settings.flowTrigger * 60,
          pmax: fr.settings.pmax,
          expTriggerPct: fr.settings.expTriggerPct,
          peepi: fr.truth.peepiEndExp,
          contraccionEvocada: (fr.truth.effort.reverse?.amplitude ?? 0) > 0,
        };
        for (const b of nuevas) {
          const i = breaths.indexOf(b);
          lecturas.push(
            ...lecturasDeRespiracion(
              b,
              breaths[i - 1] ?? null,
              points,
              triggerDetectionsS,
              contexto,
              breaths.slice(Math.max(0, i - 1 - HISTORIAL_LECTURA), Math.max(0, i - 1)),
            ),
          );
          flujoFinEsp = flujoAtrapado(b, points, contexto.peepi);
          if (flujoFinEsp !== null) finesEsp.push({ t: b.endSimTimeMs / 1000, flujoLpm: flujoFinEsp });
        }
        if (lecturas.length > 60) lecturas = lecturas.slice(-60);
        if (finesEsp.length > 60) finesEsp = finesEsp.slice(-60);
      }
      renderLectura();
      mechanicsSignature = nextMechanicsSignature;
      dirty = true;
    },
    reset() {
      if (frozen) toggleFreeze();
      gaugePaw = null;
      points = [];
      triggerDetectionsS = [];
      lastTriggerSeq = 0;
      loopReference = null;
      olvidarReferencia();
      breaths = [];
      markerCache = [];
      markerCacheKey = '';
      mechanicsSignature = '';
      fixedBounds.waves = null;
      fixedBounds.basic = null;
      resetScales();
      resetModeChanges();
      resetPatientChanges();
      resetLecturas();
    },
    clearPoints() {
      points = [];
      triggerDetectionsS = [];
      lastTriggerSeq = 0;
      breaths = [];
      markerCache = [];
      markerCacheKey = '';
      mechanicsSignature = '';
      fixedBounds.waves = null;
      fixedBounds.basic = null;
      resetScales();
      resetModeChanges();
      resetPatientChanges();
      resetLecturas();
      dirty = true;
    },
    markDirty() {
      dirty = true;
    },
    renderPlots,
    toggleFreeze,
    saveLoopReference() {
      const cyc = cyclePoints(points);
      if (cyc.length < 3) {
        ctx.toast('Espera un ciclo completo.', true);
        return;
      }
      loopReference = cyc.map((x) => [...x] as Point);
      put('#loop-reference-label', `Referencia ${clock(cyc[0]![0])}`);
      ctx.lesson.flags.referenceLoop = true;
      dirty = true;
      ctx.lesson.evaluate();
    },
    clearLoopReference() {
      loopReference = null;
      put('#loop-reference-label', 'Sin referencia');
      dirty = true;
    },
    get lecturaLabels() {
      return rotulosPintados;
    },
    get mesetaPintada() {
      return mesetaPintada;
    },
    get rotulosPva() {
      return rotulosPva;
    },
    get lecturasLeidas() {
      return { lecturas, finesEsp };
    },
    setPracticaCurvas(p) {
      practica = p;
      renderLectura();
      dirty = true;
    },
    get waveScaleState() {
      return ultimaEscala;
    },
    get waveRefAt() {
      return waveReference?.length ? waveReference[0]![0] : null;
    },
    get cifrasAntes() {
      return waveAids ? cifrasAntes : null;
    },
    saveWaveReference() {
      waveRefDismissed = false;
      const cyc = cyclePoints(points);
      if (cyc.length < 3) {
        ctx.toast('Espera un ciclo completo.', true);
        return;
      }
      setWaveReference(cyc, ctx.frame as EngineFrame);
      waveRefPedida = true;
      ctx.lesson.flags.referenceWave = true;
      dirty = true;
      ctx.lesson.evaluate();
    },
    clearWaveReference() {
      olvidarReferencia();
      waveRefDismissed = true;
      dirty = true;
    },
    setWaveWindow(s) {
      waveWindow = s;
      resetScales();
      if (cursorRatio !== null) setCursorAt(cursorRatio, 'A');
      if (cursorRatioB !== null) setCursorAt(cursorRatioB, 'B');
      dirty = true;
    },
    setWaveStyle(style) {
      waveStyle = style;
      resetScales();
      dirty = true;
    },
    setWaveScaleMode(mode) {
      waveScaleMode = mode;
      if (mode === 'auto') {
        fixedBounds.waves = null;
        fixedBounds.basic = null;
        resetScales();
      } else {
        fixedBounds.waves = scales.waves?.bounds ?? null;
        fixedBounds.basic = scales.basic?.bounds ?? null;
      }
      dirty = true;
    },
    conLienzoDelEquipo(usar) {
      const lienzo = $<HTMLCanvasElement>('#waves-canvas');
      const [w, h] = [canvasLogicalWidth(lienzo), canvasLogicalHeight(lienzo)];
      setCanvasLogicalSize(lienzo, LIENZO_EQUIPO.w, LIENZO_EQUIPO.h);
      renderPlots(true);
      usar();
      setCanvasLogicalSize(lienzo, w, h);
      renderPlots();
    },
    slideHistory(value) {
      const start = Math.min(freezeEnd, frozenPoints[0]?.[0] ?? freezeEnd);
      reviewEnd = Math.min(freezeEnd, start + waveWindow + ((freezeEnd - start - waveWindow) * value) / 1000);
      // El cursor conserva su posición en la ventana, no su instante, que puede haber quedado fuera de lo que se ve.
      if (cursorRatio !== null) setCursorAt(cursorRatio, 'A');
      if (cursorRatioB !== null) setCursorAt(cursorRatioB, 'B');
      if (cursorRatio === null && cursorRatioB === null) {
        cursorTime = null;
        put('#inspector-label', `Historia congelada · final de ventana ${clock(reviewEnd)}. Los números del monitor siguen en vivo.`);
      }
      dirty = true;
    },
    slideCursor(value, cursor) {
      setCursorAt(value / 1000, cursor);
    },
    start() {
      // Sólo al pulsar o tocar: pasar el ratón por la curva no mueve el cursor A.
      const lienzo = $<HTMLCanvasElement>('#waves-canvas');
      lienzo.addEventListener('pointerdown', onPointer);
      lienzo.addEventListener('click', onClick);
      lienzo.addEventListener('pointermove', (e) => {
        const mano = sobreMeseta(e);
        if (lienzo.classList.contains('sobre-meseta') !== mano) {
          lienzo.classList.toggle('sobre-meseta', mano);
          if (mano) lienzo.title = 'Ver la descomposición de la presión en el Aula · Presiones';
          else lienzo.removeAttribute('title');
        }
      });
      window.addEventListener('scroll', colocarCinta, { passive: true });
      requestAnimationFrame(tick);
    },
  };
}
