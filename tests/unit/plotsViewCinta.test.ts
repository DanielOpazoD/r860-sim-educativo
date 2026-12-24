// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { uiHarness } from '../uiHarness';
import { createPlotsView } from '../../src/ui/plotsView';
import { $ } from '../../src/ui/dom';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Las curvas con el motor de banco, un lienzo de 608 × 491 que no pinta nada y la ventana de un teléfono o de escritorio. */
function montar({ telefono = false } = {}) {
  const { ctx, sim } = uiHarness();
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: telefono && media.includes('max-width:700px') }));
  const lienzo2d = new Proxy(
    { measureText: (s: string) => ({ width: s.length * 6 }), createLinearGradient: () => ({ addColorStop: () => undefined }) },
    { get: (t, p) => (t as Record<string | symbol, unknown>)[p] ?? (() => undefined), set: () => true },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(lienzo2d as never);
  vi.spyOn($('#waves-canvas'), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 608, 491));
  // La lectura bajo el equipo cae fuera de la ventana (768 px de alto en jsdom).
  vi.spyOn($('#inspector-label'), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 900, 300, 18));
  const bajar = vi.fn();
  vi.stubGlobal('scrollBy', bajar);
  const plots = createPlotsView(ctx, { teacherVisible: () => false });
  plots.start();
  let prev = sim.frame();
  plots.ingest(null, prev);
  const avanzar = (ms: number): void => {
    for (let t = 0; t < ms; t += 200) {
      sim.run(200);
      ctx.frame = sim.frame();
      plots.ingest(prev, ctx.frame);
      prev = ctx.frame;
    }
    plots.renderPlots();
  };
  /** Pausa o reanuda: el motor manda un cuadro con el estado nuevo. */
  const correr = (si: boolean): void => {
    ctx.running = si;
    plots.ingest(prev, prev);
    plots.renderPlots();
  };
  const tocar = (): void => void $('#waves-canvas').dispatchEvent(new MouseEvent('click', { clientX: 300, clientY: 100, bubbles: true }));
  const cinta = (): string | null => ($('#frozen-ribbon').hidden ? null : $('#frozen-ribbon').textContent);
  return { ctx, sim, plots, avanzar, correr, tocar, cinta, bajar, lectura: () => $('#inspector-label').textContent ?? '' };
}

const LECTURA = /^Pva -?\d+\.\d cmH₂O · Flujo -?\d+\.\d L\/min · V -?\d+ mL$/;

describe('CUR-10 · al congelar, A cae en el inicio de la última respiración y B en su ciclado', () => {
  for (const caso of ['barrido', 'continuo', 'barrido con un bloqueo a la vista'])
    it(caso, () => {
      const { ctx, sim, plots, avanzar, lectura } = montar();
      if (caso === 'continuo') plots.setWaveStyle('scroll');
      avanzar(14_000);
      if (caso.includes('bloqueo')) {
        sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 3 });
        avanzar(9_600);
        expect(ctx.frame!.procedure.last.inspHold?.quality).toBe('valid');
      }
      const fin = ctx.simS();
      const ultima = ctx
        .frame!.eventsTail.filter((e) => e.kind === 'breath')
        .map((e) => e.payload as { startSimTimeMs?: number; endSimTimeMs?: number; tInspS: number })
        .filter((b) => b.endSimTimeMs !== undefined && b.endSimTimeMs <= fin * 1000)
        .at(-1)!;
      plots.toggleFreeze();
      const [a, b] = [...lectura().matchAll(/[AB] · t ([\d.]+) s/g)].map((m) => Number(m[1]));
      const inicio = ultima.startSimTimeMs! / 1000;
      expect(Math.abs(a! - inicio), lectura()).toBeLessThan(0.03);
      expect(Math.abs(b! - inicio - ultima.tInspS), lectura()).toBeLessThan(0.03);
    });
});

describe('CUR-11 · la cinta sobre las curvas', () => {
  it('congelada a propósito lo sigue diciendo en pausa; una sesión nueva la suelta', () => {
    const { plots, avanzar, correr, tocar, cinta } = montar();
    avanzar(14_000);
    expect(cinta()).toBeNull();
    plots.toggleFreeze();
    expect(cinta()).toBe('Curvas congeladas · La ventilación continúa');
    correr(false);
    expect(cinta()).toBe('Curvas congeladas · Simulación en pausa');
    tocar();
    expect(cinta()).toBe('Curvas congeladas · Simulación en pausa');
    plots.reset();
    expect(plots.frozen).toBe(false);
    expect(cinta()).toBeNull();
  });

  it('tocar en pausa da la lectura con unidades y sin instante: bajo el equipo en escritorio, en la cinta en el teléfono', () => {
    const escritorio = montar();
    escritorio.avanzar(14_000);
    escritorio.correr(false);
    escritorio.tocar();
    expect(escritorio.cinta()).toBe('Simulación en pausa');
    expect(escritorio.lectura()).toMatch(LECTURA);
    expect(escritorio.bajar).toHaveBeenCalledOnce();

    const telefono = montar({ telefono: true });
    telefono.avanzar(14_000);
    telefono.correr(false);
    telefono.tocar();
    expect(telefono.cinta()).toMatch(LECTURA);
    expect(telefono.cinta()).toBe(telefono.lectura());
    // La página no se mueve: la curva tocada y su lectura se ven a la vez.
    expect(telefono.bajar).not.toHaveBeenCalled();
    telefono.correr(true);
    expect(telefono.cinta()).toBeNull();
  });

  it('en el teléfono dice que nadie dispara en CPAP/PS mientras dure, salvo en examen; en escritorio basta la línea', () => {
    for (const telefono of [true, false]) {
      const { ctx, sim, plots, avanzar, cinta } = montar({ telefono });
      avanzar(8_000);
      sim.command({ type: 'confirmSettings', changes: { mode: 'CPAP_PS' } });
      avanzar(12_000);
      expect($('#live-reading').textContent).toContain('Sin esfuerzo');
      expect(cinta()).toBe(telefono ? 'Sin esfuerzo: el paciente no dispara' : null);
      ctx.examMode = true;
      plots.renderPlots();
      expect(cinta()).toBeNull();
    }
  });
});

it('CUR-12 · la ayuda de los cursores se lee: hereda el color del inspector, no el de la página clara', () => {
  const css = readFileSync('src/ui/styles/08-minimal.css', 'utf8');
  expect(/\.inspector-hint \{\s*color: ([^;]+);/.exec(css)?.[1]).toBe('inherit');
});
