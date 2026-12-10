/**
 * Progreso de los casos clínicos en este navegador: cuántas veces se comprobó cada caso, si se resolvió y si se resolvió
 * sin ayuda (sin ver la solución y, en un diagnóstico, sin que antes se juzgara mala la respuesta). Opcional: un fallo de
 * almacenamiento no importa.
 */
export const CASES_KEY = 'ventila.cases';

export interface CaseProgress {
  /** Comprobaciones hechas (cada «Comprobar», apruebe o no). */
  intentos: number;
  resuelto: boolean;
  /** Se resolvió alguna vez sin haber visto antes la solución. No se pierde al verla después. */
  sinAyuda: boolean;
  /** Se pidió «Ver solución» alguna vez: desde entonces, resolverlo cuenta como resuelto con ayuda. */
  solucionVista: boolean;
  /**
   * En un caso de diagnóstico, una comprobación con lo medido en regla juzgó mala la respuesta: desde entonces, acertar
   * cuenta como resuelto con ayuda. Sin esto, con cuatro opciones y la espera entre comprobaciones, probarlas todas
   * resolvía el caso en unos 20 s simulados.
   */
  respuestaFallida: boolean;
}

const VACIO: CaseProgress = { intentos: 0, resuelto: false, sinAyuda: false, solucionVista: false, respuestaFallida: false };

/**
 * Antes se guardaba sólo «resuelto» o «intentado», y entregar revelaba la solución: un «resuelto» se logró sin verla y
 * un «intentado» ya la vio. De los intentos sólo se sabe que hubo uno.
 */
function leerUno(v: unknown): CaseProgress | null {
  if (v === 'resuelto') return { ...VACIO, intentos: 1, resuelto: true, sinAyuda: true };
  if (v === 'intentado') return { ...VACIO, intentos: 1, solucionVista: true };
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const intentos = typeof o.intentos === 'number' && Number.isFinite(o.intentos) && o.intentos >= 0 ? Math.floor(o.intentos) : 0;
  return {
    intentos,
    resuelto: o.resuelto === true,
    sinAyuda: o.sinAyuda === true,
    solucionVista: o.solucionVista === true,
    respuestaFallida: o.respuestaFallida === true,
  };
}

export function loadCaseProgress(): Record<string, CaseProgress> {
  try {
    const raw = JSON.parse(globalThis.localStorage.getItem(CASES_KEY) ?? '{}') as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, CaseProgress> = {};
    for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
      const p = leerUno(v);
      if (p) out[id] = p;
    }
    return out;
  } catch {
    return {};
  }
}

function guardar(id: string, cambio: (p: CaseProgress) => CaseProgress): void {
  try {
    const all = loadCaseProgress();
    all[id] = cambio(all[id] ?? { ...VACIO });
    globalThis.localStorage.setItem(CASES_KEY, JSON.stringify(all));
  } catch {
    // El progreso es opcional.
  }
}

/**
 * Una comprobación: suma un intento; si aprueba, el caso queda resuelto, y sin ayuda si antes no se vio la solución ni se
 * juzgó mala una respuesta. `respuestaFallida`: esta comprobación juzgó mala la respuesta de un diagnóstico.
 */
export function recordCaseCheck(id: string, passed: boolean, respuestaFallida = false): void {
  guardar(id, (p) => ({
    ...p,
    intentos: p.intentos + 1,
    resuelto: p.resuelto || passed,
    sinAyuda: p.sinAyuda || (passed && !p.solucionVista && !p.respuestaFallida),
    respuestaFallida: p.respuestaFallida || respuestaFallida,
  }));
}

/** «Ver solución»: cuenta como ayuda usada. */
export function recordSolutionSeen(id: string): void {
  guardar(id, (p) => ({ ...p, solucionVista: true }));
}

/** Rótulo del caso en la lista: «Resuelto», «Resuelto con ayuda», «Intentado» o nada. */
export function progressLabel(p: CaseProgress | undefined): string {
  if (!p) return '';
  if (p.resuelto) return p.sinAyuda ? 'Resuelto' : 'Resuelto con ayuda';
  return p.intentos > 0 || p.solucionVista ? 'Intentado' : '';
}
