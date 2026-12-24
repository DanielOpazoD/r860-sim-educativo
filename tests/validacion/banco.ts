import { Simulator } from '../../src/engine/simulator';
import { DEFAULT_RELAX_TAU_S } from '../../src/engine/effort';
import { chestWallCompliance } from '../../src/engine/patient';
import { REFERENCE_PROFILE, defaultInit } from '../../src/profiles';
import { SCENARIOS } from '../../src/scenarios';
import type { EffortParams, PatientParams, VcSettings } from '../../src/domain/types';

// Banco de validación externa (VAL-nn, docs/11-validacion.md). Reproduce en el motor las condiciones de un estudio
// publicado y mide lo mismo que midió el estudio, con instrumentos propios: lee la Pva, el flujo, el volumen y la Pmus
// del motor paso a paso y calcula las cifras aquí, sin los analizadores del propio motor (breathAnalysis, métricas,
// procedimientos), para que la comparación no sea el modelo midiéndose a sí mismo. Del motor sólo se toman, además de
// las señales, los registros de respiración (inicio y Ti mecánico), que son el reloj del ventilador, y, donde el estudio
// las estimó con oclusiones, dos verdades del modelo: la presión elástica estática (VAL-14) y el volumen de equilibrio
// a la PEEP externa (VAL-11).

/** Sensores sin dispersión: el banco compara la física, no el ruido de lectura del canal de volumen. */
export const SENSORES_IDEALES = { fio2TauS: 6, fio2Bias: 0, flowNoiseFraction: 0 };

export interface Condiciones {
  patient: PatientParams;
  effort?: EffortParams;
  settings: Partial<VcSettings>;
  /**
   * Forma del pulso de Pmus que el generador del motor no tiene (normalizada: pico 1), en función del tiempo desde el
   * inicio del esfuerzo y de sus parámetros. Con ella `simular` sustituye, en la instancia y sólo en esta simulación,
   * `pmusAt` por amplitud × forma con el período y la fase de `effort`; el motor no cambia. La usan el banco de
   * Tassaux (VAL-02 y VAL-03, `esfuerzoBancoTassaux`), el de Garnier (VAL-01, `sinusoideAsl`), BM-CO y BM-RD.
   */
  formaEsfuerzo?: (tau: number, e: EffortParams) => number;
}

/**
 * Esfuerzo del banco de Tassaux 2002 (C25, VAL-01…03; E-142). El resumen dice que un compartimento lo movía un
 * ventilador de UCI «para imitar el esfuerzo inspiratorio» con un tiempo inspiratorio de 1 s (D): la Pmus se sostiene
 * mientras dura la inspiración del ventilador que mueve el banco y se relaja después, cuando ese ventilador pasa a
 * espiración; el tiempo inspiratorio del «paciente» termina donde empieza la relajación. La forma dentro de esa
 * inspiración no está publicada (P): se conserva la subida en medio seno hasta el pico a mitad de `tiS` del protocolo
 * anterior (VAL-01 y VAL-02 leen los primeros 0,5 s y su Pmus es la misma), con meseta hasta `tiS` y relajación
 * exponencial con la constante del motor (`relaxTauS`, por omisión `DEFAULT_RELAX_TAU_S`, P). El protocolo anterior,
 * un medio seno que vuelve a 0 en `tiS`, metía toda la relajación dentro del tiempo inspiratorio: banco BM-CO.
 */
export function esfuerzoBancoTassaux(tau: number, e: EffortParams): number {
  const ti = e.tiS;
  if (tau < 0) return 0;
  if (tau < ti / 2) return Math.sin((Math.PI * tau) / ti);
  if (tau < ti) return 1;
  const v = Math.exp(-(tau - ti) / Math.max(1e-3, e.relaxTauS ?? DEFAULT_RELAX_TAU_S));
  return v < 1e-3 ? 0 : v;
}

/** Forma de la subida del esfuerzo «sinusoidal» del ASL 5000, no publicada (U-59). */
export type FormaSubida = 'coseno' | 'seno' | 'rampa';

/**
 * Esfuerzo «sinusoidal» del ASL 5000 (Garnier 2015, C24; Marjanovic 2017, C33; E-143): subida, meseta y relajación de
 * duración fija (s), pico 1. Las duraciones están publicadas como fracción del ciclo (D); la forma de cada tramo, no
 * (U-59): 'coseno', (1 − cos)/2, con pendiente nula al empezar, y la relajación su simétrica; 'seno', un cuarto de seno
 * con la pendiente máxima al empezar (la subida de `esfuerzoBancoTassaux` y la del medio seno de BM-CO) y un cuarto de
 * coseno al bajar; 'rampa', lineal en los dos tramos. La P0.1 de un esfuerzo con subida de 0,5 s es el 10 % de la
 * amplitud con 'coseno', el 20 % con 'rampa' y el 31 % con 'seno'.
 */
export const sinusoideAsl =
  (subida: number, meseta: number, relajacion: number, forma: FormaSubida = 'coseno') =>
  (tau: number): number => {
    if (tau < 0) return 0;
    if (tau < subida) {
      const x = tau / subida;
      return forma === 'coseno' ? (1 - Math.cos(Math.PI * x)) / 2 : forma === 'seno' ? Math.sin((Math.PI * x) / 2) : x;
    }
    if (tau < subida + meseta) return 1;
    const u = (tau - subida - meseta) / relajacion;
    if (u >= 1) return 0;
    return forma === 'coseno' ? (1 + Math.cos(Math.PI * u)) / 2 : forma === 'seno' ? Math.cos((Math.PI * u) / 2) : 1 - u;
  };

/** Pulmón de banco lineal, sin tubo ni tejido viscoelástico (ASL 5000, pulmón de dos compartimentos). */
export const pulmonBanco = (cMl: number, r: number): PatientParams => ({ crs: cMl / 1000, rInsp: r, rExp: r, r2: 0, p0: 0 });

/**
 * Banco del disparo de Garnier 2015 (C24, suplemento; VAL-01, E-143), D: ASL 5000, esfuerzo sinusoidal a 12/min con
 * subida del 10 % del ciclo (0,5 s), meseta del 5 % (0,25 s) y relajación del 5 % (0,25 s); esfuerzos de 10 y 20 cmH₂O;
 * PEEP 5; disparo en la máxima sensibilidad sin autodisparo (aquí 1 L/min, el mínimo del equipo: el motor con sensores
 * ideales no se autodispara); presurización en la más rápida sin sobreimpulso (rampa 0); ciclado al 25 %. P: la forma
 * de la subida (`forma`, U-59), el pulmón «normal» (sin cifras en el artículo) y si la «presión inspiratoria de 12» es
 * el soporte sobre la PEEP o la presión absoluta (soporte 12 o 7).
 */
export function bancoGarnier(
  patient: PatientParams,
  amplitude: number,
  psupport: number,
  o: { forma?: FormaSubida; flowTriggerLpm?: number } = {},
): Condiciones {
  const forma = sinusoideAsl(0.5, 0.25, 0.25, o.forma);
  return {
    patient,
    // `shape` y `tiS` sólo describen el esfuerzo (tiempo inspiratorio del simulador, 1 s); la Pmus la da `formaEsfuerzo`.
    effort: { enabled: true, amplitude, ratePerMin: 12, tiS: 1, phaseS: 0.5, shape: 'riseRelax' },
    settings: {
      mode: 'CPAP_PS',
      psupport,
      peep: 5,
      flowTrigger: (o.flowTriggerLpm ?? 1) / 60,
      riseMs: 0,
      expTriggerPct: 0.25,
      minRate: 'off',
      pmax: 45,
    },
    formaEsfuerzo: (tau) => forma(tau),
  };
}

/** Paciente, esfuerzo y programación de un escenario del catálogo (copias: la prueba puede cambiarlas). */
export function escenario(id: string): Required<Omit<Condiciones, 'formaEsfuerzo'>> {
  const e = SCENARIOS.find((s) => s.id === id);
  if (!e) throw new Error(`no existe el escenario ${id}`);
  return { patient: structuredClone(e.patient), effort: structuredClone(e.effort), settings: structuredClone(e.settings ?? {}) };
}

/**
 * El obstructivo de SC-16 antes de E-154: C 60, Rinsp 15, Rexp 25, limitación al flujo con rusFraction 0,5. La lección
 * cambió después Rexp y la resistencia del tramo que colapsa; VAL-03, BM-CO y BM-RF se midieron con éste.
 */
export function sc16AntesE154(): PatientParams {
  const { patient } = escenario('SC-16');
  return { ...patient, rExp: 25, efl: { ...patient.efl!, rusFraction: 0.5 } };
}

/**
 * La EPOC de CC-08 antes de E-149: C 60, Rinsp 15, tejido sano, sin limitación al flujo, con el esfuerzo fijo (sin el
 * impulso de E-150) y soporte 12. Los bancos previos
 * BM-PS, BM-IE y BM-RF se midieron con ella: la conservan para que sus conclusiones sigan siendo comprobables. La de hoy
 * la miden VAL-04…09 y VAL-13 y el banco BM-EP.
 */
export function cc08AntesE149(): ReturnType<typeof escenario> {
  const e = escenario('CC-08');
  e.patient = { ...e.patient, crs: 0.06, rInsp: 15, rExp: 25, eVisc: 3, tauViscS: 1.1 };
  delete e.patient.efl;
  delete e.effort.chemo;
  e.settings = { ...e.settings, psupport: 12 };
  return e;
}

/**
 * Prueba de sensibilidad (docs/11 §4). `VAL_SENSIBILIDAD` cambia una condición en todas las simulaciones a la vez:
 * `R2` duplica las resistencias del paciente; `C05` divide su compliance por dos (también la capacidad de la sigmoide
 * y la de la segunda unidad); `VISC0` le quita el tejido viscoelástico; `PMUS2` y `PMUS05` duplican o dividen por dos
 * el esfuerzo; `RAMPA` pone la presurización en 300 ms. Una validación que sigue en verde con la condición cambiada no
 * la está midiendo; sin la variable no cambia nada.
 */
function perturbar(c: Condiciones): Condiciones {
  const modo = process.env.VAL_SENSIBILIDAD;
  if (!modo) return c;
  const p = structuredClone(c.patient);
  const e = c.effort ? structuredClone(c.effort) : undefined;
  const settings = { ...c.settings };
  switch (modo) {
    case 'R2':
      p.rInsp *= 2;
      p.rExp *= 2;
      break;
    case 'C05':
      p.crs *= 0.5;
      if (p.sigmoid) p.sigmoid.b *= 0.5;
      if (p.second) p.second.crs *= 0.5;
      break;
    case 'VISC0':
      p.eVisc = 0;
      break;
    case 'PMUS2':
    case 'PMUS05':
      if (e) e.amplitude *= modo === 'PMUS2' ? 2 : 0.5;
      break;
    case 'RAMPA':
      settings.riseMs = 300;
      break;
    default:
      throw new Error(`VAL_SENSIBILIDAD desconocida: ${modo}`);
  }
  return { patient: p, effort: e, settings, formaEsfuerzo: c.formaEsfuerzo };
}

export function simular(c0: Condiciones): Simulator {
  const c = perturbar(c0);
  const base = defaultInit({});
  const sim = new Simulator(
    defaultInit({
      patient: structuredClone(c.patient),
      effort: c.effort ? structuredClone(c.effort) : { ...base.effort, enabled: false },
      sensors: { ...SENSORES_IDEALES },
      settings: { ...base.settings, ...c.settings },
      initialV: 'equilibrium',
    }),
    REFERENCE_PROFILE,
  );
  // Los parámetros del esfuerzo quedan fijados aquí: un setEffort posterior no cambiaría esta Pmus (el banco no lo usa).
  const forma = c.formaEsfuerzo,
    e = c.effort;
  if (forma && e) {
    if (e.variability?.periodFrac || e.variability?.amplitudeFrac || e.chemo || e.reverse || e.expAmplitude)
      throw new Error('formaEsfuerzo sólo admite un esfuerzo periódico fijo');
    const periodo = 60 / e.ratePerMin;
    sim.effort.pmusAt = (tS: number): number =>
      e.enabled && e.amplitude > 0 ? e.amplitude * forma((((tS - e.phaseS) % periodo) + periodo) % periodo, e) : 0;
  }
  return sim;
}

/**
 * Traza de un tramo: tiempo (s), Pva, flujo (L/s, + inspiratorio), volumen pulmonar absoluto (L), Pmus, Pes simulada
 * (su cambio: V/Ccw − Pmus, lo que ve un balón esofágico) y presión elástica estática (la meseta a la que tendería una
 * oclusión larga en ese volumen, lo que miden las oclusiones espiratorias).
 */
export interface Traza {
  t: Float64Array;
  paw: Float64Array;
  q: Float64Array;
  v: Float64Array;
  pmus: Float64Array;
  pes: Float64Array;
  pst: Float64Array;
  fase: string[];
}

/** Avanza `ms` y registra las señales de cada paso de integración (4 ms). */
export function registrar(sim: Simulator, ms: number): Traza {
  const n = Math.round(ms / sim.clock.dtMs);
  const ccw = chestWallCompliance(sim.patient.params);
  const tr: Traza = {
    t: new Float64Array(n),
    paw: new Float64Array(n),
    q: new Float64Array(n),
    v: new Float64Array(n),
    pmus: new Float64Array(n),
    pes: new Float64Array(n),
    pst: new Float64Array(n),
    fase: new Array<string>(n),
  };
  for (let i = 0; i < n; i++) {
    sim.step();
    const t = sim.simTimeMs / 1000;
    const pmus = sim.effort.pmusAt(t);
    tr.t[i] = t;
    tr.paw[i] = sim.controller.paw;
    tr.q[i] = sim.controller.q;
    tr.v[i] = sim.patient.vTotal;
    tr.pmus[i] = pmus;
    tr.pes[i] = sim.patient.vTotal / ccw - pmus;
    tr.pst[i] = sim.patient.pelStatic();
    tr.fase[i] = sim.controller.phase;
  }
  return tr;
}

/** Índice de la primera muestra con t ≥ ts. */
export function indice(tr: Traza, ts: number): number {
  let lo = 0,
    hi = tr.t.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (tr.t[m]! < ts) lo = m + 1;
    else hi = m;
  }
  return lo;
}

/** Inicios de los esfuerzos neurales (s) dentro de [t0, t1). El período es fijo: sin variabilidad de período. */
export function iniciosNeurales(e: EffortParams, t0: number, t1: number): number[] {
  if (e.variability?.periodFrac) throw new Error('el banco necesita un período neural fijo');
  const periodo = 60 / e.ratePerMin;
  const out: number[] = [];
  for (let k = Math.ceil((t0 - e.phaseS) / periodo); e.phaseS + k * periodo < t1; k++) out.push(e.phaseS + k * periodo);
  return out;
}

/**
 * Fin de la inspiración neural desde el inicio del esfuerzo: el pico de 'riseRelax' (donde empieza la relajación), el
 * final de 'halfSine'; con `esfuerzoBancoTassaux`, `tiS` (fin de la meseta, donde empieza la relajación).
 */
export const tiNeural = (e: EffortParams): number => Math.min(e.tiS, 0.8 * (60 / e.ratePerMin));

export const media = (xs: number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Pendiente de y sobre x por mínimos cuadrados. */
export function pendiente(x: number[], y: number[]): number {
  const mx = media(x),
    my = media(y);
  let sxy = 0,
    sxx = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i]! - mx) * (y[i]! - my);
    sxx += (x[i]! - mx) ** 2;
  }
  return sxy / sxx;
}

// --- veredicto ---------------------------------------------------------------------------------------------------

/**
 * Tolerancia de los estudios con pacientes (media ± DE): el paciente del modelo es uno, no la media de una cohorte,
 * así que se compara con la dispersión de la cohorte. Dentro: a 1 DE o menos de la media; en el borde: entre 1 y 2
 * DE (aún entre los pacientes del estudio si la distribución es normal); fuera: más de 2 DE.
 */
export function veredictoDE(modelo: number, m: number, de: number): { z: number; veredicto: 'dentro' | 'en el borde' | 'fuera' } {
  const z = (modelo - m) / de;
  return { z, veredicto: Math.abs(z) <= 1 ? 'dentro' : Math.abs(z) <= 2 ? 'en el borde' : 'fuera' };
}

/** Informe de cifras para docs/11 (`VAL_INFORME=1 npx vitest run tests/validacion`): no cambia lo que se comprueba. */
export function informe(id: string, datos: Record<string, unknown>): void {
  if (process.env.VAL_INFORME)
    process.stdout.write(`${id} ${JSON.stringify(datos, (_k, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))}\n`);
}

// --- mediciones ----------------------------------------------------------------------------------------------------

/**
 * Inflado a flujo constante y oclusión teleinspiratoria de 5 s: Ppico (última muestra con flujo), P1 (primera sin
 * flujo) y P2 (al final de la oclusión). Rmin = (Ppico − P1)/V̇, ΔR = (P1 − P2)/V̇, Rmax = (Ppico − P2)/V̇. El flujo sale
 * de VT y Tinsp con I:E 1:3 y una FR entera, así que se lee del propio Tinsp. Lo usan VAL-12 y VAL-13
 * (`mecanica.test.ts`) y el banco BM-RF (`tests/bench/resistenciaFlujo.test.ts`).
 */
export function oclusion(
  patient: PatientParams,
  vt: number,
  flujo: number,
  peep: number | 'off',
): { flujo: number; rmin: number; dr: number; rmax: number; ppico: number; p2: number } {
  const rr = Math.max(3, Math.round((60 * flujo) / (vt * 4)));
  const q = vt / (60 / rr / 4);
  const sim = simular({
    patient,
    settings: { mode: 'AC_VC', vt, rr, ie: 1 / 3, peep, pmax: 100, plimit: 100, pausePct: 0, assistControl: false },
  });
  sim.run(20_000);
  while (sim.controller.phase !== 'exp') sim.step();
  while (sim.controller.phase === 'exp') sim.step();
  if (!sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 5 }).accepted) throw new Error('bloqueo inspiratorio rechazado');
  const tr = registrar(sim, (2 * (60 / rr) + 5.3) * 1000);
  // P1 es la primera muestra de la oclusión: la Pva ya sin la caída resistiva, antes de que el tejido se relaje.
  // (el paso en que empieza el bloqueo aún lleva el flujo de la insuflación).
  // Sin bloqueo (la presión tocó Pmáx, o el Tinsp no lo deja) no hay medida: NaN, que la prueba de validez del banco
  // delata antes que la comparación.
  const i = tr.fase.findIndex((f, k) => f === 'holdInsp' && tr.q[k] === 0);
  if (i <= 0) return { flujo: q, rmin: Number.NaN, dr: Number.NaN, rmax: Number.NaN, ppico: Number.NaN, p2: Number.NaN };
  const ppico = tr.paw[i - 1]!,
    p1 = tr.paw[i]!,
    p2 = tr.paw[indice(tr, tr.t[i]! + 4.95)]!;
  return { flujo: q, rmin: (ppico - p1) / q, dr: (p1 - p2) / q, rmax: (ppico - p2) / q, ppico, p2 };
}

/**
 * Mecánica pasiva de una EPOC ventilada en las condiciones de Malliotakis 2008 (C38): volumen control con flujo cuadrado,
 * sin PEEP, tubo 8,0. VT 0,525 L, FR 15 e I:E 1:4,5 (0,72 L/s): lo más cercano que admite el equipo a 0,52 L, 14,6/min y
 * 0,72 L/s. PEEPi por oclusión teleespiratoria y P1 y P2 por oclusión teleinspiratoria, de 5 s; sin latido.
 */
export function mecanicaMalliotakis(p: PatientParams): Record<'ppico' | 'p1' | 'p2' | 'peepi' | 'rint' | 'dr' | 'rrs' | 'cst', number> {
  const vt = 0.525,
    rr = 15,
    ie = 1 / 4.5;
  const q = vt / ((60 / rr) * (ie / (1 + ie)));
  const ocluir = (kind: 'inspHold' | 'expHold'): { antes: number; inicio: number; fin: number } => {
    const sim = simular({
      patient: { ...p, r2: 4.7, cardiac: undefined },
      settings: { mode: 'AC_VC', vt, rr, ie, peep: 'off', pmax: 100, plimit: 100, pausePct: 0, assistControl: false },
    });
    sim.run(60_000);
    if (!sim.command({ type: 'requestHold', kind, durationS: 5 }).accepted) throw new Error(`${kind} rechazado`);
    const tr = registrar(sim, 14_000);
    const fase = kind === 'inspHold' ? 'holdInsp' : 'holdExp';
    const i = tr.fase.findIndex((f, k) => f === fase && tr.q[k] === 0);
    if (i <= 0) throw new Error(`${kind}: sin oclusión`);
    return { antes: tr.paw[i - 1]!, inicio: tr.paw[i]!, fin: tr.paw[indice(tr, tr.t[i]! + 4.95)]! };
  };
  const insp = ocluir('inspHold'),
    peepi = ocluir('expHold').fin;
  return {
    ppico: insp.antes,
    p1: insp.inicio,
    p2: insp.fin,
    peepi,
    rint: (insp.antes - insp.inicio) / q,
    dr: (insp.inicio - insp.fin) / q,
    rrs: (insp.antes - insp.fin) / q,
    cst: (vt * 1000) / (insp.fin - peepi),
  };
}

/**
 * Disparo y presurización en soporte de presión, desde el inicio del esfuerzo neural (el reloj de los bancos de
 * pulmón activo): retardo inspiratorio (último instante con la Pva bajo PEEP − 0,05 cmH₂O en los primeros 400 ms) y
 * área de Pva − PEEP en 300 y 500 ms como fracción del área ideal PS·t (una presión cuadrada desde el inicio).
 */
export function disparoYPresurizacion(c: Condiciones): { retardoMs: number; ptp300: number; ptp500: number } {
  const peep = c.settings.peep as number,
    ps = c.settings.psupport!;
  const sim = simular(c);
  sim.run(8000);
  const tr = registrar(sim, 16_000);
  const r = { retardoMs: [] as number[], ptp300: [] as number[], ptp500: [] as number[] };
  const dt = sim.clock.dtMs / 1000;
  for (const t0 of iniciosNeurales(c.effort!, tr.t[0]! + dt, tr.t.at(-1)! - 1)) {
    let ultimoBajo = 0,
      a300 = 0,
      a500 = 0;
    for (let i = indice(tr, t0); i < indice(tr, t0 + 0.5); i++) {
      const tau = tr.t[i]! - t0;
      if (tr.paw[i]! < peep - 0.05 && tau < 0.4) ultimoBajo = tau;
      const a = (tr.paw[i]! - peep) * dt;
      if (tau <= 0.3) a300 += a;
      a500 += a;
    }
    r.retardoMs.push(ultimoBajo * 1000);
    r.ptp300.push(a300 / (ps * 0.3));
    r.ptp500.push(a500 / (ps * 0.5));
  }
  return { retardoMs: media(r.retardoMs), ptp300: media(r.ptp300), ptp500: media(r.ptp500) };
}

export interface Asincronia {
  /** Ciclado − fin de la inspiración neural (s): positivo, ciclado tardío; negativo, precoz. Media de los disparados. */
  retrasoNeural: number;
  /** Ciclado − instante de la Pes mínima del esfuerzo (s): la definición de Chiumello 2007. */
  retrasoPes: number;
  /** Esfuerzos sin disparo por minuto. */
  sinDisparoMin: number;
  /** PEEPi dinámica (cmH₂O): la Pmus que el esfuerzo ya ejercía cuando el flujo pasó a inspiratorio. */
  peepiDin: number;
  /** PTP de disparo (cmH₂O·s): ∫Pmus desde el inicio del esfuerzo hasta el inicio de la respiración. */
  ptpDisparo: number;
  tiMecanico: number;
  vtL: number;
  /** PaCO₂ arterial del modelo al final del tramo (mmHg): condición de los estudios que la publican (VAL-08, VAL-09). */
  paco2: number;
}

/**
 * Interacción paciente-ventilador en CPAP/PS durante `s` segundos tras `estabilizaS` de estabilización: 60, y con impulso
 * químico 300, porque la paciente tarda minutos en llegar a la PaCO₂ y al esfuerzo que sostiene con ese soporte (E-150). Al
 * comparar con y sin impulso, los dos brazos llevan la misma.
 */
export function asincronia(c: Condiciones, s = 60, estabilizaS = c.effort?.chemo ? 300 : 60): Asincronia {
  const sim = simular(c);
  sim.run(estabilizaS * 1000);
  const n0 = sim.breaths.length;
  const tr = registrar(sim, s * 1000);
  const paco2 = sim.gas.paco2;
  sim.run(5000); // que cierren las respiraciones que empezaron dentro del tramo
  const e = c.effort!;
  const tin = tiNeural(e);
  const resp = sim.breaths.slice(n0).filter((b) => b.type === 'spontaneous');
  const dt = sim.clock.dtMs / 1000;
  const r = { retrasoNeural: [] as number[], retrasoPes: [] as number[], peepiDin: [] as number[], ptpDisparo: [] as number[] };
  let sinDisparo = 0;
  const inicios = iniciosNeurales(e, tr.t[0]!, tr.t.at(-1)! - 2);
  for (const t0 of inicios) {
    // Disparado: una respiración espontánea empieza durante la inspiración neural del esfuerzo.
    const b = resp.find((x) => x.startSimTimeMs / 1000 >= t0 && x.startSimTimeMs / 1000 < t0 + tin);
    if (!b) {
      sinDisparo++;
      continue;
    }
    const tb = b.startSimTimeMs / 1000,
      tc = tb + b.tInspS;
    r.retrasoNeural.push(tc - (t0 + tin));
    let iMin = indice(tr, t0);
    for (let i = iMin; i < indice(tr, t0 + tin + 0.3); i++) if (tr.pes[i]! < tr.pes[iMin]!) iMin = i;
    r.retrasoPes.push(tc - tr.t[iMin]!);
    let iq = indice(tr, t0);
    while (iq < tr.t.length - 1 && tr.q[iq]! <= 0) iq++;
    r.peepiDin.push(tr.pmus[iq]!);
    let ptp = 0;
    for (let i = indice(tr, t0); i < indice(tr, tb); i++) ptp += tr.pmus[i]! * dt;
    r.ptpDisparo.push(ptp);
  }
  const dentro = resp.filter((x) => x.startSimTimeMs / 1000 >= tr.t[0]! && x.startSimTimeMs / 1000 < tr.t.at(-1)! - 2);
  return {
    retrasoNeural: media(r.retrasoNeural),
    retrasoPes: media(r.retrasoPes),
    sinDisparoMin: (sinDisparo * 60) / (tr.t.at(-1)! - 2 - tr.t[0]!),
    peepiDin: media(r.peepiDin),
    ptpDisparo: media(r.ptpDisparo),
    tiMecanico: media(dentro.map((x) => x.tInspS)),
    vtL: media(dentro.map((x) => x.vtInsp)),
    paco2,
  };
}

// --- retardo del disparo por tramos (BM-RD, VAL-01 y VAL-15) ---------------------------------------------------------

/** Lo medido en una respiración disparada, en ms desde el inicio del esfuerzo (salvo donde se dice). */
interface RespiracionDisparada {
  /** Cruce del umbral de flujo (primera muestra espiratoria con flujo ≥ umbral). */
  umbral: number;
  /** Apertura de la válvula: inicio de la respiración en el reloj del ventilador. */
  inicio: number;
  /** Mínimo de la Pva antes de la presurización. */
  minimo: number;
  /** Última muestra con la Pva bajo PEEP − 0,05 (la definición de VAL-01, Garnier y Thille). */
  vuelta: number;
  /** Comienzo de la caída de la Pva: primera muestra 0,05 bajo la Pva al inicio del esfuerzo (Marjanovic). */
  caida: number;
  /** Última muestra 0,05 bajo la Pva al inicio del esfuerzo (fin del DI de Marjanovic). */
  vueltaRel: number;
  /** Caída máxima de la Pva respecto a la del inicio del esfuerzo (cmH₂O, positiva): la ΔP de Marjanovic. */
  dp: number;
}

export interface Medida {
  /** Retardo inspiratorio de VAL-01 / Garnier / Thille: inicio del esfuerzo → vuelta de la Pva a la PEEP (ms). */
  id: number;
  /** Retardo de disparo: inicio del esfuerzo → apertura de la válvula (ms). */
  dt: number;
  detec: number;
  respuesta: number;
  subida: number;
  /** Instante del mínimo de la Pva (ms). */
  minimo: number;
  /** DT y DI de Marjanovic, desde el comienzo de la caída de la Pva (ms). */
  dtM: number;
  diM: number;
  /** Comienzo de la caída de la Pva tras el inicio del esfuerzo (ms). */
  caida: number;
  dp: number;
  sinDisparo: number;
  n: number;
}

/**
 * Retardos del disparo de una condición (BM-RD, VAL-01 y VAL-15; E-143): media de las respiraciones disparadas en 30 s,
 * tras 20 s de estabilización. Mide en la traza, con las definiciones de cada fuente: la de Garnier y Thille (desde el
 * inicio del esfuerzo, la misma que `disparoYPresurizacion`) y la de Marjanovic (desde el comienzo de la caída de la Pva).
 */
export function retardosDisparo(c: Condiciones, ventanaS = 0.6): Medida {
  const peep = c.settings.peep as number;
  const umbral = c.settings.flowTrigger ?? 2 / 60;
  const sim = simular(c);
  sim.run(20_000);
  const tr = registrar(sim, 30_000);
  sim.run(5000); // que cierren (y queden en `breaths`) las respiraciones que empezaron dentro del tramo
  const dt = sim.clock.dtMs / 1000;
  const resp = sim.breaths.filter((b) => b.type === 'spontaneous');
  const out: RespiracionDisparada[] = [];
  let sinDisparo = 0;
  for (const t0 of iniciosNeurales(c.effort!, tr.t[0]! + dt, tr.t.at(-1)! - ventanaS)) {
    const b = resp.find((x) => x.startSimTimeMs / 1000 >= t0 && x.startSimTimeMs / 1000 < t0 + ventanaS);
    if (!b) {
      sinDisparo++;
      continue;
    }
    const i0 = indice(tr, t0),
      i1 = indice(tr, t0 + ventanaS);
    const p0 = tr.paw[i0 - 1]!;
    let iu = -1,
      iMin = i0,
      vuelta = 0,
      caida = Number.NaN,
      vueltaRel = 0;
    for (let i = i0; i < i1; i++) {
      const tau = tr.t[i]! - t0;
      if (iu < 0 && tr.fase[i] === 'exp' && tr.q[i]! >= umbral) iu = i;
      if (tr.paw[i]! < tr.paw[iMin]!) iMin = i;
      if (tr.paw[i]! < peep - 0.05) vuelta = tau;
      if (tr.paw[i]! < p0 - 0.05) {
        if (Number.isNaN(caida)) caida = tau;
        vueltaRel = tau;
      }
    }
    out.push({
      umbral: iu < 0 ? Number.NaN : (tr.t[iu]! - t0) * 1000,
      inicio: (b.startSimTimeMs / 1000 - t0) * 1000,
      minimo: (tr.t[iMin]! - t0) * 1000,
      vuelta: vuelta * 1000,
      caida: caida * 1000,
      vueltaRel: vueltaRel * 1000,
      dp: p0 - tr.paw[iMin]!,
    });
  }
  const m = (f: (r: RespiracionDisparada) => number): number => media(out.map(f));
  return {
    id: m((r) => r.vuelta),
    dt: m((r) => r.inicio),
    detec: m((r) => r.umbral),
    respuesta: m((r) => r.inicio - r.umbral),
    subida: m((r) => r.vuelta - r.inicio),
    minimo: m((r) => r.minimo),
    dtM: m((r) => r.inicio - r.caida),
    diM: m((r) => r.vueltaRel - r.caida),
    caida: m((r) => r.caida),
    dp: m((r) => r.dp),
    sinDisparo,
    n: out.length,
  };
}

/** Media de cada campo de varias medidas (las cuentas se suman). */
export function promedioRetardos(ms: Medida[]): Medida {
  const r = {} as Record<keyof Medida, number>;
  for (const k of Object.keys(ms[0]!) as (keyof Medida)[])
    r[k] = k === 'sinDisparo' || k === 'n' ? ms.reduce((s, x) => s + x[k], 0) : media(ms.map((x) => x[k]));
  return r;
}

/**
 * Banco del disparo de Marjanovic 2017 (C33, el único con el R860; BM-RD y VAL-15, E-143): PS 10, PEEP 10, disparo 2 L/min, P0.1 = 2 cmH₂O, sinusoidal 10/10/10 % del ciclo.
 * La frecuencia no está publicada (P: 12/min, la de su volumen control; 0,5 s por tramo); la amplitud sale de la P0.1.
 * Tampoco la rampa (P: 0; la de fábrica del soporte del R860 es 50 ms, URM SW10 11-9: sensibilidad en BM-RD).
 */
export function bancoMarjanovic(patient: PatientParams, subida: FormaSubida = 'coseno', riseMs = 0): Medida {
  const forma = sinusoideAsl(0.5, 0.5, 0.5, subida);
  return retardosDisparo({
    patient,
    effort: { enabled: true, amplitude: 2 / forma(0.1), ratePerMin: 12, tiS: 1, phaseS: 0.5, shape: 'riseRelax' },
    settings: { mode: 'CPAP_PS', psupport: 10, peep: 10, flowTrigger: 2 / 60, riseMs, expTriggerPct: 0.25, minRate: 'off', pmax: 45 },
    formaEsfuerzo: (tau) => forma(tau),
  });
}
