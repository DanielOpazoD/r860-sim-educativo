import { describe, it } from 'vitest';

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
 * Resultado: pendiente de medir.
 */

describe('BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b)', () => {
  it.todo('mediciones de H1–H7: pendientes (las hipótesis de arriba se fijaron antes de medir)');
});
