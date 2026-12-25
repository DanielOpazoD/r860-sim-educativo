/**
 * Gasometría del modelo en el panel lateral: su título y, debajo, una línea con PaCO₂, pH y SaO₂. El valor al inicio («88 →
 * 84») y la trayectoria de la PaCO₂ aparecen después de un cambio (ajuste o paciente), que es cuando dicen algo, en sitio que
 * ya tenían: el panel no se mueve bajo el cursor. PaO₂ y P/F, y gasto, PAM y entrega de
 * O₂, viven en «Datos del modelo», junto a la salvedad de que el modelo llega a su equilibrio ≈ 10 veces más deprisa que
 * un paciente; en el panel sólo salen cuando el caso abierto las juzga (`cifrasDelCaso`). El equipo no la mide: se rotula
 * «modelo» y nunca va al monitor.
 */
import { formatTexto as f } from '../domain/units';
import { EQUILIBRIUM_WINDOW_S } from '../engine/gasExchange';
import type { Scenario } from '../scenarios';
import type { AppContext } from './context';
import { $, element } from './dom';

interface Punto {
  /** Tiempo simulado (s). */
  t: number;
  paco2: number;
}
/** Una muestra cada 2 s simulados; al pasar del máximo se diezma y la curva conserva su forma. */
const PASO_S = 2;
const MAX_PUNTOS = 400;
const SVG = 'http://www.w3.org/2000/svg';

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** Cifras de la gasometría que sólo salen en el panel cuando el caso las juzga: P/F (con la PaO₂) y la circulación. */
export type CifraDelCaso = 'pf' | 'hemo';
const CIFRA_DEL_CRITERIO: Record<string, CifraDelCaso> = { pafiEqMin: 'pf', do2EqMin: 'hemo' };
/** Las cifras que el caso necesita ver para resolverse, según los criterios que lo juzgan (CC-04: P/F y DO₂; CC-10: P/F). */
export function cifrasDelCaso(sc: Scenario): Set<CifraDelCaso> {
  return new Set((sc.clinical?.criteria ?? []).flatMap((c) => (CIFRA_DEL_CRITERIO[c.test] ? [CIFRA_DEL_CRITERIO[c.test]!] : [])));
}

/** Trayectoria de la PaCO₂ en miniatura: lo ocurrido, el punto de ahora y la marca del último cambio. */
function tendencia(puntos: Punto[], cambioS: number | null, resumen: string): SVGSVGElement {
  const W = 120,
    H = 18,
    PAD = 2;
  // Sin proporción fija: en un panel angosto la tendencia cede ancho y se estira, no se encoge entera.
  const raiz = svg('svg', {
    viewBox: `0 0 ${W} ${H}`,
    preserveAspectRatio: 'none',
    class: 'gas-trend',
    role: 'img',
    'aria-label': resumen,
  });
  const t0 = puntos[0]!.t;
  const t1 = Math.max(puntos.at(-1)!.t, t0 + 60);
  const valores = puntos.map((p) => p.paco2);
  const lo = Math.min(...valores) - 1,
    hi = Math.max(...valores) + 1;
  const x = (t: number): number => PAD + ((W - 2 * PAD) * (t - t0)) / (t1 - t0);
  const y = (v: number): number => H - PAD - ((H - 2 * PAD) * (v - lo)) / (hi - lo);
  if (cambioS !== null && cambioS > t0) {
    raiz.append(svg('line', { x1: x(cambioS), x2: x(cambioS), y1: 0, y2: H, class: 'gas-trend-change' }));
  }
  raiz.append(
    svg('polyline', { points: puntos.map((p) => `${x(p.t).toFixed(1)},${y(p.paco2).toFixed(1)}`).join(' '), class: 'gas-trend-line' }),
  );
  const ultimo = puntos.at(-1)!;
  raiz.append(svg('circle', { cx: x(ultimo.t), cy: y(ultimo.paco2), r: 2, class: 'gas-trend-now' }));
  return raiz;
}

export function createGasView(ctx: AppContext): { render(): void } {
  let inicio: { paco2: number; ph: number; pao2: number } | null = null;
  /** El modelo ya fijó el equilibrio inicial: el valor del inicio no se mueve más. */
  let fijado = false;
  /** Cifras que enseñan ahora su valor del inicio. */
  const conInicio = new Set<string>(),
    /** Cuándo (s) se escribieron iguales por última vez las que por eso perdieron su valor del inicio. */
    escritasIgual = new Map<string, number>();
  let puntos: Punto[] = [];
  let firma = '';

  function registrar(): void {
    const fr = ctx.frame;
    const g = fr?.truth.gas;
    if (!fr || !g) return;
    // Las banderas de la lección se borran al llegar el primer cuadro de una sesión nueva: sin la suya, la historia es de otra.
    // El nombre del escenario no sirve: cambia antes que el cuadro, y el del paciente anterior dibujaba una subida falsa.
    if (ctx.lesson.flags.gasometria !== true) {
      ctx.lesson.flags.gasometria = true;
      inicio = null;
      fijado = false;
      conInicio.clear();
      escritasIgual.clear();
      puntos = [];
    }
    const t = fr.simTimeMs / 1000;
    // Mientras el modelo fija el equilibrio inicial, lo de ahora es lo basal. Lo cierra la primera respiración que termina
    // pasado ese plazo, no el reloj: con él, CC-05 empezaba con un escalón de 88 a 86 que nadie había causado.
    const o = fr.truth.oxy;
    if (o && !fijado) {
      inicio = { paco2: g.paco2, ph: g.ph, pao2: o.pao2 };
      puntos = [];
      fijado = (fr.trends.at(-1)?.tMs ?? 0) >= EQUILIBRIUM_WINDOW_S * 1000;
    }
    const ultimo = puntos.at(-1);
    if (!ultimo || t - ultimo.t >= PASO_S) {
      puntos.push({ t, paco2: g.paco2 });
      if (puntos.length > MAX_PUNTOS) puntos = puntos.filter((_, i) => i % 2 === 0 || i === puntos.length - 1);
    }
  }

  function render(): void {
    registrar();
    const g = ctx.frame?.truth.gas ?? null;
    const o = ctx.frame?.truth.oxy ?? null;
    const h = ctx.frame?.truth.circ ?? null;
    const host = $('#case-gas');
    if (!g || !o || !inicio) {
      if (firma !== '—') {
        firma = '—';
        host.replaceChildren(
          element(
            'div',
            'gas-card',
            element('header', 'gas-head', element('span', 'gas-title', 'Gasometría'), element('small', 'gas-tag', 'modelo')),
          ),
        );
      }
      return;
    }
    const contexto = ctx.lesson.context();
    const cambioMs = contexto ? Math.max(contexto.patientChangeMs, contexto.settingsChangeMs) : -1;
    const cambioS = cambioMs >= 0 ? cambioMs / 1000 : null;
    // El valor del inicio sale con un cambio de verdad y se queda hasta deshacerse la mitad: la PaCO₂ oscila unas décimas en cada
    // respiración y, decidido por la cifra redondeada, «42 → 41» aparecía y desaparecía moviendo la fila.
    // Tampoco «38 → 38»: se quita en cuanto las dos se escriben igual, y para volver piden medio umbral más o llevar
    // 15 s escribiéndose distintas: oscilando junto al redondeo, la flecha aparecía y desaparecía con cada respiración.
    const ahoraS = ctx.frame!.simTimeMs / 1000;
    for (const [nombre, antes, ahora, minimo, decimales] of [
      ['PaCO₂', inicio.paco2, g.paco2, 1, 0],
      ['pH', inicio.ph, g.ph, 0.02, 2],
      ['PaO₂', inicio.pao2, o.pao2, 2, 0],
    ] as const) {
      const d = Math.abs(ahora - antes);
      const igual = f(antes, decimales) === f(ahora, decimales);
      if (igual && (conInicio.has(nombre) || escritasIgual.has(nombre))) escritasIgual.set(nombre, ahoraS);
      if (cambioS === null || d < minimo / 2 || igual) conInicio.delete(nombre);
      else if (d >= minimo * 1.5 || (d >= minimo && ahoraS - (escritasIgual.get(nombre) ?? -Infinity) >= 15)) {
        conInicio.add(nombre);
        escritasIgual.delete(nombre);
      }
    }
    const cifras = cifrasDelCaso(ctx.scenario);
    const pct = (s: number): string => f(s * 100, 0);
    const nueva = JSON.stringify([
      f(inicio.paco2, 0),
      f(inicio.ph, 2),
      f(g.paco2, 0),
      f(g.ph, 2),
      pct(o.sao2),
      [...conInicio],
      cifras.has('pf') ? [f(inicio.pao2, 0), f(o.pao2, 0), f(o.pafi, 0)] : null,
      cifras.has('hemo') && h ? [f(h.cardiacOutputLMin, 1), f(h.mapMmHg, 0), f(h.do2MlMin, 0)] : null,
      cambioS !== null ? puntos.length : 0,
      cambioS,
    ]);
    if (nueva === firma) return;
    firma = nueva;

    const conTitulo = (el: HTMLElement, titulo: string): HTMLElement => {
      el.title = titulo;
      return el;
    };
    // «88 → 84»: el valor al inicio y el de ahora.
    const cifra = (nombre: string, ahora: string, unidad: string, alInicio = ''): HTMLElement =>
      element(
        'span',
        'gas-now',
        element('small', '', nombre),
        ' ',
        ...(conInicio.has(nombre) ? [conTitulo(element('small', 'gas-start', `${alInicio} →`), 'Al inicio'), ' '] : []),
        element('b', '', ahora),
        unidad ? element('small', '', ` ${unidad}`) : '',
      );
    const cabeza = element('span', 'gas-head', element('span', 'gas-title', 'Gasometría'), element('small', 'gas-tag', 'modelo'));
    if (cambioS !== null && puntos.length > 1)
      cabeza.append(tendencia(puntos, cambioS, `PaCO₂ de ${f(inicio.paco2, 0)} al inicio a ${f(g.paco2, 0)} mmHg ahora.`));
    const nodos: HTMLElement[] = [
      cabeza,
      // Sin «mmHg»: con la unidad, la línea no cabía en el panel (346 px) y la SaO₂ bajaba a otra. Es la de siempre.
      cifra('PaCO₂', f(g.paco2, 0), '', f(inicio.paco2, 0)),
      cifra('pH', f(g.ph, 2), '', f(inicio.ph, 2)),
      cifra('SaO₂', pct(o.sao2), '%'),
    ];
    if (cifras.has('pf')) {
      // «P/F», la abreviatura de la cabecera: con «PaO₂/FiO₂» la fila se parte en dos en el panel estrecho.
      const abreviatura = element('abbr', 'gas-abbr', 'P/F');
      abreviatura.title = 'PaO₂/FiO₂ (mmHg)';
      const pf = element('span', 'gas-now', element('small', '', abreviatura), ' ', element('b', '', f(o.pafi, 0)));
      nodos.push(element('span', 'gas-fila', cifra('PaO₂', f(o.pao2, 0), 'mmHg', f(inicio.pao2, 0)), pf));
    }
    if (cifras.has('hemo') && h)
      nodos.push(
        element(
          'span',
          'gas-fila gas-hemo',
          conTitulo(cifra('GC', f(h.cardiacOutputLMin, 1), 'L/min'), 'Gasto cardíaco del modelo'),
          conTitulo(cifra('PAM', f(h.mapMmHg, 0), 'mmHg'), 'Presión arterial media del modelo'),
          conTitulo(cifra('DO₂', f(h.do2MlMin, 0), 'mL/min'), 'Entrega de O₂: gasto × contenido arterial de O₂'),
        ),
      );
    host.replaceChildren(element('div', 'gas-card', ...nodos));
  }

  return { render };
}
