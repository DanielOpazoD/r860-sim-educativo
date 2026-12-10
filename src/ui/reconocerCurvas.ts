/**
 * Práctica «Reconocer curvas»: una serie de seis curvas en orden aleatorio por semilla. Cada una carga un escenario con
 * la lectura en vivo apagada y deja ver la curva hasta 25 s; el alumno elige qué ve en una lista fija y, al responder,
 * la curva muestra la marca de lo que había y el panel la frase de la lectura en vivo con las cifras de esa respiración.
 * Una pantalla, una pregunta, un botón.
 *
 * Los ítems no se describen: se leen. Cada uno está atado al motor por LEC-RC (tests/unit/reconocerCurvas.test.ts):
 * con varias semillas, en cada instante de la ventana la curva visible (12 s) contiene la lectura esperada y ninguna de
 * las otras respuestas de la lista, salvo las que el ítem acepta también (`tambien`), que son la misma cosa vista
 * desde otro lado. Un tipo que no lo cumple con todas las semillas no entra.
 */
import type { VcSettings } from '../domain/types';
import { warmUpEndMs } from '../engine/clock';
import { mulberry32 } from '../engine/sensors';
import { findScenario } from '../scenarios';
import { loadCurvasProgress, recordCurvasRespuesta, recordCurvasSerie } from './caseProgress';
import type { AppContext } from './context';
import { element } from './dom';
import type { CargaEscenario } from './instructorPanel';
import { FLUJO_FIN_ESP_LPM, lecturaAutoPeep, type Lectura, type LecturaKind } from './lecturaEnVivo';
import type { FinEspiracion, PlotsView } from './plotsView';

/** Lo que el alumno puede responder: las asincronías de la lectura en vivo y el aire atrapado. */
export type TipoCurva =
  Extract<LecturaKind, 'doble' | 'inefectivo' | 'autodisparo' | 'hambre' | 'cicladoPrecoz' | 'cicladoTardio' | 'reverso'> | 'atrapado';

/** La lista fija de respuestas, en el orden en que se muestra: primero las de disparo, después las de flujo y ciclado. */
export const TIPOS_CURVA: readonly TipoCurva[] = [
  'doble',
  'inefectivo',
  'autodisparo',
  'atrapado',
  'hambre',
  'cicladoPrecoz',
  'cicladoTardio',
  'reverso',
];

export const NOMBRE_CURVA: Record<TipoCurva, string> = {
  doble: 'Doble disparo',
  inefectivo: 'Esfuerzo inefectivo',
  autodisparo: 'Autodisparo',
  atrapado: 'Aire atrapado',
  hambre: 'Hambre de flujo',
  cicladoPrecoz: 'Ciclado precoz',
  cicladoTardio: 'Ciclado tardío',
  reverso: 'Disparo reverso',
};

export interface ItemCurva {
  tipo: TipoCurva;
  escenario: string;
  /** Ajustes que sustituyen a los del escenario en este ítem. */
  ajustes?: Partial<VcSettings>;
  /**
   * Otras lecturas que aparecen en la misma curva y valen como respuesta: son la misma cosa vista desde otro lado (el
   * ciclado precoz es lo que produce el doble disparo).
   */
  tambien?: readonly TipoCurva[];
}

/**
 * Un ítem por tipo. Lo medido al elegirlos (semillas 1, 2, 3, 7 y 11; ventana de 12 s antes a 30 s después del
 * calentamiento): SC-18 da 8 dobles y 8 ciclados precoces y nada más; SC-05, 8 inefectivos; SC-22, 11 autodisparos;
 * SC-03, flujo final ≤ −18 L/min en 17 de 17 respiraciones; SC-26, sólo hambre de flujo; SC-27, sólo ciclado precoz;
 * SC-20, sólo ciclados tardíos. SC-24 a su FR 30 da el disparo reverso, pero también aire atrapado en 21 de 21
 * respiraciones (−12 L/min al final): el ítem tendría dos respuestas, así que se programa a FR 20, donde el reverso
 * sigue en todas y el flujo final se queda en −1,8 L/min. La ventana termina a los 37 s, antes del cambio de latencia
 * de los 40 s.
 */
export const ITEMS_CURVA: readonly ItemCurva[] = [
  { tipo: 'doble', escenario: 'SC-18', tambien: ['cicladoPrecoz'] },
  { tipo: 'inefectivo', escenario: 'SC-05' },
  { tipo: 'autodisparo', escenario: 'SC-22' },
  { tipo: 'atrapado', escenario: 'SC-03' },
  { tipo: 'hambre', escenario: 'SC-26' },
  { tipo: 'cicladoPrecoz', escenario: 'SC-27' },
  { tipo: 'cicladoTardio', escenario: 'SC-20' },
  { tipo: 'reverso', escenario: 'SC-24', ajustes: { rr: 20 } },
];

/**
 * Lo que la interfaz dice del escenario de cada curva: el nombre de varios es la respuesta («Disparo reverso», «Hambre de
 * flujo», «Ciclado precoz») y se ve en la barra superior; la descripción y la reflexión la explican.
 */
export const PRESENTACION_CURVA = {
  name: 'Práctica · Reconocer curvas',
  description: 'Una curva de la práctica: el nombre del escenario se oculta hasta responder.',
  observe: 'Nombra lo que ves en la curva y compruébalo con la marca.',
  caution: 'Escenario sintético de la práctica; las lecturas son las de la lectura en vivo, una ayuda docente.',
  question: '¿Qué ves en la curva?',
  answer: 'La respuesta y su porqué aparecen en el panel al responder.',
} as const;

/** Curvas por serie. */
export const SERIE_ITEMS = 6;
/** Segundos de curva nueva que deja ver cada ítem antes de pausarse (además de los 12 s que ya se ven al cargarlo). */
export const VENTANA_S = 25;
/** Ventana de la curva por omisión (s): lo que se ve en cada instante. */
export const VISIBLE_S = 12;

/** Las seis curvas de una serie: tipos distintos, en orden aleatorio por la semilla. */
export function serieDeCurvas(semilla: number): ItemCurva[] {
  const azar = mulberry32(semilla);
  const items = [...ITEMS_CURVA];
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [items[i], items[j]] = [items[j] as ItemCurva, items[i] as ItemCurva];
  }
  return items.slice(0, SERIE_ITEMS);
}

/** Semilla del motor para el ítem `i` de la serie: cambia el ruido del sensor y la variabilidad del esfuerzo. */
export function semillaDelItem(semilla: number, i: number): number {
  return (semilla + 7919 * (i + 1)) >>> 0;
}

/** Programación con que arranca el ítem: la del perfil, la del escenario y la del ítem encima. */
export function ajustesDelItem(item: ItemCurva, defaults: VcSettings): VcSettings {
  return { ...defaults, ...(findScenario(item.escenario)?.settings ?? {}), ...(item.ajustes ?? {}) };
}

/** Instante (s simulados) en que el ítem empieza a verse: el final del calentamiento del motor. */
export function inicioDelItem(item: ItemCurva, defaults: VcSettings): number {
  return warmUpEndMs(ajustesDelItem(item, defaults).rr) / 1000;
}

export type Veredicto = 'ok' | 'tambien' | 'no';

export function juzgarCurva(item: ItemCurva, elegida: TipoCurva): Veredicto {
  if (elegida === item.tipo) return 'ok';
  return item.tambien?.includes(elegida) ? 'tambien' : 'no';
}

export interface Retroalimentacion {
  veredicto: Veredicto;
  /** Una línea: si acertó y qué era. */
  titulo: string;
  /** La frase de la lectura en vivo, con las cifras de la respiración marcada. */
  frase: string;
}

/**
 * Lo que se dice al responder. La frase es la de la lectura en vivo para la última respiración que se ve en la curva
 * (`ahoraS` − `visibleS` a `ahoraS`) con el tipo del ítem; la marca la pone la curva.
 */
export function retroalimentacion(
  item: ItemCurva,
  elegida: TipoCurva,
  leidas: { lecturas: readonly Lectura[]; finesEsp: readonly FinEspiracion[] },
  ahoraS: number,
  visibleS = VISIBLE_S,
): Retroalimentacion {
  const veredicto = juzgarCurva(item, elegida);
  const enVista = (t: number): boolean => t >= ahoraS - visibleS && t <= ahoraS;
  let frase: string | null = null;
  if (item.tipo === 'atrapado') {
    const fin = leidas.finesEsp.filter((x) => x.flujoLpm <= -FLUJO_FIN_ESP_LPM && enVista(x.t)).at(-1);
    frase = fin ? lecturaAutoPeep(fin.flujoLpm) : null;
  } else frase = leidas.lecturas.filter((l) => l.kind === item.tipo && enVista(l.t)).at(-1)?.porque ?? null;
  const nombre = NOMBRE_CURVA[item.tipo];
  const titulo =
    veredicto === 'ok'
      ? `Correcto: ${nombre}.`
      : veredicto === 'tambien'
        ? `También vale: ${NOMBRE_CURVA[elegida]} es lo que produce el ${nombre.toLowerCase()} que marca la curva.`
        : `Era ${nombre}; elegiste ${NOMBRE_CURVA[elegida].toLowerCase()}.`;
  return { veredicto, titulo, frase: frase ?? 'Busca la marca en la curva.' };
}

export interface ReconocerCurvas {
  readonly activa: boolean;
  /** Cambia cuando el panel debe rehacerse. */
  readonly firma: string;
  /** Empieza una serie nueva (la semilla de la URL `semilla`, si la hay, o una del reloj). */
  iniciar(semilla?: number): void;
  elegir(tipo: string): void;
  responder(): void;
  /** La curva siguiente; tras la última, el resultado; desde el resultado, otra serie. */
  siguiente(): void;
  salir(): void;
  /** En cada repintado: pausa al acabar la ventana y abandona la práctica si se cargó otro escenario. */
  tick(): void;
  nodes(): HTMLElement[];
}

function boton(clase: string, texto: string, action: string): HTMLButtonElement {
  const b = element('button', clase, texto);
  b.dataset.action = action;
  return b;
}

const esTipo = (v: string): v is TipoCurva => (TIPOS_CURVA as readonly string[]).includes(v);

export function createReconocerCurvas(
  ctx: AppContext,
  deps: { plots: Pick<PlotsView, 'lecturasLeidas' | 'setPracticaCurvas'>; loadScenario(id: string, carga?: CargaEscenario): void },
): ReconocerCurvas {
  let activa = false,
    semilla = 0,
    items: ItemCurva[] = [],
    indice = 0,
    aciertos = 0,
    elegida: TipoCurva | null = null,
    retro: Retroalimentacion | null = null,
    fin = false,
    inicioS = 0,
    // El cuadro de la sesión nueva ya llegó: hasta entonces el cuadro vigente es el del ítem anterior.
    armado = false;

  const item = (): ItemCurva => items[indice] as ItemCurva;

  function cargar(): void {
    const it = item();
    elegida = null;
    retro = null;
    armado = false;
    inicioS = inicioDelItem(it, ctx.profile.defaults.settings);
    deps.plots.setPracticaCurvas({ destacar: null });
    deps.loadScenario(it.escenario, {
      ...(it.ajustes ? { ajustes: it.ajustes } : {}),
      seed: semillaDelItem(semilla, indice),
      presentacion: PRESENTACION_CURVA,
    });
  }

  function salir(): void {
    if (!activa) return;
    activa = false;
    deps.plots.setPracticaCurvas(null);
  }

  function opciones(marcar: boolean): HTMLElement {
    const it = activa && items.length ? item() : null;
    const grupo = element(
      'div',
      marcar ? 'case-options compact curvas-opciones' : 'case-options curvas-opciones',
      ...TIPOS_CURVA.map((t) => {
        const correcta = marcar && !!it && juzgarCurva(it, t) !== 'no';
        const b = element('button', `case-option${elegida === t ? ' chosen' : ''}${correcta ? ' correct' : ''}`, NOMBRE_CURVA[t]);
        b.dataset.curva = t;
        b.setAttribute('aria-pressed', String(elegida === t));
        b.disabled = marcar;
        return b;
      }),
    );
    grupo.setAttribute('role', 'group');
    grupo.setAttribute('aria-label', 'Qué ves en la curva');
    return grupo;
  }

  function cabecera(texto: string): HTMLElement {
    const volver = boton('case-back', '←', 'scenarios');
    volver.setAttribute('aria-label', 'Salir de la práctica');
    volver.title = 'Salir de la práctica';
    return element('div', 'case-top', volver, element('span', 'aula-kicker', texto));
  }

  function iniciar(s?: number): void {
    const param = Number(new URLSearchParams(globalThis.location?.search ?? '').get('semilla'));
    semilla = (s ?? (Number.isSafeInteger(param) && param > 0 ? param : Date.now())) >>> 0;
    items = serieDeCurvas(semilla);
    indice = 0;
    aciertos = 0;
    fin = false;
    activa = true;
    cargar();
  }

  return {
    get activa() {
      return activa;
    },
    get firma() {
      return activa ? JSON.stringify([semilla, indice, elegida, retro?.veredicto ?? null, fin]) : '';
    },
    iniciar,
    elegir(tipo) {
      if (!activa || retro || fin || !esTipo(tipo)) return;
      elegida = tipo;
    },
    responder() {
      if (!activa || retro || fin || !elegida) return;
      const it = item();
      retro = retroalimentacion(it, elegida, deps.plots.lecturasLeidas, ctx.simS());
      if (retro.veredicto !== 'no') aciertos++;
      recordCurvasRespuesta(it.tipo, retro.veredicto !== 'no');
      // La curva se queda quieta con la marca de lo que había: es la retroalimentación.
      deps.plots.setPracticaCurvas({ destacar: new Set([it.tipo, ...(it.tambien ?? [])]) });
      if (ctx.running) ctx.client.pause('práctica');
      ctx.markDirty();
    },
    siguiente() {
      if (!activa) return;
      if (fin) {
        iniciar();
        return;
      }
      if (!retro) return;
      if (indice + 1 < items.length) {
        indice++;
        cargar();
        return;
      }
      fin = true;
      recordCurvasSerie(aciertos, items.length);
    },
    salir,
    tick() {
      if (!activa) return;
      // Otro escenario cargado desde fuera (un caso, «Explorar libremente»): la práctica termina.
      if (ctx.scenario.id !== item().escenario) {
        salir();
        return;
      }
      const t = (ctx.frame?.simTimeMs ?? 0) / 1000;
      if (!armado && t >= inicioS - 0.05 && t <= inicioS + 1) armado = true;
      if (armado && !retro && !fin && ctx.running && t >= inicioS + VENTANA_S) ctx.client.pause('práctica');
    },
    nodes() {
      if (fin) {
        const p = loadCurvasProgress();
        const repasar = Object.entries(p.fallos)
          .filter(([t]) => esTipo(t))
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([t, n]) => `${NOMBRE_CURVA[t as TipoCurva]} (${n})`);
        const nodos: HTMLElement[] = [
          cabecera('Práctica · Reconocer curvas'),
          element('h2', 'case-title', 'Serie terminada'),
          element('p', `case-verdict ${aciertos === items.length ? 'ok' : 'revisar'}`, `${aciertos} de ${items.length}`),
        ];
        if (p.mejor)
          nodos.push(element('p', 'case-panel-lead', `Mejor serie: ${p.mejor.aciertos} de ${p.mejor.total} · ${p.series} series`));
        if (repasar.length) nodos.push(element('p', 'case-panel-lead', `Para repasar: ${repasar.join(', ')}`));
        nodos.push(element('div', 'case-actions', boton('primary-button', 'Otra serie', 'curvesNext')));
        return nodos;
      }
      const nodos: HTMLElement[] = [
        cabecera(`Práctica · Curva ${indice + 1} de ${items.length}`),
        element('h2', 'case-title', '¿Qué ves en la curva?'),
      ];
      if (!retro) {
        nodos.push(
          element('p', 'case-vignette', 'Mira las curvas: la lectura en vivo está apagada. Cuando lo tengas, elige y responde.'),
          opciones(false),
        );
        const responder = boton('primary-button', 'Responder', 'curvesAnswer');
        responder.disabled = !elegida;
        nodos.push(element('div', 'case-actions', responder));
        return nodos;
      }
      const verdict = element('p', `case-verdict ${retro.veredicto === 'no' ? 'revisar' : 'ok'}`, retro.titulo);
      verdict.setAttribute('role', 'status');
      nodos.push(
        verdict,
        element('p', 'case-vignette curvas-frase', retro.frase),
        opciones(true),
        element('div', 'case-actions', boton('primary-button', indice + 1 < items.length ? 'Siguiente' : 'Ver resultado', 'curvesNext')),
      );
      return nodos;
    },
  };
}
