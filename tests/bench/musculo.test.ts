import { describe, expect, it } from 'vitest';
import type { EffortParams, PatientParams } from '../../src/domain/types';
import { EffortGenerator, MUSCULO } from '../../src/engine/effort';
import { informe, registrar, simular } from '../validacion/banco';

/**
 * BM-MU · el músculo pierde fuerza al acortarse (E-148; cierra U-56).
 *
 * Bertoni 2019 (C20, texto completo): en 16 pacientes en ventilación asistida (52 registros diarios), la Pmus media de las
 * respiraciones sin ocluir es 0,74 (IC 95 % 0,69–0,78) de la caída de la Pva con la vía ocluida (k1 = Pmus/ΔPocc) y la
 * oscilación de la Pes, 0,66 (0,61–0,70) (k2 = ΔPes/ΔPocc). El motor daba 1,00 y 0,90. La forma de
 * la ley es de Younes y Riddle 1981 (C37); `flujoLps` y `porLitro` se ajustaron a k1 con el paciente de abajo, así que k1
 * es una calibración y no una validación. k2 no se ajustó, pero no es independiente: comparte la Pmus.
 *
 * El paciente (P): C 40, R 12, Ti neural 0,9 s a 24/min, soporte 5 y un esfuerzo alto, ΔPocc 21,6. k1 depende de la
 * mecánica, del esfuerzo y del soporte: de 0,66 a 0,80 en los siete de abajo.
 */
const pulmon = (cMl: number, r: number): PatientParams => ({ crs: cMl / 1000, rInsp: r, rExp: r, r2: 0, p0: 0 });
const esfuerzo = (amplitude: number, extra: Partial<EffortParams> = {}): EffortParams => ({
  enabled: true,
  amplitude,
  ratePerMin: 24,
  tiS: 0.9,
  phaseS: 0.3,
  shape: 'riseRelax',
  ...extra,
});

function factores(cMl: number, r: number, pocc: number, ps: number, extra: Partial<EffortParams> = {}): { k1: number; k2: number } {
  const sim = simular({
    patient: pulmon(cMl, r),
    effort: esfuerzo(pocc, extra),
    settings: { mode: 'CPAP_PS', psupport: ps, peep: 8, flowTrigger: 2 / 60, expTriggerPct: 0.25, minRate: 'off', pmax: 60 },
  });
  sim.run(20_000);
  const t = registrar(sim, 24_000);
  return { k1: Math.max(...t.pmus) / pocc, k2: (Math.max(...t.pes) - Math.min(...t.pes)) / pocc };
}

describe('BM-MU · fuerza-velocidad y longitud-tensión del músculo inspiratorio (E-148)', () => {
  it('BM-MU · un paciente como los de Bertoni 2019: Pmus/ΔPocc en 0,69–0,78 y ΔPes/ΔPocc en 0,61–0,70', () => {
    const m = factores(40, 12, 21.6, 5);
    informe('BM-MU Bertoni', m);
    expect(m.k1).toBeGreaterThan(0.69);
    expect(m.k1).toBeLessThan(0.78);
    expect(m.k2).toBeGreaterThan(0.61);
    expect(m.k2).toBeLessThan(0.7);
  });

  it('BM-MU · isométrico (un pulmón de banco): la Pmus es la programada, como hasta el motor 0.9.7', () => {
    const m = factores(40, 12, 21.6, 5, { isometrico: true });
    expect(m.k1).toBeCloseTo(1, 3);
    expect(m.k2).toBeGreaterThan(0.85);
  });

  it('BM-MU · otra mecánica, otro esfuerzo y más soporte: k1 entre 0,60 y 0,85, y baja con el flujo y con el esfuerzo', () => {
    const c = { corto: factores(25, 14, 21.6, 5), amplio: factores(60, 8, 21.6, 5), suave: factores(40, 12, 13.5, 5) };
    const f = { fuerte: factores(40, 12, 30, 5), soporte: factores(40, 12, 21.6, 10), debil: factores(40, 12, 8, 10) };
    informe('BM-MU rango', { ...c, ...f });
    for (const x of [...Object.values(c), ...Object.values(f)]) {
      expect(x.k1).toBeGreaterThan(0.6);
      expect(x.k1).toBeLessThan(0.85);
    }
    expect(c.amplio.k1).toBeLessThan(c.corto.k1);
    expect(f.fuerte.k1).toBeLessThan(c.suave.k1);
  });

  /** Fracción de la presión isométrica tras inspirar `litros` a flujo constante (L/s), con el pulso en su meseta. */
  function fraccion(flujo: number, litros: number): number {
    const g = new EffortGenerator(esfuerzo(10, { tiS: 4, ratePerMin: 6, phaseS: 0 }), 1);
    const dt = 0.004;
    let v = 0,
      t = 0;
    g.muscleStep(dt, 0, 0);
    while (t < 3.9 - dt) {
      t += dt;
      if (t > 3.9 - litros / flujo) v += flujo * dt;
      g.muscleStep(dt, t, v);
    }
    return g.pmusAt(t) / g.pmusOcluidaAt(t);
  }
  it('BM-MU · la ley: hipérbola de Hill en el flujo, recta en el volumen', () => {
    for (const [q, l] of [
      [0.5, 0.5],
      [1, 0.5],
      [1, 1],
    ] as const) {
      const hill = (MUSCULO.flujoLps - MUSCULO.hill * q) / (MUSCULO.flujoLps + q);
      expect(fraccion(q, l), `${q} L/s, ${l} L`).toBeCloseTo(hill * (1 - MUSCULO.porLitro * l), 2);
    }
  });

  it('BM-MU · con la vía ocluida conserva toda la fuerza (P0.1 y ΔPocc no cambian) y espirando no la gana', () => {
    const g = new EffortGenerator(esfuerzo(10), 1);
    for (let t = 0; t < 2; t += 0.004) {
      g.muscleStep(0.004, t, 0.5);
      expect(g.pmusAt(t)).toBe(g.pmusOcluidaAt(t));
    }
    const e = new EffortGenerator(esfuerzo(10), 1);
    for (let t = 0; t < 1; t += 0.004) {
      e.muscleStep(0.004, t, 0.5 - 0.4 * t);
      expect(e.pmusAt(t)).toBeLessThanOrEqual(e.pmusOcluidaAt(t));
    }
  });

  it('BM-MU · un subpaso de duración 0 y un volumen impuesto no son flujo: ni devuelven ni quitan fuerza de golpe', () => {
    const g = new EffortGenerator(esfuerzo(10, { tiS: 4, ratePerMin: 6, phaseS: 0 }), 1);
    let t = 0;
    for (; t < 1; t += 0.004) g.muscleStep(0.004, t, 0.5 * t);
    const antes = g.pmusAt(t);
    expect(antes).toBeLessThan(0.85 * g.pmusOcluidaAt(t));
    g.muscleStep(0, t, 0.5 * t);
    expect(g.pmusAt(t)).toBe(antes);
    // Un ensayo fija el pulmón 0,5 L más arriba: contado como flujo, serían 125 L/s y el músculo se quedaría sin fuerza.
    g.volumenImpuesto(1);
    g.muscleStep(0.004, t, 1);
    expect(g.pmusAt(t)).toBeCloseTo(g.pmusOcluidaAt(t), 6);
  });

  it('BM-MU · en VC, al tocar Plimit con esfuerzo, el flujo no da un pico de una muestra', () => {
    for (const plimit of [15, 18]) {
      const sim = simular({
        patient: pulmon(50, 10),
        effort: esfuerzo(8, { ratePerMin: 18 }),
        settings: { mode: 'AC_VC', vt: 0.6, rr: 15, ie: 0.5, peep: 5, plimit, pmax: 50, assistControl: true, flowTrigger: 2 / 60 },
      });
      // Pico aislado: la primera muestra limitada por encima de la última a flujo fijo y de la siguiente.
      const ultimas: { fase: string; q: number }[] = [];
      let pico = 0,
        entradas = 0;
      while (sim.simTimeMs < 60_000) {
        sim.step();
        ultimas.push({ fase: sim.controller.phase, q: sim.controller.q * 60 });
        const [a, b, c] = ultimas.slice(-3);
        if (a?.fase !== 'inspFlow' || b?.fase !== 'inspLimited' || !c) continue;
        entradas++;
        pico = Math.max(pico, b.q - Math.max(a.q, c.q));
      }
      expect(entradas).toBeGreaterThan(5);
      expect(pico, `Plimit ${plimit}`).toBeLessThan(0.1); // L/min; con el fallo, 0,7 y 1,5
    }
  });

  it('BM-MU · la espiración activa (Pmus negativa) no cambia con el flujo', () => {
    const g = new EffortGenerator(esfuerzo(8, { expAmplitude: 3 }), 1);
    let minimo = 0;
    for (let t = 0; t < 2.5; t += 0.004) {
      g.muscleStep(0.004, t, 0.4 * Math.max(0, Math.sin(2 * t)));
      const p = g.pmusOcluidaAt(t);
      minimo = Math.min(minimo, p);
      if (p < 0) expect(g.pmusAt(t)).toBe(p);
    }
    expect(minimo).toBeLessThan(-2);
  });
});
