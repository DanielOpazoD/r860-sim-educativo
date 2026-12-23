import { describe, expect, it } from 'vitest';
import type { EffortParams, VcSettings } from '../../src/domain/types';
import {
  asincronia,
  bancoGarnier,
  bancoMarjanovic,
  disparoYPresurizacion,
  escenario,
  esfuerzoBancoTassaux,
  informe,
  media,
  promedioRetardos,
  pulmonBanco,
  retardosDisparo,
  veredictoDE,
  type Condiciones,
  type FormaSubida,
} from './banco';

// VAL-01…VAL-09 y VAL-15 · disparo, presurización y ciclado del soporte de presión frente a estudios publicados
// (docs/11). Las cifras publicadas salen del resumen de PubMed (fuentes C24–C27 de evidence.json), salvo las de VAL-01
// que no están en él y las de VAL-15 (C33), del texto completo, el suplemento y una figura: lo dice cada una. Las
// condiciones que la fuente no da (mecánica del pulmón de banco, nivel de soporte de los pacientes) son una elección
// declarada.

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
  // Garnier 2015 (C24; E-143): retardo inspiratorio en PSV invasiva, ID = ΔT + PD, del inicio del esfuerzo a la vuelta
  // de la Pva a la basal (la definición de `disparoYPresurizacion`), entre 75 y 149 ms en 13 ventiladores de UCI (media
  // 100 ± 20); ΔT 63–98 y PD 7–78 ms; el Engström de GE, el predecesor del R860, 91 ms. El rango de 75–149 está en el
  // resumen; el resto (ΔT, PD, el Engström y las condiciones del banco) sale del texto completo y del suplemento, leídos
  // una vez el 11-12-2026 y no releídos en la revisión: no hay copia en el repositorio. Se mide en las condiciones del
  // suplemento (`bancoGarnier`): antes se medía en el banco de Tassaux, cuyo esfuerzo sube en cuarto de seno (banco
  // BM-RD). P: el pulmón «normal» (C 70 y R 5, el de Marjanovic en el mismo simulador; SC-01, C 50 y R 10; el de Thille,
  // C 100 y R 5), si la «presión inspiratoria de 12» es el soporte (12) o la presión absoluta (soporte 7) y el umbral
  // (1 L/min; con 1,3, 1,5 y 2 sube a 115,5, 118,7 y 126,2 ms: BM-RD): la media de 12 condiciones (3 × 2 × 2).
  //
  // Con la respuesta del disparo de 65 ms (E-146) el ID cae DENTRO con las tres formas de la subida del esfuerzo, que no
  // está publicada (U-59): 110 ms con (1 − cos)/2, 81,9 con una rampa y 86 con un cuarto de seno. Los componentes, dentro
  // con la rampa y el cuarto de seno y fuera con (1 − cos)/2: los decide la forma, así que esa parte es INDETERMINADA
  // (docs/11 §2) y la comparación también. Con 40 ms (motor 0.9.5) el ID sólo entraba con (1 − cos)/2 (81,4; 52,7 y 56,3
  // con las otras) y ninguna forma daba los dos componentes: contaba como fuera (E-143).
  const PULMONES_GARNIER = [pulmonBanco(70, 5), pulmonBanco(50, 10), pulmonBanco(100, 5)];
  const FORMAS: FormaSubida[] = ['coseno', 'rampa', 'seno'];
  const condicionesGarnier = (forma: FormaSubida): Condiciones[] =>
    PULMONES_GARNIER.flatMap((p) => [12, 7].flatMap((ps) => [10, 20].map((a) => bancoGarnier(p, a, ps, { forma }))));
  const idGarnier = Object.fromEntries(
    FORMAS.map((f) => [f, condicionesGarnier(f).map((c) => disparoYPresurizacion(c).retardoMs)]),
  ) as Record<FormaSubida, number[]>;
  const retardo = Object.fromEntries(FORMAS.map((f) => [f, media(idGarnier[f])])) as Record<FormaSubida, number>;
  // ΔT (inicio del esfuerzo → apertura de la válvula) y PD (apertura → Pva de vuelta a la basal) con cada forma.
  const componentes = Object.fromEntries(
    FORMAS.map((f) => {
      const m = promedioRetardos(condicionesGarnier(f).map((c) => retardosDisparo(c)));
      return [f, { dt: m.dt, pd: m.subida }];
    }),
  ) as Record<FormaSubida, { dt: number; pd: number }>;
  informe('VAL-01', {
    ...Object.fromEntries(FORMAS.map((f) => [f, { id: retardo[f], ...componentes[f] }])),
    min: Math.min(...idGarnier.coseno),
    max: Math.max(...idGarnier.coseno),
  });
  it('VAL-01 · el banco mide el retardo en las 12 condiciones con cada forma de la subida (validez de las comparaciones de abajo)', () => {
    for (const f of FORMAS) for (const x of idGarnier[f]) expect(x, f).toBeGreaterThan(0);
  });
  it('VAL-01 · retardo inspiratorio medio dentro del rango de los trece equipos (75–149 ms) con las tres formas de la subida', () => {
    for (const f of FORMAS) {
      expect(retardo[f], f).toBeGreaterThanOrEqual(75);
      expect(retardo[f], f).toBeLessThanOrEqual(149);
    }
  });
  // Guardas por forma (U-59): 110, 81,9 y 86 ms. El Engström de GE, 91 en este banco.
  it('VAL-01 · guarda por forma: (1 − cos)/2 100–120 ms, rampa 76–90, cuarto de seno 78–95', () => {
    for (const [f, a, b] of [
      ['coseno', 100, 120],
      ['rampa', 76, 90],
      ['seno', 78, 95],
    ] as const) {
      expect(retardo[f], f).toBeGreaterThanOrEqual(a);
      expect(retardo[f], f).toBeLessThan(b);
    }
  });
  // Los componentes publicados (ΔT 63–98 y PD 7–78 ms), una guarda por forma: rampa 74 y 7,8, cuarto de seno 72,3 y 13,7,
  // los dos dentro; (1 − cos)/2, 105,3 y 4,7, los dos fuera. El veredicto lo decide la forma: indeterminado (U-59).
  const dentroDe = (x: number, a: number, b: number): boolean => x >= a && x <= b;
  it('VAL-01 · guarda de los componentes: con la rampa y el cuarto de seno, ΔT y PD dentro de los de los trece; con (1 − cos)/2, los dos fuera', () => {
    informe('VAL-01 componentes', componentes);
    for (const f of ['rampa', 'seno'] as const) {
      expect(dentroDe(componentes[f].dt, 63, 98), f).toBe(true);
      expect(dentroDe(componentes[f].pd, 7, 78), f).toBe(true);
    }
    expect(dentroDe(componentes.coseno.dt, 98.1, 112)).toBe(true);
    expect(dentroDe(componentes.coseno.pd, 2, 6.9)).toBe(true);
  });

  // Marjanovic 2017 (C33; E-143): el único banco leído con el GE R860. ASL 5000; PS 10, PEEP 10, disparo por flujo a 2
  // L/min, esfuerzo sinusoidal con P0.1 = 2 cmH₂O (texto completo y suplemento, leídos una vez el 11-12-2026, no
  // releídos). DT y DI se miden desde el comienzo de la caída de la Pva, no desde el inicio del esfuerzo
  // (`retardosDisparo`: dtM, diM, dp). Las cifras por equipo sólo están en la figura 3, leídas a ojo (± 5 ms): el R860 en
  // el pulmón normal (C 70, R 5), DT ≈ 93, DI ≈ 148 ms y caída de la Pva ≈ 1,9 cmH₂O; los seis equipos, DI ≈ 145–155 y
  // caída 1,2–2,4. Tolerancia: ±20 ms del R860 (la de VAL-01 frente al Engström) y el rango de caída de los seis. P: la
  // frecuencia (12/min), la forma (U-59) y la rampa (0; con la de fábrica del R860, 50 ms, el DI sube a 104 y 92 y sigue
  // fuera, BM-RD). Los autores atribuyen que sus retardos
  // sean mayores que los de bancos anteriores a «different respiratory mechanics and BTPS conditions»; la mecánica está
  // reproducida aquí. Con la respuesta de 65 ms (E-146) la caída entra en la de los seis (1,84 y 1,30; con 40 ms, 0,99 y
  // 0,84) y el DI sube de 56 y 52 a 88 y 80, aún fuera: por qué el R860 presuriza más despacio es U-60.
  const marjanovic = { coseno: bancoMarjanovic(pulmonBanco(70, 5), 'coseno'), seno: bancoMarjanovic(pulmonBanco(70, 5), 'seno') };
  it('VAL-15 · el banco de Marjanovic dispara todos los esfuerzos con las dos formas (validez de la comparación)', () => {
    informe('VAL-15', marjanovic);
    for (const m of Object.values(marjanovic)) {
      expect(m.sinDisparo).toBe(0);
      expect(m.n).toBeGreaterThan(0);
    }
  });
  it('VAL-15 · la Pva cae antes de presurizar como en los seis equipos (1,2–2,4 cmH₂O), con las dos formas', () => {
    for (const m of Object.values(marjanovic)) expect(dentroDe(m.dp, 1.2, 2.4)).toBe(true);
  });
  // Guarda de la cifra de hoy: DI 88 y 80 ms, DT 77 y 73 (≈ 93 el R860; ningún equipo disparó en menos de 50).
  it('VAL-15 · guarda: en el pulmón normal, DI 74–96 ms y DT 66–84 ms con las dos formas', () => {
    for (const m of Object.values(marjanovic)) {
      expect(dentroDe(m.diM, 74, 96)).toBe(true);
      expect(dentroDe(m.dtM, 66, 84)).toBe(true);
    }
  });
  it.fails('VAL-15 · retardo inspiratorio del R860 en el pulmón normal (DI ≈ 148 ± 20 ms), con alguna de las dos formas', () => {
    expect(Object.values(marjanovic).some((m) => Math.abs(m.diM - 148) <= 20)).toBe(true);
  });

  const medidas = rejilla((ps, a) => disparoYPresurizacion(bancoActivo('SC-01', ps, a)));
  const ptp300 = media(medidas.map((m) => m.ptp300));
  const ptp500 = media(medidas.map((m) => m.ptp500));
  // El retardo del banco de Tassaux, que VAL-01 usaba hasta E-143 (64,4 ms con el motor 0.9.5; 90,7 hoy): sólo se informa.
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
 * La EPOC en soporte del simulador (CC-08: C 60, Rinsp 15, Rexp 25, tubo 7,5, Pmus 7,7 ocluida a 22/min, Ti neural 0,8 s). El caso
 * se diseñó con Tassaux 2005 como referencia (docs/08: «1,26 → 0,25 s»): VAL-04…07 no son del todo independientes.
 */
function epoc(ps: number, ets: number, factorPmus = 1): Condiciones {
  const e = escenario('CC-08');
  const effort = { ...e.effort, amplitude: e.effort.amplitude * factorPmus };
  return { patient: e.patient, effort, settings: { ...e.settings, psupport: ps, expTriggerPct: ets } };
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
  // el resumen no separa las cifras por PEEP (P); con PEEP 0 y 6 el modelo da las mismas cifras (BM-PS, H4).
  const PUB = {
    retraso: { 5: [0.4, 0.2, 0.29, 0.16], 15: [0.93, 0.5, 0.52, 0.25] },
    peepi: { 5: [3.9, 1.8, 3.1, 2.1], 15: [2.4, 2.0, 1.7, 1.4] },
  } as const;
  /** PaCO₂ de los pacientes (resumen): 53 ± 19 mmHg; el ciclaje no cambió el intercambio de gases. */
  const PACO2 = [53, 19] as const;
  // Con soporte 15 y 5 % el patrón de esfuerzos perdidos deriva despacio: la media no converge hasta ≈ 480 s (PEEPi 3,03
  // con 60 s, 3,47 con 240, 3,73 con 480 y 3,81 con 960). Las otras tres condiciones son 1:1 y dan lo mismo con 60 s.
  const VENTANA_LARGA_S = 480;
  const cuatro = (factorPmus = 1) =>
    ({
      5: [asincronia(epoc(5, 0.05, factorPmus)), asincronia(epoc(5, 0.4, factorPmus))],
      15: [asincronia(epoc(15, 0.05, factorPmus), VENTANA_LARGA_S), asincronia(epoc(15, 0.4, factorPmus))],
    }) as const;
  const m = cuatro();

  /** Las ocho cifras de VAL-08 y VAL-09 en ±2 DE, con el sentido publicado del retraso y de la PEEPi con soporte 5. */
  const dentroVal0809 = (x: ReturnType<typeof cuatro>): boolean =>
    ([5, 15] as const).every((ps) => {
      const [r5, rs5, r40, rs40] = PUB.retraso[ps],
        [p5, ps5, p40, ps40] = PUB.peepi[ps];
      const zs = [
        veredictoDE(x[ps][0].retrasoPes, r5, rs5).z,
        veredictoDE(x[ps][1].retrasoPes, r40, rs40).z,
        veredictoDE(x[ps][0].peepiDin, p5, ps5).z,
        veredictoDE(x[ps][1].peepiDin, p40, ps40).z,
      ];
      return zs.every((z) => Math.abs(z) <= 2) && x[ps][1].retrasoPes < x[ps][0].retrasoPes;
    }) && x[5][1].peepiDin < x[5][0].peepiDin;

  // Condiciones (M1 de la revisión): con soporte 5 el paciente de CC-08, con su esfuerzo fijo, hipoventila (VT ≈ 225 mL
  // a 22/min con el espacio muerto del EPOC) y su PaCO₂ llega a ≈ 183–190 mmHg, a +7 DE de la publicada: esa mitad de
  // VAL-08 y VAL-09a se mide fuera de las condiciones del estudio. Con soporte 15 cuadra (≈ 50). Sin impulso químico la
  // PaCO₂ no realimenta la mecánica; con él (BM-PS, H1) la PaCO₂ con soporte 5 baja a ≈ 67 (z +0,7) y las cuatro cifras
  // de soporte 5 siguen en ±2 DE con el sentido publicado (prueba en BM-PS), así que por la regla de condiciones publicadas
  // de docs/11 §2 esa mitad cuenta por su z (docs/11 §6).
  it('VAL-08/09 · condiciones: con soporte 15 la PaCO₂ del modelo queda en ±2 DE de la de los pacientes (53 ± 19 mmHg)', () => {
    for (const x of m[15]) expect(Math.abs(veredictoDE(x.paco2, ...PACO2).z)).toBeLessThanOrEqual(2);
  });
  it('VAL-08/09 · guarda de condiciones: con soporte 5 la PaCO₂ del modelo está entre 175 y 215 mmHg', () => {
    informe('VAL-08/09 PaCO₂', { ps5: m[5].map((x) => x.paco2), ps15: m[15].map((x) => x.paco2) });
    for (const x of m[5]) {
      expect(x.paco2).toBeGreaterThan(175); // 188,8 y 200,5
      expect(x.paco2).toBeLessThan(215);
    }
  });
  it.fails('VAL-08/09 · condiciones: con soporte 5 la PaCO₂ del modelo queda en ±2 DE de la de los pacientes', () => {
    for (const x of m[5]) expect(Math.abs(veredictoDE(x.paco2, ...PACO2).z)).toBeLessThanOrEqual(2);
  });

  const z08 = (ps: 5 | 15, j: 0 | 1): number =>
    veredictoDE(m[ps][j].retrasoPes, PUB.retraso[ps][j === 0 ? 0 : 2], PUB.retraso[ps][j === 0 ? 1 : 3]).z;
  it('VAL-08 · retraso del ciclado (fin del flujo − Pes mínima): dentro con soporte 5 y con soporte 15 al 40 %, y baja del 5 al 40 %', () => {
    for (const ps of [5, 15] as const) {
      informe(`VAL-08 PS${ps}`, { ets5: m[ps][0].retrasoPes, z5: z08(ps, 0), ets40: m[ps][1].retrasoPes, z40: z08(ps, 1) });
      expect(Math.abs(z08(ps, 1)), `PS ${ps}, 40 %`).toBeLessThanOrEqual(2);
      expect(m[ps][1].retrasoPes).toBeLessThan(m[ps][0].retrasoPes);
    }
    expect(Math.abs(z08(5, 0)), 'PS 5, 5 %').toBeLessThanOrEqual(2);
  });
  // Fuera: 2,40 s frente a 0,93 ± 0,50 (z +2,95). Con el músculo isométrico (motor 0.9.7) era 2,14 (z +2,43): el esfuerzo
  // más débil con flujo tarda más en volver a disparar y la inspiración del 5 % se alarga. Con el 0.9.5 y 480 s ya era z
  // +2,11. Con Pmus × 1,25 entra (z +1,55): también lo decide el esfuerzo (U-61).
  it.fails('VAL-08 · con soporte 15 y 5 % el retraso queda en ±2 DE del de los pacientes', () => {
    expect(Math.abs(z08(15, 0))).toBeLessThanOrEqual(2);
  });
  it('VAL-08 · guarda: con soporte 15 y 5 % el retraso del modelo está entre 2,1 y 2,7 s', () => {
    expect(m[15][0].retrasoPes).toBeGreaterThan(2.1);
    expect(m[15][0].retrasoPes).toBeLessThan(2.7);
  });

  // VAL-09a: las cuatro magnitudes dentro de ±2 DE y la caída con soporte 5, en un `it`. VAL-09b, el sentido con soporte
  // 15, es INDETERMINADO (U-61; docs/11 §2, la regla de VAL-01): lo deciden condiciones del paciente que el resumen no
  // publica. Con el paciente de CC-08 (Pmus 7,7 ocluida a 22/min) BAJA del 5 al 40 %, como en los pacientes: −0,45 con el
  // músculo que pierde fuerza al acortarse (E-148); con el isométrico casi no cambiaba (−0,17). Pero la amplitud lo sigue
  // decidiendo (con 480 s: +0,73 con Pmus × 0,75, −0,99 con × 0,9, −0,12 con × 1,1, −1,95 con × 1,25), y no a pasos
  // regulares, porque con el 5 % la inspiración casi llena el período neural y cada esfuerzo perdido cae con el pulmón aún
  // lleno (E-144; no es el disparo del motor). Por eso no hay `it` de dentro ni `it.fails`: una guarda por candidata. La de
  // CC-08 acota la cifra de hoy; la de Pmus × 1,25 exige además que con ella las ocho cifras de VAL-08 y VAL-09 queden en
  // ±2 DE. Tampoco esta candidata reproduce las condiciones con soporte 5: su PaCO₂ es 128,6 y 135,0 mmHg (z +4,0 y +4,3).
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
  it('VAL-09 · guarda, candidata CC-08: con soporte 15 la PEEPi dinámica baja del 5 al 40 %, entre 0,35 y 0,7 cmH₂O', () => {
    informe('VAL-09 CC-08', { subida: subidaPs15 });
    expect(subidaPs15).toBeLessThan(-0.35);
    expect(subidaPs15).toBeGreaterThan(-0.7);
  });
  // «Baja» exige la mitad de la caída publicada (0,7): una caída de centésimas no cuenta como sentido publicado.
  it(
    'VAL-09 · guarda, candidata Pmus × 1,25: con soporte 15 la PEEPi baja del 5 al 40 % y las ocho cifras de VAL-08 y VAL-09 quedan en ±2 DE',
    { timeout: 60_000 },
    () => {
      const c = cuatro(1.25);
      const s = c[15][1].peepiDin - c[15][0].peepiDin;
      informe('VAL-09 Pmus × 1,25', { subida: s, retrasoPs15: c[15][0].retrasoPes, paco2: [...c[5], ...c[15]].map((x) => x.paco2) });
      expect(s).toBeLessThan(-0.35);
      expect(s).toBeGreaterThan(-2.5);
      expect(dentroVal0809(c)).toBe(true);
    },
  );
});
