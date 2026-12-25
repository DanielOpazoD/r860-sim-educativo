import { describe, expect, it } from 'vitest';
import { Simulator, type EngineFrame } from '../../src/engine/simulator';
import { defaultInit, REFERENCE_PROFILE } from '../../src/profiles';
import {
  appendSamples,
  cursorMeasurements,
  cursorTimeAt,
  cyclePoints,
  drawWave,
  expandBounds,
  getBounds,
  elegirSitio,
  pisaHueco,
  cajaVelo,
  nearestSample,
  referenceShift,
  repartirPresiones,
  signalExtent,
  stableBounds,
  sweepCut,
  timeAxisLabels,
  traceSpan,
  visiblePoints,
  waveformFeatures,
  waveMarkers,
  type Bounds,
  type LabelBox,
  type Point,
  type SampleBuffers,
  type ScaleState,
  type WaveBreath,
  type WaveMarker,
} from '../../src/render/plots';
import type { WaveOptions } from '../../src/render/waves';
import { formatNumber } from '../../src/domain/units';
import type { SessionEvent, VentMode } from '../../src/domain/types';
import { SCENARIOS, SCENARIO_WAVEFORM_CONTRACTS } from '../../src/scenarios';
import {
  modeChangesFromEvents,
  patientChangesFromEvents,
  resolveTransitionBreaths,
  withoutTransitionBreaths,
  type PatientChange,
} from '../../src/ui/plotsView';
import { PATIENT_PROFILES, profileState } from '../../src/ui/patientProfiles';

// Lo que se dibuja tiene que decir lo mismo que el número y la alarma, y no cambiar de tamaño bajo el ojo del alumno.
// Estas pruebas reconstruyen la traza como la interfaz —cuadro a cuadro, con las muestras que publica el motor— en vez
// de mirar la señal del motor directamente: los dos defectos vivían justo en ese paso.

type Ingerir = (pts: Point[], s: SampleBuffers) => void;

/** El diezmado que había: una de cada cinco muestras, reempezando en cada cuadro. */
const diezmadoAntiguo: Ingerir = (pts, s) => {
  const lastT = pts[pts.length - 1]?.[0] ?? -1;
  for (let i = 0; i < s.t.length; i += 5) {
    const t = (s.t[i] as number) / 1000;
    if (t <= lastT) continue;
    pts.push([t, s.paw[i] as number, (s.flow[i] as number) * 60, (s.vol[i] as number) * 1000, s.pmus[i] as number, s.breath[i] as number]);
  }
};

/** Corre un escenario con sus perturbaciones y entrega un cuadro cada `pasosPorCuadro` pasos, como el Worker. */
function correr(id: string, hastaMs: number, pasosPorCuadro: number | (() => number), alCuadro: (fr: EngineFrame) => void): Simulator {
  const e = SCENARIOS.find((s) => s.id === id)!;
  const base = defaultInit({});
  const sim = new Simulator(
    defaultInit({
      patient: { ...e.patient },
      effort: { ...e.effort },
      sensors: { ...e.sensors },
      settings: { ...base.settings, ...(e.settings ?? {}) },
      initialV: e.initialV ?? 'equilibrium',
    }),
    REFERENCE_PROFILE,
  );
  const pendientes = [...(e.perturbations ?? [])];
  while (sim.simTimeMs < hastaMs) {
    const pedido = typeof pasosPorCuadro === 'number' ? pasosPorCuadro : pasosPorCuadro();
    // El último cuadro no se pasa del final: así todas las particiones simulan exactamente el mismo tramo.
    const n = Math.min(pedido, Math.ceil((hastaMs - sim.simTimeMs) / sim.clock.dtMs - 1e-9));
    // Las perturbaciones se aplican por paso y no por cuadro: así la física no depende de cómo se agrupen las muestras.
    for (let k = 0; k < n; k++) {
      sim.step();
      while (pendientes.length && sim.simTimeMs >= pendientes[0]!.atSimTimeMs) {
        const p = pendientes.shift()!;
        if (p.patient) sim.command({ type: 'setPatient', params: p.patient });
        if (p.effort) sim.command({ type: 'setEffort', params: p.effort });
        if (p.sensors) sim.command({ type: 'setSensors', params: p.sensors });
      }
    }
    alCuadro(sim.frame());
  }
  return sim;
}

/** Máximo de Paw dibujado dentro de cada respiración que Pmáx cortó tras la perturbación. */
function picosCortados(id: string, desdeMs: number, hastaMs: number, pasosPorCuadro: number | (() => number), ingerir: Ingerir) {
  const pts: Point[] = [];
  const sim = correr(id, hastaMs, pasosPorCuadro, (fr) => ingerir(pts, fr.samples));
  return sim.breaths
    .filter((b) => b.pmaxReached && b.startSimTimeMs >= desdeMs)
    .map((b) => {
      const tramo = pts.filter((p) => p[0] * 1000 >= b.startSimTimeMs - 1e-6 && p[0] * 1000 < b.endSimTimeMs - 1e-6);
      return { id: b.breathId, ppeak: b.ppeak, dibujado: Math.max(...tramo.map((p) => p[1])) };
    });
}

describe('CUR-01 · la curva llega a donde dicen el número y la alarma', () => {
  it('cada respiración que Pmáx corta se ve tocar Pmáx en la curva', () => {
    // SC-09: la resistencia sube a 400 a los 12 s, la presión toca Pmáx 40 durante un solo paso y la inspiración se
    // corta. Cuadros de 13 pasos: el tamaño con el que el diezmado antiguo perdía todos los picos.
    const picos = picosCortados('SC-09', 12_000, 30_000, 13, (pts, s) => appendSamples(pts, s));
    expect(picos.length, 'la perturbación tiene que cortar respiraciones por Pmáx').toBeGreaterThanOrEqual(3);
    for (const p of picos) expect(p.dibujado, `${p.id}: Ppico ${p.ppeak}`).toBeGreaterThanOrEqual(p.ppeak - 0.5);
  });

  it('también en una sesión larga: a los 21 min el pico de Pmáx sigue en la curva', () => {
    // El reloj del controlador suma segundos en coma flotante y el del simulador cuenta pasos: a los 21 min la muestra
    // de sub-paso del corte llega unos nanosegundos «antes» que la previa y un filtro de 1 ns la descartaba. Desde ahí la
    // curva quedaba plana en la PEEP con Ppico 40 y la banda roja (auditoría: 11 min de clase a 2×).
    const desde = 21 * 60_000;
    let pasos = 0;
    const cuadros = (): number => {
      const n = pasos * 4 < desde - 20_000 ? 5000 : 13; // rápido hasta el tramo que se mira, después como el Worker
      pasos += n;
      return n;
    };
    const picos = picosCortados('SC-09', desde, desde + 20_000, cuadros, (pts, s) => appendSamples(pts, s));
    expect(picos.length).toBeGreaterThanOrEqual(3);
    for (const p of picos) expect(p.dibujado, `${p.id}: Ppico ${p.ppeak}`).toBeGreaterThanOrEqual(p.ppeak - 0.5);
  });

  it('con el diezmado de antes esos picos no llegaban a la pantalla: la prueba mide algo', () => {
    const picos = picosCortados('SC-09', 12_000, 30_000, 13, diezmadoAntiguo);
    const perdidos = picos.filter((p) => p.dibujado < p.ppeak - 10);
    expect(perdidos.length, JSON.stringify(picos)).toBeGreaterThan(0);
  });

  it('lo que se dibuja no depende de cómo el motor agrupe las muestras en cuadros', () => {
    // El diezmado antiguo reempezaba en cada cuadro: el mismo pulmón se dibujaba distinto según cuántos pasos trajera
    // cada uno, y el pico de Pmáx salía o no. La traza tiene que ser idéntica con cuadros de 1, 10, 13 o 25 pasos, y con
    // cuadros de tamaño variable como los que produce un Worker con la máquina ocupada.
    const trazaCon = (pasos: number | (() => number)): Point[] => {
      const pts: Point[] = [];
      correr('SC-09', 30_000, pasos, (fr) => appendSamples(pts, fr.samples));
      return pts;
    };
    const referencia = trazaCon(1);
    let semilla = 20_260_910;
    const variable = (): number => {
      semilla = (semilla * 1_103_515_245 + 12_345) % 2_147_483_648;
      return 1 + (semilla % 29);
    };
    for (const pasos of [10, 13, 25, variable]) {
      const t = trazaCon(pasos);
      expect(t.length, `cuadros de ${typeof pasos === 'number' ? pasos : 'tamaño variable'}`).toBe(referencia.length);
      expect(t).toEqual(referencia);
    }
    expect(Math.max(...referencia.map((p) => p[1])), 'y la referencia contiene el pico de Pmáx').toBeCloseTo(40, 6);
  });

  it('la traza no crece sin tope: guarda 120 s, descarta lo más antiguo y no repite instantes', () => {
    const pts: Point[] = [];
    const muestras = (desde: number, n: number): SampleBuffers => {
      const t = Float64Array.from({ length: n }, (_, i) => (desde + i) * 4);
      const cero = new Float32Array(n);
      return { t, paw: cero, flow: cero, vol: cero, pmus: cero, breath: cero };
    };
    appendSamples(pts, muestras(0, 20_000), 30_000);
    appendSamples(pts, muestras(20_000, 20_000), 30_000);
    expect(pts.length).toBe(30_000);
    expect(pts[0]![0]).toBeCloseTo(10_000 * 0.004, 9);
    appendSamples(pts, muestras(39_999, 1), 30_000);
    expect(pts.length, 'una muestra del mismo instante no entra dos veces').toBe(30_000);
  });
});

describe('Curvas de todos los escenarios', () => {
  it('cada escenario declara un descriptor fisiológico verificable', () => {
    expect(Object.keys(SCENARIO_WAVEFORM_CONTRACTS).sort()).toEqual(SCENARIOS.map((s) => s.id).sort());
  });

  it.each(SCENARIOS.map((s) => s.id))('%s conserva señales válidas y cumple su descriptor tras las perturbaciones', (id) => {
    const contract = SCENARIO_WAVEFORM_CONTRACTS[id]!;
    const endMs = contract.atSimTimeMs;
    const pts: Point[] = [];
    let scale: ScaleState | null = null;
    let count = 0;
    correr(id, endMs, 25, (fr) => {
      appendSamples(pts, fr.samples);
      count++;
      if (count % 10 !== 0) return;
      const end = fr.simTimeMs / 1000;
      const visible = visiblePoints(pts, end, 12);
      const peep = fr.settings.peep === 'off' ? 0 : fr.settings.peep;
      scale = stableBounds(scale, getBounds(visible, peep, fr.settings.vt * 1000), end, 12, 'sweep');
      const bounds: Bounds = scale.bounds;
      expect(
        visible.every((p) => p.slice(1, 4).every(Number.isFinite)),
        `${id} a ${end.toFixed(1)} s: señal no finita`,
      ).toBe(true);
      expect(
        visible.every(
          (p) =>
            p[1] >= bounds.minPressure &&
            p[1] <= bounds.pressure &&
            Math.abs(p[2]) <= bounds.flow &&
            p[3] >= bounds.minVolume &&
            p[3] <= bounds.volume,
        ),
        `${id} a ${end.toFixed(1)} s: curva fuera de escala`,
      ).toBe(true);
    });
    const features = waveformFeatures(visiblePoints(pts, endMs / 1000, 8));
    for (const [key, [min, max]] of Object.entries(contract.ranges)) {
      const value = features[key as keyof typeof features];
      expect(value, `${id} · ${key}: ${value} fuera de ${min}…${max}`).toBeGreaterThanOrEqual(min);
      expect(value, `${id} · ${key}: ${value} fuera de ${min}…${max}`).toBeLessThanOrEqual(max);
    }
  });
});

describe('Análisis educativo de curvas', () => {
  const pts: Point[] = [
    [10, 5, 0, 0, 0, 2],
    [10.2, 14, 30, 120, 0.4, 2],
    [10.8, 20, 30, 500, 2, 2],
    [11, 15, -60, 500, 1, 2],
    [12, 5, -20, 40, 0, 2],
    [13, 5, 0, 0, 0, 2],
  ];
  const breath: WaveBreath = {
    breathId: 'b2',
    startSimTimeMs: 10_000,
    endSimTimeMs: 13_000,
    tInspS: 1,
    ppeak: 20,
    pplatCycle: 15,
    tauExpS: 0.5,
    cyclingCause: 'time',
  };

  it('calcula ΔP, Ti y τ espiratoria entre dos cursores sin inventar τ con flujos no válidos', () => {
    expect(cursorMeasurements(pts[3]!, pts[4]!)).toEqual({ deltaP: 10, deltaT: 1, tauExp: 1 / Math.log(3) });
    expect(cursorMeasurements(pts[1]!, pts[2]!).tauExp).toBeNull();
  });

  it('la escala fija conserva su encuadre pero crece si una señal lo supera', () => {
    const fija: Bounds = { pressure: 30, flow: 80, volume: 600, minPressure: -1.5, minVolume: -30 };
    expect(expandBounds(fija, { pressure: 20, flow: 60, volume: 400, minPressure: -1, minVolume: -20 })).toEqual(fija);
    expect(expandBounds(fija, { pressure: 40, flow: 120, volume: 800, minPressure: -5, minVolume: -100 })).toEqual({
      pressure: 40,
      flow: 120,
      volume: 800,
      minPressure: -5,
      minVolume: -100,
    });
  });

  it('marca inicio, ciclado, Ppico, fin espiratorio y Pplat medida; la Pmus del modelo no se marca', () => {
    const markers = waveMarkers(pts, breath, {
      breathId: 'b2',
      startedAtMs: 10_900,
      completedAtMs: 11_900,
      pplat: 15,
    });
    expect(new Set(markers.map((m) => m.kind))).toEqual(new Set(['start', 'cycle', 'ppeak', 'end', 'pplat']));
    expect(markers.find((m) => m.kind === 'ppeak')?.value).toBe(20);
  });

  it('extrae descriptores cuantitativos de una ventana', () => {
    expect(waveformFeatures(pts)).toMatchObject({ ppeak: 20, minPressure: 5, peakInspFlow: 30, peakExpFlow: -60, maxVolume: 500 });
  });
});

describe('CUR-02 · la escala no cambia de tamaño en mitad del barrido', () => {
  /** Recorre el escenario dibujando cada 40 ms con ventana de 12 s en barrido; cuenta encogimientos a destiempo y recortes. */
  function recorrer(id: string, desdeMs: number, hastaMs: number, conHisteresis: boolean) {
    const win = 12;
    const pts: Point[] = [];
    const aDestiempo: string[] = [];
    let recortes = 0;
    let estado: ScaleState | null = null;
    let anterior: Bounds | null = null;
    correr(id, hastaMs, 10, (fr) => {
      appendSamples(pts, fr.samples);
      const end = fr.simTimeMs / 1000;
      const vis = visiblePoints(pts, end, win);
      const medido = getBounds(vis, fr.settings.peep === 'off' ? 0 : fr.settings.peep, fr.settings.vt * 1000);
      let b = medido;
      if (conHisteresis) {
        estado = stableBounds(estado, medido, end, win, 'sweep');
        b = estado.bounds;
      }
      if (fr.simTimeMs >= desdeMs && anterior) {
        const fase = (end % win) / win;
        const encoge =
          b.pressure < anterior.pressure ||
          b.flow < anterior.flow ||
          b.volume < anterior.volume ||
          b.minPressure > anterior.minPressure ||
          b.minVolume > anterior.minVolume;
        // Encoger con el barrido a medio camino es el salto que se ve; en el origen la traza empieza a redibujarse.
        if (encoge && fase > 0.02) aDestiempo.push(`t=${end.toFixed(2)} (barrido al ${Math.round(fase * 100)} %)`);
      }
      if (vis.some((p) => p[1] > b.pressure || p[1] < b.minPressure || Math.abs(p[2]) > b.flow || p[3] > b.volume || p[3] < b.minVolume))
        recortes++;
      anterior = b;
    });
    return { aDestiempo, recortes };
  }

  it('SC-18: con la escala de cada cuadro el eje encoge a medio barrido; con histéresis nunca, y nada se recorta', () => {
    const directa = recorrer('SC-18', 40_000, 75_000, false);
    expect(directa.aDestiempo.length, 'control: el defecto tiene que reproducirse').toBeGreaterThan(0);
    const estable = recorrer('SC-18', 40_000, 75_000, true);
    expect(estable.aDestiempo, estable.aDestiempo.join(' · ')).toEqual([]);
    expect(estable.recortes).toBe(0);
  });

  it('SC-09 igual: al cortar Pmáx las escalas no se desploman a medio barrido', () => {
    const estable = recorrer('SC-09', 12_000, 40_000, true);
    expect(estable.aDestiempo, estable.aDestiempo.join(' · ')).toEqual([]);
    expect(estable.recortes).toBe(0);
  });

  it('la regla: crece en el acto, y encoge sólo tras una ventana entera y con el barrido en el origen', () => {
    const grande: Bounds = { pressure: 80, flow: 160, volume: 1000, minPressure: -10, minVolume: -100 };
    const chico: Bounds = { pressure: 40, flow: 60, volume: 600, minPressure: -10, minVolume: -60 };
    let s = stableBounds(null, grande, 10, 12, 'sweep');
    s = stableBounds(s, chico, 13, 12, 'sweep');
    expect(s.bounds, 'recién empieza a caber en menos').toEqual(grande);
    s = stableBounds(s, chico, 23.9, 12, 'sweep');
    expect(s.bounds, 'misma pasada del barrido').toEqual(grande);
    s = stableBounds(s, chico, 24.05, 12, 'sweep');
    expect(s.bounds, 'en el origen, pero aún no lleva una ventana entera').toEqual(grande);
    s = stableBounds(s, chico, 36.02, 12, 'sweep');
    expect(s.bounds, 'siguiente origen y más de una ventana: encoge').toEqual(chico);
    s = stableBounds(s, grande, 36.06, 12, 'sweep');
    expect(s.bounds, 'crecer no espera').toEqual(grande);
    expect(stableBounds(s, chico, 1, 12, 'sweep').bounds, 'tiempo hacia atrás: sesión nueva').toEqual(chico);
    // En continuo no hay origen: basta la ventana entera.
    let c = stableBounds(null, grande, 0, 12, 'scroll');
    c = stableBounds(c, chico, 1, 12, 'scroll');
    c = stableBounds(c, chico, 13.5, 12, 'scroll');
    expect(c.bounds).toEqual(chico);
  });
});

describe('CUR-03 · congeladas, el eje y el cursor dicen el mismo tiempo', () => {
  it('en continuo el eje rotula el tiempo de simulación y el cursor lo recorre de borde a borde', () => {
    const r = timeAxisLabels('scroll', 53.4, 12);
    [41.4, 45.4, 49.4, 53.4].forEach((v, k) => expect(r[k]!).toBeCloseTo(v, 9));
    expect(cursorTimeAt(0, 'scroll', 53.4, 12)).toBeCloseTo(41.4, 9);
    expect(cursorTimeAt(0.5, 'scroll', 53.4, 12)).toBeCloseTo(47.4, 9);
    expect(cursorTimeAt(1, 'scroll', 53.4, 12)).toBeCloseTo(53.4, 9);
    expect(cursorTimeAt(1.7, 'scroll', 53.4, 12), 'fuera de la ventana se acota').toBeCloseTo(53.4, 9);
  });

  it('en barrido el eje rotula la fase, y el cursor cae en la pasada que se ve a cada lado de la unión', () => {
    expect(timeAxisLabels('sweep', 53.4, 12)).toEqual([0, 4, 8, 12]);
    // Pasada en curso desde 48 s hasta 53,4 s (fase 0 a 0,45); a la derecha de la unión, la pasada anterior.
    expect(cursorTimeAt(0, 'sweep', 53.4, 12)).toBeCloseTo(48, 9);
    expect(cursorTimeAt(0.25, 'sweep', 53.4, 12)).toBeCloseTo(51, 9);
    expect(cursorTimeAt(0.5, 'sweep', 53.4, 12), 'pasada anterior').toBeCloseTo(42, 9);
    expect(cursorTimeAt(1, 'sweep', 53.4, 12), 'el borde derecho no salta al izquierdo').toBeCloseTo(48, 6);
    // Y cae exactamente donde se dibuja: la fase del instante devuelto es la fracción pedida.
    for (const r of [0, 0.1, 0.44, 0.46, 0.9]) {
      const t = cursorTimeAt(r, 'sweep', 53.4, 12);
      expect((((t % 12) + 12) % 12) / 12, `r=${r}`).toBeCloseTo(r, 9);
    }
  });

  it('la muestra más cercana es la misma que recorriendo la traza entera', () => {
    const pts: Point[] = Array.from({ length: 5000 }, (_, i) => [i * 0.004, i, 0, 0, 0, 1] as Point);
    for (const t of [-1, 0, 0.0021, 3.3339, 19.9959, 25]) {
      const lineal = pts.reduce((best, p) => (Math.abs(p[0] - t) < Math.abs(best[0] - t) ? p : best), pts[0]!);
      expect(nearestSample(pts, t), `t=${t}`).toBe(lineal);
    }
    expect(nearestSample([], 1)).toBeNull();
  });

  it('los dos últimos ciclos se encuentran igual buscando desde el final', () => {
    const antiguo = (points: Point[], which: 'last' | 'current'): Point[] => {
      const ids = [...new Set(points.map((p) => p[5]).filter((v) => v > 0))];
      const id = which === 'current' ? ids[ids.length - 1] : ids[ids.length - 2];
      return id === undefined ? [] : points.filter((p) => p[5] === id);
    };
    const traza = (ids: number[]): Point[] => ids.map((id, i) => [i * 0.004, 0, 0, 0, 0, id] as Point);
    for (const ids of [[], [0, 0], [1, 1, 1], [0, 1, 1, 2, 2, 2], [3, 3, 4, 5, 5, 6, 6, 6]]) {
      const pts = traza(ids);
      for (const w of ['last', 'current'] as const) expect(cyclePoints(pts, w), `${w} ${ids.join(',')}`).toEqual(antiguo(pts, w));
    }
  });

  it('la respiración de referencia se alinea al inicio del último ciclo visible', () => {
    const mk = (t: number, id: number): Point => [t, 10 + t, 0, 0, 0, id];
    // La referencia guardada arranca en 6,0 s y la última respiración a la vista en 11,0 s: el fantasma se corre 5 s.
    const all: Point[] = [mk(1.0, 1), mk(1.5, 1), mk(6.0, 2), mk(6.5, 2), mk(11.0, 3), mk(11.2, 3), mk(11.4, 3)];
    expect(
      referenceShift(
        all.filter((p) => p[0] >= 11.0),
        all,
        all.filter((p) => p[5] === 2),
      ),
    ).toBeCloseTo(5.0, 9);
    // Aunque la primera muestra del ciclo en curso ya salió de la ventana, el ancla es su inicio real en la traza.
    expect(
      referenceShift(
        all.filter((p) => p[0] >= 11.2),
        all,
        all.filter((p) => p[5] === 2),
      ),
    ).toBeCloseTo(5.0, 9);
    // Sin respiración a la vista, sin referencia o con muestras sin ciclo asignado no hay nada que alinear.
    expect(
      referenceShift(
        [],
        all,
        all.filter((p) => p[5] === 2),
      ),
    ).toBeNull();
    expect(referenceShift(all, all, [])).toBeNull();
    expect(referenceShift([mk(1, 0)], [mk(1, 0)], [mk(6, 2)])).toBeNull();
  });

  it('el lector no escribe un cero con signo', () => {
    // Al final de la espiración el flujo y el volumen quedan en millonésimas negativas. «Flujo -0.0 L/min» se lee como
    // gas que sale cuando no sale nada: un valor que redondea a cero se escribe sin signo.
    expect(formatNumber(-0.0004, 1)).toBe('0.0');
    expect(formatNumber(-0.4, 0)).toBe('0');
    expect(formatNumber(-0, 2)).toBe('0.00');
    expect(formatNumber(-0.06, 1), 'lo que no redondea a cero conserva el signo').toBe('-0.1');
    expect(formatNumber(-12.34, 1)).toBe('-12.3');
    expect(formatNumber(null)).toBe('—');
  });
});

describe('CUR-08 · una sola regla de sitio para todos los rótulos de la curva', () => {
  // Panel de 0 a 300 × 20 a 100, con texto de 9 px. La presión: meseta a la altura 40 de x 60 a 120, y cae hasta 90.
  const presion = [
    [60, 90],
    [62, 40],
    [120, 40],
    [121, 90],
    [300, 95],
  ].map(([x, y]) => ({ x: x!, y: y! }));
  const panel = { escritos: [] as LabelBox[], segments: [presion], x0: 0, x1: 300, ytop: 20, ybottom: 97, alto: 9 };
  const caja = (x0: number, y: number, ancho = 35): LabelBox => ({ x0, x1: x0 + ancho, y });
  /** «Ppico», con su punto en x = 110 e y = 40: encima o debajo, a la derecha o a la izquierda. */
  const [arribaDer, arribaIzq, abajoDer] = [caja(115, 36), caja(70, 36), caja(115, 53)];
  const asincronia = { x0: 118, x1: 170, y: 36, texto: 'Asincronía' };

  it('gana el primer candidato que cabe, no pisa nada y no tacha la traza', () => {
    expect(elegirSitio([arribaDer, arribaIzq], panel)).toBe(arribaDer);
    // CC-06: «Asincronía» lo echa de la derecha; debajo y a la derecha pasa la caída de la presión.
    expect(elegirSitio([arribaDer, abajoDer, arribaIzq], { ...panel, escritos: [asincronia] })).toBe(arribaIzq);
  });
  it('sin ninguno limpio, el primero que sólo cruza la traza; y ninguno si se pide limpio', () => {
    const e = { ...panel, escritos: [asincronia] };
    expect(elegirSitio([arribaDer, abajoDer], e)).toBe(abajoDer);
    expect(elegirSitio([arribaDer, abajoDer], e, false)).toBeNull();
  });
  it('encima de otro nombre o de un punto, nunca: queda la marca sin nombre', () => {
    const debajo = { x0: 100, x1: 160, y: 53, texto: 'Ciclado' };
    expect(elegirSitio([arribaDer, abajoDer], { ...panel, escritos: [asincronia, debajo] })).toBeNull();
    // El punto de otra marca es una caja de 6 px de alto: estorba en su línea, y dos líneas más abajo ya no.
    const punto = { x0: 128, x1: 134, y: 36, alto: 6 };
    expect(elegirSitio([arribaDer], { ...panel, escritos: [punto] })).toBeNull();
    expect(elegirSitio([caja(115, 57)], { ...panel, segments: [], escritos: [punto] })).not.toBeNull();
  });
  it('no se sale del panel', () => {
    const vacio = { ...panel, segments: [] };
    for (const fuera of [caja(-1, 60), caja(266, 60), caja(100, 28), caja(100, 98)]) expect(elegirSitio([fuera], vacio)).toBeNull();
  });
  it('las presiones se reparten a la vez: las dos con nombre y en el orden de su valor', () => {
    // Pva del teléfono: 67 px de alto. SC-24 (35/30 en un eje de 40), CC-04 a 24 s (24/19 en 30), SC-27 (15/15 en 20), SC-13.
    const e = { ...panel, segments: [], x0: 47, x1: 389, ytop: 21, ybottom: 85, alto: 10 };
    const y = (v: number, techo: number): number => 88 - (v / techo) * 67;
    for (const [pico, meseta, techo] of [
      [35, 30, 40],
      [24, 19, 30],
      [15, 15, 20],
      [15, 13.4, 20],
      [28, 5, 30],
      [15, 17, 20],
    ] as const)
      for (const x of [49, 120, 351, 388]) {
        const puntos = [
          { x, y: y(pico, techo), ancho: 38 },
          { x: x + 1, y: y(meseta, techo), ancho: 38 },
        ];
        const [a, b] = repartirPresiones(puntos, e);
        const caso = `${pico}/${meseta} en x ${x}`;
        expect(a && b, caso).toBeTruthy();
        expect(a!.x0 < b!.x1 && a!.x1 > b!.x0 && Math.abs(a!.y - b!.y) < 10, caso).toBe(false);
        expect(Math.sign(a!.y - b!.y) * Math.sign(puntos[0]!.y - puntos[1]!.y), caso).toBeGreaterThanOrEqual(0);
        for (const p of puntos) for (const c of [a!, b!]) expect(p.x > c.x0 && p.x < c.x1 && p.y > c.y - 9 && p.y < c.y, caso).toBe(false);
      }
  });
  it('entre dos repartos completos, el que no tacha la curva; y un nombre no se pega al punto de otro si hay sitio', () => {
    const e = { ...panel, x0: 47, x1: 389, ytop: 21, ybottom: 160, alto: 10 };
    const solo = { x: 200, y: 80, ancho: 38 };
    // Sin curva, a la derecha y encima; con la curva pasando por ahí, a la izquierda.
    expect(repartirPresiones([solo], { ...e, segments: [] })[0]).toEqual({ x0: 205, x1: 243, y: 76 });
    const curva = [
      [200, 80],
      [205, 71],
      [260, 71],
    ].map(([x, y]) => ({ x: x!, y: y! }));
    expect(repartirPresiones([solo], { ...e, segments: [curva] })[0]).toEqual({ x0: 157, x1: 195, y: 76 });
    // La Pplat, 14 px por debajo: su nombre va debajo de su punto y no entre los dos.
    const [pico, plat] = repartirPresiones([solo, { ...solo, y: 94 }], { ...e, segments: [] });
    expect(pico!.y).toBe(76);
    expect(plat!.y).toBeGreaterThan(100);
  });
  it('un nombre solo nunca queda junto al punto del otro («Pplat 19» a la altura de la Ppico)', () => {
    const e = { ...panel, segments: [], x0: 47, x1: 389, ytop: 21, ybottom: 85, alto: 10 };
    const [pico, meseta] = [
      { x: 200, y: 34, ancho: 38 },
      { x: 200, y: 46, ancho: 38 },
    ];
    // Todo lo que queda por debajo de la meseta está escrito: sólo cabe un nombre, y es el de la Ppico.
    const abajo: LabelBox[] = [59, 72, 85].map((y) => ({ x0: 47, x1: 389, y }));
    const [a, b] = repartirPresiones([pico, meseta], { ...e, ytop: 22, escritos: [...abajo, { x0: 47, x1: 198, y: 33 }] });
    expect(a).not.toBeNull();
    expect(b).toBeNull();
  });
  it('un rótulo que toca el hueco del barrido no se escribe («in esp.»); a los dos lados, sí', () => {
    expect(pisaHueco(100, 140, 120)).toBe(true);
    expect(pisaHueco(125, 160, 120)).toBe(true); // empieza dentro del hueco
    expect(pisaHueco(100, 119, 120)).toBe(true); // pegado al borde
    expect(pisaHueco(60, 110, 120)).toBe(false);
    expect(pisaHueco(131, 170, 120)).toBe(false);
    expect(pisaHueco(100, 140, null)).toBe(false); // congelada o en continuo no hay hueco
  });
});

describe('CUR-05 · los rótulos de fase no tachan la traza', () => {
  // Lienzo de 0 (arriba) a 120 (abajo); un rótulo de 10 px con base y ocupa [y − 10, y].
  const plana = (y: number) => [
    [
      { x: 0, y },
      { x: 200, y },
    ],
  ];
  it('el alto de la traza se mide en el tramo del rótulo, también con un tramo que lo cruza entero', () => {
    expect(traceSpan(plana(80), 50, 90)).toEqual([80, 80]);
    expect(
      traceSpan(
        [
          [
            { x: 0, y: 30 },
            { x: 40, y: 30 },
          ],
        ],
        50,
        90,
      ),
    ).toBeNull();
    expect(
      traceSpan(
        [
          [
            { x: 40, y: 10 },
            { x: 60, y: 90 },
          ],
        ],
        50,
        90,
      ),
    ).toEqual([10, 90]);
  });
  it('el velo de un rótulo nunca tapa la traza: no se pinta si pasa por su caja', () => {
    const recta = (y: number): { x: number; y: number }[][] => [
      [
        { x: 0, y },
        { x: 200, y },
      ],
    ];
    // «PEEP» se apoya 2 px por encima de su línea, por donde va la traza al final de la espiración.
    const peep = cajaVelo(recta(102), 150, 190, 100, 0);
    expect(peep).not.toBeNull();
    expect(peep!.y + peep!.h).toBeLessThanOrEqual(101);
    // La traza cruza el rótulo, o roza su caja: sin velo.
    expect(cajaVelo(recta(95), 150, 190, 100)).toBeNull();
    expect(cajaVelo(recta(103), 150, 190, 100)).toBeNull();
    // Lejos, o en otro tramo de la pantalla: con velo.
    expect(cajaVelo(recta(60), 150, 190, 100)).toEqual({ x: 148, y: 91, w: 44, h: 12 });
    expect(
      cajaVelo(
        [
          [
            { x: 0, y: 95 },
            { x: 100, y: 95 },
          ],
        ],
        150,
        190,
        100,
      ),
    ).not.toBeNull();
  });
});

describe('CUR-06 · un cambio de modo se ve como uno solo: marcado y sin la pasada anterior detrás', () => {
  const win = 12;
  it('al cambiar a mitad de pasada se oculta la pasada anterior y se conserva entera la pasada en curso', () => {
    // Pasada en curso desde 24 s; el cambio en 27 s; cursor en 30 s. Lo de 18–24 s es la pasada anterior, del modo viejo.
    expect(sweepCut(30, win, 27)).toBe(24);
  });
  it('tras volver el cursor al origen, de la pasada anterior sólo queda lo posterior al cambio', () => {
    expect(sweepCut(38, win, 27)).toBe(27);
  });
  it('una ventana entera después ya no oculta nada, y sin cambio tampoco', () => {
    expect(sweepCut(39, win, 27)).toBeNull();
    expect(sweepCut(30, win, null)).toBeNull();
  });

  function cambiar(desde: VentMode, hacia: VentMode, despuesMs: number) {
    const sim = new Simulator(defaultInit({ settings: { ...defaultInit().settings, mode: desde } }), REFERENCE_PROFILE);
    sim.run(10_000);
    const eventos: SessionEvent[] = [];
    const leer = (): void => {
      for (const e of sim.frame().eventsTail) if (!eventos.some((x) => x.sequence === e.sequence)) eventos.push(e);
    };
    leer();
    const antes = Math.max(...eventos.map((e) => e.sequence));
    const n = sim.breaths.length;
    expect(sim.command({ type: 'confirmSettings', changes: { mode: hacia } }).accepted).toBe(true);
    for (let t = 0; t < despuesMs; t += 100) {
      sim.run(100);
      leer();
    }
    return { sim, n, leidos: modeChangesFromEvents(eventos, antes, desde) };
  }
  it('la marca cae donde el equipo aplica el modo —el inicio de la primera respiración nueva—, no al confirmar', () => {
    const { sim, n, leidos } = cambiar('AC_VC', 'AC_PC', 10_000);
    expect(leidos.changes).toHaveLength(1);
    expect(leidos.mode).toBe('AC_PC');
    // La respiración en curso al confirmar termina en VC; la marca, en el inicio de la siguiente.
    const primeraNueva = sim.breaths[n + 1]!;
    expect(Math.abs(leidos.changes[0]!.t * 1000 - primeraNueva.startSimTimeMs)).toBeLessThanOrEqual(4);
    expect(leidos.changes[0]!.t).toBeGreaterThan(10);
  });
  it('al pasar a CPAP/PS la marca cae donde A/C habría entregado su respiración, que ya no existe', () => {
    const { leidos } = cambiar('AC_VC', 'CPAP_PS', 6_000);
    expect(leidos.changes.map((c) => c.mode)).toEqual(['CPAP_PS']);
    expect(leidos.changes[0]!.t).toBeGreaterThan(10);
  });
  it('confirmar el modo vigente (como para salir del respaldo) no es un cambio', () => {
    const { leidos } = cambiar('AC_VC', 'AC_VC', 6_000);
    expect(leidos.changes).toEqual([]);
  });
});

describe('CUR-07 · con la respiración de referencia a la vista, los ejes no se mueven salvo para no recortar', () => {
  const win = 12;
  /** Simulador de un escenario sin sus perturbaciones, para cambiarlo a mano en un instante exacto. */
  function simulador(id: string): Simulator {
    const e = SCENARIOS.find((s) => s.id === id)!;
    const base = defaultInit({});
    return new Simulator(
      defaultInit({
        patient: { ...e.patient },
        effort: { ...e.effort },
        sensors: { ...e.sensors },
        settings: { ...base.settings, ...(e.settings ?? {}) },
        initialV: e.initialV ?? 'equilibrium',
      }),
      REFERENCE_PROFILE,
    );
  }
  const fuera = (p: Point, b: Bounds): boolean =>
    p[1] > b.pressure || p[1] < b.minPressure || Math.abs(p[2]) > b.flow || p[3] > b.volume || p[3] < b.minVolume;

  it('la regla: sin tocar un borde nada se mueve; al tocarlo crece sólo ese eje, en el acto; y no encoge', () => {
    const antes: Bounds = { pressure: 25, flow: 60, volume: 600, minPressure: -1.25, minVolume: -30 };
    // Lo que pediría getBounds con la señal de VT 625: el margen de siempre, que hacía la curva nueva más baja.
    const conMargen: Bounds = { pressure: 30, flow: 80, volume: 800, minPressure: -1.5, minVolume: -40 };
    const alcance: Bounds = { pressure: 23.9, flow: 55, volume: 590, minPressure: 4.5, minVolume: -2 };
    let s = stableBounds(null, antes, 20, win, 'sweep');
    s = stableBounds(s, conMargen, 20.04, win, 'sweep', alcance);
    expect(s.bounds, 'la señal sube pero cabe: los ejes quedan').toEqual(antes);
    expect(s.crecidos).toEqual([]);
    s = stableBounds(s, conMargen, 20.08, win, 'sweep', { ...alcance, flow: 60 });
    expect(s.bounds, 'el flujo toca su techo: crece él solo, en el mismo cuadro').toEqual({ ...antes, flow: 80 });
    expect(s.crecidos).toEqual(['flow']);
    s = stableBounds(s, conMargen, 20.12, win, 'sweep', { ...alcance, minPressure: -3 });
    expect(s.bounds.minPressure, 'también el suelo: un esfuerzo bajo cero').toBe(-1.5);
    expect(s.crecidos).toEqual(['pressure']);
    const chico: Bounds = { pressure: 20, flow: 40, volume: 400, minPressure: -1, minVolume: -20 };
    for (const t of [30, 36.02, 48.02, 60.02]) s = stableBounds(s, chico, t, win, 'sweep', { ...alcance, flow: 30, volume: 300 });
    expect(s.bounds, 'congelados no encogen, aunque pasen ventanas enteras').toEqual({ ...antes, flow: 80, minPressure: -1.5 });
  });

  it('un pico que iba a recortarse hace crecer la escala en el acto, y no antes', () => {
    // SC-01 con la referencia a la vista desde los 20 s; VT de 500 a 700 sin anticipar el VT: sólo mira la señal.
    const sim = simulador('SC-01');
    const pts: Point[] = [];
    let escala: ScaleState | null = null;
    const crecimientos: string[] = [];
    const antesDeTocar: string[] = [];
    let recortes = 0;
    while (sim.simTimeMs < 40_000) {
      if (sim.simTimeMs === 20_000) expect(sim.command({ type: 'confirmSettings', changes: { vt: 0.7 } }).accepted).toBe(true);
      for (let k = 0; k < 10; k++) sim.step();
      const fr = sim.frame();
      appendSamples(pts, fr.samples);
      const end = fr.simTimeMs / 1000;
      const vis = visiblePoints(pts, end, win);
      const medido = getBounds(vis, 5, fr.settings.vt * 1000);
      const alcance = signalExtent(vis);
      const previo: Bounds | null = escala === null ? null : (escala as ScaleState).bounds;
      escala = stableBounds(escala, medido, end, win, 'sweep', fr.simTimeMs >= 20_000 ? alcance : null);
      if (fr.simTimeMs < 20_000 || !previo) continue;
      if (vis.some((p) => fuera(p, escala!.bounds))) recortes++;
      for (const k of escala.crecidos ?? []) {
        crecimientos.push(`${k}@${end.toFixed(2)}`);
        const tocaba =
          k === 'pressure'
            ? alcance.pressure >= previo.pressure || alcance.minPressure <= previo.minPressure
            : k === 'flow'
              ? alcance.flow >= previo.flow
              : alcance.volume >= previo.volume || alcance.minVolume <= previo.minVolume;
        if (!tocaba) antesDeTocar.push(`${k}@${end.toFixed(2)}`);
      }
      const crecio = (['pressure', 'flow', 'volume'] as const).some((k) => escala!.bounds[k] !== previo[k]);
      if (crecio && !escala.crecidos?.length) antesDeTocar.push(`sin aviso @${end.toFixed(2)}`);
    }
    expect(recortes, 'ningún cuadro recorta la señal').toBe(0);
    expect(
      crecimientos.some((c) => c.startsWith('volume')),
      crecimientos.join(' · '),
    ).toBe(true);
    expect(antesDeTocar, 'un eje crece sólo cuando la señal toca su borde').toEqual([]);
  });

  it('la respiración de transición de un cambio de paciente no hace crecer la escala', () => {
    // «Restrictivo» al empezar la espiración (29,06 s): el pulmón lleno con la compliance de antes se vacía con la de
    // ahora, y el flujo espiratorio de esa respiración llega a ≈ 109 L/min (82 en las siguientes).
    const perfil = profileState(PATIENT_PROFILES.find((p) => p.id === 'stiff')!);
    const recorrer = (descartar: boolean) => {
      const sim = simulador('SC-01');
      const pts: Point[] = [];
      const cambios: PatientChange[] = [];
      let leidos = 0,
        escala: ScaleState | null = null,
        maxFlujo = 0;
      while (sim.simTimeMs < 45_000) {
        if (sim.simTimeMs === 29_060) {
          sim.command({ type: 'setPatient', params: { ...perfil.patient }, replace: true }, 'instructor');
          sim.command({ type: 'setEffort', params: { ...perfil.effort }, replace: true }, 'instructor');
        }
        for (let k = 0; k < 5; k++) sim.step();
        const fr = sim.frame();
        const nuevos = patientChangesFromEvents(fr.eventsTail, leidos);
        leidos = nuevos.lastSeq;
        cambios.push(...nuevos.changes.map((t) => ({ t, breathId: null })));
        appendSamples(pts, fr.samples);
        resolveTransitionBreaths(cambios, pts);
        const end = fr.simTimeMs / 1000;
        const vis = visiblePoints(pts, end, win);
        escala = stableBounds(escala, getBounds(descartar ? withoutTransitionBreaths(vis, cambios) : vis, 5, 500), end, win, 'sweep');
        if (fr.simTimeMs >= 29_060) maxFlujo = Math.max(maxFlujo, escala.bounds.flow);
      }
      return { sim, cambios, maxFlujo };
    };
    const control = recorrer(false);
    expect(control.maxFlujo, 'control: la transición lleva el eje a ±120').toBe(120);
    const { sim, cambios, maxFlujo } = recorrer(true);
    expect(cambios.map((c) => c.t)).toEqual([29.06]);
    const enCurso = sim.breaths.find((b) => b.startSimTimeMs <= 29_060 && b.endSimTimeMs > 29_060)!;
    expect(cambios[0]!.breathId, 'la transición es la respiración en curso al cambiar').toBe(Number(enCurso.breathId.slice(1)));
    expect(maxFlujo, 'sin la transición, el flujo del paciente nuevo cabe en ±100').toBe(100);
    // Las perturbaciones programadas de un escenario (el anfitrión las aplica con el actor `scenario`: SC-09 obstruye a
    // los 12 s) no son un cambio de paciente: son la lección, y su primera respiración cuenta para la escala.
    const otro = simulador('SC-01');
    otro.run(5_000);
    otro.command({ type: 'setPatient', params: { rInsp: 400 } }, 'scenario');
    otro.run(5_000);
    otro.command({ type: 'setPatient', params: { rInsp: 10 } }, 'instructor');
    otro.command({ type: 'setEffort', params: { amplitude: 3 } }, 'instructor');
    otro.run(1_000);
    expect(patientChangesFromEvents(otro.frame().eventsTail, 0).changes).toEqual([10]);
  });
});

/** Lienzo falso (600 × 400 si no se dice) que anota los puntos de cada trazo y cada texto; cada letra mide 6 px, si no se dice otra cosa. */
function lienzo(ancho = 600, alto = 400, letra = 6) {
  (globalThis as { window?: { devicePixelRatio: number } }).window ??= { devicePixelRatio: 1 };
  const trazos: { x: number; y: number }[][] = [];
  const textos: { s: string; x: number; y: number }[] = [];
  const puntos: { x: number; y: number; r: number }[] = [];
  let camino: { x: number; y: number }[] = [];
  const punto = (x: number, y: number): unknown => camino.push({ x, y });
  const propias: Record<string, unknown> = {
    beginPath: () => (camino = []),
    moveTo: punto,
    lineTo: punto,
    arc: (x: number, y: number, r: number) => puntos.push({ x, y, r }),
    stroke: () => trazos.push([...camino]),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    measureText: (s: string) => ({ width: s.length * letra }),
    fillText: (s: string, x: number, y: number) => textos.push({ s, x, y }),
  };
  const ctx = new Proxy(propias, { get: (t, p) => t[p as string] ?? (() => undefined), set: () => true });
  const el = { getAttribute: (a: string) => String(a === 'width' ? ancho : alto), getContext: () => ctx };
  return { el: el as unknown as HTMLCanvasElement, trazos, textos, puntos };
}

describe('CUR-09 · lo que se dibuja en los bordes de la ventana', () => {
  // Flujo +30 en la primera pasada de 12 s y −30 en la segunda: se distinguen por su altura.
  const puntos: Point[] = Array.from({ length: 1801 }, (_, i) => [i * 0.01, 10, i < 1200 ? 30 : -30, 100, 0, i < 1200 ? 1 : 2] as Point);

  it('en barrido, la pasada anterior no asoma a la izquierda del cursor', () => {
    const { el, trazos } = lienzo();
    const { left, plotW } = drawWave(el, puntos, 18, 5, 500);
    const cursor = left + plotW / 2;
    const flujo = trazos.filter((t) => t.length > 3 && t[0]!.y > 133 && t[0]!.y < 267).flat();
    const anterior = flujo.find((p) => p.x > cursor + 20)!.y;
    expect(flujo.filter((p) => p.y === anterior && p.x < cursor - 0.01)).toEqual([]);
  });

  it('«Ciclado» junto al borde derecho pasa a la izquierda de su línea, entero y sin pisar «PEEP»', () => {
    const { left, plotW, rotulos } = drawWave(lienzo().el, puntos, 18, 5, 500, {
      style: 'scroll',
      markers: [{ kind: 'cycle', t: 17.9, label: 'Ciclado' }],
    });
    const [ciclado, peep] = ['Ciclado', 'PEEP'].map((s) => rotulos.find((r) => r.texto === s)!);
    expect(ciclado!.x1).toBeLessThanOrEqual(left + plotW);
    expect(ciclado!.x1 < peep!.x0 || Math.abs(ciclado!.y - peep!.y) >= 10).toBe(true);
  });

  it('una lectura en el mismo borde del panel conserva su nombre', () => {
    const { left, plotW, rotulos } = drawWave(lienzo().el, puntos, 18, 5, 500, {
      style: 'scroll',
      markers: [6, 17.99].map((t): WaveMarker => ({ kind: 'lectura', t, label: 'Corte por Pmáx' })),
    });
    const cortes = rotulos.filter((r) => r.texto === 'Corte por Pmáx');
    expect(cortes).toHaveLength(2);
    expect(cortes[0]!.x0).toBeGreaterThanOrEqual(left);
    expect(cortes[1]!.x1).toBeLessThanOrEqual(left + plotW);
  });

  it('una respiración que empieza justo al volver el barrido se rotula a la izquierda, y la que acaba, a la derecha', () => {
    for (const t of [12 - 1e-9, 12 + 1e-9]) {
      const { left, plotW, rotulos } = drawWave(lienzo().el, puntos, 18, 5, 500, {
        markers: [
          { kind: 'start', t, label: 'Inicio' },
          { kind: 'end', t, label: 'Fin esp.' },
        ],
      });
      expect(rotulos.find((r) => r.texto === 'Inicio')!.x0, `t ${t}`).toBeLessThan(left + 10);
      expect(rotulos.find((r) => r.texto === 'Fin esp.')!.x1, `t ${t}`).toBeGreaterThan(left + plotW - 10);
    }
  });

  it('«Antes · Después» va en la franja del título: comparar no mueve ni quita ningún rótulo de la curva', () => {
    const markers: WaveMarker[] = [
      { kind: 'ppeak', t: 14, label: 'Ppico 26', value: 26 },
      { kind: 'start', t: 12, label: 'Inicio' },
      { kind: 'start', t: 16, label: 'Inicio' },
    ];
    const bounds: Bounds = { pressure: 30, flow: 60, volume: 600, minPressure: 0, minVolume: 0 };
    const dibujar = (reference: Point[] | null) => drawWave(lienzo().el, puntos, 18, 5, 500, { markers, bounds, reference }).rotulos;
    const leyenda = (r: LabelBox): boolean => r.texto === 'Antes · Después';
    const sola = dibujar(null),
      comparando = dibujar(puntos.slice(0, 400));
    expect(sola.filter((r) => r.texto === 'Inicio')).toHaveLength(2);
    expect(sola.some(leyenda)).toBe(false);
    expect(comparando.filter((r) => !leyenda(r))).toEqual(sola);
    // Por encima de donde empieza el panel, que es donde están los rótulos más altos de la curva.
    const arriba = Math.min(...sola.map((r) => r.y));
    expect(comparando.filter(leyenda).every((r) => r.y < arriba)).toBe(true);
    // Con la cinta tapando esa franja, baja al panel en vez de quedar detrás de ella.
    const conCinta = drawWave(lienzo().el, puntos, 18, 5, 500, { markers, bounds, reference: puntos.slice(0, 400), cinta: 560 }).rotulos;
    const dentro = conCinta.find(leyenda)!;
    expect(dentro.y).toBeGreaterThanOrEqual(arriba);
    // Y ahí no tapa «Pmáx», que está en el mismo rincón.
    for (const pmax of [25, 26, 28, 29]) {
      const conPmax = drawWave(lienzo().el, puntos, 18, 5, 500, { bounds, reference: puntos.slice(0, 400), cinta: 560, pmax }).rotulos;
      const [ley, rotulo] = [conPmax.find(leyenda)!, conPmax.find((r) => r.texto === 'Pmáx')!];
      expect(ley.x1 <= rotulo.x0 || Math.abs(ley.y - rotulo.y) >= 9, `Pmáx ${pmax}`).toBe(true);
    }
  });

  it('con Pmáx pegada al techo del panel, su nombre va debajo de la línea y se lee entero', () => {
    const alturas = [20, 29.5].map((pmax) => {
      const bounds: Bounds = { pressure: 30, flow: 60, volume: 600, minPressure: 0, minVolume: 0 };
      return drawWave(lienzo().el, puntos, 18, 5, 500, { bounds, pmax }).rotulos.find((r) => r.texto === 'Pmáx')!.y;
    });
    // El panel empieza a los 21 px.
    for (const y of alturas) expect(y - 9).toBeGreaterThanOrEqual(21);
  });
});

describe('CUR-12 · quién cede cuando los rótulos no caben', () => {
  const bounds: Bounds = { pressure: 30, flow: 60, volume: 600, minPressure: 0, minVolume: 0 };
  // Presión de una respiración con bloqueo: sube hasta 20 en 1 s, baja a la meseta de 15 y espira a los 5 s.
  const respiracion = (pico: number, meseta: number): Point[] =>
    Array.from({ length: 1201 }, (_, i) => {
      const t = i * 0.01;
      const p = t < 4 ? 5 : t < 5 ? 5 + (pico - 5) * (t - 4) : t < 8 ? meseta : 5;
      return [t, p, 0, 100, 0, 1] as Point;
    });
  /** La misma respiración, con la curva entre 0 y `alta` en muestras alternas antes del inicio y desde el fin de la meseta. */
  const dientes = (alta: number, tFin: number): Point[] =>
    respiracion(20, 15).map((p, i): Point => (p[0] >= tFin || p[0] < 4 ? [p[0], i % 2 ? alta : 0, p[2], p[3], p[4], p[5]] : p));
  const dibujar = (pts: Point[], markers: WaveMarker[], otras: WaveOptions = {}): LabelBox[] =>
    drawWave(lienzo().el, pts, 11.9, 5, 500, { style: 'scroll', markers, bounds, ...otras }).rotulos;
  const busca = (r: LabelBox[], s: string): LabelBox | undefined => r.find((x) => x.texto === s);
  const pisa = (a: LabelBox, b: LabelBox): boolean => a.x0 < b.x1 && a.x1 > b.x0 && Math.abs(a.y - b.y) < 9;

  it('ningún rótulo pisa a otro ni tapa un punto, en ordenador y en teléfono, con todo encendido', () => {
    const fallos: string[] = [];
    for (const [ancho, alto] of [
      [608, 491],
      [400, 300],
    ] as const)
      for (const pesPl of [false, true])
        for (const ventana of [12, 24])
          for (const [pico, meseta, techo] of [
            [20, 15, 30],
            [35, 30, 40],
            [16, 15, 20],
            [15, 17, 20],
            [28, 24, 30],
          ] as const)
            for (const congelada of [false, true]) {
              const caso = `${ancho}×${alto} · ${ventana} s · ${pico}/${meseta}${pesPl ? ' · Pes/PL' : ''}${congelada ? ' · congelada' : ''}`;
              const marcas: WaveMarker[] = [
                { kind: 'start', t: 4, label: 'Inicio' },
                { kind: 'cycle', t: 5, label: 'Ciclado' },
                { kind: 'end', t: 11, label: 'Fin esp.' },
                { kind: 'ppeak', t: 5, label: `Ppico ${pico}`, value: pico },
                { kind: 'pplat', t: 5, label: `Pplat ${meseta}`, value: meseta },
                { kind: 'peeptot', t: 3.6, label: 'PEEPtot 6', value: 6 },
                { kind: 'lectura', t: 5, label: 'Hambre de flujo' },
              ];
              const {
                rotulos,
                left,
                plotW,
                meseta: cuenta,
              } = drawWave(lienzo(ancho, alto).el, respiracion(pico, meseta), 11.9, 5, 500, {
                style: 'scroll',
                window: ventana,
                bounds: { ...bounds, pressure: techo },
                markers: marcas,
                pmax: techo - 2,
                pesPl,
                frozen: congelada,
                cinta: congelada ? 300 : null,
                reference: congelada ? respiracion(pico, meseta).slice(400, 1100) : null,
                cursorTime: congelada ? 4 : null,
                cursorTimeB: congelada ? 5 : null,
                meseta:
                  pico < meseta
                    ? null
                    : {
                        tInicio: 4,
                        tOclusion: 5,
                        tFin: 8,
                        ppico: pico,
                        pplat: meseta,
                        peep: 6,
                        peepRotulo: 'PEEPtot',
                        rq: pico - meseta,
                        dp: meseta - 6,
                      },
              });
              const c = cuenta?.colocacion;
              const todos = [
                ...rotulos,
                ...[c?.rq, c?.dp, c?.peep].flatMap((b, k) => (b ? [{ ...b, texto: ['R·Q', 'ΔP', 'PEEPtot (cuenta)'][k]! }] : [])),
              ];
              todos.forEach((a, k) => {
                for (const b of todos.slice(k + 1)) if (pisa(a, b)) fallos.push(`${caso}: «${a.texto}» y «${b.texto}»`);
              });
              const fila = alto / (pesPl ? 4 : 3);
              for (const p of marcas.filter((m) => m.value !== undefined)) {
                const [px, py] = [left + ((p.t - 11.9 + ventana) / ventana) * plotW, fila - 7 - (p.value! / techo) * (fila - 28)];
                for (const b of todos)
                  if (px > b.x0 && px < b.x1 && py > b.y - 8 && py < b.y) fallos.push(`${caso}: «${b.texto}» tapa el punto de ${p.label}`);
              }
              for (const m of ['Ppico', 'Pplat']) if (!rotulos.some((b) => b.texto?.startsWith(m))) fallos.push(`${caso}: falta «${m}»`);
              if (c?.rq && c.dp && c.rq.y >= c.dp.y) fallos.push(`${caso}: R·Q por debajo de ΔP`);
            }
    expect(fallos).toEqual([]);
  });

  it('con la meseta anotada ceden las fases; la PEEPtot que restó la ΔP se escribe aunque cruce la curva', () => {
    const pts = respiracion(20, 15);
    const dibuja = (peepRotulo: 'PEEPe' | 'PEEPtot', markers: WaveMarker[] = []): ReturnType<typeof drawWave> =>
      drawWave(
        lienzo(400, 300).el,
        pts.map((p): Point => (p[0] >= 8 ? [p[0], p[0] % 0.4 < 0.2 ? 5 : 14, p[2], p[3], p[4], p[5]] : p)),
        11.9,
        5,
        500,
        {
          style: 'scroll',
          bounds,
          markers,
          meseta: { tInicio: 4, tOclusion: 5, tFin: 8, ppico: 20, pplat: 15, peep: 6, peepRotulo, rq: 5, dp: 9 },
        },
      );
    // Con la meseta corta y la curva subiendo y bajando sin parar a los dos lados, la marca no tiene un sitio limpio.
    const corta = (peepRotulo: 'PEEPe' | 'PEEPtot') =>
      drawWave(lienzo(400, 300).el, dientes(29, 5.4), 11.9, 5, 500, {
        style: 'scroll',
        bounds,
        meseta: { tInicio: 4, tOclusion: 5, tFin: 5.4, ppico: 20, pplat: 15, peep: 6, peepRotulo, rq: 5, dp: 9 },
      }).meseta!.colocacion;
    expect(corta('PEEPtot').peep).not.toBeNull();
    expect(corta('PEEPe').peep).toBeNull();
    // Una fase en el hueco donde va la cuenta no la mueve ni la pisa: se aparta ella, o se calla.
    const sola = dibuja('PEEPe').meseta!.colocacion;
    for (const t of [8.1, 8.3, 8.6, 9]) {
      const { rotulos, meseta } = dibuja('PEEPe', [{ kind: 'start', t, label: 'Inicio' }]);
      expect(meseta!.colocacion, `t ${t}`).toEqual(sola);
      const inicio = busca(rotulos, 'Inicio');
      for (const b of [sola.rq, sola.dp, sola.peep]) if (inicio && b) expect(pisa(inicio, b), `t ${t}`).toBe(false);
    }
  });

  it('la cuenta de la meseta no se mueve porque aparezca una fase: es la fase la que busca sitio alrededor (CC-03, SC-09, SC-15)', () => {
    const nombradas = new Set<string>();
    for (const [ancho, alto] of [
      [608, 491],
      [400, 300],
    ] as const)
      for (const pesPl of [false, true])
        for (const ventana of [12, 24])
          for (const pts of [respiracion(20, 15), dientes(14, 8)]) {
            const dibuja = (markers: WaveMarker[]) =>
              drawWave(lienzo(ancho, alto).el, pts, 11.9, 5, 500, {
                style: 'scroll',
                window: ventana,
                bounds,
                pesPl,
                markers,
                meseta: { tInicio: 4, tOclusion: 5, tFin: 8, ppico: 20, pplat: 15, peep: 5, peepRotulo: 'PEEPe', rq: 5, dp: 10 },
              });
            const sola = dibuja([]).meseta!.colocacion;
            for (const t of [8.3, 9, 9.7, 10.5, 11, 11.6]) {
              const con = dibuja([
                { kind: 'start', t: 4, label: 'Inicio' },
                { kind: 'cycle', t: 5, label: 'Ciclado' },
                { kind: 'end', t, label: 'Fin esp.' },
              ]);
              const caso = `${ancho}×${alto} · ${ventana} s${pesPl ? ' · Pes/PL' : ''} · fin a ${t}`;
              expect(con.meseta!.colocacion, caso).toEqual(sola);
              // «Fin esp.» nombra la espiración que termina: a la derecha de su línea caería en la respiración siguiente.
              const fin = busca(con.rotulos, 'Fin esp.');
              if (fin) expect(fin.x1, caso).toBeLessThan(con.left + con.plotW * (1 - (11.9 - t) / ventana));
              for (const b of con.rotulos) {
                nombradas.add(b.texto!);
                for (const r of [sola.rq, sola.dp, sola.peep]) if (r) expect(pisa(b, r), `${caso}: «${b.texto}»`).toBe(false);
                expect(
                  b.x0 < sola.xCorchete && b.x1 > sola.xCorchete && b.y > sola.columna.y - sola.columna.alto!,
                  `${caso}: «${b.texto}»`,
                ).toBe(false);
              }
            }
          }
    expect([...nombradas]).toEqual(expect.arrayContaining(['Inicio', 'Ciclado', 'Fin esp.']));
  });

  it('las letras de los cursores van a lo largo de su línea: no se pisan, no tapan un nombre y cambian de lado en el borde', () => {
    const marcas: WaveMarker[] = [
      { kind: 'ppeak', t: 5, label: 'Ppico 20', value: 20 },
      { kind: 'pplat', t: 5, label: 'Pplat 15', value: 15 },
      { kind: 'start', t: 4, label: 'Inicio' },
    ];
    const letras = (
      a: number | null,
      b: number | null,
      markers = marcas,
    ): { a?: LabelBox; b?: LabelBox; r: LabelBox[]; x: (t: number) => number } => {
      const {
        rotulos: r,
        left,
        plotW,
      } = drawWave(lienzo(400, 300).el, respiracion(20, 15), 11.9, 5, 500, {
        style: 'scroll',
        bounds,
        markers,
        frozen: true,
        cursorTime: a,
        cursorTimeB: b,
      });
      return { a: busca(r, 'A'), b: busca(r, 'B'), r, x: (t) => left + ((t + 0.1) / 12) * plotW };
    };
    for (const [ta, tb] of [
      [4, 5],
      [5, 5],
      [5, 5.05],
      [11.88, 11.88],
    ] as const) {
      const { a, b, r, x } = letras(ta, tb);
      const caso = `A en ${ta} y B en ${tb}`;
      expect(a && b, caso).toBeTruthy();
      for (const letra of [a!, b!])
        for (const otro of r) if (otro !== letra) expect(pisa(letra, otro), `${caso}: «${letra.texto}» y «${otro.texto}»`).toBe(false);
      // Cada una, junto a su línea.
      expect(Math.min(Math.abs(a!.x0 - x(ta)), Math.abs(a!.x1 - x(ta))), caso).toBeLessThanOrEqual(4);
      expect(Math.min(Math.abs(b!.x0 - x(tb)), Math.abs(b!.x1 - x(tb))), caso).toBeLessThanOrEqual(4);
    }
    // Casi juntos: ninguna, sobre la línea del otro, que parecería la suya.
    for (const [ta, tb] of [
      [5, 5.2],
      [5.2, 5],
    ] as const) {
      const { a, b, x } = letras(ta, tb, []);
      expect(a!.x0 < x(tb) && a!.x1 > x(tb), `A en ${ta} y B en ${tb}`).toBe(false);
      expect(b!.x0 < x(ta) && b!.x1 > x(ta), `A en ${ta} y B en ${tb}`).toBe(false);
    }
    // Sin nada que estorbe, arriba y a la derecha; pegado al borde derecho, a la izquierda. Sin cursor no hay letra.
    const libre = letras(9, null, []);
    expect(libre.a!.x0).toBeGreaterThan(libre.x(9));
    expect(libre.b).toBeUndefined();
    const borde = letras(11.88, null, []);
    expect(borde.a!.x1).toBeLessThan(borde.x(11.88));
  });

  it('el punto de una lectura sin sitio no baja a la curva, donde parecería una medida de presión (SC-24)', () => {
    const { el, puntos: dibujados } = lienzo(400, 300);
    const lecturas = [6, 6.3, 6.6, 6.9, 7.2].map((t): WaveMarker => ({ kind: 'lectura', t, label: 'Disparo reverso' }));
    drawWave(el, respiracion(9, 7), 11.9, 5, 500, { style: 'scroll', bounds, markers: lecturas, frozen: true, cinta: 345 });
    expect(dibujados.length).toBeGreaterThan(0);
    // El panel empieza a los 21 px: la primera línea llega a los 31. Más abajo sólo va el punto que lleva su nombre al lado.
    const bajos = dibujados.filter((p) => p.y > 31);
    expect(bajos.length).toBeLessThanOrEqual(1);
    // En marcha, el barrido borra el nombre y con él su punto. Con la franja y la primera línea ocupadas va a la segunda.
    const enMarcha = (end: number) => {
      const l = lienzo(400, 300);
      drawWave(l.el, respiracion(9, 7), end, 5, 500, {
        bounds,
        markers: [{ kind: 'lectura', t: 2, label: 'Disparo reverso' }],
        cinta: 345,
      });
      return [l.puntos.length, l.textos.filter((t) => t.s === 'Disparo reverso').length];
    };
    expect(enMarcha(8)).toEqual([1, 1]);
    expect(enMarcha(3)).toEqual([0, 0]);
  });

  it('«Antes · Después», dentro del panel, le deja su sitio a la cuenta de la meseta (CC-04)', () => {
    const dibuja = (reference: Point[] | null) =>
      drawWave(lienzo(400, 300).el, respiracion(28, 20), 11.9, 5, 500, {
        style: 'scroll',
        bounds,
        reference,
        frozen: true,
        cinta: 345,
        meseta: { tInicio: 4, tOclusion: 5, tFin: 8, ppico: 28, pplat: 20, peep: 5, peepRotulo: 'PEEPe', rq: 8, dp: 15 },
      });
    const sola = dibuja(null),
      comparando = dibuja(respiracion(28, 20).slice(400, 1190));
    const leyenda = busca(comparando.rotulos, 'Antes · Después')!;
    expect(leyenda.y).toBeGreaterThan(21);
    expect(comparando.meseta!.colocacion).toEqual(sola.meseta!.colocacion);
    expect(sola.meseta!.colocacion.rq).not.toBeNull();
  });

  it('«Antes · Después», dentro del panel, no deja sin nombre a una presión que lo tenía (SC-25)', () => {
    let dentro = 0;
    for (const [pico, plat] of [
      [25, 22],
      [28, 25],
      [24, 21],
    ] as const)
      for (const tOclusion of [5, 5.33, 5.6])
        for (const dura of [2, 3, 3.5]) {
          const tFin = tOclusion + dura;
          // Dos respiraciones seguidas, como en el equipo: la anterior cruza el sitio al que la leyenda se iría.
          const pts = Array.from({ length: 1201 }, (_, i): Point => {
            const t = i * 0.01,
              sube = (s: number): number => 10 + (pico - 10) * s,
              cae = (s: number): number => 5 + (plat - 5) * Math.exp(-s / 0.5);
            const p =
              t < 1.33
                ? sube(t / 1.33)
                : t < 4
                  ? cae(t - 1.33)
                  : t < tOclusion
                    ? sube((t - 4) / (tOclusion - 4))
                    : t < tFin
                      ? plat
                      : t < 11
                        ? cae(t - tFin)
                        : sube((t - 11) / 1.33);
            return [t, p, 0, 100, 0, 1];
          });
          const dibuja = (reference: Point[] | null) =>
            // 4,7 px por letra, lo que mide de media la del equipo a ese tamaño.
            drawWave(lienzo(400, 300, 4.7).el, pts, 11.9, 5, 500, {
              style: 'scroll',
              bounds,
              pesPl: true,
              reference,
              frozen: true,
              cinta: 345,
              markers: [
                { kind: 'ppeak', t: tOclusion, label: `Ppico ${pico}`, value: pico },
                { kind: 'pplat', t: tOclusion, label: `Pplat ${plat}`, value: plat },
              ],
              meseta: {
                tInicio: 4,
                tOclusion,
                tFin,
                ppico: pico,
                pplat: plat,
                peep: 5,
                peepRotulo: 'PEEPe',
                rq: pico - plat,
                dp: plat - 5,
              },
            }).rotulos;
          const sola = dibuja(null),
            comparando = dibuja(pts.slice(400, 1100));
          if (busca(comparando, 'Antes · Después')) dentro++;
          for (const s of [`Ppico ${pico}`, `Pplat ${plat}`]) {
            expect(busca(sola, s), `${s} sin comparar`).toBeDefined();
            expect(busca(comparando, s), `${s} · meseta de ${tOclusion} a ${tFin} s`).toBeDefined();
          }
        }
    expect(dentro).toBe(27);
  });

  it('la guía de la Ppico no tacha su nombre (SC-P)', () => {
    const { el, trazos } = lienzo(400, 300);
    const { rotulos, meseta } = drawWave(el, respiracion(28, 24), 11.9, 5, 500, {
      style: 'scroll',
      bounds,
      markers: [{ kind: 'ppeak', t: 5, label: 'Ppico 28', value: 28 }],
      meseta: { tInicio: 4, tOclusion: 5, tFin: 8, ppico: 28, pplat: 24, peep: 5, peepRotulo: 'PEEPe', rq: 4, dp: 19 },
    });
    const pico = busca(rotulos, 'Ppico 28')!;
    const y = 100 - 7 - (28 / 30) * 72;
    // El caso que se quiere: el techo no deja escribirla por encima de su nivel y la línea pasa por el nombre.
    expect(y > pico.y - 9 && y < pico.y).toBe(true);
    const guias = trazos.filter((t) => t.length === 2 && Math.abs(t[0]!.y - y) < 1.5 && Math.abs(t[1]!.y - y) < 1.5);
    expect(guias.length).toBeGreaterThan(0);
    for (const [a, b] of guias) expect(Math.max(a!.x, b!.x) <= pico.x0 || Math.min(a!.x, b!.x) >= pico.x1).toBe(true);
    expect(meseta!.colocacion.rq).not.toBeNull();
  });

  it('ninguna guía de la meseta tacha un nombre, tampoco el de una fase (SC-01, CC-03)', () => {
    let guias = 0;
    for (const [ancho, alto] of [
      [608, 491],
      [400, 300],
    ] as const)
      for (const pesPl of [false, true])
        for (const ventana of [12, 24])
          for (const [pico, plat, peep] of [
            [28, 24, 5],
            [20, 15, 5],
            [25, 20, 8],
          ] as const) {
            const { el, trazos } = lienzo(ancho, alto);
            const { rotulos, plotW } = drawWave(el, respiracion(pico, plat), 11.9, peep, 500, {
              style: 'scroll',
              window: ventana,
              bounds,
              pesPl,
              markers: [
                { kind: 'start', t: 4, label: 'Inicio' },
                { kind: 'cycle', t: 8, label: 'Ciclado' },
                { kind: 'end', t: 9, label: 'Fin esp.' },
                { kind: 'ppeak', t: 5, label: `Ppico ${pico}`, value: pico },
                { kind: 'pplat', t: 5, label: `Pplat ${plat}`, value: plat },
              ],
              meseta: {
                tInicio: 4,
                tOclusion: 5,
                tFin: 8,
                ppico: pico,
                pplat: plat,
                peep,
                peepRotulo: 'PEEPe',
                rq: pico - plat,
                dp: plat - peep,
              },
            });
            const fila = alto / (pesPl ? 4 : 3),
              niveles = [pico, plat, peep].map((v) => fila - 7 - (v / 30) * (fila - 28));
            for (const [a, b] of trazos.filter((t) => t.length === 2)) {
              const largo = Math.abs(a!.x - b!.x);
              // Horizontales de un nivel de la meseta; la línea de PEEP y la retícula cruzan el panel entero.
              if (Math.abs(a!.y - b!.y) > 0.1 || largo > plotW - 2 || !niveles.some((y) => Math.abs(y - a!.y) < 0.6)) continue;
              guias++;
              for (const r of rotulos)
                expect(
                  Math.max(a!.x, b!.x) > r.x0 && Math.min(a!.x, b!.x) < r.x1 && a!.y > r.y - 7 && a!.y < r.y + 0.5,
                  `${ancho}×${alto} · ${ventana} s · ${pico}/${plat}/${peep}${pesPl ? ' · Pes/PL' : ''}: «${r.texto}»`,
                ).toBe(false);
            }
          }
    expect(guias).toBeGreaterThan(40);
  });

  it('una fase no tacha la curva: se aparta de ella (SC-09) o, si no hay hueco, se queda sin nombre (SC-16)', () => {
    const ciclado: WaveMarker[] = [{ kind: 'cycle', t: 5, label: 'Ciclado' }];
    // Con 6,5 la curva pasa justo por la banda del rótulo, 18 px por encima del suelo del panel.
    const plana = respiracion(20, 15).map((p): Point => [p[0], 6.5, p[2], p[3], p[4], p[5]]);
    const y = busca(dibujar(plana, ciclado), 'Ciclado')!.y;
    const traza = 400 / 3 - 7 - (6.5 / 30) * (400 / 3 - 28);
    expect(y < traza || y - 9 > traza).toBe(true);
    const sierra = plana.map((p, k): Point => [p[0], k % 2 ? 29 : 1, p[2], p[3], p[4], p[5]]);
    expect(busca(dibujar(sierra, ciclado), 'Ciclado')).toBeUndefined();
  });

  it('en el panel bajo del teléfono la marca del suelo del eje no se monta con el cero', () => {
    for (const pesPl of [true, false]) {
      const { el, textos } = lienzo(400, 300);
      drawWave(el, respiracion(20, 15), 11.9, 5, 500, { bounds: { ...bounds, minPressure: -5, minVolume: -100 }, pesPl });
      const eje = textos.filter(({ s }) => /^-?\d+$/.test(s));
      expect(eje.map(({ s }) => s)).toContain('-5');
      eje.forEach((a, k) => {
        for (const b of eje.slice(k + 1)) expect(Math.abs(a.y - b.y), `${a.s} y ${b.s}`).toBeGreaterThanOrEqual(9);
      });
    }
  });

  it('la lectura larga de un punto llega a la unidad: la unidad se quita, que ya la dice', () => {
    const unidad = (cinta: number | null): boolean => {
      const { el, textos } = lienzo(400, 300);
      drawWave(el, respiracion(20, 15), 11.9, 5, 500, { bounds, cinta });
      return textos.some(({ s, y }) => s === 'cmH₂O' && y < 30);
    };
    expect([unidad(null), unidad(300), unidad(368)]).toEqual([true, true, false]);
  });

  it('un cambio de paciente junto a la Ppico no la tapa: se escriben los dos', () => {
    for (const t of [4.2, 4.6, 5, 5.3]) {
      const r = dibujar(respiracion(28, 24), [{ kind: 'ppeak', t: 5, label: 'Ppico 28', value: 28 }], { patientChanges: [t] });
      const [cambio, pico] = [busca(r, 'cambio de paciente'), busca(r, 'Ppico 28')];
      expect(cambio, `${t}`).toBeDefined();
      expect(pico, `${t}`).toBeDefined();
      expect(pisa(cambio!, pico!), `${t}`).toBe(false);
    }
  });

  it('una lectura sobre el pico cambia de línea; la Ppico conserva su sitio', () => {
    const pico: WaveMarker = { kind: 'ppeak', t: 5, label: 'Ppico 28', value: 28 };
    const sola = busca(dibujar(respiracion(28, 24), [pico]), 'Ppico 28');
    const con = dibujar(respiracion(28, 24), [pico, { kind: 'lectura', t: 5, label: 'Hambre de flujo' }]);
    expect(busca(con, 'Ppico 28')).toEqual(sola);
    expect(busca(con, 'Hambre de flujo')).toBeDefined();
  });

  it('dos lecturas distintas muy juntas se escriben las dos', () => {
    const r = dibujar(respiracion(20, 15), [
      { kind: 'lectura', t: 5, label: 'Hambre de flujo' },
      { kind: 'lectura', t: 5.4, label: 'Esfuerzo inefectivo' },
    ]);
    const [a, b] = [busca(r, 'Hambre de flujo'), busca(r, 'Esfuerzo inefectivo')];
    expect(a && b && !pisa(a, b)).toBe(true);
  });

  it('en trazado continuo «PEEP» no salta de lado: si se aparta, se queda donde estaba', () => {
    const { el } = lienzo();
    const x = (end: number, markers: WaveMarker[]): number =>
      busca(drawWave(el, respiracion(20, 15), end, 5, 500, { style: 'scroll', markers, bounds }).rotulos, 'PEEP')!.x0;
    // Un nombre en el extremo derecho de su línea la manda al izquierdo; cuando ese nombre se va, sigue en el izquierdo.
    const estorbo: WaveMarker[] = [{ kind: 'ppeak', t: 11.6, label: 'Ppico 5', value: 5 }];
    const apartada = x(11.9, estorbo);
    expect(apartada).toBeLessThan(300);
    expect(x(11.9, [])).toBe(apartada);
  });

  it('la Ppico se marca en la insuflación, no en el pico que da la válvula al soltar el bloqueo (SC-02)', () => {
    // Al terminar el bloqueo, a los 8 s, la curva pasa un instante por 27.
    const pts = respiracion(20, 15).map((p): Point => (p[0] >= 8 && p[0] < 8.03 ? [p[0], 27, p[2], p[3], p[4], p[5]] : p));
    const breath = { startSimTimeMs: 4000, endSimTimeMs: 11_000, tInspS: 4.05, ppeak: 20, breathId: 'b1' } as WaveBreath;
    const hold = { breathId: 'b1', startedAtMs: 5000, completedAtMs: 8000, pplat: 15 };
    const pico = (h: typeof hold | null): number => waveMarkers(pts, breath, h).find((m) => m.kind === 'ppeak')!.t;
    expect(pico(hold)).toBeCloseTo(5, 1);
    expect(pico(null), 'sin saber del bloqueo caería en la válvula').toBeGreaterThan(7.9);
  });
});
