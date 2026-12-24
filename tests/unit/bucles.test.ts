import { describe, expect, it } from 'vitest';
import { arrowIndices, drawGauge, drawLoop, type Point } from '../../src/render/plots';

// Las flechas de sentido del bucle van al 20 %, 50 % y 80 % del ciclo; con menos de 8 muestras no hay tangente fiable.
describe('arrowIndices · flechas de sentido del bucle', () => {
  it('devuelve tres posiciones repartidas por el ciclo', () => {
    expect(arrowIndices(100)).toEqual([20, 50, 80]);
    expect(arrowIndices(250)).toEqual([50, 125, 200]);
  });

  it('con menos de 8 muestras no dibuja flechas', () => {
    expect(arrowIndices(7)).toEqual([]);
    expect(arrowIndices(0)).toEqual([]);
  });
});

/** Lienzo falso que anota los puntos de cada trazo (con la recta de cierre, si se cerró) y los textos. */
function lienzo(w: number, h: number) {
  (globalThis as { window?: { devicePixelRatio: number } }).window ??= { devicePixelRatio: 1 };
  const trazos: { x: number; y: number }[][] = [],
    textos: string[] = [];
  let camino: { x: number; y: number }[] = [];
  const punto = (x: number, y: number): unknown => camino.push({ x, y });
  const propias: Record<string, unknown> = {
    beginPath: () => (camino = []),
    moveTo: punto,
    lineTo: punto,
    closePath: () => camino.push({ ...camino[0]! }),
    stroke: () => trazos.push([...camino]),
    fillText: (s: string) => textos.push(s),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
  };
  const ctx = new Proxy(propias, { get: (t, p) => t[p as string] ?? (() => undefined), set: () => true });
  const el = { getAttribute: (a: string) => String(a === 'width' ? w : h), getContext: () => ctx };
  return { el: el as unknown as HTMLCanvasElement, trazos, numeros: () => textos.filter((t) => /^-?\d/.test(t)) };
}

/** Un ciclo de 200 muestras: el volumen sube hasta 500 mL y baja hasta `fin`; su primera muestra trae `arrastre`. */
const ciclo = (id: number, arrastre: number, fin = 0, hasta = 200): Point[] =>
  Array.from({ length: hasta }, (_, i): Point => {
    const v = i < 100 ? i * 5 : 500 - ((500 - fin) * (i - 100)) / 99;
    return [id * 4 + i * 0.02, 5 + Math.max(0, v) * 0.03, i < 100 ? 30 : -30, i ? v : arrastre, 0, id];
  });

describe('BUC-01 · el bucle sólo dibuja señal', () => {
  const senal = (trazos: { x: number; y: number }[][]) => trazos.filter((t) => t.length > 20);

  it('sin recta de cierre con la respiración en curso, ni diagonal desde el volumen del ciclo anterior', () => {
    // El volumen avanza 5 mL por muestra: 2 o 3 px en su eje.
    for (const [tipo, eje] of [
      ['pv', 'y'],
      ['fv', 'x'],
    ] as const) {
      const { el, trazos } = lienzo(455, 380);
      drawLoop(el, [...ciclo(1, 0), ...ciclo(2, 480, 0, 150)], null, 5, 500, tipo);
      const saltos = senal(trazos).map((t) => Math.max(...t.slice(1).map((p, i) => Math.abs(p[eje] - t[i]![eje]))));
      expect(saltos, tipo).toHaveLength(2); // el previo y el actual
      expect(Math.max(...saltos), tipo).toBeLessThan(10);
    }
  });

  it('se apoya en 0; si el volumen baja de verdad, el eje llega hasta él y la traza no se recorta', () => {
    const pasivo = lienzo(455, 380);
    drawLoop(pasivo.el, [...ciclo(1, 0), ...ciclo(2, 0)], null, 5, 500, 'pv');
    expect(pasivo.numeros()).toEqual(['0', '15', '30', '0', '150', '300', '450', '600']);
    const apilado = lienzo(455, 380);
    drawLoop(apilado.el, [...ciclo(1, 0, -450), ...ciclo(2, 0)], null, 5, 500, 'pv');
    expect(apilado.numeros()).toEqual(['0', '15', '30', '-600', '-300', '0', '300', '600']);
    expect(Math.max(...senal(apilado.trazos).flatMap((t) => t.map((p) => p.y)))).toBeLessThanOrEqual(380 - 36);
  });
});

it('la barra de presión rotula cada marca con su valor exacto (80 en tercios decía 27 y 53)', () => {
  for (const [pmax, marcas] of [
    [40, ['0', '20', '40', '60']],
    [60, ['0', '20', '40', '60', '80']],
    [85, ['0', '25', '50', '75', '100']],
  ] as const) {
    const { el, numeros } = lienzo(140, 490);
    drawGauge(el, { paw: 5, pmax, ppeak: null, peep: 5, standby: false, vteMl: null, fio2Pct: null });
    expect(numeros(), `Pmáx ${pmax}`).toEqual(marcas);
  }
});
