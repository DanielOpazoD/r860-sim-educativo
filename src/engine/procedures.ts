import type { MetricSample, ProcedureKind, ProcedureResult, Quality } from '../domain/types';
import {
  occlusionPressureStep,
  occlusionPressureSwing,
  P01_WINDOW_S,
  PLATEAU_REVERSAL_CMH2O,
  PLATEAU_DRIFT_RATE_CMH2O_S,
  PLATEAU_DRIFT_RATE_EXP_CMH2O_S,
  readP01,
  P01_BIAS_FRACTION,
} from './breathAnalysis';
import type { ControllerEvent, HoldKind, HoldOutcome } from './controllerTypes';
import type { VcController } from './controller';
import { msToS, sToMs } from '../domain/units';
import { guardFiniteness } from './metrics';
import { esophagealPressure, MAX_PES_PAW_RATIO, PES_OFFSET_CMH2O } from './patient';

export { MAX_PES_PAW_RATIO };

/** Deriva admitida según lo que la maniobra publica: ver `PLATEAU_DRIFT_RATE_EXP_CMH2O_S`. */
const driftLimit = (kind: HoldKind): number => (kind === 'expHold' ? PLATEAU_DRIFT_RATE_EXP_CMH2O_S : PLATEAU_DRIFT_RATE_CMH2O_S);

/** Denominador mínimo para Cstat (cmH2O), P. */
export const MIN_CSTAT_DENOMINATOR = 1;
/**
 * Flujo mínimo para estimar la resistencia (L/s), P. Por debajo, el cociente (Ppico − Pplat)/Q divide una resta
 * pequeña por un número pequeño y devuelve ruido con aspecto de medición. 0,1 L/s son 6 L/min: por debajo de eso
 * ningún ventilador de adultos está entregando una rampa.
 */
export const MIN_FLOW_FOR_RAW_LPS = 0.1;

/** Lo común a todas las muestras de una maniobra (hora, respiración, procedimiento y ventana). */
type ContextoMuestra = { simTimeMs: number; breathId: string | null; procedureId: string; windowMs: number | null };

export interface O2ProcedureState {
  procedureId: string;
  active: boolean;
  savedFio2: number;
  targetFio2: number;
  startedAtMs: number;
  endsAtMs: number;
  userEditedDuring: boolean;
  restored: boolean;
  endCause: 'timer' | 'user' | 'standby' | null;
}

function mkSample(
  key: string,
  value: number | null,
  unit: string,
  ctx: {
    simTimeMs: number;
    breathId: string | null;
    procedureId: string;
    quality: Quality;
    reason: string | null;
    windowMs: number | null;
  },
): MetricSample {
  const g = guardFiniteness(value, ctx.quality, ctx.reason);
  return {
    key,
    value: g.value,
    unit,
    source: 'procedure',
    simTimeMs: ctx.simTimeMs,
    breathId: ctx.breathId,
    procedureId: ctx.procedureId,
    quality: g.quality,
    reason: g.reason,
    windowMs: ctx.windowMs,
  };
}

/**
 * Motivo de una oclusión sin esfuerzo que medir, o con su base inválida. Primero la fuga: si el reposo cayó y no volvió,
 * o si la Pva bajó de golpe antes de `tHastaS` (el fin de lo que se lee), aunque la caída pareciera un esfuerzo en curso
 * o una base corta; después el motivo de la base, el esfuerzo que ya venía en curso al ocluir o, sin nada de eso, «sin
 * esfuerzo detectado». null: hay un esfuerzo con su base válida y sin saltos.
 */
function motivoOclusion(o: HoldOutcome, tHastaS: number): string | null {
  const scan = o.occlusion;
  if (scan?.restLevelFalls) return 'fugaEnOclusion';
  if (scan?.onset && occlusionPressureStep(o.samples, scan.onset, tHastaS)) return 'fugaEnOclusion';
  if (scan?.onset && !scan.onset.motivo) return null;
  if (scan?.onset) return scan.onset.motivo;
  return scan?.effortInProgressAtStart ? 'esfuerzoEnCursoAlOcluir' : 'sinEsfuerzoDetectado';
}

/**
 * Gestor de procedimientos (P · dossier §18): elegibilidad, secuencia, cancelación, restauración idempotente
 * y resultado persistente con hora. El último resultado completado de cada tipo se conserva aunque se abra otra vista.
 */
export class ProcedureManager {
  private seq = 0;
  /** Procedimiento en cola o en curso (bloqueo). */
  current: ProcedureResult | null = null;
  /** Último resultado por tipo (persistente; puede ser antiguo: la hora forma parte del dato). */
  last: Record<ProcedureKind, ProcedureResult | null> = { inspHold: null, expHold: null, p01: null, manualBreath: null, increaseO2: null };
  o2: O2ProcedureState | null = null;

  constructor(
    private readonly controller: VcController,
    private readonly wallTimeOf: (simTimeMs: number) => number,
    /** Pulmón con segunda unidad en paralelo: la Cstat y la resistencia medidas no equivalen a un solo compartimento. */
    private readonly hasSecondUnit: () => boolean = () => false,
    /** Firma de la mecánica vigente: con ella un bloqueo espiratorio queda vinculado a su contexto y un
     * bloqueo inspiratorio sabe si la PEEPtot medida sigue siendo de la misma mecánica (o de una anterior). */
    private readonly contextSig: () => string = () => '',
    /** Compliance de la pared del paciente (L/cmH₂O), para la presión esofágica simulada; null = sin canal esofágico. */
    private readonly chestWallL: () => number | null = () => null,
    /** true si la pared queda fuera del modelo para la mecánica vigente (Crs/Ccw ≥ 0,9): la PL no se publica. */
    private readonly paredFuera: () => boolean = () => false,
    /** Pes de reposo del paciente (cmH₂O), la del canal continuo: por omisión la del adulto. */
    private readonly pesOffset: () => number = () => PES_OFFSET_CMH2O,
  ) {}

  private nextId(): string {
    this.seq += 1;
    return `p${this.seq}`;
  }

  requestHold(kind: HoldKind, durationS: number, simTimeMs: number): { accepted: boolean; reason?: string; procedureId?: string } {
    if (this.current && (this.current.phase === 'queued' || this.current.phase === 'running'))
      return { accepted: false, reason: 'Otro procedimiento en cola o en curso (PRC-05)' };
    const procedureId = this.nextId();
    const r = this.controller.requestHold({ procedureId, kind, durationS });
    if (!r.accepted) return { accepted: false, reason: r.reason };
    this.current = {
      procedureId,
      kind,
      phase: 'queued',
      requestedAtMs: simTimeMs,
      startedAtMs: null,
      completedAtMs: null,
      wallTimeMs: null,
      requestedDurationS: durationS,
      actualDurationS: null,
      breathId: null,
      quality: 'inProgress',
      reason: 'enCola',
      values: {},
    };
    return { accepted: true, procedureId };
  }

  /** Cancela el bloqueo en cola o en curso. Idempotente: sin procedimiento activo devuelve false sin efectos. */
  cancel(procedureId?: string): boolean {
    if (!this.current) return false;
    if (procedureId && this.current.procedureId !== procedureId) return false;
    const wasRunning = this.current.phase === 'running';
    const cancelled = this.controller.cancelHold();
    if (!cancelled) return false;
    if (!wasRunning) this.current = null; // en cola: no hay resultado que conservar; el evento queda en el registro
    // Si estaba en curso, el controlador emite holdEnded(cancelled=true) y se cierra allí.
    return true;
  }

  onControllerEvent(ev: ControllerEvent, simTimeMs: number): void {
    if (ev.type === 'holdStarted' && this.current && this.current.procedureId === ev.procedureId) {
      this.current = { ...this.current, phase: 'running', startedAtMs: simTimeMs, quality: 'inProgress', reason: 'enCurso' };
    } else if (ev.type === 'holdEnded') {
      this.finishHold(ev.outcome);
    } else if (ev.type === 'rejected' && this.current && ev.what === `hold:${this.current.procedureId}`) {
      // No elegible (p. ej. inspiración terminada por Pmáx): resultado inválido con motivo y hora, para que la interfaz lo muestre.
      const cur = this.current;
      this.current = null;
      this.last[cur.kind] = {
        ...cur,
        phase: 'invalid',
        completedAtMs: simTimeMs,
        wallTimeMs: this.wallTimeOf(simTimeMs),
        quality: 'invalid',
        reason: ev.reason,
        values: {},
      };
    }
  }

  /** Prefijo «aprox.» de los motivos cuando el pulmón activo son dos unidades en paralelo (el dato es del equipo). */
  private aproximacion(): string {
    return this.hasSecondUnit() ? 'twoCompartments;' : '';
  }

  /**
   * P0.1 (E-136): la caída de la Pva en los 100 ms que siguen al inicio del esfuerzo, buscado en la propia Pva ocluida.
   * El inicio es el mismo con el que el controlador cerró la oclusión (`o.occlusion`), no se vuelve a buscar. No juzga
   * una meseta: la presión tiene que caer, desde una base estable y sin latido (`occlusionEffortOnset`).
   */
  private finishP01(o: HoldOutcome, cur: ProcedureResult | null): void {
    const simTimeMs = sToMs(o.endSimTimeS);
    const base = { simTimeMs, breathId: o.breathId, procedureId: o.procedureId, windowMs: sToMs(o.actualDurationS) };
    const inicio = o.cancelled ? null : (o.occlusion?.onset ?? null);
    const p01 = inicio ? readP01(o.samples, inicio) : null;
    let quality: Quality = 'valid';
    let reason: string | null = 'caída de la Pva en los 100 ms desde el inicio del esfuerzo';
    if (o.cancelled) {
      quality = 'invalid';
      reason = o.cancelReason === 'standby' ? 'cancelledByStandby' : 'canceladoPorUsuario';
    } else if (motivoOclusion(o, inicio ? inicio.tS + P01_WINDOW_S : o.actualDurationS)) {
      quality = 'invalid';
      reason = motivoOclusion(o, inicio ? inicio.tS + P01_WINDOW_S : o.actualDurationS);
    } else if (p01 === null) {
      quality = 'invalid';
      reason = 'duracionInsuficiente';
    } else if (Math.abs(inicio!.sesgoCmH2O) > P01_BIAS_FRACTION * Math.abs(p01)) {
      // La curvatura de la base movería la lectura más que una parte pequeña de ella (véase P01_BIAS_FRACTION).
      quality = 'invalid';
      reason = 'baseEnAscenso';
    }
    const values: Record<string, MetricSample> = {
      p01: mkSample('p01Hold', quality === 'valid' ? p01 : null, 'cmH2O', { ...base, quality, reason }),
    };
    // Cuándo empezó el esfuerzo dentro de la oclusión: la espera es parte del dato (cuánto tardó el paciente).
    if (inicio && quality === 'valid')
      values.p01OnsetS = mkSample('p01OnsetS', inicio.tS, 's', { ...base, quality, reason: 'inicio del esfuerzo desde la oclusión' });
    this.last.p01 = {
      procedureId: o.procedureId,
      kind: 'p01',
      phase: o.cancelled ? 'cancelled' : quality === 'valid' ? 'completed' : 'invalid',
      requestedAtMs: cur?.requestedAtMs ?? simTimeMs,
      startedAtMs: sToMs(o.startSimTimeS),
      completedAtMs: simTimeMs,
      wallTimeMs: this.wallTimeOf(simTimeMs),
      requestedDurationS: o.requestedDurationS,
      actualDurationS: o.actualDurationS,
      breathId: o.breathId,
      quality,
      reason: quality === 'valid' ? null : reason,
      values,
      passiveMechanicsValid: !o.effortDuringHold,
    };
    this.current = null;
  }

  private finishHold(o: HoldOutcome): void {
    const cur = this.current && this.current.procedureId === o.procedureId ? this.current : null;
    if (o.kind === 'p01') return this.finishP01(o, cur);
    const simTimeMs = sToMs(o.endSimTimeS); // hora exacta del fin de la maniobra, no la del paso del reloj
    const base = { simTimeMs, breathId: o.breathId, procedureId: o.procedureId, windowMs: sToMs(o.actualDurationS) };
    let quality: Quality = 'valid';
    let reason: string | null = null;
    if (o.cancelled) {
      quality = 'invalid';
      reason = o.cancelReason === 'standby' ? 'cancelledByStandby' : 'canceladoPorUsuario';
    } else if (o.pmaxHit) {
      quality = 'invalid';
      reason = 'pmaxDuranteBloqueo';
    } else if (o.actualDurationS < o.requestedDurationS - 1e-6) {
      quality = 'invalid';
      reason = 'duracionInsuficiente';
    } else if (!Number.isFinite(o.reversal) || o.reversal > PLATEAU_REVERSAL_CMH2O) {
      quality = 'invalid';
      reason = 'mesetaPerturbada';
    } else if (!Number.isFinite(o.driftRate) || o.driftRate > driftLimit(o.kind)) {
      quality = 'invalid';
      reason = 'mesetaInestable';
    }
    // La calidad es la del equipo: sólo juzga la forma de la presión. El esfuerzo muscular es verdad del modelo y va
    // aparte, para la capa docente; una meseta estable con músculo activo se publica como la publicaría el ventilador.
    const passiveMechanicsValid = !o.effortDuringHold;
    const values: Record<string, MetricSample> = {};
    if (o.kind === 'inspHold') {
      const pplat = quality === 'valid' ? o.pawEnd : null;
      values.pplat = mkSample('pplatHold', pplat, 'cmH2O', { ...base, quality, reason });
      // Denominador: PEEPtot si hay un bloqueo espiratorio válido medido con la misma PEEP programada Y en la
      // misma mecánica (P, E-035). La PEEPe igual no basta: la autoPEEP depende de toda la mecánica — tras
      // cambiar la resistencia espiratoria la PEEPtot vieja contamina la Cstat nueva (publicaba 118,9 mL/cmH₂O
      // en un pulmón de 50). Si la firma cambió, se cae a PEEPe con el motivo explícito.
      // La firma ya incluye la PEEP programada (todos los ajustes salvo FiO₂). No se exige además la misma PEEPe medida:
      // con la rama espiratoria del equipo la PEEPe queda unas décimas sobre la programada y varía entre respiraciones,
      // y esa igualdad exacta (que sólo se cumplía con una válvula ideal) descartaba en silencio la PEEPtot válida.
      const prevExp = this.last.expHold;
      const peepTotPrev =
        prevExp && prevExp.quality === 'valid' && prevExp.contextSig !== undefined && prevExp.contextSig === this.contextSig()
          ? (prevExp.values.peepTot?.value ?? null)
          : null;
      // Había PEEPtot válida, pero medida bajo otra mecánica o con otros ajustes: el motivo dice por qué no se combinó.
      const peepTotDeOtraMecanica = peepTotPrev === null && prevExp?.quality === 'valid';
      const denom = o.pawEnd - (peepTotPrev ?? o.peepeStart);
      if (quality === 'valid' && denom >= MIN_CSTAT_DENOMINATOR && o.vtInspL > 0) {
        values.cstat = mkSample('cstatHold', o.vtInspL / denom, 'L/cmH2O', {
          ...base,
          quality: 'valid',
          reason:
            this.aproximacion() +
            (peepTotPrev === null
              ? peepTotDeOtraMecanica
                ? 'denominador=Pplat−PEEPe (la PEEPtot previa es de otra mecánica)'
                : 'denominador=Pplat−PEEPe (sin PEEPtot medida)'
              : 'denominador=Pplat−PEEPtot (bloqueo espiratorio previo)'),
        });
        values.driving = mkSample('drivingHold', denom, 'cmH2O', {
          ...base,
          quality: 'valid',
          // El motivo tiene que decir QUÉ PEEP hay en la resta. Decía siempre «PEEPe» aunque el denominador fuera la
          // PEEP total medida, que es justo la distinción que esta magnitud existe para enseñar.
          reason:
            peepTotPrev === null
              ? peepTotDeOtraMecanica
                ? 'Pplat − PEEPe (la PEEPtot previa es de otra mecánica)'
                : 'Pplat − PEEPe al inicio de esa inspiración (sin PEEPtot medida)'
              : 'Pplat − PEEPtot (bloqueo espiratorio previo)',
        });
        values.vt = mkSample('vtHold', o.vtInspL, 'L', { ...base, quality: 'valid', reason: null });
        // Resistencia inspiratoria APARENTE: la otra mitad de lo que una oclusión enseña. La caída de presión que
        // desaparece al parar el flujo es resistiva, pero si la meseta sigue cayendo durante la oclusión (relajación
        // viscoelástica o redistribución entre unidades) esa caída también entra al numerador: con viscoelast. y
        // Rinsp=10 el número publicado llegó a 15–21. Por eso la tabla la llama «aparente» y no la equipara al
        // parámetro de vía aérea. Ojo con lo que NO es: el vaciamiento no lo gobierna ésta sino la resistencia
        // espiratoria, que en un obstructivo es mucho mayor (SC-03: 10 frente a 30). La constante de tiempo se mide
        // aparte, sobre la rama espiratoria (métrica `tauExp`).
        const rawOk = o.constantFlowInsp && o.qAtFlowEndLps >= MIN_FLOW_FOR_RAW_LPS && o.pawAtFlowEnd > o.pawEnd;
        const raw = rawOk ? (o.pawAtFlowEnd - o.pawEnd) / o.qAtFlowEndLps : null;
        const motivoRaw = o.constantFlowInsp
          ? o.qAtFlowEndLps < MIN_FLOW_FOR_RAW_LPS
            ? 'flujoInsuficienteParaR'
            : o.pawAtFlowEnd <= o.pawEnd
              ? 'sinCaidaResistiva'
              : null
          : 'sinRampaAFlujoConstante';
        values.raw = mkSample('rawHold', raw, 'cmH2O/(L/s)', {
          ...base,
          quality: raw === null ? 'invalid' : 'valid',
          reason: raw === null ? motivoRaw : this.aproximacion() + '(Ppico − Pplat) / flujo inspiratorio al ocluir',
        });
      } else {
        values.cstat = mkSample('cstatHold', null, 'L/cmH2O', {
          ...base,
          quality: 'invalid',
          reason: quality !== 'valid' ? reason : 'denominadorInsuficiente',
        });
        values.driving = mkSample('drivingHold', null, 'cmH2O', {
          ...base,
          quality: 'invalid',
          reason: quality !== 'valid' ? reason : 'denominadorInsuficiente',
        });
        values.raw = mkSample('rawHold', null, 'cmH2O/(L/s)', {
          ...base,
          quality: 'invalid',
          reason: quality !== 'valid' ? reason : 'denominadorInsuficiente',
        });
      }
      Object.assign(
        values,
        this.transpulmonarInspiratoria(
          o,
          base,
          quality,
          reason,
          passiveMechanicsValid,
          pplat,
          denom,
          peepTotPrev === null ? null : prevExp,
        ),
      );
    } else {
      const peepTot = quality === 'valid' ? o.pawEnd : null;
      values.peepTot = mkSample('peepTotHold', peepTot, 'cmH2O', { ...base, quality, reason });
      values.peepe = mkSample('peepeAtHold', o.peepeBeforeOcclusion, 'cmH2O', { ...base, quality, reason });
      values.peepi = mkSample('peepiHold', peepTot === null ? null : peepTot - o.peepeBeforeOcclusion, 'cmH2O', {
        ...base,
        quality,
        reason,
      });
      // ΔPocc (E-136): con esfuerzo la meseta no vale para la PEEPi, pero la caída que produce el músculo con la vía
      // ocluida es justo lo que se mide (Bertoni 2019, C20). Se publica válida aunque la PEEPtot siga inválida con
      // motivo, pero sólo con el inicio del esfuerzo a la vista sobre una base estable y la presión recuperada después.
      const interrumpido = o.cancelled || o.pmaxHit || o.actualDurationS < o.requestedDurationS - 1e-6;
      const inicio = interrumpido ? null : (o.occlusion?.onset ?? null);
      const oscilacion = inicio && !inicio.motivo ? occlusionPressureSwing(o.samples, inicio) : null;
      const motivoDPocc = interrumpido
        ? reason
        : (motivoOclusion(o, oscilacion?.tFinS ?? o.actualDurationS) ?? (oscilacion?.recuperada ? null : 'presionNoRecuperada'));
      values.dPocc = mkSample('dPoccHold', motivoDPocc ? null : (oscilacion?.deltaCmH2O ?? null), 'cmH2O', {
        ...base,
        quality: motivoDPocc ? 'invalid' : 'valid',
        reason: motivoDPocc ?? 'Pva mínima − PEEP total de la base antes del esfuerzo, sin latido (oclusión espiratoria)',
      });
      Object.assign(values, this.transpulmonarEspiratoria(o, base, quality, reason, passiveMechanicsValid, peepTot));
    }
    const result: ProcedureResult = {
      procedureId: o.procedureId,
      kind: o.kind,
      phase: o.cancelled ? 'cancelled' : quality === 'valid' ? 'completed' : 'invalid',
      requestedAtMs: cur?.requestedAtMs ?? simTimeMs,
      startedAtMs: sToMs(o.startSimTimeS),
      completedAtMs: simTimeMs,
      wallTimeMs: this.wallTimeOf(simTimeMs),
      requestedDurationS: o.requestedDurationS,
      actualDurationS: o.actualDurationS,
      breathId: o.breathId,
      quality,
      reason,
      values,
      passiveMechanicsValid,
      // La maniobra queda vinculada a la mecánica que la produjo: sólo las espiratorias válidas la llevan.
      ...(o.kind === 'expHold' && quality === 'valid' ? { contextSig: this.contextSig() } : {}),
    };
    // Se conserva como «último» aunque sea inválido: el usuario debe ver el motivo; un resultado válido anterior queda en el historial.
    this.last[o.kind] = result;
    this.current = null;
  }

  /**
   * Presión esofágica simulada al final de una oclusión, leída como la meseta: sin el latido (con el volumen quieto su
   * media en un ciclo cardíaco es cero) y con el músculo de ese instante. null si no hay canal esofágico.
   */
  private pesAt(vAbsL: number, pmus: number): number | null {
    const ccw = this.chestWallL();
    return ccw === null || !(ccw > 0) ? null : esophagealPressure(vAbsL, ccw, pmus, this.pesOffset());
  }

  /** Por qué no se publica la PL de una oclusión, o null si se puede. */
  private motivoTranspulmonar(quality: Quality, reason: string | null, pasiva: boolean, pes: number | null): string | null {
    if (quality !== 'valid') return reason;
    if (pes === null) return 'sinPresionEsofagica';
    // Mismo criterio que la curva: con la pared más distensible que el sistema la PL no es de un pulmón posible.
    if (this.paredFuera()) return 'paredFueraDelModelo';
    // Con músculo la oclusión no separa pulmón y pared: el cociente de elastancias y la PL,ee exigen un paciente pasivo.
    if (!pasiva) return 'esfuerzoDuranteBloqueo';
    return null;
  }

  /**
   * PL del bloqueo espiratorio por el método directo (Talmor): PL,ee = PEEPtot − Pes,ee. La Pes,ee se guarda con la
   * maniobra: un bloqueo inspiratorio posterior en la misma mecánica la toma como referencia de ΔPes, igual que toma la
   * PEEPtot como referencia de ΔP. Es del modelo, no del equipo: el ventilador no mide presión esofágica.
   */
  private transpulmonarEspiratoria(
    o: HoldOutcome,
    base: ContextoMuestra,
    quality: Quality,
    reason: string | null,
    pasiva: boolean,
    peepTot: number | null,
  ): Record<string, MetricSample> {
    const pes = this.pesAt(o.vAbsEndL, o.pmusEnd);
    const motivo = this.motivoTranspulmonar(quality, reason, pasiva, pes);
    const ok = motivo === null && peepTot !== null && pes !== null;
    const q: Quality = ok ? 'valid' : 'invalid';
    const r = ok ? this.aproximacion() + 'esofágica simulada · PEEPtot − Pes,ee' : motivo;
    return {
      pesEe: mkSample('pesEeHold', ok ? pes : null, 'cmH2O', { ...base, quality: q, reason: r }),
      plEe: mkSample('plEeHold', ok ? peepTot - pes : null, 'cmH2O', { ...base, quality: q, reason: r }),
    };
  }

  /**
   * PL del bloqueo inspiratorio por cociente de elastancias (Gattinoni; Chiumello): EL/Ers = 1 − ΔPes/ΔPva, con ΔPva la
   * misma resta que la presión motriz y ΔPes la Pes de la meseta menos la de su referencia —la Pes,ee del bloqueo
   * espiratorio previo si la presión motriz usó su PEEPtot, o si no la del volumen del inicio de esa respiración CON EL
   * MÚSCULO RELAJADO: una respiración disparada por el paciente empieza con Pmus > 0, y restarla bajaría la referencia,
   * inflaría ΔPes y hundiría la ΔPL de una oclusión pasiva (con Pmus 4 daba 6,06 en vez de 7,53)—:
   *   PL,plat = Pplat · EL/Ers        ΔPL = ΔPva · EL/Ers = ΔPva − ΔPes
   * Con el banco pasivo y lineal es exacto: ΔPes/ΔPva = Crs/Ccw (BM-PL). La ΔPL es la misma por los dos métodos; la PL
   * de meseta NO: la directa, Pplat − Pes,plat, es PL,ee + ΔPL y la que dibuja la curva, y difiere de ésta en
   * PEEPtot·ΔPes/ΔP − Pes,ee (BM-PL-09). La tabla rotula la suya «(cociente)», y su ayuda da las dos cifras.
   */
  private transpulmonarInspiratoria(
    o: HoldOutcome,
    base: ContextoMuestra,
    quality: Quality,
    reason: string | null,
    pasiva: boolean,
    pplat: number | null,
    dPaw: number,
    expPrevio: ProcedureResult | null,
  ): Record<string, MetricSample> {
    const pesPlat = this.pesAt(o.vAbsEndL, o.pmusEnd);
    const pesRef = expPrevio ? (expPrevio.values.pesEe?.value ?? null) : this.pesAt(o.vAbsBreathStartL, 0);
    let motivo = this.motivoTranspulmonar(quality, reason, pasiva, pesPlat);
    if (motivo === null && pesRef === null) motivo = 'sinPresionEsofagica';
    if (motivo === null && !(dPaw >= MIN_CSTAT_DENOMINATOR)) motivo = 'denominadorInsuficiente';
    const cociente = motivo === null ? ((pesPlat as number) - (pesRef as number)) / dPaw : Number.NaN;
    if (motivo === null && !(cociente < MAX_PES_PAW_RATIO)) motivo = 'paredFueraDelModelo';
    const ok = motivo === null && pplat !== null;
    const q: Quality = ok ? 'valid' : 'invalid';
    const r = ok
      ? this.aproximacion() +
        (expPrevio
          ? 'esofágica simulada · cociente de elastancias con la Pes,ee del bloqueo espiratorio previo'
          : 'esofágica simulada · cociente de elastancias con la Pes al inicio de esa inspiración')
      : motivo;
    return {
      pesPlat: mkSample('pesPlatHold', ok ? pesPlat : null, 'cmH2O', { ...base, quality: q, reason: r }),
      plPlat: mkSample('plPlatHold', ok ? (pplat as number) * (1 - cociente) : null, 'cmH2O', { ...base, quality: q, reason: r }),
      deltaPl: mkSample('deltaPlHold', ok ? dPaw * (1 - cociente) : null, 'cmH2O', { ...base, quality: q, reason: r }),
    };
  }

  /** ↑O2 (D QRG 2020 p.12: 2 min, +100 % adulto; fin por tiempo, Stop, favorito o tecla). Restauración idempotente (P). */
  startO2(simTimeMs: number, currentFio2: number, deltaFraction: number, durationMs: number): { accepted: boolean; reason?: string } {
    if (this.o2?.active) return { accepted: false, reason: '↑O2 ya en curso' };
    const target = Math.min(1, currentFio2 + deltaFraction);
    this.o2 = {
      procedureId: this.nextId(),
      active: true,
      savedFio2: currentFio2,
      targetFio2: target,
      startedAtMs: simTimeMs,
      endsAtMs: simTimeMs + durationMs,
      userEditedDuring: false,
      restored: false,
      endCause: null,
    };
    this.controller.applySettings({ fio2: target });
    return { accepted: true };
  }

  noteUserFio2Edit(): void {
    if (this.o2?.active) this.o2.userEditedDuring = true;
  }

  /** Termina ↑O2 y restaura una sola vez. Si el usuario confirmó otra FiO2 durante el procedimiento, esa edición prevalece (P). */
  endO2(simTimeMs: number, cause: 'timer' | 'user' | 'standby'): boolean {
    const o = this.o2;
    if (!o || !o.active) return false;
    o.active = false;
    o.endCause = cause;
    if (!o.restored) {
      o.restored = true;
      if (!o.userEditedDuring) this.controller.applySettings({ fio2: o.savedFio2 });
    }
    this.last.increaseO2 = {
      procedureId: o.procedureId,
      kind: 'increaseO2',
      phase: cause === 'timer' ? 'completed' : 'cancelled',
      requestedAtMs: o.startedAtMs,
      startedAtMs: o.startedAtMs,
      completedAtMs: simTimeMs,
      wallTimeMs: this.wallTimeOf(simTimeMs),
      requestedDurationS: msToS(o.endsAtMs - o.startedAtMs),
      actualDurationS: msToS(simTimeMs - o.startedAtMs),
      breathId: null,
      quality: 'valid',
      reason: `fin:${cause}${o.userEditedDuring ? ';FiO2EditadaPorUsuario:noRestaurada' : ';restaurada'}`,
      values: {},
    };
    return true;
  }

  step(simTimeMs: number): void {
    if (this.o2?.active && simTimeMs >= this.o2.endsAtMs) this.endO2(simTimeMs, 'timer');
  }

  /**
   * En espera: el controlador cierra el bloqueo en curso (evento holdEnded cancelado) sin arrancar otra respiración y
   * descarta el que esperaba en cola; ése se cierra aquí, cancelado por la espera. Antes quedaba «en cola» para
   * siempre y cualquier bloqueo nuevo se rechazaba con PRC-05.
   */
  onStandby(simTimeMs: number): void {
    const cur = this.current;
    if (cur && cur.phase === 'queued') {
      this.current = null;
      this.last[cur.kind] = {
        ...cur,
        phase: 'cancelled',
        completedAtMs: simTimeMs,
        wallTimeMs: this.wallTimeOf(simTimeMs),
        quality: 'invalid',
        reason: 'cancelledByStandby',
        values: {},
      };
    }
    this.endO2(simTimeMs, 'standby');
  }
}
