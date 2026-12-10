import { describe, expect, it } from 'vitest';
import { sigmoidPressure, type SigmoidPV } from '../../src/engine/patient';

/**
 * BM-RD · banco previo, AISLADO del motor: ¿un continuo de umbrales de apertura y cierre, sobre la sigmoide de Venegas,
 * da una «mejor PEEP» en la titulación decremental y una rama incremental por debajo (histéresis)?
 *
 * El motor (0.9.3) tiene UN par de umbrales por paciente: en CC-04 la Cstat decremental es una meseta (42 de 20 a 8) y
 * la incremental una escalera de un solo peldaño. Aquí se modelan N clases de unidades reclutables, cada una con su
 * pOpen y su pClose, repartidas en los cuantiles de una normal y emparejadas de forma comonótona (la unidad que abre
 * tarde cierra pronto: las regiones dependientes, con más presión superpuesta, piden más para abrir y colapsan antes;
 * decisión propia, P: las fuentes dan las distribuciones, no el emparejamiento). Valores P de la distribución, en los rangos de Crotti (2001): apertura de ≈ 5 a ≈ 45 cmH₂O
 * con la mayoría entre 20 y 30, cierre de ≈ 0 a ≈ 15.
 *
 * Mecánica: la misma de `patient.ts` —capacidad de la sigmoide b·(1 + frac·Σ wᵢ·rᵢ), apertura y cierre exponenciales
 * según la distensión elástica estática Pel − P0— pero con un rᵢ por clase. Volumen controlado a flujo constante,
 * espiración pasiva por R, bloqueo inspiratorio de 3 s y Cstat = VT / (Pplat − Pel teleespiratoria).
 */

interface Clase {
  w: number;
  pOpen: number;
  pClose: number;
}
interface Pulmon {
  sigmoid: SigmoidPV;
  p0: number;
  frac: number;
  clases: Clase[];
  tauOpenS: number;
  tauCloseS: number;
  r: number; // cmH₂O·s/L, inspiratoria y espiratoria
}

/** Cuantil de la normal estándar (Acklam, error < 1e-9). */
function probit(p: number): number {
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549671010422303, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) /
      ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1)
    );
  }
  if (p > 1 - pl) return -probit(1 - p);
  const q = p - 0.5,
    r = q * q;
  return (
    ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) /
    (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1)
  );
}

/** N clases de igual peso en los cuantiles (k − ½)/N de dos normales, emparejadas de forma comonótona. */
function clasesNormales(n: number, open: { mu: number; sd: number }, close: { mu: number; sd: number }): Clase[] {
  return Array.from({ length: n }, (_, k) => {
    const z = probit((k + 0.5) / n);
    const pOpen = open.mu + open.sd * z;
    const pClose = Math.max(0, Math.min(pOpen - 1, close.mu + close.sd * z));
    return { w: 1 / n, pOpen, pClose };
  });
}

class Banco {
  v = 0;
  rec: number[];
  constructor(readonly p: Pulmon) {
    this.rec = p.clases.map(() => 0);
  }
  escala(): number {
    let s = 0;
    for (let i = 0; i < this.rec.length; i++) s += this.p.clases[i]!.w * this.rec[i]!;
    return 1 + this.p.frac * s;
  }
  pel(v = this.v): number {
    return sigmoidPressure({ ...this.p.sigmoid, b: this.p.sigmoid.b * this.escala() }, this.p.p0, v);
  }
  /** Abre o cierra cada clase un tramo dt según la distensión de ahora: la misma regla que `recruitStep`, por clase. */
  reclutar(dt: number): void {
    const pdist = this.pel() - this.p.p0;
    this.p.clases.forEach((c, i) => {
      if (pdist > c.pOpen) this.rec[i] = 1 - (1 - this.rec[i]!) * Math.exp(-dt / this.p.tauOpenS);
      else if (pdist < c.pClose) this.rec[i] = this.rec[i]! * Math.exp(-dt / this.p.tauCloseS);
    });
  }
  /** Fracción de la capacidad ganable abierta (0–1). */
  abierta(): number {
    return (this.escala() - 1) / this.p.frac;
  }
  /** Volumen de equilibrio a una presión dada con la reclutación vigente (bisección sobre Pel). */
  volumenA(paw: number): number {
    let lo = -5,
      hi = 10;
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      if (this.pel(m) < paw) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  }
  /** Mantiene una presión de vía aérea (CPAP) durante `s` segundos, con la vía aérea por R. */
  presion(paw: number, s: number, dt = 0.005): void {
    for (let t = 0; t < s; t += dt) {
      this.v += (dt * (paw - this.pel())) / this.p.r;
      this.reclutar(dt);
    }
  }
  /**
   * Una respiración en volumen control: inspiración a flujo constante, `holdS` de bloqueo opcional y espiración pasiva
   * hasta la PEEP. Devuelve la Cstat (L/cmH₂O) si hubo bloqueo.
   */
  respirar(vt: number, fr: number, peep: number, holdS = 0, dt = 0.005): number | null {
    const tTot = 60 / fr,
      ti = tTot / 3;
    const pee = this.pel();
    const q = vt / ti;
    for (let t = 0; t < ti; t += dt) {
      this.v += q * dt;
      this.reclutar(dt);
    }
    let cstat: number | null = null;
    if (holdS > 0) {
      for (let t = 0; t < holdS; t += dt) this.reclutar(dt);
      cstat = vt / (this.pel() - pee);
    }
    for (let t = 0; t < tTot - ti; t += dt) {
      this.v += (dt * (peep - this.pel())) / this.p.r;
      this.reclutar(dt);
    }
    return cstat;
  }
  /** Ventila `s` segundos a una PEEP y mide la Cstat con un bloqueo de 3 s. */
  escalon(vt: number, fr: number, peep: number, s: number): number {
    for (let t = 0; t < s; t += 60 / fr) this.respirar(vt, fr, peep);
    return this.respirar(vt, fr, peep, 3)!;
  }
}

/** Titulación decremental: reclutamiento (CPAP 40 durante 40 s) y PEEP de 24 a 6 en pasos de 2, 30 s por escalón. */
function decremental(p: Pulmon, vt: number, fr: number, rm = 40): Map<number, { cstat: number; r: number }> {
  const b = new Banco(p);
  b.v = b.volumenA(6);
  for (let t = 0; t < 60; t += 60 / fr) b.respirar(vt, fr, 6);
  b.presion(rm, 40);
  const out = new Map<number, { cstat: number; r: number }>();
  for (let peep = 24; peep >= 6; peep -= 2) out.set(peep, { cstat: b.escalon(vt, fr, peep, 30), r: b.abierta() });
  return out;
}

/** Titulación incremental desde un pulmón recién ventilado a PEEP 6: de 6 a 24 en pasos de 2, 30 s por escalón. */
function incremental(p: Pulmon, vt: number, fr: number): Map<number, { cstat: number; r: number }> {
  const b = new Banco(p);
  b.v = b.volumenA(6);
  // Sin historia: abiertas sólo las clases cuya apertura ya supera la distensión de reposo (`recruitmentAtRest`).
  p.clases.forEach((c, i) => (b.rec[i] = 6 - p.p0 > c.pOpen ? 1 : 0));
  b.v = b.volumenA(6);
  for (let t = 0; t < 60; t += 60 / fr) b.respirar(vt, fr, 6);
  const out = new Map<number, { cstat: number; r: number }>();
  for (let peep = 6; peep <= 24; peep += 2) out.set(peep, { cstat: b.escalon(vt, fr, peep, 30), r: b.abierta() });
  return out;
}

/**
 * Parámetros P del banco (los que pasarían al caso). Pulmón cerrado: sigmoide b 1,5 L, c 10, d 13 — compliance máxima
 * b/4d ≈ 29 mL/cmH₂O en c y codo superior (c + 1,32·d) en ≈ 27 cmH₂O, dentro de los 26 ± 6 de Roupie (1995).
 * Capacidad ganable frac 0,7 (abierto del todo, ≈ 49 mL/cmH₂O en c), en 9 clases: apertura N(24, 10) cmH₂O (cuantiles
 * de 8 a 40), cierre N(7, 4) (de 0,6 a 13,4), comonótonas. VT 400 mL, FR 20, R 10 cmH₂O·s/L, τ de apertura 0,6 s y de
 * cierre 8 s (las de CC-04).
 */
const PULMON_DISTRIBUIDO: Pulmon = {
  sigmoid: { b: 1.5, c: 10, d: 13 },
  p0: 0,
  frac: 0.7,
  clases: clasesNormales(9, { mu: 24, sd: 10 }, { mu: 7, sd: 4 }),
  tauOpenS: 0.6,
  tauCloseS: 8,
  r: 10,
};
/** El mismo pulmón con UN par de umbrales (el modelo de hoy): la mediana de cada distribución. */
const PULMON_UN_UMBRAL: Pulmon = { ...PULMON_DISTRIBUIDO, clases: [{ w: 1, pOpen: 24, pClose: 7 }] };

const VT = 0.4,
  FR = 20;

type Titulacion = Map<number, { cstat: number; r: number }>;
/** PEEP de la Cstat máxima de una titulación. */
function mejorPeep(t: Titulacion): number {
  let mejor = [...t.keys()][0]!;
  for (const [peep, x] of t) if (x.cstat > t.get(mejor)!.cstat) mejor = peep;
  return mejor;
}

function tabla(nombre: string, dec: Map<number, { cstat: number; r: number }>, inc: Map<number, { cstat: number; r: number }>): string {
  const filas = [...dec.keys()]
    .sort((a, b) => b - a)
    .map((peep) => {
      const d = dec.get(peep)!,
        i = inc.get(peep)!;
      return `  PEEP ${String(peep).padStart(2)} | dec ${(d.cstat * 1000).toFixed(1).padStart(5)} (r ${d.r.toFixed(2)}) | inc ${(i.cstat * 1000).toFixed(1).padStart(5)} (r ${i.r.toFixed(2)})`;
    });
  return [`${nombre} · Cstat mL/cmH₂O (r = fracción ganable abierta)`, ...filas].join('\n');
}

describe('BM-RD · reclutamiento distribuido (banco aislado, condición previa)', () => {
  /*
   * Resultado (FASE 1 superada), 9 clases, Cstat en mL/cmH₂O:
   *   PEEP      24  22  20  18  16  14  12  10   8   6
   *   decrem.   27  31  34  38  41  44  44  43  42  38   (máximo en 12: 43,9; ×1,27 sobre PEEP 20 y ×1,15 sobre PEEP 6)
   *   increm.   25  29  30  34  35  35  34  36  34  33   (siempre por debajo: histéresis)
   * A la izquierda del máximo las clases se cierran una a una (r de 1,00 a 0,48 entre 14 y 6); a la derecha, la
   * sigmoide sobredistiende. Con UN par de umbrales y la misma sigmoide también hay un máximo, pero es un acantilado:
   * todo abierto hasta 8 y medio pulmón cerrado a 6; y la incremental es un peldaño. Sin sigmoide (CC-04) la decremental
   * es una meseta. Sensibilidad: el máximo interior ≥ 10 % aguanta media de apertura 22–26, DE 8–12, cierre 6–8 ± 3–5 y
   * frac 0,6–0,8; la histéresis estricta en PEEP 24 no siempre (con todo abierto las dos ramas se juntan arriba).
   */
  it('N clases: máximo interior de Cstat en la decremental (≥ 10 % sobre PEEP 20 y PEEP 6) e histéresis', () => {
    const dec = decremental(PULMON_DISTRIBUIDO, VT, FR);
    const inc = incremental(PULMON_DISTRIBUIDO, VT, FR);
    const t = tabla('9 clases', dec, inc); // la tabla va en el mensaje de cada fallo
    const mejor = mejorPeep(dec);
    const cMax = dec.get(mejor)!.cstat;
    expect(mejor, t).toBeGreaterThan(6);
    expect(mejor, t).toBeLessThan(20);
    expect(cMax, t).toBeGreaterThanOrEqual(1.1 * dec.get(20)!.cstat);
    expect(cMax, t).toBeGreaterThanOrEqual(1.1 * dec.get(6)!.cstat);
    for (const [peep, x] of inc) expect(x.cstat, `PEEP ${peep}\n${t}`).toBeLessThan(dec.get(peep)!.cstat);
    // El desreclutamiento es gradual: la fracción abierta baja en al menos cuatro escalones seguidos.
    const r = [14, 12, 10, 8, 6].map((p) => dec.get(p)!.r);
    for (let i = 1; i < r.length; i++) expect(r[i]!, t).toBeLessThan(r[i - 1]! - 0.05);
  });

  it('el máximo interior no depende de un ajuste fino de la distribución', () => {
    for (const [mo, so, mc, sc, frac] of [
      [22, 8, 6, 3, 0.7],
      [26, 10, 8, 4, 0.7],
      [24, 12, 7, 5, 0.7],
      [24, 10, 7, 4, 0.6],
      [24, 10, 8, 4, 0.8],
    ] as const) {
      const p = { ...PULMON_DISTRIBUIDO, frac, clases: clasesNormales(9, { mu: mo, sd: so }, { mu: mc, sd: sc }) };
      const dec = decremental(p, VT, FR);
      const cMax = dec.get(mejorPeep(dec))!.cstat;
      expect(cMax, JSON.stringify([mo, so, mc, sc, frac])).toBeGreaterThanOrEqual(1.1 * dec.get(20)!.cstat);
      expect(cMax, JSON.stringify([mo, so, mc, sc, frac])).toBeGreaterThanOrEqual(1.1 * dec.get(6)!.cstat);
    }
  });

  it('con un solo par de umbrales el desreclutamiento es un acantilado y la incremental un peldaño', () => {
    const dec = decremental(PULMON_UN_UMBRAL, VT, FR);
    const inc = incremental(PULMON_UN_UMBRAL, VT, FR);
    const t = tabla('1 clase', dec, inc);
    // Entre 20 y 8 todo sigue abierto: lo único que mueve la Cstat es la sigmoide; a 6, el cierre de golpe.
    for (let peep = 8; peep <= 20; peep += 2) expect(dec.get(peep)!.r, t).toBeGreaterThan(0.95);
    expect(dec.get(6)!.r, t).toBeLessThan(0.5);
    expect(mejorPeep(dec), t).toBe(8);
    // La incremental abre de una vez: cerrada a 8, casi toda abierta a 16.
    expect(inc.get(8)!.r, t).toBe(0);
    expect(inc.get(16)!.r, t).toBeGreaterThan(0.95);
  });
});
