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
 * - La CC-08 de esa parte del banco es la de entonces (`cc08AntesE149`: soporte 12, tejido sano).
 *
 * SEGUNDA VUELTA (23-12-2026, E-150): se adopta en CC-08. La causa de que HA fallara era el paciente de entonces, que ya
 * partía con la PaCO₂ sobre la habitual; el de E-149 parte con soporte 18 y ≈ 55 mmHg. Aquí las cifras se vieron con un
 * prototipo antes de escribir las pruebas: no hubo un commit previo con las predicciones, así que las de arriba (HA a
 * HD), escritas diez días antes, son las que cuentan como fijadas de antemano.
 * - HA se cumple: con su programación y con su solución el factor es 1 y la mecánica es la de sin impulso.
 * - HB se cumple: con soporte 5, 75 mmHg (296 sin impulso), z +1,2, dentro de la predicción (65–80) y bajo el tope.
 * - HC se cumple en lo calibrado con Thille (soporte 20, 14 y 13 idénticos), pero CC-06 no lo adopta: con soporte 6 y 8
 *   el esfuerzo se pasa de largo y el VT medio aprueba durante ≈ 40 s sin que ese soporte baste (U-62).
 * - HD se confirma: con el 5 % y soporte 14 o 15 el criterio de antes (pH de equilibrio) aprobaba 4 de cada 10 segundos.
 *   El freno no es una cifra de esfuerzo, como se propuso, sino el pH de la sangre durante todo el último minuto: en régimen
 *   estable la paciente sólo hace más fuerza con la PaCO₂ sobre 60, que es un pH bajo 7,35. La primera versión pedía el pH
 *   del instante, y la revisión la tumbó: tras bajar el soporte y volver a subirlo la sangre se normaliza antes que el
 *   esfuerzo, y el caso aprobaba sin tocar el ciclaje, hasta con el soporte del inicio.
 * - Sensibilidad a la pendiente: con brecha 8 (la de Tardif 1993, C40) y 20 la lección es la misma.
 *
 * TERCERA VUELTA (23-12-2026, E-151): CC-06 también lo adopta. Lo que lo impedía era el VT, que aprobaba mientras el esfuerzo
 * se pasa de largo; el freno es el de CC-08, un minuto sin acidemia en la sangre, sin el pH de equilibrio: con la solución
 * ése baja de 7,35 unos segundos por el ruido de tres respiraciones, y aquí el VT corto ya frena el principio.
 */
import { describe, expect, it } from 'vitest';
import { gasParams } from '../../src/engine/gasExchange';
import { findScenario } from '../../src/scenarios';
import { evaluateCase, type CaseContext } from '../../src/ui/caseEvaluation';
import { updateLessonFlags } from '../../src/ui/lesson';
import { cc08AntesE149, escenario, simular, tiNeural, type Condiciones } from '../validacion/banco';

/** CC-06 o CC-08 con otro soporte (y ciclaje), con o sin impulso químico de brecha 13 (Rialp 2015), sin piso de vigilia. */
function caso(id: 'CC-06' | 'CC-08', ps: number, ets: number | null, impulso: boolean): Condiciones {
  const e = id === 'CC-08' ? cc08AntesE149() : escenario(id);
  const effort = { ...e.effort, chemo: impulso ? { gapMmHg: 13 } : undefined };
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
  });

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
  });

  it('HD: con impulso, bajar el soporte a 8 también aprobaría (disparan todos con pH ≥ 7,25); sin él, el pH lo frena', () => {
    const sin = medir(caso('CC-08', 8, 0.05, false));
    const con = medir(caso('CC-08', 8, 0.05, true));
    expect(sin.ph).toBeLessThan(7.25); // 7,20, PaCO₂ 102
    expect(con.disparos).toBe(22);
    expect(con.ti - TI_CC08).toBeLessThan(0.3); // 0,79 s
    expect(con.ph).toBeGreaterThanOrEqual(7.25); // 7,33, PaCO₂ 65,5
  });

  it('sin piso de vigilia: con soporte 20, CC-06 baja la Pmus y pierde más esfuerzos que el calibrado con Thille', () => {
    const sin = medir(caso('CC-06', 20, null, false));
    const con = medir(caso('CC-06', 20, null, true));
    expect(sin.disparos).toBe(16); // de 26
    expect(con.fMin).toBeLessThan(0.6); // 0,44 con la PaCO₂ en ≈ 39–52
    expect(con.disparos).toBeLessThanOrEqual(12); // 10
  });
});

describe('BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150)', () => {
  const hoy = escenario('CC-08');
  const con = (ps: number, ets: number, gapMmHg = 13): Condiciones => ({
    patient: hoy.patient,
    effort: { ...hoy.effort, chemo: { ...hoy.effort.chemo, gapMmHg } },
    settings: { ...hoy.settings, psupport: ps, expTriggerPct: ets },
  });
  const sinImpulso = (ps: number, ets: number): Condiciones => ({ ...con(ps, ets), effort: { ...hoy.effort, chemo: undefined } });
  /**
   * Segundos en que aprueba, de 60 a 480 tras el ajuste, con el criterio de hoy, con sólo el pH de equilibrio (el de
   * antes en CC-08) y sin mirar el pH (el de antes en CC-06). `previo` es un soporte que se deja 90 s antes de ese ajuste; `inicioS`, lo que se espera antes de tocar
   * nada, y `hastaS`, el último segundo que se mira.
   */
  function aprueba(
    id: 'CC-06' | 'CC-08',
    c: Condiciones,
    cambio: Record<string, number>,
    previo?: number,
    inicioS = 30,
    hastaS = 480,
  ): { hoy: number; antes: number; sinPh: number } {
    const clinico = findScenario(id)!.clinical!;
    const sim = simular(c);
    const flags: Record<string, unknown> = {};
    const segundos = (n: number): void => {
      for (let k = 0; k < n; k++) {
        sim.run(1000);
        updateLessonFlags(sim.frame(), flags);
      }
    };
    segundos(inicioS);
    if (previo !== undefined) {
      sim.command({ type: 'confirmSettings', changes: { psupport: previo } });
      segundos(90);
    }
    sim.command({ type: 'confirmSettings', changes: cambio });
    const t0 = sim.simTimeMs;
    const r = { hoy: 0, antes: 0, sinPh: 0 };
    segundos(59);
    for (let k = 60; k <= hastaS; k++) {
      segundos(1);
      const frame = sim.frame();
      const ctx: CaseContext = { frame, scenarioId: id, lessonStartMs: 0, patientChangeMs: -1, settingsChangeMs: t0, flags };
      const e = evaluateCase(clinico, ctx, clinico.options!.find((o) => o.correct)!.id);
      if (e.passed) r.hoy++;
      if (e.criteria.every((x) => x.ok || x.id === 'ph')) {
        r.sinPh++;
        if ((frame.truth.gas!.phTarget ?? 0) >= 7.35) r.antes++;
      }
    }
    return r;
  }

  it('el impulso del caso es el propuesto: brecha 13 y piso 1', () => expect(hoy.effort.chemo).toEqual({ gapMmHg: 13, minFactor: 1 }));

  it('HA · con su programación y con su solución el factor es 1 y la mecánica es la del esfuerzo fijo', () => {
    for (const ets of [0.05, 0.25]) {
      const a = medir(con(18, ets)),
        b = medir(sinImpulso(18, ets));
      expect(a.fMin).toBe(1);
      expect(a.fMax).toBe(1);
      expect(a.paco2).toBeLessThan(60);
      expect(a.disparos).toBe(b.disparos);
      expect(a.ti).toBeCloseTo(b.ti, 6);
      expect(a.paco2).toBeCloseTo(b.paco2, 6);
    }
  });

  it('HB · con soporte 5 la PaCO₂ queda en 65–80 mmHg (sin impulso, sobre 250), bajo el tope del impulso', () => {
    const x = medir(con(5, 0.05));
    expect(x.paco2).toBeGreaterThan(65);
    expect(x.paco2).toBeLessThan(80);
    expect(x.fMax).toBeLessThan(3);
    expect(medir(sinImpulso(5, 0.05)).paco2).toBeGreaterThan(250);
  });

  // Con la brecha del caso, todos los soportes; con las otras dos, el 15, que es el que más se acerca.
  for (const [gap, bajar, volver] of [
    [13, [12, 14, 15, 16], [14, 15, 16, 18]],
    [8, [15], [15]],
    [20, [15], [15]],
  ] as const)
    it(`HD · brecha ${gap}: con el 5 %, ni bajar el soporte ni bajarlo y volver a subirlo resuelve el caso (≤ 5 % del tiempo)`, () => {
      for (const ps of bajar) {
        const r = aprueba('CC-08', con(18, 0.05, gap), { psupport: ps });
        expect(r.hoy, `soporte ${ps}`).toBeLessThanOrEqual(21);
        // Con el criterio de antes, soporte 14 y 15 aprobaban 164 y 155 de 421 segundos.
        if (gap === 13 && (ps === 14 || ps === 15)) expect(r.antes, `soporte ${ps}`).toBeGreaterThan(120);
      }
      for (const ps of volver)
        expect(aprueba('CC-08', con(18, 0.05, gap), { psupport: ps }, 5).hoy, `5 y luego ${ps}`).toBeLessThanOrEqual(21);
      expect(aprueba('CC-08', con(18, 0.05, gap), { expTriggerPct: 0.25 }).hoy).toBe(421);
      // Tras un rato con poco soporte, la solución aprueba en cuanto la sangre lleva un minuto bien.
      if (gap === 13) expect(aprueba('CC-08', con(18, 0.05, gap), { psupport: 18, expTriggerPct: 0.25 }, 5).hoy).toBeGreaterThan(350);
    });

  it('HD · el instante en que se ajusta no abre el atajo: soporte 14 y 15 con el 5 %, desde ocho momentos, no aprueba al comprobar (60 a 150 s)', () => {
    for (const ps of [14, 15])
      for (let inicioS = 20; inicioS < 60; inicioS += 5)
        expect(
          aprueba('CC-08', con(18, 0.05), { psupport: ps }, undefined, inicioS, 150).hoy,
          `soporte ${ps} a los ${inicioS} s`,
        ).toBeLessThanOrEqual(5);
  });

  const e06 = escenario('CC-06');
  const cc06 = (ps: number, gapMmHg: number | null = 13): Condiciones => ({
    patient: e06.patient,
    effort: { ...e06.effort, chemo: gapMmHg === null ? undefined : { ...e06.effort.chemo, gapMmHg } },
    settings: { ...e06.settings, psupport: ps },
  });

  it('HC · CC-06 lleva el mismo impulso, y con soporte 20, 14 y 13 (lo calibrado con Thille) es el paciente de antes', () => {
    expect(e06.effort.chemo).toEqual({ gapMmHg: 13, minFactor: 1 });
    const desde20 = (ps: number, gap: number | null) => {
      const sim = simular(cc06(20, gap));
      sim.run(30_000);
      if (ps !== 20) sim.command({ type: 'confirmSettings', changes: { psupport: ps } });
      sim.run(300_000);
      return { paco2: sim.gas.paco2, respiraciones: sim.breaths };
    };
    for (const ps of [20, 14, 13]) expect(desde20(ps, 13), `soporte ${ps}`).toEqual(desde20(ps, null));
  });

  it('HC · CC-06 con soporte 8: la PaCO₂ queda en 62–72 mmHg (sin impulso, sobre 95) y él hace más fuerza', () => {
    const x = medir(cc06(8));
    expect(x.paco2).toBeGreaterThan(62);
    expect(x.paco2).toBeLessThan(72);
    expect(x.fMax).toBeGreaterThan(1.3);
    expect(x.fMax).toBeLessThan(3);
    expect(medir(cc06(8, null)).paco2).toBeGreaterThan(95);
  });

  for (const [gap, bajar] of [
    [13, [5, 6, 8, 10, 11, 12]],
    [8, [6, 8]],
  ] as const)
    it(`HD · CC-06, brecha ${gap}: bajar de más el soporte no lo resuelve en ningún segundo; 14 y 15, en todos`, () => {
      for (const ps of bajar) expect(aprueba('CC-06', cc06(20, gap), { psupport: ps }).hoy, `soporte ${ps}`).toBe(0);
      for (const ps of [14, 15]) expect(aprueba('CC-06', cc06(20, gap), { psupport: ps }).hoy, `soporte ${ps}`).toBe(421);
    });

  it('HD · CC-06: sin mirar el pH, el VT aprobaba con soporte 5, 6 y 8 mientras el esfuerzo se pasa de largo', () => {
    for (const ps of [5, 6, 8]) expect(aprueba('CC-06', cc06(20), { psupport: ps }).sinPh, `soporte ${ps}`).toBeGreaterThan(20); // 48, 44 y 39
  });

  it('HD · CC-06: bajar a 5 y volver a subir no abre el atajo (≤ 5 % del tiempo), y la solución aprueba en cuanto la sangre lleva un minuto bien', () => {
    for (const ps of [8, 10, 12, 18, 20])
      expect(aprueba('CC-06', cc06(20), { psupport: ps }, 5).hoy, `5 y luego ${ps}`).toBeLessThanOrEqual(21); // 9 con 12
    expect(aprueba('CC-06', cc06(20), { psupport: 14 }, 5).hoy).toBeGreaterThan(350); // 378
  });
});
