// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { warmUpEndMs } from '../../src/engine/clock';
import type { VcSettings } from '../../src/domain/types';
import { Simulator, type EngineFrame } from '../../src/engine/simulator';
import { defaultInit, REFERENCE_PROFILE } from '../../src/profiles';
import { appendSamples, type Point, type WaveBreath } from '../../src/render/plots';
import { findScenario, SCENARIOS } from '../../src/scenarios';
import { CURVAS_KEY, loadCurvasProgress, recordCurvasRespuesta, recordCurvasSerie } from '../../src/ui/caseProgress';
import {
  FLUJO_FIN_ESP_LPM,
  flujoAlFinalDeLaEspiracion,
  HISTORIAL_LECTURA,
  lecturasDeRespiracion,
  type ContextoLectura,
  type Lectura,
} from '../../src/ui/lecturaEnVivo';
import { PATIENT_PROFILES } from '../../src/ui/patientProfiles';
import type { FinEspiracion } from '../../src/ui/plotsView';
import {
  ajustesDelItem,
  inicioDelItem,
  ITEMS_CURVA,
  juzgarCurva,
  retroalimentacion,
  serieDeCurvas,
  SERIE_ITEMS,
  TIPOS_CURVA,
  VENTANA_S,
  VISIBLE_S,
  type ItemCurva,
  type TipoCurva,
} from '../../src/ui/reconocerCurvas';

const DEFAULTS = REFERENCE_PROFILE.defaults.settings;
const SEMILLAS = [1, 2, 3, 7, 11, 2026];

/**
 * Corre un escenario como lo carga la interfaz —programación del perfil con la del escenario y la del ítem encima,
 * perturbaciones a su hora, la semilla pedida— y lee cada respiración terminada como la lectura en vivo, cuadro a cuadro.
 */
function leer(
  id: string,
  seed: number,
  hastaS: number,
  ajustes: Partial<VcSettings> = {},
  cambio?: { enS: number; ajustes: Partial<VcSettings> },
): { lecturas: Lectura[]; fines: FinEspiracion[]; puntos: Point[]; sim: Simulator } {
  const e = findScenario(id)!;
  const sim = new Simulator(
    defaultInit({
      seed,
      patient: { ...e.patient },
      effort: { ...e.effort },
      sensors: { ...e.sensors },
      settings: { ...DEFAULTS, ...(e.settings ?? {}), ...ajustes },
      initialV: e.initialV ?? 'equilibrium',
    }),
    REFERENCE_PROFILE,
  );
  const pendientes = [...e.perturbations];
  const puntos: Point[] = [];
  const disparos: number[] = [];
  let seq = 0,
    cambiado = false;
  while (sim.simTimeMs < hastaS * 1000) {
    for (let k = 0; k < 25; k++) {
      while (pendientes.length && sim.simTimeMs >= pendientes[0]!.atSimTimeMs) {
        const p = pendientes.shift()!;
        if (p.patient) sim.command({ type: 'setPatient', params: p.patient });
        if (p.effort) sim.command({ type: 'setEffort', params: p.effort });
      }
      if (cambio && !cambiado && sim.simTimeMs >= cambio.enS * 1000) {
        expect(sim.command({ type: 'confirmSettings', changes: cambio.ajustes }).accepted).toBe(true);
        cambiado = true;
      }
      sim.step();
    }
    const fr: EngineFrame = sim.frame();
    for (const ev of fr.eventsTail) {
      if (ev.kind !== 'breath' || ev.sequence <= seq) continue;
      seq = ev.sequence;
      if (typeof (ev.payload as { trigger?: unknown }).trigger === 'number') disparos.push(ev.simTimeMs / 1000);
    }
    appendSamples(puntos, fr.samples);
  }
  const fr = sim.frame();
  const contexto = (b: WaveBreath): ContextoLectura => ({
    mode:
      cambio && b.startSimTimeMs >= cambio.enS * 1000
        ? fr.settings.mode
        : ({ ...DEFAULTS, ...(e.settings ?? {}), ...ajustes }.mode ?? 'AC_VC'),
    peep: fr.settings.peep === 'off' ? 0 : fr.settings.peep,
    flowTriggerLpm: fr.settings.triggerByPressure ? null : fr.settings.flowTrigger * 60,
    pmax: fr.settings.pmax,
    expTriggerPct: fr.settings.expTriggerPct,
    peepi: fr.truth.peepiEndExp,
    contraccionEvocada: (fr.truth.effort.reverse?.amplitude ?? 0) > 0,
  });
  const rs: WaveBreath[] = sim.breaths.map((b) => ({
    breathId: b.breathId,
    startSimTimeMs: b.startSimTimeMs,
    endSimTimeMs: b.endSimTimeMs,
    tInspS: b.tInspS,
    ppeak: b.ppeak,
    pplatCycle: b.pplatCycle,
    tauExpS: b.tauExpS ?? null,
    cyclingCause: b.cyclingCause,
    type: b.type,
  }));
  const lecturas: Lectura[] = [];
  const fines: FinEspiracion[] = [];
  rs.forEach((b, i) => {
    lecturas.push(
      ...lecturasDeRespiracion(
        b,
        rs[i - 1] ?? null,
        puntos,
        disparos,
        contexto(b),
        rs.slice(Math.max(0, i - 1 - HISTORIAL_LECTURA), Math.max(0, i - 1)),
      ),
    );
    const q = flujoAlFinalDeLaEspiracion(b, puntos);
    if (q !== null) fines.push({ t: b.endSimTimeMs / 1000, flujoLpm: q });
  });
  return { lecturas, fines, puntos, sim };
}

/** Tipos de la lista que la lectura en vivo nombra en [t0, t1]. */
function tiposLeidos(r: { lecturas: Lectura[]; fines: FinEspiracion[] }, t0: number, t1: number): Set<TipoCurva> {
  const tipos = new Set<TipoCurva>();
  for (const l of r.lecturas)
    if (l.t >= t0 && l.t <= t1 && (TIPOS_CURVA as readonly string[]).includes(l.kind)) tipos.add(l.kind as TipoCurva);
  if (r.fines.some((x) => x.t >= t0 && x.t <= t1 && x.flujoLpm <= -FLUJO_FIN_ESP_LPM)) tipos.add('atrapado');
  return tipos;
}

const leidoEn = (r: { lecturas: Lectura[]; fines: FinEspiracion[] }, tipo: TipoCurva, t0: number, t1: number): boolean =>
  tiposLeidos(r, t0, t1).has(tipo);

describe('LEC-RC · cada curva de la práctica está atada al motor', () => {
  it.each(ITEMS_CURVA.map((i) => [i.tipo, i] as const))(
    '%s: con cada semilla, la curva visible contiene la lectura esperada en toda la ventana y ninguna otra respuesta de la lista',
    (_tipo, item: ItemCurva) => {
      const inicio = inicioDelItem(item, DEFAULTS);
      expect(inicio * 1000).toBe(warmUpEndMs(ajustesDelItem(item, DEFAULTS).rr));
      const aceptadas = new Set<TipoCurva>([item.tipo, ...(item.tambien ?? [])]);
      for (const seed of SEMILLAS) {
        const r = leer(item.escenario, seed, inicio + VENTANA_S + 0.5, item.ajustes);
        // Responda cuando responda, la curva que tiene delante (los últimos 12 s) muestra lo que se pregunta.
        for (let t = inicio; t <= inicio + VENTANA_S; t += 0.5)
          expect(
            leidoEn(r, item.tipo, t - VISIBLE_S, t),
            `${item.escenario} semilla ${seed}: sin ${item.tipo} en [${t - VISIBLE_S}, ${t}] s`,
          ).toBe(true);
        // Y nada que haga correcta otra respuesta de la lista, desde lo que ya se ve al cargar hasta el final.
        const otras = [...tiposLeidos(r, inicio - VISIBLE_S, inicio + VENTANA_S)].filter((t) => !aceptadas.has(t));
        expect(otras, `${item.escenario} semilla ${seed}`).toEqual([]);
        // La frase de la retroalimentación es la de la lectura en vivo, con las cifras de la respiración marcada.
        const retro = retroalimentacion(item, item.tipo, { lecturas: r.lecturas, finesEsp: r.fines }, inicio + 10);
        expect(retro.veredicto).toBe('ok');
        expect(retro.frase, `${item.escenario} semilla ${seed}`).toMatch(/\d/);
        expect(retro.frase).not.toBe('Busca la marca en la curva.');
      }
    },
    60_000,
  );

  it('la ventana termina antes de las perturbaciones del escenario: lo que se pregunta no cambia a mitad', () => {
    for (const item of ITEMS_CURVA) {
      const fin = (inicioDelItem(item, DEFAULTS) + VENTANA_S) * 1000;
      for (const p of findScenario(item.escenario)!.perturbations) expect(p.atSimTimeMs, item.escenario).toBeGreaterThan(fin);
    }
  });

  it('la lista tiene un ítem por tipo y la serie elige seis distintos, en un orden que depende de la semilla', () => {
    expect(ITEMS_CURVA.map((i) => i.tipo).sort()).toEqual([...TIPOS_CURVA].sort());
    const ordenes = new Set<string>();
    const vistos = new Set<string>();
    for (let s = 1; s <= 40; s++) {
      const serie = serieDeCurvas(s);
      expect(serie).toHaveLength(SERIE_ITEMS);
      expect(new Set(serie.map((i) => i.tipo)).size).toBe(SERIE_ITEMS);
      expect(serieDeCurvas(s)).toEqual(serie);
      ordenes.add(serie.map((i) => i.tipo).join(','));
      for (const i of serie) vistos.add(i.tipo);
    }
    expect(ordenes.size).toBeGreaterThan(30);
    expect([...vistos].sort()).toEqual([...TIPOS_CURVA].sort());
  });

  it('juzga la respuesta y dice qué era, con la frase de la lectura en vivo', () => {
    const doble = ITEMS_CURVA.find((i) => i.tipo === 'doble')!;
    expect(juzgarCurva(doble, 'doble')).toBe('ok');
    expect(juzgarCurva(doble, 'cicladoPrecoz')).toBe('tambien');
    expect(juzgarCurva(doble, 'autodisparo')).toBe('no');
    const l: Lectura = { kind: 'doble', t: 20, breathId: 'b', titulo: 'Doble disparo', porque: 'disparó otra respiración 0,31 s después' };
    const mal = retroalimentacion(doble, 'autodisparo', { lecturas: [l], finesEsp: [] }, 25);
    expect(mal.titulo).toBe('Era Doble disparo; elegiste autodisparo.');
    expect(mal.frase).toBe(l.porque);
    // Fuera de la curva visible no se cita: la marca no estaría.
    expect(retroalimentacion(doble, 'doble', { lecturas: [l], finesEsp: [] }, 40).frase).toBe('Busca la marca en la curva.');
    const atrapado = ITEMS_CURVA.find((i) => i.tipo === 'atrapado')!;
    expect(retroalimentacion(atrapado, 'atrapado', { lecturas: [], finesEsp: [{ t: 20, flujoLpm: -18 }] }, 25).frase).toMatch(
      /-18 L\/min.*aire atrapado/,
    );
  });
});

describe('LEC-RC · progreso guardado en este navegador', () => {
  beforeEach(() => localStorage.removeItem(CURVAS_KEY));

  it('guarda la mejor serie y los fallos por tipo, y tolera lo que no entiende', () => {
    expect(loadCurvasProgress()).toEqual({ series: 0, mejor: null, fallos: {} });
    recordCurvasRespuesta('hambre', false);
    recordCurvasRespuesta('hambre', false);
    recordCurvasRespuesta('doble', true);
    recordCurvasSerie(4, 6);
    recordCurvasSerie(3, 6);
    recordCurvasSerie(6, 6);
    recordCurvasSerie(5, 6);
    expect(loadCurvasProgress()).toEqual({ series: 4, mejor: { aciertos: 6, total: 6 }, fallos: { hambre: 2 } });
    localStorage.setItem(CURVAS_KEY, '{"series":"x","mejor":{"aciertos":9,"total":6},"fallos":[1]}');
    expect(loadCurvasProgress()).toEqual({ series: 0, mejor: { aciertos: 6, total: 6 }, fallos: {} });
    localStorage.setItem(CURVAS_KEY, 'no es json');
    expect(loadCurvasProgress()).toEqual({ series: 0, mejor: null, fallos: {} });
  });
});

describe('SC-26 · hambre de flujo', () => {
  /** PEEP menos la Pva más baja durante la insuflación (desde 0,1 s tras el inicio hasta el ciclado), en [t0, t1]. */
  function caidaBajoPeep(r: { puntos: Point[]; sim: Simulator }, t0: number, t1: number): number {
    let min = Number.POSITIVE_INFINITY;
    for (const b of r.sim.breaths) {
      const ini = b.startSimTimeMs / 1000;
      if (ini < t0 || ini > t1) continue;
      for (const p of r.puntos) if (p[0] >= ini + 0.1 && p[0] <= ini + b.tInspS) min = Math.min(min, p[1]);
    }
    return 5 - min;
  }

  it.each(SEMILLAS.slice(0, 3))('semilla %i: la Pva cae más de 3 cmH₂O bajo la PEEP; en PC o con Ti 0,5 s, no más de 0,5', (seed) => {
    const antes = leer('SC-26', seed, 40);
    expect(caidaBajoPeep(antes, 12, 40)).toBeGreaterThan(3); // 3,83
    const n = antes.sim.breaths.filter((b) => b.startSimTimeMs >= 12_000).length;
    expect(new Set(antes.lecturas.filter((l) => l.kind === 'hambre' && l.t >= 12).map((l) => l.breathId)).size).toBeGreaterThanOrEqual(
      0.8 * n,
    );
    for (const remedio of [{ mode: 'AC_PC', pinsp: 10, riseMs: 100 }, { ie: 1 / 9 }] satisfies Partial<VcSettings>[]) {
      const r = leer('SC-26', seed, 80, {}, { enS: 40, ajustes: remedio });
      expect(caidaBajoPeep(r, 45, 80), JSON.stringify(remedio)).toBeLessThanOrEqual(0.5);
      expect(
        r.lecturas.filter((l) => l.kind === 'hambre' && l.t >= 45),
        JSON.stringify(remedio),
      ).toEqual([]);
    }
  });
});

describe('SC-27 · ciclado precoz', () => {
  const TI_NEURAL = findScenario('SC-27')!.effort.tiS;
  const tiMedio = (sim: Simulator, t0: number, t1: number): number => {
    const ts = sim.breaths.filter((b) => b.startSimTimeMs >= t0 * 1000 && b.startSimTimeMs <= t1 * 1000).map((b) => b.tInspS);
    expect(ts.length).toBeGreaterThanOrEqual(8);
    return ts.reduce((s, x) => s + x, 0) / ts.length;
  };

  it.each(SEMILLAS.slice(0, 3))('semilla %i: Ti mecánico / Ti neural < 0,6 con ciclado al 60 % y > 0,8 con el 25 %', (seed) => {
    expect(TI_NEURAL).toBe(1.4);
    const r = leer('SC-27', seed, 100, {}, { enS: 50, ajustes: { expTriggerPct: 0.25 } });
    expect(r.sim.breaths.every((b) => b.type === 'spontaneous')).toBe(true);
    expect(tiMedio(r.sim, 10, 49) / TI_NEURAL).toBeLessThan(0.6);
    expect(tiMedio(r.sim, 55, 100) / TI_NEURAL).toBeGreaterThan(0.8);
    // Con el 25 % la lectura en vivo deja de decir «ciclado precoz».
    expect(r.lecturas.filter((l) => l.kind === 'cicladoPrecoz' && l.t >= 55)).toEqual([]);
  });
});

describe('Entrada en la interfaz', () => {
  it('al menos 20 de los escenarios se pueden abrir desde la interfaz (casos, perfiles, «Explorar libremente» y la práctica)', () => {
    const conEntrada = new Set<string>([
      ...SCENARIOS.filter((s) => s.clinical).map((s) => s.id),
      ...PATIENT_PROFILES.map((p) => p.scenarioId),
      'SC-01',
      ...ITEMS_CURVA.map((i) => i.escenario),
    ]);
    for (const id of conEntrada) expect(findScenario(id), id).toBeDefined();
    expect(SCENARIOS).toHaveLength(35);
    expect(conEntrada.size).toBeGreaterThanOrEqual(20);
  });
});
// Impulso químico (CC-11, E-140): la apnea central no es una asincronía. Sin esfuerzo la lectura no ve un inefectivo,
// y el autodisparo del latido con 2 L/min se nombra como tal. Sólo se leen los últimos 115 s: el búfer de puntos guarda
// 120 s y antes la lectura no tiene la Pmus.
describe('LEC-IQ · la lectura en vivo con el impulso químico', () => {
  const kinds = (r: { lecturas: Lectura[] }, t0: number, t1: number): Set<string> =>
    new Set(r.lecturas.filter((l) => l.t >= t0 && l.t <= t1).map((l) => l.kind));
  it('CC-11: en la apnea y el respaldo no hay autodisparo ni inefectivos; con disparo de 2 L/min, el latido autodispara', () => {
    const conSoporte = kinds(leer('CC-11', 1, 300), 185, 300);
    expect(conSoporte.has('autodisparo')).toBe(false);
    expect(conSoporte.has('inefectivo')).toBe(false);
    const sensible = kinds(leer('CC-11', 1, 300, { flowTrigger: 2 / 60 }), 185, 300);
    expect(sensible.has('autodisparo')).toBe(true);
    expect(sensible.has('inefectivo')).toBe(false);
    const vaiven = kinds(leer('CC-11', 1, 300, {}, { enS: 120, ajustes: { mode: 'CPAP_PS', psupport: 14 } }), 185, 300);
    expect(vaiven.has('autodisparo')).toBe(false);
  });
});
