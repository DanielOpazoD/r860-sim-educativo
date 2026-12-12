/**
 * BM-IE · impulso químico del EPOC despierto (E-145). Hipótesis y criterios escritos y fijados en un commit ANTES de
 * medir; las cifras se añaden después, en otro commit.
 *
 * Problema (medido en BM-PS, E-144): sin impulso químico, la paciente de CC-08 con soporte 5 llega a una PaCO₂ de
 * 183–190 mmHg (Pmus fija de 7 cmH₂O); los pacientes de Chiumello (2007) tenían 53 ± 19. Con el impulso de CC-11
 * (umbral apneico 6 mmHg bajo la habitual) se arregla el soporte 5, pero con soporte 15 la Pmus cae a 2,6 y se pierden
 * 15,5 esfuerzos/min (H1 de BM-PS): una EPOC despierta no deja de respirar porque su PaCO₂ baje de 60 a 50.
 *
 * Propuesta: respuesta de vigilia en palo de hockey, `chemo: { gapMmHg: 13, minFactor: 1 }`.
 * - Sobre la PaCO₂ habitual (60, `EPOC_GAS`) la amplitud sube 1/13 por mmHg (7,7 %/mmHg): Rialp (Respir Care 2015), 14
 *   EPOC intubados listos para el destete, PaCO₂ 55 ± 9, P0.1 2,85 ± 1,40 cmH₂O y ΔP0.1/ΔPaCO₂ 0,22 (RIC 0,12–0,49)
 *   cmH₂O/mmHg: 0,22/2,85 = 0,077/mmHg (mediana sobre media: P). El RIC da brechas de 5,8 a 24 mmHg.
 * - Bajo la habitual la amplitud no baja (`minFactor` 1): despierto, la hipocapnia no apaga el impulso (Skatrud y
 *   Dempsey 1983, ya citado en CC-11); el palo de hockey de la respiración de vigilia por debajo del umbral de
 *   reclutamiento (Duffin) es P en su forma (piso plano exactamente en la habitual).
 * - Retardo, τ y tope (3) los de DEFAULT_CHEMO.
 *
 * Hipótesis y predicciones (motor con `minFactor`; los mismos instrumentos que BM-PS y VAL-08/09):
 * - HA · CC-08 con su programación (soporte 12, ciclaje 5 %) y con su solución (25 %): la PaCO₂ del modelo queda bajo 60
 *   después del inicio, el factor vale 1 en todos los esfuerzos y la mecánica es idéntica a la de sin impulso (Pmus,
 *   VT, esfuerzos perdidos). La solución del caso aprueba. Con soporte 15 (VAL-08/09, 5 y 40 %) cifras idénticas.
 * - HB · CC-08 con soporte 5 (5 y 40 %): PaCO₂ de equilibrio dentro de 53 ± 2 × 19 (predicción: 65–80 mmHg), factor
 *   bajo el tope de 3. Las cifras de VAL-08/09 con soporte 5 cambian: se recalculan sus z.
 * - HC · CC-06 (soporte 20, 13 y 14): PaCO₂ bajo 60, mecánica idéntica; lo calibrado con Thille 2008 no cambia.
 * - HD (riesgo) · bajar el soporte (6–8) en CC-08 sin tocar el ciclaje: antes lo frenaba el pH (con soporte 6, 7,12).
 *   Predicción: con el impulso el pH de equilibrio pasa de 7,25 con soporte 6 y el caso aprobaría sin entender el
 *   ciclado. Si pasa, hace falta otro freno que diga lo que cuesta: el esfuerzo de la paciente.
 * - Sensibilidad (sin decidir): brecha 6 y 20 en HB.
 *
 * Criterio de parada: si HA falla (la PaCO₂ pasa de 60 con la programación del caso y el impulso cambia su mecánica),
 * se para y se revisa el punto de ajuste antes de seguir. Si HB queda fuera de ±2 DE con la brecha 13, no se cambia la
 * brecha para entrar: se documenta.
 */
import { describe } from 'vitest';

describe.todo('BM-IE · impulso químico del EPOC despierto');
