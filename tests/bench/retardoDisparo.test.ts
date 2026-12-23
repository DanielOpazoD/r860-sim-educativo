import { describe, expect, it } from 'vitest';
import type { EffortParams, PatientParams } from '../../src/domain/types';
import { TRIGGER_DELAY_S } from '../../src/engine/trigger';
import {
  bancoGarnier,
  bancoMarjanovic,
  disparoYPresurizacion,
  escenario,
  esfuerzoBancoTassaux,
  informe,
  media,
  promedioRetardos,
  pulmonBanco,
  retardosDisparo,
  type FormaSubida,
  type Medida,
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
 * 20 s; ms desde el inicio del esfuerzo salvo DT y DI de Marjanovic; todo medido en el modelo, con el paso de 4 ms como
 * resolución). Banco de Garnier: media de los esfuerzos de 10 y 20 y de los soportes 12 y 7; subida «cos», (1 − cos)/2;
 * «rampa», lineal; «sen», cuarto de seno. ΔT = inicio del esfuerzo → apertura de la válvula; PD = apertura → Pva de vuelta
 * a la PEEP (la «subida del lazo»):
 *
 * | Banco | Condición | Retardo (ID) | ΔT | PD | Detección + respuesta + PD | Referencia |
 * | --- | --- | --- | --- | --- | --- | --- |
 * | Tassaux (VAL-01 hasta E-143) | SC-01, PS 10–25 × Pmus 5–25 | 64,4 | 62,4 | 2,0 | 22,4 + 40 + 2,0 | Garnier 75–149 |
 * | Thille (SYN-05) | C 100, R 5, PS 5–20, tres esfuerzos | 63,7; peor 84 | 58,7 | 5,0 | 18,7 + 40 + 5,0 | Engström: DT < 50, ID < 70; peor < 100 |
 * | Garnier, cos, 1 L/min | C 70 R 5 · C 50 R 10 · C 100 R 5 | 75 · 85 · 84,5 (81,5) | 80,5 | 1 | 40,5 + 40 + 1 | 13 equipos: ID 75–149, ΔT 63–98, PD 7–78; Engström ID 91 |
 * | Garnier, cos, 1,3 · 1,5 L/min | ídem | 86,7 · 90 | — | — | — | ídem |
 * | Garnier, cos, 2 L/min | ídem | 92 · 103 · 98 (97,7) | 94,7 | 3 | 54,7 + 40 + 3 | ídem |
 * | Garnier, rampa, 1 L/min | ídem | 51 · 52 · 55 (52,7) | 49 | 3,7 | 9 + 40 + 3,7 | ídem |
 * | Garnier, rampa, 2 L/min | ídem | 59 · 60 · 63 (60,7) | 55,3 | 5,3 | 15,3 + 40 + 5,3 | ídem |
 * | Garnier, sen, 1 L/min | ídem | 57 · 52 · 60 (56,3) | 47,3 | 9 | 7,3 + 40 + 9 | ídem |
 * | Garnier, sen, 2 L/min | ídem | 62 · 56 · 62 (60) | 50,7 | 9,3 | 10,7 + 40 + 9,3 | ídem |
 * | Marjanovic, cos · sen | normal C 70 R 5 | 84 · 60; DT 52 · 48, DI 56 · 52; ΔP 0,99 · 0,84 | 80 · 56 | 4 · 4 | 40 + 40 + 4 · 16 + 40 + 4 | R860: DT ≈ 93, DI ≈ 148, ΔP 1,9 |
 * | Marjanovic, cos · sen | restrictivo C 30 R 10 | 88 · 64; DI 52 · 52; ΔP 0,98 · 0,71 | 88 · 64 | 0 · 0 | 48 + 40 + 0 · 24 + 40 + 0 | R860: DT ≈ 95, DI ≈ 119, ΔP 1,5 |
 * | Marjanovic, cos · sen | obstructivo C 120 R 20 | 184 · 188; DI 140 · 168; ΔP 2,47 · 0,76 | 184 · 188 | 0 · 0 | 144 + 40 + 0 · 148 + 40 + 0 | R860: DT ≈ 259, DI ≈ 288, ΔP 2,3 |
 *
 * Veredicto por hipótesis, con los criterios de arriba (revisado tras la revisión adversarial; las cifras no cambian):
 *
 * - (a) **Descartada** para Garnier y Thille: miden lo mismo que VAL-01 y el instrumento de VAL-01
 *   (`disparoYPresurizacion`) da en el banco de Garnier exactamente lo que da éste (diferencia 0). Thille y Garnier no
 *   se contradicen por definición. La de Marjanovic, desde el comienzo de la caída de la Pva, acorta la cifra del modelo
 *   (normal: 84 → 56) en vez de alargarla.
 * - (b) **Parcial**, que no basta para dar VAL-01 por dentro: la diferencia entre VAL-01 y Garnier es la detección, no la
 *   respuesta ni el lazo. El esfuerzo de Tassaux sube en cuarto de seno (P0.1 = 31 % de la amplitud) y cruza el umbral en
 *   22 ms. En las condiciones publicadas de Garnier el ID cae en el rango sólo con la subida (1 − cos)/2 (P0.1 = 10 %:
 *   81,5 ms; 86,7, 90 y 97,7 con umbrales de 1,3, 1,5 y 2 L/min); con una rampa (52,7) o un cuarto de seno (56,3), fuera.
 *   El criterio pedía «todas las elecciones P»: no se cumple. La forma no está publicada (U-59) y la (1 − cos)/2 se
 *   eligió en el protocolo con estas cifras delante; la fuente del modelo del ASL 5000 (Fresnel, Muir y Letellier,
 *   EPJ Nonlinear Biomed Phys 2014) sólo dice «semionda sinusoidal», sin ecuación ni pendiente inicial, que encaja más
 *   con un seno, y BM-CO modeló el mismo esfuerzo del ASL (C32) como sin(πτ/Ti). El argumento del ΔT (con el coseno,
 *   80,5 ms, dentro de 63–98) sólo mira un componente: con el coseno la PD es 1 ms (0 en 9 de 12 condiciones, una muestra
 *   de 4 ms en las otras 3), bajo la de los trece (7–78); con el cuarto de seno la PD (9) cae dentro y el ΔT (47,3)
 *   fuera; con la rampa, los dos fuera (49 y 3,7). **Ninguna de las tres formas reproduce ΔT y PD a la vez**: el −9,6 ms
 *   frente al Engström cuadra la suma, no los componentes. VAL-01 cuenta como **fuera** por los componentes, y su ID
 *   queda **indeterminado** por la forma. La PD depende de la forma (1 · 3,7 · 9 ms): con el coseno la Pmus apenas ha
 *   salido de cero al abrirse la válvula y el flujo de base cubre la demanda (inferido); que el lazo presurice más deprisa
 *   que los equipos es hipótesis (VAL-02 y el PTP de Thille caen en su rango; docs/11 §4). El mismo motor sigue en el banco de Thille: 63,7 de media (< 70) y 84 en el
 *   peor caso (< 100); allí el ID cuadra con el Engström, pero el ΔT (58,7) es más lento que el suyo (< 50).
 * - (c) **No confirmada con el criterio fijado antes**, que pedía a la vez Garnier y Marjanovic: en el banco de Garnier el
 *   modelo no queda por debajo del Engström más que la dispersión P (cos: 75–103 frente a 91). En el de Marjanovic sí
 *   queda muy por debajo del R860 (DI 52–56 frente a ≈ 148, ΔP 0,8–1,0 frente a 1,9), y es el único dato directo del
 *   R860: se declara como comparación fuera (VAL-15). El bloque de hipótesis dice que sus autores achacan los retardos
 *   altos a su banco; lo que dicen es que tienden a ser mayores que los de estudios anteriores por «different respiratory
 *   mechanics and BTPS conditions», y la mecánica está reproducida en este banco. Su Discusión añade que ningún equipo
 *   disparó en menos de 50 ms; el DT del modelo con su definición es 48–52, en ese suelo o bajo él. Aun así no hay cambio
 *   admisible del motor: con `TRIGGER_DELAY_S` de 75 ms (copia de trabajo, deshecha) el banco de Thille sube a 102,7
 *   (peor 116) y con 105 ms a 128 (peor 144), fuera del Engström (< 70); el DI de Marjanovic llegaría a 100 y 136 con una
 *   ΔP de 2,3 y 3,7, más honda que la del R860. El retardo fijo mueve el ID y la ΔP a la vez y no puede acercar las dos
 *   al R860 sin romper Thille.
 *
 * Qué sale de dónde (marcas de E-143): del resumen de PubMed, el rango 75–149 de Garnier; del texto completo y del
 * suplemento de Garnier, leídos una vez el 11-12-2026 y no releídos en la revisión (D, sin copia en el repositorio), el
 * ΔT 63–98, la PD 7–78, el Engström 91 ms, la «presión inspiratoria de 12», los esfuerzos de 10 y 20 y las fracciones
 * de la sinusoide; del texto completo y del suplemento de Marjanovic, ídem, PS 10, PEEP 10, 2 L/min y P0.1 2; de su
 * figura 3, leída a ojo (D, ± 5 ms), las cifras del R860. Las de Thille, de la nota de C04.
 *
 * Lo que queda sin explicar (U-60, hipótesis): en el banco de Marjanovic los seis equipos dejan caer la Pva 1,2–2,4 cmH₂O
 * antes de presurizar, casi toda la Pmus (con P0.1 = 2 cmH₂O), como si el circuito estuviera casi cerrado hasta el
 * disparo; el regulador de PEEP del modelo (U-43) deja pasar el flujo de base y la Pva cae la mitad. Su presurización
 * tras el disparo (DI − DT ≈ 55 ms) también es más lenta que la del modelo (≈ 4 ms) y que la PD media de Garnier (20).
 *
 * Decisión: el motor no cambia (rompería Thille y la caída de la Pva). VAL-01 se mide en las condiciones del suplemento
 * de Garnier (`bancoGarnier` en `banco.ts`, E-143): cuenta como fuera por la subcomparación de componentes y su ID queda
 * indeterminado (U-59), con una guarda por forma; Marjanovic entra como VAL-15, fuera.
 *
 * ---- Revisión de la decisión (E-146, motor 0.9.6, 23-12-2026) ----
 *
 * El criterio (c) sólo admitía cambiar el motor si el banco de Thille seguía < 70 ms de media: pedía parecerse al
 * Engström en ese banco. Se abandona, y se dice por qué: era una sola de las tres cifras publicadas de equipos de GE, y
 * las otras dos no la acompañan (el mismo Engström, 91 ms con Garnier; el R860, ≈ 148 con Marjanovic). El criterio nuevo,
 * escrito tras ver los barridos (no es una predicción): el retardo que menos se aparta a la vez de los tres bancos en
 * el tiempo hasta presurizar (Thille 58 ms, Garnier 79, Marjanovic 93), sin sacar de rango ninguna comparación de docs/11.
 *
 * Barrido de la respuesta con el lazo de hoy (medido; cuarto de seno en Garnier, C 70/R 5, y en Marjanovic, normal, con
 * la rampa de fábrica de 50 ms; error, suma de los cuadrados de las tres diferencias del tiempo hasta presurizar):
 *
 * | Respuesta | Thille ΔT · ID · peor | Garnier ΔT · PD · ID | Marjanovic DT · DI · ΔP | VAL-08, PS 15 y 5 % | Error |
 * | --- | --- | --- | --- | --- | --- |
 * | 40 ms (0.9.5) | 59 · 64 · 84 | 46 · 11 · 57 | 48 · 64 · 0,84 | z +1,96 | 3115 |
 * | 55 | 71 · 83 · 100 | 61 · 15 · 76 | 64 · 80 · 1,14 | +1,98 | 1334 |
 * | 60 | 76 · 88 · 104 | 66 · 16 · 82 | 68 · 84 · 1,23 | +1,98 | 1118 |
 * | **65** | 81 · 93 · 108 | 71 · 17 · 88 | 72 · 92 · 1,30 | +1,99 | 1034 |
 * | 70 | 87 · 97 · 112 | 76 · 17 · 93 | 80 · 96 · 1,41 | +2,00 | 1019 |
 * | 75 | 92 · 103 · 116 | 81 · 19 · 100 | 84 · 100 · 1,52 | +2,01, fuera | 1241 |
 *
 * 65 y 70 empatan; se toma 65, que deja margen con el más lento de Thille (88) y con VAL-08. Con ella la media de Thille
 * es la de los trece (94), el ID de Garnier, la del Engström (91) más o menos 3, y entra en el rango con las tres formas.
 *
 * Lo que no se consigue: el DI del R860 (≈ 148). Se probó una válvula con inercia (la orden del lazo filtrada con τ 10–70
 * ms) y menos ganancia: 75 combinaciones. Las que llegan a 128 ms (70 ms, G 2,5–4 y τ 30–60) llevan el banco de Garnier
 * a 118–141 ms, lejos del Engström (91) y de la media (100), y VAL-08 a z +2,2 a +2,6. Los seis equipos de Marjanovic
 * tardan ≈ 150 cuando equipos de la misma clase tardan ≈ 95–100 en los otros dos bancos: seguirlo entero sería copiar
 * el sesgo de un banco. VAL-15 sigue fuera por el DI (U-60).
 *
 * VAL-08 con soporte 15 y 5 % promedia sólo ≈ 10 respiraciones: con 240 s en vez de 60, 1,96 s con 40 ms (z +2,06) y
 * 2,0 con 65–70. Está en el límite antes y después; el cambio lo empeora en centésimas.
 */

/** Pulmones «normales» candidatos para el banco de Garnier (P): el de Marjanovic en el ASL 5000, SC-01 y el de Thille. */
const PULMONES: [string, PatientParams][] = [
  ['C70R5', pulmonBanco(70, 5)],
  ['C50R10', pulmonBanco(50, 10)],
  ['C100R5', pulmonBanco(100, 5)],
];

// --- bancos ---------------------------------------------------------------------------------------------------------

/** VAL-01 hasta E-143: banco de Tassaux (SC-01, PS 10–25 × Pmus 5–25 a 15/min, PEEP 5, disparo por omisión). */
function bancoTassaux(): Medida {
  const ms: Medida[] = [];
  for (const ps of [10, 15, 20, 25])
    for (const amplitude of [5, 10, 15, 20, 25]) {
      const effort: EffortParams = { enabled: true, amplitude, ratePerMin: 15, tiS: 1, phaseS: 0.5, shape: 'riseRelax' };
      ms.push(
        retardosDisparo({
          patient: escenario('SC-01').patient,
          effort,
          settings: { mode: 'CPAP_PS', psupport: ps, peep: 5, riseMs: 0, expTriggerPct: 0.25, minRate: 'off', pmax: 45 },
          formaEsfuerzo: esfuerzoBancoTassaux,
        }),
      );
    }
  return promedioRetardos(ms);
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
      const m = retardosDisparo({
        patient: pulmonBanco(100, 5),
        effort,
        settings: { mode: 'CPAP_PS', psupport: ps, peep: 5, flowTrigger: 1 / 60, biasFlow: 2 / 60, riseMs: 0, minRate: 'off', pmax: 45 },
      });
      if (ps === 5 && amplitude === 6.8) peor = m;
      ms.push(m);
    }
  return { media: promedioRetardos(ms), peor: peor! };
}

/** Banco de Garnier (`bancoGarnier`) en un pulmón: media de los esfuerzos de 10 y 20 y de los soportes 12 y 7. */
const garnier = (patient: PatientParams, forma: FormaSubida, flowTriggerLpm: number): Medida =>
  promedioRetardos([12, 7].flatMap((ps) => [10, 20].map((a) => retardosDisparo(bancoGarnier(patient, a, ps, { forma, flowTriggerLpm })))));

/** ΔT (63–98 ms) y PD (7–78 ms) de los trece equipos de Garnier, del suplemento (D, no releído: U-59). */
const DT_GARNIER = [63, 98] as const,
  PD_GARNIER = [7, 78] as const;
const dentroDe = (x: number, [a, b]: readonly [number, number]): boolean => x >= a && x <= b;

describe('BM-RD · retardo inspiratorio del soporte en cada banco, hipótesis por separado', () => {
  const tassaux = bancoTassaux();
  const thille = bancoThille();
  const tabla = (forma: FormaSubida, lpm: number): Record<string, Medida> =>
    Object.fromEntries(PULMONES.map(([n, p]) => [n, garnier(p, forma, lpm)]));
  const g = {
    cos1: tabla('coseno', 1),
    cos2: tabla('coseno', 2),
    sen1: tabla('seno', 1),
    sen2: tabla('seno', 2),
    ram1: tabla('rampa', 1),
    ram2: tabla('rampa', 2),
  };
  // Sensibilidad al umbral: «máxima sensibilidad sin autodisparo» no da cifra; en Thille fue 0,8 ± 0,3 L/min sin PEEP y
  // 1,3 ± 0,8 con PEEP 5 (nota de C04). El motor no se autodispara: 1 L/min es el mínimo del equipo.
  const umbrales = { 1.3: tabla('coseno', 1.3), 1.5: tabla('coseno', 1.5) };
  const mediaDe = (t: Record<string, Medida>, f: (m: Medida) => number): number => media(Object.values(t).map(f));
  const mediaId = (t: Record<string, Medida>): number => mediaDe(t, (x) => x.id);
  const marj = {
    cos: {
      normal: bancoMarjanovic(pulmonBanco(70, 5), 'coseno'),
      restrictivo: bancoMarjanovic(pulmonBanco(30, 10), 'coseno'),
      obstructivo: bancoMarjanovic(pulmonBanco(120, 20), 'coseno'),
    },
    sen: {
      normal: bancoMarjanovic(pulmonBanco(70, 5), 'seno'),
      restrictivo: bancoMarjanovic(pulmonBanco(30, 10), 'seno'),
      obstructivo: bancoMarjanovic(pulmonBanco(120, 20), 'seno'),
    },
  };

  it('BM-RD · instrumentos: todos los esfuerzos del banco de Tassaux disparan y la respuesta es TRIGGER_DELAY_S en todos', () => {
    informe('BM-RD Tassaux', { ...tassaux });
    expect(tassaux.id).toBeCloseTo(90.7, 0); // 64,4 con el motor 0.9.5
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
      const a = retardosDisparo(bancoGarnier(p, 10, 12)).id,
        b = disparoYPresurizacion(bancoGarnier(p, 10, 12)).retardoMs;
      expect(Math.abs(a - b)).toBeLessThan(1);
    }
    informe('BM-RD (a) Marjanovic', { normalCos: { id: marj.cos.normal.id, diM: marj.cos.normal.diM } });
    for (const m of [...Object.values(marj.cos), ...Object.values(marj.sen)]) expect(m.diM).toBeLessThanOrEqual(m.id);
  });

  it('BM-RD · (b) con 65 ms el ID de Garnier cae dentro con las tres formas y el de Thille queda en la media de los trece', () => {
    informe('BM-RD Thille', thille);
    for (const [k, t] of Object.entries(g))
      informe(`BM-RD Garnier ${k}`, { id: mediaId(t), dt: mediaDe(t, (m) => m.dt), pd: mediaDe(t, (m) => m.subida), ...t });
    // Thille: media 94 ms (54–177); ΔT 58 (42–88).
    expect(Math.abs(thille.media.id - 94)).toBeLessThan(10);
    expect(dentroDe(thille.media.dt, [42, 88])).toBe(true);
    for (const t of Object.values(g)) expect(dentroDe(mediaId(t), [75, 149])).toBe(true);
    // El Engström de GE en este banco, 91 ms: con las dos formas que dan los componentes, a ± 10.
    for (const t of [g.sen1, g.ram1]) expect(Math.abs(mediaId(t) - 91)).toBeLessThan(10);
    expect(mediaDe(g.cos1, (m) => m.detec) - tassaux.detec).toBeGreaterThan(12);
  });

  it('BM-RD · (b) componentes: ΔT y PD a la vez dentro de los de los trece con la rampa y el cuarto de seno; con (1 − cos)/2, los dos fuera', () => {
    for (const t of [g.sen1, g.sen2, g.ram1, g.ram2]) {
      expect(
        dentroDe(
          mediaDe(t, (m) => m.dt),
          DT_GARNIER,
        ),
      ).toBe(true);
      expect(
        dentroDe(
          mediaDe(t, (m) => m.subida),
          PD_GARNIER,
        ),
      ).toBe(true);
    }
    for (const t of [g.cos1, g.cos2]) {
      expect(mediaDe(t, (m) => m.dt)).toBeGreaterThan(DT_GARNIER[1]);
      expect(mediaDe(t, (m) => m.subida)).toBeLessThan(PD_GARNIER[0]);
    }
  });

  it('BM-RD · sensibilidad al umbral de disparo (subida (1 − cos)/2): el ID crece con el umbral y queda en el rango de 1 a 2 L/min', () => {
    const ids = [g.cos1, umbrales[1.3], umbrales[1.5], g.cos2].map(mediaId);
    informe('BM-RD umbral 1 · 1,3 · 1,5 · 2 L/min', { ids });
    for (let i = 1; i < ids.length; i++) expect(ids[i]!).toBeGreaterThan(ids[i - 1]!);
    for (const x of ids) expect(dentroDe(x, [75, 149])).toBe(true);
  });

  it('BM-RD · (c) en el banco de Marjanovic la caída de la Pva es la de los seis equipos y el DI sigue por debajo del R860, también con la rampa de fábrica', () => {
    for (const [k, m] of Object.entries(marj)) informe(`BM-RD Marjanovic ${k}`, m);
    const fabrica = (['coseno', 'seno'] as const).map((f) => bancoMarjanovic(pulmonBanco(70, 5), f, 50));
    informe('BM-RD Marjanovic, rampa de 50 ms', { cos: fabrica[0], sen: fabrica[1] });
    // R860 en la figura 3 de Marjanovic (normal): DT ≈ 93, DI ≈ 148 ms y ΔP ≈ 1,9 cmH₂O desde la caída de la Pva.
    for (const m of [marj.cos.normal, marj.sen.normal, ...fabrica]) {
      expect(m.dp).toBeGreaterThan(1.2);
      expect(m.dp).toBeLessThan(2.4);
      expect(m.diM).toBeLessThan(148 - 20);
      expect(m.diM).toBeGreaterThan(74);
    }
    // El obstructivo es el más lento también en el modelo (PEEP intrínseca), como en el R860.
    for (const k of ['cos', 'sen'] as const) expect(marj[k].obstructivo.id).toBeGreaterThan(1.6 * marj[k].normal.id);
  });
});
