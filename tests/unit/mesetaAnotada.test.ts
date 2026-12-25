import { describe, expect, it } from 'vitest';
import type { ProcedureResult } from '../../src/domain/types';
import { Simulator } from '../../src/engine/simulator';
import { defaultInit, REFERENCE_PROFILE } from '../../src/profiles';
import { colocarMeseta, mesetaAnotada, rotulosMeseta, type GeometriaMeseta, type LabelBox, type WaveBreath } from '../../src/render/plots';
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
    for (const r of [c.rq!, c.dp!, c.peep!]) {
      expect(r.x0).toBeGreaterThanOrEqual(g.x0);
      expect(r.x1).toBeLessThanOrEqual(g.x1);
      expect(r.y - g.alto).toBeGreaterThanOrEqual(g.ytop);
      expect(r.y).toBeLessThanOrEqual(g.ybottom);
    }
    expect(pisan(c.rq!, c.dp!)).toBe(false);
    expect(pisan(c.dp!, c.peep!)).toBe(false);
    // Cada rótulo de corchete queda entre los niveles que abarca su corchete.
    expect(c.rq!.y).toBeGreaterThan(g.yPico);
    expect(c.rq!.y - g.alto).toBeLessThan(g.yPlat);
  });

  it('si ahí ya hay un rótulo («cambio de paciente», una marca de modo), se desplaza o cambia de lado sin pisarlo', () => {
    const libre = colocarMeseta(g, []).rq!;
    const ocupado = { x0: libre.x0 - 10, x1: libre.x1 + 10, y: libre.y };
    const c = colocarMeseta(g, [ocupado]);
    expect(c.choques).toBe(0);
    for (const r of [c.rq!, c.dp!, c.peep!]) expect(pisan(r, ocupado)).toBe(false);
  });

  it('sin hueco a la derecha (la meseta acaba en el borde), los rótulos van a la izquierda', () => {
    const c = colocarMeseta({ ...g, xInicio: 330, xOclusion: 376, xFin: 595 }, []);
    expect(c.lado).toBe('izquierda');
    expect(c.choques).toBe(0);
    expect(c.rq!.x1).toBeLessThan(595);
  });

  it('en las curvas del teléfono la resta entera no cabe; con la cifra sola, sí', () => {
    // SC-01 a 390 px: 400 × 300 px lógicos, eje 0–30 y la meseta entre 5 y 8 s de 12: la resta entera cruza la traza.
    const y30 = (v: number): number => 86 - (v / 30) * 65;
    const tel = {
      ...g,
      xInicio: 186,
      xOclusion: 213,
      xFin: 294,
      x1: 391,
      ytop: 21,
      ybottom: 88,
      yPico: y30(20),
      yPlat: y30(15),
      yPeep: y30(5),
    };
    const traza = (x0: number, x1: number): [number, number] | null => (x1 > tel.xInicio && x0 < tel.xFin ? [y30(20), y30(10)] : null);
    // «Ppico 20» ya está escrito sobre el pico.
    const ppico = [{ x0: tel.xOclusion + 6, x1: tel.xOclusion + 50, y: y30(20) - 4, texto: 'Ppico 20' }];
    const largos = colocarMeseta(tel, ppico, traza);
    const cortos = colocarMeseta({ ...tel, anchos: { rq: 42, dp: 44, peep: 50 } }, ppico, traza);
    expect(largos.choques).toBeGreaterThanOrEqual(1);
    // La marca de la PEEP no cabe limpia ahí y se calla: la línea de PEEP ya lleva nombre.
    expect(cortos.peep).toBeNull();
    expect(cortos.choques).toBeLessThan(1);
    for (const r of [cortos.rq!, cortos.dp!]) {
      expect(r.x0).toBeGreaterThanOrEqual(tel.x0);
      expect(r.x1).toBeLessThanOrEqual(tel.x1);
    }
    const m = { tInicio: 4, tOclusion: 5, tFin: 8, ppico: 20, pplat: 15, peep: 5, peepRotulo: 'PEEPe', rq: 5, dp: 10 } as const;
    expect(rotulosMeseta(m, true)).toEqual({ rq: 'R·Q 5.0', dp: 'ΔP 10.0', peep: 'PEEPe 5.0' });
  });

  it('medida con el bloqueo espiratorio, la PEEPtot conserva su nombre: es la cifra que se fue a buscar', () => {
    // SC-16 en el teléfono: PEEPtot 9,3 con PEEP 3; la curva cruza por todos los sitios donde iría el rótulo.
    const y30 = (v: number): number => 86 - (v / 30) * 65;
    const tel = { ...g, xInicio: 140, xOclusion: 172, xFin: 268, x1: 391, ybottom: 88, yPico: y30(25), yPlat: y30(18), yPeep: y30(9.3) };
    const anchos = { rq: 42, dp: 44, peep: 64 };
    const traza = (x0: number, x1: number): [number, number] | null => (x1 > 47 && x0 < 391 ? [y30(25), y30(3)] : null);
    const sin = colocarMeseta({ ...tel, anchos }, [], traza),
      con = colocarMeseta({ ...tel, anchos, conPeepTotal: true }, [], traza);
    expect(sin.peep).toBeNull();
    expect(con.peep).not.toBeNull();
    for (const otro of [con.rq!, con.dp!]) expect(pisan(con.peep!, otro)).toBe(false);
  });

  it('cada resta se escribe junto a su corchete: «R·Q», nunca en el tramo de ΔP', () => {
    for (const [pico, plat, peep] of [
      [20, 15, 5],
      [30, 12, 5],
      [16, 14, 5],
      [24, 22, 14],
    ] as const) {
      const geo = { ...g, anchos: { rq: 42, dp: 44, peep: 50 }, yPico: yf(pico), yPlat: yf(plat), yPeep: yf(peep) };
      const c = colocarMeseta(geo, []);
      expect(c.rq!.y - g.alto / 2, `R·Q ${pico}/${plat}`).toBeLessThanOrEqual(geo.yPlat + 2);
      expect(c.dp!.y - g.alto / 2, `ΔP ${plat}/${peep}`).toBeGreaterThanOrEqual(geo.yPlat - 2);
    }
  });

  it('con tramos cortos (R·Q de 1 cmH₂O) los dos rótulos se separan una línea', () => {
    const c = colocarMeseta({ ...g, yPico: yf(16) }, []);
    expect(c.dp!.y - c.rq!.y).toBeGreaterThanOrEqual(g.alto + 2);
  });

  it('no tacha la traza: si la siguiente respiración sube por donde iría un rótulo, busca otro sitio', () => {
    const traza = (x0: number, x1: number): [number, number] | null => (x1 > 470 && x0 < 560 ? [yf(20), yf(5)] : null);
    const c = colocarMeseta(g, [], traza);
    expect(c.choques).toBe(0);
    for (const r of [c.rq!, c.dp!]) expect(r.x1 <= 470 || r.x0 >= 560).toBe(true);
  });

  it('nunca encima de otro rótulo ni de un punto: si no cabe, el corchete queda sin nombre', () => {
    const geo = { ...g, anchos: { rq: 42, dp: 44, peep: 50 } };
    // Un nombre en cada sitio de «R·Q» menos en los de ΔP; y después, en todos.
    const arriba = Array.from({ length: 6 }, (_, k): LabelBox => ({ x0: g.x0, x1: g.x1, y: geo.yPlat - 1 - k * 13 }));
    const c = colocarMeseta(geo, arriba);
    expect(c.rq).toBeNull();
    expect(c.dp).not.toBeNull();
    for (const o of arriba) expect(pisan(c.dp!, o)).toBe(false);
    const todo = Array.from({ length: 12 }, (_, k): LabelBox => ({ x0: g.x0, x1: g.x1, y: g.ybottom - k * 13 }));
    const lleno = colocarMeseta({ ...geo, conPeepTotal: true }, todo);
    expect([lleno.rq, lleno.dp, lleno.peep]).toEqual([null, null, null]);
    // Los puntos de Ppico y Pplat, justo donde iría «R·Q» (CC-09 a 24 s: la caja los borraba).
    const libre = colocarMeseta(geo, []).rq!;
    const punto: LabelBox = { x0: libre.x0 + 9, x1: libre.x0 + 11, y: libre.y - 1, alto: 6 };
    const movido = colocarMeseta(geo, [punto]).rq!;
    expect(movido.x0 < punto.x1 && movido.x1 > punto.x0 && movido.y - g.alto < punto.y && movido.y > punto.y - 6).toBe(false);
  });

  it('con la Ppico junto al techo o la PEEP junto al suelo, los nombres se arriman al borde del panel (SC-P)', () => {
    const geo = { ...g, anchos: { rq: 42, dp: 44, peep: 50 }, yPico: g.ytop + 2, yPlat: g.ytop + 9, yPeep: g.ybottom - 2 };
    const c = colocarMeseta({ ...geo, conPeepTotal: true }, []);
    expect(c.rq && c.dp && c.peep).toBeTruthy();
    for (const r of [c.rq!, c.dp!, c.peep!]) {
      expect(r.y - g.alto).toBeGreaterThanOrEqual(g.ytop);
      expect(r.y).toBeLessThanOrEqual(g.ybottom);
    }
    expect(c.rq!.y).toBeLessThan(c.dp!.y);
    expect(c.dp!.y).toBeLessThan(c.peep!.y);
    // Arrimada al suelo, bajo su nivel: por encima quedaría dentro del tramo de la ΔP.
    expect(c.peep!.y).toBe(g.ybottom - 1);
  });

  /** Texto escrito, línea tras línea, en todo un rectángulo. */
  const llena = (x0: number, x1: number, de: number, a: number): LabelBox[] =>
    Array.from({ length: Math.floor((a - de) / 11) + 1 }, (_, k) => ({ x0, x1, y: de + k * 11 }));
  it('antes que pasar por encima de un nombre, los corchetes se quedan sin alguno de los suyos (SC-25 con 24 s)', () => {
    // A la derecha de la primera columna no cabe «R·Q»; con la segunda cabría, tachando «Pplat 22».
    const geo = { ...g, xInicio: g.x0 + 10, x1: g.xFin + 55, yPico: g.ytop + 10, yPlat: g.ytop + 19, anchos: { rq: 42, dp: 44, peep: 50 } };
    const pplat: LabelBox = { x0: g.xFin - 37, x1: g.xFin + 1, y: geo.yPlat - 4 };
    // Y a la izquierda, junto al inicio, tampoco hay sitio.
    const c = colocarMeseta(geo, [pplat, ...llena(g.x0, g.x0 + 70, g.ytop + 11, g.ybottom)]);
    expect(c.xCorchete).toBe(g.xFin + 6);
    expect(c.rq).toBeNull();
  });

  it('si a un lado de la columna no cabe, el rótulo va al otro', () => {
    // La respiración empieza junto al borde del panel: la tercera columna no cuenta.
    const geo = { ...g, xInicio: g.x0 + 10, anchos: { rq: 42, dp: 44, peep: 50 } };
    // Escrito todo lo que hay a la derecha de la meseta por debajo de la Pplat y, sobre la meseta, todo lo que hay por encima.
    const c = colocarMeseta(geo, [
      ...llena(g.xFin + 45, g.x1, g.yPlat + 12, g.ybottom),
      ...llena(g.xFin - 60, g.xFin - 8, g.ytop, g.yPlat + 2),
    ]);
    expect(c.rq!.x0).toBeGreaterThan(c.xCorchete);
    expect(c.dp!.x1).toBeLessThan(c.xCorchete);
  });

  it('un punto en la columna no la descarta: el de PEEPtot está en el nivel donde acaba (SC-01 a 24 s)', () => {
    const geo = { ...g, anchos: { rq: 42, dp: 44, peep: 50 } };
    const c = colocarMeseta(geo, [{ x0: g.xFin + 5, x1: g.xFin + 7, y: g.yPeep + 3, alto: 6 }]);
    expect(c.xCorchete).toBe(g.xFin + 6);
    expect(c.rq && c.dp).toBeTruthy();
  });
});
