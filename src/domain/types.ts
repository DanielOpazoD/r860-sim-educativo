import type { CmH2O, Fraction, Liters, LitersPerCmH2O, LitersPerSecond, CmH2OSecondsPerLiter } from './units';

/** Calidad de una medición. `null` como valor se muestra como «---», nunca como 0 ni como Off. */
export type Quality = 'valid' | 'stale' | 'unavailable' | 'invalid' | 'inProgress';
export type MetricSource = 'ventilator' | 'airwayModule' | 'procedure' | 'derivedModel' | 'fixture';

/** Contrato de muestra métrica (dossier §15). Cada número lleva sensor, respiración, hora y calidad. */
export interface MetricSample {
  key: string;
  value: number | null;
  unit: string;
  source: MetricSource;
  simTimeMs: number;
  breathId: string | null;
  procedureId: string | null;
  quality: Quality;
  reason: string | null;
  windowMs: number | null;
}

export type PatientType = 'adult' | 'pediatric' | 'neonatal';
export type ModeId =
  | 'AC_VC'
  | 'AC_PC'
  | 'CPAP_PS'
  | 'AC_PRVC'
  | 'SIMV_VC'
  | 'SIMV_PC'
  | 'SIMV_PRVC'
  | 'SBT'
  | 'NIV'
  | 'VS'
  | 'BILEVEL'
  | 'BILEVEL_VG'
  | 'APRV'
  | 'NCPAP'
  | 'O2_THERAPY';

export type OffOr<T> = T | 'off';

export type VentMode = 'AC_VC' | 'AC_PC' | 'CPAP_PS';

/**
 * Ajustes programados (familia de temporización «I:E, control de flujo apagado», O en P1/P3 + D ficha 2014).
 * A/C VC usa vt/plimit/pausePct; A/C PC usa pinsp/riseMs; CPAP/PS usa psupport/expTriggerPct/riseMs y el respaldo
 * (minRate, backupPinsp, backupTinspS, apneaTimeS). Los demás son comunes.
 */
export interface VcSettings {
  mode: VentMode;
  /** Fracción 0.21..1 */
  fio2: Fraction;
  /** Litros */
  vt: Liters;
  /** Respiraciones por minuto */
  rr: number;
  /** Razón I/E como número (1:1.5 -> 1/1.5). */
  ie: number;
  /** cmH2O o 'off' (Off => ambiente, decisión P). */
  peep: OffOr<CmH2O>;
  /** Presión máxima: alcanzarla termina la inspiración. */
  pmax: CmH2O;
  /** Límite de presión en VC: limita y mantiene la presión el tiempo inspiratorio restante. */
  plimit: CmH2O;
  /** Pausa inspiratoria como fracción de Tinsp (0..0.75). */
  pausePct: Fraction;
  /** Control asistido (disparo por paciente) habilitado. */
  assistControl: boolean;
  /** Trigger por flujo, L/s interno. */
  flowTrigger: LitersPerSecond;
  /** Flujo de base espiratorio, L/s interno. D ficha 2014 «2 a 10 L/min (0.5)» adulto. */
  biasFlow: LitersPerSecond;
  /** Disparo por presión en lugar de por flujo (D ficha 2014: ambos tipos existen). */
  triggerByPressure: boolean;
  /** Umbral de presión bajo PEEP (cmH2O negativos). D ficha 2014 «−10 a −3 (0.5); −3 a −0.25 (0.25)». */
  pressureTrigger: CmH2O;
  /** A/C PC: presión inspiratoria SOBRE PEEP (cmH2O). D ficha 2014 «Pinsp 1–98». */
  pinsp: CmH2O;
  /** A/C PC y CPAP/PS: rampa de presión (ms). D ficha 2014 «Tiempo de rampa 0–500 ms (50)»; «en PS … sólo para respiración soportada». */
  riseMs: number;
  /** CPAP/PS: presión de soporte SOBRE PEEP (cmH2O). D ficha 2014 «Presión Soporte sobre nivel PEEP: 0 a 60 … CPAP/PS». */
  psupport: CmH2O;
  /** CPAP/PS: fin de la inspiración soportada como fracción del flujo pico. D ficha 2014 «Trigger Espiratorio: 5 a 80 % de flujo pico». */
  expTriggerPct: Fraction;
  /** CPAP/PS: frecuencia mínima; por debajo de ella entra una respiración controlada por presión (D curso JB72469XX). Off = sin mínimo. */
  minRate: OffOr<number>;
  /** CPAP/PS: Pinsp sobre PEEP de las respiraciones de respaldo (D existencia «Backup Pinsp», JB72469XX). */
  backupPinsp: CmH2O;
  /** CPAP/PS: Tinsp (s) de las respiraciones de respaldo (D existencia «Backup Tinsp», JB72469XX). */
  backupTinspS: number;
  /** Tiempo sin respiración que declara apnea (s). D ficha 2014 «Alarma de apnea: 5 a 60 seg». Sólo se evalúa en CPAP/PS (P). */
  apneaTimeS: number;
}
export type SettingsKey = Exclude<keyof VcSettings, 'mode'>;

/** Límites de alarma (D rangos ficha 2014; valores iniciales P). */
export interface AlarmLimits {
  ppeakLow: OffOr<CmH2O>;
  vteLow: OffOr<Liters>;
  vteHigh: OffOr<Liters>;
  mveLow: OffOr<number>;
  mveHigh: OffOr<number>;
  rrLow: OffOr<number>;
  rrHigh: OffOr<number>;
  fio2Low: OffOr<Fraction>;
  fio2High: OffOr<Fraction>;
  peepeLow: OffOr<CmH2O>;
  peepeHigh: OffOr<CmH2O>;
}

/** Parámetros verdaderos del paciente sintético (sólo panel docente). */
export interface PatientParams {
  crs: LitersPerCmH2O;
  rInsp: CmH2OSecondsPerLiter;
  rExp: CmH2OSecondsPerLiter;
  /** Componente no lineal de Rohrer R2·|Q| (cmH2O/(L/s)²): 0 = resistencia lineal pura. */
  r2: number;
  /**
   * Elastancia viscoelástica E2 (cmH2O/L) del modelo de dos compartimentos en serie (cuerpo de Maxwell).
   * 0 = sin relajación de esfuerzo (un solo compartimento, como hasta v0.3.8).
   */
  eVisc?: number;
  /** Constante de tiempo de la relajación viscoelástica (s). */
  tauViscS?: number;
  /**
   * Curva presión-volumen sigmoidea (Venegas): V(P) = a + b/(1 + e^(−(P−c)/d)), anclada en V(P0) = 0.
   * Ausente o b = 0 → compliance lineal Crs. Con ella aparecen el codo inferior y la sobredistensión.
   */
  sigmoid?: { b: Liters; c: CmH2O; d: CmH2O };
  /**
   * Unidades alveolares reclutables con histéresis (U-47). Una fracción `frac` de la capacidad elástica de la
   * unidad principal está cerrada hasta que la presión de distensión (Pel − P0) supera `pOpen`; abierta, sigue
   * abierta mientras no caiga por debajo de `pClose`. Entre ambas el estado se conserva: es la histéresis
   * estática — subir y bajar la presión no recorre la misma curva. La apertura y el cierre avanzan con sus
   * constantes de tiempo `tauOpenS` y `tauCloseS`. La capacidad efectiva es la declarada × (1 + r·frac), con r
   * la fracción reclutada (0–1): reclutar suma compliance y baja el retroceso elástico al mismo volumen.
   * Sólo la unidad principal; la segunda queda lineal fija (simplificación declarada). Ausente = sin
   * reclutamiento, exactamente el modelo de siempre.
   *
   * `dist` reparte la capacidad ganable en `n` clases de igual peso con umbrales dispersos: aperturas en los cuantiles
   * de una normal de media `pOpen` y desviación `pOpenSd`, cierres en los de una de media `pClose` y desviación
   * `pCloseSd`, emparejados de forma comonótona (lo que abre tarde cierra pronto). Cada clase abre y cierra con la
   * misma regla y las mismas constantes de tiempo; la capacidad efectiva usa la fracción abierta media. Sin `dist`
   * (o con n = 1), un solo par de umbrales: exactamente el modelo anterior.
   */
  recruit?: {
    frac: number;
    pOpen: CmH2O;
    pClose: CmH2O;
    tauOpenS: number;
    tauCloseS: number;
    dist?: { n: number; pOpenSd: CmH2O; pCloseSd: CmH2O };
  };
  /**
   * Limitación al flujo espiratorio (resistor de Starling). Cuando la presión en la vía aérea cae por debajo de
   * `pcrit`, el segmento colapsable se estrecha y el flujo deja de depender de la presión aguas abajo: queda fijado
   * por el retroceso elástico y la resistencia aguas arriba del punto de estrangulamiento.
   *   Qmax = (Pel − pcrit) / (rusFraction · Rexp)
   * Ausente = sin limitación. Con PEEP ≥ pcrit la limitación desaparece, que es el fundamento de la PEEP externa.
   */
  efl?: { pcrit: CmH2O; rusFraction: number };
  /**
   * Calibre de la vía aérea dependiente del volumen: al vaciarse el pulmón las vías se estrechan y la resistencia
   * espiratoria crece.  Rexp(V) = Rexp · (1 + gain · máx(0, 1 − V/vRefL)).
   * Es lo que da la rama espiratoria excavada del bucle flujo-volumen. Ausente o gain = 0 → resistencia constante.
   */
  rExpVolumeDep?: { gain: number; vRefL: Liters };
  /**
   * Segunda unidad alveolar en paralelo con la principal, con su propia compliance y resistencias (unidad lenta o
   * rápida). Ambas comparten el nodo de la vía aérea, así que aparecen la doble exponencial del vaciamiento, la
   * dependencia de la meseta con la duración de la oclusión y el pendelluft: con el circuito ocluido el gas pasa de
   * una unidad a otra hasta igualar presiones. Ausente = un solo compartimento.
   */
  second?: { crs: LitersPerCmH2O; rInsp: CmH2OSecondsPerLiter; rExp: CmH2OSecondsPerLiter };
  /** Presión de referencia (0 en pruebas). */
  p0: CmH2O;
  /**
   * Presión esofágica simulada a volumen de relajación, sin músculo (cmH₂O): el término fijo de
   * Pes = pesOffset + V/Ccw − Pmus. Ausente = −3 (`PES_OFFSET_CMH2O`, E-135). Sólo mueve el canal esofágico derivado
   * (curva Pes/PL y PL de los bloqueos), nunca la mecánica: una pleura de reposo alta (el obeso de CC-09, E-138).
   */
  pesOffsetCmH2O?: CmH2O;
  /** Resistencia de la rama espiratoria + válvula (cmH2O·s/L), en serie con Rexp. D techo del sistema respiratorio; valor P. 0 = ideal. */
  rExpValve?: CmH2OSecondsPerLiter;
  /**
   * Fuga en la pieza en Y, expresada como el flujo que escapa a 10 cmH2O (L/min); lineal con la presión del nodo (P).
   * Con ella el volumen que entrega el ventilador no es el que recibe el pulmón, la PEEP se sostiene sólo mientras el
   * flujo de base cubra la fuga y el disparo por flujo ve la fuga como si fuera el paciente. Ausente o 0 = sin fuga.
   */
  leakLpmAt10?: number;
  /**
   * Compliance del circuito (L/cmH2O): volumen de gas comprimible Cc·Py que retiene la tubuladura. El sensor de flujo
   * está del lado de la máquina, así que ve también el gas que comprime el circuito: en inspiración el pulmón recibe
   * menos de lo entregado (la Cstat medida por bloqueo sale ≈ C + Cc) y en espiración ese gas vuelve por la válvula.
   * Ausente o 0 = circuito incompresible, como hasta ahora. Simplificación declarada: sin inertancia ni acople con la
   * resistencia espiratoria.
   */
  circuitComplianceLPerCmH2O?: number;
  /** Circuito abierto en la Y: el nodo queda a presión ambiente. */
  disconnected?: boolean;
  /**
   * Tiempo de apertura de la válvula espiratoria (ms). La válvula no pasa de cerrada a abierta de golpe: mientras se
   * abre, su resistencia decae y la presión de la vía aérea baja desde la presión alveolar hasta la PEEP en lugar de
   * saltar. 0 = válvula ideal instantánea (banco analítico).
   */
  expValveOpenMs?: number;
  /**
   * Ganancia del lazo de presión de PC y del soporte (L/s² por cmH2O): el flujo de la válvula inspiratoria sube a razón
   * de G·(objetivo − Pva) hasta servir la demanda, así que la presión tarda en llegar al objetivo tras el disparo.
   * Ausente = la del equipo; 0 = fuente de presión ideal que salta al objetivo (banco analítico).
   */
  pressureLoopGain?: number;
  /**
   * Oscilación cardiogénica: el latido desplaza volumen torácico y aparece en el flujo y la presión de la vía aérea
   * como una presión sinusoidal a la frecuencia cardíaca. Ausente o amplitud 0 = sin latido (banco y escenarios de
   * lección). No es esfuerzo: el equipo no la cuenta como músculo.
   */
  cardiac?: { hz: number; amplitude: CmH2O };
  /**
   * Gasometría de modelo (P): producción de CO₂, espacio muerto, bicarbonato y depósito. No realimenta la mecánica y
   * su resultado nunca se muestra en el monitor del equipo. Ausente = adulto de referencia (DEFAULT_GAS del motor).
   */
  gas?: Partial<GasExchangeParams>;
  /** Corazón-pulmón de modelo: retorno venoso, volemia y pared torácica. Los que falten, los del adulto por omisión. */
  circulation?: Partial<CirculationParams>;
}

/** Corazón-pulmón de modelo (P): retorno venoso de Guyton frenado por la presión pleural. */
export interface CirculationParams {
  /** Presión media de llenado sistémico (mmHg): la volemia. */
  pmsfMmHg: number;
  /** Presión de la aurícula derecha sin presión pleural añadida (mmHg). */
  praBaseMmHg: number;
  /** Resistencia al retorno venoso (mmHg·min/L). */
  rvrMmHgMinL: number;
  /** Compliance de la pared torácica (L/cmH₂O): fija qué fracción de la presión alveolar llega a la pleura. */
  chestWallComplianceL: number;
  /** Fracción de la subida de la presión pleural que la presión abdominal devuelve a la Pmsf (0–1). */
  abdominalFraction: number;
  /** Resistencia vascular sistémica (mmHg·min/L). */
  svrMmHgMinL: number;
}

export interface GasExchangeParams {
  /** Producción de CO₂ (mL/min STPD). */
  vco2MlMin: number;
  /** Espacio muerto de la vía aérea, en serie: anatómico más el instrumental (L). */
  deadspaceL: Liters;
  /**
   * Espacio muerto alveolar como fracción del volumen alveolar (VDalv/VTalv, 0–0,8): unidades ventiladas sin perfusión
   * suficiente. Escala con el VT, a diferencia del de la vía aérea.
   */
  alveolarDeadspaceFrac: number;
  /** Bicarbonato plasmático (mEq/L) a la PaCO₂ habitual del paciente. */
  hco3: number;
  /** PaCO₂ habitual (mmHg): aquella a la que el bicarbonato es `hco3`; fuera de ella actúa el tamponamiento agudo. */
  paco2Basal: number;
  /**
   * Capacidad total de los depósitos de CO₂ de un adulto real (L equivalentes, pulmón más sangre y tejidos): fija la pendiente de
   * la apnea y el tramo lento. El motor acelera la parte de la sangre y los tejidos con fines docentes (E-128).
   */
  storeL: Liters;
  /** Hemoglobina (g/dL). */
  hbGdL: number;
  /** Consumo de O₂ (mL/min). Con `vco2MlMin` fija el cociente respiratorio de la ecuación del gas alveolar. */
  vo2MlMin: number;
  /** Shunt que no se recluta (fracción del gasto). */
  shuntBase: number;
  /** Shunt adicional del pulmón cerrado: desaparece a medida que la fracción reclutada llega a 1 (sólo con `recruit`). */
  shuntRecruitable: number;
  /** Fracción del gasto que perfunde unidades de V/Q bajo. */
  lowVqFrac: number;
  /** Relación V/Q de esas unidades. */
  lowVqRatio: number;
}

export interface EffortParams {
  enabled: boolean;
  /**
   * Amplitud de Pmus con la vía ocluida (positiva = esfuerzo inspiratorio): la que mide una oclusión. Mientras entra gas el
   * músculo hace menos (fuerza-velocidad, E-148).
   */
  amplitude: CmH2O;
  ratePerMin: number;
  /** Duración del esfuerzo (s). */
  tiS: number;
  /** Desfase inicial (s), independiente del reloj del ventilador. */
  phaseS: number;
  /** Forma del pulso: 'halfSine' (seno de media onda, tiS = duración total) o 'riseRelax' (subida hasta el pico en tiS y relajación exponencial). */
  shape?: 'halfSine' | 'riseRelax';
  /** Constante de tiempo de la relajación (s); sólo con 'riseRelax'. */
  relaxTauS?: number;
  /**
   * Amplitud de la contracción espiratoria activa (cmH2O): Pmus NEGATIVA en medio seno que empieza al terminar la
   * inspiración neural (τ = tiS) y se suma a la cola de relajación de 'riseRelax'. Ausente o 0 = espiración pasiva.
   */
  expAmplitude?: CmH2O;
  /** Duración del pulso espiratorio (s); por omisión 0,6, con tope 0,8·(período − tiS). */
  expTiS?: number;
  /** Variabilidad determinista respiración a respiración (fracciones 0–0,5): la amplitud y el período de cada esfuerzo se escalan por 1 + frac·(2u − 1), con u de un generador con semilla (la de la sesión). Ausente o 0 = esfuerzo perfectamente periódico. P. */
  variability?: { amplitudeFrac: number; periodFrac: number };
  /** Disparo reverso (P): contracción evocada por cada respiración iniciada por la máquina (mandatory/backup), no por el paciente. Pulso 'riseRelax' de amplitud `amplitude` que arranca `delayS` tras el inicio de la insuflación, pico en `tiS` y relajación `relaxTauS` (los del esfuerzo). `ratio` = 1 evoca en todas, 2 en una de cada dos, 3 en una de cada tres. Ausente = sin entrainment. */
  reverse?: { amplitude: CmH2O; delayS: number; ratio?: 1 | 2 | 3 };
  /**
   * Impulso químico (P, E-140): con él la amplitud de cada esfuerzo (y de su pulso espiratorio) responde a la PaCO₂ del
   * modelo. `amplitude` pasa a ser la Pmus a la PaCO₂ habitual del paciente (`gas.paco2Basal`); cada esfuerzo la escala
   * por 1 + (PaCO₂ vista − habitual) / `gapMmHg`, acotado a [`minFactor`, `maxFactor`], con la PaCO₂ vista retrasada `delayS` y
   * filtrada con `tauS`. Bajo el umbral apneico (habitual − brecha) no hay esfuerzo, salvo con un piso de vigilia: con
   * `minFactor` 1 la hipocapnia no baja la amplitud (P, E-150). La frecuencia neural no cambia.
   * Ausente = amplitud fija, como siempre. Los campos que falten toman DEFAULT_CHEMO (src/engine/effort.ts).
   */
  chemo?: { gapMmHg?: number; delayS?: number; tauS?: number; maxFactor?: number; minFactor?: number };
  /** La Pmus no depende del flujo ni del volumen: un pulmón de banco, que impone la presión. Ausente = músculo (E-148). */
  isometrico?: boolean;
}

export interface SensorParams {
  /** Constante de tiempo del sensor de O2 (s). Propuesta P. */
  fio2TauS: number;
  /** Sesgo aditivo del sensor de O2 (fracción). Escenario SC-12. */
  fio2Bias: Fraction;
  /**
   * Variabilidad del canal de volumen respiración a respiración (fracción, distribución uniforme ±x).
   * Ausente = valor por omisión del perfil. 0 = canal ideal (banco analítico).
   * D: la ficha 2014 acota lecturas de volumen a ±10 % o ±10 mL y la administración a ±10 % del ajuste; el valor típico ciclo a ciclo es P.
   */
  flowNoiseFraction?: Fraction;
}

/** `backup`: respaldo por apnea en CPAP/PS; `mandatory` en CPAP/PS es la respiración de la frecuencia mínima. */
export type BreathType = 'mandatory' | 'assisted' | 'manual' | 'spontaneous' | 'backup';
/** `flow`: ciclado por caída del flujo (soporte); `tiMax`: soporte cortado por el tiempo inspiratorio máximo. */
export type CyclingCause = 'time' | 'pmax' | 'standby' | 'procedureAbort' | 'flow' | 'tiMax' | 'pressure';

export interface BreathRecord {
  breathId: string;
  sequence: number;
  type: BreathType;
  startSimTimeMs: number;
  endSimTimeMs: number;
  cyclingCause: CyclingCause;
  /**
   * Índice de estrés de la rampa a flujo constante, o null cuando la forma no significa lo que se cree (modo sin
   * flujo constante, presión recortada por un techo, esfuerzo del paciente durante la rampa, o pocas muestras).
   */
  stressIndex?: number | null;
  /** Por qué no hay índice de estrés, cuando no lo hay. */
  stressIndexReason?: string | null;
  /**
   * Constante de tiempo espiratoria (s) ajustada sobre la rama espiratoria, o null cuando el vaciamiento no se parece a una
   * sola exponencial pasiva (esfuerzo, flujo estrangulado, sigmoide). Dos unidades con constantes parecidas sí la dan.
   */
  tauExpS?: number | null;
  /** Por qué no hay constante de tiempo, cuando no la hay. */
  tauExpReason?: string | null;
  tInspS: number;
  tExpS: number;
  ppeak: CmH2O;
  pplatCycle: number | null;
  pplatCycleReason: string | null;
  peepe: CmH2O;
  pmean: CmH2O;
  vtInsp: Liters;
  vtExp: Liters;
  /** Lo que mide el sensor de flujo del ventilador (VTi/VTe de pantalla): volumen verdadero por la ganancia del sensor de esa respiración. */
  vtInspMeasured?: Liters;
  vtExpMeasured?: Liters;
  plimitReached: boolean;
  pmaxReached: boolean;
  /** VT programado de la respiración si fue de volumen control (L), o null: contra él se mide «VT no entregado». */
  vtSetL?: Liters | null;
  /** Energía que el ventilador entregó en la inspiración (J): ∫ Pva·dV, con 1 cmH2O·L = 0,098 J. Base de la potencia mecánica. */
  energyInspJ?: number;
  /** Estado verdadero al inicio (docente): volumen absoluto sobre relajación. */
  truthVStartL: Liters;
  /** Verdad del modelo (docente): hubo esfuerzo muscular durante la pausa inspiratoria. La Pplat de ciclo no lo refleja. */
  effortDuringPause?: boolean;
}

export type ProcedureKind = 'inspHold' | 'expHold' | 'p01' | 'manualBreath' | 'increaseO2';
export type ProcedurePhase = 'queued' | 'running' | 'completed' | 'cancelled' | 'invalid';

export interface ProcedureResult {
  /**
   * Verdad del modelo (docente): false si hubo esfuerzo muscular (|Pmus| > 0,05 cmH₂O) en algún paso de la oclusión.
   * El equipo no lo ve —su `quality` sólo juzga la señal de presión— y la cara del ventilador no lo muestra; lo usan
   * Aula · Fundamentos, la curva de titulación y los objetivos de lección. Ausente en resultados anteriores.
   */
  passiveMechanicsValid?: boolean;
  procedureId: string;
  kind: ProcedureKind;
  phase: ProcedurePhase;
  requestedAtMs: number;
  startedAtMs: number | null;
  completedAtMs: number | null;
  /** Hora de pared del resultado (ms epoch) — parte del dato, no decoración. */
  wallTimeMs: number | null;
  requestedDurationS: number | null;
  actualDurationS: number | null;
  breathId: string | null;
  quality: Quality;
  reason: string | null;
  values: Record<string, MetricSample>;
  /** Firma de la mecánica (paciente, esfuerzo, ajustes) al terminar la maniobra. La llevan los bloqueos
   * espiratorios válidos: un bloqueo inspiratorio sólo combina la PEEPtot si la firma coincide — la PEEP
   * externa igual no basta, la autoPEEP depende de toda la mecánica. */
  contextSig?: string;
}

export type AlarmPriority = 'high' | 'medium' | 'informational';
export type AlarmResponse = 'none' | 'endInspiration' | 'enterBackup' | 'profileDefined';

export interface AlarmState {
  id: string;
  priority: AlarmPriority;
  /** Origen D/P del nivel de prioridad y del retardo. */
  priorityEvidence: 'D' | 'P' | 'U';
  source: string;
  message: string;
  conditionActive: boolean;
  onsetAtMs: number | null;
  resolvedAtMs: number | null;
  acknowledgedAtMs: number | null;
  displayedValueAtOnset: number | null;
  rawValueAtOnset: number | null;
  threshold: number | null;
  conditionReason: string;
  responseAction: AlarmResponse;
  /** Requiere reconocimiento del usuario tras resolverse (P: alta y media). */
  latching: boolean;
  /**
   * Alarma activa que el equipo retira de la lista porque otra la explica (URM SW10, 8-25 «Alarm filters»): la apnea
   * retira las de volumen y FR baja; la desconexión, la apnea y las de volumen; Ppico alta, Ppico baja. La condición se
   * sigue evaluando; sólo deja de mostrarse y de contar en la banda. null si no está filtrada.
   */
  filteredBy?: string | null;
}

export type VentilationState = 'standby' | 'ventilating';
export type ControllerPhase =
  'standby' | 'inspFlow' | 'inspLimited' | 'inspPause' | 'inspPressure' | 'inspSupport' | 'holdInsp' | 'exp' | 'holdExp';

export type Actor = 'learner' | 'instructor' | 'controller' | 'scenario' | 'system';

export interface SessionEvent {
  sequence: number;
  simTimeMs: number;
  wallTimeIso: string;
  kind: 'setting' | 'alarm' | 'procedure' | 'scenario' | 'mode' | 'pause' | 'state' | 'breath' | 'audio' | 'discontinuity' | 'rejected';
  actor: Actor;
  payload: unknown;
  profileVersion: string;
  engineVersion: string;
}
