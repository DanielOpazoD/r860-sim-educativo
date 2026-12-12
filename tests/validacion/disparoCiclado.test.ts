import { describe, expect, it } from 'vitest';
import type { EffortParams, VcSettings } from '../../src/domain/types';
import {
  asincronia,
  bancoGarnier,
  disparoYPresurizacion,
  escenario,
  esfuerzoBancoTassaux,
  informe,
  media,
  pulmonBanco,
  veredictoDE,
  type Condiciones,
} from './banco';

// VAL-01…VAL-09 · disparo, presurización y ciclado del soporte de presión frente a estudios publicados (docs/11).
// Cada cifra publicada está en el resumen de PubMed del estudio (fuentes C24–C27 de evidence.json); las condiciones
// que el resumen no da (mecánica del pulmón de banco, nivel de soporte de los pacientes) son una elección declarada.

// --- bancos de pulmón activo (Garnier 2015, Tassaux 2002) --------------------------------------------------------------

/**
 * Protocolo de Tassaux 2002 (C25): soporte 10, 15, 20 y 25 cmH₂O, esfuerzos de 5 a 25 cmH₂O con 1 s de inspiración, en
 * el pulmón normal del simulador (SC-01: C 50 mL/cmH₂O, R 10). El esfuerzo lo hacía un ventilador de UCI moviendo un
 * compartimento del banco (D): la Pmus dura el segundo de inspiración y se relaja después (`esfuerzoBancoTassaux`,
 * E-142; antes, un medio seno que ya volvía a 0 en 1 s: banco BM-CO). La subida hasta el pico, la relajación, la PEEP
 * (5) y la frecuencia (15/min) son P: el resumen no las da. Presurización en la más rápida (rampa 0), como en los
 * bancos; el disparo por flujo y el flujo de base, los del equipo por omisión.
 */
const SOPORTES = [10, 15, 20, 25] as const;
const ESFUERZOS = [5, 10, 15, 20, 25] as const;
function bancoActivo(patientId: string, ps: number, amplitude: number, extra: Partial<VcSettings> = {}): Condiciones {
  const e = escenario(patientId);
  // `shape` sólo describe el esfuerzo (pico en tiS y relajación después); la Pmus la da `esfuerzoBancoTassaux`.
  const effort: EffortParams = { enabled: true, amplitude, ratePerMin: 15, tiS: 1, phaseS: 0.5, shape: 'riseRelax' };
  return {
    patient: e.patient,
    effort,
    settings: { mode: 'CPAP_PS', psupport: ps, peep: 5, riseMs: 0, expTriggerPct: 0.25, minRate: 'off', pmax: 45, ...extra },
    formaEsfuerzo: esfuerzoBancoTassaux,
  };
}
const rejilla = <T>(f: (ps: number, a: number) => T): T[] => SOPORTES.flatMap((ps) => ESFUERZOS.map((a) => f(ps, a)));

describe('VAL · disparo y presurización (bancos de pulmón activo)', () => {
  // Garnier 2015 (C24, texto completo y suplemento; E-143): retardo inspiratorio en PSV invasiva, ID = ΔT + PD, del
  // inicio del esfuerzo a la vuelta de la Pva a la basal (la definición de `disparoYPresurizacion`), entre 75 y 149 ms
  // en 13 ventiladores de UCI (media 100 ± 20); el Engström de GE, el predecesor del R860, 91 ms. Se compara en las
  // condiciones del suplemento (`bancoGarnier`): antes se medía en el banco de Tassaux, cuyo esfuerzo sube en cuarto de
  // seno y cruza el umbral en 22 ms en vez de ≈ 40 (banco BM-RD). P: la forma de la subida ((1 − cos)/2, U-59), el
  // pulmón «normal» (el de Marjanovic 2017 en el mismo simulador, C 70 y R 5; SC-01, C 50 y R 10; el de Thille, C 100 y
  // R 5) y si la «presión inspiratoria de 12» es el soporte (12) o la presión absoluta (soporte 7): la media de las 12
  // condiciones (3 pulmones × 2 soportes × 2 esfuerzos). Tolerancia: el rango de los trece y, frente al Engström, la DE
  // entre los trece (20 ms). No es independiente del todo: el disparo y el lazo se calibraron con Thille 2009 (C04).
  const PULMONES_GARNIER = [pulmonBanco(70, 5), pulmonBanco(50, 10), pulmonBanco(100, 5)];
  const garnier = (coseno: boolean): number[] =>
    PULMONES_GARNIER.flatMap((p) =>
      [12, 7].flatMap((ps) => [10, 20].map((a) => disparoYPresurizacion(bancoGarnier(p, a, ps, { coseno })).retardoMs)),
    );
  const idGarnier = garnier(true);
  const retardo = media(idGarnier);
  it('VAL-01 · el banco mide el retardo en las 12 condiciones (validez de la comparación de abajo)', () => {
    for (const x of idGarnier) expect(x).toBeGreaterThan(0);
  });
  it('VAL-01 · retardo inspiratorio en soporte dentro del rango de 13 ventiladores de UCI (75–149 ms) y a ±20 ms del Engström de GE (91)', () => {
    informe('VAL-01', { retardoMs: retardo, min: Math.min(...idGarnier), max: Math.max(...idGarnier) });
    expect(retardo).toBeGreaterThanOrEqual(75);
    expect(retardo).toBeLessThanOrEqual(149);
    expect(Math.abs(retardo - 91)).toBeLessThanOrEqual(20);
  });
  // Guarda de la cifra de hoy (81,5 ms): el `it` de arriba seguiría verde con una deriva de 30 ms hacia arriba.
  it('VAL-01 · guarda: retardo medio entre 75 y 90 ms', () => {
    expect(retardo).toBeGreaterThanOrEqual(75);
    expect(retardo).toBeLessThan(90);
  });
  // Débil: el veredicto depende de la forma de la subida, que no está publicada (U-59). Con un cuarto de seno, la de
  // Tassaux, la P0.1 triplica la de (1 − cos)/2 y el retardo cae bajo el rango; esta guarda lo deja escrito.
  it('VAL-01 · dependencia de la forma (U-59): con la subida en cuarto de seno el retardo sale 50–70 ms, bajo el rango', () => {
    const sen = media(garnier(false));
    informe('VAL-01 cuarto de seno', { retardoMs: sen });
    expect(sen).toBeGreaterThanOrEqual(50);
    expect(sen).toBeLessThan(70);
  });

  const medidas = rejilla((ps, a) => disparoYPresurizacion(bancoActivo('SC-01', ps, a)));
  const ptp300 = media(medidas.map((m) => m.ptp300));
  const ptp500 = media(medidas.map((m) => m.ptp500));
  // El retardo del banco de Tassaux, que VAL-01 usaba hasta E-143 (64,4 ms): sólo se informa.
  informe('VAL-01 banco de Tassaux', { retardoMs: media(medidas.map((m) => m.retardoMs)) });

  // Tassaux 2002 (C25): a los 300 ms la presurización llega al 75 % del ideal con el Evita 4 y el Servo 300, al 35 % con
  // el Galileo; a los 500 ms, al 85 % y al 50 %. Tolerancia: el rango de los tres equipos de UCI. Tampoco independiente
  // del todo: la ganancia del lazo se ajustó con el PTP de 0,3 s del banco de Thille 2009 (C04), y esto es ese PTP
  // dividido por PS·0,3 s.
  it('VAL-02 · presurización a 300 y 500 ms dentro del rango de los equipos de UCI (35–75 % y 50–85 % del ideal)', () => {
    informe('VAL-02', { ptp300, ptp500 });
    expect(ptp300).toBeGreaterThanOrEqual(0.35);
    expect(ptp300).toBeLessThanOrEqual(0.75);
    expect(ptp500).toBeGreaterThanOrEqual(0.5);
    expect(ptp500).toBeLessThanOrEqual(0.85);
  });

  // Tassaux 2002 (C25), cualitativo: con cada equipo el ciclado fue tardío en el pulmón obstructivo y precoz en el
  // restrictivo. Mecánica: los perfiles rápidos del simulador, obstructivo (SC-16: C 60, Rinsp 15) y restrictivo
  // (SC-21: C 25, R 10); ciclaje 25 %, el del equipo por omisión. Retraso = ciclado − fin del tiempo inspiratorio del
  // «paciente» (1 s, donde empieza la relajación).
  const retraso = (id: string): number[] => rejilla((ps, a) => asincronia(bancoActivo(id, ps, a), 30).retrasoNeural);
  const obs = retraso('SC-16'),
    res = retraso('SC-21');
  const resumen = {
    obstructivo: media(obs),
    obsTardios: obs.filter((x) => x > 0).length,
    restrictivo: media(res),
    resPrecoces: res.filter((x) => x < 0).length,
    n: obs.length,
  };
  it('VAL-03 · el banco mide el ciclado en las 20 condiciones de cada pulmón (validez de la comparación)', () => {
    for (const x of [...obs, ...res]) expect(Number.isFinite(x)).toBe(true);
  });
  it('VAL-03 · ciclado precoz en el restrictivo en todas las condiciones del protocolo', () => {
    informe('VAL-03', resumen);
    expect(res.every((x) => x < 0)).toBe(true);
  });
  // Estuvo fuera (media −0,08 s, tardío en 3/20) con un esfuerzo en medio seno que ya volvía a 0 al acabar su segundo:
  // el flujo caía con la relajación metida dentro del tiempo inspiratorio. Con el esfuerzo sostenido hasta 1 s, como el
  // de un ventilador que mueve el banco, cicla tarde en las 20 condiciones (banco BM-CO, E-142). El margen es corto
  // (0,04 s en la peor condición): con la τ de 0,9 s de SC-16 el flujo al acabar el esfuerzo está poco por encima del 25 %.
  // El signo depende de medir desde el inicio de la relajación (1 s): desde la Pmus al 50 % sería −0,012 s (docs/11 §6).
  // Guarda de la cifra de hoy (+0,092 s): el `it` de abajo seguiría verde con una deriva hacia un ciclado más tardío
  // (presurización de 300 ms: +0,15 s).
  it('VAL-03 · guarda: en el obstructivo el retraso medio está entre +0,04 y +0,15 s', () => {
    expect(resumen.obstructivo).toBeGreaterThan(0.04);
    expect(resumen.obstructivo).toBeLessThan(0.15);
  });
  it('VAL-03 · ciclado tardío en el obstructivo: de media y en la mayoría de las condiciones', () => {
    expect(resumen.obstructivo).toBeGreaterThan(0);
    expect(resumen.obsTardios).toBeGreaterThan(resumen.n / 2);
  });
});

// --- pacientes EPOC en soporte (Tassaux 2005, Chiumello 2007) -------------------------------------------------------

/**
 * La EPOC en soporte del simulador (CC-08: C 60, Rinsp 15, Rexp 25, tubo 7,5, Pmus 7 a 22/min, Ti neural 0,8 s). El caso
 * se diseñó con Tassaux 2005 como referencia (docs/08: «1,26 → 0,25 s»): VAL-04…07 no son del todo independientes.
 */
function epoc(ps: number, ets: number): Condiciones {
  const e = escenario('CC-08');
  return { patient: e.patient, effort: e.effort, settings: { ...e.settings, psupport: ps, expTriggerPct: ets } };
}

describe('VAL · ciclado en la EPOC (Tassaux 2005)', () => {
  // Tassaux 2005 (C26): diez EPOC intubados en soporte, ciclaje al 10 y al 70 % del pico (media ± DE). El soporte de
  // los pacientes no está en el resumen: se usa el del caso, 12 cmH₂O (P).
  const e10 = asincronia(epoc(12, 0.1));
  const e70 = asincronia(epoc(12, 0.7));

  it('VAL-04 · retraso del ciclado: 1,26 ± 0,72 s con el 10 % y 0,25 ± 0,18 s con el 70 %', () => {
    const a = veredictoDE(e10.retrasoNeural, 1.26, 0.72),
      b = veredictoDE(e70.retrasoNeural, 0.25, 0.18);
    informe('VAL-04', { ets10: e10.retrasoNeural, z10: a.z, ets70: e70.retrasoNeural, z70: b.z });
    expect(Math.abs(a.z)).toBeLessThanOrEqual(2);
    expect(Math.abs(b.z)).toBeLessThanOrEqual(2);
    expect(e70.retrasoNeural).toBeLessThan(e10.retrasoNeural);
  });

  it('VAL-05 · esfuerzos sin disparo: 9 ± 5 /min con el 10 % y 2 ± 3 /min con el 70 %', () => {
    const a = veredictoDE(e10.sinDisparoMin, 9, 5),
      b = veredictoDE(e70.sinDisparoMin, 2, 3);
    informe('VAL-05', { ets10: e10.sinDisparoMin, z10: a.z, ets70: e70.sinDisparoMin, z70: b.z });
    expect(Math.abs(a.z)).toBeLessThanOrEqual(2);
    expect(Math.abs(b.z)).toBeLessThanOrEqual(2);
    expect(e70.sinDisparoMin).toBeLessThanOrEqual(e10.sinDisparoMin);
  });

  it('VAL-06 · PEEP intrínseca dinámica: 6,5 ± 2,2 con el 10 % y 4,8 ± 1,9 cmH₂O con el 70 %', () => {
    const a = veredictoDE(e10.peepiDin, 6.5, 2.2),
      b = veredictoDE(e70.peepiDin, 4.8, 1.9);
    informe('VAL-06', { ets10: e10.peepiDin, z10: a.z, ets70: e70.peepiDin, z70: b.z });
    expect(Math.abs(a.z)).toBeLessThanOrEqual(2);
    expect(Math.abs(b.z)).toBeLessThanOrEqual(2);
    expect(e70.peepiDin).toBeLessThan(e10.peepiDin);
  });

  it('VAL-07 · PTP de disparo: 2,1 ± 0,7 con el 10 % y 0,9 ± 0,8 cmH₂O·s con el 70 %', () => {
    const a = veredictoDE(e10.ptpDisparo, 2.1, 0.7),
      b = veredictoDE(e70.ptpDisparo, 0.9, 0.8);
    informe('VAL-07', { ets10: e10.ptpDisparo, z10: a.z, ets70: e70.ptpDisparo, z70: b.z });
    expect(Math.abs(a.z)).toBeLessThanOrEqual(2);
    expect(Math.abs(b.z)).toBeLessThanOrEqual(2);
    expect(e70.ptpDisparo).toBeLessThan(e10.ptpDisparo);
  });
});

describe('VAL · ciclado en la EPOC (Chiumello 2007)', () => {
  // Chiumello 2007 (C27): trece EPOC, ciclaje al 5 y al 40 % con soporte 5 y 15. Retraso = fin del flujo inspiratorio −
  // mínimo de la Pes; PEEPi dinámica. Media ± DE del resumen. PEEP externa 5, la del caso: el estudio cruzó PEEP 0 y 6 y
  // el resumen no separa las cifras por PEEP (P).
  const PUB = {
    retraso: { 5: [0.4, 0.2, 0.29, 0.16], 15: [0.93, 0.5, 0.52, 0.25] },
    peepi: { 5: [3.9, 1.8, 3.1, 2.1], 15: [2.4, 2.0, 1.7, 1.4] },
  } as const;
  const m = {
    5: [asincronia(epoc(5, 0.05)), asincronia(epoc(5, 0.4))],
    15: [asincronia(epoc(15, 0.05)), asincronia(epoc(15, 0.4))],
  } as const;

  it('VAL-08 · retraso del ciclado (fin del flujo − Pes mínima) con soporte 5 y 15, ciclaje 5 y 40 %', () => {
    for (const ps of [5, 15] as const) {
      const [m5, s5, m40, s40] = PUB.retraso[ps];
      const a = veredictoDE(m[ps][0].retrasoPes, m5, s5),
        b = veredictoDE(m[ps][1].retrasoPes, m40, s40);
      informe(`VAL-08 PS${ps}`, { ets5: m[ps][0].retrasoPes, z5: a.z, ets40: m[ps][1].retrasoPes, z40: b.z });
      expect(Math.abs(a.z), `PS ${ps}, 5 %`).toBeLessThanOrEqual(2);
      expect(Math.abs(b.z), `PS ${ps}, 40 %`).toBeLessThanOrEqual(2);
      expect(m[ps][1].retrasoPes).toBeLessThan(m[ps][0].retrasoPes);
    }
  });

  // El modelo queda dentro de ±2 DE en las cuatro condiciones, pero con soporte 15 la PEEPi SUBE al pasar del 5 al
  // 40 %, al revés que en los pacientes: con el 5 % la mitad de los esfuerzos no dispara, la frecuencia de máquina cae
  // y los que disparan llegan tras una espiración larga. Lo que está dentro va en un `it`; el sentido con soporte 15,
  // en un `it.fails` con una guarda de la cifra de hoy (+0,58 cmH₂O).
  const subidaPs15 = m[15][1].peepiDin - m[15][0].peepiDin;
  it('VAL-09 · PEEPi dinámica dentro de ±2 DE en las cuatro condiciones, y baja del 5 al 40 % con soporte 5', () => {
    for (const ps of [5, 15] as const) {
      const [m5, s5, m40, s40] = PUB.peepi[ps];
      const a = veredictoDE(m[ps][0].peepiDin, m5, s5),
        b = veredictoDE(m[ps][1].peepiDin, m40, s40);
      informe(`VAL-09 PS${ps}`, {
        ets5: m[ps][0].peepiDin,
        z5: a.z,
        ets40: m[ps][1].peepiDin,
        z40: b.z,
        sinDisparo5: m[ps][0].sinDisparoMin,
      });
      expect(Math.abs(a.z), `PS ${ps}, 5 %`).toBeLessThanOrEqual(2);
      expect(Math.abs(b.z), `PS ${ps}, 40 %`).toBeLessThanOrEqual(2);
    }
    expect(m[5][1].peepiDin).toBeLessThan(m[5][0].peepiDin);
  });
  it('VAL-09 · guarda: con soporte 15 la PEEPi dinámica sube entre 0,2 y 1 cmH₂O del 5 al 40 %', () => {
    expect(subidaPs15).toBeGreaterThan(0.2);
    expect(subidaPs15).toBeLessThan(1);
  });
  // «Baja» exige la mitad de la caída publicada (0,7): una caída de centésimas, que el patrón alternante de esfuerzos
  // puede dar por azar (con un retardo de disparo de 20 ms baja 0,03), no cuenta como sentido corregido.
  it.fails('VAL-09 · con soporte 15 la PEEPi dinámica baja al pasar del 5 al 40 %, como en los pacientes', () => {
    expect(subidaPs15).toBeLessThan(-0.35);
  });
});
