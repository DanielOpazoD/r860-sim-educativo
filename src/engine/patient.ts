import type { PatientParams } from '../domain/types';
import { circulationParams } from './circulation';
import { recruitClasses, type RecruitClass } from './recruitClasses';

/** Constante de tiempo viscoelástica por omisión (s) cuando se activa E2 sin declararla. */
export const DEFAULT_TAU_VISC_S = 1.2;
/** Fracción de la capacidad del sigmoide donde se cambia a extensión lineal tangente (evita presiones infinitas). */
const SIGMOID_GUARD = 0.005;

export interface SigmoidPV {
  b: number;
  c: number;
  d: number;
}
/** Desplazamiento que ancla la sigmoide en V(P0) = 0, la convención de volumen del modelo. */
const sigmoidA = (s: SigmoidPV, p0: number): number => -s.b / (1 + Math.exp(-(p0 - s.c) / s.d));
/** Compliance local (pendiente dV/dP) en la fracción u = (V − a)/b de la capacidad. */
const sigmoidSlope = (s: SigmoidPV, u: number): number => (s.b / s.d) * u * (1 - u);
/** Presión a la que la sigmoide alcanza la fracción u de su capacidad. */
const sigmoidAt = (s: SigmoidPV, u: number): number => s.c + s.d * Math.log(u / (1 - u));
/**
 * Volumen de equilibrio a una presión dada: el INVERSO EXACTO de `sigmoidPressure`, prolongación por la tangente
 * incluida. Antes era la sigmoide cruda, así que por encima del codo superior las dos curvas discrepaban y el pulmón
 * arrancaba a una presión distinta de la PEEP programada: con la sigmoide de SC-15 y PEEP 50, en Pel 47,8 en vez de
 * 50, y hasta 27 cmH2O de diferencia con sigmoides estrechas que el panel docente admite. Un solo elástico o ninguno.
 */
export function sigmoidVolume(s: SigmoidPV, p0: number, paw: number): number {
  const a = sigmoidA(s, p0);
  const pBaja = sigmoidAt(s, SIGMOID_GUARD);
  const pAlta = sigmoidAt(s, 1 - SIGMOID_GUARD);
  if (paw <= pBaja) return a + SIGMOID_GUARD * s.b + (paw - pBaja) * sigmoidSlope(s, SIGMOID_GUARD);
  if (paw >= pAlta) return a + (1 - SIGMOID_GUARD) * s.b + (paw - pAlta) * sigmoidSlope(s, 1 - SIGMOID_GUARD);
  return a + s.b / (1 + Math.exp(-(paw - s.c) / s.d));
}
/**
 * Presión elástica de la sigmoide. Fuera del intervalo útil se prolonga con la tangente del borde:
 * el modelo nunca devuelve infinitos aunque el ventilador insista por encima de la capacidad.
 */
export function sigmoidPressure(s: SigmoidPV, p0: number, v: number): number {
  const a = sigmoidA(s, p0);
  const u = (v - a) / s.b;
  if (u <= SIGMOID_GUARD) return sigmoidAt(s, SIGMOID_GUARD) + (v - (a + SIGMOID_GUARD * s.b)) / sigmoidSlope(s, SIGMOID_GUARD);
  if (u >= 1 - SIGMOID_GUARD)
    return sigmoidAt(s, 1 - SIGMOID_GUARD) + (v - (a + (1 - SIGMOID_GUARD) * s.b)) / sigmoidSlope(s, 1 - SIGMOID_GUARD);
  return sigmoidAt(s, u);
}
/** Compliance local del sistema respiratorio a un volumen dado (L/cmH2O). */
export function sigmoidCompliance(s: SigmoidPV, p0: number, v: number): number {
  const u = Math.min(1 - SIGMOID_GUARD, Math.max(SIGMOID_GUARD, (v - sigmoidA(s, p0)) / s.b));
  return sigmoidSlope(s, u);
}
/** Volumen de equilibrio pasivo a una presión dada, con el modelo elástico que declare el paciente. */
/** Conductancia con la que se representa el circuito abierto (L/s por cmH2O): 0,5 L/s bajan el nodo a 0,25 cmH2O (P). */
export const DISCONNECT_CONDUCTANCE_LPS_PER_CMH2O = 2;
/**
 * Exponente de la ley del orificio de la fuga, Q = Q10·(P/10)^n. Un orificio turbulento ideal da n = 0,5 (Bernoulli);
 * los orificios calibrados de las mascarillas ResMed AirFit F20 y N20 (curvas presión-flujo de sus guías, 2017) se
 * ajustan con n = 0,562 y 0,557, con error ≤ 1,8 % entre 3 y 40 cmH2O, cuando una ley lineal yerra en más del 50 %.
 */
export const LEAK_ORIFICE_EXPONENT = 0.56;

/**
 * Pulmón y pared torácica por separado: un canal DERIVADO, no un modelo nuevo. La mecánica sigue integrando el sistema
 * respiratorio entero (Pva + Pmus = Pel(V) + R·Q); de su estado se lee, sin realimentarlo, cuánto de la presión elástica
 * es de la pared y cuánto del pulmón. La pared es lineal, sin gradiente gravitatorio (una sola presión pleural para
 * todo el pulmón) y su compliance es la del paciente, la misma que lee la transmisión pleural de la circulación:
 *   Pes = pesOffset + V/Ccw − Pmus             (Pmus: músculo más latido, lo que la ecuación de movimiento suma a Pva)
 *   Palv = Pel(V) − Pmus                        (la presión alveolar: Pva menos la caída resistiva)
 *   PL = Palv − Pes = Pel(V) − V/Ccw − pesOffset
 * Pmus y el latido se cancelan en la PL: actúan sobre la pleura, y lo que el pulmón siente de ellos es el volumen que
 * mueven. Con Pel lineal, PL = (P0 − pesOffset) + V·(1/Crs − 1/Ccw): la elastancia del pulmón es la del sistema menos
 * la de la pared, y un cambio pasivo de presión se reparte como ΔPL = ΔP·(1 − Crs/Ccw).
 */
/**
 * Presión esofágica (pleural) a volumen de relajación del sistema respiratorio, sin músculo (cmH₂O). Signo: negativa,
 * subatmosférica, porque en reposo el retroceso del pulmón tira de la pleura hacia dentro y el de la pared hacia fuera;
 * con P0 = 0 la PL de reposo es entonces +3. Origen: P, propuesta del simulador entre los ≈ −5 de un adulto erguido a
 * volumen de reposo (libro de texto) y la subida de la presión pleural en decúbito; no se calibra con pacientes (E-135).
 * Es el valor por omisión: un paciente puede declarar el suyo (`pesOffsetCmH2O`). Con este −3, una pared lineal y
 * P0 = 0, la PL teleespiratoria del modelo no sale negativa; el obeso mórbido de CC-09 lleva +11, una pleura de reposo
 * alta como la que midió Behazin 2010 (12,5 ± 3,9 cmH₂O), y con él sí sale (E-138). En el paciente crítico en decúbito
 * la Pes teleespiratoria medida suele ser mayor que −3 (peso del mediastino, presión abdominal).
 */
export const PES_OFFSET_CMH2O = -3;

/** Pes de reposo del paciente (cmH₂O): la suya si la declara, si no la del adulto (−3). */
export function pesOffset(params: Pick<PatientParams, 'pesOffsetCmH2O'>): number {
  return params.pesOffsetCmH2O ?? PES_OFFSET_CMH2O;
}

/**
 * Compliance de la pared torácica del paciente (L/cmH₂O). Es un solo parámetro, `circulation.chestWallComplianceL` (con
 * el valor del adulto por omisión si falta): lo leen la transmisión pleural del corazón-pulmón y la presión esofágica
 * simulada, de modo que endurecer la pared mueve a la vez el gasto y la Pes.
 */
export function chestWallCompliance(params: Pick<PatientParams, 'circulation'>): number {
  return circulationParams(params.circulation).chestWallComplianceL;
}

/**
 * Tope de la fracción de la presión alveolar que llega a la pleura, Crs/Ccw (= ΔPes/ΔPva en una oclusión pasiva), P. Es
 * el mismo 0,9 con que la circulación acota la transmisión pleural (`pleuralTransmission`): por encima, la pared sería
 * casi tan distensible como el sistema entero, y con Ccw ≤ Crs la elastancia del pulmón (Ers − Ecw) se haría cero o
 * negativa —una PL que BAJA al inflar—, algo que la pared lineal del modelo no representa. Ahí el canal no se publica.
 */
export const MAX_PES_PAW_RATIO = 0.9;

/**
 * true si la pared queda fuera del modelo para la compliance local del sistema `complianceL` (L/cmH₂O): Crs/Ccw ≥ 0,9.
 * Con la sigmoide se juzga la pendiente local, porque es la que reparte un cambio de volumen entre pulmón y pared.
 */
export function chestWallOutOfModel(complianceL: number, chestWallL: number): boolean {
  return !(chestWallL > 0) || !(complianceL / chestWallL < MAX_PES_PAW_RATIO);
}

/** Oscilación cardiogénica (cmH₂O): la presión sinusoidal que el latido suma a la Pmus. 0 sin latido. */
export function cardiacPressure(params: Pick<PatientParams, 'cardiac'>, tS: number): number {
  const c = params.cardiac;
  return c && c.amplitude > 0 ? c.amplitude * Math.sin(2 * Math.PI * c.hz * tS) : 0;
}

/**
 * Presión esofágica simulada (cmH₂O): Pes = pesOffset + V/Ccw − Pmus. `vAbsL` es el volumen pulmonar absoluto sobre
 * el de relajación (todas las unidades); `pmusTotal`, el músculo más el latido. Pura.
 */
export function esophagealPressure(vAbsL: number, chestWallL: number, pmusTotal: number, offset = PES_OFFSET_CMH2O): number {
  return offset + vAbsL / chestWallL - pmusTotal;
}

/** Presión alveolar (cmH₂O): la presión elástica menos la que aplican el músculo y el latido. Pura. */
export function alveolarPressure(pel: number, pmusTotal: number): number {
  return pel - pmusTotal;
}

/** Presión transpulmonar (cmH₂O): PL = Palv − Pes. Pura. */
export function transpulmonaryPressure(palv: number, pes: number): number {
  return palv - pes;
}

export function equilibriumVolumeFor(
  params: { crs: number; p0: number; sigmoid?: SigmoidPV; recruit?: { frac: number } },
  paw: number,
  recruited = 0,
): number {
  const s = params.sigmoid;
  const escala = 1 + recruited * (params.recruit?.frac ?? 0);
  return s && s.b > 0 ? sigmoidVolume({ ...s, b: s.b * escala }, params.p0, paw) : params.crs * escala * (paw - params.p0);
}

/**
 * Fracción reclutada al arrancar ventilado a una presión dada: abierta cada clase cuya apertura ya queda bajo la
 * distensión de equilibrio (pulmón «recién ventilado», sin historia). Con una sola clase, 0 o 1.
 */
export function recruitmentAtRest(params: { p0: number; recruit?: RecruitParams }, paw: number): number {
  const rc = params.recruit;
  if (!rc) return 0;
  const pdist = paw - params.p0;
  let r = 0;
  for (const c of recruitClasses(rc)) if (pdist > c.pOpen) r += c.w;
  return r;
}
type RecruitParams = Pick<NonNullable<PatientParams['recruit']>, 'pOpen' | 'pClose' | 'dist'>;

/**
 * Modelo mecánico del sistema respiratorio (P · dossier §12):
 *   Paw + Pmus = P0 + Pel(V, Vve) + R(Q)·Q,   Q = dV/dt,   R(Q) = R1 + R2·|Q|
 *
 * Elástico: un compartimento estático (Crs) más un cuerpo de Maxwell opcional (E2 en serie con un amortiguador),
 * el modelo clásico de relajación de esfuerzo (Mount; Bates; D'Angelo):
 *   Pel = P0 + V/Crs + E2·(V − Vve),    dVve/dt = (V − Vve)/tauVisc
 * Con E2 = 0 se reduce exactamente al compartimento único. Con E2 > 0, tras ocluir la presión cae de inmediato
 * lo resistivo (Ppico → P1) y luego decae con tauVisc hasta la meseta estática P2 = P0 + V/Crs.
 * Resistivo: término de Rohrer R2·|Q| sobre la resistencia lineal, distinta en inspiración y espiración.
 *
 * V es el volumen ABSOLUTO sobre el volumen de relajación (V = 0 cuando Pel = P0).
 * No se reinicia al cambiar PEEP, al cambiar de vista ni al empezar una maniobra.
 */
export class PatientModel {
  params: PatientParams;
  /** Volumen absoluto sobre relajación (L). */
  v: number;
  /** Volumen que ya atravesó el amortiguador viscoelástico (L). Sin E2 sigue pegado a `v`. */
  vVisc: number;
  /** Volumen de la segunda unidad alveolar (L), si el paciente la declara. */
  v2: number;
  /** Clases de unidades reclutables (una sin `recruit.dist`) y la fracción abierta de cada una (0–1). */
  private clases: RecruitClass[] = [];
  private rClase: number[] = [];
  /** Fracción abierta media, Σ wᵢ·rᵢ: la que escala la capacidad. Con una clase es exactamente su rᵢ. */
  private rMedia = 0;

  constructor(params: PatientParams, initialV = 0) {
    this.params = { ...params };
    this.v = initialV;
    this.vVisc = initialV; // arranca relajado: Pel(0) = P0
    this.sincronizarClases(0);
    // Sin historia: abierta cada clase cuya apertura ya supera la distensión del pulmón cerrado a este volumen.
    const pdist = this.pelStaticAt(initialV, 0) - params.p0;
    this.fijarClases((c, r) => (pdist > c.pOpen ? 1 : r));
    const sec = params.second;
    // La segunda unidad arranca en equilibrio a la misma presión que la principal.
    this.v2 = sec ? sec.crs * (this.pelStatic(initialV) - params.p0) : 0;
  }

  /**
   * Fracción reclutada de la capacidad ganable (0–1). Sólo con `recruit` declarado: cada clase de unidades abre cuando
   * la distensión supera su `pOpen`, se cierra por debajo de su `pClose` y entre ambas conserva el estado (histéresis
   * estática de la curva P-V). Con varias clases es la media ponderada; asignarla abre todas las clases por igual.
   */
  get recruited(): number {
    return this.rMedia;
  }
  set recruited(r: number) {
    this.rClase.fill(r);
    this.rMedia = r;
  }
  /** Fracción abierta de cada clase (copia), de la apertura más baja a la más alta. */
  get recruitedByClass(): number[] {
    return [...this.rClase];
  }

  /**
   * Rehace las clases con los parámetros vigentes. Si su número cambia, todas arrancan con la fracción media que había
   * (`previa`): la capacidad, y con ella la presión al mismo volumen, no salta por cambiar la descripción del pulmón.
   */
  private sincronizarClases(previa: number): void {
    const rc = this.recruitCfg;
    const clases = rc ? recruitClasses(rc) : [];
    if (clases.length !== this.rClase.length) this.rClase = clases.map(() => previa);
    this.clases = clases;
    this.rMedia = this.mediaClases();
  }
  /** Σ wᵢ·rᵢ. Con una clase de peso 1 devuelve su rᵢ sin redondeo. */
  private mediaClases(): number {
    let s = 0;
    for (let i = 0; i < this.clases.length; i++) s += (this.clases[i] as RecruitClass).w * (this.rClase[i] as number);
    return s;
  }
  /** Aplica a cada clase una regla (clase, fracción actual) → fracción nueva y recalcula la media. */
  private fijarClases(regla: (c: RecruitClass, r: number) => number): void {
    for (let i = 0; i < this.clases.length; i++) this.rClase[i] = regla(this.clases[i] as RecruitClass, this.rClase[i] as number);
    this.rMedia = this.mediaClases();
  }

  /** Configuración de reclutamiento activa, o null si el paciente no la declara (frac ≤ 0 la apaga). */
  private get recruitCfg(): NonNullable<PatientParams['recruit']> | null {
    const rc = this.params.recruit;
    return rc && Number.isFinite(rc.frac) && rc.frac > 0 ? rc : null;
  }
  /** Factor por el que la reclutación agranda la capacidad elástica de la unidad principal: 1 + r·frac. */
  private capacityScale(recruited: number = this.recruited): number {
    const rc = this.recruitCfg;
    return rc ? 1 + recruited * rc.frac : 1;
  }
  /** Pel estática con una fracción reclutada dada, sin tocar el estado. */
  private pelStaticAt(v: number, recruited: number): number {
    const s = this.params.sigmoid,
      escala = this.capacityScale(recruited);
    return s && s.b > 0 ? sigmoidPressure({ ...s, b: s.b * escala }, this.params.p0, v) : this.params.p0 + v / (this.params.crs * escala);
  }

  /**
   * Avanza la fracción reclutada un tramo. La distensión que manda es la elástica estática (Pel − P0): por encima
   * de `pOpen` abre exponencialmente hacia 1 con `tauOpenS`; por debajo de `pClose` se cierra hacia 0 con
   * `tauCloseS`; en la banda intermedia no pasa nada — ese punto muerto ES la histéresis: la presión a la que se
   * abrió no es la presión a la que se cierra. Solución exacta del tramo, como `relax`.
   */
  private recruitStep(dt: number, v: number = this.v): void {
    const rc = this.recruitCfg;
    if (!rc || !(dt > 0)) return;
    // Con varias clases, cada una con sus umbrales y la misma distensión: las de apertura baja abren antes y las de
    // cierre alto se cierran antes. Ni abrir ni cerrar mueven el volumen: cambian la capacidad, y con ella la presión.
    const pdist = this.pelStaticAt(v, this.rMedia) - this.params.p0;
    let kAbre = -1,
      kCierra = -1;
    let s = 0;
    for (let i = 0; i < this.clases.length; i++) {
      const c = this.clases[i] as RecruitClass;
      let r = this.rClase[i] as number;
      if (pdist > c.pOpen) {
        if (kAbre < 0) kAbre = Math.exp(-dt / rc.tauOpenS);
        r = 1 - (1 - r) * kAbre;
      } else if (pdist < c.pClose) {
        if (kCierra < 0) kCierra = Math.exp(-dt / rc.tauCloseS);
        r *= kCierra;
      }
      this.rClase[i] = r;
      s += c.w * r;
    }
    this.rMedia = s;
  }

  private get e2(): number {
    const e = this.params.eVisc ?? 0;
    return Number.isFinite(e) && e > 0 ? e : 0;
  }
  private get tauVisc(): number {
    return Math.max(1e-3, this.params.tauViscS ?? DEFAULT_TAU_VISC_S);
  }
  /** Presión que aporta el elemento viscoelástico ahora mismo (cmH2O); 0 sin E2. */
  get pVisc(): number {
    return this.e2 <= 0 ? 0 : this.e2 * (this.v - this.vVisc); // sin elemento no hay aporte: 0·NaN sería NaN
  }

  /**
   * Avanza el elemento viscoelástico un tramo con flujo constante. Solución exacta de dVve/dt = (V − Vve)/tau
   * con V(t) = v0 + q·t, así que la relajación durante una oclusión (q = 0) es exacta a cualquier paso.
   */
  private relax(q: number, dt: number, v0: number): void {
    if (!(dt > 0) || !Number.isFinite(q)) return; // un tramo de duración nula no avanza nada; dividir por él daría NaN
    if (this.e2 <= 0) {
      this.vVisc = v0 + q * dt; // sin componente: si el instructor la activa después, no hay salto de presión
      return;
    }
    const tau = this.tauVisc;
    const k = Math.exp(-dt / tau);
    this.vVisc = v0 + q * dt - q * tau + (this.vVisc - v0 + q * tau) * k;
  }

  /** Presión elástica del sistema respiratorio (cmH2O), estática más viscoelástica. */
  pel(v: number = this.v, vVisc: number = this.vVisc): number {
    return this.pelStatic(v) + (this.e2 <= 0 ? 0 : this.e2 * (v - vVisc));
  }
  /** Presión elástica estática (sin el término viscoelástico): la meseta a la que tiende una oclusión larga. */
  pelStatic(v: number = this.v): number {
    return this.pelStaticAt(v, this.recruited);
  }

  /** Volumen de equilibrio pasivo bajo una presión de vía aérea constante, con la reclutación vigente. */
  equilibriumVolume(paw: number): number {
    return equilibriumVolumeFor(this.params, paw, this.recruited);
  }

  /** Volumen total del pulmón (todas las unidades) sobre el volumen de relajación. */
  get vTotal(): number {
    return this.v + (this.hasSecond ? this.v2 : 0);
  }
  /**
   * Presión que alcanzaría el sistema si se ocluyera hasta equilibrar todas las unidades: la auto-PEEP verdadera.
   * Con una sola unidad es la presión elástica estática; con dos se resuelve por bisección sobre el volumen total.
   */
  equilibratedPressure(v: number = this.v, v2: number = this.v2): number {
    if (!this.hasSecond) return this.pelStatic(v);
    // Se busca el reparto de volumen que iguala las presiones ESTÁTICAS de las dos unidades. Se resuelve sobre el
    // volumen y no sobre la presión para usar exactamente `pelStatic` (con su extensión tangente) y no una segunda
    // definición del mismo elástico, que discreparían por encima de la capacidad de la sigmoide.
    const total = v + v2;
    const dif = (v1: number): number => this.pelStatic(v1) - this.pel2(total - v1);
    let lo = Math.min(0, total) - 5,
      hi = Math.max(0, total) + 5;
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2;
      if (dif(mid) < 0) lo = mid;
      else hi = mid;
    }
    return this.pelStatic((lo + hi) / 2);
  }

  /**
   * Fija el volumen ABSOLUTO del pulmón dejando el estado interno coherente: reparte entre unidades hasta igualar
   * presiones y deja el elemento viscoelástico relajado. Es una orden de banco, no un fenómeno físico.
   */
  setAbsoluteVolume(total: number): void {
    if (!this.hasSecond) {
      this.v = total;
      this.vVisc = total;
      return;
    }
    const dif = (v1: number): number => this.pelStatic(v1) - this.pel2(total - v1);
    let lo = Math.min(0, total) - 5,
      hi = Math.max(0, total) + 5;
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2;
      if (dif(mid) < 0) lo = mid;
      else hi = mid;
    }
    this.v = (lo + hi) / 2;
    this.vVisc = this.v;
    this.v2 = total - this.v;
  }

  /**
   * Lleva todas las unidades al equilibrio pasivo a una presión dada y deja relajado el elemento viscoelástico.
   * La fracción reclutada va al estado estático que corresponde a esa presión: abierta por encima de `pOpen`,
   * cerrada por debajo de `pClose`, y conservada en la banda intermedia (histéresis). Con varias clases, cada una según
   * sus umbrales.
   */
  equilibrateTo(paw: number): void {
    if (this.recruitCfg) {
      const pdist = paw - this.params.p0;
      this.fijarClases((c, r) => (pdist > c.pOpen ? 1 : pdist < c.pClose ? 0 : r));
    }
    const c2 = this.hasSecond ? (this.params.second?.crs ?? 0) : 0;
    this.setAbsoluteVolume(equilibriumVolumeFor(this.params, paw, this.recruited) + c2 * (paw - this.params.p0));
  }

  /**
   * Cambia los parámetros conservando la masa de gas: si el instructor quita la segunda unidad, su volumen pasa a la
   * principal en vez de desaparecer; si la añade, arranca en equilibrio con la presión actual.
   */
  /**
   * Cambia los parámetros conservando el gas. Conmutar la segunda unidad es una acción docente, no un suceso físico:
   * el pulmón no gana ni pierde volumen por ello. Quitarla une su gas al que queda; añadirla reparte el que hay entre
   * las dos hasta igualar presiones. Antes, añadirla creaba gas de la nada (unos 150 mL) porque le daba a la unidad
   * nueva su propio volumen de equilibrio sin quitárselo a la principal.
   */
  applyParams(next: PatientParams): void {
    const teniaSegunda = this.hasSecond;
    const totalPrevio = this.vTotal;
    this.params = { ...next };
    const tieneSegunda = this.hasSecond;
    // Quitada la capacidad reclutable, la fracción abierta desaparece; cambiado el número de clases, todas arrancan con
    // la media que había, y la capacidad no salta.
    if (!this.recruitCfg) {
      this.rClase = [];
      this.rMedia = 0;
    }
    this.sincronizarClases(this.rMedia);
    if (teniaSegunda && !tieneSegunda) {
      this.v = totalPrevio;
      this.v2 = 0;
      if (this.e2 <= 0) this.vVisc = this.v;
    } else if (!teniaSegunda && tieneSegunda) {
      this.setAbsoluteVolume(totalPrevio);
    } else if (this.e2 <= 0) {
      this.vVisc = this.v;
    }
  }

  /** Compliance local de la unidad principal (pendiente de su curva P-V), con la capacidad ya reclutada. */
  complianceMain(v: number = this.v): number {
    const s = this.params.sigmoid,
      escala = this.capacityScale();
    return s && s.b > 0 ? sigmoidCompliance({ ...s, b: s.b * escala }, this.params.p0, v) : this.params.crs * escala;
  }
  /** Compliance local del sistema completo: la suma de las unidades, que es lo que mediría una oclusión larga. */
  compliance(v: number = this.v): number {
    return this.complianceMain(v) + (this.hasSecond ? (this.params.second?.crs ?? 0) : 0);
  }
  /** Constante de tiempo más corta de las ramas: fija el sub-paso de los integradores. */
  private minBranchTau(): number {
    const t1 = Math.min(this.params.rInsp, this.params.rExp) * Math.max(1e-5, this.complianceMain());
    const sec = this.params.second;
    return sec && sec.crs > 0 ? Math.min(t1, Math.min(sec.rInsp, sec.rExp) * sec.crs) : t1;
  }

  /** Resistencia lineal según el sentido del flujo; la espiratoria puede crecer al vaciarse el pulmón. */
  private r1For(q: number, v: number = this.v): number {
    if (q >= 0) return this.params.rInsp;
    const d = this.params.rExpVolumeDep;
    if (!d || d.gain <= 0) return this.params.rExp;
    return this.params.rExp * (1 + d.gain * Math.max(0, 1 - v / Math.max(1e-6, d.vRefL)));
  }
  /** Resistencia espiratoria efectiva al volumen indicado (cmH2O·s/L). */
  expiratoryResistance(v: number = this.v): number {
    return this.r1For(-1, v);
  }

  /**
   * Flujo espiratorio máximo por estrangulamiento (resistor de Starling), o infinito si no hay limitación.
   * Depende sólo del retroceso elástico y de la resistencia aguas arriba: por eso es independiente del esfuerzo
   * espiratorio y de cuánto se baje la presión aguas abajo.
   */
  maxExpiratoryFlow(paw: number, v: number = this.v): number {
    const e = this.params.efl;
    if (!e || paw >= e.pcrit) return Number.POSITIVE_INFINITY; // con la vía aérea por encima del punto crítico no colapsa
    const rus = Math.max(1e-3, e.rusFraction * this.expiratoryResistance(v));
    return Math.max(0, (this.pel(v) - e.pcrit) / rus);
  }

  get hasSecond(): boolean {
    return !!this.params.second && this.params.second.crs > 0;
  }
  /** Hay fuga en la pieza en Y (o el circuito está abierto). */
  get hasLeak(): boolean {
    return !!this.params.disconnected || (this.params.leakLpmAt10 ?? 0) > 0;
  }
  /**
   * Conductancia LINEAL de la fuga (L/s por cmH2O): sólo la desconexión, una fuga tan grande que el nodo queda a presión
   * ambiente sea cual sea el flujo que entregue el ventilador. La fuga del paciente sigue la ley del orificio y no
   * cabe en las soluciones cerradas del nodo: para ella vale 0 y se resuelve por bisección con `leakFlow`.
   */
  private get leakLinearG(): number {
    return this.params.disconnected ? DISCONNECT_CONDUCTANCE_LPS_PER_CMH2O : 0;
  }
  /**
   * Flujo que escapa por la fuga a la presión de nodo dada (L/s; negativo si el nodo queda bajo el ambiente y entra
   * aire). El instructor la fija como litros por minuto a 10 cmH2O, como se especifica una mascarilla; con la presión
   * crece como un orificio, Q10·(|P|/10)^n: a PEEP 5 escapa el 68 % de lo de 10 (no la mitad) y a 20, el 147 % (no el doble).
   */
  leakFlow(py: number): number {
    if (this.params.disconnected) return DISCONNECT_CONDUCTANCE_LPS_PER_CMH2O * py;
    const q10 = (this.params.leakLpmAt10 ?? 0) / 60;
    if (!(q10 > 0) || py === 0) return 0;
    return Math.sign(py) * q10 * Math.pow(Math.abs(py) / 10, LEAK_ORIFICE_EXPONENT);
  }
  /** Compliance del circuito (L/cmH2O); 0 o ausente = tubuladura incompresible. */
  get circuitComplianceL(): number {
    const c = this.params.circuitComplianceLPerCmH2O ?? 0;
    return Number.isFinite(c) && c > 0 ? c : 0;
  }
  /**
   * Recibe (o cede si dV < 0) el gas que el circuito compresible suelta o traga, conservando el estado interno. Con
   * una unidad se suma a su volumen; con dos se reparte igualando presiones estáticas (el viscoelástico relaja al
   * instante en esa combinación, simplificación declarada vía `setAbsoluteVolume`).
   */
  absorbCompressed(dV: number): void {
    if (!Number.isFinite(dV) || Math.abs(dV) < 1e-12) return;
    if (!this.hasSecond) {
      this.v += dV;
      return;
    }
    this.setAbsoluteVolume(this.vTotal + dV);
  }
  /** Presión elástica de la segunda unidad (lineal: sin sigmoide ni viscoelástico, simplificación declarada). */
  pel2(v2: number = this.v2): number {
    return this.params.p0 + v2 / Math.max(1e-6, this.params.second?.crs ?? 1);
  }
  /** Flujo de la segunda unidad para una presión de nodo dada. */
  branch2Flow(paw: number, pmus: number, v2: number = this.v2): number {
    const sec = this.params.second;
    if (!sec || sec.crs <= 0) return 0;
    const dp = paw + pmus - this.pel2(v2);
    return dp / (dp >= 0 ? sec.rInsp : sec.rExp);
  }

  /** Resolver Q para una Paw impuesta (fuente de presión). Con dos unidades devuelve el flujo TOTAL del nodo. */
  flowForPaw(paw: number, pmus: number, v: number = this.v, rSeries = 0, v2: number = this.v2): number {
    const q1 = this.branch1Flow(paw, pmus, v, rSeries);
    return this.hasSecond ? q1 + this.branch2Flow(paw, pmus, v2) : q1;
  }
  /** Flujo sólo de la unidad principal (la que lleva Rohrer, limitación al flujo y dependencia del volumen). */
  branch1Flow(paw: number, pmus: number, v: number = this.v, rSeries = 0): number {
    const dp = paw + pmus - this.pel(v);
    const r1 = this.r1For(dp >= 0 ? 1 : -1, v) + rSeries;
    const r2 = this.params.r2;
    const q = r2 <= 0 ? dp / r1 : Math.sign(dp) * ((-r1 + Math.sqrt(r1 * r1 + 4 * r2 * Math.abs(dp))) / (2 * r2));
    if (q >= 0) return q;
    const qMax = this.maxExpiratoryFlow(paw, v);
    return Number.isFinite(qMax) ? -Math.min(-q, qMax) : q;
  }
  /**
   * Estado del nodo de la vía aérea. La resistencia en serie del circuito y el tope de flujo del ventilador son
   * restricciones del NODO, no de una rama: con una sola unidad esto equivale a sumar rSeries a su resistencia,
   * pero con dos hay que resolverlas antes de repartir, o la segunda unidad quedaría conectada a una fuente ideal.
   */
  nodeState(
    paw: number,
    pmus: number,
    rSeries: number,
    maxFlow: number,
    nonNegativeFlow: boolean,
    v: number = this.v,
    v2: number = this.v2,
    minFlow: number = Number.NEGATIVE_INFINITY,
  ): { py: number; q1: number; q2: number; qLeak: number; clamped: boolean } {
    const ramas = (py: number): { q1: number; q2: number } => ({
      q1: this.branch1Flow(py, pmus, v),
      q2: this.hasSecond ? this.branch2Flow(py, pmus, v2) : 0,
    });
    let py = rSeries > 0 ? this.nodePressureWithSeries(paw, pmus, rSeries, v, v2) : paw;
    let { q1, q2 } = ramas(py);
    let clamped = false;
    // Lo que el ventilador entrega o admite es el flujo de las ramas MÁS la fuga: los topes se aplican a esa suma.
    const fijarTotal = (qTotal: number): void => {
      py = this.nodePressureForFlow(qTotal, pmus, v, v2);
      ({ q1, q2 } = ramas(py));
    };
    const qVent = q1 + q2 + this.leakFlow(py);
    if (qVent > maxFlow) {
      clamped = true;
      fijarTotal(maxFlow);
    } else if (qVent < minFlow) {
      clamped = true;
      fijarTotal(minFlow);
    } else if (nonNegativeFlow && qVent < 0) {
      fijarTotal(0); // válvula inspiratoria de un solo sentido: el circuito queda ocluido (lo que sale del pulmón se va por la fuga)
    }
    return { py, q1, q2, qLeak: this.leakFlow(py), clamped };
  }

  /** Las dos ramas son lineales por tramos en la presión del nodo: entonces el nodo se resuelve en forma cerrada. */
  private branchesLinear(): boolean {
    const d = this.params.rExpVolumeDep;
    return this.params.r2 <= 0 && !this.params.efl && !(d && d.gain > 0);
  }
  /**
   * Resuelve Σ q_i(py) + pendiente·py + término = objetivo en forma cerrada. Cada rama cambia de resistencia al
   * invertirse su flujo, así que la suma es lineal a trozos con un corte por rama; se prueba cada tramo y se acepta
   * la solución que cae dentro de él. Devuelve null si las ramas no son lineales (Rohrer, limitación al flujo…).
   */
  private solveNodeLinear(pmus: number, v: number, v2: number, pendiente: number, termino: number, objetivo: number): number | null {
    if (!this.branchesLinear()) return null;
    const sec = this.params.second;
    if (!sec || sec.crs <= 0) {
      // Una sola rama lineal: q1 = (py − p1)/r con r según el sentido del flujo; se prueba cada sentido.
      const p1 = this.pel(v) - pmus;
      for (const r of [this.params.rInsp, this.params.rExp]) {
        const a = 1 / r + pendiente;
        if (Math.abs(a) < 1e-12) continue;
        const py = (objetivo - (termino - p1 / r)) / a;
        const dp = py - p1;
        if ((r === this.params.rInsp && dp >= -1e-9) || (r === this.params.rExp && dp <= 1e-9)) return py;
      }
      return null;
    }
    const p1 = this.pel(v) - pmus,
      p2 = this.pel2(v2) - pmus;
    const cortes = [p1, p2].sort((a, b) => a - b);
    const tramos: [number, number][] = [
      [Number.NEGATIVE_INFINITY, cortes[0] as number],
      [cortes[0] as number, cortes[1] as number],
      [cortes[1] as number, Number.POSITIVE_INFINITY],
    ];
    for (const [lo, hi] of tramos) {
      const dentro = (lo + Math.min(hi, lo + 1)) / 2; // punto de referencia del tramo para elegir resistencias
      const r1 = dentro >= p1 ? this.params.rInsp : this.params.rExp;
      const r2b = dentro >= p2 ? sec.rInsp : sec.rExp;
      const a = 1 / r1 + 1 / r2b + pendiente;
      const b = -p1 / r1 - p2 / r2b + termino;
      if (Math.abs(a) < 1e-12) continue;
      const py = (objetivo - b) / a;
      if (py >= lo - 1e-9 && py <= hi + 1e-9) return py;
    }
    return null;
  }

  /**
   * Evaluaciones del solucionador del nodo desde que se creó el modelo. Cuesta un entero por evaluación y da un
   * guardián de rendimiento determinista: contar el trabajo no depende de la máquina ni de la instrumentación de
   * cobertura, al revés que medir tiempo de reloj. Las ramas lineales se resuelven en forma cerrada y no lo mueven.
   */
  solverEvals = 0;

  /** Presión del nodo cuando el circuito interpone una resistencia en serie: por ella pasa el flujo total de las ramas. */
  nodePressureWithSeries(paw: number, pmus: number, rSeries: number, v: number = this.v, v2: number = this.v2): number {
    if (!(rSeries > 0)) return paw;
    const gFuga = this.leakLinearG;
    // La fuga del orificio no es lineal: con ella el nodo se resuelve por bisección.
    const orificio = this.hasLeak && !this.params.disconnected;
    if ((this.hasSecond || gFuga > 0) && !orificio) {
      const exacto = this.solveNodeLinear(pmus, v, v2, 1 / rSeries + gFuga, -paw / rSeries, 0);
      if (exacto !== null) return exacto;
    }
    const g = (py: number): number => {
      this.solverEvals++;
      return (
        this.branch1Flow(py, pmus, v) + (this.hasSecond ? this.branch2Flow(py, pmus, v2) : 0) + this.leakFlow(py) - (paw - py) / rSeries
      );
    };
    let lo = Math.min(paw, this.pel(v), this.hasSecond ? this.pel2(v2) : paw) - pmus - 1;
    let hi = Math.max(paw, this.pel(v), this.hasSecond ? this.pel2(v2) : paw) - pmus + 1;
    for (let i = 0; i < 60 && g(lo) > 0; i++) lo -= Math.max(1, Math.abs(lo));
    for (let i = 0; i < 60 && g(hi) < 0; i++) hi += Math.max(1, Math.abs(hi));
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2;
      if (g(mid) < 0) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /**
   * Presión del nodo de la vía aérea que produce un flujo total dado, resuelta por bisección: las ramas pueden ser
   * no lineales (Rohrer, limitación al flujo), pero el flujo total crece de forma monótona con la presión del nodo.
   */
  nodePressureForFlow(qTotal: number, pmus: number, v: number = this.v, v2: number = this.v2): number {
    const gFuga = this.leakLinearG;
    const orificio = this.hasLeak && !this.params.disconnected;
    if ((this.hasSecond || gFuga > 0) && !orificio) {
      const exacto = this.solveNodeLinear(pmus, v, v2, gFuga, 0, qTotal);
      if (exacto !== null) return exacto;
    }
    const f = (py: number): number => {
      this.solverEvals++;
      return this.branch1Flow(py, pmus, v) + this.branch2Flow(py, pmus, v2) + this.leakFlow(py);
    };
    let lo = Math.min(this.pel(v), this.pel2(v2)) - pmus - 1;
    let hi = Math.max(this.pel(v), this.pel2(v2)) - pmus + 1;
    for (let i = 0; i < 60 && f(lo) > qTotal; i++) lo -= Math.max(1, Math.abs(lo));
    for (let i = 0; i < 60 && f(hi) < qTotal; i++) hi += Math.max(1, Math.abs(hi));
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) < qTotal) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /** Paw resultante para un flujo impuesto (fuente de flujo). */
  pawForFlow(q: number, pmus: number, v: number = this.v): number {
    // Con dos unidades, con limitación al flujo o con fuga la relación no es invertible en forma cerrada: se resuelve el nodo.
    if (this.hasSecond || this.params.efl || this.hasLeak) return this.nodePressureForFlow(q, pmus, v);
    const r = this.r1For(q, v) + this.params.r2 * Math.abs(q);
    return this.pel(v) + r * q - pmus;
  }

  /**
   * Integra un tramo con Paw impuesta constante y Pmus dada por función del tiempo (RK2/Heun, con sub-pasos si dt/tau es grande).
   * Devuelve el cambio de volumen (∫Q dt exacto por definición) y el flujo al final.
   */
  integratePressureSource(
    paw: number,
    pmusAt: (tS: number) => number,
    t0: number,
    dt: number,
    nonNegativeFlow = false,
    maxFlow = Number.POSITIVE_INFINITY,
    rSeries = 0,
    minFlow = Number.NEGATIVE_INFINITY,
  ): { dV: number; qEnd: number; clamped: boolean; dVLeak: number; qLeakEnd: number; pyEnd: number } {
    if (!(dt > 0)) {
      const n = this.nodeState(paw, pmusAt(t0), rSeries, maxFlow, nonNegativeFlow, this.v, this.v2, minFlow);
      return { dV: 0, qEnd: n.q1 + n.q2, clamped: false, dVLeak: 0, qLeakEnd: n.qLeak, pyEnd: n.py };
    }
    const tauMin = this.minBranchTau();
    const nSub = Math.min(1000, Math.max(1, Math.ceil(dt / (0.2 * Math.max(1e-6, tauMin)))));
    // El tope de flujo (válvula/actuador) se aplica dentro de cada etapa del RK2, no en un paso aparte: así no hay
    // sobreimpulso dependiente de dt cuando el flujo libre cruza el tope a mitad de paso (revisión E24).
    const f = (pw: number, pm: number, vv: number): number => {
      const q = this.flowForPaw(pw, pm, vv, rSeries);
      return Math.min(maxFlow, Math.max(minFlow, nonNegativeFlow ? Math.max(0, q) : q));
    };
    const h = dt / nSub;
    const v0 = this.v;
    const v20 = this.v2;
    let v = v0;
    let v2 = v20;
    let t = t0;
    let q = 0;
    // Con dos unidades o con fuga el nodo se resuelve primero (circuito, fuga y tope del ventilador) y después se reparte.
    const nodo = (pm: number, vv: number, vv2: number): { py: number; q1: number; q2: number; qLeak: number; clamped: boolean } =>
      this.nodeState(paw, pm, rSeries, maxFlow, nonNegativeFlow, vv, vv2, minFlow);
    const porNodo = this.hasSecond || this.hasLeak;
    let clampedAlguna = false;
    let dVLeak = 0;
    for (let i = 0; i < nSub; i++) {
      const vSub = v;
      if (porNodo) {
        const a = nodo(pmusAt(t), v, v2);
        const b = nodo(pmusAt(t + h), v + h * a.q1, v2 + h * a.q2);
        v += (h / 2) * (a.q1 + b.q1);
        v2 += (h / 2) * (a.q2 + b.q2);
        dVLeak += (h / 2) * (a.qLeak + b.qLeak);
        q = b.q1 + b.q2;
        clampedAlguna = clampedAlguna || a.clamped || b.clamped;
      } else {
        const k1 = f(paw, pmusAt(t), v);
        const k2 = f(paw, pmusAt(t + h), v + h * k1);
        v += (h / 2) * (k1 + k2);
        q = k2;
      }
      // El elemento viscoelástico se congela dentro del sub-paso (tauVisc ≫ h) y avanza con el flujo medio del tramo.
      this.relax((v - vSub) / h, h, vSub);
      this.recruitStep(h, v);
      t += h;
    }
    this.v = v;
    this.v2 = v2;
    if (porNodo) {
      const fin = nodo(pmusAt(t), v, v2);
      const qFin = fin.q1 + fin.q2;
      return {
        dV: v - v0 + (v2 - v20),
        qEnd: Number.isFinite(qFin) ? qFin : q,
        clamped: fin.clamped || clampedAlguna,
        dVLeak,
        qLeakEnd: fin.qLeak,
        pyEnd: fin.py,
      };
    }
    const qFree = this.flowForPaw(paw, pmusAt(t), v, rSeries, v2);
    const qFin = f(paw, pmusAt(t), v);
    const qEnd = Number.isFinite(qFin) ? qFin : q;
    // También cuenta como tope la válvula de un solo sentido: con flujo libre negativo el nodo queda ocluido y su presión
    // es la del pulmón, no la impuesta.
    const clamped = qFree > maxFlow || qFree < minFlow || (nonNegativeFlow && qFree < 0);
    // Sin fuga la presión del nodo es la impuesta menos la caída en la resistencia en serie (o la del flujo topado).
    const pyEnd = clamped ? this.pawForFlow(qEnd, pmusAt(t), v) : paw - rSeries * qEnd;
    return { dV: v - v0, qEnd, clamped, dVLeak: 0, qLeakEnd: 0, pyEnd };
  }

  /**
   * Integra un tramo con flujo TOTAL impuesto. Con una sola unidad es exacto (V lineal en t). Con dos unidades el
   * reparto entre ramas cambia dentro del tramo, así que se sub-divide y en cada sub-paso se resuelve la presión
   * del nodo: con q = 0 eso es exactamente el pendelluft (el gas pasa de una unidad a la otra con el circuito cerrado).
   */
  integrateFlowSource(q: number, dt: number, pmus = 0): { dV: number } {
    if (!(dt > 0)) return { dV: 0 };
    if (!this.hasSecond && !this.hasLeak) {
      const v0 = this.v;
      const dV = q * dt;
      this.v += dV;
      this.relax(q, dt, v0);
      this.recruitStep(dt, this.v); // con q = 0 (oclusión) el volumen no cambia pero la presión sostenida recluta
      return { dV };
    }
    const tauMin = this.minBranchTau();
    const nSub = Math.min(1000, Math.max(1, Math.ceil(dt / (0.2 * Math.max(1e-6, tauMin)))));
    const h = dt / nSub;
    for (let i = 0; i < nSub; i++) {
      const before = this.v;
      // El esfuerzo es común a las dos unidades: desplaza la presión del nodo pero no el reparto entre ramas.
      // Aun así entra en el cálculo porque la limitación al flujo se conmuta comparando la Pva REAL con la presión crítica.
      const py1 = this.nodePressureForFlow(q, pmus, this.v, this.v2);
      const k1a = this.branch1Flow(py1, pmus, this.v),
        k1b = this.branch2Flow(py1, pmus, this.v2);
      const py2 = this.nodePressureForFlow(q, pmus, this.v + h * k1a, this.v2 + h * k1b);
      const k2a = this.branch1Flow(py2, pmus, this.v + h * k1a),
        k2b = this.branch2Flow(py2, pmus, this.v2 + h * k1b);
      this.v += (h / 2) * (k1a + k2a);
      this.v2 += (h / 2) * (k1b + k2b);
      this.relax((this.v - before) / h, h, before);
      this.recruitStep(h, this.v);
    }
    return { dV: q * dt }; // lo que entrega el ventilador lo fija el flujo impuesto; el reparto entre unidades (y la fuga) es interno
  }
}
