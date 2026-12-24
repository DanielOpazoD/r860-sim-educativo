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
  labelBaseline,
  lineaLectura,
  pisaHueco,
  leyendaBaseline,
  cajaVelo,
  phaseBaseline,
  nearestSample,
  referenceShift,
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

describe('CUR-04 · los rótulos de las marcas no se pisan', () => {
  const inicio = { x0: 100, x1: 124, y: 20 };
  it('en una oclusión Ppico cae en «Inicio», los dos arriba: Ppico baja bajo su punto', () => {
    expect(labelBaseline([inicio], 102, 140, 20, 33, 10)).toBe(33);
  });
  it('lejos de otro rótulo, o a otra altura, queda encima del punto', () => {
    expect(labelBaseline([inicio], 200, 238, 20, 33, 10)).toBe(20);
    expect(labelBaseline([inicio], 102, 140, 60, 73, 10)).toBe(60);
    expect(labelBaseline([], 102, 140, 20, 33, 10)).toBe(20);
  });
  it('si abajo también choca, se queda en su sitio (no salta a ciegas)', () => {
    expect(labelBaseline([inicio, { x0: 100, x1: 160, y: 33 }], 102, 140, 20, 33, 10)).toBe(20);
  });
});

describe('CUR-08 · la lectura en vivo se lee entera y junto a su punto', () => {
  const linea = 12,
    alto = 9,
    base = 20;
  /** Traza horizontal a la altura `y`, de 0 a 300. */
  const traza = (y: number) => [
    [
      { x: 0, y },
      { x: 300, y },
    ],
  ];
  const elegir = (escritos: Parameters<typeof lineaLectura>[0], y: number): number =>
    lineaLectura(escritos, traza(y), 100, 160, base, linea, alto);
  it('sola, arriba; con otra lectura o «Pmáx» encima, en la primera línea libre', () => {
    expect(elegir([], 200)).toBe(0);
    expect(elegir([{ x0: 90, x1: 150, y: base }], 200)).toBe(1);
    expect(
      elegir(
        [
          { x0: 90, x1: 150, y: base },
          { x0: 120, x1: 180, y: base + linea },
        ],
        200,
      ),
    ).toBe(2);
    expect(elegir([{ x0: 200, x1: 260, y: base }], 200)).toBe(0); // al lado, no encima
  });
  it('no cruza la traza si hay otra línea libre', () => {
    expect(elegir([], base - 4)).toBeGreaterThan(0);
  });
  it('sin ninguna línea limpia, la primera sin otro rótulo; y nunca se sale del panel', () => {
    const alta = [[0, 60].map((y) => ({ x: 130, y })), [0, 90].map((y) => ({ x: 130, y }))];
    expect(lineaLectura([{ x0: 90, x1: 150, y: base }], alta, 100, 160, base, linea, alto)).toBe(1);
    const todas = [0, 1, 2, 3].map((k) => ({ x0: 90, x1: 150, y: base + k * linea }));
    expect(elegir(todas, 200)).toBe(0);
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

// FDU-11 · «Antes · Después» de la curva de referencia ocupaba la esquina de arriba a la izquierda aunque «Inicio» o
// «Ppico» ya estuvieran allí (tras confirmar un VT nuevo con la respiración al principio del barrido).
describe('FDU-11 · la leyenda «Antes · Después» busca un sitio libre', () => {
  const linea = 13,
    alto = 10;
  // La leyenda va de x 39 a 100 con línea base 32 (left 34, ytop 21), como en el lienzo de 608 px.
  const x0 = 39,
    x1 = 100;
  const solapa = (a: { x0: number; x1: number; y: number }, b: { x0: number; x1: number; y: number }): boolean =>
    a.x0 < b.x1 && a.x1 > b.x0 && Math.abs(a.y - b.y) < alto;
  it('sin nada en la esquina, arriba como siempre', () => {
    expect(leyendaBaseline([], x0, x1, 32, linea, alto)).toBe(32);
    expect(leyendaBaseline([{ x0: 300, x1: 330, y: 31 }], x0, x1, 32, linea, alto)).toBe(32);
  });
  it('con «Inicio» y «Ppico» en la esquina, baja hasta una línea libre y no pisa ninguno', () => {
    const inicio = { x0: 40, x1: 62, y: 31 },
      ppico = { x0: 70, x1: 112, y: 44 };
    const y = leyendaBaseline([inicio, ppico], x0, x1, 32, linea, alto);
    expect(y).toBe(58);
    for (const b of [inicio, ppico]) expect(solapa({ x0, x1, y }, b)).toBe(false);
  });
  it('si no hay línea libre, se queda arriba (no salta a ciegas)', () => {
    const llenas = [0, 1, 2, 3].map((k) => ({ x0: 30, x1: 120, y: 32 + k * linea }));
    expect(leyendaBaseline(llenas, x0, x1, 32, linea, alto)).toBe(32);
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
  it('SC-09: la PEEP pasa a la altura de «Ciclado» → el rótulo sube por encima de la traza', () => {
    expect(phaseBaseline(traceSpan(plana(103), 50, 90), 104, 10, 0, 120)).toBe(100);
  });
  it('sin cruce se queda donde estaba; sin sitio encima, baja; sin sitio en ninguno, no salta', () => {
    expect(phaseBaseline(traceSpan(plana(80), 50, 90), 104, 10, 0, 120)).toBe(104);
    expect(phaseBaseline([8, 9], 10, 10, 0, 120)).toBe(21);
    expect(phaseBaseline([5, 115], 104, 10, 0, 120)).toBe(104);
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

describe('CUR-09 · lo que se dibuja en los bordes de la ventana', () => {
  /** Lienzo falso de 600 × 400 que anota los puntos de cada trazo; cada letra mide 6 px. */
  function lienzo() {
    (globalThis as { window?: { devicePixelRatio: number } }).window ??= { devicePixelRatio: 1 };
    const trazos: { x: number; y: number }[][] = [];
    let camino: { x: number; y: number }[] = [];
    const punto = (x: number, y: number): unknown => camino.push({ x, y });
    const propias: Record<string, unknown> = {
      beginPath: () => (camino = []),
      moveTo: punto,
      lineTo: punto,
      stroke: () => trazos.push([...camino]),
      createLinearGradient: () => ({ addColorStop: () => undefined }),
      measureText: (s: string) => ({ width: s.length * 6 }),
    };
    const ctx = new Proxy(propias, { get: (t, p) => t[p as string] ?? (() => undefined), set: () => true });
    const el = { getAttribute: (a: string) => (a === 'width' ? '600' : '400'), getContext: () => ctx };
    return { el: el as unknown as HTMLCanvasElement, trazos };
  }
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

  it('«Antes · Después» no se mueve de su esquina: «Inicio» se omite si cae en ella y «Ppico» baja', () => {
    const markers: WaveMarker[] = [
      { kind: 'ppeak', t: 13, label: 'Ppico 26', value: 26 },
      { kind: 'start', t: 12, label: 'Inicio' },
      { kind: 'start', t: 16, label: 'Inicio' },
    ];
    const bounds: Bounds = { pressure: 30, flow: 60, volume: 600, minPressure: 0, minVolume: 0 };
    const dibujar = (reference: Point[] | null) => drawWave(lienzo().el, puntos, 18, 5, 500, { markers, bounds, reference }).rotulos;
    const y = (rotulos: LabelBox[], texto: string): number[] => rotulos.filter((r) => r.texto === texto).map((r) => r.y);
    const sola = dibujar(null),
      comparando = dibujar(puntos.slice(0, 400));
    expect(y(sola, 'Inicio')).toHaveLength(2);
    expect(y(comparando, 'Antes · Después')).toEqual([32]);
    expect(y(comparando, 'Inicio')).toHaveLength(1);
    expect(y(comparando, 'Ppico 26')[0]! - y(sola, 'Ppico 26')[0]!).toBeGreaterThan(10);
  });
});
