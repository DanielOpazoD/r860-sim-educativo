import type { Command } from '../domain/commands';
import type { Actor } from '../domain/types';
import type { EngineFrame, SimulatorInit } from '../engine/simulator';
import type { SessionFile } from '../history/session';
import type { Scenario } from '../scenarios';

export interface Discontinuity {
  atSimTimeMs: number;
  droppedMs: number;
  reason: string;
  wallIso: string;
}

export type MainToEngine =
  | {
      type: 'init';
      init: SimulatorInit;
      speed: number;
      running: boolean;
      autopauseAtMs?: number;
      /**
       * Pausas automáticas siguientes, en orden creciente: tras la primera, el reloj vuelve a pararse en cada una. Sirve para
       * capturas deterministas de algo que hay que pedir con la simulación parada (un bloqueo) y mirar después.
       */
      autopauseThenMs?: number[];
      warmUp?: boolean;
      scenario?: Scenario;
    }
  | { type: 'command'; id: number; cmd: Command; actor: Actor }
  | { type: 'control'; action: 'pause' | 'resume'; reason: string }
  | { type: 'setSpeed'; speed: number }
  | { type: 'visibility'; hidden: boolean }
  | { type: 'requestFrame' }
  | { type: 'exportSession'; id: number }
  | { type: 'importSession'; id: number; text: string }
  /** `seed`: semilla del ruido de sensores y de la variabilidad del esfuerzo; sin ella se conserva la de la sesión. */
  | { type: 'loadScenario'; scenario: Scenario; keepSettings: boolean; seed?: number };

export type EngineToMain =
  | {
      type: 'frame';
      frame: EngineFrame;
      running: boolean;
      speed: number;
      pauseReason: string | null;
      discontinuities: Discontinuity[];
      /** Cuenta de arranques del motor (init, escenario, importación): la interfaz reinicia lo que dependa de la sesión al verla cambiar. */
      generation: number;
    }
  | { type: 'commandResult'; id: number; accepted: boolean; reason?: string }
  | { type: 'session'; id: number; file: SessionFile }
  | { type: 'importResult'; id: number; ok: boolean; errors?: string[]; warnings?: string[] }
  | { type: 'ready' }
  | { type: 'initError'; reason: string };
