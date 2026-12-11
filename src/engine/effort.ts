import type { EffortParams } from '../domain/types';
import { mulberry32 } from './sensors';

/** Constante de tiempo por omisión de la relajación en la forma 'riseRelax' (s), P. */
export const DEFAULT_RELAX_TAU_S = 0.15;

/**
 * Impulso químico por omisión (E-140; banco BM-IQ). `gapMmHg`: distancia del umbral apneico bajo la PaCO₂ habitual, que
 * fija también la pendiente (respirando sin ayuda, V̇E eupneica / brecha ≈ 1,2 L/min/mmHg con 7,5 L/min). Medida bajo
 * la eupnea: 3–6 Torr en el sueño NREM (Skatrud y Dempsey 1983), 1,5–5,8 con PS (Meza 1998); 6 es el borde alto, P,
 * elegido por estabilidad: con la cinética del CO₂ acelerada (ACELERACION_TEJIDOS) una brecha de 3–4 da respiración
 * periódica ya con PS 5–10, y con los depósitos de un adulto real no. `delayS`: retardo pulmón → quimiorreceptor, P.
 * `tauS`: un solo quimiorreceptor entre el periférico rápido y el central lento, P. `maxFactor`: tope del músculo, P.
 */
export const DEFAULT_CHEMO = { gapMmHg: 6, delayS: 6, tauS: 20, maxFactor: 3 };

/**
 * Esfuerzo muscular sintético (P): dos formas de pulso de Pmus con amplitud, frecuencia y duración,
 * cuya fase es independiente del reloj del ventilador. 'riseRelax' es la fisiológica (subida hasta el
 * pico al final de la inspiración neural y relajación exponencial del diafragma, P). Pmus > 0 favorece
 * la entrada de gas.
 */
export class EffortGenerator {
  params: EffortParams;
  private rng: () => number;
  private onsetS: number | null = null;
  private periodS = 0;
  private ampFactor = 1;
  /** Disparo reverso: respiraciones de máquina contadas y onset de la contracción evocada pendiente. */
  private machineCount = 0;
  private reverseOnsetS: number | null = null;
  /** Impulso químico: PaCO₂ que ve el quimiorreceptor (null hasta el primer paso), su retardo y la PaCO₂ habitual. */
  private quimioVista: number | null = null;
  private quimioCola: Float64Array | null = null;
  private quimioIdx = 0;
  private quimioEupnea = 40;
  /** Factor del esfuerzo en curso y del anterior, fijados al empezar cada uno (la forma del pulso no se rompe). */
  private quimioK = Number.NEGATIVE_INFINITY;
  private quimioF = 1;
  private quimioFPrev = 1;
  constructor(params: EffortParams, seed = 1) {
    this.params = { ...params };
    this.rng = mulberry32(seed);
  }
  /** Subida en cuarto de seno hasta `ti` y relajación exponencial; la forma del disparo reverso es siempre ésta. */
  private riseRelaxPulse(tau: number, amp: number, ti: number): number {
    const p = this.params;
    if (tau < ti) return amp * Math.sin((Math.PI * tau) / (2 * ti));
    const tauRel = Math.max(1e-3, p.relaxTauS ?? DEFAULT_RELAX_TAU_S);
    const v = amp * Math.exp(-(tau - ti) / tauRel);
    return v < 1e-3 * amp ? 0 : v;
  }
  /** Forma del pulso espontáneo: `tau` dentro del esfuerzo, `amp` pico, `ti` instante del pico (riseRelax) o duración (halfSine). */
  private pulse(tau: number, amp: number, ti: number): number {
    const p = this.params;
    if ((p.shape ?? 'halfSine') === 'halfSine') return tau < ti ? amp * Math.sin((Math.PI * tau) / ti) : 0;
    return this.riseRelaxPulse(tau, amp, ti);
  }
  /**
   * Contracción espiratoria activa (P): medio seno NEGATIVO que arranca al final de la inspiración neural (τ = ti)
   * y se suma a la cola de relajación, así que la suma puede pasar por cero sin discontinuidad. Duración con tope
   * 0,8·(período − ti) para que el pulso no invada el siguiente esfuerzo.
   */
  private expPulse(tau: number, ti: number, periodS: number, ampFactor: number): number {
    const p = this.params;
    const a = (p.expAmplitude ?? 0) * ampFactor;
    if (!(a > 0) || !(periodS > ti)) return 0;
    const te = Math.min(p.expTiS ?? 0.6, 0.8 * (periodS - ti));
    if (!(te > 0)) return 0;
    const tauE = tau - ti;
    return tauE >= 0 && tauE < te ? -a * Math.sin((Math.PI * tauE) / te) : 0;
  }
  /** Sortea período y amplitud del próximo esfuerzo; dos sorteos en orden fijo para que la serie sea reproducible. */
  private draw(): void {
    const p = this.params,
      v = p.variability;
    this.periodS = (60 / p.ratePerMin) * (1 + (v?.periodFrac ?? 0) * (2 * this.rng() - 1));
    this.ampFactor = 1 + (v?.amplitudeFrac ?? 0) * (2 * this.rng() - 1);
  }
  /**
   * Avanza el quimiorreceptor un paso con la PaCO₂ arterial del modelo y la habitual del paciente (sólo con `chemo`).
   * La PaCO₂ vista parte de la habitual: el primer esfuerzo vale la amplitud programada.
   */
  chemoStep(dtS: number, paco2: number, eupneaMmHg: number): void {
    const c = this.params.chemo;
    if (!c) {
      this.quimioVista = null;
      this.quimioCola = null;
      return;
    }
    this.quimioEupnea = eupneaMmHg;
    const n = Math.max(0, Math.round((c.delayS ?? DEFAULT_CHEMO.delayS) / dtS));
    if (this.quimioVista === null) this.quimioVista = eupneaMmHg;
    if (!this.quimioCola || this.quimioCola.length !== n) {
      // Al empezar, el receptor parte de la PaCO₂ habitual y su historia (el retardo) también: la primera PaCO₂ que ve
      // llega con todo su retardo. Si cambia el retardo a mitad de camino, la cola nueva parte de la PaCO₂ de ahora.
      this.quimioCola = new Float64Array(n).fill(this.quimioCola ? paco2 : eupneaMmHg);
      this.quimioIdx = 0;
    }
    let retrasada = paco2;
    if (n > 0) {
      retrasada = this.quimioCola[this.quimioIdx]!;
      this.quimioCola[this.quimioIdx] = paco2;
      this.quimioIdx = (this.quimioIdx + 1) % n;
    }
    const tau = c.tauS ?? DEFAULT_CHEMO.tauS;
    this.quimioVista += (retrasada - this.quimioVista) * (1 - Math.exp(-dtS / tau));
  }
  /** Factor del impulso químico ahora (1 sin `chemo`): 1 a la PaCO₂ habitual, 0 en el umbral apneico y por debajo. */
  get chemoFactor(): number {
    const c = this.params.chemo;
    if (!c || this.quimioVista === null) return 1;
    const brecha = c.gapMmHg ?? DEFAULT_CHEMO.gapMmHg;
    return Math.max(0, Math.min(c.maxFactor ?? DEFAULT_CHEMO.maxFactor, 1 + (this.quimioVista - this.quimioEupnea) / brecha));
  }
  /** PaCO₂ que ve el quimiorreceptor (mmHg), o null sin impulso químico. */
  get chemoPaco2(): number | null {
    return this.params.chemo ? this.quimioVista : null;
  }
  /** Factor del esfuerzo número `k` (fórmula periódica): se fija la primera vez que se pide y vale todo el esfuerzo. */
  private factorDelEsfuerzo(k: number): number {
    if (k > this.quimioK || k < this.quimioK - 1) {
      this.quimioFPrev = k === this.quimioK + 1 ? this.quimioF : this.chemoFactor;
      this.quimioF = this.chemoFactor;
      this.quimioK = k;
    }
    return k === this.quimioK ? this.quimioF : this.quimioFPrev;
  }
  /**
   * Disparo reverso (P): cada respiración iniciada por la máquina ('mandatory'/'backup') puede evocar una
   * contracción fase-bloqueada; una de cada `ratio` la programa `delayS` después del inicio de la insuflación.
   * Sólo una evocada pendiente: una notificación que llega antes de la anterior la sobrescribe.
   */
  notifyMachineBreath(tS: number): void {
    const r = this.params.reverse;
    if (!this.params.enabled || !r || r.amplitude <= 0) return;
    this.machineCount++;
    if (this.machineCount % (r.ratio ?? 1) === 0) this.reverseOnsetS = tS + r.delayS;
  }
  pmusAt(tS: number): number {
    const p = this.params;
    if (!p.enabled) return 0;
    // Si quitaron `reverse` por setEffort, el conteo se limpia una vez (con params externos no hay setter).
    if (!p.reverse && this.machineCount > 0) {
      this.machineCount = 0;
      this.reverseOnsetS = null;
    }
    let evocado = 0;
    if (p.reverse && p.reverse.amplitude > 0 && this.reverseOnsetS !== null && tS >= this.reverseOnsetS)
      evocado = this.riseRelaxPulse(tS - this.reverseOnsetS, p.reverse.amplitude, p.tiS);
    if (p.amplitude <= 0 || p.ratePerMin <= 0) return evocado;
    const v = p.variability;
    // Sin variabilidad la fórmula periódica pura se conserva bit a bit: mismo resultado que siempre.
    if (!v || (v.amplitudeFrac === 0 && v.periodFrac === 0)) {
      const period = 60 / p.ratePerMin;
      const tau = (((tS - p.phaseS) % period) + period) % period;
      if (p.chemo) {
        // El factor se fija al empezar cada esfuerzo: cambia entre uno y otro, no dentro.
        const f = this.factorDelEsfuerzo(Math.floor((tS - p.phaseS) / period));
        return this.pulse(tau, p.amplitude * f, p.tiS) + this.expPulse(tau, p.tiS, period, f) + evocado;
      }
      return this.pulse(tau, p.amplitude, p.tiS) + this.expPulse(tau, p.tiS, period, 1) + evocado;
    }
    // Con variabilidad los esfuerzos se encadenan: cada uno sortea su período y su amplitud (monótono en t), y con
    // impulso químico fija además su factor.
    if (this.onsetS === null) {
      this.onsetS = p.phaseS;
      this.draw();
      if (p.chemo) this.quimioF = this.chemoFactor;
    }
    while (tS >= this.onsetS + this.periodS) {
      this.onsetS += this.periodS;
      this.draw();
      if (p.chemo) this.quimioF = this.chemoFactor;
    }
    if (tS < this.onsetS) return evocado;
    const tau = tS - this.onsetS,
      ti = Math.min(p.tiS, 0.8 * this.periodS);
    if (p.chemo) {
      const f = this.ampFactor * this.quimioF;
      return this.pulse(tau, p.amplitude * f, ti) + this.expPulse(tau, ti, this.periodS, f) + evocado;
    }
    return this.pulse(tau, p.amplitude * this.ampFactor, ti) + this.expPulse(tau, ti, this.periodS, this.ampFactor) + evocado;
  }
}
