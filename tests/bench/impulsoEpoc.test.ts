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
 *
 * RESULTADO (medido después de fijar lo de arriba): HA falla y se aplicó el criterio de parada. No se adopta.
 * - Con un prototipo del piso (`minFactor`; descartado, no está en el repositorio), CC-08 con su
 *   programación (soporte 12, 5 %) tiene la PaCO₂ en 65–71, sobre la habitual (60): su estado de partida ya es una
 *   hipercapnia aguda, y el impulso sube la Pmus a ≈ 9 y disparan todos los esfuerzos. Recalibrar la amplitud (3,8 a
 *   4,5 cmH₂O a la habitual) conserva los perdidos con soporte 12 (11 de 22 disparados con 3,8) pero deja con soporte
 *   15 una Pmus de 3,8 y 7 de 22 disparados con el 5 %: cambia VAL-08 y VAL-09. HC y HB se cumplían (CC-06 idéntico;
 *   soporte 5: 71–72 mmHg). HD se confirmó: con soporte 8 disparan todos con pH ≈ 7,28.
 * - Las pruebas de abajo lo reproducen con el motor de hoy (`chemo` de E-140 con brecha 13, sin piso: sobre la
 *   habitual es lo mismo). Decisión del usuario (13-12-2026): se registra (E-145, U-62) y no se toca el caso.
 * - La CC-08 de este banco es la de entonces (`cc08AntesE149`: soporte 12, tejido sano).
 */
import { describe, expect, it } from 'vitest';
import { gasParams } from '../../src/engine/gasExchange';
import { cc08AntesE149, escenario, simular, tiNeural, type Condiciones } from '../validacion/banco';

/** CC-06 o CC-08 con otro soporte (y ciclaje), con o sin impulso químico de brecha 13 (Rialp 2015). */
function caso(id: 'CC-06' | 'CC-08', ps: number, ets: number | null, impulso: boolean): Condiciones {
  const e = id === 'CC-08' ? cc08AntesE149() : escenario(id);
  const effort = { ...e.effort, ...(impulso ? { chemo: { gapMmHg: 13 } } : {}) };
  return { patient: e.patient, effort, settings: { ...e.settings, psupport: ps, ...(ets !== null ? { expTriggerPct: ets } : {}) } };
}

/** 300 s para equilibrar y el minuto siguiente: PaCO₂, pH de equilibrio, factor del impulso, disparos y Ti medio. */
function medir(c: Condiciones) {
  const sim = simular(c);
  let fMin = Number.POSITIVE_INFINITY,
    fMax = 0;
  for (let t = 1; t <= 300; t++) {
    sim.run(1000);
    if (t > 30) {
      fMin = Math.min(fMin, sim.effort.chemoFactor);
      fMax = Math.max(fMax, sim.effort.chemoFactor);
    }
  }
  const n0 = sim.breaths.length;
  sim.run(60_000);
  const resp = sim.breaths.slice(n0);
  const st = sim.gas.state(sim.simTimeMs / 1000, gasParams(c.patient.gas));
  return {
    paco2: sim.gas.paco2,
    ph: st.phTarget ?? Number.NaN,
    fMin,
    fMax,
    disparos: resp.filter((b) => b.type === 'spontaneous').length,
    todas: resp.length,
    ti: resp.reduce((a, b) => a + b.tInspS, 0) / resp.length,
  };
}

const TI_CC08 = tiNeural(cc08AntesE149().effort);

describe('BM-IE · impulso químico del EPOC despierto (E-145, U-62)', () => {
  it('soporte 5: sin impulso la PaCO₂ pasa de 170; con brecha 13 queda en ±1 DE de Chiumello (53 ± 19)', () => {
    const sin = medir(caso('CC-08', 5, 0.05, false));
    const con = medir(caso('CC-08', 5, 0.05, true));
    expect(sin.paco2).toBeGreaterThan(170); // 179,0
    expect(con.paco2).toBeGreaterThan(62); // 70,2
    expect(con.paco2).toBeLessThan(72);
    expect(con.fMax).toBeLessThan(3); // 2,04: bajo el tope
  }, 60_000);

  it('HA falla: con impulso, CC-08 con su programación ya cumple los criterios del caso sin tocar el ciclaje', () => {
    const sin = medir(caso('CC-08', 12, 0.05, false));
    const con = medir(caso('CC-08', 12, 0.05, true));
    // Sin impulso: 15 de 22 disparados, Ti 1,60 s (0,80 de más) y PaCO₂ 70,2, sobre la habitual (60).
    expect(sin.disparos).toBeLessThanOrEqual(16);
    expect(sin.ti - TI_CC08).toBeGreaterThan(0.6);
    expect(sin.paco2).toBeGreaterThan(65);
    // Con impulso: Pmus × 1,12–1,39, disparan los 22, Ti 1,02 s (0,22 de más, bajo el 0,3 del caso), pH 7,40.
    expect(con.fMin).toBeGreaterThan(1.05);
    expect(con.disparos).toBe(22);
    expect(con.ti - TI_CC08).toBeLessThan(0.3);
    expect(con.ph).toBeGreaterThanOrEqual(7.25);
  }, 60_000);

  it('HD: con impulso, bajar el soporte a 8 también aprobaría (disparan todos con pH ≥ 7,25); sin él, el pH lo frena', () => {
    const sin = medir(caso('CC-08', 8, 0.05, false));
    const con = medir(caso('CC-08', 8, 0.05, true));
    expect(sin.ph).toBeLessThan(7.25); // 7,20, PaCO₂ 102
    expect(con.disparos).toBe(22);
    expect(con.ti - TI_CC08).toBeLessThan(0.3); // 0,79 s
    expect(con.ph).toBeGreaterThanOrEqual(7.25); // 7,33, PaCO₂ 65,5
  }, 60_000);

  it('sin piso de vigilia: con soporte 20, CC-06 baja la Pmus y pierde más esfuerzos que el calibrado con Thille', () => {
    const sin = medir(caso('CC-06', 20, null, false));
    const con = medir(caso('CC-06', 20, null, true));
    expect(sin.disparos).toBe(16); // de 26
    expect(con.fMin).toBeLessThan(0.6); // 0,44 con la PaCO₂ en ≈ 39–52
    expect(con.disparos).toBeLessThanOrEqual(12); // 10
  }, 60_000);
});
