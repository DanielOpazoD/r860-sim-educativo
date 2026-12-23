import { describe, expect, it } from 'vitest';
import type { EffortParams } from '../../src/domain/types';
import { TRIGGER_REFRACTORY_S } from '../../src/engine/trigger';
import {
  asincronia,
  escenario,
  indice,
  iniciosNeurales,
  informe,
  media,
  registrar,
  simular,
  tiNeural,
  veredictoDE,
  type Condiciones,
} from '../validacion/banco';

/**
 * BM-PS · banco previo, AISLADO del motor: ¿por qué en VAL-09b (Chiumello 2007, C27) la PEEP intrínseca dinámica del
 * modelo SUBE al pasar el ciclaje del 5 al 40 % con soporte 15 (3,09 → 3,67 cmH₂O), cuando en los pacientes BAJA (2,4 ±
 * 2,0 → 1,7 ± 1,4)? No toca `src/`: cambia las condiciones de `epoc()` (paciente, esfuerzo y programación de CC-08) y
 * mide con instrumentos propios sobre la traza (`simular` y `registrar` de `tests/validacion/banco.ts`).
 *
 * Lo que dicen las fuentes (resúmenes de PubMed, efetch, 11-12-2026), D:
 *
 * - Chiumello 2007 (C27, PMID 17893630; el texto completo es de pago y no se leyó). Trece EPOC agudizados, PaO₂/FiO₂
 *   291 ± 114 y PaCO₂ 53 ± 19 mmHg. Ciclaje al 5 y al 40 % con soporte 5 y 15, «con y sin» PEEP externa de 6 y 0: el
 *   resumen no separa las cifras por PEEP. Retraso del ciclado = fin del flujo inspiratorio − mínimo de la Pes
 *   inspiratoria. «PEEP intrínseca dinámica» sin definición en el resumen (sólo que se usó para partir el PTP). Con el
 *   40 % bajan, con soporte 5 y con 15, el retraso, la PEEPi dinámica (3,9 → 3,1 y 2,4 → 1,7) y su PTP. **Sólo con
 *   soporte 5** el 40 % redujo además el volumen corriente y el esfuerzo inspiratorio; con 15 el resumen no da cambio del
 *   esfuerzo. El ciclaje no cambió el intercambio de gases. No publica la frecuencia (neural ni del equipo), el VT, la
 *   P0.1 ni los esfuerzos inefectivos por condición.
 * - Thille 2008 (fuente nueva, C34 si se usa: Intensive Care Med 34:1477–86, PMID 18437356). Doce intubados con más del
 *   10 % de esfuerzos inefectivos: bajar el soporte de 20 a 13 bajó el VT (10,2 → 5,9 mL/kg) y los esfuerzos inefectivos
 *   (45 % → 0 %), **sin cambio de la frecuencia del paciente (26,5 → 29,4/min), del esfuerzo ni de la PaCO₂**. Es la
 *   única cifra publicada leída sobre cómo cambian el impulso y la frecuencia con el soporte en esta clase de pacientes,
 *   y va contra la hipótesis principal (que bajen con más soporte). Ya se citó en BM-IQ y calibró CC-06 (docs/11 §5): no
 *   se usa como comparación, sólo como dato del protocolo.
 *
 * Lo que da hoy el modelo (motor 0.9.5, VAL-09 y VAL-08; medido): soporte 5, PEEPi 2,17 → 2,01 y retraso 0,27 → 0,16 s;
 * soporte 15, PEEPi 3,09 → 3,67 y retraso 1,91 → 0,38 s (z +1,96 con el 5 %: el doble que los pacientes, 0,93 ± 0,50),
 * con 12,4 esfuerzos/min sin disparo (de 22) con el 5 %. Observación previa, no comparada en VAL-09: también entre
 * soportes el sentido es el contrario (pacientes: 3,9 → 2,4 y 3,1 → 1,7 al pasar de 5 a 15; modelo: 2,17 → 3,09 y
 * 2,01 → 3,67), aunque el resumen no prueba esa diferencia.
 *
 * Instrumentos (fijados antes de medir). Cada esfuerzo neural del tramo se clasifica en disparado (una respiración
 * espontánea empieza dentro de su inspiración neural, como en `asincronia`) o perdido; un esfuerzo con Pmus máxima < 0,5
 * cmH₂O no cuenta como esfuerzo (sólo puede pasar con impulso químico; el umbral es el de CC-11). PEEPi dinámica (a), la
 * de VAL-09: la Pmus verdadera en la primera muestra con flujo inspiratorio. (b), la clínica: la caída de la Pes simulada
 * (V/Ccw − Pmus, la de `registrar`) desde el inicio del esfuerzo hasta esa muestra. Un perdido se clasifica por dónde cae
 * su inicio: en la inspiración mecánica, en el refractario (los 0,25 s tras el ciclado, TRIGGER_REFRACTORY_S) o en la
 * espiración. Estabilización 60 s y tramo de 60 s, los de `asincronia` (la base reproduce VAL-09); con impulso químico,
 * 240 s de estabilización (τ del receptor 20 s más el retardo y el lavado del CO₂). «Baja» es lo que exige el `it.fails`
 * de VAL-09b: subida (40 % − 5 %) con soporte 15 < −0,35 cmH₂O, la mitad de la caída publicada.
 *
 * Hipótesis, predicción y criterio, fijados ANTES de medir (este bloque no se cambia después de medir; el resultado va
 * debajo):
 *
 * - H1 · impulso químico (`effort.chemo` por omisión, E-140; PaCO₂ habitual la de CC-08, 60) en las cuatro condiciones.
 *   Principio declarado: la amplitud del esfuerzo sigue a la PaCO₂. Predicción: NO corrige el sentido; con soporte 15 la
 *   Pmus cae (factor < 1) y con el 5 % se pierden tantos esfuerzos o más, porque el impulso químico del motor cambia la
 *   amplitud y no la frecuencia, que es la que decide cuántos esfuerzos caen dentro de una inspiración de ≈ 2,7 s.
 *   Confirma (y se adopta) sólo si a la vez: (i) con soporte 15 la PEEPi baja < −0,35; (ii) las cuatro PEEPi y los
 *   cuatro retrasos de VAL-08 quedan en ±2 DE, con su sentido; (iii) con soporte 5 el 40 % baja el VT y la Pmus (lo único
 *   que el resumen da del patrón); (iv) ninguna condición en apnea (todos los esfuerzos ≥ 0,5 cmH₂O) y (v) la PaCO₂ no
 *   cambia más de 5 mmHg entre ciclajes con el mismo soporte («no cambió el intercambio de gases»). Rechaza: falla (i).
 *   Aun confirmada, choca con Thille 2008 (esfuerzo y frecuencia sin cambio de soporte 13 a 20): se diría.
 * - H2 · frecuencia neural menor con soporte 15. Chiumello no la publica y Thille 2008 la vio igual con 13 y 20, así que
 *   NO puede adoptarse: sólo se mide a qué frecuencia cambia el sentido (soporte 15 a 18, 15 y 12/min; soporte 5 a 22).
 *   Predicción: el sentido se corrige con 15/min o menos (período ≥ 4 s, más que la inspiración de ≈ 2,7 s con el 5 %),
 *   no con 18. Si se corrige sólo bajo 22/min, la frecuencia de CC-08 (P) decide el sentido: se documenta.
 * - H3 · definición de la PEEPi dinámica: (b) la caída de la Pes en vez de (a) la Pmus. Predicción: difieren < 0,3 cmH₂O
 *   en cada condición (la espiración que sigue entre el inicio del esfuerzo y el del flujo baja V/Ccw poco) y el sentido
 *   no cambia. Confirma: con (b) la PEEPi baja < −0,35 con soporte 15; como la definición no está en el resumen, el
 *   veredicto pasaría a depender de una condición no publicada (indeterminado, docs/11 §2), no a «dentro». Descarta: no.
 * - H4 · PEEP externa: media de PEEP 0 y 6 (el diseño publicado) en vez de 5 (la del caso). CC-08 no tiene limitación al
 *   flujo ni sigmoide: la PEEP sólo desplaza el nivel. Predicción: cada PEEPi y cada retraso cambian < 0,1 cmH₂O y
 *   < 0,05 s y el sentido no cambia. Decisión fijada ahora: si cambian menos que eso, se queda PEEP 5 (no importa, y es
 *   la del caso); si cambian más, VAL-08 y VAL-09 pasan a la media de PEEP 0 y 6, la condición publicada, dé el veredicto
 *   que dé. Confirma como causa: con la media de 0 y 6 la PEEPi baja < −0,35 con soporte 15.
 * - H5 · mecanismo: los esfuerzos perdidos. Predicción: con soporte 15 y 5 %, (i) ≥ 90 % de los perdidos empiezan dentro
 *   de la inspiración mecánica o del refractario; (ii) los disparados que siguen a un perdido tienen menos PEEPi que la
 *   media con el 40 %, y los que siguen a otro disparado (si los hay), no menos. Confirma el mecanismo si (i) y (ii). Si
 *   más del 10 % de los perdidos empieza en plena espiración (con Pmus 7 frente a PEEPi ≈ 3 tendría que disparar), el
 *   sospechoso es el disparo del motor: se documenta y se para (no se cambia `src/engine/`). Cuántos esfuerzos perdían
 *   los pacientes de Chiumello no está publicado (laguna nueva).
 * - H6 · espiración activa: un EPOC al que la máquina sigue insuflando cuando su inspiración neural ya terminó contrae
 *   los espiratorios (principio declarado; los pacientes de C27 no tienen cifra). Se mide con `expAmplitude` 1, 2 y 4
 *   cmH₂O (P: del orden de la Pmus inspiratoria, 7) en las cuatro condiciones. Predicción: con 2 y 4 la inspiración del
 *   5 % se acorta, se pierden menos esfuerzos y el sentido se corrige; con 1, no. Confirma sólo si se corrige con las
 *   tres amplitudes (criterio de familia, como H2 de BM-CO), el retraso de VAL-08 con soporte 15 y 5 % se acerca a 0,93
 *   y VAL-04…08 y VAL-09a siguen en ±2 DE. Aun confirmada no se adopta en esta rama: ninguna fuente leída da la
 *   espiración activa de estos pacientes ni su tamaño, y cambiaría el paciente de VAL-04…09; se documenta.
 * - H7 · τ inspiratoria de CC-08 (Rinsp 15 con el tubo; la mecánica de los pacientes no está publicada). Sólo
 *   sensibilidad, no adoptable (sería ajustar el paciente a VAL-08): Rinsp 10 y 5 con Rexp 25. Predicción: con 5 se
 *   acorta la inspiración del 5 %, se pierden menos esfuerzos y el sentido se corrige; con 10, no.
 *
 * Regla de decisión: el protocolo de VAL-09 sólo cambia por H1 (si se confirma) o por H4 (la condición publicada). Si
 * ninguna lo arregla, VAL-09b sigue fuera, con la causa medida y documentada (docs/11 §6). Si la causa está en el motor,
 * se documenta y se para.
 *
 * Resultado (motor 0.9.5, `VAL_INFORME=1 npx vitest run tests/bench/peepiSoporte.test.ts`; todo medido en el modelo;
 * PEEPi (a) en cmH₂O, «subida» = 40 % − 5 %; perdidos/min con el 5 %; retraso de VAL-08 con soporte 15 y 5 % frente a
 * 0,93 ± 0,50 s):
 *
 * | Hipótesis | Variante | PS 5: 5 → 40 % | PS 15: 5 → 40 % (subida) | Perdidos PS 15 | Retraso PS 15, 5 % | Veredicto |
 * | --- | --- | --- | --- | --- | --- | --- |
 * | — | base (VAL-09) | 2,17 → 2,01 | 3,09 → 3,67 (+0,58) | 12,4 | 1,91 | el sentido contrario |
 * | H1 | impulso químico, 240 s | 3,03 → 2,93 | 1,53 → 3,62 (+2,08) | 15,5 (Pmus 2,6) | 3,07 | descartada: empeora |
 * | H2 | 26 · 18 · 15 · 12/min con PS 15 | = base | +1,22 · −0,01 · −2,10 · −1,99 | 17,6 · 8,3 · 4,1 · 0 | 2,44 · 1,92 · 1,89 · 1,86 | se corrige entre 18 y 15; no adoptable |
 * | H3 | caída de la Pes (b) | 2,18 → 2,01 | 3,13 → 3,74 (+0,61) | 12,4 | 1,91 | descartada (< 0,14 de diferencia) |
 * | H4 | PEEP 0 y PEEP 6 | idénticas a PEEP 5 (6 decimales) | ídem | ídem | ídem | descartada; se queda PEEP 5 |
 * | H6 | espiración activa 1 · 2 · 4 | 2,04 → 1,91 · 1,92 → 1,82 · 1,73 → 1,65 | −1,23 · −1,61 · −1,76 | 12,4 · 12,4 · 10,3 | 2,46 · 2,60 · 2,08 | no confirmada: aleja VAL-08 |
 * | H7 | Rinsp 10 · 5 | 2,39 → 2,27 · 2,70 → 2,62 | −0,11 · −0,40 | 9,3 · 6,2 | 1,26 · 0,89 | se corrige con 5; no adoptable |
 *
 * - H1 · **descartada**, como se predijo, y peor: con soporte 15 la PaCO₂ cae a ≈ 57 y la Pmus a 2,6 con el 5 % (5,5
 *   con el 40 %); se pierden 15,5 esfuerzos/min, los que disparan llegan aún más tarde (PEEPi 1,53) y la subida pasa a
 *   +2,08. Fallan (i), (ii) (retraso 3,07 s, z +4,3) y (iii): con soporte 5 el 40 % no baja el VT (312 y 312 mL) y la
 *   Pmus sube (12,0 → 12,2), al revés que en los pacientes. Se cumplen (iv) y (v) (ninguna apnea; PaCO₂ ≈ 67 y 57–59).
 * - H2 · se corrige entre 18 y 15/min, como se predijo (18: −0,01; 15: −2,10, con 3,95 → 1,85, las dos en ±1 DE; 12:
 *   −1,99). Con la frecuencia neural publicada en pacientes con esfuerzos inefectivos (Thille 2008, 26,5/min; medida
 *   añadida tras ver las demás) sigue al revés (+1,22). No se adopta: Chiumello no la da y la única cifra leída (Thille)
 *   cae del lado del «fuera».
 * - H3 · **descartada**: (b) difiere de (a) 0,01–0,14 cmH₂O y también sube (+0,61).
 * - H4 · **descartada**: PEEP 0 y 6 dan las cifras de PEEP 5 hasta el sexto decimal; la Pva y el volumen sólo se
 *   desplazan (pulmón lineal, sin limitación al flujo ni sigmoide). Se queda PEEP 5.
 * - H5 · mecanismo **confirmado en (ii)**, predicción (i) **fallida**: con soporte 15 y 5 % el patrón es 1:1 estricto
 *   (ningún disparado sigue a otro disparado; los 10 del tramo siguen a un perdido, con PEEPi 3,09 frente a 3,67 con el
 *   40 %). De los 12 perdidos, 1 empieza en la inspiración mecánica, 4 en el refractario y 7 en plena espiración (0,28–
 *   1,80 s tras el ciclado): (i) pedía ≥ 90 % en los dos primeros, y el criterio de parada («más del 10 % en espiración:
 *   el sospechoso es el disparo») se cumplió tal como se escribió. **Desviación del protocolo**: no se paró. El
 *   diagnóstico, añadido tras medir, descarta el disparo: en los 11 que empiezan en espiración el flujo no pasa de +0,9
 *   L/min (umbral 2) y en 10 el retroceso elástico sobre la Pva supera la Pmus todo el tramo; en el otro el neto llega a
 *   −0,19 cmH₂O (retroceso 6,30 frente a Pmus 6,44, 1,80 s tras el ciclado). Al empezar el esfuerzo Pst − Pva es 6,3–11,9
 *   cmH₂O en 10 de los 11 (en el que empieza 0,02 s tras el ciclado, 2,0, con la Pva aún bajando; 10,1 en su pico de
 *   Pmus), frente a una Pmus máxima de 6,4–7,7. El criterio suponía la PEEPi media de los disparados (≈ 3) y no la del
 *   comienzo de la espiración. Es el esfuerzo inefectivo fisiológico, no un fallo del motor. Parar no habría cambiado la
 *   decisión: el motor no se toca en ningún caso.
 * - H6 · **no confirmada**: el sentido se corrige con 1, 2 y 4 cmH₂O, pero no por la vía predicha: no se pierden menos
 *   esfuerzos (12,4, 12,4, 10,3/min) y la inspiración no se acorta; sube la PEEPi del 5 % (4,7–4,9), y el retraso de
 *   VAL-08 se aleja de 0,93 (2,08–2,60). No se adopta.
 * - H7 · se corrige con Rinsp 5 (−0,40, y el retraso de VAL-08 cae a 0,89 s), no con 10 (−0,11), como se predijo. No
 *   adoptable: la mecánica de los pacientes no está publicada y sería ajustar CC-08 a VAL-08. Aclaración (el bloque de
 *   hipótesis no se toca): «Rinsp 15 con el tubo» es ambiguo; Rinsp 15 es la vía aérea del paciente, y el tubo 7,5 va
 *   aparte (`INTUBADA_M`, su término de Rohrer), igual en todas las variantes. H7 sólo corrige el sentido con una
 *   resistencia de vía aérea que no es de EPOC (Rinsp 5); con 10, no (−0,11).
 *
 * Causa medida: con soporte 15 y 5 % la inspiración mecánica de CC-08 (2,24 s) casi llena el período neural (2,73 s); el
 * esfuerzo siguiente cae al final de esa inspiración o al empezar la espiración, con el pulmón aún 0,6 L por encima, y no
 * dispara; el siguiente dispara tras una espiración de ≈ 3 s, con menos PEEPi. El 5 % mide, pues, PEEPi tras espiraciones
 * largas, y el 40 % (1:1 sin perdidos) tras las normales. El sentido lo deciden dos condiciones del paciente que el
 * resumen no publica: la frecuencia neural (cambia entre 18 y 15/min) y la τ inspiratoria (entre Rinsp 10 y 5), y, según
 * la revisión (abajo), también la amplitud del esfuerzo y la compliance. El modelo con su mecánica inspira el doble que
 * los pacientes con 5 % (VAL-08: 1,91 frente a 0,93 s).
 *
 * Revisión (medida tras la revisión adversarial, que la reprodujo; no estaba entre las hipótesis): con 22/min y soporte
 * 15, la subida es +1,23 con Pmus × 0,75, −0,90 con × 1,25, −2,48 con × 1,5, −1,09 con × 2, −0,40 con × 0,5 y −0,59 con
 * la compliance ÷ 2. Con Pmus × 1,25 (8,75 cmH₂O) las ocho cifras de VAL-08 y VAL-09 quedan en ±2 DE (|z| máximo 1,59)
 * con el sentido publicado, y el retraso con soporte 15 y 5 % pasa de 1,91 s (z +1,96) a 1,48 (z +1,11). Con 26/min el
 * sentido también se corrige con C ÷ 2 (−1,22), Pmus × 1,5 (−1,63) y × 2 (−1,12): la medida a 26/min se añadió después
 * de ver las demás, su cohorte (Thille 2008: destete difícil con más del 10 % de esfuerzos inefectivos) no es la de
 * Chiumello, y no decide el veredicto.
 *
 * Observación (medida, sin hipótesis previa): sin impulso químico, con soporte 5 la PaCO₂ del modelo llega a 183–189
 * mmHg (VT 223–226 mL a 22/min con el espacio muerto del EPOC); los pacientes tenían 53 ± 19 y el ciclaje no cambió el
 * intercambio de gases. No realimenta la mecánica sin `chemo`, pero dice que la condición «soporte 5» del modelo no es
 * un paciente que respira así de forma sostenida.
 *
 * Con el motor 0.9.6 (respuesta del disparo de 65 ms, E-146; medido): soporte 5, 2,16 → 1,98; soporte 15, 3,10 → 3,65
 * (+0,55) con el retraso en 1,93 s y los mismos 12,4 perdidos/min. H1 sigue descartada (+2,27); H2 cruza el cero entre 18
 * (+0,72) y 15/min (−2,32); H6 sigue corrigiendo (−1,00, −1,99, −1,90) y alejando el retraso; **H7 ya no corrige el
 * sentido con Rinsp 5** (+0,04; antes −0,40), así que la τ inspiratoria deja de ser una de las condiciones que lo deciden.
 * Con Pmus × 1,25, −1,08. El veredicto (indeterminado) no cambia.
 *
 * Con el motor 0.9.7 y un tramo de 480 s, no 60 (con 60 la media de soporte 15 y 5 % no converge; medido): base −0,17,
 * retraso 2,14 s. H1 sigue descartada (+2,07, retraso 3,12); H2 cruza entre 18 (+0,17) y 15/min (−2,59), con 26 +0,78 y
 * con 12 −2,10; H6 sigue corrigiendo (−1,21, −1,58, −1,95) y alejando el retraso (2,53–2,67). **H7 no se confirma**: con
 * Rinsp 10, +0,10, y con 5, −0,25, menos de lo que pide el criterio; el retraso sí cae, a 1,36 y 0,88 s. Los −0,40 de
 * arriba eran de la ventana. En la revisión, Pmus × 0,75 +1,10, × 1,25 −0,65, × 1,5 −2,76, × 2 −1,11, C ÷ 2 −0,59, y
 * con × 0,5 no cambia (+0,01). Deciden el sentido, pues, la frecuencia, la amplitud y la compliance; la resistencia
 * inspiratoria, no.
 *
 * Decisión: ninguna hipótesis adoptable lo arregla y el protocolo de VAL-09 no cambia (CC-08, PEEP 5). La regla escrita
 * antes de medir decía «si ninguna lo arregla, VAL-09b sigue fuera»; la primera versión de este banco la aplicó así y
 * argumentaba con la frecuencia de Thille. La revisión lo corrigió con la regla de docs/11 §2 (la de VAL-01): el sentido
 * lo deciden condiciones no publicadas del paciente (frecuencia neural, amplitud del esfuerzo, compliance y τ
 * inspiratoria), así que VAL-09b es **indeterminado** (U-61), con una guarda por candidata en VAL-09: la de CC-08 (+0,2
 * a +1,0) y la de Pmus × 1,25 (baja < −0,35, con las ocho cifras de VAL-08 y VAL-09 en ±2 DE). E-144, docs/11 §6.
 */

/** Cambios sobre el paciente, el esfuerzo y la programación de CC-08 que mide cada hipótesis. */
interface Variante {
  peep?: number | 'off';
  chemo?: boolean;
  ratePerMin?: number;
  expAmplitude?: number;
  rInsp?: number;
  /** Revisión: factor de la amplitud del esfuerzo y de la compliance (sigmoide y segunda unidad no las tiene CC-08). */
  factorPmus?: number;
  factorC?: number;
  /** El paciente de CC-08 tal como está hoy (músculo de E-148). Sin ella, el de este banco: Pmus 7 isométrica. */
  hoy?: boolean;
}

/**
 * CC-08 con soporte y ciclaje, con los cambios de la variante. El esfuerzo es el que tenía cuando se hizo este banco (Pmus 7
 * que no pierde fuerza con el flujo, hasta el motor 0.9.7): es el registro de aquel diagnóstico. Lo que sostiene la
 * validez de VAL-08 y VAL-09 se mide con `hoy`.
 */
function epoc(ps: number, ets: number, v: Variante = {}): Condiciones {
  const e = escenario('CC-08');
  const effort: EffortParams = v.hoy ? { ...e.effort } : { ...e.effort, amplitude: 7, isometrico: true };
  if (v.chemo) effort.chemo = {};
  if (v.ratePerMin) effort.ratePerMin = v.ratePerMin;
  if (v.expAmplitude) effort.expAmplitude = v.expAmplitude;
  if (v.factorPmus) effort.amplitude *= v.factorPmus;
  const patient = { ...e.patient, ...(v.rInsp ? { rInsp: v.rInsp } : {}) };
  if (v.factorC) patient.crs *= v.factorC;
  return {
    patient,
    effort,
    settings: { ...e.settings, psupport: ps, expTriggerPct: ets, ...(v.peep !== undefined ? { peep: v.peep } : {}) },
  };
}

type Lugar = 'insp' | 'refractario' | 'esp';
interface Esfuerzo {
  t0: number;
  disparado: boolean;
  pmusMax: number;
  /** (a) Pmus en la primera muestra con flujo inspiratorio; (b) caída de la Pes desde el inicio del esfuerzo hasta ella. */
  peepiPmus: number;
  peepiPes: number;
  /** Dónde empieza el esfuerzo en el reloj del ventilador. */
  lugar: Lugar;
  /** Si el esfuerzo anterior disparó (null en el primero del tramo). */
  previoDisparado: boolean | null;
  /** Flujo inspiratorio máximo durante la inspiración neural (L/s) y mínimo de Pst − Pva − Pmus (cmH₂O): si es > 0 todo
   * el tramo, el retroceso elástico sobre la Pva supera la Pmus y el flujo no puede pasar a inspiratorio. */
  qMax: number;
  netoMin: number;
  /** Pst − Pva al empezar el esfuerzo (cmH₂O) y tiempo desde el último ciclado (s; 0 si empieza en la inspiración). */
  retroceso0: number;
  tCiclado: number;
}
interface Medida {
  esfuerzos: Esfuerzo[];
  /** Media de los disparados: PEEPi (a) y (b), retraso fin del flujo − Pes mínima (VAL-08). */
  peepiPmus: number;
  peepiPes: number;
  retrasoPes: number;
  /** Esfuerzos (≥ 0,5 cmH₂O) sin disparo por minuto, y cuántos esfuerzos hubo bajo 0,5. */
  perdidosMin: number;
  debiles: number;
  /** VT y Ti mecánico medios de las espontáneas, Pmus máxima media de los esfuerzos, PaCO₂ al final. */
  vt: number;
  ti: number;
  pmus: number;
  paco2: number;
}

const ESFUERZO_MIN = 0.5;

/** Mide cada esfuerzo neural del tramo (instrumentos del bloque de arriba). */
function medir(c: Condiciones, estabS = 60, tramoS = 60): Medida {
  const sim = simular(c);
  sim.run(estabS * 1000);
  const n0 = sim.breaths.length;
  const tr = registrar(sim, tramoS * 1000);
  const paco2 = sim.gas.paco2;
  sim.run(5000);
  const e = c.effort!;
  const tin = tiNeural(e);
  const resp = sim.breaths.slice(n0).filter((b) => b.type === 'spontaneous');
  const out: Esfuerzo[] = [];
  const retrasos: number[] = [];
  let previo: boolean | null = null;
  for (const t0 of iniciosNeurales(e, tr.t[0]!, tr.t.at(-1)! - 2)) {
    const i0 = indice(tr, t0),
      i1 = indice(tr, t0 + tin);
    let pmusMax = 0,
      qMax = Number.NEGATIVE_INFINITY,
      netoMin = Number.POSITIVE_INFINITY;
    for (let i = i0; i < i1; i++) {
      pmusMax = Math.max(pmusMax, tr.pmus[i]!);
      qMax = Math.max(qMax, tr.q[i]!);
      netoMin = Math.min(netoMin, tr.pst[i]! - tr.paw[i]! - tr.pmus[i]!);
    }
    if (pmusMax < ESFUERZO_MIN) {
      out.push({
        t0,
        disparado: false,
        pmusMax,
        peepiPmus: NaN,
        peepiPes: NaN,
        lugar: 'esp',
        previoDisparado: previo,
        qMax,
        netoMin,
        retroceso0: NaN,
        tCiclado: NaN,
      });
      continue;
    }
    // Lugar del inicio: fase del ventilador y, en espiración, tiempo desde el ciclado.
    let lugar: Lugar = 'esp',
      tCiclado = 0;
    if (tr.fase[i0] !== 'exp') lugar = 'insp';
    else {
      let k = i0;
      while (k > 0 && tr.fase[k - 1] === 'exp') k--;
      tCiclado = t0 - tr.t[k]!;
      if (k > 0 && tCiclado < TRIGGER_REFRACTORY_S) lugar = 'refractario';
    }
    const retroceso0 = tr.pst[i0]! - tr.paw[i0]!;
    const b = resp.find((x) => x.startSimTimeMs / 1000 >= t0 && x.startSimTimeMs / 1000 < t0 + tin);
    let peepiPmus = NaN,
      peepiPes = NaN;
    if (b) {
      let iq = i0;
      while (iq < tr.t.length - 1 && tr.q[iq]! <= 0) iq++;
      peepiPmus = tr.pmus[iq]!;
      peepiPes = tr.pes[i0]! - tr.pes[iq]!;
      const tc = b.startSimTimeMs / 1000 + b.tInspS;
      let iMin = i0;
      for (let i = i0; i < indice(tr, t0 + tin + 0.3); i++) if (tr.pes[i]! < tr.pes[iMin]!) iMin = i;
      retrasos.push(tc - tr.t[iMin]!);
    }
    out.push({ t0, disparado: !!b, pmusMax, peepiPmus, peepiPes, lugar, previoDisparado: previo, qMax, netoMin, retroceso0, tCiclado });
    previo = !!b;
  }
  const disp = out.filter((x) => x.disparado);
  const reales = out.filter((x) => x.pmusMax >= ESFUERZO_MIN);
  const dentro = resp.filter((x) => x.startSimTimeMs / 1000 >= tr.t[0]! && x.startSimTimeMs / 1000 < tr.t.at(-1)! - 2);
  return {
    esfuerzos: out,
    peepiPmus: media(disp.map((x) => x.peepiPmus)),
    peepiPes: media(disp.map((x) => x.peepiPes)),
    retrasoPes: media(retrasos),
    perdidosMin: ((reales.length - disp.length) * 60) / (tr.t.at(-1)! - 2 - tr.t[0]!),
    debiles: out.length - reales.length,
    vt: media(dentro.map((x) => x.vtInsp)),
    ti: media(dentro.map((x) => x.tInspS)),
    pmus: media(reales.map((x) => x.pmusMax)),
    paco2,
  };
}

/** Las cuatro condiciones de Chiumello con una variante (soporte 15 puede llevar otra). */
function cuatro(v: Variante = {}, v15: Variante = v, estabS = 60, tramoS = 60) {
  return {
    5: [medir(epoc(5, 0.05, v), estabS, tramoS), medir(epoc(5, 0.4, v), estabS, tramoS)],
    15: [medir(epoc(15, 0.05, v15), estabS, tramoS), medir(epoc(15, 0.4, v15), estabS, tramoS)],
  } as const;
}
type Cuatro = ReturnType<typeof cuatro>;
const subida = (m: Cuatro, ps: 5 | 15, k: 'peepiPmus' | 'peepiPes' = 'peepiPmus'): number => m[ps][1][k] - m[ps][0][k];
const resumen = (m: Cuatro) =>
  Object.fromEntries(
    ([5, 15] as const).flatMap((ps) =>
      ([0, 1] as const).map((j) => {
        const x = m[ps][j];
        return [
          `PS${ps}-${j ? 40 : 5}`,
          {
            peepi: x.peepiPmus,
            peepiPes: x.peepiPes,
            retraso: x.retrasoPes,
            perdidos: x.perdidosMin,
            debiles: x.debiles,
            vt: x.vt,
            ti: x.ti,
            pmus: x.pmus,
            paco2: x.paco2,
          },
        ];
      }),
    ),
  );

/**
 * Tramo (s) con el que la media de soporte 15 y 5 % converge (disparoCiclado.test.ts, VAL-08). Lo usan H7 y la revisión:
 * con 60 s daban un sentido que no es el del modelo.
 */
const TRAMO_LARGO_S = 480;

/** Lo que da cada variante: las cuatro condiciones (H1, H3–H7) o sólo soporte 15 con otra frecuencia (H2). */
const veredictos = () => {
  const base = cuatro();
  return {
    base,
    h1: cuatro({ chemo: true }, { chemo: true }, 240),
    h1Hoy: cuatro({ hoy: true, chemo: true }, { hoy: true, chemo: true }, 240),
    h2: Object.fromEntries([26, 18, 15, 12].map((r) => [r, cuatro({}, { ratePerMin: r })])) as Record<26 | 18 | 15 | 12, Cuatro>,
    h4: { 0: cuatro({ peep: 'off' }), 6: cuatro({ peep: 6 }) },
    h6: Object.fromEntries([1, 2, 4].map((a) => [a, cuatro({ expAmplitude: a })])) as Record<1 | 2 | 4, Cuatro>,
    h7: Object.fromEntries([10, 5].map((r) => [r, cuatro({ rInsp: r }, undefined, 60, TRAMO_LARGO_S)])) as Record<10 | 5, Cuatro>,
  };
};

/** «Baja», el criterio del `it.fails` de VAL-09b: la mitad de la caída publicada (0,7). */
const BAJA = -0.35;
/** Retraso de VAL-08 con soporte 15 y 5 % en los pacientes (C27): 0,93 ± 0,50 s. */
const RETRASO_PS15_5 = 0.93;

describe('BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b)', () => {
  const v = veredictos();
  const { base } = v;
  informe('BM-PS base', { ...resumen(base), s5: subida(base, 5), s15: subida(base, 15) });

  it('BM-PS · instrumentos: la base se mide igual que VAL-08 y VAL-09 (asincronia, la misma traza)', () => {
    for (const ps of [5, 15] as const)
      for (const [j, ets] of [0.05, 0.4].entries()) {
        const a = asincronia(epoc(ps, ets)),
          m = base[ps][j as 0 | 1];
        expect(m.peepiPmus).toBeCloseTo(a.peepiDin, 9);
        expect(m.retrasoPes).toBeCloseTo(a.retrasoPes, 9);
        expect(m.perdidosMin).toBeCloseTo(a.sinDisparoMin, 9);
      }
    expect(subida(base, 15)).toBeCloseTo(0.525, 2); // en 60 s; 0,584 con el motor 0.9.5
  });

  it('BM-PS · H1 descartada: con impulso químico la PEEPi sube aún más con soporte 15 y el 40 % no baja VT ni Pmus con soporte 5', () => {
    const m = v.h1;
    informe('BM-PS H1', { ...resumen(m), s5: subida(m, 5), s15: subida(m, 15) });
    // (i) falla: con soporte 15 la Pmus cae a ≈ 2,6 con el 5 %, se pierden 15,5 esfuerzos/min y la subida pasa a +2,08.
    expect(subida(m, 15)).toBeGreaterThan(1.5);
    expect(m[15][0].pmus).toBeLessThan(3.5);
    expect(m[15][0].perdidosMin).toBeGreaterThan(base[15][0].perdidosMin);
    // (ii) falla: el retraso con soporte 15 y 5 % se va a 3,07 s (z +4,3).
    expect(m[15][0].retrasoPes).toBeGreaterThan(RETRASO_PS15_5 + 2 * 0.5);
    // (iii) falla: con soporte 5 el 40 % no baja el VT (312 y 312 mL) y la Pmus sube (12,0 → 12,2).
    expect(m[5][1].vt).toBeGreaterThan(m[5][0].vt - 0.005);
    expect(m[5][1].pmus).toBeGreaterThan(m[5][0].pmus);
    // (iv) y (v) sí: ningún esfuerzo bajo 0,5 cmH₂O y la PaCO₂ casi igual entre ciclajes (≈ 67 y 57–59 mmHg).
    for (const ps of [5, 15] as const) {
      for (const x of m[ps]) expect(x.debiles).toBe(0);
      expect(Math.abs(m[ps][1].paco2 - m[ps][0].paco2)).toBeLessThan(5);
    }
  });

  // Regla de condiciones publicadas (docs/11 §2), añadida en la segunda revisión: con soporte 5 la PaCO₂ de CC-08 no es la
  // de los pacientes (182,5 y 189,5 frente a 53 ± 19), así que la mitad con soporte 5 de VAL-08 y VAL-09a cuenta por su z
  // sólo si una variante que sí la reproduce da el mismo veredicto. Esa variante es H1 (impulso químico): PaCO₂ 66,9 y
  // 67,0; retraso 0,206 → 0,130 s (z −0,97 y −1,00: el segundo justo en el límite de ±1 DE; sin redondear, 0,12999999984
  // s y z −1,000000001, «en el borde» por una milmillonésima; la prueba pide ±2 DE); PEEPi 3,03 → 2,93 (z −0,48 y −0,08).
  // Las dos bajan, como en los pacientes.
  it('BM-PS · condición de VAL-08/09a: con soporte 5 e impulso químico la PaCO₂ queda en ±2 DE y las cuatro cifras de soporte 5 siguen en ±2 DE y bajan del 5 al 40 %', () => {
    const [a, b] = v.h1Hoy[5];
    const z = {
      paco2: [veredictoDE(a.paco2, 53, 19).z, veredictoDE(b.paco2, 53, 19).z],
      retraso: [veredictoDE(a.retrasoPes, 0.4, 0.2).z, veredictoDE(b.retrasoPes, 0.29, 0.16).z],
      peepi: [veredictoDE(a.peepiPmus, 3.9, 1.8).z, veredictoDE(b.peepiPmus, 3.1, 2.1).z],
    };
    informe('BM-PS condición PS 5 con impulso químico', {
      paco2: [a.paco2, b.paco2],
      retraso: [a.retrasoPes, b.retrasoPes],
      peepi: [a.peepiPmus, b.peepiPmus],
      z,
    });
    for (const x of [...z.paco2, ...z.retraso, ...z.peepi]) expect(Math.abs(x)).toBeLessThanOrEqual(2);
    expect(b.retrasoPes).toBeLessThan(a.retrasoPes);
    expect(b.peepiPmus).toBeLessThan(a.peepiPmus);
  });

  it('BM-PS · H2 (sólo sensibilidad): el sentido se corrige entre 18 y 15/min; con 26/min (Thille 2008) sigue al revés', () => {
    for (const [r, m] of Object.entries(v.h2)) informe(`BM-PS H2 ${r}/min`, { ...resumen(m), s15: subida(m, 15) });
    expect(subida(v.h2[18], 15)).toBeGreaterThan(BAJA);
    expect(subida(v.h2[15], 15)).toBeLessThan(BAJA);
    expect(subida(v.h2[12], 15)).toBeLessThan(BAJA);
    // Añadida tras medir: la frecuencia neural publicada en pacientes con esfuerzos inefectivos (26,5/min, Thille 2008).
    expect(subida(v.h2[26], 15)).toBeGreaterThan(0.35);
  });

  it('BM-PS · H3 descartada: la PEEPi como caída de la Pes difiere < 0,3 cmH₂O y también sube con soporte 15', () => {
    for (const ps of [5, 15] as const) for (const x of base[ps]) expect(Math.abs(x.peepiPes - x.peepiPmus)).toBeLessThan(0.3);
    expect(subida(base, 15, 'peepiPes')).toBeGreaterThan(0.35);
  });

  it('BM-PS · H4 descartada: con PEEP 0 y 6 las cifras son las de PEEP 5 (pulmón lineal sin limitación al flujo)', () => {
    for (const m of Object.values(v.h4))
      for (const ps of [5, 15] as const)
        for (const j of [0, 1] as const) {
          expect(m[ps][j].peepiPmus).toBeCloseTo(base[ps][j].peepiPmus, 6);
          expect(m[ps][j].retrasoPes).toBeCloseTo(base[ps][j].retrasoPes, 6);
          expect(m[ps][j].perdidosMin).toBeCloseTo(base[ps][j].perdidosMin, 6);
        }
  });

  it('BM-PS · H5: alternancia 1:1; los perdidos no disparan porque el retroceso elástico supera la Pmus, no por el disparo', () => {
    const es = base[15][0].esfuerzos;
    const perdidos = es.filter((x) => !x.disparado);
    const cuenta = (l: string): number => perdidos.filter((x) => x.lugar === l).length;
    // El que empieza dentro de la inspiración mecánica no puede disparar por construcción (y lleva el flujo de ella).
    const enEspiracion = perdidos.filter((x) => x.lugar !== 'insp');
    const trasPerdido = es.filter((x) => x.disparado && x.previoDisparado === false).map((x) => x.peepiPmus);
    const trasDisparado = es.filter((x) => x.disparado && x.previoDisparado === true);
    informe('BM-PS H5', {
      perdidos: perdidos.length,
      insp: cuenta('insp'),
      refractario: cuenta('refractario'),
      esp: cuenta('esp'),
      trasPerdido: media(trasPerdido),
      trasDisparado: trasDisparado.length,
      qMaxLmin: Math.max(...enEspiracion.map((x) => x.qMax * 60)),
      netoMin: Math.min(...enEspiracion.map((x) => x.netoMin)),
      retroceso0: enEspiracion.map((x) => x.retroceso0),
      tCiclado: enEspiracion.map((x) => x.tCiclado),
      lugar: enEspiracion.map((x) => x.lugar),
      pmusMax: enEspiracion.map((x) => x.pmusMax),
    });
    // (i) falla como se escribió: 7 de 12 empiezan en plena espiración (0,3–1,8 s tras el ciclado), no ≥ 90 % en la
    // inspiración o el refractario.
    expect(cuenta('esp') / perdidos.length).toBeGreaterThan(0.1);
    // Desviación del protocolo: el criterio de parada escrito antes se cumplió y no se paró. Diagnóstico (añadido tras
    // medir), en los 11 que empiezan en espiración: el flujo no llega al umbral de disparo (2 L/min; máximo +0,9) y en 10
    // el retroceso elástico sobre la Pva supera la Pmus todo el tramo (en el otro el neto llega a −0,19 cmH₂O: retroceso
    // 6,30 frente a una Pmus de 6,44, 1,80 s tras el ciclado). Al empezar el esfuerzo, Pst − Pva es 6,3–11,9 cmH₂O en 10
    // de ellos (2,0 en el que empieza 0,02 s tras el ciclado, con la Pva aún bajando; llega a 10,1 en su pico de Pmus); los
    // 7 de plena espiración empiezan 0,28–1,80 s tras el ciclado. El esfuerzo inefectivo de libro, no un fallo del disparo.
    const umbral = escenario('CC-08').settings.flowTrigger as number;
    expect(enEspiracion).toHaveLength(11);
    for (const x of enEspiracion) expect(x.qMax).toBeLessThan(umbral);
    expect(enEspiracion.filter((x) => x.netoMin > 0).length).toBeGreaterThanOrEqual(enEspiracion.length - 1);
    // (ii): todos los disparados siguen a un perdido (ninguno a otro disparado) y tienen menos PEEPi que con el 40 %.
    expect(trasDisparado).toHaveLength(0);
    expect(media(trasPerdido)).toBeLessThan(base[15][1].peepiPmus - 0.35);
  });

  it('BM-PS · H6 no confirmada: la espiración activa corrige el sentido con 1, 2 y 4 cmH₂O, pero aleja el retraso de VAL-08', () => {
    for (const [a, m] of Object.entries(v.h6)) informe(`BM-PS H6 ${a}`, { ...resumen(m), s5: subida(m, 5), s15: subida(m, 15) });
    for (const m of Object.values(v.h6)) {
      expect(subida(m, 15)).toBeLessThan(BAJA);
      // Ni se pierden menos esfuerzos (12,4 o 10,3/min) ni la inspiración se acorta: la PEEPi del 5 % SUBE (4,7–4,9).
      expect(Math.abs(m[15][0].retrasoPes - RETRASO_PS15_5)).toBeGreaterThan(Math.abs(base[15][0].retrasoPes - RETRASO_PS15_5));
      expect(m[15][0].peepiPmus).toBeGreaterThan(base[15][0].peepiPmus + 1);
    }
  });

  // Con 60 s la subida con Rinsp 5 · 10 cambiaba con cada motor (−0,40 · −0,11, +0,04 · −0,32 y −0,51 · −0,44 con el
  // 0.9.5, 0.9.6 y 0.9.7): era la ventana. Con 480 s, −0,25 y +0,10: ninguna baja lo que pide el criterio.
  it('BM-PS · H7 (sólo sensibilidad): la resistencia inspiratoria no corrige el sentido, pero con Rinsp 5 el retraso cae a 0,88 s', () => {
    for (const [r, m] of Object.entries(v.h7)) informe(`BM-PS H7 Rinsp ${r}`, { ...resumen(m), s5: subida(m, 5), s15: subida(m, 15) });
    for (const r of [5, 10] as const) expect(subida(v.h7[r], 15)).toBeGreaterThan(BAJA);
    expect(Math.abs(v.h7[5][15][0].retrasoPes - RETRASO_PS15_5)).toBeLessThan(0.1);
  });

  it('BM-PS · CC-08: con su soporte (12) y su músculo de hoy (E-148) la PEEPi baja al ciclar antes desde el 10 %; con soporte 15, del 5 al 40 y al 50 % baja', () => {
    // 480 s: con esfuerzos perdidos la media no se asienta antes, y con 60 s la subida del 5 al 10 % no se veía.
    const a = (ps: number, ets: number) => asincronia(epoc(ps, ets, { hoy: true }), 480);
    const ps12 = [0.05, 0.1, 0.15, 0.25, 0.5].map((e) => a(12, e)),
      ps15 = [0.05, 0.25, 0.4, 0.5].map((e) => a(15, e).peepiDin);
    const p12 = ps12.map((x) => x.peepiDin);
    informe('BM-PS CC-08', { ps12: p12, perdidos12: ps12.map((x) => x.sinDisparoMin), ps15 });
    // 4,73 · 5,03 · 4,42 · 3,52 · 2,86. Del 5 al 10 % aún sube (0,30; con el músculo isométrico, 0,61).
    expect(p12[1]! - p12[0]!).toBeLessThan(0.45);
    for (let i = 2; i < p12.length; i++) expect(p12[i]!).toBeLessThan(p12[i - 1]!);
    expect(p12[4]!).toBeLessThan(p12[0]! - 1);
    expect(ps15[2]!).toBeLessThan(ps15[0]!); // 4,07 → 3,63 y 3,30; con el 25 % sube a 4,99: ya no pierde ninguno
    expect(ps15[3]!).toBeLessThan(ps15[0]!);
    // El desarrollo de CC-08 dice «alrededor de uno de cada tres» esfuerzos sin disparo con el 5 %: 7,2 de 22/min (33 %).
    expect(ps12[0]!.sinDisparoMin / 22).toBeGreaterThan(0.28);
    expect(ps12[0]!.sinDisparoMin / 22).toBeLessThan(0.42);
  });

  // Revisión (añadida tras medir; no estaba entre las hipótesis): el sentido también lo deciden la amplitud del esfuerzo
  // y la compliance del paciente, que el resumen tampoco publica. Por eso VAL-09b es indeterminado (U-61), no «fuera».
  it('BM-PS · revisión: con 22/min la PEEPi sube con Pmus × 0,75 y baja con Pmus × 1,25, 1,5 y 2 y con C ÷ 2; con 26/min baja con C ÷ 2 y Pmus × 1,5 y × 2', () => {
    const detalle: Record<string, { perdidos: number; retraso: number }> = {};
    const s15 = (v15: Variante): number => {
      const x = [medir(epoc(15, 0.05, v15), 60, TRAMO_LARGO_S), medir(epoc(15, 0.4, v15), 60, TRAMO_LARGO_S)];
      detalle[JSON.stringify(v15)] = { perdidos: x[0]!.perdidosMin, retraso: x[0]!.retrasoPes };
      return x[1]!.peepiPmus - x[0]!.peepiPmus;
    };
    const r22 = {
      p075: s15({ factorPmus: 0.75 }),
      p125: s15({ factorPmus: 1.25 }),
      p15: s15({ factorPmus: 1.5 }),
      p2: s15({ factorPmus: 2 }),
      p05: s15({ factorPmus: 0.5 }),
      c05: s15({ factorC: 0.5 }),
    };
    const r26 = {
      c05: s15({ ratePerMin: 26, factorC: 0.5 }),
      p15: s15({ ratePerMin: 26, factorPmus: 1.5 }),
      p2: s15({ ratePerMin: 26, factorPmus: 2 }),
    };
    informe('BM-PS revisión 22/min', r22);
    informe('BM-PS revisión 26/min', r26);
    informe('BM-PS revisión, PS 15 y 5 %', detalle);
    expect(r22.p075).toBeGreaterThan(0.35);
    // Con la mitad de esfuerzo no cambia (+0,01); los −0,40 que se publicaron eran de una ventana de 60 s.
    expect(Math.abs(r22.p05)).toBeLessThan(0.35);
    for (const x of [r22.p125, r22.p15, r22.p2, r22.c05, r26.c05, r26.p15, r26.p2]) expect(x).toBeLessThan(BAJA);
  });
});
