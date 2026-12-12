import { describe, expect, it } from 'vitest';
import type { EffortParams, PatientParams } from '../../src/domain/types';
import { TRIGGER_DELAY_S } from '../../src/engine/trigger';
import {
  bancoGarnier,
  disparoYPresurizacion,
  escenario,
  esfuerzoBancoTassaux,
  indice,
  informe,
  iniciosNeurales,
  media,
  pulmonBanco,
  registrar,
  simular,
  sinusoideAsl,
  type Condiciones,
} from '../validacion/banco';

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
 * Resultado (motor 0.9.5, `VAL_INFORME=1 npx vitest run tests/bench/retardoDisparo.test.ts`; 30 s por condición tras
 * 20 s; ms desde el inicio del esfuerzo salvo DT y DI de Marjanovic; todo medido en el modelo). Banco de Garnier: media
 * de los esfuerzos de 10 y 20 y de los soportes 12 y 7; «cos», subida (1 − cos)/2; «sen», cuarto de seno:
 *
 * | Banco | Condición | Retardo (ID) | ΔT | Detección + respuesta + subida del lazo | Referencia |
 * | --- | --- | --- | --- | --- | --- |
 * | Tassaux (VAL-01 hasta E-143) | SC-01, PS 10–25 × Pmus 5–25 | 64,4 | 62,4 | 22,4 + 40 + 2,0 | Garnier 75–149 |
 * | Thille (SYN-05) | C 100, R 5, PS 5–20, tres esfuerzos | 63,7; peor 84 | 58,7 | 18,7 + 40 + 5,0 | Engström < 70; peor < 100 |
 * | Garnier, cos, 1 L/min | C 70 R 5 · C 50 R 10 · C 100 R 5 | 75 · 85 · 84,5 (media 81,5) | 80,5 | 40,5 + 40 + 1 | Engström 91; 75–149 |
 * | Garnier, cos, 2 L/min | ídem | 92 · 103 · 98 (97,7) | 94,7 | 54,7 + 40 + 3 | ídem |
 * | Garnier, sen, 1 L/min | ídem | 57 · 52 · 60 (56,3) | 47,3 | 7,3 + 40 + 9 | ídem |
 * | Garnier, sen, 2 L/min | ídem | 62 · 56 · 62 (60) | 50,7 | 10,7 + 40 + 9,3 | ídem |
 * | Marjanovic, cos · sen | normal C 70 R 5 | 84 · 60; DT 52 · 48, DI 56 · 52; ΔP 0,99 · 0,84 | 80 · 56 | 40 + 40 + 4 · 16 + 40 + 4 | R860: DT ≈ 93, DI ≈ 148, ΔP 1,9 |
 * | Marjanovic, cos · sen | restrictivo C 30 R 10 | 88 · 64; DI 52 · 52; ΔP 0,98 · 0,71 | 88 · 64 | 48 + 40 + 0 · 24 + 40 + 0 | R860: DT ≈ 95, DI ≈ 119, ΔP 1,5 |
 * | Marjanovic, cos · sen | obstructivo C 120 R 20 | 184 · 188; DI 140 · 168; ΔP 2,47 · 0,76 | 184 · 188 | 144 + 40 + 0 · 148 + 40 + 0 | R860: DT ≈ 259, DI ≈ 288, ΔP 2,3 |
 *
 * Veredicto por hipótesis, con los criterios de arriba:
 *
 * - (a) **Descartada** para Garnier y Thille: miden lo mismo que VAL-01 y el instrumento de VAL-01
 *   (`disparoYPresurizacion`) da en el banco de Garnier exactamente lo que da éste (diferencia 0). Thille y Garnier no
 *   se contradicen por definición. La de Marjanovic, desde el comienzo de la caída de la Pva, acorta la cifra del modelo
 *   (normal: 84 → 56) en vez de alargarla.
 * - (b) **Confirmada en parte**: la diferencia entre VAL-01 y Garnier es la detección, no la respuesta ni el lazo. El
 *   esfuerzo de Tassaux sube en cuarto de seno (P0.1 = 31 % de la amplitud: 1,5–7,7 cmH₂O) y cruza el umbral en 22 ms;
 *   el de Garnier, con la subida (1 − cos)/2 de 0,5 s (P0.1 = 10 %: 1 y 2 cmH₂O), en 40. En las condiciones publicadas de
 *   Garnier el modelo da 81,5 ms (75–86 por pulmón) con el umbral de 1 L/min y 97,7 con 2: dentro del rango y a menos
 *   de 20 ms del Engström (91). No con todas las elecciones P: con la subida en cuarto de seno da 52–62 ms, fuera. La
 *   forma del «sinusoidal» del ASL 5000 no está publicada (U-59), así que el veredicto de VAL-01 es débil. A favor de la
 *   subida de pendiente nula (inferido, no demostrado): con ella el ΔT del modelo (80,5) cae en el de los trece
 *   (63–98, media 79), y el Engström no está entre los cinco con ΔT < 75; con el cuarto de seno (47) quedaría por
 *   debajo del equipo más rápido de Garnier, y en Thille, con esfuerzos de subida rápida, el Engström detectó en < 50.
 *   El mismo motor sigue en el banco de Thille: 63,7 de media (< 70) y 84 en el peor caso (< 100).
 * - (c) **No confirmada**: en el banco de Garnier el modelo no queda por debajo del Engström más que la dispersión P
 *   (cos: 75–103 frente a 91). En el de Marjanovic sí queda muy por debajo del R860 (DI 52–56 frente a ≈ 148, ΔP 0,8–1,0
 *   frente a 1,9), pero los seis equipos de ese banco dan ≈ 145–155 y sus autores lo atribuyen al banco; Marjanovic solo
 *   no basta (criterio fijado antes). Y no hay cambio admisible: con `TRIGGER_DELAY_S` de 75 ms (copia de trabajo,
 *   deshecha) el banco de Thille sube a 102,7 (peor 116) y con 105 ms a 128 (peor 144), fuera del Engström (< 70); el
 *   DI de Marjanovic llegaría a 100 y 136 con una ΔP de 2,3 y 3,7, más honda que la del R860. El mismo equipo de GE da
 *   < 70 en un banco y 91 en otro: el modelo acierta los dos con la subida de pendiente nula, y no podría acertar a la
 *   vez Thille y el R860 de Marjanovic cambiando el retardo.
 *
 * Lo que queda sin explicar (U-60): en el banco de Marjanovic los seis equipos dejan caer la Pva 1,2–2,4 cmH₂O antes de
 * presurizar, casi toda la Pmus (con P0.1 = 2 cmH₂O), como si el circuito estuviera casi cerrado hasta el disparo; el
 * regulador de PEEP del modelo (U-43) deja pasar el flujo de base y la Pva cae la mitad. Su presurización tras el
 * disparo (DI − DT ≈ 55 ms) también es más lenta que la del modelo (≈ 4 ms) y que la PD media de Garnier (20).
 *
 * Decisión: el motor no cambia. VAL-01 pasa a medirse en las condiciones del suplemento de Garnier (`bancoGarnier` en
 * `banco.ts`, E-143) y se compara también con la cifra del Engström; su dependencia de la forma queda en una guarda.
 */

/** Pulmones «normales» candidatos para el banco de Garnier (P): el de Marjanovic en el ASL 5000, SC-01 y el de Thille. */
const PULMONES: [string, PatientParams][] = [
  ['C70R5', pulmonBanco(70, 5)],
  ['C50R10', pulmonBanco(50, 10)],
  ['C100R5', pulmonBanco(100, 5)],
];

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

/** Retardos de una condición: media de las respiraciones disparadas en 30 s, tras 20 s de estabilización. */
export function medir(c: Condiciones, ventanaS = 0.6): Medida {
  const peep = c.settings.peep as number;
  const umbral = c.settings.flowTrigger ?? 2 / 60;
  const sim = simular(c);
  sim.run(20_000);
  const tr = registrar(sim, 30_000);
  sim.run(5000); // que cierren (y queden en `breaths`) las respiraciones que empezaron dentro del tramo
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
      dp: p0 - tr.paw[iMin]!,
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
    dp: m((r) => r.dp),
    sinDisparo,
    n: out.length,
  };
}

/** Media de cada campo de varias medidas (las cuentas se suman). */
function promedio(ms: Medida[]): Medida {
  const r = {} as Record<keyof Medida, number>;
  for (const k of Object.keys(ms[0]!) as (keyof Medida)[])
    r[k] = k === 'sinDisparo' || k === 'n' ? ms.reduce((s, x) => s + x[k], 0) : media(ms.map((x) => x[k]));
  return r;
}

// --- bancos ---------------------------------------------------------------------------------------------------------

/** VAL-01 hasta E-143: banco de Tassaux (SC-01, PS 10–25 × Pmus 5–25 a 15/min, PEEP 5, disparo por omisión). */
function bancoTassaux(): Medida {
  const ms: Medida[] = [];
  for (const ps of [10, 15, 20, 25])
    for (const amplitude of [5, 10, 15, 20, 25]) {
      const effort: EffortParams = { enabled: true, amplitude, ratePerMin: 15, tiS: 1, phaseS: 0.5, shape: 'riseRelax' };
      ms.push(
        medir({
          patient: escenario('SC-01').patient,
          effort,
          settings: { mode: 'CPAP_PS', psupport: ps, peep: 5, riseMs: 0, expTriggerPct: 0.25, minRate: 'off', pmax: 45 },
          formaEsfuerzo: esfuerzoBancoTassaux,
        }),
      );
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
      const m = medir({
        patient: pulmonBanco(100, 5),
        effort,
        settings: { mode: 'CPAP_PS', psupport: ps, peep: 5, flowTrigger: 1 / 60, biasFlow: 2 / 60, riseMs: 0, minRate: 'off', pmax: 45 },
      });
      if (ps === 5 && amplitude === 6.8) peor = m;
      ms.push(m);
    }
  return { media: promedio(ms), peor: peor! };
}

/** Banco de Garnier (`bancoGarnier`) en un pulmón: media de los esfuerzos de 10 y 20 y de los soportes 12 y 7. */
const garnier = (patient: PatientParams, coseno: boolean, flowTriggerLpm: number): Medida =>
  promedio([12, 7].flatMap((ps) => [10, 20].map((a) => medir(bancoGarnier(patient, a, ps, { coseno, flowTriggerLpm })))));

/**
 * Banco de Marjanovic 2017 (R860): PS 10, PEEP 10, disparo 2 L/min, P0.1 = 2 cmH₂O, sinusoidal 10/10/10 % del ciclo.
 * La frecuencia no está publicada (P: 12/min, la de su volumen control; 0,5 s por tramo); la amplitud sale de la P0.1.
 */
function bancoMarjanovic(patient: PatientParams, coseno: boolean): Medida {
  const forma = sinusoideAsl(0.5, 0.5, 0.5, coseno);
  return medir({
    patient,
    effort: { enabled: true, amplitude: 2 / forma(0.1), ratePerMin: 12, tiS: 1, phaseS: 0.5, shape: 'riseRelax' },
    settings: { mode: 'CPAP_PS', psupport: 10, peep: 10, flowTrigger: 2 / 60, riseMs: 0, expTriggerPct: 0.25, minRate: 'off', pmax: 45 },
    formaEsfuerzo: (tau) => forma(tau),
  });
}

describe('BM-RD · retardo inspiratorio del soporte en cada banco, hipótesis por separado', () => {
  const tassaux = bancoTassaux();
  const thille = bancoThille();
  const tabla = (coseno: boolean, lpm: number): Record<string, Medida> =>
    Object.fromEntries(PULMONES.map(([n, p]) => [n, garnier(p, coseno, lpm)]));
  const g = { cos1: tabla(true, 1), cos2: tabla(true, 2), sen1: tabla(false, 1), sen2: tabla(false, 2) };
  const mediaId = (t: Record<string, Medida>): number => media(Object.values(t).map((x) => x.id));
  const marj = {
    cos: {
      normal: bancoMarjanovic(pulmonBanco(70, 5), true),
      restrictivo: bancoMarjanovic(pulmonBanco(30, 10), true),
      obstructivo: bancoMarjanovic(pulmonBanco(120, 20), true),
    },
    sen: {
      normal: bancoMarjanovic(pulmonBanco(70, 5), false),
      restrictivo: bancoMarjanovic(pulmonBanco(30, 10), false),
      obstructivo: bancoMarjanovic(pulmonBanco(120, 20), false),
    },
  };

  it('BM-RD · instrumentos: el banco de Tassaux da la cifra de VAL-01 hasta E-143 y la respuesta es TRIGGER_DELAY_S en todos', () => {
    informe('BM-RD Tassaux', { ...tassaux });
    expect(tassaux.id).toBeCloseTo(64.4, 0);
    expect(tassaux.sinDisparo).toBe(0);
    const todas = [
      tassaux,
      thille.media,
      ...Object.values(g).flatMap((t) => Object.values(t)),
      ...Object.values(marj.cos),
      ...Object.values(marj.sen),
    ];
    for (const m of todas) expect(Math.abs(m.respuesta - TRIGGER_DELAY_S * 1000)).toBeLessThan(1);
  });

  it('BM-RD · (a) Garnier y Thille miden lo mismo que VAL-01; la definición de Marjanovic acorta la cifra, no la alarga', () => {
    for (const [, p] of PULMONES) {
      const a = medir(bancoGarnier(p, 10, 12)).id,
        b = disparoYPresurizacion(bancoGarnier(p, 10, 12)).retardoMs;
      expect(Math.abs(a - b)).toBeLessThan(1);
    }
    informe('BM-RD (a) Marjanovic', { normalCos: { id: marj.cos.normal.id, diM: marj.cos.normal.diM } });
    for (const m of [...Object.values(marj.cos), ...Object.values(marj.sen)]) expect(m.diM).toBeLessThanOrEqual(m.id);
  });

  it('BM-RD · (b) en las condiciones de Garnier, dentro del rango con la subida (1 − cos)/2 y fuera con el cuarto de seno; Thille sigue < 70', () => {
    informe('BM-RD Thille', thille);
    for (const [k, t] of Object.entries(g)) informe(`BM-RD Garnier ${k}`, { media: mediaId(t), ...t });
    expect(thille.media.id).toBeLessThan(70);
    expect(thille.peor.id).toBeLessThan(100);
    for (const t of [g.cos1, g.cos2]) {
      expect(mediaId(t)).toBeGreaterThanOrEqual(75);
      expect(mediaId(t)).toBeLessThanOrEqual(149);
    }
    for (const t of [g.sen1, g.sen2]) for (const m of Object.values(t)) expect(m.id).toBeLessThan(75);
    // La diferencia con el banco de Tassaux es la detección: la respuesta es la misma y el lazo apenas suma.
    expect(media(Object.values(g.cos1).map((m) => m.detec)) - tassaux.detec).toBeGreaterThan(12);
    for (const m of Object.values(g.cos1)) expect(m.subida).toBeLessThan(5);
  });

  it('BM-RD · (c) cerca del Engström de GE en el banco de Garnier; muy por debajo del R860 en el de Marjanovic', () => {
    for (const [k, m] of Object.entries(marj)) informe(`BM-RD Marjanovic ${k}`, m);
    expect(Math.abs(mediaId(g.cos1) - 91)).toBeLessThanOrEqual(20);
    expect(Math.abs(mediaId(g.cos2) - 91)).toBeLessThanOrEqual(20);
    // R860 en la figura 3 de Marjanovic (normal): DT ≈ 93, DI ≈ 148 ms y ΔP ≈ 1,9 cmH₂O desde la caída de la Pva.
    for (const m of [marj.cos.normal, marj.sen.normal]) {
      expect(m.diM).toBeLessThan(148 - 50);
      expect(m.dp).toBeLessThan(1.9 / 1.5);
    }
    // El obstructivo es el más lento también en el modelo (PEEP intrínseca), como en el R860.
    for (const k of ['cos', 'sen'] as const) expect(marj[k].obstructivo.id).toBeGreaterThan(2 * marj[k].normal.id);
  });
});
