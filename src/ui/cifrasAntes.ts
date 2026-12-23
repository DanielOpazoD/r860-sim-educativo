/**
 * Cifras «antes»: lo que marcaba el monitor justo antes del último cambio, para leer su efecto en números igual que la
 * curva «Antes» lo enseña en la forma. Vive y muere con esa curva (la fija y la quita `plotsView`). Funciones puras.
 */
import { formatNumber } from '../domain/units';
import type { EngineFrame } from '../engine/simulator';
import { decimalesMostrados, METRICS, metricSample, metricValue, type MetricSpec } from './metricsTable';

export type CifrasAntes = ReadonlyMap<string, number>;

/** Las que el equipo promedia en el último minuto (URM SW10 13-23 y 13-24). */
const DE_UN_MINUTO: ReadonlySet<string> = new Set(['mve', 'rr', 'mveSpont', 'rrSpont']);
/** Ese minuto y la respiración que cruza su borde (ms). */
const MINUTO_MS = 70_000;
/**
 * Un bloqueo de 3 s alarga su ciclo y baja la FR y el VMesp del monitor durante un minuto (15 → 13 en SC-01): decir
 * «antes 15» le echaría la culpa al ajuste. Mientras el bloqueo esté en el promedio, esas cifras no se comparan.
 */
const conBloqueoEnElMinuto = (fr: EngineFrame): boolean =>
  !!fr.procedure.hold || Object.values(fr.procedure.last).some((h) => !!h && (h.completedAtMs ?? -Infinity) > fr.simTimeMs - MINUTO_MS);

/**
 * Las cifras vigentes del cuadro, en unidades de pantalla. Una antigua no describe lo que había antes del cambio. Las de un
 * bloqueo (Pplat, ΔP, Cstat) son las de la última medición: así la siguiente se lee contra ella aunque entre las dos se
 * haya cambiado más de un ajuste.
 */
export function fotoDeCifras(fr: EngineFrame): CifrasAntes {
  const foto = new Map<string, number>();
  const bloqueo = conBloqueoEnElMinuto(fr);
  for (const m of METRICS) {
    if (bloqueo && DE_UN_MINUTO.has(m.key)) continue;
    const v = metricValue(fr, m);
    if (v !== null && metricSample(fr, m.key)?.quality === 'valid') foto.set(m.key, v);
  }
  return foto;
}

/** Volúmenes: el sensor de flujo los mueve ±2,4 % de una respiración a otra sin que cambie nada (medido en SC-01 y SC-16). */
const CON_RUIDO: ReadonlySet<string> = new Set(['vte', 'mve', 'mveSpont']);

/**
 * «antes 15», o null si la cifra no ha cambiado de verdad: ha de moverse al menos un paso de lectura (con holgura para el
 * redondeo: subir la PEEP de 5 a 6 mide 0,99) y salir de lo que oscila sola. Lo que sigue igual no dice nada.
 */
export function rotuloAntes(m: MetricSpec, antes: number | undefined, ahora: number | null): string | null {
  if (antes === undefined || ahora === null) return null;
  const texto = formatNumber(antes, decimalesMostrados(m, antes));
  const decimales = decimalesMostrados(m, ahora);
  if (texto === formatNumber(ahora, decimales)) return null;
  const minimo = Math.max(0.8 * 10 ** -decimales, (CON_RUIDO.has(m.key) ? 0.05 : 0.02) * Math.abs(antes));
  return Math.abs(ahora - antes) >= minimo ? `antes ${texto}` : null;
}

/** Lo que dice la casilla de `m` en este cuadro frente a la foto de antes del cambio, o null. */
export function cifraAntes(fr: EngineFrame, m: MetricSpec, foto: CifrasAntes | null): string | null {
  if (!foto || (DE_UN_MINUTO.has(m.key) && conBloqueoEnElMinuto(fr))) return null;
  return rotuloAntes(m, foto.get(m.key), metricValue(fr, m));
}
