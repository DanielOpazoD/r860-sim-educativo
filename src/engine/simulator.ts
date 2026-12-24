import type { Command, CommandLogEntry, CommandResult } from '../domain/commands';
import type {
  Actor,
  AlarmLimits,
  AlarmState,
  BreathRecord,
  ControllerPhase,
  EffortParams,
  MetricSample,
  PatientParams,
  ProcedureResult,
  SensorParams,
  SessionEvent,
  VcSettings,
  VentilationState,
} from '../domain/types';
import {
  validateAlarmLimitChanges,
  validateDomains,
  validateEffort,
  validatePatientParams,
  validateSensors,
  validateSettingsKeys,
  validateVcSettings,
} from '../domain/validation';
import { executeCommand, type CommandContext } from './commandHandlers';
import type { ProfileSpec } from '../domain/profile';
import { AlarmEngine, type AlarmBar } from './alarms';
import { SimClock } from './clock';
import { VcController } from './controller';
import type { ControllerEvent } from './controllerTypes';
import { DEFAULT_CHEMO, EffortGenerator } from './effort';
import { GasExchange, gasParams, type GasState } from './gasExchange';
import { Oxygenation, oxygenContent, type OxygenState } from './oxygenation';
import { Circulation, circulationParams, type CirculationState } from './circulation';
import { MetricEngine } from './metrics';
import {
  alveolarPressure,
  cardiacPressure,
  chestWallCompliance,
  chestWallOutOfModel,
  equilibriumVolumeFor,
  esophagealPressure,
  PatientModel,
  pesOffset,
  recruitmentAtRest,
  transpulmonaryPressure,
} from './patient';
import { ProcedureManager, type O2ProcedureState } from './procedures';
import { FlowSensor, O2Sensor, SampleRing, type RingSamples } from './sensors';
import { ENGINE_VERSION } from './version';

export interface SimulatorInit {
  /** Perfil de equipo; ausente en sesiones anteriores a 0.3.3 (se asume el de referencia). */
  profileId?: string;
  dtMs: number;
  startWallTimeMs: number;
  seed: number;
  patient: PatientParams;
  effort: EffortParams;
  sensors: SensorParams;
  settings: VcSettings;
  alarmLimits: AlarmLimits;
  /** Volumen absoluto inicial (L) o 'equilibrium' (Crs·PEEP). */
  initialV: number | 'equilibrium';
  startVentilating: boolean;
}

export interface LiveSignals {
  paw: number;
  flowLps: number;
  volTidalL: number;
  ppeakCurrent: number | null;
  phase: ControllerPhase;
  /** La última respiración completa terminó limitada por Plimit: indicador junto a Ppico, no alarma (E-036). */
  plimitLimited: boolean;
  /** CPAP/PS en el modo de respaldo del equipo (A/C PC), con su causa; null si ventila en su modo. */
  respaldo: 'apnea' | 'vmesp' | null;
}

export interface Truth {
  vAbsL: number;
  pel: number;
  /** Aporte del elemento viscoelástico a la presión elástica (cmH2O); 0 sin E2. */
  pVisc: number;
  /** Compliance local del modelo (L/cmH2O): con sigmoide cambia con el volumen; con reclutamiento, con la fracción abierta. */
  cLocal: number;
  /** Fracción reclutada de la capacidad ganable (0–1); 0 sin `recruit`. */
  recruited: number;
  pmus: number;
  /**
   * Presión esofágica simulada (cmH₂O): pesOffset + V/Ccw − Pmus, con el latido en la Pmus. Canal derivado del modelo
   * (no realimenta la mecánica); el equipo no la mide.
   */
  pes: number;
  /** Presión transpulmonar simulada (cmH₂O): Palv − Pes. Canal derivado, como la Pes. */
  pl: number;
  /** Compliance de la pared torácica (L/cmH₂O): la misma que usa la transmisión pleural de la circulación. */
  chestWallL: number;
  /** Gas comprimido en el circuito (L): Cc·Py del nodo; 0 sin compliance del circuito. */
  vCircL: number;
  /** PEEP intrínseca verdadera al fin de la última espiración: Pel(V al inicio de la respiración en curso) − PEEP. */ peepiEndExp: number;
  patient: PatientParams;
  effort: EffortParams;
  sensors: SensorParams;
  fio2Delivered: number;
  /** Gasometría de modelo (P): docente, nunca en el monitor del equipo. null en las transcripciones fotográficas (sin motor). */
  gas: GasState | null;
  /** Oxigenación de modelo (P): como la gasometría, docente y nunca en el monitor. null en las transcripciones fotográficas. */
  oxy: OxygenState | null;
  /** Corazón-pulmón de modelo (P): gasto, PAM y entrega de O₂. null en las transcripciones fotográficas. */
  circ: CirculationState | null;
}

export interface TrendPoint {
  tMs: number;
  ppeak: number;
  peepe: number;
  vte: number;
  vti: number;
  rr: number | null;
  mve: number | null;
  pplatHold: number | null;
  cstatHold: number | null;
  type: string;
  /** Tiempo inspiratorio mecánico de la respiración (s): con el Ti neural del modelo mide el ciclado tardío o precoz. */
  tInspS: number;
  /**
   * Verdad del modelo (docente, no del equipo): Pmus máxima del músculo entre 0,5 s antes y 0,15 s después del inicio
   * de la respiración, la ventana con que la lectura en vivo decide si un disparo tuvo esfuerzo. Con menos de 0,5 cmH₂O
   * la respiración no la pidió el paciente aunque el equipo la llame espontánea o asistida (autodisparo).
   */
  pmusAlDisparo: number;
}

export interface EngineFrame {
  engineVersion: string;
  profileVersion: string;
  simTimeMs: number;
  wallTimeMs: number;
  ventilation: VentilationState;
  live: LiveSignals;
  settings: VcSettings;
  pending: Partial<VcSettings> | null;
  alarmLimits: AlarmLimits;
  metrics: Record<string, MetricSample>;
  alarms: AlarmState[];
  alarmBar: AlarmBar;
  procedure: {
    current: ProcedureResult | null;
    hold: VcController['holdState'];
    last: ProcedureManager['last'];
    o2: O2ProcedureState | null;
  };
  breathCount: number;
  audioPauseUntilMs: number | null;
  truth: Truth;
  samples: RingSamples;
  eventsTail: SessionEvent[];
  trends: TrendPoint[];
}

/**
 * Simulador determinista (P · dossier §22): paso fijo y tiempo simulado. La única aleatoriedad es la dispersión del
 * sensor de flujo, que nace de `init.seed` con un generador propio, así que reproducir una sesión da las mismas
 * lecturas. Ningún componente de pantalla toca el estado físico; los comandos pasan por `command()`.
 */
export class Simulator {
  readonly init: SimulatorInit;
  readonly clock: SimClock;
  readonly patient: PatientModel;
  readonly effort: EffortGenerator;
  readonly controller: VcController;
  readonly o2: O2Sensor;
  readonly flowSensor: FlowSensor;
  readonly metrics = new MetricEngine();
  /**
   * CO₂ arterial de modelo: lo alimenta el volumen pulmonar verdadero, no el sensor del ventilador. Parte del equilibrio
   * de las primeras respiraciones; con impulso químico (`effort.chemo`, E-140), de la PaCO₂ habitual del paciente: un
   * equilibrio fijado con el esfuerzo programado ya sería una PaCO₂ que el impulso debería haber corregido. Con piso de
   * vigilia (E-150) sólo lo sería por encima de la habitual: parte del equilibrio, con ella de techo.
   */
  readonly gas: GasExchange;
  readonly oxygenation = new Oxygenation();
  readonly circulation = new Circulation();
  /** Presión media de la vía aérea de la última respiración (cmH₂O); antes de la primera, la PEEP. Mueve el gasto. */
  private get presionMedia(): number {
    // En espera no hay presión positiva: la de la última respiración dejaba el gasto frenado indefinidamente.
    if (this.ventilation !== 'ventilating') return this.controller.paw;
    return this.breaths.at(-1)?.pmean ?? this.controller.peepTarget;
  }
  /** Volumen pulmonar del paso anterior (L). */
  private lungVPrev = 0;
  /** Segundos de bloqueo (inspiratorio o espiratorio) dentro de la respiración en curso. */
  private breathHoldS = 0;
  readonly alarms: AlarmEngine;
  readonly procedures: ProcedureManager;
  readonly ring: SampleRing;
  readonly events: SessionEvent[] = [];
  readonly commandLog: CommandLogEntry[] = [];
  readonly breaths: BreathRecord[] = [];
  /** Tendencias por respiración (1 punto por ciclo completo; últimos 900). */
  readonly trends: TrendPoint[] = [];
  private eventSeq = 0;
  private ventilation: VentilationState = 'standby';
  private lastMetrics: Record<string, MetricSample> = {};
  private samplesSinceFrame = 0;
  /**
   * El modelo dejó de dar números finitos. Sirve para registrar la discontinuidad una sola vez, no para filtrar:
   * invalidar los datos es cosa de `MetricEngine.sample`, que anula todo valor no finito y le pone calidad
   * `invalid` con motivo `valorNoFinito`, venga de una divergencia o de cualquier otra causa.
   */
  private diverged = false;
  private breathVStart = 0;
  private breathV2Start = 0;
  /** Gas del pulmón y del circuito al empezar la respiración en curso (L). */
  private gasInicial = 0;
  private get gasDentro(): number {
    return this.patient.vTotal + this.controller.vCirc;
  }
  /** Pausa de audio (D 120 s) como estado del motor para que el replay la reproduzca; el audio sólo la lee. */
  audioPauseUntilMs: number | null = null;

  constructor(
    init: SimulatorInit,
    readonly profile: ProfileSpec,
  ) {
    if (init.profileId !== undefined && init.profileId !== profile.profileId && !profile.legacyProfileIds?.includes(init.profileId))
      throw new Error(`Inicialización inválida: perfil ${init.profileId} distinto del inyectado ${profile.profileId}`);
    const errs = [
      ...validateSettingsKeys(init.settings as unknown as Record<string, unknown>, profile.rules),
      ...validateDomains(init.settings, profile.rules),
      ...validateVcSettings(init.settings, profile.crossLimits).reasons,
      ...validatePatientParams(init.patient),
      ...validateEffort(init.effort),
      ...validateSensors(init.sensors),
    ];
    if (!(init.dtMs >= 0.5 && init.dtMs <= 20)) errs.push('dtMs fuera de 0.5–20 ms');
    const al = validateAlarmLimitChanges(init.alarmLimits, profile.alarmLimitRules, {});
    if (!al.ok) errs.push(...al.reasons);
    if (!Number.isFinite(init.startWallTimeMs)) errs.push('startWallTimeMs no finito');
    if (errs.length) throw new Error(`Inicialización inválida: ${errs.join('; ')}`);
    this.init = init;
    this.clock = new SimClock(init.dtMs, init.startWallTimeMs);
    const peep = init.settings.peep === 'off' ? 0 : init.settings.peep;
    const v0 =
      init.initialV === 'equilibrium' ? equilibriumVolumeFor(init.patient, peep, recruitmentAtRest(init.patient, peep)) : init.initialV;
    this.patient = new PatientModel(init.patient, v0);
    this.effort = new EffortGenerator(init.effort, init.seed);
    this.controller = new VcController(this.patient, this.effort, init.settings);
    this.o2 = new O2Sensor(init.sensors, init.settings.fio2);
    this.flowSensor = new FlowSensor(init.seed);
    this.alarms = new AlarmEngine(init.alarmLimits);
    this.procedures = new ProcedureManager(
      this.controller,
      (ms) => init.startWallTimeMs + ms,
      () => this.patient.hasSecond,
      // Firma del contexto que determina la PEEPtot: mecánica del paciente (incl. fracción reclutada al 1 %),
      // esfuerzo y todos los ajustes salvo FiO₂ (que no mueve la mecánica). Cualquier cambio invalida la
      // combinación expHold→inspHold; el reclutamiento se cuantiza para no vetarla por deriva irrelevante.
      () =>
        JSON.stringify({
          // La gasometría no mueve la mecánica: cambiarla no invalida la PEEP total medida.
          p: { ...this.patient.params, gas: undefined },
          e: this.effort.params,
          r: Math.round(this.patient.recruited * 100) / 100,
          s: { ...this.controller.settings, fio2: 0 },
        }),
      // La misma pared que lee la circulación: la Pes de las oclusiones sale de ella.
      () => chestWallCompliance(this.patient.params),
      () => this.paredFueraDelModelo(),
      // Y la misma Pes de reposo que el canal continuo.
      () => pesOffset(this.patient.params),
    );
    // Un primer equilibrio sin avanzar el tiempo: el cuadro de t = 0 ya lleva oxigenación, como lleva gasometría.
    const gp0 = gasParams(this.patient.params.gas);
    // Sin impulso químico, la gasometría parte de su equilibrio. Con él, de la PaCO₂ habitual, que es donde el receptor
    // empieza; si además hay piso de vigilia (1), bajo la habitual el esfuerzo no cambia y puede partir de su equilibrio.
    const piso = init.effort.chemo?.minFactor ?? DEFAULT_CHEMO.minFactor;
    this.gas = !init.effort.chemo
      ? new GasExchange()
      : new GasExchange(piso >= 1 ? 'equilibrium' : gp0.paco2Basal, undefined, gp0.paco2Basal);
    this.circulation.step(0, circulationParams(this.patient.params.circulation), this.patient.params.crs, this.presionMedia, true);
    this.oxygenation.step(
      0,
      gp0,
      this.o2.delivered,
      this.gas.paco2,
      this.patient.recruited,
      true,
      () => this.gas.state(0, gp0).paco2Target,
      this.circulation.cardiacOutputLMin,
    );
    this.ring = new SampleRing(Math.ceil(30_000 / init.dtMs));
    this.breathVStart = v0;
    this.breathV2Start = this.patient.v2;
    this.gasInicial = this.gasDentro;
    this.lungVPrev = this.patient.vTotal;
    if (init.startVentilating) {
      this.ventilation = 'ventilating';
      this.controller.paw = peep; // la vía aérea parte a PEEP en equilibrio
      this.controller.startVentilation();
      this.logEvent('state', 'system', { ventilation: 'ventilating', reason: 'inicio' });
    } else {
      this.logEvent('state', 'system', { ventilation: 'standby', reason: 'inicio' });
    }
    this.drainController();
  }

  get simTimeMs(): number {
    return this.clock.simTimeMs;
  }
  get wallTimeMs(): number {
    return this.clock.wallTimeMs;
  }
  get ventilationState(): VentilationState {
    return this.ventilation;
  }
  get lastMetricsSnapshot(): Record<string, MetricSample> {
    return this.lastMetrics;
  }

  private logEvent(kind: SessionEvent['kind'], actor: Actor, payload: unknown): void {
    this.eventSeq += 1;
    this.events.push({
      sequence: this.eventSeq,
      simTimeMs: this.clock.simTimeMs,
      wallTimeIso: new Date(this.clock.wallTimeMs).toISOString(),
      kind,
      actor,
      payload,
      profileVersion: this.profile.profileVersion,
      engineVersion: ENGINE_VERSION,
    });
    if (this.events.length > 5000) this.events.splice(0, this.events.length - 5000);
  }

  /** Registro de eventos de sistema/escenario desde el anfitrión (pausas, discontinuidades, carga de escenario). */
  noteEvent(kind: SessionEvent['kind'], actor: Actor, payload: unknown): void {
    this.logEvent(kind, actor, payload);
  }

  /** Segundos de bloqueo dentro de la respiración que aún no terminó, incluido el bloqueo en curso. */
  private pausaEnCursoS(): number {
    const h = this.controller.holdState;
    return this.breathHoldS + (h?.phase === 'running' ? h.elapsedS : 0);
  }

  command(cmd: Command, actor: Actor = 'learner'): CommandResult {
    const res = this.execute(cmd, actor);
    this.commandLog.push({
      simTimeMs: this.clock.simTimeMs,
      actor,
      command: cmd,
      accepted: res.accepted,
      ...(res.reason ? { reason: res.reason } : {}),
    });
    if (!res.accepted) this.logEvent('rejected', actor, { command: cmd.type, reason: res.reason });
    this.drainController();
    return res;
  }

  /** Vista del simulador que ven los manejadores de comandos (ver commandHandlers.ts). */
  private commandContext(): CommandContext {
    return {
      profile: this.profile,
      controller: this.controller,
      patient: this.patient,
      effort: this.effort,
      o2: this.o2,
      alarms: this.alarms,
      procedures: this.procedures,
      metrics: this.metrics,
      simTimeMs: this.clock.simTimeMs,
      ventilation: () => this.ventilation,
      setVentilation: (v) => {
        this.ventilation = v;
      },
      setAudioPauseUntil: (ms) => {
        this.audioPauseUntilMs = ms;
        return ms;
      },
      logEvent: (k, a, p) => this.logEvent(k, a, p),
      drainController: () => this.drainController(),
    };
  }

  private execute(cmd: Command, actor: Actor): CommandResult {
    return executeCommand(this.commandContext(), cmd, actor);
  }

  private drainController(): void {
    const evs: ControllerEvent[] = this.controller.drainEvents();
    for (const ev of evs) this.handleControllerEvent(ev);
  }

  private handleControllerEvent(ev: ControllerEvent): void {
    const t = this.clock.simTimeMs;
    switch (ev.type) {
      case 'breathStart':
        this.breathVStart = ev.vStartL;
        this.breathV2Start = ev.v2StartL ?? 0;
        this.gasInicial = this.gasDentro;
        break;
      case 'stepGuardExhausted':
        this.logEvent('discontinuity', 'system', { reason: 'límite de sub-pasos agotado', phase: ev.phase, simTimeS: ev.simTimeS });
        break;
      case 'breathEnd': {
        // El sensor de flujo lee cada ciclo con una ganancia propia: la pantalla muestra VTe/VMe medidos, no el volumen verdadero del modelo.
        const gain = this.flowSensor.gain(this.o2.params.flowNoiseFraction);
        ev.record.vtInspMeasured = ev.record.vtInsp * gain;
        ev.record.vtExpMeasured = ev.record.vtExp * gain;
        this.breaths.push(ev.record);
        if (this.breaths.length > 2000) this.breaths.shift();
        this.gas.onBreath(
          ev.record.endSimTimeMs / 1000,
          (ev.record.endSimTimeMs - ev.record.startSimTimeMs) / 1000,
          gasParams(this.patient.params.gas),
          this.breathHoldS,
        );
        this.breathHoldS = 0;
        this.metrics.onBreath(ev.record, ev.record.vtInsp - ev.vtExpNetoL - (this.gasDentro - this.gasInicial));
        this.lastMetrics = this.metrics.compute(this.metricContext());
        this.trends.push({
          tMs: ev.record.endSimTimeMs,
          ppeak: ev.record.ppeak,
          peepe: ev.record.peepe,
          vte: ev.record.vtExpMeasured ?? ev.record.vtExp,
          vti: ev.record.vtInspMeasured ?? ev.record.vtInsp,
          rr: this.lastMetrics.rr?.value ?? null,
          mve: this.lastMetrics.mve?.value ?? null,
          pplatHold: this.procedures.last.inspHold?.values.pplat?.value ?? null,
          cstatHold: this.procedures.last.inspHold?.values.cstat?.value ?? null,
          type: ev.record.type,
          tInspS: ev.record.tInspS,
          pmusAlDisparo: this.ring.maxPmus(ev.record.startSimTimeMs - 500, ev.record.startSimTimeMs + 150),
        });
        if (this.trends.length > 900) this.trends.shift();
        this.alarms.onBreath(ev.record, this.lastMetrics, t);
        // Respaldo por VMesp (D, URM SW10 5-11): en CPAP/PS, un VMesp por debajo de la mitad de su límite bajo pasa al
        // respaldo. Con los retardos de esa alarma (tras un bloqueo o al empezar a ventilar) y los suyos (tras otro
        // respaldo o tras confirmar un modo, 8-26 y 8-27).
        const lim = this.alarms.limits.mveLow;
        const mve = this.lastMetrics.mve?.quality === 'valid' ? this.lastMetrics.mve.value : null;
        if (
          this.controller.settings.mode === 'CPAP_PS' &&
          !this.controller.respaldoActivo &&
          lim !== 'off' &&
          mve !== null &&
          mve < 0.5 * lim &&
          !this.alarms.alarmaRetenida('mveLow', t) &&
          !this.controller.respaldoRetenido('vmesp')
        )
          this.controller.entrarEnRespaldo('vmesp');
        this.logEvent('breath', 'controller', {
          breathId: ev.record.breathId,
          type: ev.record.type,
          cause: ev.record.cyclingCause,
          startSimTimeMs: ev.record.startSimTimeMs,
          endSimTimeMs: ev.record.endSimTimeMs,
          vte: ev.record.vtExp,
          ppeak: ev.record.ppeak,
          pplatCycle: ev.record.pplatCycle,
          tauExpS: ev.record.tauExpS ?? null,
          tInspS: ev.record.tInspS,
        });
        break;
      }
      case 'apnea':
        this.alarms.onApnea(t, ev.apneaS);
        this.logEvent('alarm', 'controller', { apnea: ev.apneaS });
        break;
      case 'apneaEnded':
        this.alarms.onPatientBreath(t);
        this.logEvent('alarm', 'controller', { apneaEnded: true, breathId: ev.breathId });
        break;
      case 'backupStarted':
        this.alarms.onBackupStarted(t, ev.cause);
        this.logEvent('alarm', 'controller', { backupStarted: ev.cause });
        break;
      case 'backupEnded':
        this.alarms.onBackupEnded(t);
        this.logEvent('alarm', 'controller', { backupEnded: true });
        break;
      case 'pmaxReached':
        this.alarms.onPmaxReached(
          t,
          ev.paw,
          this.controller.currentPpeak === null ? null : Math.round(this.controller.currentPpeak),
          this.controller.settings.pmax,
        );
        this.logEvent('alarm', 'controller', { pmaxReached: ev.paw, breathId: ev.breathId });
        break;
      case 'plimitReached':
        this.logEvent('breath', 'controller', { plimitReached: ev.paw, breathId: ev.breathId });
        break;
      case 'trigger':
        this.logEvent('breath', 'controller', { trigger: ev.qLps, breathId: ev.breathId });
        break;
      case 'holdStarted':
      case 'holdEnded':
      case 'rejected':
        if (ev.type === 'holdEnded') this.breathHoldS += ev.outcome.actualDurationS;
        // Retardos y alarmas no habilitadas del equipo durante y después de un bloqueo (URM SW10 8-8 y 8-27).
        if (ev.type === 'holdStarted') this.alarms.onHoldStart(ev.kind);
        else if (ev.type === 'holdEnded') this.alarms.onHoldEnd(t);
        this.procedures.onControllerEvent(ev, t);
        this.logEvent(
          'procedure',
          'controller',
          ev.type === 'holdEnded'
            ? {
                holdEnded: ev.outcome.procedureId,
                cancelled: ev.outcome.cancelled,
                quality: this.procedures.last[ev.outcome.kind]?.quality,
              }
            : ev,
        );
        break;
      case 'settingsApplied':
        // Única fuente del objetivo del mezclador: todo cambio de FiO2 aplicado (usuario, ↑O2, restauración) llega por aquí.
        if (ev.changes.fio2 !== undefined) {
          this.o2.setTarget(ev.changes.fio2);
          this.alarms.onFio2Changed(t);
        }
        this.logEvent('setting', 'controller', { applied: ev.changes, breathId: ev.breathId });
        break;
      default:
        break;
    }
  }

  private metricContext() {
    return {
      simTimeMs: this.clock.simTimeMs,
      ventilating: this.ventilation === 'ventilating',
      fio2Measured: this.o2.measured,
      tCycleS: this.controller.timing.tCycleS,
    };
  }

  /** Un paso fijo del reloj simulado. */
  step(): void {
    const dtS = this.clock.dtMs / 1000;
    this.controller.step(dtS);
    // El gas que sale del pulmón (ambas unidades: el pendelluft entre ellas no cuenta) alimenta la gasometría.
    const vLung = this.patient.vTotal;
    const gp = gasParams(this.patient.params.gas);
    this.gas.move(vLung - this.lungVPrev, gp);
    this.lungVPrev = vLung;
    this.gas.step(dtS, gp);
    // Impulso químico (E-140): el quimiorreceptor ve la PaCO₂ arterial del modelo; es la única realimentación del gas.
    // Sin `chemo` el paso sólo olvida el estado del receptor y el esfuerzo es el de siempre. Con `chemo` desde el inicio
    // la gasometría parte de la PaCO₂ habitual y no fija equilibrio (salvo con piso de vigilia); si el impulso se enciende después (setEffort) en
    // los primeros 20 s, el receptor espera a que la gasometría lo fije: una apnea en esa ventana lo fijaba con la
    // ventilación de la apnea (PaCO₂ de más de 100 mmHg).
    if (!this.gas.fijandoEquilibrio) this.effort.chemoStep(dtS, this.gas.paco2, gp.paco2Basal);
    // El gasto sale de la presión media de la última respiración y alimenta el Fick de la oxigenación.
    this.circulation.step(
      dtS,
      circulationParams(this.patient.params.circulation),
      this.patient.params.crs,
      this.presionMedia,
      this.gas.fijandoEquilibrio,
    );
    this.oxygenation.step(
      dtS,
      gp,
      this.o2.delivered,
      this.gas.paco2,
      this.patient.recruited,
      this.gas.fijandoEquilibrio,
      () => this.gas.state(this.clock.simTimeMs / 1000, gp, this.pausaEnCursoS()).paco2Target,
      this.circulation.cardiacOutputLMin,
    );
    this.clock.tick(); // el reloj representa el FIN del paso cuando se procesan los eventos
    this.o2.step(dtS);
    this.drainController();
    this.alarms.onSensor(this.clock.simTimeMs, this.ventilation === 'ventilating' ? this.o2.measured : null);
    this.procedures.step(this.clock.simTimeMs);
    this.drainController();
    // Vigilancia de divergencia: si el modelo deja de dar números finitos hay que decirlo, no seguir publicando.
    if (
      !this.diverged &&
      !(
        Number.isFinite(this.patient.v) &&
        Number.isFinite(this.patient.vVisc) &&
        Number.isFinite(this.patient.v2) &&
        Number.isFinite(this.patient.recruited)
      )
    ) {
      this.diverged = true;
      this.logEvent('discontinuity', 'system', { reason: 'el modelo dejó de dar números finitos', simTimeMs: this.clock.simTimeMs });
    }
    // La curva de volumen es la del equipo: la integral del flujo de su sensor desde el inicio de la respiración, no el
    // volumen verdadero del pulmón (que sigue en `truth`). Primero los instantes de transición resueltos dentro del paso,
    // en orden, para que la curva pase por ellos.
    for (const m of this.controller.substepSamples) {
      const pmus = this.effort.pmusAt(m.tS);
      const e = this.esofagica(m.tS, m.vAbsL, m.pel, pmus);
      this.ring.push(m.tS * 1000, m.paw, m.q, m.vMedidoL, pmus, this.controller.currentBreathSequence, e.pes, e.pl);
      this.samplesSinceFrame += 1;
    }
    const vol = this.controller.volumenMedidoL;
    const tFin = this.clock.simTimeMs / 1000;
    const pmusFin = this.effort.pmusAt(tFin);
    const fin = this.esofagica(tFin, this.patient.vTotal, this.patient.pel(), pmusFin);
    this.ring.push(
      this.clock.simTimeMs,
      this.controller.paw,
      this.controller.q,
      vol,
      pmusFin,
      this.controller.currentBreathSequence,
      fin.pes,
      fin.pl,
    );
    this.samplesSinceFrame += 1;
  }

  /**
   * Canal esofágico simulado (derivado: lee el estado, no lo cambia). `pmusMusculo` es el músculo sin el latido; aquí se
   * suma el latido, porque la ecuación de movimiento los suma. Con dos unidades la Palv es la de la principal.
   */
  private esofagica(tS: number, vAbsL: number, pel: number, pmusMusculo: number): { pes: number; pl: number } {
    // Con la pared más distensible que el sistema la PL bajaría al inflar: el canal se apaga (NaN; la curva no lo dibuja).
    if (this.paredFueraDelModelo()) return { pes: Number.NaN, pl: Number.NaN };
    const pmus = pmusMusculo + cardiacPressure(this.patient.params, tS);
    const pes = esophagealPressure(vAbsL, chestWallCompliance(this.patient.params), pmus, pesOffset(this.patient.params));
    return { pes, pl: transpulmonaryPressure(alveolarPressure(pel, pmus), pes) };
  }

  /** La pared queda fuera del modelo para la compliance local del sistema (Crs/Ccw ≥ 0,9): el mismo tope de la tabla. */
  private paredFueraDelModelo(): boolean {
    return chestWallOutOfModel(this.patient.compliance(), chestWallCompliance(this.patient.params));
  }

  /** Avanza `ms` de tiempo simulado (múltiplo de dt). */
  run(ms: number): void {
    const n = Math.round(ms / this.clock.dtMs);
    for (let i = 0; i < n; i++) this.step();
  }

  frame(): EngineFrame {
    const t = this.clock.simTimeMs;
    // Las métricas por respiración cambian al cerrar cada ciclo; FiO2 y la calidad «antiguo» dependen del tiempo: se recalculan en cada cuadro.
    this.lastMetrics = this.metrics.compute(this.metricContext());
    const n = this.samplesSinceFrame;
    this.samplesSinceFrame = 0;
    const eventsTail = this.events.slice(-80);
    return {
      engineVersion: ENGINE_VERSION,
      profileVersion: this.profile.profileVersion,
      simTimeMs: t,
      wallTimeMs: this.clock.wallTimeMs,
      ventilation: this.ventilation,
      live: {
        paw: this.controller.paw,
        flowLps: this.controller.q,
        volTidalL: this.controller.volumenMedidoL,
        ppeakCurrent: this.controller.currentPpeak,
        phase: this.controller.phase,
        /** La última respiración completa terminó limitada por Plimit (indicador junto a Ppico; no es alarma, E-036). */
        plimitLimited: this.breaths.at(-1)?.plimitReached ?? false,
        respaldo: this.controller.respaldoActivo,
      },
      settings: { ...this.controller.settings },
      pending: this.controller.pending ? { ...this.controller.pending } : null,
      alarmLimits: { ...this.alarms.limits },
      metrics: this.lastMetrics,
      alarms: this.alarms.list(),
      alarmBar: this.alarms.bar(),
      procedure: {
        current: this.procedures.current,
        hold: this.controller.holdState,
        last: { ...this.procedures.last },
        o2: this.procedures.o2 ? { ...this.procedures.o2 } : null,
      },
      breathCount: this.breaths.length,
      audioPauseUntilMs: this.audioPauseUntilMs,
      truth: {
        vAbsL: this.patient.vTotal,
        pel: this.patient.pel(),
        pVisc: this.patient.pVisc,
        cLocal: this.patient.compliance(),
        recruited: this.patient.recruited,
        pmus: this.effort.pmusAt(t / 1000),
        ...this.esofagica(t / 1000, this.patient.vTotal, this.patient.pel(), this.effort.pmusAt(t / 1000)),
        chestWallL: chestWallCompliance(this.patient.params),
        vCircL: this.controller.vCirc,
        peepiEndExp: Math.max(0, this.patient.equilibratedPressure(this.breathVStart, this.breathV2Start) - this.controller.peepTarget),
        patient: { ...this.patient.params },
        effort: { ...this.effort.params },
        sensors: { ...this.o2.params },
        fio2Delivered: this.o2.delivered,
        gas: this.gas.state(t / 1000, gasParams(this.patient.params.gas), this.pausaEnCursoS()),
        oxy: this.oxygenation.state(),
        circ: this.circulation.state(
          circulationParams(this.patient.params.circulation),
          oxygenContent(this.oxygenation.pao2 ?? 0, gasParams(this.patient.params.gas).hbGdL),
          this.oxygenation.objetivoPao2 === null
            ? null
            : oxygenContent(this.oxygenation.objetivoPao2, gasParams(this.patient.params.gas).hbGdL),
        ),
      },
      samples: this.ring.last(n),
      eventsTail,
      trends: this.trends.slice(-600),
    };
  }
}
