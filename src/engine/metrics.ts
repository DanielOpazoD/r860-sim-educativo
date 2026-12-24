import type { BreathRecord, MetricSample, Quality } from '../domain/types';
import { MS_PER_S, S_PER_MIN, sToMs } from '../domain/units';

/**
 * Ventana de FR, VMesp (y sus variantes espontáneas) y potencia mecánica: «running value for the last one minute + one
 * breath» (D, URM SW10 2065490-001, 13-23 y 13-24, columna Filtering Technique). Se toman respiraciones desde la última
 * hacia atrás hasta cubrir un minuto, incluida la que cruza el borde. Antes eran las 8 últimas (P, U-08).
 */
export const MINUTE_WINDOW_MS = 60_000;
/** Respiraciones guardadas: un minuto a la FR más alta que mide el equipo (120 /min) y una más. */
const MAX_RECORDS = 130;
/** Respiraciones que junta la fuga (P): un esfuerzo que se apila deja una con mucho y la siguiente con nada. */
export const VENTANA_FUGA = 6;
function ventanaDeUnMinuto(records: readonly BreathRecord[]): BreathRecord[] {
  const out: BreathRecord[] = [];
  let duracion = 0;
  for (let i = records.length - 1; i >= 0; i--) {
    const r = records[i] as BreathRecord;
    out.unshift(r);
    duracion += r.endSimTimeMs - r.startSimTimeMs;
    if (duracion >= MINUTE_WINDOW_MS) break;
  }
  return out;
}

export interface MetricContext {
  simTimeMs: number;
  ventilating: boolean;
  fio2Measured: number;
  /** Tiempo de ciclo programado (s) para detectar datos antiguos. */
  tCycleS: number;
}

function sample(
  key: string,
  value: number | null,
  unit: string,
  ctx: {
    simTimeMs: number;
    breathId: string | null;
    quality: Quality;
    reason: string | null;
    windowMs: number | null;
    source?: MetricSample['source'];
  },
): MetricSample {
  const g = guardFiniteness(value, ctx.quality, ctx.reason);
  return {
    key,
    value: g.value,
    unit,
    source: ctx.source ?? 'ventilator',
    simTimeMs: ctx.simTimeMs,
    breathId: ctx.breathId,
    procedureId: null,
    quality: g.quality,
    reason: g.reason,
    windowMs: ctx.windowMs,
  };
}

/**
 * Ningún número no finito puede salir marcado como válido: el contrato de calidad es lo que sostiene todo lo demás.
 * Vive en un solo sitio porque estaba en uno solo: las métricas lo cumplían y los procedimientos no, de modo que una
 * Pplat o una Cstat no finitas habrían salido con calidad «válida» por el otro camino.
 */
export function guardFiniteness(
  value: number | null,
  quality: Quality,
  reason: string | null,
): { value: number | null; quality: Quality; reason: string | null } {
  if (value === null || Number.isFinite(value)) return { value, quality, reason };
  return { value: null, quality: 'invalid', reason: 'valorNoFinito' };
}

/**
 * Motor de métricas (P · dossier §15). Todo estimador publica su ventana y su calidad.
 * - Ppico, PEEPe, Pmedia, VTesp, VTinsp: última respiración completa. Fuga %: las seis últimas juntas.
 * - FR y VMesp: el último minuto más una respiración, como el equipo (Σ VTesp / Σ periodo × 60); no VT × FR programados.
 * - Pplat de ciclo: sólo con pausa válida; null con motivo.
 * - Espontáneas: las respiraciones de soporte de CPAP/PS. FR espont y VMesp espont se cuentan sobre la MISMA ventana que
 *   FR y VMesp (0 cuando no hay ninguna: conteo real, no dato ausente); VTesp espont es el de la última espontánea.
 *   Las asistidas de A/C no cuentan como espontáneas: el ciclo lo gobierna el ventilador aunque lo dispare el paciente.
 */
export class MetricEngine {
  private records: BreathRecord[] = [];
  private lastEndMs: number | null = null;
  /** Gas perdido en cada respiración (L), la última al final. */
  private perdido: number[] = [];

  /** `perdidoL`: lo que entró, menos lo que volvió, menos lo que se quedó en el pulmón y el circuito. */
  onBreath(record: BreathRecord, perdidoL: number): void {
    this.perdido = [...this.perdido, perdidoL].slice(-VENTANA_FUGA);
    this.records.push(record);
    if (this.records.length > MAX_RECORDS) this.records.shift();
    this.lastEndMs = record.endSimTimeMs;
  }

  /**
   * Fracción de lo inspirado que se pierde en las últimas respiraciones. VTi − VTe a secas llama fuga a todo pulmón que se
   * llena: sin ninguna, subir 15 la PEEP en CC-04 daba un 100 % y CC-06, con esfuerzos que se apilan, hasta un 53 %. Lo que se
   * queda lo sabe el modelo; un equipo real lo estima (P, E-088). Se cuenta respiración a respiración: entre dos puede salir
   * gas que ninguna mide (la apnea antes del respaldo) y no es fuga.
   */
  private fuga(): { fraccion: number | null; windowMs: number } {
    const rs = this.records.slice(-this.perdido.length);
    const entra = rs.reduce((s, r) => s + r.vtInsp, 0);
    const sale = this.perdido.reduce((s, v) => s + v, 0);
    return {
      fraccion: entra > 1e-6 ? Math.min(1, Math.max(0, sale / entra)) : null,
      windowMs: rs.reduce((s, r) => s + r.endSimTimeMs - r.startSimTimeMs, 0),
    };
  }

  reset(): void {
    this.records = [];
    this.perdido = [];
    this.lastEndMs = null;
  }

  get breathRecords(): readonly BreathRecord[] {
    return this.records;
  }

  compute(ctx: MetricContext): Record<string, MetricSample> {
    const out: Record<string, MetricSample> = {};
    const last = this.records[this.records.length - 1] ?? null;
    const t = ctx.simTimeMs;
    if (!ctx.ventilating) {
      for (const k of [
        'ppeak',
        'peepe',
        'pplatCycle',
        'pmean',
        'vte',
        'vti',
        'leakPct',
        'mve',
        'rr',
        'mveSpont',
        'rrSpont',
        'vteSpont',
        'stressIndex',
        'mechPower',
      ]) {
        out[k] = sample(k, null, unitOf(k), { simTimeMs: t, breathId: null, quality: 'unavailable', reason: 'standby', windowMs: null });
      }
      out.fio2 = sample('fio2', null, 'fraction', {
        simTimeMs: t,
        breathId: null,
        quality: 'unavailable',
        reason: 'standby',
        windowMs: null,
      });
      return out;
    }
    const staleMs = Math.max(3 * sToMs(ctx.tCycleS), 10 * MS_PER_S);
    const stale = this.lastEndMs !== null && t - this.lastEndMs > staleMs;
    const q: Quality = last ? (stale ? 'stale' : 'valid') : 'inProgress';
    const reason = last ? (stale ? 'sinRespiracionReciente' : null) : 'sinRespiracionCompleta';
    const bid = last?.breathId ?? null;
    const base = { simTimeMs: t, breathId: bid, quality: q, reason, windowMs: last ? last.endSimTimeMs - last.startSimTimeMs : null };
    out.ppeak = sample('ppeak', last?.ppeak ?? null, 'cmH2O', base);
    out.peepe = sample('peepe', last?.peepe ?? null, 'cmH2O', base);
    out.pmean = sample('pmean', last?.pmean ?? null, 'cmH2O', base);
    // Canales mostrados: lo que mide el sensor de flujo (con su ganancia por ciclo), no el volumen verdadero del modelo.
    out.vte = sample('vte', last ? (last.vtExpMeasured ?? last.vtExp) : null, 'L', base);
    out.vti = sample('vti', last ? (last.vtInspMeasured ?? last.vtInsp) : null, 'L', base);
    if (last) {
      const { fraccion, windowMs } = this.fuga();
      const leak = last.vtInsp > 1e-6 ? fraccion : null;
      out.leakPct = sample('leakPct', leak, 'fraction', {
        ...base,
        windowMs,
        source: 'derivedModel',
        ...(leak === null ? { quality: 'unavailable' as const, reason: 'volumenInspiradoInsuficiente' } : {}),
      });
      if (last.pplatCycle !== null)
        out.pplatCycle = sample('pplatCycle', last.pplatCycle, 'cmH2O', {
          ...base,
          ...(last.pplatCycleReason ? { quality: 'invalid' as const, reason: last.pplatCycleReason } : {}),
        });
      else
        out.pplatCycle = sample('pplatCycle', null, 'cmH2O', {
          ...base,
          quality: stale ? 'stale' : 'unavailable',
          reason: last.pplatCycleReason ?? 'noPause',
        });
      // Índice de estrés: sólo significa algo si la rampa a flujo constante es del pulmón y de nadie más. El
      // controlador ya decide cuándo no lo es y dice por qué; aquí sólo se le pone calidad.
      out.stressIndex =
        last.stressIndex === null || last.stressIndex === undefined
          ? sample('stressIndex', null, 'index', { ...base, quality: 'unavailable', reason: last.stressIndexReason ?? 'sinDato' })
          : sample('stressIndex', last.stressIndex, 'index', { ...base, source: 'derivedModel' });
      // Constante de tiempo espiratoria: se lee en la propia rama espiratoria, sin ninguna maniobra. Cuando el
      // vaciamiento no es una sola exponencial el controlador no la publica y dice por qué, que es el dato útil.
      out.tauExp =
        last.tauExpS === null || last.tauExpS === undefined
          ? sample('tauExp', null, 's', { ...base, quality: 'unavailable', reason: last.tauExpReason ?? 'sinDato' })
          : sample('tauExp', last.tauExpS, 's', { ...base, source: 'derivedModel' });
    } else {
      out.leakPct = sample('leakPct', null, 'fraction', base);
      out.pplatCycle = sample('pplatCycle', null, 'cmH2O', base);
      out.stressIndex = sample('stressIndex', null, 'index', base);
      out.tauExp = sample('tauExp', null, 's', base);
    }
    // Ventana de FR y VMesp: el último minuto más una respiración.
    const win = ventanaDeUnMinuto(this.records);
    const sumPeriodMs = win.reduce((a, r) => a + (r.endSimTimeMs - r.startSimTimeMs), 0);
    if (win.length >= 2 && sumPeriodMs > 0) {
      const sumVte = win.reduce((a, r) => a + (r.vtExpMeasured ?? r.vtExp), 0);
      const rr = (win.length * S_PER_MIN * MS_PER_S) / sumPeriodMs;
      const mve = (sumVte * S_PER_MIN * MS_PER_S) / sumPeriodMs;
      const wq: Quality = stale ? 'stale' : 'valid';
      out.rr = sample('rr', rr, 'perMin', {
        simTimeMs: t,
        breathId: bid,
        quality: wq,
        reason: stale ? 'sinRespiracionReciente' : null,
        windowMs: sumPeriodMs,
      });
      out.mve = sample('mve', mve, 'L/min', {
        simTimeMs: t,
        breathId: bid,
        quality: wq,
        reason: stale ? 'sinRespiracionReciente' : null,
        windowMs: sumPeriodMs,
      });
      // Potencia mecánica: energía entregada por el ventilador en la ventana, por minuto (Gattinoni 2016). Es la
      // integral exacta de cada respiración, no la fórmula de flujo constante; en un pulmón lineal pasivo coinciden.
      const energiaJ = win.reduce((a, r) => a + (r.energyInspJ ?? 0), 0);
      out.mechPower = sample('mechPower', (energiaJ * S_PER_MIN * MS_PER_S) / sumPeriodMs, 'J/min', {
        simTimeMs: t,
        breathId: bid,
        quality: wq,
        reason: stale ? 'sinRespiracionReciente' : null,
        windowMs: sumPeriodMs,
        source: 'derivedModel',
      });
    } else {
      out.rr = sample('rr', null, 'perMin', {
        simTimeMs: t,
        breathId: bid,
        quality: 'inProgress',
        reason: 'ventanaInsuficiente',
        windowMs: null,
      });
      out.mve = sample('mve', null, 'L/min', {
        simTimeMs: t,
        breathId: bid,
        quality: 'inProgress',
        reason: 'ventanaInsuficiente',
        windowMs: null,
      });
      out.mechPower = sample('mechPower', null, 'J/min', {
        simTimeMs: t,
        breathId: bid,
        quality: 'inProgress',
        reason: 'ventanaInsuficiente',
        windowMs: null,
      });
    }
    const spont = win.filter((r) => r.type === 'spontaneous');
    const ventana = win.length >= 2 && sumPeriodMs > 0;
    // Sin ventana todavía: «0» es un conteo real cuando no hay ninguna espontánea; con alguna, aún no se puede tasar.
    const meta = ventana
      ? { quality: (stale ? 'stale' : 'valid') as Quality, reason: stale ? 'sinRespiracionReciente' : null, windowMs: sumPeriodMs }
      : spont.length === 0
        ? { quality: (last ? 'valid' : 'inProgress') as Quality, reason: last ? null : 'sinRespiracionCompleta', windowMs: null }
        : { quality: 'inProgress' as Quality, reason: 'ventanaInsuficiente', windowMs: null };
    const rrSpont = ventana ? (spont.length * S_PER_MIN * MS_PER_S) / sumPeriodMs : spont.length === 0 ? 0 : null;
    const mveSpont = ventana
      ? (spont.reduce((a, r) => a + (r.vtExpMeasured ?? r.vtExp), 0) * S_PER_MIN * MS_PER_S) / sumPeriodMs
      : spont.length === 0
        ? 0
        : null;
    out.rrSpont = sample('rrSpont', rrSpont, 'perMin', { simTimeMs: t, breathId: bid, ...meta });
    out.mveSpont = sample('mveSpont', mveSpont, 'L/min', { simTimeMs: t, breathId: bid, ...meta });
    const ultimaEspont = spont.at(-1) ?? null;
    out.vteSpont = ultimaEspont
      ? sample('vteSpont', ultimaEspont.vtExpMeasured ?? ultimaEspont.vtExp, 'L', {
          simTimeMs: t,
          breathId: ultimaEspont.breathId,
          quality: stale ? 'stale' : 'valid',
          reason: stale ? 'sinRespiracionReciente' : null,
          windowMs: ultimaEspont.endSimTimeMs - ultimaEspont.startSimTimeMs,
        })
      : sample('vteSpont', null, 'L', {
          simTimeMs: t,
          breathId: null,
          quality: 'unavailable',
          reason: 'sinRespiracionesEspontaneas',
          windowMs: null,
        });
    const fio2Ok = ctx.fio2Measured !== null && Number.isFinite(ctx.fio2Measured);
    out.fio2 = sample('fio2', fio2Ok ? ctx.fio2Measured : null, 'fraction', {
      simTimeMs: t,
      breathId: null,
      quality: fio2Ok ? 'valid' : 'invalid',
      reason: fio2Ok ? null : 'sensorNoFinito',
      windowMs: null,
    });
    return out;
  }
}

function unitOf(k: string): string {
  switch (k) {
    case 'stressIndex':
      return 'index';
    case 'tauExp':
      return 's';
    case 'mechPower':
      return 'J/min';
    case 'ppeak':
    case 'peepe':
    case 'pplatCycle':
    case 'pmean':
      return 'cmH2O';
    case 'vte':
    case 'vti':
    case 'vteSpont':
      return 'L';
    case 'leakPct':
      return 'fraction';
    case 'mve':
    case 'mveSpont':
      return 'L/min';
    case 'rr':
    case 'rrSpont':
      return 'perMin';
    default:
      return '';
  }
}
