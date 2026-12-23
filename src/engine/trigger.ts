/** Periodo refractario tras el inicio de la espiración antes de admitir disparo (P; inspirado en Texp mínimo 0.25 s, D). */
export const TRIGGER_REFRACTORY_S = 0.25;
/**
 * Retardo de respuesta del disparo (s): del cruce del umbral a la apertura de la válvula inspiratoria, el mismo para
 * flujo y presión. Calibrado con los tres bancos publicados que miden equipos reales (E-146): 65 ms es lo que menos se
 * aparta a la vez de Thille 2009 (trece ventiladores: del esfuerzo a la presurización, 58 ms de media, 42–88), Garnier
 * 2015 (otros trece: 79, 63–98) y Marjanovic 2017, el único con el R860 (≈ 93 desde que cae la Pva). Hasta que se abre la
 * válvula el paciente sólo dispone del flujo de base y la Pva cae casi tan deprisa como sube su esfuerzo: el retardo fija
 * también esa caída (1,3 cmH2O en el banco de Marjanovic; los seis equipos, 1,2–2,4). Antes eran 40 ms, para imitar al
 * Engström de GE en el banco de Thille (< 50 ms); ese mismo equipo tarda más en el de Garnier (91 ms en total) y la Pva
 * caía menos que en ningún equipo medido. El disparo por presión es más lento sin necesitar otro retardo: el esfuerzo
 * tiene que hundir la Pva hasta el umbral antes de que haya nada que detectar.
 */
export const TRIGGER_DELAY_S = 0.065;
/**
 * Caída de la Pva espiratoria por cada L/s de demanda del paciente que el regulador de PEEP aún no ha compensado
 * (cmH2O·s/L), P (U-43). El regulador real tiene ancho de banda finito: ante una demanda REPENTINA la Pva hunde
 * transitoriamente hasta que su acción integral repone el flujo. 3 cmH2O·s/L da 1–2 cmH2O de trabajo con demandas de
 * 0,3–0,6 L/s, el orden que publican los bancos de disparo.
 */
export const PEEP_REGULATOR_DROOP_CMH2O_S_L = 3;
/**
 * Constante de tiempo con que el regulador recupera la demanda (s), P (U-43): τ del filtro que representa su acción
 * integral. En régimen (demanda sostenida) la caída desaparece y la Pva vuelve a PEEP; sólo el transitorio queda.
 */
export const PEEP_REGULATOR_TAU_S = 0.1;
/**
 * Caída de la Pva espiratoria bajo la PEEP programada a partir de la cual el disparo no se evalúa (cmH2O), P. Con el
 * circuito abierto o una fuga que el flujo de base no cubre, el sensor de flujo ve salir gas de forma continua y
 * dispararía sin parar; un equipo real declara la desconexión y deja de buscar esfuerzos.
 */
export const TRIGGER_MIN_PEEP_DROP_CMH2O = 3;

/**
 * Tiempo continuo (s) que la Pva espiratoria debe mantenerse dentro de `TRIGGER_MIN_PEEP_DROP` de la PEEP para que
 * la espiración «demuestre» circuito presurizado y habilite la evaluación del disparo. Es la separación entre
 * «la espiración nunca sostuvo PEEP» (desconexión o fuga mayor que el flujo de base: sin disparo que evaluar) y
 * «la Pva está baja AHORA» (el esfuerzo del paciente la hunde: el disparo debe poder ocurrir a cualquier umbral
 * admitido, también los de −3 cmH2O o más negativos). Más corto que el refractario para no retrasar el disparo.
 */
export const TRIGGER_PEEP_DWELL_S = 0.15;

/**
 * Cuál de los dos techos de presión actúa dentro de un tramo, y en qué fracción de él.
 *
 * Durante la inspiración a flujo constante la presión sube de forma monótona, así que **gana el umbral que se cruza
 * antes, que es el más bajo**. Vive aparte del `switch` porque es aritmética pura y porque es la jerarquía de
 * seguridad del ventilador: aquí estuvo el peor defecto que ha tenido este proyecto. Se miraba Pmáx primero, sin
 * compararlo con Plimit, y contra la presión que produciría el flujo ORDENADO en vez de la que la máquina dejaría
 * alcanzar; con Plimit 30 y Pmáx 40, subir la resistencia de 69 a 70 cmH2O·s/L pasaba de entregar 314 mL a entregar
 * CERO, porque saltaba Pmáx contra una presión que Plimit habría recortado a 30. Plimit existe para proteger sin
 * dejar de ventilar.
 *
 * Con los dos umbrales iguales gana Pmáx, que es la acción de seguridad: terminar la inspiración.
 *
 * @param paw0 presión de vía aérea al empezar el tramo, con el flujo ordenado
 * @param paw1 la misma al terminarlo
 * @returns `frac` en 0..1 del tramo que se puede integrar antes de que actúe el techo, y cuál actúa (`null` si ninguno)
 */
export function thresholdCrossing(
  paw0: number,
  paw1: number,
  plimit: number,
  pmax: number,
): { frac: number; hit: 'plimit' | 'pmax' | null } {
  const primero = plimit < pmax ? 'plimit' : 'pmax';
  if (paw0 >= Math.min(pmax, plimit)) return { frac: 0, hit: primero };
  let frac = 1;
  let hit: 'plimit' | 'pmax' | null = null;
  const cruce = (umbral: number): number => (paw1 - paw0 > 0 ? (umbral - paw0) / (paw1 - paw0) : 1);
  if (paw1 >= pmax) {
    frac = cruce(pmax);
    hit = 'pmax';
  }
  if (paw1 >= plimit) {
    const f = cruce(plimit);
    if (f < frac) {
      frac = f;
      hit = 'plimit';
    }
  }
  return { frac, hit };
}
