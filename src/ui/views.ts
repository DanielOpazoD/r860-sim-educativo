/** Vistas del monitor (curvas, básica, bucles, datos, tendencias, registro, resumen) y escala del monitor en la ventana. */
import type { AppContext, ViewId } from './context';
import { $, $$ } from './dom';
import { isMobile } from './labels';
import { setCanvasLogicalSize } from '../render/canvas';
import { savePrefs, type Pantalla } from './prefs';

export const VIEWS: ViewId[] = ['waves', 'basic', 'loops', 'data', 'trends', 'log'];

export interface Views {
  readonly view: ViewId;
  /** Cambiar de vista nunca toca el borrador de edición: el editor sigue abierto sobre la nueva vista. */
  switchView(v: string): void;
  /** Lo elegido para «Curvas y datos»: curvas grandes o la pantalla completa del equipo. */
  readonly pantalla: Pantalla;
  /** Las curvas grandes están a la vista: sólo en «Curvas y datos», en escritorio y con el motor (no en una fotografía). */
  readonly curvasGrandes: boolean;
  setPantalla(p: Pantalla): void;
  /** Vuelve a decidir la disposición (cambió la vista, la anchura o se abrió una fotografía de referencia). */
  aplicarPantalla(): void;
  /** Escala el monitor de 1120 px a la anchura disponible y observa cambios de tamaño. */
  initMonitorScale(): void;
}

/** Tamaño real de las curvas en la pantalla del equipo (px lógicos): el del marcado de #waves-canvas. */
export const LIENZO_EQUIPO = { w: 608, h: 491 } as const;
/**
 * Tamaño lógico de cada lienzo, en la pantalla del equipo (el de su marcado) y en el teléfono. Allí el monitor va a 0,55–0,6 y
 * una letra de 11 px salía a 6: la misma caja (07-movil-vertical.css) se dibuja en menos píxeles lógicos y la letra queda en
 * 9 o 10.
 */
const LIENZOS: Record<string, { equipo: [number, number]; telefono: [number, number] }> = {
  '#waves-canvas': { equipo: [LIENZO_EQUIPO.w, LIENZO_EQUIPO.h], telefono: [400, 300] },
  '#trends-canvas': { equipo: [934, 432], telefono: [400, 380] },
  '#pv-canvas': { equipo: [455, 380], telefono: [420, 289] },
  '#fv-canvas': { equipo: [455, 380], telefono: [420, 289] },
};
/**
 * Curvas grandes: el monitor llena la ventana y su tamaño lógico sale del sitio que haya. Con al menos 960 × 600 px lógicos
 * caben las teclas y las cifras; por encima de 1,25 las letras ya no crecen y lo que sobra es para las curvas.
 */
const MINIMO = { w: 960, h: 600 } as const;
const ESCALA_MAXIMA = 1.25;
export function medidaCurvasGrandes(ancho: number, alto: number): { k: number; w: number; h: number } {
  const k = Math.max(0.1, Math.min(ancho / MINIMO.w, alto / MINIMO.h, ESCALA_MAXIMA));
  return { k, w: ancho / k, h: alto / k };
}

export function createViews(ctx: AppContext, inicial: Pantalla = 'curvas'): Views {
  let view: ViewId = 'waves';
  let pantalla: Pantalla = inicial;
  let curvasGrandes = false;
  let escalar = (): void => {};
  function aplicarPantalla(): void {
    curvasGrandes = pantalla === 'curvas' && view === 'waves' && !isMobile() && !ctx.fixtureId;
    $('#workspace').classList.toggle('curvas-grandes', curvasGrandes);
    $('#numeric-density').hidden = view !== 'waves' || curvasGrandes;
    const boton = $<HTMLButtonElement>('#screen-toggle');
    const rotulo = curvasGrandes ? 'Equipo completo' : 'Curvas grandes';
    (boton.querySelector('span') as HTMLElement).textContent = rotulo;
    boton.title = curvasGrandes
      ? 'Muestra la pantalla completa del ventilador, con sus vistas y mandos'
      : 'Agranda las curvas y deja sólo las cifras esenciales';
    boton.hidden = isMobile() || !!ctx.fixtureId;
    escalar();
    // Las casillas visibles cambian: la entrada de Tab a la rejilla se vuelve a elegir.
    ctx.setTileDensity();
  }
  return {
    get view() {
      return view;
    },
    get pantalla() {
      return pantalla;
    },
    get curvasGrandes() {
      return curvasGrandes;
    },
    setPantalla(p) {
      pantalla = p;
      if (!ctx.fixtureId) savePrefs({ pantalla });
      aplicarPantalla();
    },
    aplicarPantalla,
    switchView(v) {
      if (!(VIEWS as string[]).includes(v)) return;
      view = v as ViewId;
      for (const e of $$('[data-view-panel]')) e.classList.toggle('active', e.dataset.viewPanel === v);
      for (const b of $$('[data-view]')) {
        b.classList.toggle('chosen', b.dataset.view === v);
        b.setAttribute('aria-pressed', String(b.dataset.view === v));
      }
      aplicarPantalla();
      ctx.lesson.flags[v] = true;
      ctx.markDirty();
      ctx.updateUI();
      if (!ctx.fixtureId) savePrefs({ view });
    },
    initMonitorScale() {
      const resize = (): void => {
        const e = $('#screen-window'),
          m = $('#monitor'),
          lienzo = $<HTMLCanvasElement>('#waves-canvas');
        if (curvasGrandes) {
          const t = medidaCurvasGrandes(e.clientWidth, e.clientHeight);
          m.style.width = `${t.w}px`;
          m.style.height = `${t.h}px`;
          m.style.transform = `scale(${t.k})`;
          m.style.setProperty('--escala', String(t.k));
          e.style.height = '';
          // El lienzo se dibuja al tamaño de su caja: las letras conservan su cuerpo y las curvas ganan el sitio.
          setCanvasLogicalSize(lienzo, lienzo.offsetWidth, lienzo.offsetHeight);
          ctx.markDirty();
          return;
        }
        m.style.width = '';
        m.style.height = '';
        const donde = isMobile() ? 'telefono' : 'equipo';
        for (const [id, tam] of Object.entries(LIENZOS)) setCanvasLogicalSize($<HTMLCanvasElement>(id), ...tam[donde]);
        // El monitor mide 1120 px lógicos en escritorio; en teléfono es vertical y más estrecho (styles/07-movil-vertical.css),
        // así que la escala sale de su anchura real y no de un literal.
        const k = e.clientWidth / (m.offsetWidth || 1120);
        m.style.transform = `scale(${k})`;
        m.style.setProperty('--escala', String(k));
        // Con el monitor vertical su alto depende del contenido: la ventana mide lo que mide el monitor escalado.
        // Se mide el rectángulo ya escalado (fraccionario): offsetHeight × k redondea y dejaba 1 px del monitor fuera.
        // La ventana lleva borde y su alto (border-box) tiene que sumarlo para que el monitor no lo pise.
        e.style.height = isMobile() ? `${m.getBoundingClientRect().height + (e.offsetHeight - e.clientHeight)}px` : '';
        ctx.markDirty();
      };
      const ro = new ResizeObserver(resize);
      ro.observe($('#screen-window'));
      ro.observe($('#monitor'));
      // En curvas grandes el lienzo también cambia solo: la ventana de bloqueo ensancha la columna de cifras.
      ro.observe($('#waves-canvas'));
      escalar = resize;
      window.matchMedia('(max-width:700px)').addEventListener('change', aplicarPantalla);
      aplicarPantalla();
    },
  };
}
