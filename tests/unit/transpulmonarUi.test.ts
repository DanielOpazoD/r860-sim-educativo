import { afterEach, describe, expect, it, vi } from 'vitest';
import { BENCH_PATIENT, benchSim } from '../helpers';
import type { Simulator } from '../../src/engine/simulator';
import { appendSamples, pesPlBounds, type Point } from '../../src/render/plots';
import {
  ALL_METRICS,
  DATA_TABLE_GROUPS,
  MODEL_PES_METRICS,
  metricQuality,
  metricStatus,
  metricValue,
  type MetricSpec,
} from '../../src/ui/metricsTable';
import { loadPrefs, PREFS_KEY } from '../../src/ui/prefs';

// PLU · la presión transpulmonar en la interfaz: en la tabla de mediciones, rotulada como del modelo, y en una curva
// Pes/PL apagada por omisión. El monitor (las casillas) no cambia.

const spec = (key: string): MetricSpec => ALL_METRICS.find((m) => m.key === key)!;
function bloqueo(sim: Simulator, kind: 'inspHold' | 'expHold', durationS: number): void {
  const previo = sim.procedures.last[kind];
  sim.command({ type: 'requestHold', kind, durationS });
  for (let i = 0; i < 20_000 && sim.procedures.last[kind] === previo; i++) sim.step();
}

afterEach(() => vi.unstubAllGlobals());

describe('PLU-01 · tabla de mediciones', () => {
  it('un grupo propio rotulado como del modelo, sólo en la tabla', () => {
    const grupo = DATA_TABLE_GROUPS.flat().find((g) => g.keys.includes('plPlat'))!;
    expect(grupo.title).toMatch(/simulada.*modelo/i);
    expect(grupo.keys).toEqual([...MODEL_PES_METRICS]);
    expect(spec('plEe').source).toBe('holdExp');
  });
  it('sin bloqueos pide el suyo; con ellos publica PL,plat, PL,ee y ΔPL con su procedencia «Modelo»', () => {
    const sim = benchSim();
    sim.run(10_000);
    expect(metricStatus(sim.frame(), spec('plEe'))).toMatchObject({ tone: 'off', label: 'Requiere bloqueo esp.', source: 'Modelo' });
    expect(metricStatus(sim.frame(), spec('plPlat'))).toMatchObject({ tone: 'off', label: 'Requiere bloqueo', source: 'Modelo' });
    bloqueo(sim, 'expHold', 3);
    sim.run(2_000);
    bloqueo(sim, 'inspHold', 2);
    const fr = sim.frame();
    for (const k of MODEL_PES_METRICS) {
      expect(metricStatus(fr, spec(k))).toMatchObject({ tone: 'ok', source: 'Modelo' });
      expect(metricQuality(fr, spec(k))).toContain('esofágica simulada');
    }
    // Banco lineal, Crs 50 y la pared del adulto (200): ΔPL = ΔP·0,75 y PL,plat = Pplat·0,75.
    expect(metricValue(fr, spec('deltaPl'))).toBeCloseTo(fr.procedure.last.inspHold!.values.driving!.value! * 0.75, 9);
    expect(metricValue(fr, spec('plPlat'))).toBeCloseTo(fr.procedure.last.inspHold!.values.pplat!.value! * 0.75, 9);
    expect(metricValue(fr, spec('plEe'))).toBeGreaterThan(0);
  });
  it('con una pared fuera del modelo la fila dice por qué no hay número', () => {
    const sim = benchSim({ patient: { ...BENCH_PATIENT, circulation: { chestWallComplianceL: 0.05 } } });
    sim.run(10_000);
    bloqueo(sim, 'inspHold', 2);
    const fr = sim.frame();
    expect(metricValue(fr, spec('plPlat'))).toBeNull();
    expect(metricStatus(fr, spec('plPlat'))).toMatchObject({ tone: 'warn', label: 'No válido', source: 'Modelo' });
    expect(metricQuality(fr, spec('plPlat'))).toContain('pared lineal del modelo');
  });
});

describe('PLU-02 · curva Pes/PL', () => {
  it('la traza recibe Pes y PL del motor, y sin ellas sigue como antes', () => {
    const sim = benchSim();
    sim.run(4_000);
    const f = sim.frame();
    const puntos: Point[] = [];
    appendSamples(puntos, f.samples);
    expect(puntos.at(-1)![6]).toBeCloseTo(f.truth.pes, 4);
    expect(puntos.at(-1)![7]).toBeCloseTo(f.truth.pl, 4);
    const viejos: Point[] = [];
    appendSamples(viejos, { t: [0], paw: [5], flow: [0], vol: [0], pmus: [0], breath: [1] });
    expect(viejos[0]).toHaveLength(6);
  });
  it('escala de 5 en 5 con el cero a la vista', () => {
    expect(pesPlBounds([])).toEqual({ min: -5, max: 20 });
    expect(pesPlBounds([[0, 0, 0, 0, 0, 1, -7.2, 23.1]])).toEqual({ min: -10, max: 25 });
  });
  it('apagada por omisión; la preferencia guardada la recuerda', () => {
    const valores = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => valores.get(k) ?? null,
      setItem: (k: string, v: string) => valores.set(k, v),
      removeItem: (k: string) => valores.delete(k),
    });
    expect(loadPrefs().pesPlCurve).toBeUndefined();
    valores.set(PREFS_KEY, JSON.stringify({ v: 1, pesPlCurve: true }));
    expect(loadPrefs().pesPlCurve).toBe(true);
    valores.set(PREFS_KEY, JSON.stringify({ v: 1, pesPlCurve: 'sí' }));
    expect(loadPrefs().pesPlCurve).toBeUndefined();
  });
});
