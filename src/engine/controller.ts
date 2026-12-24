import type { BreathRecord, BreathType, ControllerPhase, CyclingCause, VcSettings } from '../domain/types';
import { deriveVcTiming, type DerivedTiming } from '../domain/validation';
import { sToMs } from '../domain/units';
import type { EffortGenerator } from './effort';
import { cardiacPressure, type PatientModel } from './patient';
import {
  constanteEspiratoria,
  indiceDeEstres,
  OCCLUSION_EFFORT_DROP_CMH2O,
  occlusionEffortOnset,
  P01_WINDOW_S,
  PLATEAU_DRIFT_RATE_CMH2O_S,
  PLATEAU_REVERSAL_CMH2O,
  plateauQuality,
} from './breathAnalysis';
import type { BreathAccum, ControllerEvent, HoldKind, HoldOutcome, HoldRequest, HoldRun } from './controllerTypes';
import {
  PEEP_REGULATOR_DROOP_CMH2O_S_L,
  PEEP_REGULATOR_TAU_S,
  thresholdCrossing,
  TRIGGER_MIN_PEEP_DROP_CMH2O,
  TRIGGER_PEEP_DWELL_S,
  TRIGGER_REFRACTORY_S,
  TRIGGER_DELAY_S,
} from './trigger';

export * from './ventilatorConstants';
import {
  SUPPORT_TI_MAX_S,
  PS_PRESSURE_CYCLE_CMH2O,
  MANUAL_BREATH_PAUSE_S,
  JOULES_PER_CMH2O_L,
  APNEA_BACKUP_RATE_PER_MIN,
  BACKUP_EXP_MIN_S,
  BACKUP_DELAY_AFTER_BACKUP_S,
  BACKUP_DELAY_AFTER_MODE_S,
  MIN_PAUSE_FOR_PPLAT_S,
  ACTUATOR_MAX_FLOW_LPS,
  PRESSURE_LOOP_GAIN,
  EXP_MAX_FLOW_LPS,
  DEFAULT_EXP_VALVE_OPEN_MS,
  DEFAULT_EXP_BRANCH_R_CMH2O_S_L,
  EXP_VALVE_OPEN_R_CMH2O_S_L,
  PEEPE_PRE_TRIGGER_S,
  PEEPE_TRACE_S,
  RISE_TIME_TAU_FRACTION,
  VC_COMPENSACION_PASO_MAX,
  P01_FLUJO_OCLUSION_LPS,
  P01_ESPIRACION_MIN_S,
  P01_ESPIRACIONES_MAX,
} from './ventilatorConstants';

const EPS = 1e-9;
const INSP_PHASES: ReadonlySet<ControllerPhase> = new Set(['inspFlow', 'inspLimited', 'inspPause', 'inspPressure', 'inspSupport']);

/**
 * Controlador de respiración A/C VC (P · dossier §13), familia de temporización «I:E, control de flujo apagado»
 * (D ficha 2014 «Familias de modos»; O en P1/P3 por la tecla I:E).
 * - Inspiración: fuente de flujo constante Q = VT/Tflow; integra V con el flujo REAL.
 * - Plimit (D JB72469XX): al alcanzarlo, el flujo se reduce para mantener Plimit el tiempo inspiratorio restante.
 * - Pmáx (D dossier [04] QRG SW10; corroborado por JB79437XX): alcanzarlo termina la inspiración y registra la causa.
 * - Pausa: oclusión (Q = 0); Pplat de ciclo sólo con pausa ≥ 0.1 s y meseta estable (P).
 * - Espiración: fuente de presión a PEEP; vaciamiento resuelto por la mecánica (auto-PEEP emergente).
 * - Bloqueos: fases ocluidas con resultado, calidad y hora (procedimiento, no dato regenerado).
 * Las transiciones se difieren al final de cada sub-paso para que la contabilidad de la respiración sea exacta.
 */
export class VcController {
  phase: ControllerPhase = 'standby';
  settings: VcSettings;
  pending: Partial<VcSettings> | null = null;
  timing: DerivedTiming;
  paw = 0;
  q = 0;
  /** Gas comprimido en el circuito (L): con `circuitCompliance` 0 se queda siempre en 0 y todo es como antes. */
  vCirc = 0;
  simT = 0;
  /** Último PEEPe medido al final de una espiración (cmH2O). */
  lastPeepe: number | null = null;
  private tPhase = 0;
  private tBreath = 0;
  private breathSeq = 0;
  private breath: BreathAccum | null = null;
  private holdRequest: HoldRequest | null = null;
  /** Última Pva de una espiración SIN ocluir: es la PEEPe de referencia de la respiración siguiente. */
  private lastExpPaw: number | null = null;
  private hold: HoldRun | null = null;
  /** Espiraciones que terminaron con la P0.1 en cola sin haber podido ocluir (disparó el paciente con flujo saliendo). */
  private p01Intentos = 0;
  private manualRequested = false;
  /** Disparo detectado y pendiente de servir cuando pase el retardo de respuesta. */
  private triggerPending: { atS: number; next: BreathType; delayS: number } | null = null;
  /** Demanda inspiratoria del paciente que el regulador de PEEP ya compensa (L/s): filtro de su acción integral (U-43). */
  private qDemandFilt = 0;
  /** Muestras (t, Paw) de la espiración en curso: de ahí sale la PEEPe anterior a la caída del esfuerzo. */
  private expPawTrace: { t: number; paw: number }[] = [];
  /** Tiempo continuo que esta espiración ha mantenido la Pva cerca de la PEEP (s). */
  private peepHeldS = 0;
  /** La espiración en curso ya demostró sostener presión de circuito (dwell alcanzado). Separar «nunca hubo
   * PEEP» (desconexión o fuga que el flujo de base no cubre) de «la Pva está baja AHORA» (esfuerzo que la
   * hunde) es lo que deja disparar umbrales por debajo de peep−DROP sin abrir una tormenta de autodisparos. */
  private peepDemostrada = false;
  /** Instante en que se detectó el disparo que terminó la espiración (null si no lo hubo). */
  private lastTriggerDetectedS: number | null = null;
  /** CPAP/PS: se declaró apnea y el ventilador está entregando respaldo hasta que el paciente vuelva a disparar. */
  private apnea = false;
  /**
   * CPAP/PS: el equipo pasó a su modo de respaldo, A/C PC con los ajustes de respaldo, por apnea o porque el VMesp cayó
   * bajo la mitad de su límite bajo. A diferencia de la apnea, no termina cuando el paciente vuelve a disparar: sigue
   * hasta que se confirma un modo (D, URM SW10 5-11 y la alarma «Backup ventilation on», 8-9). Los disparos del paciente
   * son entonces respiraciones asistidas por presión, no de soporte.
   */
  private respaldo: 'apnea' | 'vmesp' | null = null;
  /** Cuándo terminó el último respaldo y cuándo se confirmó un modo por última vez (s): de ellos cuentan sus retardos. */
  private finRespaldoT = Number.NEGATIVE_INFINITY;
  private modoConfirmadoT = Number.NEGATIVE_INFINITY;
  private events: ControllerEvent[] = [];
  private transition: (() => void) | null = null;
  /**
   * Compensación del VT en volumen control (U-19, E-124): ganancia del flujo de la próxima respiración. Sube cuando Plimit
   * dejó el VT corto, se mantiene mientras hace falta y vuelve a 1 en cuanto una respiración entrega sin tocar Plimit.
   */
  private ganVc = 1;

  constructor(
    private readonly patient: PatientModel,
    private readonly effort: EffortGenerator,
    settings: VcSettings,
  ) {
    this.settings = { ...settings };
    this.timing = deriveVcTiming(this.settings);
  }

  drainEvents(): ControllerEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  get currentBreathId(): string | null {
    return this.breath?.breathId ?? null;
  }
  /** Causa del respaldo en curso (CPAP/PS), o null si el equipo ventila en su modo. */
  get respaldoActivo(): 'apnea' | 'vmesp' | null {
    return this.respaldo;
  }
  /** Desde cuándo (s) puede volver a entrar el respaldo por esa causa, según los retardos del equipo. */
  private respaldoPermitidoDesde(causa: 'apnea' | 'vmesp'): number {
    return Math.max(this.finRespaldoT + BACKUP_DELAY_AFTER_BACKUP_S, this.modoConfirmadoT + BACKUP_DELAY_AFTER_MODE_S[causa]);
  }
  /** ¿Retiene un retardo del equipo la entrada al respaldo por esa causa? */
  respaldoRetenido(causa: 'apnea' | 'vmesp'): boolean {
    return this.simT + EPS < this.respaldoPermitidoDesde(causa);
  }
  /** Pasa al respaldo (sólo en CPAP/PS, si no lo estaba ya y si ningún retardo lo retiene). */
  entrarEnRespaldo(causa: 'apnea' | 'vmesp'): void {
    if (this.settings.mode !== 'CPAP_PS' || this.respaldo || this.respaldoRetenido(causa)) return;
    this.respaldo = causa;
    this.events.push({ type: 'backupStarted', simTimeS: this.simT, cause: causa });
  }
  /** Confirmar un modo termina el respaldo: se vuelve a los ajustes del modo programado. Sus retardos cuentan desde aquí. */
  salirDeRespaldo(): void {
    this.modoConfirmadoT = this.simT;
    if (!this.respaldo) return;
    this.respaldo = null;
    this.finRespaldoT = this.simT;
    this.events.push({ type: 'backupEnded', simTimeS: this.simT });
  }

  get currentBreathSequence(): number {
    return this.breathSeq;
  }
  get peepTarget(): number {
    return this.settings.peep === 'off' ? 0 : this.settings.peep;
  }
  get currentPpeak(): number | null {
    if (!this.breath) return null;
    return Number.isFinite(this.breath.ppeak) ? this.breath.ppeak : null;
  }
  get holdState(): { kind: HoldKind; procedureId: string; phase: 'queued' | 'running'; elapsedS: number; durationS: number } | null {
    if (this.hold)
      return {
        kind: this.hold.req.kind,
        procedureId: this.hold.req.procedureId,
        phase: 'running',
        elapsedS: this.tPhase,
        durationS: this.hold.req.durationS,
      };
    if (this.holdRequest)
      return {
        kind: this.holdRequest.kind,
        procedureId: this.holdRequest.procedureId,
        phase: 'queued',
        elapsedS: 0,
        durationS: this.holdRequest.durationS,
      };
    return null;
  }

  /** Aplica cambios: Pmáx y FiO2 de inmediato (P); el resto queda pendiente hasta la siguiente respiración (P, U-06). */
  applySettings(changes: Partial<VcSettings>): void {
    const immediate: Partial<VcSettings> = {};
    const deferred: Partial<VcSettings> = {};
    for (const [k, v] of Object.entries(changes) as [keyof VcSettings, unknown][]) {
      if (k === 'pmax' || k === 'fio2') (immediate as Record<string, unknown>)[k] = v;
      else (deferred as Record<string, unknown>)[k] = v;
    }
    if (Object.keys(immediate).length) {
      this.settings = { ...this.settings, ...immediate };
      this.events.push({ type: 'settingsApplied', changes: immediate, simTimeS: this.simT, breathId: this.breath?.breathId ?? '' });
    }
    if (Object.keys(deferred).length) {
      this.pending = { ...(this.pending ?? {}), ...deferred };
      if (this.phase === 'standby') this.flushPending('');
    }
  }

  private flushPending(breathId: string): void {
    if (!this.pending) return;
    const changes = this.pending;
    this.pending = null;
    this.settings = { ...this.settings, ...changes };
    this.timing = deriveVcTiming(this.settings);
    // Con otro VT, otro tiempo, otro Plimit u otro modo, la compensación aprendida ya no vale.
    if (['vt', 'rr', 'ie', 'pausePct', 'plimit', 'mode'].some((k) => k in changes)) this.ganVc = 1;
    this.events.push({ type: 'settingsApplied', changes, simTimeS: this.simT, breathId });
    // Fuera de CPAP/PS no hay respaldo que mantener.
    if (this.settings.mode !== 'CPAP_PS') this.salirDeRespaldo();
  }

  startVentilation(): void {
    // Al salir de espera el ventilador presuriza el circuito a PEEP antes de la primera respiración (P: instantáneo).
    // Si no, el pulmón quedaría a presión ambiente mientras la interfaz declara PEEP, y la primera Cstat saldría falsa.
    if (this.phase === 'standby') {
      this.patient.equilibrateTo(this.peepTarget);
      this.effort.volumenImpuesto(this.patient.vTotal);
    }
    this.paw = this.peepTarget;
    this.lastExpPaw = this.peepTarget;
    if (this.phase !== 'standby') return;
    if (this.settings.mode === 'CPAP_PS') {
      // Sin frecuencia programada no hay respiración que entregar: se espera al disparo del paciente o al respaldo.
      this.esperarDisparo();
      return;
    }
    this.startBreath('mandatory');
  }

  /** CPAP/PS: espiración sin respiración en curso, a la espera del paciente; los temporizadores de respaldo corren desde aquí. */
  private esperarDisparo(): void {
    this.triggerPending = null;
    this.qDemandFilt = 0;
    this.expPawTrace = [];
    this.peepHeldS = 0;
    this.peepDemostrada = false;
    this.lastTriggerDetectedS = null;
    this.breath = null;
    this.phase = 'exp';
    this.tPhase = 0;
    this.tBreath = 0;
  }

  enterStandby(): void {
    if (this.phase === 'standby') return;
    this.ganVc = 1;
    if (this.hold) this.finishHold(true, false, 'standby');
    this.holdRequest = null;
    this.manualRequested = false;
    this.breath = null; // la respiración en curso se descarta (causa standby); no se registra como completa
    this.apnea = false;
    this.respaldo = null;
    this.triggerPending = null;
    this.qDemandFilt = 0;
    this.expPawTrace = [];
    this.peepHeldS = 0;
    this.peepDemostrada = false;
    this.lastTriggerDetectedS = null;
    this.phase = 'standby';
    this.tPhase = 0;
    this.paw = 0;
    this.q = 0;
  }

  requestHold(req: HoldRequest): { accepted: boolean; reason?: string } {
    if (this.phase === 'standby') return { accepted: false, reason: 'En espera: no hay ventilación' };
    if (this.hold || this.holdRequest) return { accepted: false, reason: 'Ya hay un bloqueo en cola o en curso' };
    // En CPAP/PS, a la espera del primer disparo, no hay respiración que ocluir al final de su espiración: aceptarlo
    // dejaba la orden en cola para siempre, sin ventilar y con el flujo en NaN (auditoría).
    if (req.kind === 'expHold' && !this.breath)
      return { accepted: false, reason: 'Sin respiración en curso: pide el bloqueo espiratorio después del primer ciclo' };
    if (req.kind === 'p01' && !this.breath)
      return { accepted: false, reason: 'Sin respiración en curso: pide la P0.1 después del primer ciclo' };
    this.holdRequest = req;
    this.p01Intentos = 0;
    return { accepted: true };
  }

  /** Cancelación idempotente: sin bloqueo en cola ni en curso no hace nada y devuelve false. */
  cancelHold(): boolean {
    if (this.hold) {
      this.finishHold(true, true);
      return true;
    }
    if (this.holdRequest) {
      this.holdRequest = null;
      return true;
    }
    return false;
  }

  requestManualBreath(): { accepted: boolean; reason?: string } {
    if (this.phase === 'standby') return { accepted: false, reason: 'En espera: no hay ventilación' };
    if (this.hold || this.holdRequest) return { accepted: false, reason: 'Bloqueo en cola o en curso' };
    // Se acepta también durante la inspiración: se entrega tras la pausa de 0,25 s de la espiración siguiente (D).
    if (this.manualRequested) return { accepted: false, reason: 'Ya hay una respiración manual pedida' };
    this.manualRequested = true;
    return { accepted: true };
  }

  /**
   * Muestras de los instantes en que se resolvió un evento dentro del paso fijo. El anillo de la curva sólo guarda una
   * muestra por paso, al final, así que un cruce de Pmáx o de Plimit a mitad de paso quedaba fuera del dibujo: la
   * métrica Ppico publicaba un valor que no aparecía en ninguna muestra de la pantalla. Con Pmáx 7 y PEEP 5 el equipo
   * mostraba Ppico 7 con la curva plana en 5. Aquí se recogen esos instantes para que el simulador los dibuje.
   */
  readonly substepSamples: { tS: number; paw: number; q: number; vAbsL: number; vMedidoL: number; pel: number }[] = [];

  /**
   * Volumen que mide el equipo desde el inicio de la respiración en curso (L): la integral con signo del flujo de su
   * sensor, lo entregado menos lo que vuelve (VTi − VTe acumulados). Es lo que dibuja la curva de volumen del ventilador
   * (URM SW10, 9-8: las curvas muestran los datos que recibe el ventilador). Con fuga la rama espiratoria no vuelve a
   * cero y el equipo la reinicia al empezar la respiración siguiente; sin fuga ni circuito es el volumen del pulmón.
   */
  get volumenMedidoL(): number {
    return this.breath ? this.breath.vtInsp - this.breath.vtExp : 0;
  }

  /** Avanza un paso fijo dt (s). Los eventos programados se resuelven con sub-pasos exactos. */
  step(dt: number): void {
    this.substepSamples.length = 0;
    let remaining = dt;
    let guard = 0;
    while (remaining > EPS && guard++ < 128) {
      if (guard === 128) {
        this.events.push({ type: 'stepGuardExhausted', simTimeS: this.simT, phase: this.phase });
        this.simT += remaining;
        break;
      }
      const tEvent = this.timeToScheduledEvent();
      const h = Math.min(remaining, tEvent);
      const used = this.integrate(h);
      this.account(used);
      remaining -= used;
      // Sólo los cortes interiores: el final del paso lo publica el simulador como muestra regular.
      if (remaining > EPS)
        this.substepSamples.push({
          tS: this.simT,
          paw: this.paw,
          q: this.q,
          vAbsL: this.patient.vTotal,
          vMedidoL: this.volumenMedidoL,
          pel: this.patient.pel(),
        });
      if (this.transition) {
        const fn = this.transition;
        this.transition = null;
        fn();
        continue;
      }
      if (this.timeToScheduledEvent() <= EPS) this.onScheduledEvent();
    }
  }

  /** Contabilidad exacta del sub-paso integrado sobre la fase y la respiración vigentes. */
  private account(used: number): void {
    this.simT += used;
    this.effort.muscleStep(used, this.simT, this.patient.vTotal);
    this.tPhase += used;
    if (INSP_PHASES.has(this.phase)) this.tBreath += used;
    const b = this.breath;
    if (!b) return;
    b.pawIntegral += this.paw * used;
    if (this.phase === 'exp' || this.phase === 'holdExp') b.tExpActual += used;
    else if (INSP_PHASES.has(this.phase)) b.tInspActual += used;
    if (INSP_PHASES.has(this.phase)) {
      b.ppeak = Math.max(b.ppeak, this.paw);
      // Energía entregada: presión de vía aérea por el volumen que entra en este sub-paso (Gattinoni 2016 define la
      // potencia mecánica como esa integral por la frecuencia). El gas que sale por la válvula durante una
      // inspiración por presión (flujo negativo) no cuenta: no es trabajo sobre el pulmón.
      if (this.q > 0) b.energyInsp += this.paw * this.q * used;
    }
    // Mientras entra gas se va guardando el par (Paw, Q) del instante. Cuando la fase deja de dar flujo, lo último
    // guardado es exactamente lo que había justo antes de ocluir, que es lo que la resistencia necesita: el salto de
    // presión que desaparece al parar el flujo, dividido por ese flujo.
    if (this.phase === 'inspFlow' || this.phase === 'inspLimited' || this.phase === 'inspPressure' || this.phase === 'inspSupport') {
      b.pawAtFlowEnd = this.paw;
      b.qAtFlowEnd = this.q;
    }
    // Espiración: el par (volumen que queda, flujo que sale). En un vaciamiento pasivo de un compartimento son
    // proporcionales, y la constante de proporcionalidad es el tiempo que tarda en salir el 63 %.
    if (this.phase === 'exp') {
      b.expSamples.push({ vAbsL: this.patient.vTotal, qLps: this.q, tS: this.simT });
      if (Math.abs(this.effortAt(this.simT)) > 0.05) b.effortInExp = true;
    }
  }

  private timeToScheduledEvent(): number {
    const t = this.timing;
    switch (this.phase) {
      case 'inspFlow': {
        const b = this.breath;
        const fin = Math.max(0, t.tFlowS - this.tBreath);
        // Con el flujo compensado, el volumen programado llega antes del fin del tiempo de flujo: ahí acaba la entrega.
        if (b && b.ganVc > 1 && b.vtSetL !== null) return Math.min(fin, Math.max(0, (b.vtSetL - b.vtInsp) / b.qVc));
        return fin;
      }
      case 'inspLimited':
        return Math.max(0, t.tInspS - this.tBreath);
      case 'inspPause':
        return Math.max(0, t.tInspS - this.tBreath);
      case 'inspPressure':
      case 'inspSupport':
        return Math.max(0, (this.breath?.tInspTargetS ?? t.tInspS) - this.tBreath);
      case 'holdInsp':
      case 'holdExp':
        // P0.1 con esfuerzo detectado: la oclusión acaba 100 ms después de su inicio, aunque pase de la espera máxima.
        return Math.max(0, (this.hold?.p01FinS ?? this.hold?.req.durationS ?? 0) - this.tPhase);
      // El temporizador de FR gobierna la siguiente obligatoria: el tiempo no usado por una inspiración acortada (Pmáx) va a la espiración (P).
      case 'exp': {
        const pendiente = this.triggerPending
          ? Math.max(0, this.triggerPending.atS + this.triggerPending.delayS - this.simT)
          : Number.POSITIVE_INFINITY;
        const plazo = this.settings.mode === 'CPAP_PS' ? this.plazoDeRespaldo() : t.tCycleS;
        return Math.min(pendiente, Math.max(0, plazo - this.tBreath - this.tPhase));
      }
      default:
        return Number.POSITIVE_INFINITY;
    }
  }

  /** Sólo el músculo: lo que decide si hubo esfuerzo durante una maniobra o una fase. */
  private effortAt = (tS: number): number => this.effort.pmusAt(tS);
  /** Latido: presión sinusoidal a la frecuencia cardíaca, si el paciente la tiene (los casos clínicos). */
  private cardiacAt = (tS: number): number => cardiacPressure(this.patient.params, tS);
  /** Frecuencia angular del latido (rad/s), 0 sin latido. */
  private omegaCardiaca(): number {
    const c = this.patient.params.cardiac;
    return c && c.amplitude > 0 ? 2 * Math.PI * c.hz : 0;
  }
  /** Lo que mueve el pulmón: músculo más latido. */
  private pmusAt = (tS: number): number => this.effort.pmusAt(tS) + this.cardiacAt(tS);
  /**
   * Una maniobra se lee promediando un ciclo cardíaco entero, como la lee el clínico sobre una meseta que late: cada
   * muestra pasa a ser la media del último período. Sin latido, las muestras quedan como están.
   */
  private sinLatido(samples: { t: number; paw: number }[]): { t: number; paw: number }[] {
    const c = this.patient.params.cardiac;
    if (!c || !(c.amplitude > 0) || samples.length < 2) return samples;
    const periodo = 1 / c.hz;
    // Integral acumulada por trapecios: la media de un período exacto, con el borde interpolado, borra la sinusoide.
    const integral = [0];
    for (let i = 1; i < samples.length; i++)
      integral.push(integral[i - 1]! + ((samples[i]!.paw + samples[i - 1]!.paw) / 2) * (samples[i]!.t - samples[i - 1]!.t));
    const integralEn = (t: number): number => {
      let j = 1;
      while (j < samples.length - 1 && samples[j]!.t < t) j++;
      const a = samples[j - 1]!,
        b = samples[j]!;
      const u = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
      const pawT = a.paw + u * (b.paw - a.paw);
      return integral[j - 1]! + ((a.paw + pawT) / 2) * (t - a.t);
    };
    const out: { t: number; paw: number }[] = [];
    for (let i = 0; i < samples.length; i++) {
      const t = samples[i]!.t;
      if (t - samples[0]!.t < periodo - 1e-9) continue;
      out.push({ t, paw: (integral[i]! - integralEn(t - periodo)) / periodo });
    }
    return out.length >= 2 ? out : samples;
  }

  /** Ganancia del lazo de presión (L/s² por cmH2O) del equipo; 0 = fuente ideal del banco analítico. */
  private gananciaLazo(): number {
    return this.patient.params.pressureLoopGain ?? PRESSURE_LOOP_GAIN;
  }

  /**
   * (De)compresión del circuito tras una fase de presión: la presión del nodo fija el objetivo `Cc·Py` y el cambio se
   * reparte a razón del tope del actuador, para que la apertura espiratoria no sea un pico infinito. Devuelve el
   * volumen transferido: el sensor de la máquina lo ve como flujo `delta/h`. No cambia Py (simplificación declarada).
   */
  private circuitTransfer(pyEnd: number, h: number, qOther = 0, qMax = ACTUATOR_MAX_FLOW_LPS): number {
    const cc = this.patient.circuitComplianceL;
    if (cc <= 0 || !(h > 0)) return 0;
    // El gas comprimido comparte la válvula con el flujo del pulmón: el flujo total del sensor no supera el tope del
    // actuador, así que la transferencia se recorta al margen que deja qOther (y la descompresión tarda varios pasos).
    const cap = qMax * h;
    const delta = Math.max(-cap - qOther * h, Math.min(cap - qOther * h, cc * pyEnd - this.vCirc));
    this.vCirc += delta;
    return delta;
  }

  /**
   * Con el circuito ocluido (pausa o bloqueo), el gas comprimido pasa del circuito al pulmón hasta equilibrar
   * presiones: py tal que `Palv(v + vCirc − Cc·py) − Pmus = py`, y el gas total `v + vCirc` se conserva. El intercambio
   * es casi instantáneo (tau = R_eq·Cc ≪ h), así que se resuelve por bisección en cada paso de la oclusión (simplificación
   * declarada: el flujo de transferencia no se dibuja en el sensor).
   *
   * El punto de partida es el gas que de verdad hay en el circuito (`vCirc`), no la Pva del paso anterior: con tejido
   * viscoelástico esa Pva incluye Pvisc, que no es presión del gas comprimido, y cada paso de una oclusión creaba o
   * destruía Cc·Pvisc de gas hasta divergir (auditoría: +1,6 L en un bloqueo de 2 s con Cc 2 y E2 3).
   *
   * Devuelve lo que el latido baja la Pva en este paso: sin circuito, el latido entero; con circuito, la diferencia entre
   * el equilibrio sin latido y con él, con el mismo gas (≈ latido/(1 + Cc·E): el circuito reparte también el latido).
   */
  private occludeCircuit(h: number): number {
    const latido = this.cardiacAt(this.simT + h);
    const cc = this.patient.circuitComplianceL;
    if (cc <= 0 || !(h > 0)) return latido;
    const p = this.patient;
    const gas = this.vCirc;
    const pm = this.pmusAt(this.simT + h);
    // Presión del pulmón al recibir dV, la misma que publicará la Pva: con una unidad incluye el elemento viscoelástico
    // (cuerpo de Maxwell: un salto de volumen carga el resorte E2); con dos, absorbCompressed relaja al instante y queda
    // la estática equilibrada.
    const pAlv = (dV: number): number => (p.hasSecond ? p.equilibratedPressure(p.v + dV, p.v2) : p.pel(p.v + dV));
    const equilibrio = (pmus: number): number => {
      const f = (py: number): number => pAlv(gas - cc * py) - pmus - py;
      const py0 = gas / cc;
      let lo = py0 - 20,
        hi = py0 + 20;
      for (let i = 0; i < 60 && f(lo) < 0; i++) lo -= Math.max(1, Math.abs(lo));
      for (let i = 0; i < 60 && f(hi) > 0; i++) hi += Math.max(1, Math.abs(hi));
      for (let i = 0; i < 48; i++) {
        const mid = (lo + hi) / 2;
        if (f(mid) > 0) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    };
    const py = equilibrio(pm);
    const dV = gas - cc * py;
    if (Math.abs(dV) > 1e-12) {
      p.absorbCompressed(dV);
      this.vCirc = gas - dV; // lo que sale del circuito es exactamente lo que entra al pulmón
    }
    return latido === 0 ? 0 : equilibrio(pm - latido) - py;
  }

  /** Integra hasta h segundos en la fase actual; devuelve el tiempo efectivamente integrado (menor si hubo cruce de umbral). */
  private integrate(h: number): number {
    // Un paso del integrador en la fase en curso: cada fase tiene su física y su propio método.
    switch (this.phase) {
      case 'standby':
        return this.integrarEspera(h);
      case 'inspFlow':
        return this.integrarFlujo(h);
      case 'inspPressure':
      case 'inspSupport':
        return this.integrarPresion(h);
      case 'inspLimited':
        return this.integrarLimitada(h);
      case 'inspPause':
      case 'holdInsp':
      case 'holdExp':
        return this.integrarOcluida(h);
      case 'exp':
        return this.integrarEspiracion(h);
      default:
        return h;
    }
  }

  /** En espera: la vía aérea a presión ambiente. */
  private integrarEspera(h: number): number {
    const p = this.patient;
    const { qEnd, qLeakEnd } = p.integratePressureSource(0, this.pmusAt, this.simT, h);
    this.paw = 0;
    const delta = this.circuitTransfer(0, h, qEnd + qLeakEnd);
    this.q = qEnd + qLeakEnd + (h > 0 ? delta / h : 0);
    return h;
  }

  /** Inspiración de volumen control: fuente de flujo hasta Plimit o Pmáx. */
  private integrarFlujo(h: number): number {
    const p = this.patient;
    const s = this.settings;
    const qCmd = this.breath?.qVc ?? this.timing.qTargetLps;
    const cc = p.circuitComplianceL;
    if (cc > 0) {
      // Circuito compresible: el sensor es de la máquina, así que lo ordenado (qCmd) es flujo de pulmón más
      // compresión. El nodo Py resuelve Paw(qPulmón) = Py con qPulmón = qCmd − Cc·(Py − PyPrev)/Δt: función
      // decreciente en Py, raíz única por bisección (los límites se evalúan sobre esa misma Py).
      const pyPrev = this.paw;
      const nodo = (dt: number, vEst: number, pmus: number): number => {
        const f = (py: number): number => p.pawForFlow(qCmd - (cc * (py - pyPrev)) / dt, pmus, vEst) - py;
        let lo = Math.min(pyPrev, p.pel(vEst)) - 30,
          hi = Math.max(pyPrev, p.pel(vEst)) + 80;
        for (let i = 0; i < 60 && f(lo) < 0; i++) lo -= Math.max(1, Math.abs(lo));
        for (let i = 0; i < 60 && f(hi) > 0; i++) hi += Math.max(1, Math.abs(hi));
        for (let i = 0; i < 48; i++) {
          const mid = (lo + hi) / 2;
          if (f(mid) > 0) lo = mid;
          else hi = mid;
        }
        return (lo + hi) / 2;
      };
      const paw0 = nodo(h * 1e-3, p.v, this.pmusAt(this.simT)); // la presión de nodo casi instantánea al entrar el flujo
      const paw1 = nodo(h, p.v + qCmd * h, this.pmusAt(this.simT + h));
      const { frac, hit } = thresholdCrossing(paw0, paw1, s.plimit, s.pmax);
      const used = Math.max(0, Math.min(h, frac * h));
      const py = nodo(Math.max(used, 1e-9), p.v, this.pmusAt(this.simT + used));
      const qLung = qCmd - (cc * (py - pyPrev)) / Math.max(used, 1e-9);
      p.integrateFlowSource(qLung, used, this.pmusAt(this.simT));
      this.vCirc += cc * (py - pyPrev);
      this.paw = py;
      if (this.breath) this.breath.vtInsp += qCmd * used; // VTi de pantalla: lo que entregó la máquina
      this.q = used > 0 || hit !== 'plimit' ? qCmd : Math.max(0, p.flowForPaw(s.plimit, this.pmusAt(this.simT), p.v));
      if (this.breath && used > 0) {
        this.breath.flowSamples.push({ t: this.tBreath, paw: this.paw });
        if (Math.abs(this.effortAt(this.simT)) > 0.05) this.breath.effortInFlow = true;
      }
      if (hit === 'pmax') {
        this.paw = s.pmax;
        this.transition = () => this.onPmax();
      } else if (hit === 'plimit') {
        this.paw = s.plimit;
        this.transition = () => this.onPlimit();
      }
      return used;
    }
    const paw0 = p.pawForFlow(qCmd, this.pmusAt(this.simT), p.v);
    const paw1 = p.pawForFlow(qCmd, this.pmusAt(this.simT + h), p.v + qCmd * h);
    const { frac, hit } = thresholdCrossing(paw0, paw1, s.plimit, s.pmax);
    const used = Math.max(0, Math.min(h, frac * h));
    const { dV } = p.integrateFlowSource(qCmd, used, this.pmusAt(this.simT));
    if (this.breath) this.breath.vtInsp += dV;
    // Si la presión ya está en Plimit al empezar, no entra el flujo ordenado: el del instante es el que deja pasar
    // Plimit (el de la fase limitada). Antes se anotaba el ordenado y la curva mostraba un pico que nunca entró.
    this.q = used > 0 || hit !== 'plimit' ? qCmd : Math.max(0, p.flowForPaw(s.plimit, this.pmusAt(this.simT), p.v));
    this.paw = p.pawForFlow(qCmd, this.pmusAt(this.simT + used), p.v);
    if (this.breath && used > 0) {
      this.breath.flowSamples.push({ t: this.tBreath, paw: this.paw });
      if (Math.abs(this.effortAt(this.simT)) > 0.05) this.breath.effortInFlow = true;
    }
    // En el instante del cruce la presión de vía aérea es exactamente el umbral: la válvula actúa allí (no se registra
    // la presión hipotética que habría producido el flujo completo).
    if (hit === 'pmax') {
      this.paw = s.pmax;
      this.transition = () => this.onPmax();
    } else if (hit === 'plimit') {
      this.paw = s.plimit;
      this.transition = () => this.onPlimit();
    }
    return used;
  }

  /** Inspiración por presión (A/C PC, respaldo) o de soporte: lazo de presión con la válvula inspiratoria. */
  private integrarPresion(h: number): number {
    const p = this.patient;
    const s = this.settings;
    // A/C PC (D JB72469XX: presión objetivo = PEEP + Pinsp; alto flujo inicial que decae; rampa D ficha 2014, forma exponencial P).
    // CPAP/PS: la misma fuente de presión con PEEP + PS (D ficha 2014), ciclada por la caída del flujo (más abajo).
    // Una sola «Rampa» por modo: en PC es el Rise Time y en CPAP/PS hace de PS Rise Time (el equipo tiene las dos por
    // separado, 100 y 50 ms de fábrica, URM SW10 11-9; aquí el diálogo de cada modo muestra la suya).
    const rise = s.riseMs / 1000;
    const pAbove = this.breath?.pAbove ?? s.pinsp;
    // Rampa de primer orden: el tiempo de rampa es el que tarda en llegar al 90 % (D), forma exponencial P.
    const tauRise = rise / RISE_TIME_TAU_FRACTION; // 0 → escalón
    const targetAt = (tb: number): number => this.peepTarget + pAbove * (rise > 0 ? 1 - Math.exp(-tb / tauRise) : 1);
    const tb0 = this.tBreath;
    const b0 = this.breath;
    // Sub-pasos de 1 ms mientras dura la rampa o mientras la válvula limita: el flujo servible cambia rápido.
    const nSub = (rise > 0 && tb0 < rise) || b0?.valvulaLimita ? Math.max(1, Math.ceil(h / 0.001)) : 1;
    let limito = false;
    let dVtot = 0;
    let dVLeakTot = 0;
    let qLast = 0;
    let pawLast = targetAt(tb0 + h);
    const hs = h / nSub;
    let dVexp = 0;
    for (let i = 0; i < nSub; i++) {
      const tb = tb0 + (i + 1) * hs;
      const tg = targetAt(tb);
      // Fuente de presión con el flujo que la válvula alcanza a servir dentro del integrador: si ese tope actúa, la
      // presión queda por debajo del objetivo y el error acelera la válvula (lazo de ganancia finita).
      const tope = Math.min(ACTUATOR_MAX_FLOW_LPS, b0?.qValvula ?? ACTUATOR_MAX_FLOW_LPS);
      // En soporte la válvula inspiratoria no admite flujo de vuelta: si el paciente empuja, la Pva sube (ciclado por presión).
      const r = p.integratePressureSource(tg, this.pmusAt, this.simT + i * hs, hs, this.phase === 'inspSupport', tope);
      if (r.clamped && b0 && r.qEnd + r.qLeakEnd > 0) {
        limito = true;
        b0.qValvula = Math.min(ACTUATOR_MAX_FLOW_LPS, b0.qValvula + this.gananciaLazo() * Math.max(0, tg - r.pyEnd) * hs);
      }
      if (r.dV >= 0) dVtot += r.dV;
      else dVexp -= r.dV; // flujo negativo (válvula espiratoria activa tras bajar la PEEP): cuenta como espirado, nunca VTi negativo
      dVLeakTot += r.dVLeak;
      qLast = r.qEnd + r.qLeakEnd; // lo que mide el ventilador: al pulmón y a la fuga
      pawLast = r.clamped ? r.pyEnd : tg;
    }
    // El circuito compresible también entrega/recoge gas por el sensor de la máquina (la fuente de presión no lo mueve).
    // El gas comprimido comparte el mismo presupuesto del actuador que el flujo al pulmón+fuga: sin qOther el
    // sensor podía mostrar 2×160 L/min (320) — un tope para cada gasto es como no tener tope.
    if (b0) b0.valvulaLimita = limito;
    const delta = this.circuitTransfer(pawLast, h, qLast, b0 ? Math.min(ACTUATOR_MAX_FLOW_LPS, b0.qValvula) : ACTUATOR_MAX_FLOW_LPS);
    if (this.breath) {
      this.breath.vtInsp += dVtot + dVLeakTot + Math.max(0, delta); // VTi de pantalla: lo entregado, fuga incluida
      this.breath.vtExp += dVexp + Math.max(0, -delta);
    }
    this.q = qLast + (h > 0 ? delta / h : 0);
    this.paw = pawLast;
    if (this.paw >= s.pmax) this.transition = () => this.onPmax();
    else if (this.phase === 'inspSupport' && this.breath) {
      // Ciclado por flujo (D ficha 2014 «Trigger Espiratorio: % de flujo pico»): pasada la rampa se registra el flujo pico y
      // la inspiración termina cuando el flujo ya cayó al porcentaje programado. Con el flujo aún subiendo no hay pico
      // que comparar; el tope de tiempo (SUPPORT_TI_MAX_S) lo pone el temporizador de la fase.
      const b = this.breath;
      if (tb0 + h >= rise) b.qPeak = Math.max(b.qPeak, qLast);
      if (this.paw > this.peepTarget + pAbove + PS_PRESSURE_CYCLE_CMH2O) this.transition = () => this.endInspiration('pressure');
      else if (b.qPeak > 1e-6 && qLast < b.qPeak - 1e-9 && qLast <= s.expTriggerPct * b.qPeak)
        this.transition = () => this.endInspiration('flow');
    }
    return h;
  }

  /** Inspiración de volumen control sostenida en Plimit. */
  private integrarLimitada(h: number): number {
    const p = this.patient;
    const s = this.settings;
    const qCheck = p.flowForPaw(s.plimit, this.pmusAt(this.simT), p.v);
    if (qCheck <= 0) {
      // La válvula inspiratoria no admite flujo negativo: sistema ocluido. Misma física que una pausa, así que
      // el elemento viscoelástico relaja y el gas se redistribuye igual que allí.
      this.q = 0;
      p.integrateFlowSource(0, h, this.pmusAt(this.simT));
      this.occludeCircuit(h);
      this.paw = p.pawForFlow(0, this.pmusAt(this.simT + h));
      if (this.paw >= s.pmax) {
        this.transition = () => this.onPmax();
        return 0;
      }
      return h;
    }
    const { dV, dVLeak, qEnd, qLeakEnd } = p.integratePressureSource(s.plimit, this.pmusAt, this.simT, h, true); // válvula de un solo sentido: Q ≥ 0
    const delta = this.circuitTransfer(s.plimit, h, qEnd + qLeakEnd);
    if (this.breath) {
      this.breath.vtInsp += dV + dVLeak + Math.max(0, delta);
      this.breath.vtExp += Math.max(0, -delta);
    }
    this.q = qEnd + qLeakEnd + (h > 0 ? delta / h : 0);
    this.paw = s.plimit;
    // Con el flujo compensado el VT puede completarse bajo Plimit: entregado, el resto de la inspiración es pausa.
    const bv = this.breath;
    if (bv && bv.ganVc > 1 && bv.vtSetL !== null && bv.vtInsp >= bv.vtSetL)
      this.transition = () => {
        this.phase = 'inspPause';
        this.tPhase = 0;
      };
    return h;
  }

  /** Pausa y bloqueos: el circuito ocluido. */
  private integrarOcluida(h: number): number {
    const p = this.patient;
    const s = this.settings;
    this.q = 0;
    // El músculo se lee antes de integrar: el generador puede cambiar de período a mitad de paso y una consulta
    // retrospectiva devolvería 0. El latido se suma aparte y no cuenta como esfuerzo.
    const effortStart = this.effortAt(this.simT);
    const pmusStart = effortStart + this.cardiacAt(this.simT);
    p.integrateFlowSource(0, h, pmusStart); // oclusión del ventilador: puede salir gas por fuga y redistribuirse entre unidades
    const latidoEnPva = this.occludeCircuit(h); // el gas comprimido en el circuito pasa al pulmón y la meseta cae un poco más
    // Con dos unidades la presión de la vía aérea es la del NODO (media ponderada por conductancias), no la de una de ellas.
    const effortEnd = this.effortAt(this.simT + h);
    const pmusEnd = effortEnd + this.cardiacAt(this.simT + h);
    this.paw = p.pawForFlow(0, pmusEnd);
    const effortDuringOcclusion = Math.max(Math.abs(effortStart), Math.abs(effortEnd)) > 0.05;
    if (this.phase === 'inspPause' && this.breath) {
      this.breath.pauseSamples.push({ t: this.tPhase + h, paw: this.paw });
      if (effortDuringOcclusion) this.breath.effortDuringPause = true;
    }
    if (this.hold) {
      // Con lo que el latido baja la Pva en ese instante: el simulador lo conoce y la lectura del esfuerzo lo resta (un
      // equipo real, no). Con circuito compresible no es el latido entero: el circuito lo reparte como al músculo.
      this.hold.samples.push({ t: this.tPhase + h, paw: this.paw, latido: latidoEnPva });
      // Toda la maniobra, incluido el arranque que el filtro de estabilidad descarta.
      if (effortDuringOcclusion) this.hold.effortDuringHold = true;
      if (this.paw >= s.pmax) this.hold.pmaxHit = true;
      if (this.hold.req.kind === 'p01') this.vigilarEsfuerzoOcluido(this.hold);
    }
    if (this.phase === 'inspPause' && this.paw >= s.pmax) this.transition = () => this.onPmax();
    return h;
  }

  /**
   * P0.1 en curso: se busca el esfuerzo en la Pva ocluida, sólo con lo que vería el equipo (la presión). Con un inicio
   * visible, la oclusión termina 100 ms después (o ya, si la detección llegó más tarde: un esfuerzo lento cruza el
   * umbral pasados los 100 ms), aunque su base no valga: entonces la lectura sale inválida con el motivo. Ese inicio se
   * guarda en `p01Scan` y es el que se publica.
   */
  private vigilarEsfuerzoOcluido(hold: HoldRun): void {
    if (hold.p01FinS !== null) return;
    const ultima = hold.samples.at(-1);
    const pva = ultima ? ultima.paw + (ultima.latido ?? 0) : this.paw; // sin latido
    hold.pawMax = Math.max(hold.pawMax, pva);
    if (hold.pawMax - pva < OCCLUSION_EFFORT_DROP_CMH2O) return;
    const scan = occlusionEffortOnset(hold.samples);
    hold.p01Scan = scan;
    if (scan.onset) hold.p01FinS = Math.max(this.tPhase + EPS, scan.onset.tS + P01_WINDOW_S);
    // Esfuerzo que ya venía en curso al ocluir: se espera otra caída desde aquí. Si la caída sólo está pendiente de
    // confirmar (sin latido ni deriva aún no llega a 1 cmH₂O), el máximo no se toca: rebajarlo a la Pva ya hundida dejaba
    // al resto de un esfuerzo de 1,2–1,5 cmH₂O sin volver a caer el umbral, y la P0.1 acababa «sin esfuerzo detectado».
    else if (!scan.pendingConfirmation) hold.pawMax = pva;
  }

  /**
   * Esfuerzo de la oclusión para publicar. La P0.1 publica el inicio con el que se cerró (el mismo, no otro buscado
   * ahora); si no lo hubo, la oclusión entera dice por qué (fuga, esfuerzo en curso al ocluir o ninguno). El bloqueo
   * espiratorio lo busca ahora en toda la oclusión.
   */
  private esfuerzoDeLaOclusion(hold: HoldRun): HoldOutcome['occlusion'] {
    if (hold.req.kind === 'inspHold') return null;
    if (hold.req.kind === 'p01' && hold.p01FinS !== null && hold.p01Scan) return hold.p01Scan;
    if (hold.req.kind === 'p01') return { ...occlusionEffortOnset(hold.samples), onset: null };
    return occlusionEffortOnset(hold.samples, true);
  }

  /**
   * P0.1 en cola: se ocluye en la espiración en cuanto el flujo que sale es casi nulo (secuencia P del simulador, que
   * mira el flujo sin saber del músculo), antes de que el esfuerzo siguiente empiece; así la oclusión ve el esfuerzo
   * desde su inicio. Si el flujo se anula porque el esfuerzo ya tira del gas, la oclusión empieza con él en curso y la
   * lectura lo dice («esfuerzo en curso al ocluir» o base inválida).
   */
  private vigilarOclusionP01(h: number): void {
    if (this.holdRequest?.kind !== 'p01' || !this.breath || this.transition || this.triggerPending || this.manualRequested) return;
    // Flujo saliendo casi nulo, y nada entrando: con el paciente ya tirando de gas la oclusión empezaría a mitad del esfuerzo.
    if (this.tPhase + h < P01_ESPIRACION_MIN_S || this.q < -P01_FLUJO_OCLUSION_LPS || this.q > 0) return;
    this.transition = () => {
      // Lo que endExpiration hace al cerrar una espiración: la PEEPe es la Pva de este instante, sin disparo.
      if (this.breath) this.breath.peepeEnd = this.paw;
      this.lastExpPaw = this.paw;
      this.qDemandFilt = 0;
      this.expPawTrace = [];
      this.lastTriggerDetectedS = null;
      this.beginHold();
    };
  }

  /** Espiración: fuente de presión a PEEP, apertura de la válvula y detección del disparo. */
  private integrarEspiracion(h: number): number {
    const p = this.patient;
    const s = this.settings;
    const peep = this.peepTarget;
    // La válvula espiratoria mantiene la PEEP hasta el flujo de base programado (D 2–10 L/min); un esfuerzo mayor hunde la Pva.
    // La rama espiratoria + válvula añaden una resistencia en serie (D techo ≤ 6 cmH2O; valor del banco de Pinède): la Pva
    // en la pieza en Y queda por encima de PEEP mientras sale gas, proporcional al flujo espiratorio.
    const rValve = p.params.rExpValve ?? DEFAULT_EXP_BRANCH_R_CMH2O_S_L;
    const tOpen = Math.max(0, (p.params.expValveOpenMs ?? DEFAULT_EXP_VALVE_OPEN_MS) / 1000);
    // Regulador de PEEP con ancho de banda finito (U-43): si el paciente tira gas (demanda > 0) la fuente no es
    // ideal sino peep + K·demandaYaCompensada con una resistencia extra K. En álgebra, py = peep − rValve·q −
    // K·(q − qFilt): la caída es proporcional a la demanda NO compensada y desaparece en régimen cuando qFilt ≈ q.
    const K = PEEP_REGULATOR_DROOP_CMH2O_S_L;
    const qLibre = p.flowForPaw(peep, this.pmusAt(this.simT), p.v, rValve);
    const pawSrc = qLibre > 0 ? peep + K * this.qDemandFilt : peep,
      rDroop = qLibre > 0 ? K : 0,
      // La rama y la válvula espiratorias sólo frenan el gas que SALE del paciente: lo que inhala durante la espiración
      // le llega del flujo de base por la rama inspiratoria, y eso lo representa el regulador de PEEP (rDroop).
      rRama = qLibre > 0 ? 0 : rValve,
      // Lo que añade a la rama la válvula a medio abrir; abierta del todo, nada.
      rAbriendo = qLibre > 0 ? 0 : EXP_VALVE_OPEN_R_CMH2O_S_L;
    let dV = 0,
      dVLeak = 0,
      qEnd = 0,
      qLeakEnd = 0,
      pyEnd = peep;
    if (this.tPhase < tOpen) {
      // El área del orificio crece deprisa y frena al llegar a su tope, y con ella la conductancia: el flujo sale desde
      // el primer instante y llega a su pico redondeado, y la Pva baja sin escalones, como en un equipo real (E-147).
      const nSub = Math.max(1, Math.ceil(h / 0.001));
      const hs = h / nSub;
      for (let i = 0; i < nSub; i++) {
        const falta = Math.max(0, 1 - (this.tPhase + (i + 0.5) * hs) / tOpen);
        const area = 1 - falta * falta;
        const rNow = rRama + rDroop + rAbriendo * (1 / area - 1);
        const r = p.integratePressureSource(pawSrc, this.pmusAt, this.simT + i * hs, hs, false, s.biasFlow, rNow, EXP_MAX_FLOW_LPS);
        dV += r.dV;
        dVLeak += r.dVLeak;
        qEnd = r.qEnd;
        qLeakEnd = r.qLeakEnd;
        pyEnd = r.pyEnd;
      }
    } else {
      const r = p.integratePressureSource(pawSrc, this.pmusAt, this.simT, h, false, s.biasFlow, rRama + rDroop, EXP_MAX_FLOW_LPS);
      dV = r.dV;
      dVLeak = r.dVLeak;
      qEnd = r.qEnd;
      qLeakEnd = r.qLeakEnd;
      pyEnd = r.pyEnd;
    }
    // Acción integral del regulador: la demanda ya compensada sigue al flujo que la máquina realmente sirve
    // (q > 0 = hacia el paciente) con τ de 0,1 s. En espiración pasiva decae a 0 y la vía queda como antes.
    const qVent = Math.max(0, qEnd + qLeakEnd);
    this.qDemandFilt += Math.min(1, h / PEEP_REGULATOR_TAU_S) * (qVent - this.qDemandFilt);
    // El gas comprimido en el circuito vuelve por la válvula como un flujo más: lo ve el sensor de la máquina.
    const delta = this.circuitTransfer(pyEnd, h, qEnd + qLeakEnd);
    // VTe de pantalla: la integral del flujo que ve el sensor de la máquina durante la espiración, con su signo. Lo que el
    // paciente inhala en la espiración (latido, esfuerzo que no dispara) y la fuga que se lleva el flujo de base se
    // restan, como en un sensor diferencial; antes cada paso de 4 ms se rectificaba y esos tramos se perdían.
    if (this.breath) this.breath.vtExp += -dV - dVLeak - delta;
    // Flujo de pantalla: el del sensor del ventilador, que ve la fuga como si fuera el paciente.
    this.q = qEnd + qLeakEnd + (h > 0 ? delta / h : 0); // un paso nulo no mueve gas: 0/0 sería NaN en la curva
    // La presión mostrada es la del nodo (pieza en Y): con resistencia de rama queda sobre la PEEP mientras sale gas.
    this.paw = pyEnd;
    this.lastExpPaw = this.paw;
    this.expPawTrace.push({ t: this.simT + h, paw: this.paw });
    while (this.expPawTrace.length && (this.expPawTrace[0] as { t: number }).t < this.simT + h - PEEPE_TRACE_S) this.expPawTrace.shift();
    this.vigilarDisparo(h, peep, qEnd);
    this.vigilarOclusionP01(h);
    return h;
  }

  /**
   * Al final de cada paso de la espiración: la respiración manual pendiente o el disparo del paciente. El disparo sólo se
   * evalúa si esta espiración sostuvo la PEEP; detectado, la respiración empieza cuando pase el retardo de respuesta.
   */
  private vigilarDisparo(h: number, peep: number, qEnd: number): void {
    const s = this.settings;
    // La guardia de disparo mira si esta espiración SOSTUVO la PEEP (dwell continuo), no si la Paw del
    // instante está alta: un esfuerzo que la hunde debe poder disparar con cualquier umbral admitido.
    if (this.paw > peep - TRIGGER_MIN_PEEP_DROP_CMH2O) this.peepHeldS += h;
    else this.peepHeldS = 0;
    if (this.peepHeldS >= TRIGGER_PEEP_DWELL_S) this.peepDemostrada = true;
    if (this.manualRequested) {
      // La orden explícita del usuario tiene precedencia sobre un disparo simultáneo (P); se sirve en cuanto la
      // espiración lleva la pausa de 0,25 s que exige el equipo entre respiraciones (D).
      if (this.tPhase + h >= MANUAL_BREATH_PAUSE_S - EPS) {
        this.manualRequested = false;
        this.transition = () => this.endExpiration('manual');
      }
    } else if (
      !this.triggerPending &&
      (s.assistControl || s.mode === 'CPAP_PS') &&
      this.tPhase + h >= TRIGGER_REFRACTORY_S &&
      // Sin PEEP en el circuito (desconexión, fuga mayor que el flujo de base) no hay disparo que evaluar:
      // con el circuito abierto la espiración nunca sostiene PEEP y la bandera no se iza (P).
      this.peepDemostrada &&
      (s.triggerByPressure ? this.paw <= peep + s.pressureTrigger : this.q >= s.flowTrigger)
    ) {
      // Detectado: la respiración empieza cuando pase el retardo de respuesta; mientras tanto la espiración sigue y el
      // paciente tira del flujo de base. En CPAP/PS el disparo abre una respiración del paciente (soporte); en A/C, una asistida.
      this.triggerPending = {
        atS: this.simT + h,
        next: s.mode === 'CPAP_PS' ? 'spontaneous' : 'assisted',
        delayS: TRIGGER_DELAY_S,
      };
      this.lastTriggerDetectedS = this.simT + h;
      this.events.push({ type: 'trigger', breathId: this.breath?.breathId ?? '', simTimeS: this.simT + h, qLps: qEnd });
    }
  }

  private onPlimit(): void {
    if (!this.breath) return;
    this.breath.plimitReached = true;
    this.events.push({ type: 'plimitReached', breathId: this.breath.breathId, simTimeS: this.simT, paw: this.paw });
    this.phase = 'inspLimited';
  }

  private onPmax(): void {
    if (!this.breath) return;
    this.breath.pmaxReached = true;
    this.events.push({ type: 'pmaxReached', breathId: this.breath.breathId, simTimeS: this.simT, paw: this.paw });
    this.endInspiration('pmax');
  }

  private onScheduledEvent(): void {
    switch (this.phase) {
      case 'inspFlow':
        if (this.timing.tPauseS > EPS || ((this.breath?.ganVc ?? 1) > 1 && this.timing.tInspS - this.tBreath > EPS)) {
          this.phase = 'inspPause';
          this.tPhase = 0;
        } else this.endInspiration('time');
        break;
      case 'inspLimited':
      case 'inspPause':
      case 'inspPressure':
        this.endInspiration('time');
        break;
      case 'inspSupport':
        this.endInspiration('tiMax'); // el flujo no cayó al umbral: el tope de tiempo del soporte corta la inspiración (P)
        break;
      case 'holdInsp':
        this.finishHold(false);
        break;
      case 'exp':
        // Un disparo pendiente se sirve al vencer su retardo; si el temporizador del modo llega antes, la respiración es igualmente del paciente.
        if (this.triggerPending) {
          const pendiente = this.triggerPending;
          this.triggerPending = null;
          this.endExpiration(pendiente.next);
        } else if (this.settings.mode === 'CPAP_PS') this.onPlazoDeRespaldo();
        else this.endExpiration('mandatory');
        break;
      case 'holdExp':
        this.finishHold(false);
        break;
      default:
        break;
    }
  }

  /**
   * CPAP/PS: segundos desde el inicio de la última respiración (o de la ventilación) tras los que el ventilador respira por
   * el paciente: la frecuencia mínima si está programada, el tiempo de apnea, y durante la apnea la cadencia del respaldo.
   */
  private plazoDeRespaldo(): number {
    const s = this.settings;
    const minimo = s.minRate === 'off' ? Number.POSITIVE_INFINITY : 60 / s.minRate;
    let apnea = this.respaldo ? this.cadenciaRespaldo() : s.apneaTimeS;
    // Apnea ya declarada con el respaldo retenido: el plazo es el fin de la retención, contado desde esta espera.
    if (this.apnea && !this.respaldo)
      apnea = Math.max(apnea, this.respaldoPermitidoDesde('apnea') - (this.simT - this.tBreath - this.tPhase));
    // La frecuencia mínima ya deja esa espiración: la validación exige 60/FRmín ≥ Tinsp de respaldo + tExpMin.
    return Math.min(minimo, apnea);
  }

  /** Ciclo del respaldo por apnea: 12/min (U-52), alargado si el Tinsp de respaldo no deja la espiración mínima. */
  private cadenciaRespaldo(): number {
    return Math.max(60 / APNEA_BACKUP_RATE_PER_MIN, this.settings.backupTinspS + BACKUP_EXP_MIN_S);
  }

  /** Venció un plazo de la espiración en CPAP/PS: apnea (alarma y respaldo) o frecuencia mínima (respiración por presión). */
  private onPlazoDeRespaldo(): void {
    const elapsed = this.tBreath + this.tPhase;
    const plazoApnea = this.respaldo ? this.cadenciaRespaldo() : this.settings.apneaTimeS;
    if (elapsed + EPS >= plazoApnea) {
      if (!this.apnea && !this.respaldo) {
        this.apnea = true;
        this.events.push({ type: 'apnea', simTimeS: this.simT, apneaS: this.settings.apneaTimeS });
      }
      // La alarma de apnea no espera; el respaldo, sí: hasta que vence su retardo no hay respiración de respaldo.
      if (!this.respaldo && this.respaldoRetenido('apnea')) return;
      this.entrarEnRespaldo('apnea');
      this.endExpiration('backup');
    } else this.endExpiration('mandatory');
  }

  private endInspiration(cause: CyclingCause): void {
    const b = this.breath;
    if (b) {
      if (this.phase === 'inspPause') this.evaluateCyclePlateau(b);
      else if (this.phase === 'inspPressure' || this.phase === 'inspSupport')
        b.pplatReason = 'noOcclusion'; // en PC y en soporte el fin de inspiración no es una meseta válida sin oclusión (dossier §11)
      else if (b.pplatCycle === null && b.pplatReason === null)
        b.pplatReason = b.plimitReached && this.timing.tPauseS > EPS ? 'plimitReached' : 'noPause';
      if (cause === 'pmax') {
        b.pplatCycle = null;
        b.pplatReason = 'endedByPmax';
      }
      b.cause = cause;
      if (b.vtSetL !== null && cause !== 'pmax') this.compensarVt(b);
    }
    if (this.holdRequest?.kind === 'inspHold') {
      if (cause === 'pmax') {
        const req = this.holdRequest;
        this.holdRequest = null;
        this.events.push({
          type: 'rejected',
          what: `hold:${req.procedureId}`,
          reason: 'Inspiración terminada por Pmáx: bloqueo no elegible (P)',
          simTimeS: this.simT,
        });
      } else {
        this.beginHold();
        return;
      }
    }
    this.phase = 'exp';
    this.tPhase = 0;
    this.peepHeldS = 0;
    this.peepDemostrada = false;
  }

  /** Ajusta el flujo de la próxima respiración de volumen control a lo que entregó ésta (U-19, E-124). */
  private compensarVt(b: BreathAccum): void {
    const vt = b.vtSetL!;
    if (b.plimitReached && b.vtInsp < vt * 0.99) {
      const q = this.timing.qTargetLps;
      const tope = Number.isFinite(q) && q > 0 ? ACTUATOR_MAX_FLOW_LPS / q : 1;
      this.ganVc = Math.max(1, Math.min(tope, this.ganVc * Math.min(VC_COMPENSACION_PASO_MAX, vt / Math.max(b.vtInsp, 1e-6))));
    } else if (!b.plimitReached) this.ganVc = 1;
  }

  /**
   * PEEPe al final de la espiración (cmH2O): la PEEPe se toma antes de que el esfuerzo hunda la Pva,
   * como hace el ventilador real (P).
   */
  private peepeAtExpEnd(next: BreathType): number {
    if ((next !== 'spontaneous' && next !== 'assisted') || this.lastTriggerDetectedS === null) return this.paw;
    const tRef = this.lastTriggerDetectedS - PEEPE_PRE_TRIGGER_S;
    let previa: { t: number; paw: number } | null = null;
    for (const m of this.expPawTrace) {
      if (m.t <= tRef) previa = m;
      else break;
    }
    return (previa ?? this.expPawTrace[0] ?? { paw: this.paw }).paw;
  }

  /** Fin de la espiración: registra PEEPe y encadena bloqueo espiratorio o nueva respiración. */
  private endExpiration(next: BreathType): void {
    const peepe = this.peepeAtExpEnd(next);
    if (this.breath) this.breath.peepeEnd = peepe;
    this.lastExpPaw = peepe;
    this.qDemandFilt = 0; // la inspiración corta la demanda que quedara filtrada
    this.expPawTrace = [];
    this.lastTriggerDetectedS = null;
    if (this.apnea && (next === 'spontaneous' || next === 'assisted')) {
      this.apnea = false;
      this.events.push({ type: 'apneaEnded', simTimeS: this.simT, breathId: `b${this.breathSeq + 1}` });
    }
    // El bloqueo espiratorio en cola ocluye al final de la espiración, la termine el temporizador, un disparo o una orden manual (P):
    // con esfuerzo la meseta será inestable y el resultado inválido con motivo, en vez de esperar indefinidamente.
    if (this.holdRequest?.kind === 'expHold') {
      if (this.breath) {
        this.beginHold();
        return;
      }
      // La respiración desapareció con el bloqueo ya en cola (paso a CPAP/PS en espera del disparo): se rechaza con
      // motivo y la ventilación sigue. beginHold sin respiración no hacía nada y el evento se repetía con paso nulo.
      const req = this.holdRequest;
      this.holdRequest = null;
      this.events.push({
        type: 'rejected',
        what: `hold:${req.procedureId}`,
        reason: 'Sin respiración en curso: bloqueo espiratorio no elegible',
        simTimeS: this.simT,
      });
    }
    // P0.1 en cola que no encontró el flujo anulado: si la espiración la cierra el temporizador, se ocluye al final, como
    // el bloqueo espiratorio; si la cierra el paciente, su esfuerzo ya empezó y la P0.1 espera a la espiración siguiente
    // (U-28: la orden en cola no se pierde), hasta P01_ESPIRACIONES_MAX; después se rechaza con motivo.
    if (this.holdRequest?.kind === 'p01') {
      const req = this.holdRequest;
      if (!this.breath) {
        this.holdRequest = null;
        this.events.push({
          type: 'rejected',
          what: `hold:${req.procedureId}`,
          reason: 'Sin respiración en curso: P0.1 no elegible',
          simTimeS: this.simT,
        });
      } else if (next === 'mandatory' || next === 'backup') {
        this.beginHold();
        return;
      } else if (++this.p01Intentos >= P01_ESPIRACIONES_MAX) {
        this.holdRequest = null;
        this.events.push({
          type: 'rejected',
          what: `hold:${req.procedureId}`,
          reason: `El paciente disparó antes de que el flujo espiratorio se anulara en ${P01_ESPIRACIONES_MAX} espiraciones: P0.1 no elegible`,
          simTimeS: this.simT,
        });
      }
    }
    this.startBreath(next);
  }

  private evaluateCyclePlateau(b: BreathAccum): void {
    const tPause = this.timing.tPauseS;
    if (tPause < MIN_PAUSE_FOR_PPLAT_S) {
      b.pplatCycle = null;
      b.pplatReason = 'pauseTooShort';
      return;
    }
    const q = plateauQuality(this.sinLatido(b.pauseSamples), tPause);
    if (q === null) {
      b.pplatCycle = null;
      b.pplatReason = 'insufficientSamples';
      return;
    }
    if (q.reversal > PLATEAU_REVERSAL_CMH2O) {
      b.pplatCycle = null;
      b.pplatReason = 'disturbed';
      return;
    }
    if (q.driftRate > PLATEAU_DRIFT_RATE_CMH2O_S) {
      b.pplatCycle = null;
      b.pplatReason = 'unstable';
      return;
    }
    b.pplatCycle = this.paw;
    b.pplatReason = null; // el equipo publica la meseta estable; el esfuerzo queda en `effortDuringPause` (docente)
  }

  private beginHold(): void {
    const req = this.holdRequest;
    if (!req || !this.breath) return;
    this.holdRequest = null;
    this.triggerPending = null; // la oclusión anula un disparo detectado: no hay gas que servir
    this.hold = {
      req,
      tStart: this.simT,
      pawStart: this.paw,
      samples: [],
      pmaxHit: false,
      peepeBefore: this.paw,
      effortDuringHold: Math.abs(this.effortAt(this.simT)) > 0.05,
      p01FinS: null,
      pawMax: Number.NEGATIVE_INFINITY,
      p01Scan: null,
    };
    this.phase = req.kind === 'inspHold' ? 'holdInsp' : 'holdExp';
    this.tPhase = 0;
    this.events.push({ type: 'holdStarted', procedureId: req.procedureId, kind: req.kind, simTimeS: this.simT });
  }

  private finishHold(cancelled: boolean, resume = true, cancelReason: 'user' | 'standby' | null = cancelled ? 'user' : null): void {
    const hold = this.hold;
    const b = this.breath;
    if (!hold || !b) {
      this.hold = null;
      if (!hold) return;
      this.phase = 'exp';
      this.tPhase = 0;
      this.peepHeldS = 0;
      this.peepDemostrada = false;
      return;
    }
    this.hold = null;
    // Una sola evaluación: antes se llamaba dos veces con los mismos argumentos, una por campo.
    const muestras = this.sinLatido(hold.samples);
    const calidad = plateauQuality(muestras, this.simT - hold.tStart);
    const outcome: HoldOutcome = {
      procedureId: hold.req.procedureId,
      kind: hold.req.kind,
      breathId: b.breathId,
      startSimTimeS: hold.tStart,
      endSimTimeS: this.simT,
      actualDurationS: this.simT - hold.tStart,
      requestedDurationS: hold.req.durationS,
      pawStart: hold.pawStart,
      pawEnd: muestras.at(-1)?.paw ?? this.paw,
      driftRate: calidad?.driftRate ?? Number.POSITIVE_INFINITY,
      reversal: calidad?.reversal ?? Number.POSITIVE_INFINITY,
      pmaxHit: hold.pmaxHit,
      effortDuringHold: hold.effortDuringHold,
      cancelled,
      cancelReason,
      vtInspL: b.vtInsp,
      peepeStart: b.pawStart,
      pawAtFlowEnd: b.pawAtFlowEnd,
      qAtFlowEndLps: b.qAtFlowEnd,
      // Sólo la rampa a flujo constante de VC sirve: en PC el flujo decae y no hay un caudal único que dividir, y si
      // Plimit recortó la entrega la presión dejó de ser la que el flujo pedía. El esfuerzo mete a los músculos en la
      // resta y el resultado ya no es del pulmón.
      constantFlowInsp: b.flowSamples.length > 0 && !b.plimitReached && !b.effortInFlow,
      peepeBeforeOcclusion: hold.peepeBefore,
      samples: hold.samples,
      occlusion: this.esfuerzoDeLaOclusion(hold),
      vAbsEndL: this.patient.vTotal,
      pmusEnd: this.effortAt(this.simT),
      vAbsBreathStartL: b.vAbsStart,
    };
    this.events.push({ type: 'holdEnded', outcome });
    if (!resume) return; // espera: el llamador fija la fase
    if (hold.req.kind === 'inspHold') {
      this.phase = 'exp';
      this.tPhase = 0;
      this.peepHeldS = 0;
      this.peepDemostrada = false;
    } else if (hold.req.kind === 'p01' && hold.p01FinS !== null && !cancelled) this.reanudarTrasP01();
    else this.startBreath('mandatory');
  }

  /** Tras una P0.1 con esfuerzo, el paciente está a mitad de su inspiración: la respiración que sigue es la que dispara. */
  private reanudarTrasP01(): void {
    const s = this.settings;
    const next: BreathType = s.mode === 'CPAP_PS' ? 'spontaneous' : s.assistControl ? 'assisted' : 'mandatory';
    if (this.apnea && next === 'spontaneous') {
      this.apnea = false;
      this.events.push({ type: 'apneaEnded', simTimeS: this.simT, breathId: `b${this.breathSeq + 1}` });
    }
    this.startBreath(next);
  }

  private startBreath(type: BreathType): void {
    const prev = this.breath;
    if (prev) this.finishBreath(prev);
    const breathId = `b${this.breathSeq + 1}`;
    // Disparo reverso: sólo las respiraciones iniciadas por la máquina evocan la contracción (U-48 parcial).
    if (type === 'mandatory' || type === 'backup') this.effort.notifyMachineBreath(this.simT);
    this.triggerPending = null;
    this.qDemandFilt = 0;
    const modeBefore = this.settings.mode;
    this.flushPending(breathId);
    const s = this.settings;
    const cpap = s.mode === 'CPAP_PS';
    if (cpap && modeBefore !== 'CPAP_PS' && type === 'mandatory') {
      // Al cambiar a CPAP/PS, la respiración que iba a entregar el temporizador de A/C no existe en el modo nuevo: se espera al paciente.
      this.esperarDisparo();
      return;
    }
    // Un disparo resuelto en un modo y entregado en otro (el cambio de modo se aplica aquí) lleva el nombre del modo que lo entrega.
    // En respaldo el equipo ventila en A/C PC: un disparo del paciente es una respiración asistida por presión.
    if (cpap && this.respaldo && type === 'spontaneous') type = 'assisted';
    else if (cpap && !this.respaldo && type === 'assisted') type = 'spontaneous';
    else if (!cpap && type === 'spontaneous') type = 'assisted';
    else if (!cpap && type === 'backup') type = 'mandatory';
    this.breathSeq += 1;
    this.breath = {
      breathId,
      sequence: this.breathSeq,
      type,
      startSimT: this.simT,
      vStart: this.patient.v,
      vAbsStart: this.patient.vTotal,
      // La PEEPe de la respiración se toma de la espiración sin ocluir: si acaba de terminar un bloqueo espiratorio,
      // `this.paw` todavía es la presión de la oclusión (PEEP total) y contaminaría el ΔP y la Cstat.
      pawStart: this.lastExpPaw ?? this.paw,
      ppeak: -Infinity,
      pawIntegral: 0,
      vtInsp: 0,
      vtExp: 0,
      tInspActual: 0,
      tExpActual: 0,
      plimitReached: false,
      pmaxReached: false,
      vtSetL: s.mode === 'AC_VC' ? s.vt : null,
      qVc: s.mode === 'AC_VC' ? this.timing.qTargetLps * this.ganVc : this.timing.qTargetLps,
      ganVc: s.mode === 'AC_VC' ? this.ganVc : 1,
      pauseSamples: [],
      effortDuringPause: false,
      flowSamples: [],
      pawAtFlowEnd: this.paw,
      qAtFlowEnd: 0,
      expSamples: [],
      effortInExp: false,
      effortInFlow: false,
      pplatCycle: null,
      pplatReason: null,
      peepeEnd: this.paw,
      cause: 'time',
      energyInsp: 0,
      qPeak: 0,
      // La válvula parte del flujo de base que ya entregaba durante la espiración (con la fuente ideal, del tope).
      qValvula: this.gananciaLazo() > 0 ? s.biasFlow : ACTUATOR_MAX_FLOW_LPS,
      valvulaLimita: this.gananciaLazo() > 0,
      pAbove: cpap ? (type === 'spontaneous' ? s.psupport : s.backupPinsp) : s.pinsp,
      tInspTargetS: cpap ? (type === 'spontaneous' ? SUPPORT_TI_MAX_S : s.backupTinspS) : this.timing.tInspS,
    };
    this.phase = cpap ? (type === 'spontaneous' ? 'inspSupport' : 'inspPressure') : s.mode === 'AC_PC' ? 'inspPressure' : 'inspFlow';
    this.tPhase = 0;
    this.tBreath = 0;
    this.events.push({
      type: 'breathStart',
      breathId,
      breathType: type,
      simTimeS: this.simT,
      vStartL: this.patient.v,
      v2StartL: this.patient.v2,
    });
  }

  private finishBreath(b: BreathAccum): void {
    const duration = Math.max(EPS, this.simT - b.startSimT);
    this.lastPeepe = b.peepeEnd;
    const record: BreathRecord = {
      breathId: b.breathId,
      sequence: b.sequence,
      type: b.type,
      startSimTimeMs: sToMs(b.startSimT),
      endSimTimeMs: sToMs(this.simT),
      cyclingCause: b.cause,
      ...indiceDeEstres(b, this.omegaCardiaca()),
      ...constanteEspiratoria(b, this.omegaCardiaca()),
      tInspS: b.tInspActual,
      tExpS: b.tExpActual,
      ppeak: b.ppeak,
      pplatCycle: b.pplatCycle,
      pplatCycleReason: b.pplatReason,
      peepe: b.peepeEnd,
      pmean: b.pawIntegral / duration,
      vtInsp: b.vtInsp,
      // Con más gas entrando que saliendo en toda la espiración (fuga grande) el equipo no muestra un VT espirado negativo.
      vtExp: Math.max(0, b.vtExp),
      plimitReached: b.plimitReached,
      pmaxReached: b.pmaxReached,
      vtSetL: b.vtSetL,
      energyInspJ: b.energyInsp * JOULES_PER_CMH2O_L,
      truthVStartL: b.vStart,
      effortDuringPause: b.effortDuringPause,
    };
    this.events.push({ type: 'breathEnd', record, vtExpNetoL: b.vtExp });
  }
}
