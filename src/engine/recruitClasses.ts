import type { PatientParams } from '../domain/types';

/** Una clase de unidades reclutables: su peso en la capacidad ganable y su par de umbrales de distensión (cmH₂O). */
export interface RecruitClass {
  w: number;
  pOpen: number;
  pClose: number;
}

/** Número máximo de clases que admite `recruit.dist.n` (la validación lo comprueba). */
export const MAX_RECRUIT_CLASSES = 12;

/**
 * Cuantil de la normal estándar (aproximación racional de Acklam, sin refinar). Los cuantiles de hasta 12 clases caen en
 * su región central (p entre 0,024 y 0,976), donde es exacta a la sexta decimal; en las colas yerra ≈ 1e-5.
 */
export function normalQuantile(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.928510446969, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549671010422303, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const [a0, a1, a2, a3, a4, a5] = a as [number, number, number, number, number, number];
  const [b0, b1, b2, b3, b4] = b as [number, number, number, number, number];
  const [c0, c1, c2, c3, c4, c5] = c as [number, number, number, number, number, number];
  const [d0, d1, d2, d3] = d as [number, number, number, number];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c0 * q + c1) * q + c2) * q + c3) * q + c4) * q + c5) / ((((d0 * q + d1) * q + d2) * q + d3) * q + 1);
  }
  if (p > 1 - pl) return -normalQuantile(1 - p);
  const q = p - 0.5,
    r = q * q;
  return ((((((a0 * r + a1) * r + a2) * r + a3) * r + a4) * r + a5) * q) / (((((b0 * r + b1) * r + b2) * r + b3) * r + b4) * r + 1);
}

/**
 * Clases de unidades reclutables del paciente. Sin `dist` (o con n = 1) es UNA clase con el par `pOpen`/`pClose` y todo
 * el peso: el modelo de siempre, aritmética incluida. Con `dist`, n clases de igual peso en los cuantiles (k − ½)/n de
 * dos normales centradas en `pOpen` y `pClose` con las desviaciones declaradas (Crotti 2001 las midió normales, por
 * separado). El emparejamiento comonótono es nuestro (P, E-139), no de Crotti: la unidad que necesita más presión para
 * abrir es también la que se cierra antes, como cabría esperar de las regiones dependientes. Cada cierre queda al menos
 * 1 cmH₂O bajo su apertura y no baja de 0; cada apertura no baja de 1.
 */
export function recruitClasses(rc: Pick<NonNullable<PatientParams['recruit']>, 'pOpen' | 'pClose' | 'dist'>): RecruitClass[] {
  const n = rc.dist ? Math.min(MAX_RECRUIT_CLASSES, Math.max(1, Math.round(rc.dist.n))) : 1;
  if (n === 1 || !rc.dist) return [{ w: 1, pOpen: rc.pOpen, pClose: rc.pClose }];
  const { pOpenSd, pCloseSd } = rc.dist;
  return Array.from({ length: n }, (_, k) => {
    const z = normalQuantile((k + 0.5) / n);
    const pOpen = Math.max(1, rc.pOpen + pOpenSd * z);
    const pClose = Math.max(0, Math.min(pOpen - 1, rc.pClose + pCloseSd * z));
    return { w: 1 / n, pOpen, pClose };
  });
}
