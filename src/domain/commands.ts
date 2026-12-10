import type { Actor, AlarmLimits, EffortParams, PatientParams, SensorParams, VcSettings } from './types';

/** Tipos de bloqueo que se pueden pedir; el perfil declara una regla de duración para cada uno. */
export type HoldKindCommand = 'inspHold' | 'expHold' | 'p01';
export const HOLD_KINDS: readonly HoldKindCommand[] = ['inspHold', 'expHold', 'p01'];

/** Órdenes hacia el motor. La UI sólo envía confirmaciones; los borradores viven en la interfaz. */
export type Command =
  | { type: 'confirmSettings'; changes: Partial<VcSettings> }
  | { type: 'setAlarmLimits'; changes: Partial<AlarmLimits> }
  | { type: 'enterStandby' }
  | { type: 'startVentilation' }
  /** Bloqueos: inspiratorio, espiratorio y P0.1 (oclusión corta; `durationS` es entonces la espera máxima del esfuerzo). */
  | { type: 'requestHold'; kind: HoldKindCommand; durationS: number }
  | { type: 'cancelProcedure'; procedureId?: string }
  | { type: 'manualBreath' }
  | { type: 'increaseO2Start'; deltaFraction?: number }
  | { type: 'increaseO2Stop' }
  | { type: 'acknowledgeAlarms'; id?: string }
  | { type: 'audioPause' }
  | { type: 'setPatient'; params: Partial<PatientParams>; replace?: boolean }
  | { type: 'setEffort'; params: Partial<EffortParams>; replace?: boolean }
  | { type: 'setSensors'; params: Partial<SensorParams> }
  | { type: 'setLungVolume'; vAbsL: number };

export const COMMAND_TYPES: ReadonlySet<string> = new Set([
  'confirmSettings',
  'setAlarmLimits',
  'enterStandby',
  'startVentilation',
  'requestHold',
  'cancelProcedure',
  'manualBreath',
  'increaseO2Start',
  'increaseO2Stop',
  'acknowledgeAlarms',
  'audioPause',
  'setPatient',
  'setEffort',
  'setSensors',
  'setLungVolume',
]);

export interface CommandResult {
  accepted: boolean;
  reason?: string;
}

export interface CommandLogEntry {
  simTimeMs: number;
  actor: Actor;
  command: Command;
  accepted: boolean;
  reason?: string;
}
