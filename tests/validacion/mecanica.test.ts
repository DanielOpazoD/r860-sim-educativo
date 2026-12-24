import { describe, expect, it } from 'vitest';
import { DEFAULT_EXP_BRANCH_R_CMH2O_S_L } from '../../src/engine/ventilatorConstants';
import type { PatientParams } from '../../src/domain/types';
import { escenario, indice, informe, oclusion, pendiente, registrar, simular, veredictoDE } from './banco';

// VAL-10…VAL-14 · mecánica pasiva y espiración frente a estudios con pacientes ventilados (docs/11). Pacientes: los de
// los casos clínicos, tal como están en el catálogo (salvo VAL-10/11, ajustado a la meseta publicada). Para las maniobras de oclusión se les quita el latido (la
// oscilación cardiogénica): el clínico la promedia o la descarta, y una muestra suelta a 4 ms la llevaría encima.

const sinLatido = (id: string): PatientParams => ({ ...escenario(id).patient, cardiac: undefined });

// --- atrapamiento con frecuencia alta en el SDRA (Richard 2002) ----------------------------------------------------

/**
 * Richard 2002 (C28): diez SDRA/LPA con VT 6 mL/kg, PEEP total 13 ± 3, meseta 23 ± 4 y FR 17 → 30; la PEEP externa se
 * bajó de 11,9 a 9,7 para mantener la total. Aquí, el SDRA de CC-03 (VT 425 mL = 6 mL/kg de su peso predicho, 70,7 kg)
 * con PEEP externa 12 y 10. Tal como está en el catálogo, CC-03 da en este protocolo una meseta de 27,6 y una presión
 * motriz de 15 (Crs ≈ 28): más rígido que los pacientes del estudio, cuya meseta y PEEP total implican una presión
 * motriz de ≈ 10 (Crs ≈ 42). Su compliance y la capacidad de su sigmoide se multiplican por 1,4, el factor con que la
 * meseta a FR 17 queda en 23 (P, como la I:E 1:2, la del caso: el resumen no la da). Meseta: bloqueo teleinspiratorio
 * de 2 s; PEEP total: bloqueo teleespiratorio de 4 s; las dos, Pva media del último ciclo cardíaco (0,71 s a 85/min).
 */
const COMPLIANCE_RICHARD = 1.4;
const CICLO_CARDIACO_S = 1 / escenario('CC-03').patient.cardiac!.hz;
function pacienteRichard(): PatientParams {
  const p = escenario('CC-03').patient;
  p.crs *= COMPLIANCE_RICHARD;
  if (p.sigmoid) p.sigmoid.b *= COMPLIANCE_RICHARD;
  return p;
}
function richard(rr: number, peepE: number): { peepi: number; atrapadoMl: number; meseta: number; peepTotal: number } {
  const e = escenario('CC-03');
  const sim = simular({ patient: pacienteRichard(), settings: { ...e.settings, vt: 0.425, rr, ie: 1 / 2, peep: peepE } });
  sim.run(60_000);
  // Volumen atrapado (verdad del modelo): sobre el de equilibrio a la PEEP externa, al empezar la última respiración.
  const atrapadoMl = (sim.breaths.at(-1)!.truthVStartL - sim.patient.equilibriumVolume(peepE)) * 1000;
  const fase = (): string => sim.controller.phase;
  const pawBloqueo = (kind: 'inspHold' | 'expHold', durS: number): number => {
    expect(sim.command({ type: 'requestHold', kind, durationS: durS }).accepted).toBe(true);
    const enCurso = kind === 'inspHold' ? 'holdInsp' : 'holdExp';
    while (fase() !== enCurso) sim.step();
    const tr = registrar(sim, durS * 1000 - 100);
    let suma = 0;
    const desde = indice(tr, tr.t.at(-1)! - CICLO_CARDIACO_S);
    for (let i = desde; i < tr.t.length; i++) suma += tr.paw[i]!;
    return suma / (tr.t.length - desde);
  };
  const peepTotal = pawBloqueo('expHold', 4);
  sim.run(10_000);
  while (fase() !== 'exp') sim.step();
  const meseta = pawBloqueo('inspHold', 2);
  return { peepi: peepTotal - peepE, atrapadoMl, meseta, peepTotal };
}

describe('VAL · atrapamiento con frecuencia alta en el SDRA (Richard 2002)', () => {
  const baja = richard(17, 12);
  const alta = richard(30, 10);

  it('VAL-10 · condiciones del estudio: meseta 23 ± 4 y PEEP total 13 ± 3 cmH₂O con las dos frecuencias', () => {
    informe('VAL-10 condiciones', {
      meseta17: baja.meseta,
      peepTotal17: baja.peepTotal,
      meseta30: alta.meseta,
      peepTotal30: alta.peepTotal,
    });
    for (const r of [baja, alta]) {
      expect(Math.abs(r.meseta - 23)).toBeLessThanOrEqual(4);
      expect(Math.abs(r.peepTotal - 13)).toBeLessThanOrEqual(3);
    }
  });

  it('VAL-10 · PEEP intrínseca: 1,3 ± 0,4 con FR 17 y 3,9 ± 1,1 cmH₂O con FR 30', () => {
    const a = veredictoDE(baja.peepi, 1.3, 0.4),
      b = veredictoDE(alta.peepi, 3.9, 1.1);
    informe('VAL-10', { fr17: baja.peepi, z17: a.z, fr30: alta.peepi, z30: b.z });
    expect(alta.peepi).toBeGreaterThan(baja.peepi);
    expect(Math.abs(a.z)).toBeLessThanOrEqual(2);
    expect(Math.abs(b.z)).toBeLessThanOrEqual(2);
  });

  it('VAL-11 · volumen atrapado: 70 ± 43 mL con FR 17 y 244 ± 127 mL con FR 30', () => {
    const a = veredictoDE(baja.atrapadoMl, 70, 43),
      b = veredictoDE(alta.atrapadoMl, 244, 127);
    informe('VAL-11', { fr17: baja.atrapadoMl, z17: a.z, fr30: alta.atrapadoMl, z30: b.z });
    expect(alta.atrapadoMl).toBeGreaterThan(baja.atrapadoMl);
    expect(Math.abs(a.z)).toBeLessThanOrEqual(2);
    expect(Math.abs(b.z)).toBeLessThanOrEqual(2);
  });
});

// --- oclusión teleinspiratoria a flujo constante (Pesenti 1991, Tantucci 1991) --------------------------------------

describe('VAL · resistencia por oclusión a flujo constante', () => {
  // Pesenti 1991 (C29): con PEEP 0, ΔRrs (Rmax − Rmin) 3,08 ± 1,9 en el SDRA y 1,66 ± 0,77 cmH₂O·s/L en anestesiados
  // sanos. VT y flujo de la maniobra no están en el resumen: 0,5 L a 0,5 y a 1 L/s (P).
  it('VAL-12 · resistencia adicional ΔRrs: 3,08 ± 1,9 en el SDRA (CC-03) y 1,66 ± 0,77 en el sano (CC-05)', () => {
    for (const flujo of [0.5, 1]) {
      const sdra = oclusion(sinLatido('CC-03'), 0.5, flujo, 'off'),
        sano = oclusion(sinLatido('CC-05'), 0.5, flujo, 'off');
      const a = veredictoDE(sdra.dr, 3.08, 1.9),
        b = veredictoDE(sano.dr, 1.66, 0.77);
      informe(`VAL-12 ${flujo} L/s`, { sdra: sdra.dr, zSdra: a.z, sano: sano.dr, zSano: b.z });
      expect(Math.abs(a.z), `SDRA ${flujo} L/s`).toBeLessThanOrEqual(2);
      expect(Math.abs(b.z), `sano ${flujo} L/s`).toBeLessThanOrEqual(2);
      expect(sdra.dr).toBeGreaterThan(sano.dr);
    }
  });

  // Tantucci 1991 (C30): en seis EPOC ventilados, con 0,5 L de inflado, la Rrs total fue mínima a 1,28 L/s de media
  // (a/V̇ del tejido que cae, cV̇ de la vía aérea que sube). Sólo da la media: tolerancia ×2 (0,64–2,56 L/s), y que el
  // mínimo sea interior. Estuvo fuera (con el tejido sano la Rrs subía desde 0,1 L/s); con el que se midió en la EPOC
  // (E-149) el mínimo queda en 1 L/s. El resumen no dice si su Rrs incluye el tubo: la comparación se hace con el del caso
  // (P). Sin él la Rrs baja hasta 1,6 L/s, el flujo mayor que se puede medir (con 0,5 L a 2 L/s el Tinsp, 0,25 s, no deja
  // hacer el bloqueo): el mínimo, si lo hay, está dentro de la tolerancia o por encima. Por eso es indeterminado.
  const FLUJOS = [0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1, 1.28, 1.6];
  const curva = (p: PatientParams): number[] => FLUJOS.map((f) => oclusion(p, 0.5, f, 5).rmax);
  const conTubo = curva(sinLatido('CC-08'));
  const sinTubo = curva({ ...sinLatido('CC-08'), r2: 0 });
  const argmin = (r: number[]): number => FLUJOS[r.indexOf(Math.min(...r))]!;
  it('VAL-13 · el banco mide la Rrs en todos los flujos (validez de la comparación de abajo)', () => {
    for (const r of [...conTubo, ...sinTubo]) expect(Number.isFinite(r)).toBe(true);
  });
  it('VAL-13 · guarda, candidata con el tubo: la Rrs de la EPOC es mínima con un flujo de 0,64–2,56 L/s (1,28 de media) al inflar 0,5 L', () => {
    informe('VAL-13', { flujos: FLUJOS, conTubo, minConTubo: argmin(conTubo), sinTubo, minSinTubo: argmin(sinTubo) });
    const k = conTubo.indexOf(Math.min(...conTubo));
    expect(k).toBeGreaterThan(0);
    expect(k).toBeLessThan(FLUJOS.length - 1);
    expect(argmin(conTubo)).toBeGreaterThanOrEqual(0.64);
    expect(argmin(conTubo)).toBeLessThanOrEqual(2.56);
  });
  it('VAL-13 · guarda, candidata sin el tubo: la Rrs baja en todo el rango medible, hasta 1,6 L/s', () => {
    for (let k = 1; k < FLUJOS.length; k++) expect(sinTubo[k]!).toBeLessThan(sinTubo[k - 1]!);
  });
});

// --- vaciamiento por tramos en el SDRA (Kondili 2002) ----------------------------------------------------------------

/**
 * Kondili 2002 (C31): diez SDRA en VC pasivo (VT 0,5–0,6 L), el volumen espirado partido en cinco tramos iguales; τe de
 * cada tramo por regresión de V sobre V̇, compliance efectiva por las oclusiones (aquí, la presión elástica estática del
 * modelo), Rtot = τe/Ceff, Rrs = Rtot − Rtubo − Rcircuito y τe(rs) = Rrs·Ceff. Con PEEP 0, del primer tramo al último τe(rs)
 * subió 52 ± 31 % y Rrs 46 ± 36 %; la PEEP lo volvió «más rápido y relativamente constante». FR 10 e I:E 1:3: P. El
 * resumen dice «hacia el final de la espiración», no «del primer tramo al último» (P); Kondili resta tubo y circuito
 * sólo en los tramos sin limitación al flujo, y aquí se restan siempre; la Ceff es la verdad del modelo (P).
 */
function tramos(
  peep: number | 'off',
  id = 'CC-03',
  vent: { vt: number; rr: number; ie: number } = { vt: 0.55, rr: 10, ie: 1 / 3 },
): { rrs: number[]; tauRs: number[]; rtot: number[]; tau: number[] } {
  // Válvula abierta desde el principio: mientras abre, su resistencia no es del paciente y taparía el primer quinto.
  const p = { ...sinLatido(id), expValveOpenMs: 0 };
  const sim = simular({
    patient: p,
    settings: { mode: 'AC_VC', ...vent, peep, pmax: 100, plimit: 100, pausePct: 0, assistControl: false },
  });
  sim.run(60_000);
  const fase = (): string => sim.controller.phase;
  while (fase() === 'exp') sim.step();
  while (fase() !== 'exp') sim.step();
  const tr = registrar(sim, (60 / vent.rr) * (1 / (1 + vent.ie)) * 1000 - 100);
  const esp: number[] = [];
  for (let i = 0; i < tr.t.length; i++) if (tr.fase[i] === 'exp' && tr.q[i]! < -1e-4) esp.push(i);
  const vIni = tr.v[esp[0]!]!,
    vFin = tr.v[esp.at(-1)!]!;
  // Desde el pico del flujo espiratorio: antes la válvula aún abre y la pendiente no es la del vaciamiento.
  const iPico = esp.reduce((a, i) => (tr.q[i]! < tr.q[a]! ? i : a), esp[0]!);
  const rama = p.rExpValve ?? DEFAULT_EXP_BRANCH_R_CMH2O_S_L;
  const out = { rrs: [] as number[], tauRs: [] as number[], rtot: [] as number[], tau: [] as number[] };
  for (let k = 0; k < 5; k++) {
    const hi = vIni - ((vIni - vFin) * k) / 5,
      lo = vIni - ((vIni - vFin) * (k + 1)) / 5;
    const sel = esp.filter((i) => i >= iPico && tr.v[i]! <= hi && tr.v[i]! > lo);
    const tauE = pendiente(
      sel.map((i) => -tr.q[i]!),
      sel.map((i) => tr.v[i]!),
    );
    const ceff = pendiente(
      sel.map((i) => tr.pst[i]!),
      sel.map((i) => tr.v[i]!),
    );
    const qMedio = sel.reduce((s, i) => s - tr.q[i]!, 0) / sel.length;
    const rrs = tauE / ceff - (p.r2 ?? 0) * qMedio - rama;
    out.rrs.push(rrs);
    out.tauRs.push(rrs * ceff);
    out.rtot.push(tauE / ceff);
    out.tau.push(tauE);
  }
  return out;
}
const subida = (xs: number[]): number => (100 * (xs.at(-1)! - xs[0]!)) / xs[0]!;

describe('VAL · vaciamiento por tramos en el SDRA (Kondili 2002)', () => {
  const zeep = tramos('off');
  const peep15 = tramos(15);

  it('VAL-14 · con PEEP 0 la τe(rs) sube 52 ± 31 % y la Rrs 46 ± 36 % del primer tramo al último', () => {
    const a = veredictoDE(subida(zeep.tauRs), 52, 31),
      b = veredictoDE(subida(zeep.rrs), 46, 36);
    informe('VAL-14', {
      tauRs: subida(zeep.tauRs),
      zTau: a.z,
      rrs: subida(zeep.rrs),
      zRrs: b.z,
      rrsTramos: zeep.rrs,
      tauTramos: zeep.tauRs,
    });
    expect(Math.abs(a.z)).toBeLessThanOrEqual(2);
    expect(Math.abs(b.z)).toBeLessThanOrEqual(2);
  });

  it('VAL-14 · el banco mide los cinco tramos con PEEP 0 y con PEEP 15 (validez de la comparación de abajo)', () => {
    for (const x of [...zeep.tauRs, ...peep15.tauRs]) expect(Number.isFinite(x) && x > 0).toBe(true);
  });

  // Kondili: la PEEP bajó la Rrs del final de la espiración y el vaciamiento fue más rápido. En el modelo la subida de
  // la Rrs baja (+73 → +16 %), aunque la del último tramo apenas cambia (la baja viene de que suben las de los
  // primeros), y la τe(rs) es menor en cada tramo.
  it('VAL-14 · con PEEP 15 la Rrs sube menos del primer tramo al último y cada tramo se vacía más deprisa', () => {
    expect(subida(peep15.rrs)).toBeLessThan(subida(zeep.rrs));
    for (let k = 0; k < 5; k++) expect(peep15.tauRs[k]!, `tramo ${k + 1}`).toBeLessThan(zeep.tauRs[k]!);
  });

  // Fuera, cualitativo: el vaciamiento «relatively constant» con PEEP. En el modelo la cola lenta es del tejido
  // viscoelástico, que la PEEP no cambia, y con la sigmoide del caso la compliance efectiva de los primeros tramos cae
  // más que la del último: la τe(rs) del vaciamiento se hace MENOS uniforme, no más.
  // Guarda de la cifra de hoy (+202 % con PEEP 15, +90 % con PEEP 0).
  it('VAL-14 · guarda: con PEEP 15 la τe(rs) sube entre el 125 y el 235 % del primer tramo al último', () => {
    expect(subida(peep15.tauRs)).toBeGreaterThan(125);
    expect(subida(peep15.tauRs)).toBeLessThan(235);
  });
  it.fails('VAL-14 · con PEEP 15 la τe(rs) se vuelve más uniforme entre tramos que con PEEP 0', () => {
    informe('VAL-14 PEEP 15', { tauRs: subida(peep15.tauRs), rrs: subida(peep15.rrs), rrsTramos: peep15.rrs, tauTramos: peep15.tauRs });
    expect(subida(peep15.tauRs)).toBeLessThan(subida(zeep.tauRs));
  });
});

// --- vaciamiento de la EPOC (Kondili 2011) ---------------------------------------------------------------------------

describe('VAL · resistencia espiratoria de la EPOC (Kondili 2011)', () => {
  // Kondili 2011 (C39): diez EPOC agudizados, ventilados y pasivos; el mismo método de los cinco tramos. Antes del
  // broncodilatador, Rrs espiratoria media 42,68 ± 17,8 cmH₂O·s/L y τ media 2,51 ± 1,2 s. El resumen no da el VT, la FR
  // ni la PEEP (P: los de Malliotakis 2008, del mismo grupo, sin PEEP), ni dice si resta el tubo (P: no; R = τ/Ceff).
  // Las dos pacientes quedan por debajo de la media: la CC-08 (Rexp 25), en el borde.
  const vent = { vt: 0.525, rr: 15, ie: 1 / 4.5 };
  for (const id of ['CC-02', 'CC-08'])
    it(`VAL-16 · ${id}: R espiratoria 42,7 ± 17,8 cmH₂O·s/L y τ 2,51 ± 1,2 s, media de los cinco tramos`, () => {
      const t = tramos('off', id, vent);
      const media = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
      const a = veredictoDE(media(t.rtot), 42.68, 17.8),
        b = veredictoDE(media(t.tau), 2.51, 1.2);
      informe(`VAL-16 ${id}`, { r: media(t.rtot), zR: a.z, tau: media(t.tau), zTau: b.z, tramos: t.rtot });
      expect(Math.abs(a.z)).toBeLessThanOrEqual(2);
      expect(Math.abs(b.z)).toBeLessThanOrEqual(2);
    });
});
