import type { OcclusionScan } from './breathAnalysis';
import type { BreathRecord, BreathType, ControllerPhase, CyclingCause, VcSettings } from '../domain/types';

/** Bloqueos del controlador: la P0.1 es una oclusión espiratoria corta, con la misma máquina de estados (cola, cancelación, espera). */
export type HoldKind = 'inspHold' | 'expHold' | 'p01';
export interface HoldRequest {
  procedureId: string;
  kind: HoldKind;
  durationS: number;
}

export interface HoldOutcome {
  procedureId: string;
  kind: HoldKind;
  breathId: string;
  startSimTimeS: number;
  endSimTimeS: number;
  actualDurationS: number;
  requestedDurationS: number;
  pawStart: number;
  pawEnd: number;
  /** máx−mín de Paw en la ventana evaluada (toda la ventana tras un arranque de min(0.5 s, 30 %)). */
  /** Deriva (máx − mín) en el tramo final de la oclusión: mide si la presión ya se asentó. */
  /** Velocidad a la que aún se movía la presión en el tramo final de la oclusión, en cmH2O/s. */
  driftRate: number;
  /** Mayor excursión contra la tendencia en toda la ventana: 0 en una relajación monótona, alta con esfuerzo. */
  reversal: number;
  pmaxHit: boolean;
  /** Pmus sintético > 0.05 cmH2O en cualquier paso de la oclusión; umbral numérico, no clínico. */
  effortDuringHold: boolean;
  cancelled: boolean;
  /** Motivo de la cancelación (usuario o paso a espera). */
  cancelReason: 'user' | 'standby' | null;
  /** Bloqueo insp: VT inspirado de esa respiración (L) y PEEPe al inicio de la inspiración. */
  vtInspL: number;
  peepeStart: number;
  /** Paw y flujo en el último instante en que aún entraba gas: numerador y denominador de la resistencia inspiratoria. */
  pawAtFlowEnd: number;
  qAtFlowEndLps: number;
  /** La rampa fue a flujo constante y sin esfuerzo: sin eso, (Ppico − Pplat)/Q no mide una resistencia. */
  constantFlowInsp: boolean;
  /** Bloqueo esp: PEEPe medida justo antes de ocluir. */
  peepeBeforeOcclusion: number;
  /** Pva de la oclusión tal como la ve el equipo (t desde su inicio, s): de ella salen la P0.1 y la ΔPocc. */
  samples: { t: number; paw: number; latido?: number }[];
  /**
   * P0.1 y bloqueo espiratorio: el esfuerzo encontrado en la Pva ocluida, el mismo con el que el controlador cerró la
   * P0.1 (no se vuelve a buscar al publicar). null en el bloqueo inspiratorio.
   */
  occlusion: OcclusionScan | null;
  /**
   * Para el canal esofágico simulado (derivado, no realimenta nada): volumen pulmonar absoluto y Pmus del músculo (sin
   * latido) al terminar la oclusión, y volumen al empezar la respiración de la oclusión. De ese inicio no se guarda la
   * Pmus: si el paciente disparó la respiración ya era > 0, y la referencia de ΔPes es la del músculo relajado.
   */
  vAbsEndL: number;
  pmusEnd: number;
  vAbsBreathStartL: number;
}

export type ControllerEvent =
  | { type: 'breathStart'; breathId: string; breathType: BreathType; simTimeS: number; vStartL: number; v2StartL: number }
  | { type: 'stepGuardExhausted'; simTimeS: number; phase: ControllerPhase }
  /** `vtExpNetoL` es el VTe sin recortar: negativo si en la espiración entró más gas del que salió (fuga grande). */
  | { type: 'breathEnd'; record: BreathRecord; vtExpNetoL: number }
  | { type: 'plimitReached'; breathId: string; simTimeS: number; paw: number }
  | { type: 'pmaxReached'; breathId: string; simTimeS: number; paw: number }
  | { type: 'trigger'; breathId: string; simTimeS: number; qLps: number }
  | { type: 'apnea'; simTimeS: number; apneaS: number }
  | { type: 'apneaEnded'; simTimeS: number; breathId: string }
  | { type: 'backupStarted'; simTimeS: number; cause: 'apnea' | 'vmesp' }
  | { type: 'backupEnded'; simTimeS: number }
  | { type: 'holdStarted'; procedureId: string; kind: HoldKind; simTimeS: number }
  | { type: 'holdEnded'; outcome: HoldOutcome }
  | { type: 'settingsApplied'; changes: Partial<VcSettings>; simTimeS: number; breathId: string }
  | { type: 'rejected'; what: string; reason: string; simTimeS: number };

export interface BreathAccum {
  breathId: string;
  sequence: number;
  type: BreathType;
  startSimT: number;
  vStart: number;
  /** Volumen pulmonar absoluto (todas las unidades) al empezar: referencia de la Pes simulada. */
  vAbsStart: number;
  pawStart: number;
  ppeak: number;
  pawIntegral: number;
  vtInsp: number;
  vtExp: number;
  tInspActual: number;
  tExpActual: number;
  plimitReached: boolean;
  pmaxReached: boolean;
  /** VT programado de la respiración si es de volumen control (L), o null. */
  vtSetL: number | null;
  /** Flujo inspiratorio que ordena esta respiración de volumen control (L/s): el nominal por la ganancia de compensación. */
  qVc: number;
  /** Ganancia de compensación del VT con que empezó la respiración (1 = flujo nominal). */
  ganVc: number;
  pauseSamples: { t: number; paw: number }[];
  effortDuringPause: boolean;
  /** Muestras de la rampa a flujo constante: de su forma sale el índice de estrés. */
  flowSamples: { t: number; paw: number }[];
  /** Paw y flujo en el ÚLTIMO instante en que aún entraba gas: el numerador y el denominador de la resistencia. */
  pawAtFlowEnd: number;
  qAtFlowEnd: number;
  /** Volumen absoluto y flujo a lo largo de la espiración: de su pendiente sale la constante de tiempo espiratoria. */
  expSamples: { vAbsL: number; qLps: number; tS: number }[];
  /** Hubo esfuerzo muscular durante la espiración: entonces el vaciamiento no es pasivo y la pendiente no es del pulmón. */
  effortInExp: boolean;
  /** Si el paciente hizo fuerza durante esa rampa, la forma ya no es sólo del pulmón. */
  effortInFlow: boolean;
  pplatCycle: number | null;
  pplatReason: string | null;
  peepeEnd: number;
  cause: CyclingCause;
  /** ∫ Pva·dV de la inspiración (cmH2O·L): lo que el ventilador entrega al sistema respiratorio en esa respiración. */
  energyInsp: number;
  /** Flujo inspiratorio máximo de la respiración (L/s): la referencia del ciclado por flujo del soporte. */
  qPeak: number;
  /** Flujo que la válvula inspiratoria alcanza a servir en este instante de una respiración por presión (L/s): sube con el error de presión. */
  qValvula: number;
  /** En el paso anterior el flujo de la válvula fue el que limitó (la presión quedó bajo el objetivo). */
  valvulaLimita: boolean;
  /** Presión objetivo sobre PEEP de una respiración por presión: Pinsp, Pinsp de respaldo o PS. */
  pAbove: number;
  /** Duración de una inspiración por presión: Tinsp programado, Tinsp de respaldo o tope del soporte. */
  tInspTargetS: number;
}

export interface HoldRun {
  req: HoldRequest;
  tStart: number;
  pawStart: number;
  samples: { t: number; paw: number; latido?: number }[];
  pmaxHit: boolean;
  peepeBefore: number;
  effortDuringHold: boolean;
  /** P0.1: instante (s desde el inicio de la oclusión) en que termina, 100 ms después del inicio del esfuerzo detectado. */
  p01FinS: number | null;
  /** P0.1: máximo de la Pva en la oclusión; sólo se busca el inicio cuando la Pva cae el umbral bajo él. */
  pawMax: number;
  /** P0.1: el esfuerzo encontrado (o el descartado por venir en curso); pasa tal cual a `HoldOutcome.occlusion`. */
  p01Scan: OcclusionScan | null;
}
