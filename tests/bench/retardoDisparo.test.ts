import { describe, expect, it } from 'vitest';
import type { EffortParams, PatientParams, VcSettings } from '../../src/domain/types';
import { TRIGGER_DELAY_S } from '../../src/engine/trigger';
import { escenario, esfuerzoBancoTassaux, indice, informe, iniciosNeurales, media, registrar, simular, type Condiciones } from '../validacion/banco';

/**
 * BM-RD · banco previo, AISLADO del motor: ¿por qué el retardo inspiratorio del soporte en VAL-01 (64,4 ms, banco de
 * Tassaux) queda bajo el rango de 75–149 ms que Garnier 2015 (C24) midió en 13 ventiladores de UCI, si el disparo y
 * el lazo de presión se calibraron con el banco de Thille 2009 (C04: 66 ms frente a < 70 del Engström de GE)? ¿Se
 * contradicen las dos fuentes o miden cosas distintas? No toca `src/`: cambia las condiciones del banco y, para las
 * formas de esfuerzo que el generador del motor no tiene, sustituye `pmusAt` en la instancia (`formaEsfuerzo`).
 *
 * Lo que dicen las fuentes (leído el 11-12-2026), D salvo donde se dice:
 *
 * - Garnier 2015 (C24; texto completo en academic.oup.com y su material suplementario, aev028supp.docx). ASL 5000.
 *   Definiciones: ΔT = «del comienzo del esfuerzo inspiratorio al comienzo de la presurización»; PD = el tiempo, tras
 *   el comienzo de la presurización, durante el que la presión sigue bajo la basal; ID = ΔT + PD, es decir, del
 *   comienzo del esfuerzo a la vuelta de la Pva a la basal: la definición de VAL-01. Condiciones del disparo (PSV
 *   invasiva, suplemento): esfuerzo «sinusoidal» a 12/min con subida del 10 % del ciclo (0,5 s), meseta del 5 %
 *   (0,25 s) y relajación del 5 % (0,25 s), tiempo inspiratorio del simulador 1 s; esfuerzos de 10 y 20 cmH₂O; PEEP 5
 *   y «presión inspiratoria de 12 cmH₂O»; disparo en la máxima sensibilidad sin autodisparo; presurización en la más
 *   rápida sin sobreimpulso; ciclado al 25 %; pulmón «normal» sin cifras de C ni R; cada valor, media de tres
 *   respiraciones. ID: media 100 ± 20 ms (75–149); ΔT 79 ms (63–98); PD 20 ms (7–78). **El Engström de GE está entre los
 *   trece: ID 91 ms** (suplemento, ejemplo del cálculo de la valoración global: «ID in I-PSV of GE-Engström is 91ms»), y
 *   su ΔT no está entre los cinco bajo 75 ms. El R860 no figura.
 * - Thille 2009 (C04; cifras de la nota de C04, del texto completo leído antes; en esta sesión PMC pidió CAPTCHA y HAL
 *   bloqueó el acceso automático, así que no se releyó). Pulmón de dos compartimentos; esfuerzos de tres niveles; PS
 *   5–20 con y sin PEEP 5; disparo en la máxima sensibilidad sin autodisparo. Retardo de disparo = inicio del esfuerzo
 *   → presurización detectable (media 58 ms, 42–88; < 50 el Engström); retardo inspiratorio = inicio del esfuerzo →
 *   fin del tramo con la Pva bajo la basal (media 94 ms, 54–177; < 70 el Engström). El R860 no figura: el Engström de
 *   GE es su predecesor (2006).
 * - Marjanovic 2017 (fuente nueva C33: Ann Intensive Care 7:68, PMID 28624991, PMC5474229, CC BY 4.0; texto completo,
 *   suplemento y figura 3). ASL 5000, seis equipos, **entre ellos el GE R860**. Disparo: PS 10, PEEP 10, esfuerzo
 *   sinusoidal (subida 10 %, meseta 10 %, relajación 10 % del ciclo) con P0.1 = 2 cmH₂O medida en el ASL, disparo por
 *   flujo a 2 L/min; pulmones normal (C 70 mL/cmH₂O, R 5), restrictivo (C 30, R 10) y obstructivo (C 120, R 20). DT =
 *   «del comienzo de la caída de la Pva (comienzo del esfuerzo) a la entrega de flujo»; DP = de la subida de la Pva a la
 *   vuelta a presión positiva; DI = DT + DP. Las cifras por equipo sólo están en la figura 3 (ΔP frente a tiempo); leídas
 *   en ella (± 5 ms, O de figura), el R860: normal DT ≈ 93 y DI ≈ 148 ms; restrictivo ≈ 95 y ≈ 119; obstructivo ≈ 259 y
 *   ≈ 288. Sin diferencias significativas entre equipos (los seis, DI ≈ 145–155 ms en el normal); los autores dicen que
 *   sus retardos «tienden a ser mayores que los observados antes» y lo atribuyen a la mecánica y a BTPS. No publica la
 *   frecuencia del esfuerzo en el soporte ni la forma exacta del «sinusoidal» del ASL (U-59).
 *
 * Hipótesis y criterios, fijados ANTES de medir (este bloque no se ha cambiado después de medir; el resultado va
 * debajo):
 *
 * - (a) Definiciones distintas: no habría contradicción y VAL-01 compararía mal. Por la lectura, Garnier (ID = ΔT +
 *   PD) y Thille miden lo mismo que VAL-01 (inicio del esfuerzo → vuelta de la Pva a la basal); Marjanovic mide desde
 *   el comienzo de la caída de la Pva, no desde el inicio del esfuerzo. Confirma: en las mismas condiciones, pasar de
 *   la definición de VAL-01 a la de la fuente mueve la cifra del modelo 10,6 ms o más (lo que falta para el rango).
 *   Descarta: la mueve menos de 5 ms. Con Garnier la diferencia es 0 por construcción (definición idéntica).
 * - (b) Condiciones de banco distintas (esfuerzo, mecánica, umbral, soporte). El banco de VAL-01 usa el de Tassaux, con
 *   una subida en cuarto de seno que da una P0.1 del 31 % de la amplitud; el «sinusoidal» del ASL 5000 de Garnier, si
 *   empieza con pendiente nula, da en 0,1 s el 10 %. Confirma: en las condiciones publicadas de Garnier (esfuerzos de 10
 *   y 20 a 12/min con su subida de 0,5 s, PS 12, PEEP 5, disparo en la máxima sensibilidad, rampa 0, ciclado 25 %) el
 *   ID medio del modelo cae en 75–149 ms con TODAS las elecciones P declaradas (forma de la subida, mecánica del pulmón
 *   «normal», umbral 1 o 2 L/min, PS 12 sobre PEEP o 12 absoluta) y el mismo motor sigue < 70 en el banco de Thille.
 *   Parcial: sólo con algunas. Descarta: < 75 con todas.
 * - (c) El motor dispara de verdad demasiado rápido para un R860. Confirma: en los bancos que traen un equipo de GE,
 *   el modelo queda por debajo de su cifra en más que el error de lectura (10 ms) y que la dispersión de las elecciones
 *   P, en Garnier (Engström 91 ms) Y en Marjanovic (R860, normal, DI ≈ 148 y DT ≈ 93); Marjanovic solo no basta,
 *   porque sus propios autores dicen que su banco da retardos mayores que los anteriores con todos los equipos. Un
 *   cambio del motor sólo sería admisible si, además, el banco de Thille sigue < 70 de media y < 100 en el peor caso
 *   (su definición y su Engström); si el mismo equipo de GE da < 70 en un banco y 91 en otro y el modelo sólo puede
 *   acertar uno de los dos, la diferencia es del banco y no se cambia el motor. Descarta: el modelo reproduce la cifra
 *   de GE en las condiciones de su banco (dentro del error y de la dispersión P).
 *
 * Descomposición del retardo (inicio del esfuerzo → vuelta de la Pva a la PEEP), medida en la traza: detección (del
 * inicio al cruce del umbral de flujo, que depende del esfuerzo, la mecánica, el umbral y el regulador de PEEP con su
 * flujo de base), respuesta (`TRIGGER_DELAY_S`, del cruce a la apertura de la válvula: 40 ms) y subida del lazo (de la
 * apertura a la vuelta de la Pva sobre la PEEP: la ganancia del lazo frente a lo que pide el paciente).
 *
 * Resultado: pendiente de medir.
 */

type Forma = NonNullable<Condiciones['formaEsfuerzo']>;

/**
 * Esfuerzo «sinusoidal» del ASL 5000 con subida, meseta y relajación en segundos. La forma exacta no está publicada
 * (U-59): `coseno` sube como (1 − cos)/2, con pendiente nula al empezar; si no, como un cuarto de seno, con la pendiente
 * máxima al empezar (la subida del banco de Tassaux). La relajación, simétrica de la subida.
 */
const sinusoideAsl =
  (subida: number, meseta: number, relajacion: number, coseno: boolean): Forma =>
  (t) => {
    if (t < 0) return 0;
    if (t < subida) return coseno ? (1 - Math.cos((Math.PI * t) / subida)) / 2 : Math.sin((Math.PI * t) / (2 * subida));
    if (t < subida + meseta) return 1;
    const u = (t - subida - meseta) / relajacion;
    if (u >= 1) return 0;
    return coseno ? (1 + Math.cos(Math.PI * u)) / 2 : Math.cos((Math.PI * u) / 2);
  };

/** Pulmón de banco sin tubo ni viscoelasticidad (ASL 5000 o pulmón de dos compartimentos lineal). */
const pulmon = (cMl: number, r: number): PatientParams => ({ crs: cMl / 1000, rInsp: r, rExp: r, r2: 0, p0: 0 });

const SOPORTE: Partial<VcSettings> = { mode: 'CPAP_PS', riseMs: 0, expTriggerPct: 0.25, minRate: 'off', pmax: 45 };

/** Lo medido en una respiración disparada, en ms desde el inicio del esfuerzo (salvo donde se dice). */
interface Respiracion {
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
  sinDisparo: number;
  n: number;
}

/** Retardos de una condición: media de las respiraciones disparadas en 20 s, tras 20 s de estabilización. */
export function medir(c: Condiciones, ventanaS = 0.6): Medida {
  const peep = c.settings.peep as number;
  const umbral = c.settings.flowTrigger ?? 2 / 60;
  const sim = simular(c);
  sim.run(20_000);
  const tr = registrar(sim, 20_000);
  const dt = sim.clock.dtMs / 1000;
  const resp = sim.breaths.filter((b) => b.type === 'spontaneous');
  const out: Respiracion[] = [];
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
    });
  }
  const m = (f: (r: Respiracion) => number): number => media(out.map(f));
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
    sinDisparo,
    n: out.length,
  };
}

/** Media de cada campo de varias medidas. */
function promedio(ms: Medida[]): Medida {
  const r = {} as Record<keyof Medida, number>;
  for (const k of Object.keys(ms[0]!) as (keyof Medida)[]) r[k] = k === 'sinDisparo' || k === 'n' ? ms.reduce((s, x) => s + x[k], 0) : media(ms.map((x) => x[k]));
  return r;
}

// --- bancos ---------------------------------------------------------------------------------------------------------

/** VAL-01 tal como está: banco de Tassaux (SC-01, PS 10–25 × Pmus 5–25 a 15/min, PEEP 5, disparo por omisión). */
function bancoVal01(): Medida {
  const ms: Medida[] = [];
  for (const ps of [10, 15, 20, 25])
    for (const amplitude of [5, 10, 15, 20, 25]) {
      const effort: EffortParams = { enabled: true, amplitude, ratePerMin: 15, tiS: 1, phaseS: 0.5, shape: 'riseRelax' };
      ms.push(medir({ patient: escenario('SC-01').patient, effort, settings: { ...SOPORTE, psupport: ps, peep: 5 }, formaEsfuerzo: esfuerzoBancoTassaux }));
    }
  return promedio(ms);
}

/**
 * Banco de Thille 2009 como en SYN-05 (`tests/unit/sync.test.ts`, E-100): C 100, R 5, PEEP 5, disparo 1 L/min, flujo de
 * base 2, rampa 0, PS 5–20, tres esfuerzos que piden 0,1, 0,6 y 1,2 L/s ('riseRelax' con pico a 0,1 s y relajación
 * 0,4 s). Devuelve la media y el peor caso (PS 5, esfuerzo muy fuerte).
 */
function bancoThille(): { media: Medida; peor: Medida } {
  const ms: Medida[] = [];
  let peor: Medida | undefined;
  for (const ps of [5, 10, 15, 20])
    for (const amplitude of [0.56, 3.4, 6.8]) {
      const effort: EffortParams = { enabled: true, amplitude, ratePerMin: 15, tiS: 0.1, relaxTauS: 0.4, phaseS: 0.5, shape: 'riseRelax' };
      const m = medir({ patient: pulmon(100, 5), effort, settings: { ...SOPORTE, psupport: ps, peep: 5, flowTrigger: 1 / 60, biasFlow: 2 / 60 } });
      if (ps === 5 && amplitude === 6.8) peor = m;
      ms.push(m);
    }
  return { media: promedio(ms), peor: peor! };
}

interface OpcionesGarnier {
  coseno: boolean;
  patient: PatientParams;
  umbralLpm: number;
  ps: number;
}
/** Banco de Garnier 2015: esfuerzos de 10 y 20 cmH₂O, sinusoidal 0,5/0,25/0,25 s a 12/min, PEEP 5 (media de los dos). */
function bancoGarnier(o: OpcionesGarnier): Medida {
  return promedio(
    [10, 20].map((amplitude) =>
      medir({
        patient: o.patient,
        effort: { enabled: true, amplitude, ratePerMin: 12, tiS: 1, phaseS: 0.5, shape: 'riseRelax' },
        settings: { ...SOPORTE, psupport: o.ps, peep: 5, flowTrigger: o.umbralLpm / 60 },
        formaEsfuerzo: sinusoideAsl(0.5, 0.25, 0.25, o.coseno),
      }),
    ),
  );
}

/**
 * Banco de Marjanovic 2017 (R860): PS 10, PEEP 10, disparo 2 L/min, P0.1 = 2 cmH₂O, sinusoidal 10/10/10 % del ciclo.
 * La frecuencia no está publicada (P: 12/min, la de su volumen control; 0,5 s por tramo); la amplitud sale de la P0.1.
 */
function bancoMarjanovic(patient: PatientParams, coseno: boolean, ratePerMin = 12): Medida {
  const tramo = (0.1 * 60) / ratePerMin;
  const forma = sinusoideAsl(tramo, tramo, tramo, coseno);
  const amplitude = 2 / forma(0.1, { enabled: true, amplitude: 1, ratePerMin, tiS: 2 * tramo, phaseS: 0 });
  return medir({
    patient,
    effort: { enabled: true, amplitude, ratePerMin, tiS: 2 * tramo, phaseS: 0.5, shape: 'riseRelax' },
    settings: { ...SOPORTE, psupport: 10, peep: 10, flowTrigger: 2 / 60 },
    formaEsfuerzo: forma,
  });
}

describe('BM-RD · retardo inspiratorio del soporte en cada banco, hipótesis por separado', () => {
  it('BM-RD · exploración (sin criterios aún)', () => {
    const val01 = bancoVal01();
    const thille = bancoThille();
    informe('BM-RD VAL-01', val01);
    informe('BM-RD Thille', thille);
    for (const coseno of [true, false])
      for (const [nombre, patient] of [
        ['C70R5', pulmon(70, 5)],
        ['SC-01', escenario('SC-01').patient],
        ['C100R5', pulmon(100, 5)],
      ] as const)
        for (const umbralLpm of [1, 2])
          for (const ps of [12, 7]) informe(`BM-RD Garnier ${coseno ? 'cos' : 'sen'} ${nombre} ${umbralLpm} PS${ps}`, bancoGarnier({ coseno, patient, umbralLpm, ps }));
    for (const coseno of [true, false])
      for (const [nombre, patient] of [
        ['normal', pulmon(70, 5)],
        ['restrictivo', pulmon(30, 10)],
        ['obstructivo', pulmon(120, 20)],
      ] as const)
        informe(`BM-RD Marjanovic ${coseno ? 'cos' : 'sen'} ${nombre}`, bancoMarjanovic(patient, coseno));
    expect(val01.respuesta).toBeCloseTo(TRIGGER_DELAY_S * 1000, -1);
  });
});
