import { describe, expect, it } from 'vitest';
import type { ProcedureResult } from '../../src/domain/types';
import { Simulator } from '../../src/engine/simulator';
import { defaultInit, REFERENCE_PROFILE } from '../../src/profiles';
import { colocarMeseta, mesetaAnotada, rotulosMeseta, type GeometriaMeseta, type WaveBreath } from '../../src/render/waves';
import { SCENARIOS } from '../../src/scenarios';

/** Escenario como lo arranca la app (perfil de referencia), con un bloqueo inspiratorio de 3 s pedido a los 8 s. */
function bloqueoEn(id: string, ajustes: Record<string, unknown> = {}): { h: ProcedureResult; breath: WaveBreath | null } {
  const e = SCENARIOS.find((s) => s.id === id)!;
  const base = defaultInit({});
  const sim = new Simulator(
    defaultInit({
      patient: { ...e.patient },
      effort: { ...e.effort },
      sensors: { ...e.sensors },
      settings: { ...base.settings, ...(e.settings ?? {}), ...ajustes },
      initialV: e.initialV ?? 'equilibrium',
    }),
    REFERENCE_PROFILE,
  );
  while (sim.simTimeMs < 8000) sim.step();
  expect(sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 3 }).accepted).toBe(true);
  // Hasta que termine la respiración del bloqueo: su registro trae la Ppico.
  while (
    sim.simTimeMs < 30_000 &&
    !(sim.procedures.last.inspHold && sim.breaths.some((b) => b.breathId === sim.procedures.last.inspHold!.breathId))
  )
    sim.step();
  const h = sim.procedures.last.inspHold!;
  const r = sim.breaths.find((b) => b.breathId === h.breathId) ?? null;
  const breath: WaveBreath | null = r && {
    breathId: r.breathId,
    startSimTimeMs: r.startSimTimeMs,
    endSimTimeMs: r.endSimTimeMs,
    tInspS: r.tInspS,
    ppeak: r.ppeak,
    pplatCycle: r.pplatCycle,
    tauExpS: r.tauExpS ?? null,
    cyclingCause: r.cyclingCause,
  };
  return { h, breath };
}

describe('MES-01 · meseta anotada: los corchetes salen del resultado del bloqueo', () => {
  it('SC-01 con VT 500: R·Q = Ppico − Pplat ≈ 5 y ΔP = Pplat − PEEPe ≈ 10, las cifras del ProcedureResult', () => {
    const { h, breath } = bloqueoEn('SC-01', { vt: 0.5 });
    expect(h.quality).toBe('valid');
    const m = mesetaAnotada(h, breath)!;
    expect(m).not.toBeNull();
    const pplat = h.values.pplat!.value!,
      dp = h.values.driving!.value!;
    // ΔP del bloqueo (Pplat − PEEPe al inicio de esa inspiración, sin PEEPtot medida) y la PEEP que restó.
    expect(h.values.driving!.reason).toMatch(/^Pplat − PEEPe/);
    expect(Math.abs(m.dp - dp)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(m.pplat - m.peep - dp)).toBeLessThanOrEqual(0.05);
    expect(m.peepRotulo).toBe('PEEPe');
    // R·Q = Ppico − Pplat, con la Pplat del resultado y la Ppico de la respiración del bloqueo.
    expect(Math.abs(m.rq - (breath!.ppeak - pplat))).toBeLessThanOrEqual(0.05);
    expect(Math.abs(m.pplat - pplat)).toBeLessThanOrEqual(0.05);
    // Banco: R 10 cmH₂O·s/L × 0,5 L/s y VT 0,5 L / C 0,05 L/cmH₂O.
    expect(m.rq).toBeCloseTo(5, 1);
    expect(m.dp).toBeCloseTo(10, 0);
    expect(m.tFin - m.tOclusion).toBeCloseTo(3, 6);
    expect(rotulosMeseta(m)).toEqual({
      rq: 'R·Q = Ppico − Pplat = 5.0',
      dp: `ΔP = Pplat − PEEP = ${m.dp.toFixed(1)}`,
      peep: `PEEPe ${m.peep.toFixed(1)}`,
    });
  });

  it('nada si la meseta no es válida, si hubo esfuerzo o si la respiración no es la del bloqueo', () => {
    const { h, breath } = bloqueoEn('SC-01');
    expect(mesetaAnotada(null, breath)).toBeNull();
    expect(mesetaAnotada(h, null)).toBeNull();
    expect(mesetaAnotada({ ...h, quality: 'invalid' }, breath)).toBeNull();
    expect(mesetaAnotada({ ...h, passiveMechanicsValid: false }, breath)).toBeNull();
    expect(mesetaAnotada(h, { ...breath!, breathId: 'otra' })).toBeNull();
    expect(
      mesetaAnotada({ ...h, values: { ...h.values, driving: { ...h.values.driving!, quality: 'invalid', value: null } } }, breath),
    ).toBeNull();
    // SC-10: con el esfuerzo del paciente la meseta sale perturbada; no hay descomposición que anotar.
    const conEsfuerzo = bloqueoEn('SC-10');
    expect(conEsfuerzo.h.quality).toBe('invalid');
    expect(mesetaAnotada(conEsfuerzo.h, conEsfuerzo.breath)).toBeNull();
  });
});

describe('MES-02 · regla de colocación de los corchetes', () => {
  // Panel de presión de 608 px: Ppico 20, Pplat 15, PEEP 5 con eje 0–25.
  const yf = (v: number): number => 128 - (v / 25) * 107;
  const g: GeometriaMeseta = {
    xInicio: 230,
    xOclusion: 276,
    xFin: 414,
    yPico: yf(20),
    yPlat: yf(15),
    yPeep: yf(5),
    anchos: { rq: 130, dp: 132, peep: 50 },
    alto: 11,
    x0: 47,
    x1: 599,
    ytop: 21,
    ybottom: 128,
  };
  const pisan = (a: { x0: number; x1: number; y: number }, b: { x0: number; x1: number; y: number }): boolean =>
    a.x0 < b.x1 && a.x1 > b.x0 && Math.abs(a.y - b.y) < 11;

  it('con hueco tras la meseta, los rótulos van a su derecha, sin pisarse ni salirse del panel', () => {
    const c = colocarMeseta(g, []);
    expect(c.choques).toBe(0);
    expect(c.lado).toBe('derecha');
    expect(c.xCorchete).toBeGreaterThan(g.xFin);
    for (const r of [c.rq, c.dp, c.peep]) {
      expect(r.x0).toBeGreaterThanOrEqual(g.x0);
      expect(r.x1).toBeLessThanOrEqual(g.x1);
      expect(r.y - g.alto).toBeGreaterThanOrEqual(g.ytop);
      expect(r.y).toBeLessThanOrEqual(g.ybottom);
    }
    expect(pisan(c.rq, c.dp)).toBe(false);
    expect(pisan(c.dp, c.peep)).toBe(false);
    // Cada rótulo de corchete queda entre los niveles que abarca su corchete.
    expect(c.rq.y).toBeGreaterThan(g.yPico);
    expect(c.rq.y - g.alto).toBeLessThan(g.yPlat);
  });

  it('si ahí ya hay un rótulo («cambio de paciente», una marca de modo), se desplaza o cambia de lado sin pisarlo', () => {
    const libre = colocarMeseta(g, []);
    const ocupado = { x0: libre.rq.x0 - 10, x1: libre.rq.x1 + 10, y: libre.rq.y };
    const c = colocarMeseta(g, [ocupado]);
    expect(c.choques).toBe(0);
    for (const r of [c.rq, c.dp, c.peep]) expect(pisan(r, ocupado)).toBe(false);
  });

  it('sin hueco a la derecha (la meseta acaba en el borde), los rótulos van a la izquierda', () => {
    const c = colocarMeseta({ ...g, xInicio: 330, xOclusion: 376, xFin: 595 }, []);
    expect(c.lado).toBe('izquierda');
    expect(c.choques).toBe(0);
    expect(c.rq.x1).toBeLessThan(595);
  });

  it('con tramos cortos (R·Q de 1 cmH₂O) los dos rótulos se separan una línea', () => {
    const c = colocarMeseta({ ...g, yPico: yf(16) }, []);
    expect(c.dp.y - c.rq.y).toBeGreaterThanOrEqual(g.alto + 2);
  });

  it('no tacha la traza: si la siguiente respiración sube por donde iría un rótulo, busca otro sitio', () => {
    const traza = (x0: number, x1: number): [number, number] | null => (x1 > 470 && x0 < 560 ? [yf(20), yf(5)] : null);
    const c = colocarMeseta(g, [], traza);
    expect(c.choques).toBe(0);
    for (const r of [c.rq, c.dp]) expect(r.x1 <= 470 || r.x0 >= 560).toBe(true);
  });
});
