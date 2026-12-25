/**
 * Dónde se escribe cada rótulo sobre la curva: sin pisar a otro, sin tapar un punto y sin tachar la traza; si no cabe, no se
 * escribe. Geometría pura, en píxeles del lienzo: aquí no se dibuja nada.
 */
import { MON_FS } from './monitorPalette';

/** Ancho del hueco que el barrido abre por delante de la traza (px del lienzo). */
export const HUECO_BARRIDO = 8;

/**
 * ¿Toca un rótulo el hueco del barrido, que está en `cursor` (null si no lo hay)? El hueco borra lo que pisa y el rótulo se
 * leería cortado («in esp.»): se escribe entero cuando la traza ya lo ha dejado atrás.
 */
export const pisaHueco = (x0: number, x1: number, cursor: number | null): boolean =>
  cursor !== null && x0 < cursor + HUECO_BARRIDO + 2 && x1 > cursor - 2;

/** Caja de un rótulo ya escrito sobre la curva: extremos en x y línea base; `texto`, para las pruebas. */
export interface LabelBox {
  x0: number;
  x1: number;
  y: number;
  texto?: string;
  /** Alto, si no es el de una línea de texto: el punto de una marca, la columna de la meseta. */
  alto?: number;
}

/** ¿Pisa un rótulo de alto `height` con línea base `y`, entre x0 y x1, alguno de los ya escritos? (4 px de aire). */
export function pisaAlguno(taken: readonly LabelBox[], x0: number, x1: number, y: number, height: number): boolean {
  return taken.some((b) => x0 < b.x1 + 4 && x1 > b.x0 - 4 && y - height < b.y + 2 && y + 2 > b.y - (b.alto ?? height));
}

/** Lo que un rótulo nuevo tiene que respetar: lo ya escrito, la traza y los bordes del panel. */
export interface Estorbos {
  escritos: readonly LabelBox[];
  segments: { x: number; y: number }[][];
  x0: number;
  x1: number;
  ytop: number;
  ybottom: number;
  /** Alto de una línea de texto. */
  alto: number;
}

/** Los sitios donde un rótulo cabe entero sin tocar otro ni un punto, en su orden; `limpio`, si además no tacha la traza. */
function sitiosLibres<T extends LabelBox>(candidatos: readonly T[], e: Estorbos): { caja: T; limpio: boolean }[] {
  return candidatos
    .filter(
      (c) => c.x0 >= e.x0 && c.x1 <= e.x1 && c.y - e.alto >= e.ytop && c.y <= e.ybottom && !pisaAlguno(e.escritos, c.x0, c.x1, c.y, e.alto),
    )
    .map((caja) => ({ caja, limpio: !!cajaVelo(e.segments, caja.x0 + 1, caja.x1, caja.y, 1) }));
}

/**
 * La regla de sitio de todos los rótulos de la curva: de sus candidatos, en orden de preferencia, el primero que cabe entero,
 * no pisa nada y no tacha la traza. Si ninguno está limpio, el primero que sólo cruza la traza (salvo `cruzando` = false).
 * Encima de otro rótulo o de un punto, nunca: null, y queda la marca sin nombre.
 */
export function elegirSitio<T extends LabelBox>(candidatos: readonly T[], e: Estorbos, cruzando = true): T | null {
  const libres = sitiosLibres(candidatos, e);
  return (libres.find((s) => s.limpio) ?? (cruzando ? libres[0] : undefined))?.caja ?? null;
}

/** La caja de un punto: más estrecha que él, o los 4 px de aire de los rótulos entre sí dejarían lejos el nombre que tiene al lado. */
export const cajaPunto = (x: number, y: number): LabelBox => ({ x0: x - 1, x1: x + 1, y: y + 3, alto: 6 });

/** Un punto de presión (Ppico, Pplat, PEEPtot), en píxeles del lienzo, con el ancho de su nombre. */
export interface PuntoPresion {
  x: number;
  y: number;
  ancho: number;
}

/** Lo que cuesta cada defecto al repartir los nombres de las presiones; el orden de preferencia sólo desempata. */
const COSTE_PRESION = { sinNombre: 3, tachado: 1, juntoAOtro: 0.5, orden: 0.01 } as const;

/**
 * Los nombres de las presiones, repartidos a la vez: cada uno encima o debajo de su punto, a su derecha o a su izquierda, o una
 * línea más allá. Un nombre sólo queda más cerca de otro punto que del suyo si el otro también lleva nombre y los dos están en
 * el orden de sus presiones: «Pplat 19» solo, junto al punto de la Ppico, dice lo que no es. null: no cabe.
 */
export function repartirPresiones(puntos: readonly PuntoPresion[], e: Estorbos): (LabelBox | null)[] {
  const linea = e.alto + 3;
  const sitios = puntos.map(({ x, y, ancho }, k) => {
    const encima = Math.max(e.ytop + e.alto, y - 4),
      debajo = Math.min(e.ybottom, y + linea);
    const cajas = [encima, debajo, Math.max(e.ytop + e.alto, encima - linea), Math.min(e.ybottom, debajo + linea)].flatMap((yy) => {
      // Junto al borde del panel, corrido lo justo para caber, si por encima o por debajo no tapa su punto.
      const libra = yy <= y - 4 || yy >= y + linea;
      return [libra ? Math.min(x + 5, e.x1 - ancho) : x + 5, libra ? Math.max(x - 5 - ancho, e.x0) : x - 5 - ancho].map((x0): LabelBox => ({
        x0,
        x1: x0 + ancho,
        y: yy,
      }));
    });
    const otros = puntos.filter((_, j) => j !== k).map((p) => cajaPunto(p.x, p.y));
    return [...sitiosLibres(cajas, { ...e, escritos: [...e.escritos, ...otros] }), null];
  });
  const lejos = (c: LabelBox, p: PuntoPresion): number => Math.hypot(Math.max(c.x0 - p.x, p.x - c.x1, 0), c.y - e.alto / 2 + 1 - p.y);
  let mejor: (LabelBox | null)[] = puntos.map(() => null),
    menor = Infinity;
  const probar = (elegidas: (LabelBox | null)[], coste: number): void => {
    if (coste >= menor) return;
    const n = elegidas.length;
    if (n < puntos.length) {
      sitios[n]!.forEach((s, k) => {
        if (!s) probar([...elegidas, null], coste + COSTE_PRESION.sinNombre);
        else if (
          !pisaAlguno(
            elegidas.filter((c) => c !== null),
            s.caja.x0,
            s.caja.x1,
            s.caja.y,
            e.alto,
          )
        )
          probar([...elegidas, s.caja], coste + (s.limpio ? 0 : COSTE_PRESION.tachado) + k * COSTE_PRESION.orden);
      });
      return;
    }
    let total = coste;
    for (const [a, c] of elegidas.entries())
      for (const [b, otra] of elegidas.entries()) {
        if (!c || a === b || lejos(c, puntos[b]!) >= lejos(c, puntos[a]!) - 0.5) continue;
        if (!otra || (otra.y - c.y) * (puntos[b]!.y - puntos[a]!.y) <= 0) return;
        total += COSTE_PRESION.juntoAOtro;
      }
    if (total < menor) [mejor, menor] = [elegidas, total];
  };
  probar([], 0);
  return mejor;
}

/** Alto que ocupa la traza (en píxeles del lienzo) entre x0 y x1, o null si allí no pasa: cuenta todo tramo que lo cruce. */
export function traceSpan(segments: { x: number; y: number }[][], x0: number, x1: number): [number, number] | null {
  let lo = Infinity,
    hi = -Infinity;
  for (const seg of segments)
    for (let k = 0; k < seg.length; k++) {
      const p = seg[k]!,
        q = seg[k + 1] ?? p;
      if (Math.max(p.x, q.x) < x0 || Math.min(p.x, q.x) > x1) continue;
      lo = Math.min(lo, p.y, q.y);
      hi = Math.max(hi, p.y, q.y);
    }
  return lo <= hi ? [lo, hi] : null;
}

/**
 * Caja del velo de un rótulo pequeño, o null si la traza pasa por ella: un texto claro sobre el relleno de la curva no se
 * lee, pero la curva manda y nada la tapa. `pie`: cuánto baja de la línea base (0 si el rótulo se apoya en una línea).
 */
export function cajaVelo(
  segments: { x: number; y: number }[][],
  x0: number,
  x1: number,
  y: number,
  pie = 3,
): { x: number; y: number; w: number; h: number } | null {
  const caja = { x: x0 - 2, y: y - MON_FS['2xs'] + 1, w: x1 - x0 + 4, h: MON_FS['2xs'] - 1 + pie };
  const span = traceSpan(segments, caja.x, caja.x + caja.w);
  // Media anchura del trazo (1,8 px) de margen.
  return span && span[0] < caja.y + caja.h + 1 && span[1] > caja.y - 1 ? null : caja;
}

/** Geometría de la meseta en el panel de presión, en píxeles del lienzo. */
export interface GeometriaMeseta {
  xInicio: number;
  xOclusion: number;
  xFin: number;
  yPico: number;
  yPlat: number;
  yPeep: number;
  /** Anchos de los rótulos rq, dp y peep. */
  anchos: { rq: number; dp: number; peep: number };
  /** La ΔP restó la PEEP total: sin su nombre la resta no sale, porque la línea de PEEP es la programada. */
  conPeepTotal?: boolean;
  /** Alto de una línea de texto. */
  alto: number;
  /** Límites del área de trazado. */
  x0: number;
  x1: number;
  ytop: number;
  ybottom: number;
}

/** Dónde van los corchetes: su columna, el lado de sus rótulos y la caja de cada rótulo. */
export interface ColocacionMeseta {
  xCorchete: number;
  lado: 'derecha' | 'izquierda';
  /** null si no cabe sin tapar otro rótulo o un punto: queda su corchete, sin nombre. */
  rq: LabelBox | null;
  dp: LabelBox | null;
  /** null si no cabe limpio: queda su punto, y la línea de PEEP ya lleva nombre. */
  peep: LabelBox | null;
  /** La caja de los dos corchetes: tampoco debe tapar un rótulo. */
  columna: LabelBox;
  /** Lo que no se pudo evitar (0 en la colocación buena): ver `COSTE`. */
  choques: number;
}

/** Lo que cuesta cada estorbo al colocar la meseta. Escribir encima de otro rótulo o de un punto no tiene precio: no se hace. */
const COSTE = { columnaSobreRotulo: 25, sinNombre: 10, fueraDeTramo: 4, traza: 1, sinPeep: 0.5, otroLado: 0.25 } as const;

/**
 * Regla de colocación de los corchetes. Se prueban tres columnas, en este orden: justo después de la meseta con los
 * rótulos a la derecha (el hueco de la espiración); al final de la meseta con los rótulos a la izquierda, encima y
 * debajo de la meseta; y antes del inicio de la respiración, con los rótulos a la izquierda. En cada una, cada rótulo
 * va a media altura de su corchete o, si ahí estorba, una o dos líneas más allá o al otro lado de la columna. Como los demás
 * rótulos de la curva, nunca encima de otro (`ocupados`: «Inicio», «Ppico», la marca de un modo) ni de un punto; y «R·Q» nunca
 * por debajo de la meseta ni «ΔP» por encima, que junto al corchete del otro dicen lo que no es. La «PEEPe» sólo se escribe
 * donde cabe limpia; la «PEEPtot», la que restó la ΔP, siempre que se pueda. Gana la primera columna sin choques; si ninguna
 * lo logra, la que menos estorba (`COSTE`).
 */
export function colocarMeseta(
  g: GeometriaMeseta,
  ocupados: readonly LabelBox[],
  traza: (x0: number, x1: number) => [number, number] | null = () => null,
): ColocacionMeseta {
  const paso = g.alto + 3;
  const candidatas: { xCorchete: number; lado: 'derecha' | 'izquierda' }[] = [
    { xCorchete: g.xFin + 6, lado: 'derecha' },
    { xCorchete: g.xFin - 3, lado: 'izquierda' },
    { xCorchete: g.xInicio - 6, lado: 'izquierda' },
  ];
  // A media altura de cada corchete; si los dos tramos son cortos y los rótulos se tocarían, se separan.
  let yRq = (g.yPico + g.yPlat) / 2 + g.alto / 2 - 1,
    yDp = (g.yPlat + g.yPeep) / 2 + g.alto / 2 - 1;
  if (yDp - yRq < paso) {
    const medio = (yRq + yDp) / 2;
    yRq = medio - paso / 2;
    yDp = medio + paso / 2;
  }
  let mejor: ColocacionMeseta | null = null;
  for (const c of candidatas) {
    const colocados: LabelBox[] = [];
    const columna: LabelBox = { x0: c.xCorchete, x1: c.xCorchete, y: g.yPeep + 3, alto: g.yPeep - g.yPico + 6 };
    // Un punto no estorba a la columna: el de PEEPtot está en el nivel donde ella acaba.
    let total = COSTE.columnaSobreRotulo * ocupados.filter((b) => !b.alto && pisaAlguno([columna], b.x0, b.x1, b.y, g.alto)).length;
    /** El mejor sitio de un rótulo entre las alturas `ys`, a este lado de la columna o al otro; null si en todos tapa algo. */
    const poner = (ancho: number, ys: number[], arriba: number, abajo: number): { sitio: LabelBox; coste: number } | null => {
      let elegido: { sitio: LabelBox; coste: number } | null = null;
      for (const lado of ['derecha', 'izquierda'] as const)
        for (const [k, y] of ys.entries()) {
          const x0 = lado === 'derecha' ? c.xCorchete + 8 : c.xCorchete - 7 - ancho,
            sitio = { x0, x1: x0 + ancho, y },
            centro = y - g.alto / 2 + 1;
          if (x0 < g.x0 + 1 || sitio.x1 > g.x1 - 1 || y - g.alto < g.ytop || y > g.ybottom - 1 || centro < arriba) continue;
          if (pisaAlguno([...ocupados, ...colocados], x0, sitio.x1, y, g.alto)) continue;
          const span = traza(x0, sitio.x1);
          const coste =
            (lado === c.lado ? 0 : COSTE.otroLado) +
            (k && centro > abajo ? COSTE.fueraDeTramo : 0) +
            (span && span[0] < y + 1 && span[1] > y - g.alto - 1 ? COSTE.traza : 0);
          if (!elegido || coste < elegido.coste) elegido = { sitio, coste };
        }
      return elegido;
    };
    const anotar = (r: { sitio: LabelBox; coste: number } | null, sin: number): LabelBox | null => {
      total += r?.coste ?? sin;
      if (r) colocados.push(r.sitio);
      return r?.sitio ?? null;
    };
    // Arrimadas al borde del panel: con la Ppico cerca del techo, «R·Q» se quedaba sin nombre teniendo sitio (SC-P en el teléfono).
    const enPanel = (y: number): number => Math.min(g.ybottom - 1, Math.max(g.ytop + g.alto, y));
    const enOrden = (y: number, orden: number[]): number[] => orden.map((k) => enPanel(y + k * paso));
    const rq = anotar(
      poner(
        g.anchos.rq,
        enOrden(yRq, [0, -1, 1, -2]).filter((y) => y - g.alto / 2 + 1 <= g.yPlat + 2),
        -Infinity,
        Infinity,
      ),
      COSTE.sinNombre,
    );
    const dp = anotar(poner(g.anchos.dp, enOrden(yDp, [0, 1, -1, 2]), g.yPlat - 2, g.yPeep + 2), COSTE.sinNombre);
    // La marca de la PEEP, justo bajo su nivel; si no cabe, encima. La total, además, a su altura o una línea más abajo.
    const bajo = g.yPeep + g.alto + 2;
    const p = poner(
      g.anchos.peep,
      g.conPeepTotal ? [bajo, g.yPeep - 3, g.yPeep + g.alto / 2 - 1, bajo + paso].map(enPanel) : [bajo, g.yPeep - 3],
      -Infinity,
      Infinity,
    );
    const peep = anotar(g.conPeepTotal || p?.coste === 0 ? p : null, g.conPeepTotal ? COSTE.sinNombre : COSTE.sinPeep);
    const r: ColocacionMeseta = { xCorchete: c.xCorchete, lado: c.lado, rq, dp, peep, columna, choques: total };
    if (total === 0) return r;
    if (!mejor || total < mejor.choques) mejor = r;
  }
  return mejor as ColocacionMeseta;
}
