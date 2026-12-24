// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { uiHarness } from '../uiHarness';
import { cifraAntes, rotuloAntes } from '../../src/ui/cifrasAntes';
import { METRICS, type MetricSpec } from '../../src/ui/metricsTable';
import { createMetricsView } from '../../src/ui/metricsView';
import { createPlotsView } from '../../src/ui/plotsView';
import { $ } from '../../src/ui/dom';

const cifra = (key: string): MetricSpec => METRICS.find((m) => m.key === key)!;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ANT-01 · «antes» sólo lo dice la cifra que cambió de verdad', () => {
  it('un paso de lectura cuenta; el redondeo y el ruido del sensor, no', () => {
    expect(rotuloAntes(cifra('ppeak'), 15.2, 19.1)).toBe('antes 15');
    expect(rotuloAntes(cifra('peepe'), 5.03, 6.02)).toBe('antes 5');
    // 20,4 y 20,6 se leen «20» y «21», pero nada se ha movido un paso entero.
    expect(rotuloAntes(cifra('ppeak'), 20.4, 20.6)).toBeNull();
    // El VTesp oscila ±2,4 % solo (SC-01): 485 → 508 es la misma respiración; 500 → 400, no.
    expect(rotuloAntes(cifra('vte'), 485, 508)).toBeNull();
    expect(rotuloAntes(cifra('vte'), 500, 400)).toBe('antes 500');
    expect(rotuloAntes(cifra('mve'), 7.5, 6)).toBe('antes 7.5');
  });

  it('sin dato antes o ahora, o con la misma lectura, no hay nada que comparar', () => {
    expect(rotuloAntes(cifra('pplat'), undefined, 19)).toBeNull();
    expect(rotuloAntes(cifra('pplat'), 15, null)).toBeNull();
    expect(rotuloAntes(cifra('rr'), 15, 15)).toBeNull();
  });
});

describe('ANT-02 · las cifras «antes» son las del momento de la curva «Antes»', () => {
  function montar() {
    const { ctx, sim } = uiHarness();
    const plots = createPlotsView(ctx, { teacherVisible: () => false });
    let prev = sim.frame();
    plots.ingest(null, prev);
    const avanzar = (ms: number): void => {
      for (let t = 0; t < ms; t += 200) {
        sim.run(200);
        const fr = sim.frame();
        ctx.frame = fr;
        plots.ingest(prev, fr);
        prev = fr;
      }
    };
    const crs = (l: number): void => void sim.command({ type: 'setPatient', params: { crs: l } }, 'instructor');
    const pico = (): number => Math.round(plots.cifrasAntes!.get('ppeak')!);
    return { ctx, sim, plots, avanzar, crs, pico, frame: () => prev };
  }

  it('cada cambio asentado se compara con lo que había justo antes; varios seguidos, con el primero', () => {
    const { plots, avanzar, crs, pico, frame } = montar();
    avanzar(20_000);
    expect(plots.cifrasAntes).toBeNull();
    const inicial = Math.round(frame().metrics.ppeak!.value!);
    crs(0.025);
    avanzar(2_000);
    expect(pico()).toBe(inicial);
    // Otro cambio antes de tres respiraciones: sigue contando desde el primero.
    crs(0.03);
    avanzar(20_000);
    expect(pico()).toBe(inicial);
    const conCrs30 = Math.round(frame().metrics.ppeak!.value!);
    expect(conCrs30).toBeGreaterThan(inicial);
    // Ya asentado: el siguiente se compara con el estado anterior, no con el del principio.
    crs(0.05);
    avanzar(2_000);
    expect(pico()).toBe(conCrs30);
  });

  it('la comparación que pide la persona no se renueva; quitarla o apagar las ayudas quita también las cifras', () => {
    const { plots, avanzar, crs, pico, frame } = montar();
    avanzar(20_000);
    const inicial = Math.round(frame().metrics.ppeak!.value!);
    plots.saveWaveReference();
    for (const l of [0.03, 0.02]) {
      crs(l);
      avanzar(20_000);
    }
    expect(pico()).toBe(inicial);
    plots.setWaveAids(false);
    expect(plots.cifrasAntes).toBeNull();
    plots.setWaveAids(true);
    expect(pico()).toBe(inicial);
    plots.clearWaveReference();
    expect(plots.cifrasAntes).toBeNull();
    crs(0.05);
    avanzar(20_000);
    expect(plots.cifrasAntes).toBeNull();
  });

  it('un bloqueo baja la FR del monitor durante un minuto: no se le atribuye al cambio, ni antes ni después de él', () => {
    const { ctx, sim, plots, avanzar, crs, frame } = montar();
    avanzar(80_000);
    const fr = cifra('rr');
    sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 3 });
    crs(0.03);
    avanzar(20_000);
    // Medido antes del bloqueo, 15; el monitor marca menos y no lo compara mientras el bloqueo pese en el minuto.
    expect(plots.cifrasAntes!.get('rr')).toBeCloseTo(15, 1);
    expect(frame().metrics.rr!.value!).toBeLessThan(14.5);
    expect(cifraAntes(ctx.frame!, fr, plots.cifrasAntes)).toBeNull();
    // Un cambio con el bloqueo aún en el promedio no toma esa FR como referencia; la presión pico, sí.
    crs(0.05);
    avanzar(2_000);
    expect(plots.cifrasAntes!.has('rr')).toBe(false);
    expect(plots.cifrasAntes!.has('ppeak')).toBe(true);
  });

  it('la casilla lo escribe y lo lee el lector de pantalla; en examen, sin estimar, no lo revela', () => {
    const { ctx, plots, avanzar, crs, pico } = montar();
    const metrics = createMetricsView(ctx);
    metrics.init();
    avanzar(20_000);
    crs(0.02);
    avanzar(20_000);
    Object.defineProperty(ctx, 'cifrasAntes', { get: () => plots.cifrasAntes, configurable: true });
    metrics.updateMetrics();
    const casilla = $('#numeric-grid [data-metric="ppeak"]');
    expect(casilla.querySelector('.numeric-age')!.textContent).toBe(`antes ${pico()}`);
    // El nombre de un botón sustituye a lo que lleva dentro: sin la cifra, el lector de pantalla no la oía.
    const cifraVista = casilla.querySelector('.numeric-value > span')!.textContent;
    expect(casilla.getAttribute('aria-label')).toBe(`Ppico ${cifraVista} cmH₂O, antes ${pico()}`);
    // La FR no ha cambiado: calla.
    expect($('#numeric-grid [data-metric="rr"] .numeric-age').textContent).toBe('');
    expect($('#numeric-grid [data-metric="pplat"]').getAttribute('aria-label')).toBe('Pplat: requiere un bloqueo inspiratorio');
    ctx.examMasked = () => true;
    metrics.updateMetrics();
    expect(casilla.querySelector('.numeric-age')!.textContent).toBe('');
    expect(casilla.getAttribute('aria-label')).toBe('Ppico: oculta hasta que la estimas');
  });
});
