import { describe, expect, it } from 'vitest';
import type { EffortParams, PatientParams, VcSettings } from '../../src/domain/types';
import { escenario, esfuerzoBancoTassaux, indice, informe, media, registrar, simular, type Condiciones } from '../validacion/banco';

/**
 * BM-CO · banco previo, AISLADO del motor: ¿por qué el pulmón obstructivo (SC-16) no ciclaba tarde en soporte de
 * presión en el protocolo de VAL-03 (media −0,08 s, tardío en 3 de 20 condiciones) cuando Tassaux 2002 (C25) lo vio
 * tardío con los cuatro equipos? No toca `src/`: cambia las condiciones del banco y, para las formas de esfuerzo que el
 * generador del motor no tiene, sustituye `pmusAt` en la instancia (`formaEsfuerzo` de `banco.ts`).
 *
 * Lo que dice el resumen de C25 (PubMed, efetch 11-12-2026), D: banco de dos compartimentos; uno lo movía un
 * ventilador de UCI «para imitar el esfuerzo inspiratorio del paciente»; soporte 10–25, esfuerzos de 5 a 25 cmH₂O con
 * un tiempo inspiratorio de 1 s; pulmón normal, obstructivo y restrictivo; se analizó «la diferencia entre el tiempo
 * inspiratorio del paciente y el del ventilador». No dice: la mecánica de cada pulmón, la forma del esfuerzo dentro de
 * ese segundo ni cómo se relajaba, la PEEP, la frecuencia ni el criterio de ciclado de cada equipo (P o U).
 *
 * Hipótesis y criterios de confirmación, fijados antes de las medidas de este banco. Una exploración previa, no
 * conservada, ya había medido la base, H1, H3, H5, H6 y dos esfuerzos sostenidos (escalón y 'riseRelax') con las
 * mismas cifras; este banco las repite, añade el resto y fija cada criterio como prueba:
 *
 * - H1 · τ inspiratoria corta (a). SC-16 sin tubo: Rinsp 15 × C 0,06 = 0,9 s; los pulmones obstructivos de los bancos
 *   leídos van de 0,6 a 1,2 s (C 50–60, R 10–20: C32; Ferreira 2009, PMID 19429723) y el de Tassaux no está
 *   publicado. Confirma: con el esfuerzo del protocolo (medio seno de 1 s), una τ de 1,2–1,5 s cicla tarde en la
 *   mayoría de las 20 condiciones. Descarta: ni con τ 1,5 hay mayoría tardía.
 * - H2 · forma del esfuerzo (b). El medio seno de 1 s empieza a relajarse a los 0,5 s y está en 0 al acabar su
 *   segundo; un ventilador que mueve un banco mantiene la presión mientras dura su inspiración y sólo después la
 *   suelta. Confirma: un esfuerzo sostenido hasta 1 s y relajado después cicla tarde en las 20 condiciones con la τ de
 *   SC-16, sea cual sea la subida (medio seno con meseta, escalón de presión rápido o lento, rampa, el 'riseRelax' del
 *   motor) y la constante de la relajación (0,02–0,3 s), y el restrictivo sigue precoz (si no, «todo cicla tarde» y la
 *   comparación no mediría nada). Descarta: con alguna forma de esa familia el obstructivo no es mayoritariamente tardío.
 * - H3 · definición del fin del esfuerzo (c). Medido al pico del medio seno (0,5 s) en vez de a su final. Confirma
 *   que es la causa sólo si el estudio midiera así; el resumen da 1 s de tiempo inspiratorio del paciente, así que
 *   aunque lo «arregle» no puede adoptarse. Se mide para saber cuánto pesa.
 * - H4 · criterio de ciclado del motor (d). Confirma un defecto: el instante de ciclado del motor difiere en más de un
 *   paso (4 ms) del que da la traza (primera muestra tras el pico con flujo ≤ 25 % del flujo máximo acumulado desde el
 *   disparo), o alguna respiración cicla por presión o por tiempo. Descarta: coinciden.
 * - H5 · lazo de presión (d). Con fuente ideal (ganancia 0) el pico de flujo llega antes y el ciclado cambia. Confirma:
 *   la media cambia de signo o la cuenta de tardíos pasa de la mitad. Descarta: cambia menos de 0,02 s.
 * - H6 · limitación al flujo y PEEPi de SC-16 (PEEP 5 bajo la Pcrit de 8). Confirma: sin `efl` ni `rExpVolumeDep` el
 *   obstructivo pasa a tardío. Descarta: cambia menos de 0,02 s.
 * - H7 · disparo más rápido que los equipos reales (VAL-01: 61,6 ms frente a 75–149). Un disparo tardío desplaza el
 *   inicio y con él el ciclado. El retardo del motor no se puede cambiar desde aquí; el umbral de flujo sí: 5 L/min
 *   con flujo de base 6 (el umbral no puede superar al flujo de base; con 9 y 10 los esfuerzos de 5 cmH₂O no disparan
 *   y no hay medida), frente a 2. Confirma: el obstructivo pasa a tardío en la mayoría. Descarta: no. (El retardo del
 *   motor a 0 y a 0,2 s, editando una copia, está en docs/11 §4: VAL-03 obstructivo +0,09 y +0,13 s.)
 *
 * Contraste con otro banco: Med Sci Monit 2019 (C32, PMID 31778366, texto completo en PMC) usó en un ASL 5000 el
 * esfuerzo semisinusoidal habitual (subida 50 % y relajación 50 % DENTRO del tiempo inspiratorio, sin meseta) y midió
 * el retraso desde el final de ese esfuerzo, en un obstructivo de C 50 y R 20 (τ 1 s), soporte 10, esfuerzo de 5
 * cmH₂O y 1,6 s: −101 ± 7 ms, ciclado PRECOZ. Con la forma del protocolo anterior, un banco real también cicla
 * precoz en el obstructivo.
 *
 * Resultado (motor 0.9.5, `VAL_INFORME=1 npx vitest run tests/bench/cicladoObstructivo.test.ts`; rejilla de VAL-03:
 * soporte 10–25 × esfuerzo 5–25, 30 s por condición tras 60 s; «tardías» de 20; todo medido):
 *
 * | Hipótesis | Condición | Retraso medio (s) | Tardías | Veredicto |
 * | --- | --- | --- | --- | --- |
 * | — | protocolo anterior (medio seno, fin a 1 s), τ 0,9 | −0,077 | 3 | el «fuera» de VAL-03 |
 * | H1 | medio seno; τ 1,2 (Rinsp 20) · τ 1,5 (Rinsp 25) | +0,015 · +0,133 | 4 · 6 | descartada como causa suficiente |
 * | H2 | sostenido hasta 1 s y relajación τ 0,02 · 0,05 · 0,1 · 0,15 · 0,3 | +0,028 · +0,046 · +0,069 · +0,092 · +0,148 | 20 en todas | confirmada |
 * | H2 | escalón τs 0,02 · escalón τs 0,2 · rampa · 'riseRelax' (relajación 0,15) | +0,043 · +0,101 · +0,288 · +0,186 | 20 en todas | confirmada |
 * | H2 | sostenido, τ 0,25 · 0,45 · 0,9 · 1,2 · 1,5 (Rinsp 4,2 a 25) | −0,083 · +0,012 · +0,092 · +0,162 · +0,250 | 7 · 20 · 20 · 20 · 20 | el retraso crece con la τ |
 * | H2 | restrictivo SC-21: meseta · escalón 0,02 · escalón 0,2 · 'riseRelax' · rampa | −0,368 · −0,506 · −0,378 · −0,200 · −0,132 | precoces 20 · 20 · 20 · 19 · 10 | precoz salvo con la rampa |
 * | H3 | medio seno, fin al pico (0,5 s) | +0,421 | 20 | pesa, pero no es la definición del estudio |
 * | H4 | ciclado del motor − ciclado leído en la traza | 0 en todas; ninguna por presión ni por tiempo | — | descartada |
 * | H5 | fuente de presión ideal (ganancia 0) | −0,086 | 3 | descartada |
 * | H6 | sin limitación al flujo ni Rexp(V) | −0,083 | 2 | descartada |
 * | H7 | disparo por flujo a 5 L/min (flujo de base 6) | −0,054 | 3 | descartada |
 *
 * Mecanismo: con el medio seno el 85 % de las respiraciones cicla con la Pmus ya bajando (mediana: 43 % del pico al
 * ciclar), antes de que acabe su segundo: la relajación, que está dentro del tiempo inspiratorio, hace caer el flujo al
 * 25 %. Con el esfuerzo sostenido la Pmus sigue en su meseta a 1 s, el flujo de un pulmón de τ 0,9 s está aún por
 * encima del umbral (≈ e^(−1/0,9) ≈ 0,33 del pico con el esfuerzo constante) y cicla durante la relajación, después
 * del segundo. Por eso el retraso es corto (+0,044 s en la peor condición) y crece con la constante de la relajación,
 * que no está publicada; el signo, no. Con la τ de 0,45 s ya es tardío por 0,012 s: con esfuerzo sostenido la
 * comparación separa bien el restrictivo (τ 0,25) del obstructivo, pero un pulmón normal (SC-01, τ 0,5 con la rama
 * espiratoria) queda en el límite: media −0,005 s, tardío en 14 de 20 por centésimas.
 *
 * Contraste C32 en el modelo (medio seno de 1,6 s con fin al final, C 50, R 20, soporte 10, esfuerzo 5, ciclaje 25 %):
 * −0,264 s, precoz como en el ASL 5000 (−0,101 s). Su equipo (V60, ciclado automático Auto-Trak, VNI con fuga de 25–28
 * L/min) no es el del modelo: coincide el signo; la cifra no se compara.
 *
 * Decisión: la causa es una condición del protocolo de validación, no el motor. Se corrige el esfuerzo del banco de
 * Tassaux (`esfuerzoBancoTassaux`, E-142): sostenido hasta su segundo y relajado después, con la subida del protocolo
 * anterior (VAL-01 y VAL-02 leen los primeros 0,5 s) y la relajación del motor (0,15 s, P). VAL-03 obstructivo pasa a
 * dentro (+0,092 s, 20/20). VAL-01 pasa de 61,6 a 64,4 ms y VAL-02 de 66,9 y 79,7 a 66,1 y 79,3 %: la Pmus de los
 * primeros 0,5 s es la misma, así que la diferencia tiene que venir del estado que deja la respiración anterior, más
 * larga y con más volumen (inferido, no aislado).
 */

const SOPORTES = [10, 15, 20, 25] as const;
const ESFUERZOS = [5, 10, 15, 20, 25] as const;

type Forma = NonNullable<Condiciones['formaEsfuerzo']>;
const medioSeno: Forma = (t, e) => (t < e.tiS ? Math.sin((Math.PI * t) / e.tiS) : 0);
const relajacion = (v: number, t: number, td: number): number => v * Math.exp(-(t - 1) / td);
/** Escalón de presión del ventilador que mueve el banco: subida exponencial con τs, relajación con τr. */
const escalon =
  (ts: number, tr: number): Forma =>
  (t) =>
    t < 1 ? 1 - Math.exp(-t / ts) : relajacion(1 - Math.exp(-1 / ts), t, tr);
/** Volumen control en el banco: rampa hasta 1 s y relajación. */
const rampa =
  (tr: number): Forma =>
  (t) =>
    t < 1 ? t : relajacion(1, t, tr);
/** La forma 'riseRelax' del motor: cuarto de seno hasta el pico en 1 s y relajación. */
const subidaRelajacion =
  (tr: number): Forma =>
  (t) =>
    t < 1 ? Math.sin((Math.PI * t) / 2) : relajacion(1, t, tr);
/** El esfuerzo del protocolo corregido con otra constante de relajación. */
const meseta =
  (tr: number): Forma =>
  (t, e) =>
    esfuerzoBancoTassaux(t, { ...e, relaxTauS: tr });

interface Opciones {
  forma: Forma;
  /** Fin del tiempo inspiratorio del paciente desde el inicio del esfuerzo (s). */
  fin?: number;
  patient?: PatientParams;
  settings?: Partial<VcSettings>;
  effort?: Partial<EffortParams>;
}

type Medida = {
  retraso: number;
  /** Pmus al ciclar / amplitud (mediana): cuánto esfuerzo queda cuando el flujo cae al umbral. */
  pmusAlCiclar: number;
  /** Respiraciones que ciclan con la Pmus ya bajando desde su pico (fracción). */
  enRelajacion: number;
  /** |ciclado del motor − ciclado leído en la traza| máximo (s). */
  difTraza: number;
  noPorFlujo: number;
};

/** Retraso medio del ciclado en una condición: ciclado − (inicio del esfuerzo + fin), como `asincronia` de VAL-03. */
function condicion(ps: number, amplitude: number, o: Opciones): Medida {
  const fin = o.fin ?? 1;
  const effort: EffortParams = { enabled: true, amplitude, ratePerMin: 15, tiS: 1, phaseS: 0.5, shape: 'halfSine', ...o.effort };
  const sim = simular({
    patient: o.patient ?? escenario('SC-16').patient,
    effort,
    settings: { mode: 'CPAP_PS', psupport: ps, peep: 5, riseMs: 0, expTriggerPct: 0.25, minRate: 'off', pmax: 45, ...o.settings },
    formaEsfuerzo: o.forma,
  });
  sim.run(60_000);
  const n0 = sim.breaths.length;
  const tr = registrar(sim, 30_000);
  sim.run(5000);
  const resp = sim.breaths.slice(n0).filter((b) => b.type === 'spontaneous');
  const periodo = 60 / effort.ratePerMin;
  const ret: number[] = [],
    pc: number[] = [];
  let bajando = 0;
  let difTraza = 0,
    noPorFlujo = 0;
  for (let k = Math.ceil((tr.t[0]! - effort.phaseS) / periodo); effort.phaseS + k * periodo < tr.t.at(-1)! - 2; k++) {
    const t0 = effort.phaseS + k * periodo;
    const b = resp.find((x) => x.startSimTimeMs / 1000 >= t0 && x.startSimTimeMs / 1000 < t0 + Math.min(fin, effort.tiS));
    if (!b) continue;
    const tb = b.startSimTimeMs / 1000,
      tc = tb + b.tInspS;
    ret.push(tc - (t0 + fin));
    if (b.cyclingCause !== 'flow') noPorFlujo++;
    let qp = 0,
      tTraza = Number.NaN;
    for (let i = indice(tr, tb); i < tr.t.length; i++) {
      const q = tr.q[i]!;
      if (q > qp) qp = q;
      else if (qp > 0 && q <= (o.settings?.expTriggerPct ?? 0.25) * qp) {
        tTraza = tr.t[i]!;
        break;
      }
    }
    difTraza = Math.max(difTraza, Math.abs(tc - tTraza));
    const ic = Math.min(indice(tr, tc), tr.t.length - 1);
    pc.push(tr.pmus[ic]! / amplitude);
    if (tr.pmus[ic]! < tr.pmus[ic - 1]! - 1e-9) bajando++;
  }
  pc.sort((a, b) => a - b);
  return { retraso: media(ret), pmusAlCiclar: pc[pc.length >> 1]!, enRelajacion: bajando / ret.length, difTraza, noPorFlujo };
}

type Rejilla = {
  media: number;
  tardias: number;
  precoces: number;
  min: number;
  pmusAlCiclar: number;
  enRelajacion: number;
  difTraza: number;
  noPorFlujo: number;
};
function rejilla(o: Opciones): Rejilla {
  const m = SOPORTES.flatMap((ps) => ESFUERZOS.map((a) => condicion(ps, a, o)));
  const r = m.map((x) => x.retraso);
  const pc = m.map((x) => x.pmusAlCiclar).sort((a, b) => a - b);
  return {
    media: media(r),
    tardias: r.filter((x) => x > 0).length,
    precoces: r.filter((x) => x < 0).length,
    min: Math.min(...r),
    pmusAlCiclar: pc[pc.length >> 1]!,
    enRelajacion: media(m.map((x) => x.enRelajacion)),
    difTraza: Math.max(...m.map((x) => x.difTraza)),
    noPorFlujo: m.reduce((s, x) => s + x.noPorFlujo, 0),
  };
}

const SC16 = (): PatientParams => escenario('SC-16').patient;

describe('BM-CO · ciclado del obstructivo en el banco de Tassaux, hipótesis por separado', () => {
  const base = rejilla({ forma: medioSeno });
  const nueva = rejilla({ forma: esfuerzoBancoTassaux });

  it('BM-CO · el protocolo anterior reproduce el «fuera» de VAL-03 (medio seno, fin a 1 s)', () => {
    informe('BM-CO anterior', base);
    expect(base.media).toBeLessThan(0);
    expect(base.tardias).toBeLessThanOrEqual(5);
  });

  it('BM-CO · H1: alargar la τ inspiratoria hasta 1,5 s no da mayoría tardía con el medio seno', () => {
    const r20 = rejilla({ forma: medioSeno, patient: { ...SC16(), rInsp: 20 } });
    const r25 = rejilla({ forma: medioSeno, patient: { ...SC16(), rInsp: 25 } });
    informe('BM-CO H1', { tau12: r20, tau15: r25 });
    expect(r20.tardias).toBeLessThanOrEqual(10);
    expect(r25.tardias).toBeLessThanOrEqual(10);
  });

  it('BM-CO · H2: con el esfuerzo sostenido hasta 1 s el obstructivo cicla tarde en las 20 condiciones, sea cual sea la forma', () => {
    const formas: [string, Forma][] = [
      ['meseta τr 0,02', meseta(0.02)],
      ['meseta τr 0,05', meseta(0.05)],
      ['meseta τr 0,1', meseta(0.1)],
      ['meseta τr 0,15 (protocolo)', esfuerzoBancoTassaux],
      ['meseta τr 0,3', meseta(0.3)],
      ['escalón τs 0,02', escalon(0.02, 0.15)],
      ['escalón τs 0,2', escalon(0.2, 0.15)],
      ['rampa', rampa(0.15)],
      ["'riseRelax'", subidaRelajacion(0.15)],
    ];
    const out: Record<string, Rejilla> = {};
    for (const [n, f] of formas) out[n] = rejilla({ forma: f });
    informe('BM-CO H2 obstructivo', out);
    for (const [n, r] of Object.entries(out)) {
      expect(r.tardias, n).toBe(20);
      expect(r.media, n).toBeGreaterThan(0);
    }
    // Mecanismo: con el medio seno el flujo cae al umbral mientras la Pmus ya baja (relajación dentro del segundo);
    // con el esfuerzo sostenido, después de que empiece a bajar a 1 s.
    expect(base.enRelajacion).toBeGreaterThan(0.8);
    expect(base.pmusAlCiclar).toBeGreaterThan(0.1);
    // Nueve formas × 20 condiciones × 30 s: en la CI con cobertura tarda ≈ 67 s, por encima de los 60 s por omisión.
  }, 240_000);

  it('BM-CO · H2: el restrictivo sigue precoz con el esfuerzo sostenido (la comparación no es «todo tarde»)', () => {
    const sc21 = escenario('SC-21').patient;
    const out = {
      meseta: rejilla({ forma: esfuerzoBancoTassaux, patient: sc21 }),
      escalon002: rejilla({ forma: escalon(0.02, 0.15), patient: sc21 }),
      escalon02: rejilla({ forma: escalon(0.2, 0.15), patient: sc21 }),
      riseRelax: rejilla({ forma: subidaRelajacion(0.15), patient: sc21 }),
      rampa: rejilla({ forma: rampa(0.15), patient: sc21 }),
    };
    informe('BM-CO H2 restrictivo', out);
    expect(out.meseta.precoces).toBe(20);
    expect(out.escalon002.precoces).toBe(20);
    expect(out.escalon02.precoces).toBe(20);
    expect(out.riseRelax.precoces).toBeGreaterThanOrEqual(19);
    // Con la rampa (un ventilador en volumen control moviendo el banco) el restrictivo sólo es precoz en la mitad: la
    // parte restrictiva de VAL-03 depende de la subida, que no está publicada.
    expect(out.rampa.precoces).toBeLessThan(15);
    // Tres formas × 20 condiciones × 30 s: ≈ 35 s en la CI con cobertura, cerca de los 60 s por omisión.
  }, 240_000);

  it('BM-CO · H2: con el esfuerzo sostenido el retraso crece con la τ, y con la τ del restrictivo es precoz', () => {
    const serie: Record<string, Rejilla> = {};
    for (const r of [4.2, 7.5, 15, 20, 25])
      serie[`τ ${(r * 0.06).toFixed(2)}`] = rejilla({ forma: esfuerzoBancoTassaux, patient: { ...SC16(), rInsp: r } });
    informe('BM-CO H2 τ', serie);
    const m = Object.values(serie).map((x) => x.media);
    for (let i = 1; i < m.length; i++) expect(m[i]!).toBeGreaterThan(m[i - 1]!);
    expect(serie['τ 0.25']!.media).toBeLessThan(0);
    // El pulmón normal del banco (SC-01, τ 0,5) queda en el límite: el resumen no dice cómo cicló.
    const normal = rejilla({ forma: esfuerzoBancoTassaux, patient: escenario('SC-01').patient });
    informe('BM-CO H2 normal', normal);
    expect(Math.abs(normal.media)).toBeLessThan(0.05);
    // Seis rejillas × 20 condiciones × 30 s: en la CI con cobertura tardó 40–53 s en main y 73 s en el PR #205.
  }, 240_000);

  it('BM-CO · H3: medido al pico del medio seno sería tardío, pero el estudio da 1 s de tiempo inspiratorio', () => {
    const pico = rejilla({ forma: medioSeno, fin: 0.5 });
    informe('BM-CO H3', pico);
    expect(pico.tardias).toBe(20);
    expect(pico.media - base.media).toBeCloseTo(0.5, 1);
  });

  it('BM-CO · H4: el motor cicla en el mismo paso que la traza, y siempre por flujo', () => {
    informe('BM-CO H4', { anterior: base.difTraza, nueva: nueva.difTraza, noPorFlujo: base.noPorFlujo + nueva.noPorFlujo });
    expect(base.difTraza).toBeLessThan(1e-6);
    expect(nueva.difTraza).toBeLessThan(1e-6);
    expect(base.noPorFlujo + nueva.noPorFlujo).toBe(0);
  });

  it('BM-CO · H5, H6 y H7: lazo ideal, sin limitación al flujo y disparo lento no cambian el signo', () => {
    const lazo = rejilla({ forma: medioSeno, patient: { ...SC16(), pressureLoopGain: 0 } });
    const sinEfl = rejilla({ forma: medioSeno, patient: { ...SC16(), efl: undefined, rExpVolumeDep: undefined } });
    // 4 L/min: con 5 (motor 0.9.5) y la respuesta de 65 ms (E-146) el esfuerzo más débil dispara ya acabado su segundo.
    const disparo = rejilla({ forma: medioSeno, settings: { flowTrigger: 4 / 60, biasFlow: 5 / 60 } });
    informe('BM-CO H5-H7', { lazo, sinEfl, disparo });
    for (const r of [lazo, sinEfl, disparo]) {
      expect(Math.abs(r.media - base.media)).toBeLessThan(0.03);
      expect(r.tardias).toBeLessThanOrEqual(5);
    }
  });

  it('BM-CO · contraste C32: medio seno de 1,6 s en un obstructivo de C 50 y R 20 cicla precoz, como en el ASL 5000', () => {
    const m = condicion(10, 5, {
      forma: medioSeno,
      patient: { crs: 0.05, rInsp: 20, rExp: 20, r2: 0, p0: 0 },
      effort: { tiS: 1.6 },
      fin: 1.6,
    });
    informe('BM-CO C32', m);
    expect(m.retraso).toBeLessThan(0);
  });

  it('BM-CO · el protocolo corregido cicla tarde en el obstructivo en las 20 condiciones', () => {
    informe('BM-CO corregido', nueva);
    expect(nueva.tardias).toBe(20);
    expect(nueva.media).toBeGreaterThan(0);
  });
});
