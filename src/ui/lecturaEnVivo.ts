/**
 * Lectura en vivo de las curvas: nombra lo que acaba de pasar en la respiración que terminó —doble disparo, esfuerzo
 * inefectivo, autodisparo, hambre de flujo, ciclado precoz o tardío, disparo reverso, corte por Pmáx, ciclado por Ti
 * máximo— y dice por qué, en una frase, con el remedio cuando lo hay. Es una ayuda docente,
 * no una función del equipo: se calcula aquí, sobre lo que el motor ya publica (la traza con la Pmus del modelo, las
 * respiraciones terminadas y las detecciones de disparo), sin tocar la física. En examen y sin ayudas no se muestra.
 */
import { formatTexto as f } from '../domain/units';
import type { VentMode } from '../domain/types';
import type { EngineFrame } from '../engine/simulator';
import type { Point, WaveBreath } from '../render/plots';

export type LecturaKind =
  'doble' | 'inefectivo' | 'autodisparo' | 'hambre' | 'cicladoPrecoz' | 'cicladoTardio' | 'reverso' | 'pmax' | 'tiMax';

export interface Lectura {
  kind: LecturaKind;
  /** Instante al que apunta la marca sobre la curva (s de simulación). */
  t: number;
  breathId: string;
  /** Rótulo corto sobre la curva. */
  titulo: string;
  /** Una frase: qué pasó y por qué, con los números de esta respiración. */
  porque: string;
}

/** Lo que la explicación necesita saber del equipo y del modelo en ese momento. */
export interface ContextoLectura {
  /** Modo vigente: el hambre de flujo es de VC, y el remedio del ciclado depende de quién lo decide. */
  mode: VentMode;
  /** PEEP programada (cmH₂O; 0 si está en Off). */
  peep: number;
  /** Umbral de disparo por flujo (L/min), o null si el disparo es por presión. */
  flowTriggerLpm: number | null;
  pmax: number;
  /** % del flujo pico al que cicla el soporte (sólo CPAP/PS). */
  expTriggerPct: number;
  /** Auto-PEEP verdadera del modelo al final de la espiración (cmH₂O). */
  peepi: number;
  /**
   * El modelo tiene contracciones evocadas por la insuflación (disparo reverso programado). La forma de onda no basta
   * para saberlo: un esfuerzo propio a la misma frecuencia que la FR cae a latencia fija tras cada mandatoria igual que
   * uno evocado. Sin esto no se afirma un disparo reverso.
   */
  contraccionEvocada: boolean;
}

/** Un pulso de Pmus por encima de esto cuenta como esfuerzo (el perfil «Esfuerzo inefectivo» mueve 3 cmH₂O; SC-05, 0,6). */
export const ESFUERZO_MIN_CMH2O = 0.5;
/** Un esfuerzo es efectivo si el equipo detecta un disparo dentro de este plazo desde que empieza. */
export const PLAZO_DISPARO_S = 1.0;
/**
 * Espiración más corta que esto entre dos respiraciones disparadas: la segunda llegó antes de espirar la primera. En
 * SC-18, que las apila, dura 0,34 s; un esfuerzo regular a 48–50/min, que no apila, deja 0,76–0,81 (E-148; con el
 * músculo isométrico, 0,78–0,83). Las duraciones se solapan y ningún umbral las separa del todo: desde ≈ 52/min un
 * esfuerzo regular ya se lee como apilado, y una apilada tardía (disparo reverso con latencia 1,0–1,2 s, 0,75–0,83 s; el
 * 2 % de las apiladas en variantes de SC-18) no se nombra. SC-24, con 0,73 s, queda a 20 ms.
 */
export const TEXP_APILADA_S = 0.75;
/** Sin Pmus por encima de esto alrededor del disparo, nadie lo pidió: fuga u oscilación cardíaca. */
export const SIN_ESFUERZO_CMH2O = 0.2;
// Umbrales de las cuatro asincronías leídas sobre la Pmus (P, E-134): medidos en SC-19, SC-20, SC-24, CC-08 y los
// escenarios con esfuerzo; los dos que el pedido fijaba y daban falsos positivos están explicados donde se usan.
/** Hambre de flujo: Pmus que cuenta como demanda mientras el equipo entrega su flujo fijo (cmH₂O). */
export const HAMBRE_PMUS_CMH2O = 2;
/** Hambre de flujo: cuánto tiene que caer la Pva bajo lo que ya había subido con el flujo para no ser ruido (cmH₂O). */
export const HAMBRE_CAIDA_CMH2O = 1;
/** Ciclado precoz: al ciclar, la Pmus sigue por encima de esta fracción de su pico… */
export const PRECOZ_PMUS_FRAC = 0.5;
/**
 * …y el pico llega al menos este tiempo después del ciclado (s): la inspiración neural aún subía. Sin esta condición,
 * cada respiración de SC-19 salía precoz: cicla 0,06 s después del pico, con la relajación aún en el 62–69 %.
 */
export const PRECOZ_PICO_TRAS_CICLADO_S = 0.1;
/** Ciclado precoz: el flujo espiratorio se frena esta fracción de su pico mientras el esfuerzo sigue. */
export const PRECOZ_FRENO_FRAC = 0.4;
/** Pico espiratorio mínimo para leer un frenazo (L/min): por debajo es ruido del flujo de base. */
export const PRECOZ_FLUJO_MIN_LPM = 5;
/** Fin de la inspiración neural: la Pmus cae bajo esta fracción de su pico (o bajo 0). */
export const FIN_NEURAL_FRAC = 0.2;
/** Ciclado tardío: el equipo sigue insuflando al menos este tiempo después del fin neural (s). */
export const TARDIO_RETRASO_S = 0.3;
/** Disparo reverso: latencia del pulso evocado tras el inicio de la insuflación mandatoria (s). */
export const REVERSO_LATENCIA_S: readonly [number, number] = [0.2, 1.0];
/** Disparo reverso: pulsos seguidos atados a la máquina con la misma latencia (el de esta respiración incluido). */
export const REVERSO_CADENA = 3;
/** Disparo reverso: cuánto puede variar la latencia entre esos pulsos (s). */
export const REVERSO_LATENCIA_DELTA_S = 0.15;
/**
 * Respiraciones anteriores a la previa que necesita la lectura (`antes`): con acoplamiento 1:3 los dos pulsos evocados
 * anteriores están 3 y 6 respiraciones de máquina atrás.
 */
export const HISTORIAL_LECTURA = 8;

/** Flujo espiratorio que aún sale cuando empieza la inspiración siguiente (L/min): aire atrapado. */
const FLUJO_FIN_ESP_LPM = 3;
/**
 * Auto-PEEP desde la que se dice que queda aire atrapado (cmH₂O): el límite con que CC-05 da por bueno que no lo hay. El
 * latido mueve el flujo final ±2 L/min, y con 0,9 cmH₂O la lectura avisaba en 4 de cada 10 respiraciones junto al ✓.
 */
export const AUTOPEEP_MIN_CMH2O = 2;

const disparada = (b: WaveBreath): boolean => b.type === 'assisted' || b.type === 'spontaneous';
const tExpS = (b: WaveBreath): number => (b.endSimTimeMs - b.startSimTimeMs) / 1000 - b.tInspS;

/** Índice de la primera muestra con t ≥ `t` (búsqueda binaria sobre la traza ordenada). */
function desde(puntos: Point[], t: number): number {
  let lo = 0,
    hi = puntos.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((puntos[mid] as Point)[0] < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Pmus máxima de la traza en [t0, t1]. */
function pmusMax(puntos: Point[], t0: number, t1: number): number {
  let m = 0;
  for (let i = desde(puntos, t0); i < puntos.length && (puntos[i] as Point)[0] <= t1; i++) m = Math.max(m, (puntos[i] as Point)[4]);
  return m;
}

/**
 * Pulsos de esfuerzo en [t0, t1]: tramos con Pmus ≥ umbral, con su inicio y su pico. El que ya estaba en marcha al
 * abrirse la ventana es la cola del esfuerzo que trajo la inspiración (Ti neural más largo que el mecánico): no es un
 * esfuerzo nuevo y no se cuenta.
 */
function pulsos(puntos: Point[], t0: number, t1: number): { inicio: number; tPico: number; pico: number }[] {
  const out: { inicio: number; tPico: number; pico: number }[] = [];
  let actual: { inicio: number; tPico: number; pico: number } | null = null;
  let cola = true;
  for (let i = desde(puntos, t0); i < puntos.length && (puntos[i] as Point)[0] <= t1; i++) {
    const [t, , , , pmus] = puntos[i] as Point;
    if (pmus >= ESFUERZO_MIN_CMH2O) {
      if (cola) continue;
      if (!actual) actual = { inicio: t, tPico: t, pico: pmus };
      else if (pmus > actual.pico) {
        actual.pico = pmus;
        actual.tPico = t;
      }
    } else {
      cola = false;
      if (actual) {
        out.push(actual);
        actual = null;
      }
    }
  }
  if (actual) out.push(actual);
  return out;
}

/** El esfuerzo que disparó una respiración: su pico (aunque llegue tras el ciclado) y cuándo terminó. */
interface EsfuerzoDelDisparo {
  pico: number;
  tPico: number;
  /** Fin de la inspiración neural: Pmus bajo FIN_NEURAL_FRAC del pico o negativa; null si no terminó antes de `t1`. */
  tFin: number | null;
}

/**
 * Sigue el esfuerzo que trajo la respiración desde su mayor Pmus alrededor del disparo hasta que se relaja (o hasta
 * `t1`). El pico puede caer después del ciclado: es lo que delata un ciclado precoz.
 */
function esfuerzoDelDisparo(puntos: Point[], inicio: number, t1: number): EsfuerzoDelDisparo | null {
  let i = desde(puntos, inicio - 0.5);
  let pico = 0,
    tPico = inicio;
  for (; i < puntos.length && (puntos[i] as Point)[0] <= inicio + 0.15; i++) {
    const [t, , , , pmus] = puntos[i] as Point;
    if (pmus > pico) {
      pico = pmus;
      tPico = t;
    }
  }
  if (pico < SIN_ESFUERZO_CMH2O) return null;
  for (i = desde(puntos, tPico); i < puntos.length && (puntos[i] as Point)[0] <= t1; i++) {
    const [t, , , , pmus] = puntos[i] as Point;
    if (pmus > pico) {
      pico = pmus;
      tPico = t;
    } else if (pmus < FIN_NEURAL_FRAC * pico || pmus < 0) return { pico, tPico, tFin: t };
  }
  return { pico, tPico, tFin: null };
}

/** Pmus de la primera muestra en `t` o después. */
function pmusEn(puntos: Point[], t: number): number {
  const p = puntos[desde(puntos, t)];
  return p ? p[4] : 0;
}

/**
 * Cuánto se frena el flujo espiratorio, como fracción de su pico, mientras el esfuerzo sigue vivo en [t0, t1]: el
 * flujo sale y vuelve hacia cero (o pasa a inspiratorio) porque el paciente todavía inspira. 0 si no hay frenazo.
 */
function frenoEspiratorio(puntos: Point[], t0: number, t1: number, pmusMin: number): number {
  let minimo = 0,
    freno = 0;
  for (let i = desde(puntos, t0); i < puntos.length && (puntos[i] as Point)[0] <= t1; i++) {
    const [, , flujo, , pmus] = puntos[i] as Point;
    if (pmus < pmusMin) break;
    if (flujo < minimo) minimo = flujo;
    else if (minimo <= -PRECOZ_FLUJO_MIN_LPM) freno = Math.max(freno, (flujo - minimo) / -minimo);
  }
  return freno;
}

/**
 * Hambre de flujo en VC: mientras el equipo entrega su flujo (≥ la mitad del pico inspiratorio) el paciente tira con
 * Pmus ≥ HAMBRE_PMUS_CMH2O y la Pva cae bajo lo más alto que había llegado con ese flujo, o bajo la PEEP. Devuelve el
 * déficit mayor (cmH₂O) y el instante del valle, o null.
 *
 * La referencia es el máximo acumulado de la Pva y no su valor tras el escalón de los primeros 0,1 s: si el esfuerzo
 * llega ya avanzada la insuflación (SC-10, 0,2 s después), la Pva ha subido antes con la carga elástica y se hunde
 * desde ahí (12,99 → 11,31 cmH₂O), aunque apenas baje del valor inicial. Con flujo cuadrado y sin esfuerzo la Pva sólo
 * sube, así que el máximo acumulado no da lecturas en pasivo.
 */
function hambreDeFlujo(puntos: Point[], inicio: number, ciclado: number, peep: number): { deficit: number; t: number } | null {
  let flujoPico = 0;
  for (let i = desde(puntos, inicio); i < puntos.length && (puntos[i] as Point)[0] <= ciclado; i++)
    flujoPico = Math.max(flujoPico, (puntos[i] as Point)[2]);
  if (flujoPico <= 0) return null;
  let pawMax = Number.NEGATIVE_INFINITY,
    valle: { deficit: number; t: number } | null = null;
  for (let i = desde(puntos, inicio); i < puntos.length && (puntos[i] as Point)[0] <= ciclado; i++) {
    const [t, paw, flujo, , pmus] = puntos[i] as Point;
    if (flujo < 0.5 * flujoPico) continue;
    // Los primeros 0,1 s son el escalón resistivo: sólo fijan desde dónde se mide.
    if (t > inicio + 0.1 && pmus >= HAMBRE_PMUS_CMH2O) {
      const deficit = Math.max(pawMax, peep) - paw;
      if (deficit >= HAMBRE_CAIDA_CMH2O && (!valle || deficit > valle.deficit)) valle = { deficit, t };
    }
    pawMax = Math.max(pawMax, paw);
  }
  return valle;
}

const esMaquina = (b: WaveBreath): boolean => b.type === 'mandatory' || b.type === 'backup';

/**
 * Disparo reverso: en una respiración mandatoria sin esfuerzo previo, el primer pulso de Pmus empieza entre 0,2 y 1,0 s
 * después de arrancar la insuflación. Devuelve el inicio y el pico del pulso evocado, o null.
 *
 * La latencia sola no basta: quien respira a su ritmo entre las respiraciones de la máquina tiene esfuerzos que caen en
 * esa ventana por azar (SC-18, con la Rexp alta; SC-19 en A/C, cuyo período varía ±20 %) o por ser su frecuencia
 * conmensurable con la programada (SC-10: 30/min sobre 15/min; SC-18 con FR 18). Lo que distingue al reflejo es que va
 * atado a la máquina a latencia fija: los `cadena` − 1 pulsos anteriores (`historial`, las respiraciones anteriores a
 * `b`, la última al final) empezaron también tras una respiración de máquina, con la misma latencia ± 0,15 s. Cuentan
 * los pulsos, no las respiraciones: con acoplamiento 1:2 o 1:3 las mandatorias sin contracción no rompen la cadena.
 *
 * Ni así se distingue un esfuerzo propio a la misma frecuencia que la FR (SC-05 con FR 18, «Esfuerzo inefectivo» con FR 20):
 * su latencia también es fija. Por eso quien llama exige además que el modelo tenga contracciones evocadas.
 */
function pulsoEvocado(
  b: WaveBreath,
  historial: readonly WaveBreath[],
  puntos: Point[],
  cadena = REVERSO_CADENA,
): { inicio: number; pico: number } | null {
  if (historial.length === 0 || !esMaquina(b)) return null;
  const inicio = b.startSimTimeMs / 1000;
  const [lat0, lat1] = REVERSO_LATENCIA_S;
  // La cola de un pulso que aún se relaja al abrir una ventana no es un esfuerzo nuevo: pulsos() la descarta.
  const primero = pulsos(puntos, inicio - 0.5, inicio + lat1)[0];
  const latencia = primero ? primero.inicio - inicio : Number.NaN;
  if (!primero || !(latencia >= lat0 && latencia <= lat1)) return null;
  if (cadena > 1) {
    const maquina = historial.filter(esMaquina).map((h) => h.startSimTimeMs / 1000);
    const atado = (p: { inicio: number }): boolean =>
      maquina.some((m) => {
        const l = p.inicio - m;
        return l >= lat0 && l <= lat1 && Math.abs(l - latencia) <= REVERSO_LATENCIA_DELTA_S;
      });
    const anteriores = pulsos(puntos, (historial[0] as WaveBreath).startSimTimeMs / 1000 - 0.5, inicio - 0.5).slice(-(cadena - 1));
    if (anteriores.length < cadena - 1 || !anteriores.every(atado)) return null;
  }
  return { inicio: primero.inicio, pico: pmusMax(puntos, primero.inicio, primero.inicio + 1.5) };
}

/** Remedio del ciclado según quién decide el final de la inspiración: el flujo en soporte, el Ti programado si no. */
function remedioCiclado(mode: VentMode, alargar: boolean): string {
  if (mode === 'CPAP_PS') return alargar ? 'Baja el % de ciclado' : 'Sube el % de ciclado';
  return alargar ? 'Alarga el Ti (I:E)' : 'Acorta el Ti (I:E)';
}

/**
 * Lecturas de la respiración `b` recién terminada, mirando también la espiración de la anterior (`previa`), donde
 * viven los esfuerzos que no dispararon. `disparosS`: instantes en que el sensor detectó un disparo. `antes`: las
 * respiraciones anteriores a `previa`, la más reciente al final (bastan HISTORIAL_LECTURA); el disparo reverso las necesita para ver
 * que el pulso va atado a la máquina, también cuando `b` sale apilada sobre una mandatoria.
 */
export function lecturasDeRespiracion(
  b: WaveBreath,
  previa: WaveBreath | null,
  puntos: Point[],
  disparosS: readonly number[],
  c: ContextoLectura,
  antes: readonly WaveBreath[] = [],
): Lectura[] {
  const out: Lectura[] = [];
  const inicio = b.startSimTimeMs / 1000;
  const ciclado = inicio + b.tInspS;
  const umbral = c.flowTriggerLpm === null ? 'el umbral de presión' : `${f(c.flowTriggerLpm, 0)} L/min`;

  if (previa) {
    // Esfuerzos durante la espiración anterior que no disparan: ni hay detección en su plazo ni son los que trajeron `b`.
    const desdeS = previa.startSimTimeMs / 1000 + previa.tInspS + 0.1;
    const hastaS = inicio - 0.05;
    for (const p of pulsos(puntos, desdeS, hastaS)) {
      const detectado = disparosS.some((d) => d >= p.inicio && d <= p.inicio + PLAZO_DISPARO_S);
      const trajoEsta = disparada(b) && inicio - p.inicio <= PLAZO_DISPARO_S;
      if (detectado || trajoEsta) continue;
      const causa =
        c.peepi >= 1 ? `con auto-PEEP ${f(c.peepi, 1)} cmH₂O debe vencerla antes de mover flujo` : 'esfuerzo débil para ese umbral';
      out.push({
        kind: 'inefectivo',
        t: p.tPico,
        breathId: b.breathId,
        titulo: 'Esfuerzo inefectivo',
        porque: `Pmus ${f(p.pico, 1)} cmH₂O no llegó al disparo de ${umbral}: ${causa}.`,
      });
    }
  }

  const fin = b.endSimTimeMs / 1000;

  const evocado = previa && c.contraccionEvocada ? pulsoEvocado(b, [...antes, previa], puntos) : null;
  if (evocado)
    out.push({
      kind: 'reverso',
      t: evocado.inicio,
      breathId: b.breathId,
      titulo: 'Disparo reverso',
      porque: `Contracción a latencia fija, ${f(evocado.inicio - inicio, 2)} s tras cada insuflación (Pmus ${f(evocado.pico, 1)} cmH₂O): la evoca la máquina, no el paciente; si cambias la FR, la sigue. Revisa la sedación.`,
    });

  if (c.mode === 'AC_VC') {
    const hambre = hambreDeFlujo(puntos, inicio, ciclado, c.peep);
    if (hambre)
      out.push({
        kind: 'hambre',
        t: hambre.t,
        breathId: b.breathId,
        titulo: 'Hambre de flujo',
        porque: `El paciente pide más flujo del programado: la Pva se hunde ${f(hambre.deficit, 1)} cmH₂O mientras tira. Sube el flujo (acorta el Ti) o pasa a presión control.`,
      });
  }

  if (disparada(b)) {
    const conEsfuerzo = pmusMax(puntos, inicio - 0.5, inicio + 0.15) >= SIN_ESFUERZO_CMH2O;
    if (!conEsfuerzo)
      out.push({
        kind: 'autodisparo',
        t: inicio,
        breathId: b.breathId,
        titulo: 'Autodisparo',
        porque: `Disparo sin esfuerzo del paciente: una fuga o el latido cruzaron el umbral de ${umbral}.`,
      });
    else if (previa && tExpS(previa) < TEXP_APILADA_S) {
      // Si lo que disparó `b` es la contracción que evocó la mandatoria anterior, el origen es un disparo reverso: el
      // paciente no «seguía inspirando» un esfuerzo propio. Basta la latencia de ese pulso (cadena 1): el modelo ya
      // dice que hay contracciones evocadas, y la cadena se rompe justo cuando cambia la latencia (SC-24 a los 40 s).
      const evocadoPrevio = c.contraccionEvocada ? pulsoEvocado(previa, antes, puntos, 1) : null;
      const reverso = evocadoPrevio !== null && inicio - evocadoPrevio.inicio <= PLAZO_DISPARO_S;
      out.push({
        kind: 'doble',
        t: inicio,
        breathId: b.breathId,
        titulo: 'Doble disparo',
        porque: reverso
          ? `La contracción que evocó la insuflación anterior (disparo reverso) sobrevivió al ciclado y disparó otra respiración ${f(tExpS(previa), 2)} s después: dos volúmenes apilados. Revisa la sedación.`
          : `El paciente seguía inspirando cuando el equipo cicló: disparó otra respiración ${f(tExpS(previa), 2)} s después y apiló dos volúmenes.`,
      });
    }

    // El ciclado frente al esfuerzo que trajo la respiración: sólo cuando la pidió el paciente.
    const esfuerzo = conEsfuerzo ? esfuerzoDelDisparo(puntos, inicio, fin) : null;
    if (esfuerzo && esfuerzo.tFin !== null && ciclado - esfuerzo.tFin >= TARDIO_RETRASO_S)
      out.push({
        kind: 'cicladoTardio',
        t: ciclado,
        breathId: b.breathId,
        titulo: 'Ciclado tardío',
        porque: `El esfuerzo terminó ${f(ciclado - esfuerzo.tFin, 2)} s antes de que el equipo ciclara: el paciente ya espiraba contra la insuflación. ${remedioCiclado(c.mode, false)}.`,
      });
    else if (esfuerzo) {
      const pmusAlCiclar = pmusEn(puntos, ciclado);
      const subia = pmusAlCiclar >= PRECOZ_PMUS_FRAC * esfuerzo.pico && esfuerzo.tPico - ciclado >= PRECOZ_PICO_TRAS_CICLADO_S;
      const freno = frenoEspiratorio(puntos, ciclado, esfuerzo.tFin ?? fin, Math.max(ESFUERZO_MIN_CMH2O, FIN_NEURAL_FRAC * esfuerzo.pico));
      if (subia || freno >= PRECOZ_FRENO_FRAC)
        out.push({
          kind: 'cicladoPrecoz',
          t: ciclado,
          breathId: b.breathId,
          titulo: 'Ciclado precoz',
          porque: subia
            ? `El equipo cicló con la Pmus aún en ${f(pmusAlCiclar, 1)} cmH₂O, ${f((100 * pmusAlCiclar) / esfuerzo.pico, 0)} % de un pico que llegó ${f(esfuerzo.tPico - ciclado, 2)} s después: el paciente seguía inspirando. ${remedioCiclado(c.mode, true)}.`
            : `El flujo espiratorio se frenó un ${f(100 * Math.min(freno, 1), 0)} % porque el paciente seguía inspirando: el equipo cicló antes que él. ${remedioCiclado(c.mode, true)}.`,
        });
    }
  }

  if (b.cyclingCause === 'pmax')
    out.push({
      kind: 'pmax',
      t: ciclado,
      breathId: b.breathId,
      titulo: 'Corte por Pmáx',
      porque: `La presión tocó Pmáx ${f(c.pmax, 0)} cmH₂O: el equipo cortó la inspiración y el volumen quedó incompleto.`,
    });
  else if (b.cyclingCause === 'tiMax')
    out.push({
      kind: 'tiMax',
      t: ciclado,
      breathId: b.breathId,
      titulo: 'Ciclado por Ti máx',
      porque: `El flujo no cayó al ${f(c.expTriggerPct * 100, 0)} % del pico: el soporte terminó por el tiempo inspiratorio máximo (fuga o espiración lenta).`,
    });

  return out;
}

/**
 * Orden en la línea bajo el equipo cuando una respiración da varias lecturas: primero lo que pide actuar ya (el corte
 * por Pmáx) y las asincronías de disparo, después las de flujo y de ciclado.
 */
export const PRIORIDAD_LINEA: readonly LecturaKind[] = [
  'pmax',
  'doble',
  'autodisparo',
  'inefectivo',
  'reverso',
  'hambre',
  'cicladoPrecoz',
  'cicladoTardio',
  'tiMax',
];
/** Lecturas que son asincronías paciente-ventilador: las que un caso de diagnóstico pide nombrar. */
export const ASINCRONIAS: ReadonlySet<LecturaKind> = new Set<LecturaKind>([
  'doble',
  'inefectivo',
  'autodisparo',
  'hambre',
  'cicladoPrecoz',
  'cicladoTardio',
  'reverso',
]);
/** Rótulo de una asincronía mientras el caso espera que el alumno la nombre. */
export const ROTULO_SIN_NOMBRE = 'Asincronía';

/**
 * La misma lectura sin nombre: mientras un caso pide nombrar el problema, la marca sigue en la curva —dónde mirar—, pero
 * dice «Asincronía» y no cuál, ni por qué ni el remedio. En CC-06 la línea decía «Esfuerzo inefectivo… con auto-PEEP» en
 * menos de 20 s: respondía por el alumno. Las lecturas del equipo (corte por Pmáx, Ti máximo) no son el diagnóstico y no
 * cambian.
 */
export function lecturaSinNombre(l: Lectura): Lectura {
  if (!ASINCRONIAS.has(l.kind)) return l;
  return {
    ...l,
    titulo: ROTULO_SIN_NOMBRE,
    porque:
      'El paciente y el equipo no van juntos en esta respiración: busca la marca en las curvas. Su nombre aparece cuando respondas el caso.',
  };
}

/** Lecturas que caben a la vez en la línea bajo el equipo. */
export const LINEA_MAX = 2;

/**
 * Lo que muestra la línea bajo el equipo: las lecturas de la última respiración leída que aún son recientes (`t` a
 * menos de `recienteS` de `ahoraS`), una por tipo, por PRIORIDAD_LINEA y como mucho LINEA_MAX. Sólo la última
 * lectura no basta: el esfuerzo inefectivo de la espiración anterior y el ciclado de la propia respiración salen a la
 * vez, y el segundo tapaba al primero (CC-08 dejaba de decir «Esfuerzo inefectivo»).
 */
export function lecturasDeLaLinea(lecturas: readonly Lectura[], ahoraS: number, recienteS: number): Lectura[] {
  const ultima = lecturas.at(-1);
  if (!ultima) return [];
  const vistas = new Set<LecturaKind>();
  const out: Lectura[] = [];
  const candidatas = lecturas
    .filter((l) => l.breathId === ultima.breathId && ahoraS - l.t <= recienteS)
    .sort((a, b) => PRIORIDAD_LINEA.indexOf(a.kind) - PRIORIDAD_LINEA.indexOf(b.kind));
  for (const l of candidatas) {
    if (vistas.has(l.kind) || out.length >= LINEA_MAX) continue;
    vistas.add(l.kind);
    out.push(l);
  }
  return out;
}

/**
 * Aire que se queda dentro al acabar `b`: el flujo (L/min, negativo) que aún salía en su última muestra, si no llega a
 * anularse y la auto-PEEP pasa de `AUTOPEEP_MIN_CMH2O`. null si no queda aire atrapado o no se vio la espiración.
 */
export function flujoAtrapado(b: WaveBreath, puntos: Point[], peepi: number): number | null {
  const i = desde(puntos, b.endSimTimeMs / 1000 - 1e-6) - 1;
  const p = puntos[i];
  if (!p || p[0] < b.startSimTimeMs / 1000 + b.tInspS) return null;
  return p[2] <= -FLUJO_FIN_ESP_LPM && peepi > AUTOPEEP_MIN_CMH2O ? p[2] : null;
}

/**
 * Lo mismo que `lecturaAutoPeep`, sin nombrarlo ni decir qué medir: lo que se ve en la curva de flujo, para un caso que
 * pide nombrar el problema (CC-02).
 */
export function lecturaFinEspiracion(flujoFinalLpm: number | null): string | null {
  if (flujoFinalLpm === null) return null;
  return `El flujo espiratorio no vuelve a 0 (${f(flujoFinalLpm, 0)} L/min al empezar la inspiración).`;
}

/** Sin respiración nueva durante esto (s), la curva plana pide explicación: es más que un ciclo a la FR inicial (4 s). */
export const SIN_RESPIRACION_S = 5;

/**
 * En soporte y con el esfuerzo apagado no hay respiraciones, ni por tanto lecturas: la curva se queda plana y parece que
 * la app se ha roto. Con frecuencia mínima o en respaldo el equipo sí respira solo, y calla.
 */
export function lecturaSinEsfuerzo(fr: EngineFrame, sinRespirarS: number): string | null {
  const { enabled, amplitude } = fr.truth.effort;
  const solo = fr.settings.mode === 'CPAP_PS' && fr.settings.minRate === 'off' && !fr.live.respaldo && fr.ventilation === 'ventilating';
  if (!solo || (enabled && amplitude > 0) || sinRespirarS < SIN_RESPIRACION_S) return null;
  return 'En presión de soporte cada respiración la dispara el paciente, y éste no hace fuerza.';
}

/**
 * Estado de atrapamiento que se lee en la curva de flujo: no vuelve a cero antes de la inspiración siguiente. Es la frase de la
 * práctica «Reconocer curvas», donde va suelta.
 */
export function lecturaAutoPeep(flujoFinalLpm: number | null): string | null {
  if (flujoFinalLpm === null) return null;
  return `El flujo espiratorio no vuelve a 0 (${f(flujoFinalLpm, 0)} L/min al empezar la inspiración): queda aire atrapado. Mide la PEEP total con un bloqueo espiratorio.`;
}

/** PEEP total y PEEP intrínseca (cmH₂O) de un bloqueo espiratorio. */
export interface PeepMedida {
  total: number;
  intrinseca: number;
}
/** Lo que puede apartarse la PEEP total medida de la de ahora (cmH₂O) y seguir valiendo: quieto, se aparta 0,06 o menos. */
const MARGEN_PEEP_MEDIDA = 0.5;
/**
 * Lo que dio el último bloqueo espiratorio válido; «otra» si la PEEP o la PEEP total ya no son ésas, y null si no lo hay. Se compara con la
 * presión atrapada de ahora, así que da igual por qué cambió: otro ajuste, otro paciente, la espera, o que se midió antes de que
 * el pulmón se asentara (de FR 25 a 15 en SC-03, 8,6 de intrínseca en lugar de 3,9). La FiO₂ no la mueve y no la caduca.
 */
export function peepMedida(fr: EngineFrame): PeepMedida | 'otra' | null {
  const h = fr.procedure.last.expHold;
  const total = h?.values.peepTot?.value,
    intrinseca = h?.values.peepi?.value;
  if (h?.quality !== 'valid' || typeof total !== 'number' || typeof intrinseca !== 'number') return null;
  // Con flujo limitado (SC-16), subir la PEEP apenas mueve la total y la intrínseca cae: la medida es de otra PEEP.
  if (h.contextSig && peepDeLaMedida(h.contextSig) !== fr.settings.peep) return 'otra';
  const ahora = (fr.settings.peep === 'off' ? 0 : fr.settings.peep) + fr.truth.peepiEndExp;
  return Math.abs(total - ahora) <= MARGEN_PEEP_MEDIDA ? { total, intrinseca } : 'otra';
}
/** La PEEP programada al medir, según la firma que guarda el bloqueo espiratorio. */
const peepDeLaMedida = (firma: string): unknown => (JSON.parse(firma) as { s?: { peep?: unknown } }).s?.peep;
/**
 * El mismo atrapamiento en la línea bajo el equipo, tras su rótulo «Aire atrapado». Pide el bloqueo espiratorio hasta que se
 * hace; después dice cuánto dio, en vez de volver a pedirlo.
 */
export function lecturaAtrapamiento(flujoFinalLpm: number | null, medida: PeepMedida | 'otra' | null): string | null {
  if (flujoFinalLpm === null) return null;
  const sigue =
    medida === null
      ? 'Mide la PEEP total con un bloqueo espiratorio.'
      : medida === 'otra'
        ? 'Repite el bloqueo espiratorio: lo que mediste ya no vale.'
        : `Medido: PEEP total ${f(medida.total, 0)} y PEEPi ${f(medida.intrinseca, 1)} cmH₂O.`;
  return `${lecturaFinEspiracion(flujoFinalLpm)} ${sigue}`;
}
