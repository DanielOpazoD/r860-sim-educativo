/**
 * Contrato compartido por las piezas de la interfaz. Cada módulo de rasgo (`createX(ctx)`) recibe este contexto
 * y es dueño de su propio estado y de su porción del DOM; lo que necesita de otros lo pide por aquí, nunca por variables ajenas.
 * El estado de sesión (cuadro, marcha, escenario, fixture, bloqueo) es del punto de composición (app.ts).
 */
import type { LessonContext } from './lesson';
import type { EngineClient } from '../app/engineClient';
import type { Command } from '../domain/commands';
import type { ProfileSpec } from '../domain/profile';
import type { EngineFrame } from '../engine/simulator';
import type { Scenario } from '../scenarios';
import type { CifrasAntes } from './cifrasAntes';
import type { Pantalla } from './prefs';

export type ViewId = 'waves' | 'basic' | 'loops' | 'data' | 'trends' | 'log' | 'teaching';
export type FixtureId = 'P1' | 'P3';
export type Actor = 'learner' | 'instructor';
export interface CommandResult {
  accepted: boolean;
  reason?: string;
}

/** Diálogo modal único (#app-dialog): quién lo abrió y avisos para que cada rasgo limpie su borrador al cerrarse. */
export interface DialogHost {
  readonly kind: string;
  open(kind: string, title: string, html: string, footer?: string | null, size?: string): void;
  close(): void;
  onOpen(listener: () => void): void;
  onClose(listener: () => void): void;
}

/** Seguimiento de objetivos de la lección: banderas que los rasgos marcan y evaluación por cuadro. */
export interface LessonTracker {
  readonly sessionImported: boolean;
  readonly flags: Record<string, unknown>;
  reset(): void;
  render(): void;
  evaluate(): void;
  noteSettingsChange(): void;
  notePatientChange(simTimeMs: number): void;
  /** Una sesión importada no dice de qué escenario es: mientras dure, el caso no se evalúa. */
  setSessionImported(value: boolean): void;
  /** Contexto de evaluación del caso clínico con el cuadro actual, o null sin cuadro o con sesión importada. */
  context(): LessonContext | null;
}

export interface AppContext {
  readonly client: EngineClient;
  readonly profile: ProfileSpec;
  /** Plazo de cancelación del borrador (perfil, o `editTimeout` de la URL en pruebas). */
  readonly editTimeoutMs: number;
  readonly frame: EngineFrame | null;
  readonly running: boolean;
  readonly fixtureId: FixtureId | null;
  readonly scenario: Scenario;
  /** Cambia el escenario activo y abandona el modo fixture. */
  setScenario(sc: Scenario): void;
  clearFixture(): void;
  setSpeed(speed: number): void;
  simS(): number;
  send(cmd: Command, actor?: Actor): Promise<CommandResult>;
  toast(message: string, warn?: boolean): void;
  notice(message: string): void;
  readonly dialog: DialogHost;
  readonly lesson: LessonTracker;
  readonly view: ViewId;
  switchView(v: string): void;
  /** Las curvas grandes están a la vista (si no, la pantalla completa del equipo). */
  readonly curvasGrandes: boolean;
  setPantalla(p: Pantalla): void;
  readonly frozen: boolean;
  toggleFreeze(): void;
  /** Densidad de la columna numérica: 6 casillas grandes (como el equipo) u 13 completas. Se guarda en las preferencias de vista. */
  readonly tileDensity: 6 | 13;
  /** Sin argumento, vuelve a pintar la vigente (cambió la anchura o la vista). */
  setTileDensity(d?: 6 | 13): void;
  readonly locked: boolean;
  setLocked(on: boolean): void;
  /** Modo examen: los valores medidos muestran «?» hasta que el alumno los estima. */
  readonly examMode: boolean;
  setExamMode(on: boolean): void;
  /** La medición `key` está oculta en examen porque aún no se estimó (todas las vistas la consultan igual). */
  examMasked(key: string): boolean;
  /** Lo que marcaba el monitor antes del último cambio, mientras la curva «Antes» esté a la vista (si no, null). */
  readonly cifrasAntes: CifrasAntes | null;
  /** Sólo quita el bloqueo visual (carga de escenario), sin tocar el editor: mismo comportamiento que la versión monolítica. */
  clearLock(): void;
  /** Pide un redibujado de las curvas en el próximo cuadro de animación. */
  markDirty(): void;
  /** Vuelve a pintar toda la interfaz a partir del cuadro actual. */
  updateUI(): void;
}
