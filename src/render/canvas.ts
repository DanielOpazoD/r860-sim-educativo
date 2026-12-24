import { MON, MON_FS, PLOT_TEXT_COLORS, type PasoTipo } from './monitorPalette';

/** Primitivas de dibujo en canvas: montaje del lienzo a la densidad de la pantalla, líneas y texto en un paso de la escala. */

export const setups = new WeakMap<HTMLCanvasElement, { w: number; h: number; dpr: number; ctx: CanvasRenderingContext2D }>();

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export const nice = (value: number, steps: number[]): number =>
  steps.find((x) => x >= value) ?? Math.ceil(value / (steps[steps.length - 1] as number)) * (steps[steps.length - 1] as number);

/**
 * Dónde rotular el eje de un bucle: en cuartos si caen en números redondos (0 · 5 · 10 · 15 · 20) y, si no, en mitades;
 * más el suelo si baja de 0. Un eje simétrico, igual a cada lado del 0. Con cuartos siempre se leía 0 · 9 · 18 · 26 · 35:
 * números redondeados junto a una línea que no era la suya.
 */
export function marcasEje(min: number, max: number): number[] {
  if (min === -max) return [min, min / 2, 0, max / 2, max];
  const partes = (max / 4) % (max < 300 ? 5 : 50) === 0 ? [1 / 4, 1 / 2, 3 / 4, 1] : [1 / 2, 1];
  return [...(min < 0 ? [min] : []), 0, ...partes.map((p) => max * p)];
}

export function context(canvas: HTMLCanvasElement) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const previo = setups.get(canvas);
  // La densidad cambia al llevar la ventana a otra pantalla (o con el zoom del navegador): el lienzo se rehace a la nueva,
  // o la curva queda borrosa o se dibuja a otra escala. El tamaño lógico es el del primer montaje: el atributo `width`
  // ya refleja el lienzo multiplicado.
  if (!previo || previo.dpr !== dpr) {
    const w = previo?.w ?? Number(canvas.getAttribute('width')),
      h = previo?.h ?? Number(canvas.getAttribute('height'));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    setups.set(canvas, { w, h, dpr, ctx: previo?.ctx ?? (canvas.getContext('2d', { alpha: true }) as CanvasRenderingContext2D) });
  }
  const o = setups.get(canvas)!;
  o.ctx.setTransform(o.dpr, 0, 0, o.dpr, 0, 0);
  o.ctx.clearRect(0, 0, o.w, o.h);
  return o;
}

/**
 * Cambia el tamaño lógico de un lienzo (en «Curvas grandes» las curvas llenan el sitio que haya, en vez de los 608 × 491 de
 * la pantalla del equipo). Devuelve si cambió: el lienzo queda en blanco y quien llama tiene que redibujar.
 */
export function setCanvasLogicalSize(canvas: HTMLCanvasElement, w: number, h: number): boolean {
  if (w < 1 || h < 1 || (canvasLogicalWidth(canvas) === w && canvasLogicalHeight(canvas) === h)) return false;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  setups.set(canvas, { w, h, dpr, ctx: setups.get(canvas)?.ctx ?? (canvas.getContext('2d', { alpha: true }) as CanvasRenderingContext2D) });
  return true;
}

export function line(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string = MON.lineaPorOmision,
  width = 0.6,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  paso: PasoTipo = 'xs',
  color: string = PLOT_TEXT_COLORS.tickCurvas,
  align: CanvasTextAlign = 'left',
  weight = 'normal',
): void {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.font = `${weight} ${MON_FS[paso]}px Arial,sans-serif`;
  ctx.fillText(s, x, y);
}

/**
 * Ancho lógico de un lienzo de curvas. No se puede leer del atributo `width`: al preparar el lienzo se reescribe con el
 * ancho en píxeles de dispositivo (608 × 2 en una pantalla de alta densidad), y el puntero convertía con el doble de
 * ancho: el cursor caía unos 0,2 s más allá en el centro de la ventana en cualquier Retina o teléfono.
 */
export function canvasLogicalWidth(canvas: HTMLCanvasElement): number {
  return setups.get(canvas)?.w ?? Number(canvas.getAttribute('width'));
}

/** Alto lógico de un lienzo de curvas: por lo mismo que `canvasLogicalWidth`, no se lee del atributo `height`. */
export function canvasLogicalHeight(canvas: HTMLCanvasElement): number {
  return setups.get(canvas)?.h ?? Number(canvas.getAttribute('height'));
}
