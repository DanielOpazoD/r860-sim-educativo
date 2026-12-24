import type { BreathAccum } from './controllerTypes';
/**
 * Deriva máxima admisible de la meseta, como TASA (cmH2O/s) medida sobre un tramo final de duración fija (P).
 *
 * Fue un valor absoluto sobre un tramo que crecía con la oclusión, y por eso el criterio no era monótono: con dos
 * unidades de constantes muy dispares, un bloqueo de 2 s pasaba como válido —con la Cstat un 40 % baja, porque el
 * pendelluft aún no había terminado— mientras que uno de 5 s se rechazaba por inestable y uno de 15 s volvía a pasar.
 * La medición peor era la que superaba el filtro. Una tasa sobre un tramo fijo responde a la pregunta correcta:
 * ¿se ha asentado ya la presión?, y su respuesta no depende de cuánto se haya esperado.
 *
 * El valor está calibrado sobre tres mecánicas, con la tasa medida al final de la oclusión (cmH2O/s):
 *
 *     oclusión        2 s     3 s     5 s    10 s    15 s
 *     dos unidades   0,845   0,717   0,516   0,227   0,099   (tau del pendelluft 6,1 s)
 *     viscoelástico  0,707   0,363   0,096   0,003   0,000   (E2 10, tau 1,5 s)
 *     un compartim.  0,000   0,000   0,000   0,000   0,000
 *
 * 0,45 separa el pulmón que ya se asentó del que sigue relajándose visiblemente: deja pasar el bloqueo de 3 s sobre
 * un pulmón viscoelástico —donde la meseta por encima de la estática es el fenómeno que se quiere enseñar— y rechaza
 * los de 2, 3 y 5 s con dos unidades muy dispares, que antes pasaban con la Cstat hasta un 40 % baja. Es una constante
 * P: lo principiado es la forma del criterio (tasa, ventana fija, monótona); el valor está calibrado, no deducido.
 */
export const PLATEAU_DRIFT_RATE_CMH2O_S = 0.45;
/**
 * Deriva máxima admitida en el bloqueo ESPIRATORIO (cmH2O/s), P. Más estrecha que la inspiratoria porque el producto
 * de la maniobra no es la presión leída sino una resta de dos presiones casi iguales: la PEEP intrínseca. Un error de
 * 0,3 cmH2O sobre una meseta de 25 es despreciable; sobre una PEEPi de 0,6 es la mitad del dato.
 *
 * Con la aproximación de primer orden `paw(t) = A − B·e^(−t/tau)`, la deriva medida sobre el tramo final de duración
 * T = PLATEAU_TAIL_S acota lo que aún falta por subir: `resto = deriva · T / (e^(T/tau) − 1)`. Medido sobre los dos
 * escenarios con redistribución lenta (resto en cmH2O frente a la asíntota a 40 s):
 *
 *     oclusión      2 s     3 s     4 s     6 s     8 s    12 s
 *     SC-17        0,111   0,080   0,057   0,029   0,015   0,004   (tau 2,7 s; resto 0,30 / 0,22 / 0,15 / 0,08 / 0,04)
 *     SC-14        0,240   0,123   0,063   0,017   0,004   0,000   (tau 1,3 s; resto 0,31 / 0,16 / 0,08 / 0,02 / 0,01)
 *     un compartim. 0,000   0,000   0,000   0,000   0,000   0,000
 *
 * 0,04 deja el resto por debajo de 0,1 cmH2O —la cifra que la pantalla muestra— en ese rango de tau: los pulmones que
 * vacían rápido siguen dando una PEEP total válida a los 2 s, y los que redistribuyen despacio exigen 6 s, que es lo
 * que de verdad tardan. Con 0,45 se certificaba a los 2 s una PEEPi de 0,33 cuando la real era 0,63.
 */
export const PLATEAU_DRIFT_RATE_EXP_CMH2O_S = 0.04;
/** Tramo final sobre el que se mide la deriva. Fijo a propósito: ver `PLATEAU_DRIFT_RATE_CMH2O_S`. */
export const PLATEAU_TAIL_S = 0.5;
/** Excursión contra la tendencia que delata una perturbación (esfuerzo, fuga, oscilación) en cmH2O. */
export const PLATEAU_REVERSAL_CMH2O = 0.3;
/**
 * Bondad mínima del ajuste de la rama espiratoria para dar por buena una constante de tiempo (P). Medido sobre los
 * escenarios desde el pico del flujo hasta el 95 % de lo espirado (E-147): los vaciamientos de un compartimento dan de
 * 0,9980 a 1,0000; la espiración estrangulada de SC-16, 0,9905; la curva P-V sigmoide de SC-15, 0,9858, y el tejido
 * viscoelástico de SC-14, 0,9850 (SC-15 y SC-16, con sus datos de antes de E-154). 0,995 los separa con los ajustes de cada
 * escenario, no con cualquiera: SC-14 con FR 25 o SC-15 con PEEP 10 dan una rama casi recta y la publican (la de esa
 * espiración, no la del modelo).
 */
export const TAU_EXP_MIN_R2 = 0.995;
/**
 * Tramo del vaciado sobre el que se ajusta la recta, en fracción de lo espirado. Ancho a propósito: la curvatura que
 * delata un vaciamiento que no es una sola exponencial vive en los extremos, y un tramo central estrecho la esconde
 * —con el 25-75 % la espiración estrangulada de SC-16 ajustaba a 0,9987 y pasaba por buena—. Se recortan las puntas
 * porque el principio lo ensucia el latido y el final, una señal que tiende a cero; además, la recta empieza en el
 * pico del flujo espiratorio, cuando la válvula ya está abierta.
 */
export const TAU_EXP_FIT_FROM = 0.05;
export const TAU_EXP_FIT_TO = 0.95;

/**
 * Constante de tiempo espiratoria medida sobre la propia rama espiratoria (Brunner, «RCexp»), en segundos.
 *
 * En un vaciamiento pasivo de un compartimento, el flujo que sale es proporcional al volumen que todavía queda por
 * salir: Q = −(V − V∞)/tau. Es decir, la rama espiratoria del bucle flujo-volumen es una RECTA cuya pendiente es
 * −1/tau. No hace falta ninguna oclusión: el número está en la curva que ya se dibuja.
 *
 * Se ajusta sobre el grueso del vaciado, desde el pico del flujo —antes la válvula aún abre— y sin las puntas.
 *
 * Devuelve también la bondad del ajuste. Es lo más docente del asunto: cuando el pulmón NO se vacía como una sola
 * exponencial —un tejido que sigue relajando, o una vía aérea que se estrangula al bajar la presión— la recta deja de
 * ajustar, y eso es un hallazgo, no un fallo de la medición.
 *
 * Lo que este número NO es: la constante del pulmón entero cuando hay dos unidades muy dispares. Si una vacía en dos
 * décimas y la otra en diez segundos, en el tiempo espiratorio disponible sale casi todo por la rápida y la recta
 * ajusta perfectamente: lo medido es la constante de LO QUE SE ESTÁ VACIANDO. Es la misma limitación que tiene la
 * medida de cabecera, y la unidad lenta se delata por otro camino —la meseta que sigue bajando al alargar la oclusión—.
 */
export function expiratoryTimeConstant(
  muestras: { vAbsL: number; qLps: number; tS?: number }[],
  omegaCardiaca = 0,
): { tau: number; r2: number } | null {
  if (muestras.length < 12) return null;
  const vInicio = (muestras[0] as { vAbsL: number }).vAbsL;
  const vFinal = (muestras[muestras.length - 1] as { vAbsL: number }).vAbsL;
  const espirado = vInicio - vFinal;
  if (!(espirado > 0.02)) return null; // menos de 20 mL: no hay vaciamiento del que sacar una pendiente
  // Desde el pico del flujo: antes la válvula aún abre y es ella la que limita, no el pulmón.
  let pico = 0;
  for (let i = 1; i < muestras.length; i++) if (muestras[i]!.qLps < muestras[pico]!.qLps) pico = i;
  const tramo = muestras.filter((m, i) => {
    const f = (vInicio - m.vAbsL) / espirado;
    return i >= pico && f >= TAU_EXP_FIT_FROM && f <= TAU_EXP_FIT_TO && m.qLps < 0;
  });
  if (tramo.length < 6) return null;
  // Regresión de Q sobre el volumen que queda: Q = pendiente · restante (+ latido), con pendiente = −1/tau.
  const conLatido = omegaCardiaca > 0 && tramo.every((m) => typeof m.tS === 'number');
  const filas = tramo.map((m) => {
    const fila = [m.vAbsL - vFinal, 1];
    if (conLatido) fila.push(Math.sin(omegaCardiaca * m.tS!), Math.cos(omegaCardiaca * m.tS!));
    return { x: fila, y: m.qLps };
  });
  const k = filas[0]!.x.length;
  const coef = minimosCuadrados(filas, k);
  if (!coef) return null;
  const pendiente = coef[0]!;
  if (!(pendiente < -1e-9)) return null; // pendiente no negativa: no es un vaciamiento
  // Bondad del ajuste de la recta sobre el flujo sin el latido ajustado.
  const limpio = filas.map((f) => ({ x: f.x[0]!, y: f.y - (conLatido ? coef[2]! * f.x[2]! + coef[3]! * f.x[3]! : 0) }));
  const n = limpio.length;
  let sx = 0,
    sy = 0,
    sxx = 0,
    sxy = 0,
    syy = 0;
  for (const m of limpio) {
    sx += m.x;
    sy += m.y;
    sxx += m.x * m.x;
    sxy += m.x * m.y;
    syy += m.y * m.y;
  }
  const den = n * sxx - sx * sx,
    varY = n * syy - sy * sy;
  const r2 = den > 1e-12 && varY > 1e-12 ? Math.pow(n * sxy - sx * sy, 2) / (den * varY) : 0;
  const tau = -1 / pendiente;
  return Number.isFinite(tau) && tau > 0 ? { tau, r2 } : null;
}

/** Mínimos cuadrados por ecuaciones normales con eliminación de Gauss (k ≤ 6 columnas); null si es singular. */
function minimosCuadrados(filas: { x: number[]; y: number }[], k: number): number[] | null {
  const A = Array.from({ length: k }, () => new Array<number>(k + 1).fill(0));
  for (const f of filas)
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) A[i]![j]! += f.x[i]! * f.x[j]!;
      A[i]![k]! += f.x[i]! * f.y;
    }
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[piv]![c]!)) piv = r;
    if (Math.abs(A[piv]![c]!) < 1e-14) return null;
    [A[c], A[piv]] = [A[piv]!, A[c]!];
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = A[r]![c]! / A[c]![c]!;
      for (let j = c; j <= k; j++) A[r]![j]! -= f * A[c]![j]!;
    }
  }
  return A.map((fila, i) => fila[k]! / fila[i]!);
}

/**
 * Índice de estrés: el exponente b del ajuste Paw(t) = a·t^b + c sobre la rampa de INSPIRACIÓN A FLUJO CONSTANTE
 * (Grasso, Ranieri). Con flujo constante el volumen crece con el tiempo, así que la forma de Paw frente a t es la
 * forma de la presión elástica frente al volumen dentro del volumen corriente:
 *
 *   b ≈ 1  recta: la distensibilidad no cambia mientras entra el volumen
 *   b < 1  cóncava hacia abajo: la distensibilidad MEJORA al insuflar (sigue reclutándose)
 *   b > 1  cóncava hacia arriba: la distensibilidad EMPEORA al insuflar (sobredistensión)
 *
 * El término constante c es la presión al abrirse el flujo, PEEP + R·Q: con flujo constante la caída resistiva no
 * cambia durante la rampa, así que restarla deja sólo el elástico. Con eso el ajuste es una regresión lineal sobre
 * log(Paw − c) frente a log(t), sin iteraciones ni valores iniciales que elegir.
 *
 * Devuelve null cuando la forma no significa lo que se cree: pocas muestras, presión recortada por un techo, o un
 * esfuerzo del paciente durante la rampa —entonces la curva es del paciente y del ventilador, no del pulmón—.
 */
export function stressIndex(muestras: { t: number; paw: number }[], omegaCardiaca = 0): number | null {
  if (muestras.length < 12) return null;
  const t0 = muestras[0]!.t;
  const c = muestras[0]!.paw;
  const tFin = muestras[muestras.length - 1]!.t - t0;
  if (!(tFin > 0)) return null;
  // Con latido y al menos 0,8 de ciclo cardíaco de rampa, el latido se estima y se descuenta antes (véase abajo). Con
  // menos rampa la sinusoide se confunde con la curvatura y el índice se acerca a 1 (con medio ciclo, hasta 0,15).
  if (omegaCardiaca > 0 && tFin >= (0.8 * 2 * Math.PI) / omegaCardiaca) return indiceConLatido(muestras, omegaCardiaca);
  // Se descarta el primer 10 % del tramo: ahí el logaritmo es singular y el escalón resistivo aún se está formando.
  let n = 0,
    sx = 0,
    sy = 0,
    sxx = 0,
    sxy = 0;
  for (const m of muestras) {
    const t = m.t - t0;
    const y = m.paw - c;
    if (t < 0.1 * tFin || !(y > 1e-6)) continue;
    const lx = Math.log(t),
      ly = Math.log(y);
    n += 1;
    sx += lx;
    sy += ly;
    sxx += lx * lx;
    sxy += lx * ly;
  }
  if (n < 8) return null;
  const den = n * sxx - sx * sx;
  if (Math.abs(den) < 1e-12) return null;
  const b = (n * sxy - sx * sy) / den;
  return Number.isFinite(b) ? b : null;
}

/**
 * Índice de estrés con oscilación cardiogénica. El latido mueve la rampa ±0,45 cmH₂O y, sin descontarlo, el índice de
 * una misma mecánica salta entre 0,93 y 1,10 según la fase del latido en que empiece la respiración. Se estima la
 * sinusoide a la frecuencia cardíaca junto con una línea de base cúbica —flexible para cualquier forma suave de la
 * rampa, sin suponer la potencia—, se resta y se aplica el método de siempre, con c en la presión al abrirse el flujo:
 * el resultado no depende de la fase y, con un ciclo cardíaco de rampa o más, queda a ≤ 0,02 del índice de la misma
 * curva sin latido (con 0,8 de ciclo, ≤ 0,06 en curvaturas extremas y ≤ 0,01 en las del motor).
 */
function indiceConLatido(muestras: { t: number; paw: number }[], omega: number): number | null {
  const t0 = muestras[0]!.t;
  const tFin = muestras[muestras.length - 1]!.t - t0;
  const filas = muestras
    .filter((m) => m.t - t0 >= 0.1 * tFin)
    .map((m) => {
      const t = m.t - t0,
        s = t / tFin;
      return { x: [1, s, s * s, s * s * s, Math.sin(omega * t), Math.cos(omega * t)], y: m.paw };
    });
  if (filas.length < 12) return null;
  const coef = minimosCuadrados(filas, 6);
  if (!coef) return null;
  const a = coef[4]!,
    b = coef[5]!;
  // Se resta el latido relativo al inicio de la rampa, así la primera muestra (c) queda como estaba.
  const limpias = muestras.map((m) => {
    const t = m.t - t0;
    return { t: m.t, paw: m.paw - a * Math.sin(omega * t) - b * (Math.cos(omega * t) - 1) };
  });
  return stressIndex(limpias);
}

/**
 * Estabilidad de meseta (P): máx−mín de Paw en toda la ventana tras un arranque de min(0.5 s, 30 % de la ventana),
 * para que un esfuerzo o una fuga en cualquier punto del bloqueo invaliden el resultado (PRC-02).
 */
export function plateauQuality(samples: { t: number; paw: number }[], windowS: number): { driftRate: number; reversal: number } | null {
  if (samples.length < 2) return null;
  const tFrom = Math.min(0.5, windowS * 0.3);
  const win = samples.filter((s) => s.t >= tFrom - 1e-9);
  if (win.length < 2) return null;
  // Deriva: tasa sobre un tramo final de duración fija. Una relajación todavía cae al principio de la oclusión y eso
  // no la invalida; lo que importa es si la presión ya se asentó cuando se lee la meseta, y eso es una velocidad.
  const tEnd = (win[win.length - 1] as { t: number }).t;
  const tramo = Math.min(PLATEAU_TAIL_S, (tEnd - (win[0] as { t: number }).t) / 2);
  const tail = win.filter((s) => s.t >= tEnd - tramo - 1e-9);
  const usadas = tail.length >= 2 ? tail : win;
  const span = (usadas[usadas.length - 1] as { t: number }).t - (usadas[0] as { t: number }).t;
  let mn = Infinity,
    mx = -Infinity;
  for (const s of usadas) {
    mn = Math.min(mn, s.paw);
    mx = Math.max(mx, s.paw);
  }
  // Excursión contra la tendencia: una relajación (monótona hacia abajo) o un llenado de PEEP total (monótono hacia
  // arriba) dan 0; un esfuerzo, una fuga o una oscilación mueven la presión en ambos sentidos y dan un valor alto.
  let runMin = Infinity,
    runMax = -Infinity,
    maxRise = 0,
    maxFall = 0;
  for (const s of win) {
    runMin = Math.min(runMin, s.paw);
    runMax = Math.max(runMax, s.paw);
    maxRise = Math.max(maxRise, s.paw - runMin);
    maxFall = Math.max(maxFall, runMax - s.paw);
  }
  return { driftRate: span > 1e-9 ? (mx - mn) / span : 0, reversal: Math.min(maxRise, maxFall) };
}

/** El índice de estrés de una respiración y, si no lo hay, por qué. La forma sólo habla del pulmón si nadie más la tocó. */
export function indiceDeEstres(b: BreathAccum, omegaCardiaca = 0): { stressIndex: number | null; stressIndexReason: string | null } {
  if (b.effortInFlow) return { stressIndex: null, stressIndexReason: 'esfuerzoDuranteLaRampa' };
  if (b.plimitReached || b.pmaxReached) return { stressIndex: null, stressIndexReason: 'presionRecortadaPorElTecho' };
  const v = stressIndex(b.flowSamples, omegaCardiaca);
  return v === null ? { stressIndex: null, stressIndexReason: 'sinRampaAFlujoConstante' } : { stressIndex: v, stressIndexReason: null };
}

/**
 * La constante de tiempo espiratoria de una respiración y, si no la hay, por qué.
 *
 * El umbral de bondad del ajuste (TAU_EXP_MIN_R2) es P y es el corazón del asunto: por debajo la rama espiratoria ya no
 * es una recta, y eso significa que el pulmón no se vacía como un solo compartimento. Medido sobre los escenarios: un
 * compartimento lineal da 1,000; el obstructivo SC-03 da 1,000 con tau larga; la espiración estrangulada de SC-16 cae por
 * debajo, que es exactamente lo que ese escenario enseña.
 */
export function constanteEspiratoria(b: BreathAccum, omegaCardiaca = 0): { tauExpS: number | null; tauExpReason: string | null } {
  if (b.effortInExp) return { tauExpS: null, tauExpReason: 'esfuerzoDuranteLaEspiracion' };
  // Con latido, la recta se ajusta junto con una sinusoide a la frecuencia cardíaca: la bondad del ajuste se juzga sobre
  // lo que queda al restar el latido, como se lee la curva ignorando sus ondulaciones.
  const r = expiratoryTimeConstant(b.expSamples, omegaCardiaca);
  if (r === null) return { tauExpS: null, tauExpReason: 'espiracionInsuficienteParaAjustar' };
  if (r.r2 < TAU_EXP_MIN_R2) return { tauExpS: null, tauExpReason: 'vaciamientoNoExponencial' };
  return { tauExpS: r.tau, tauExpReason: null };
}

/**
 * Esfuerzo con la vía ocluida (P0.1 y ΔPocc, E-136). Sin flujo el volumen pulmonar no cambia y, sin circuito
 * compresible, la Pva = Pel(V) − Pmus − latido: lo que cae la presión es el músculo. El latido (±0,45 cmH₂O en los
 * casos) lo conoce el simulador y lo resta (un equipo real no lo conoce y su P0.1 lo lleva encima). La Pva ocluida
 * también la mueven una fuga (el gas se escapa y la presión deriva), la espiración activa (la Pva sube y vuelve a bajar
 * al relajarse), el tejido que se asienta (sube despacio) y la compliance del circuito (que reparte la caída: dPaw =
 * −dPmus/(1 + Cc·E)). El inicio se busca en la presión, sobre una base que tiene que ser estable, y cada una de esas
 * perturbaciones deja la lectura inválida con su motivo en lugar de publicarla como esfuerzo.
 *
 * Caída de la Pva bajo su base (cmH2O), ya sin latido, con la que el esfuerzo queda detectado, P. Un esfuerzo menor
 * (SC-05, 0,6 cmH₂O) queda «sin esfuerzo detectado».
 */
export const OCCLUSION_EFFORT_DROP_CMH2O = 1;
/**
 * Pendiente de bajada (cmH2O/s) que aún cuenta como esfuerzo al retroceder desde la detección hasta su inicio, P. Los
 * pulsos del modelo empiezan mucho más empinados (riseRelax de 8 cmH2O y Ti 0,8 s: 15,7 cmH2O/s).
 */
export const OCCLUSION_ONSET_SLOPE_CMH2O_S = 0.5;
/** La P0.1 es la caída de la Pva a los 100 ms del inicio del esfuerzo ocluido (definición; Telias 2020, C15). */
export const P01_WINDOW_S = 0.1;
/**
 * Base que tiene que verse quieta antes del inicio (s), P. Con latido, la misma: el simulador conoce su presión en cada
 * instante y la resta antes de buscar nada, sin estimarlo (antes se ajustaba una sinusoide en un ciclo cardíaco entero:
 * pedía 0,75 s de base y una base con otra forma, como la subida de una espiración activa, desfasaba el ajuste).
 */
export const OCCLUSION_BASE_S = 0.2;
/**
 * Oscilación que se tolera en la base, ya sin latido (cmH₂O de pico a pico alrededor de la parábola ajustada), P. Con el latido de los casos sin restar
 * (0,9 de pico a pico) la P0.1 se equivocaba hasta 1,3 cmH₂O.
 */
export const OCCLUSION_BASE_RIPPLE_CMH2O = 0.3;
/**
 * Deriva de bajada que se tolera en la base (cmH₂O/s), P. Más es una fuga: el gas se escapa (con 4,4 L/min a 10 cmH₂O y
 * PEEP 5, ≈ 0,7 cmH₂O/s). Con 0,1 una fuga sólo pasa si pierde menos de ≈ 0,6 L/min a 10 cmH₂O. Una base que sube
 * despacio no invalida: es el tejido viscoelástico que se sigue asentando con la vía ocluida (medido en las bases
 * válidas: CC-06 0,05–0,38 cmH₂O/s, CC-08 0,03–0,29, banco con E₂ 3 y τ₂ 1,1 s 0,11–0,27). La P0.1 resta esa recta.
 */
export const OCCLUSION_BASE_DRIFT_CMH2O_S = 0.1;
/**
 * Pendiente de la base que ya no es asentamiento (cmH₂O/s), P: por encima de lo medido en las bases que se asientan
 * (hasta 0,38, véase `OCCLUSION_BASE_DRIFT_CMH2O_S`). Con el umbral anterior de 0,1 la base que se asienta salía «subía
 * antes de caer» en CC-06 (0/30 P0.1 válidas) y en ese banco.
 */
export const OCCLUSION_RISE_SLOPE_CMH2O_S = 0.5;
/**
 * Sesgo que la curvatura de la base puede meter en la P0.1 (cmH₂O), P: cuánto se aparta, en los 100 ms de la lectura, la
 * parábola ajustada a la base de la recta que se resta. Lo que importa es ese error, no la curvatura en sí: la cola de
 * un esfuerzo anterior que aún se relaja (SC-10, a 30/min: curvatura −1,3 cmH₂O/s², 0,02 cmH₂O en la lectura) o el
 * tejido que se asienta (hasta −0,35 en CC-06) apenas la mueven; una espiración activa que se relaja justo antes, sí
 * (con 1 cmH₂O, ≈ 0,4). Con una fuga de 4,4 L/min, la bajada que sigue a la cola de un esfuerzo de 0,3–1,5 salía como
 * P0.1 válida (0,07–0,12) sin este límite.
 */
export const OCCLUSION_BASE_BIAS_CMH2O = 0.05;
/**
 * El mismo sesgo frente a la P0.1 leída, P: una P0.1 pequeña no aguanta 0,05 cmH₂O de error. Con una fuga de 4,4 L/min y
 * un esfuerzo de 0,3 cmH₂O la base (la cola del esfuerzo anterior sobre la fuga) daba un sesgo de 0,034 y la lectura
 * salía 0,078 frente a 0,059. Con el 5 %, SC-10 (1,3 %) y las bases que se asientan (< 1 %) siguen valiendo.
 */
export const P01_BIAS_FRACTION = 0.05;
/** Tramo en que se juzga si el nivel de reposo de la oclusión cae (s), P. */
export const OCCLUSION_REST_WINDOW_S = 1;
/** ΔPocc: fracción de la caída que la Pva tiene que recuperar antes del fin de la oclusión, P. Sin ella es una fuga. */
export const OCCLUSION_RECOVERY_FRACTION = 0.5;

/** Por qué una lectura del esfuerzo ocluido no vale (claves de motivo; la interfaz las traduce). */
export type OcclusionReason = 'baseCortaAntesDelEsfuerzo' | 'baseOscilante' | 'fugaEnOclusion' | 'baseEnAscenso';

export interface OcclusionEffortOnset {
  /** Índice de la última muestra quieta antes de la bajada. */
  index: number;
  /** Inicio del esfuerzo (s desde el inicio de la oclusión), entre esa muestra y la siguiente. */
  tS: number;
  /** Pva de la base en el inicio, sin latido (cmH2O): la PEEP total de la oclusión. */
  pawCmH2O: number;
  /** Instante en que la caída, sin latido, superó el umbral de detección (s). */
  detectedAtS: number;
  /** Base: recta a + b·(t − tRefS) de la Pva sin latido (b, deriva en cmH2O/s). */
  base: { a: number; b: number; tRefS: number };
  /** Lo que la curvatura de la base movería la lectura en los 100 ms siguientes (cmH2O; `OCCLUSION_BASE_BIAS_CMH2O`). */
  sesgoCmH2O: number;
  /** null si la base es buena; si no, por qué la lectura no vale. El inicio sigue sirviendo para cerrar la oclusión. */
  motivo: OcclusionReason | null;
}

export interface OcclusionScan {
  /** Primer esfuerzo con inicio visible, o null. */
  onset: OcclusionEffortOnset | null;
  /** Hubo un esfuerzo que ya venía en curso al ocluir (su inicio no se vio) y se descartó. */
  effortInProgressAtStart: boolean;
  /**
   * El nivel de reposo de la Pva (su máximo, tramo a tramo) cayó de forma sostenida, como cae con una fuga; un esfuerzo
   * la hunde de golpe y vuelve al relajarse. Sólo se juzga en oclusiones de tres tramos o más.
   */
  restLevelFalls: boolean;
  /**
   * La última caída candidata aún no llega al umbral una vez restados el latido y la deriva: puede ser un esfuerzo que
   * todavía está bajando. Quien vigila la oclusión no debe dar esa caída por vista.
   */
  pendingConfirmation: boolean;
}

/**
 * Muestra de la oclusión: la Pva y la presión del latido en ese instante (cmH₂O), la que el corazón suma al músculo.
 * Ocluida y sin circuito compresible, la Pva es Pel(V) − Pmus − latido, así que la Pva sin latido es paw + latido. El
 * simulador conoce el latido; un ventilador real no, y su P0.1 lo lleva encima (±0,2–0,4 cmH₂O en 100 ms con el de
 * los casos).
 */
type Muestra = { t: number; paw: number; latido?: number };
/** Pva sin latido (cmH₂O). */
function sinLatido(m: Muestra): number {
  return m.paw + (m.latido ?? 0);
}

/** Retrocede desde `desde` mientras el valor siga bajando más rápido que `OCCLUSION_ONSET_SLOPE_CMH2O_S`. */
function retroceder(samples: readonly Muestra[], valor: (k: number) => number, desde: number): number {
  let j = desde;
  while (j > 0) {
    const dt = samples[j]!.t - samples[j - 1]!.t;
    if (!(dt > 0) || valor(j - 1) - valor(j) <= OCCLUSION_ONSET_SLOPE_CMH2O_S * dt) break;
    j--;
  }
  return j;
}

/** Base de la oclusión en [tA, tB]: la recta de la Pva sin latido y su ondulación alrededor. null sin muestras. */
function ajustarBase(samples: readonly Muestra[], tA: number, tB: number) {
  const ventana = samples.filter((m) => m.t >= tA - 1e-9 && m.t <= tB + 1e-9);
  if (ventana.length < 3) return null;
  const coef = minimosCuadrados(
    ventana.map((m) => ({ x: [1, m.t - tB], y: sinLatido(m) })),
    2,
  );
  if (!coef) return null;
  const base = { a: coef[0]!, b: coef[1]!, tRefS: tB };
  // La parábola ajustada (x = t − tB) da dos cosas: la ondulación alrededor de ella (lo que no es ni recta ni curva
  // suave: el ruido de la base) y el sesgo, cuánto se aparta de la recta entre el fin de la base y P01_WINDOW_S
  // después. Una base que se frena mucho (la relajación de una espiración activa) no es quieta.
  const parabola = minimosCuadrados(
    ventana.map((m) => ({ x: [1, m.t - tB, (m.t - tB) ** 2], y: sinLatido(m) })),
    3,
  );
  const curva = (x: number): number => (parabola ? parabola[0]! + parabola[1]! * x + parabola[2]! * x * x : base.a + base.b * x);
  let rMin = Infinity,
    rMax = -Infinity;
  for (const m of ventana) {
    const r = sinLatido(m) - curva(m.t - tB);
    rMin = Math.min(rMin, r);
    rMax = Math.max(rMax, r);
  }
  const desvio = (x: number): number => curva(x) - (base.a + base.b * x);
  return { base, ondulacion: rMax - rMin, sesgo: desvio(P01_WINDOW_S) - desvio(0) };
}
const nivelBase = (base: OcclusionEffortOnset['base'], t: number): number => base.a + base.b * (t - base.tRefS);

/**
 * Primer esfuerzo de una oclusión con su inicio visible, sobre la Pva sin latido. La que cae
 * `OCCLUSION_EFFORT_DROP_CMH2O` bajo su máximo previo es candidata; se retrocede mientras siga bajando a más de
 * `OCCLUSION_ONSET_SLOPE_CMH2O_S` y, justo antes, se ajusta la recta de la base (`OCCLUSION_BASE_S`). La caída se
 * confirma bajo esa base y el inicio se sitúa prolongando la pendiente del primer tramo empinado hasta el nivel de la
 * base: sin eso la P0.1 se leía hasta un paso antes (4 ms) y salía hasta 0,06 cmH₂O baja.
 *
 * Si el retroceso llega a la primera muestra, la oclusión empezó con el esfuerzo en curso: se descarta y se espera el
 * siguiente. La base decide el motivo: bajando (fuga: el gas se escapa, a más de `OCCLUSION_BASE_DRIFT_CMH2O_S`),
 * subiendo de más o frenándose (espiración activa: al relajarse la Pva cae sin que haya esfuerzo inspiratorio; un
 * esfuerzo que se relaja; la presión que aún se equilibra), a más de `OCCLUSION_RISE_SLOPE_CMH2O_S` o con una curvatura
 * que movería la lectura más de `OCCLUSION_BASE_BIAS_CMH2O`, oscilante (más de
 * `OCCLUSION_BASE_RIPPLE_CMH2O`) o más corta de lo pedido. Una base que sube despacio (el tejido que se asienta) es
 * válida y su recta se resta. Con `seguirTrasBaseInvalida` (bloqueo espiratorio, que no se cierra con el primer
 * esfuerzo) un inicio con base inválida no detiene la búsqueda: se devuelve el primero con base válida y, si no lo hay,
 * el primero.
 */
export function occlusionEffortOnset(samples: readonly Muestra[], seguirTrasBaseInvalida = false): OcclusionScan {
  const t0 = samples[0]?.t ?? 0;
  const valor = (k: number): number => sinLatido(samples[k]!);
  let enCurso = false;
  let pendiente = false;
  let primeroInvalido: OcclusionEffortOnset | null = null;
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < samples.length; i++) {
    const p = valor(i);
    if (p > max) max = p;
    if (max - p < OCCLUSION_EFFORT_DROP_CMH2O) continue;
    let j = retroceder(samples, valor, i);
    let lectura: { onset: OcclusionEffortOnset } | 'enCurso' | 'sinConfirmar' = 'sinConfirmar';
    // Con una base que deriva, la caída confirmada puede retroceder a otro sitio: se ajusta y se repite.
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      if (j === 0) {
        lectura = 'enCurso';
        break;
      }
      const tB = samples[j]!.t;
      const ajuste = ajustarBase(samples, Math.max(t0, tB - OCCLUSION_BASE_S), tB);
      if (!ajuste) break;
      const { base } = ajuste;
      let k = j;
      // La caída se confirma contra el nivel de la base al final de su ventana, sin prolongar la recta: una base que sube
      // y se frena (el asentamiento tras un esfuerzo, CC-06) quedaba 1 cmH₂O bajo la recta prolongada sin esfuerzo alguno.
      while (k < samples.length && nivelBase(base, Math.min(samples[k]!.t, tB)) - valor(k) < OCCLUSION_EFFORT_DROP_CMH2O) k++;
      if (k >= samples.length) break; // la caída no llega bajo la base: no es (todavía) un esfuerzo
      const jq = retroceder(samples, valor, k);
      if (jq === 0) {
        lectura = 'enCurso';
        break;
      }
      if (jq !== j && vuelta < 3) {
        j = jq;
        continue;
      }
      const a = samples[jq]!,
        b = samples[jq + 1]!,
        c = samples[jq + 2];
      const nivel = nivelBase(base, a.t);
      let tS = a.t;
      const pendienteInicio = c && c.t > b.t ? (valor(jq + 1) - valor(jq + 2)) / (c.t - b.t) : 0;
      if (pendienteInicio > 0) tS = Math.min(b.t, Math.max(a.t, b.t - (nivel - valor(jq + 1)) / pendienteInicio));
      let motivo: OcclusionReason | null = null;
      if (base.b < -OCCLUSION_BASE_DRIFT_CMH2O_S) motivo = 'fugaEnOclusion';
      else if (base.b > OCCLUSION_RISE_SLOPE_CMH2O_S) motivo = 'baseEnAscenso';
      // Antes que el sesgo: con una base ruidosa la parábola tampoco dice nada.
      else if (ajuste.ondulacion > OCCLUSION_BASE_RIPPLE_CMH2O) motivo = 'baseOscilante';
      else if (Math.abs(ajuste.sesgo) > OCCLUSION_BASE_BIAS_CMH2O) motivo = 'baseEnAscenso';
      else if (a.t - t0 < OCCLUSION_BASE_S - 1e-9) motivo = 'baseCortaAntesDelEsfuerzo';
      lectura = {
        onset: { index: jq, tS, pawCmH2O: nivelBase(base, tS), detectedAtS: samples[k]!.t, base, sesgoCmH2O: ajuste.sesgo, motivo },
      };
      break;
    }
    if (typeof lectura === 'object') {
      const onset = lectura.onset;
      if (!onset.motivo || !seguirTrasBaseInvalida)
        return { onset, effortInProgressAtStart: enCurso, restLevelFalls: reposoCae(samples), pendingConfirmation: false };
      primeroInvalido ??= onset;
      // Se salta este esfuerzo: la búsqueda sigue cuando la Pva vuelve cerca de su base.
      while (i + 1 < samples.length && valor(i) < onset.pawCmH2O - OCCLUSION_EFFORT_DROP_CMH2O / 2) i++;
      max = Number.NEGATIVE_INFINITY;
      continue;
    }
    if (lectura === 'enCurso') enCurso = true;
    // Descartado (en curso al ocluir) o sin confirmar: se espera una caída nueva desde aquí. La caída sin confirmar se
    // vuelve a juzgar en la búsqueda siguiente, que empieza otra vez desde la primera muestra (por eso quien vigila la
    // oclusión no debe rebajar su máximo mientras esté pendiente).
    pendiente = lectura === 'sinConfirmar';
    max = p;
  }
  return { onset: primeroInvalido, effortInProgressAtStart: enCurso, restLevelFalls: reposoCae(samples), pendingConfirmation: pendiente };
}

/**
 * Nivel de reposo que cae de forma sostenida, como con una fuga. Se toma el máximo de la Pva sin latido en tramos
 * seguidos de `ancho` s (un esfuerzo la hunde, no la sube) y, de cada tramo, el mayor de los que
 * vienen después: un tramo hundido por un esfuerzo que luego se relaja no cuenta. La fuga hace caer ese nivel en la
 * mayoría de los pasos de un tramo al siguiente (cada caída, al menos `OCCLUSION_BASE_DRIFT_CMH2O_S`·`ancho`) y en total
 * `OCCLUSION_EFFORT_DROP_CMH2O`. Un esfuerzo en el último tramo también lo hunde, pero en un solo paso y tras tramos
 * quietos: comparando sólo el primer tramo con el último, SC-18 y CC-06 daban «fuga» sin fuga en 3–10 de cada 20
 * bloqueos. Hacen falta al menos tres tramos.
 */
function reposoCae(samples: readonly Muestra[], ancho = OCCLUSION_REST_WINDOW_S): boolean {
  const n = samples.length;
  if (n < 2) return false;
  const t0 = samples[0]!.t;
  const tramos = Math.floor((samples[n - 1]!.t - t0) / ancho);
  if (tramos < 3) return false;
  const nivel = new Array<number>(tramos).fill(Number.NEGATIVE_INFINITY);
  for (const m of samples) {
    const k = Math.floor((m.t - t0) / ancho);
    if (k < tramos) nivel[k] = Math.max(nivel[k]!, sinLatido(m));
  }
  for (let k = tramos - 2; k >= 0; k--) nivel[k] = Math.max(nivel[k]!, nivel[k + 1]!);
  let caidas = 0;
  for (let k = 1; k < tramos; k++) if (nivel[k - 1]! - nivel[k]! >= OCCLUSION_BASE_DRIFT_CMH2O_S * ancho) caidas++;
  return 2 * caidas >= tramos - 1 && nivel[0]! - nivel[tramos - 1]! >= OCCLUSION_EFFORT_DROP_CMH2O;
}

/** Pva sin latido interpolada en el instante t (s), buscando desde la muestra `desde`; null fuera de las muestras. */
function pawLimpiaEn(samples: readonly Muestra[], onset: OcclusionEffortOnset, t: number, desde = 0): number | null {
  for (let i = Math.max(1, desde); i < samples.length; i++) {
    const a = samples[i - 1]!,
      b = samples[i]!;
    if (b.t + 1e-9 < t) continue;
    if (a.t - 1e-9 > t) return null;
    const u = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1;
    const pa = sinLatido(a),
      pb = sinLatido(b);
    return pa + u * (pb - pa);
  }
  return null;
}

/**
 * P0.1 (cmH2O, positiva): lo que cae la Pva, sin latido, en los 100 ms que siguen al inicio del esfuerzo. null si la
 * oclusión no duró esos 100 ms después del inicio. No juzga la base: eso lo dice `onset.motivo`.
 */
export function readP01(samples: readonly Muestra[], onset: OcclusionEffortOnset): number | null {
  const t = onset.tS + P01_WINDOW_S;
  const fin = pawLimpiaEn(samples, onset, t, onset.index);
  // Contra la recta de la base prolongada si subía: ese asentamiento del tejido no es esfuerzo (sin restarlo, la P0.1 de
  // CC-06 y del banco viscoelástico salía baja). Si bajaba (una fuga pequeña, tolerada), no: la fuga se frena al caer la
  // presión con el esfuerzo, y prolongarla restaba de más (0,007 frente a 0,004 con 0,3 L/min).
  return fin === null ? null : onset.pawCmH2O + Math.max(0, onset.base.b) * P01_WINDOW_S - fin;
}

/**
 * ΔPocc de una oclusión espiratoria con esfuerzo (Bertoni 2019, C20): la caída mayor de la Pva, sin latido, bajo la PEEP
 * total de la base estable que precede a un esfuerzo con inicio visible (`occlusionEffortOnset`), hasta que la presión
 * se recupera. Negativa. Un esfuerzo que ya venía en curso al ocluir no cuenta: su caída se mediría desde una base que
 * ya estaba hundida. `recuperada` false si la Pva no vuelve a recuperar `OCCLUSION_RECOVERY_FRACTION` de la caída antes
 * del fin: o el gas se escapa (fuga) o el esfuerzo no cupo entero en la oclusión.
 */
export function occlusionPressureSwing(
  samples: readonly Muestra[],
  onset: OcclusionEffortOnset,
): { deltaCmH2O: number; peepTotCmH2O: number; minCmH2O: number; tMinS: number; recuperada: boolean; tFinS: number } {
  let min = Number.POSITIVE_INFINITY,
    tMin = onset.tS,
    tFin = samples.at(-1)?.t ?? onset.tS,
    recuperada = false;
  for (let k = onset.index; k < samples.length; k++) {
    const p = sinLatido(samples[k]!);
    if (p < min) {
      min = p;
      tMin = samples[k]!.t;
    } else if (p - min >= OCCLUSION_RECOVERY_FRACTION * (onset.pawCmH2O - min) && onset.pawCmH2O - min >= OCCLUSION_EFFORT_DROP_CMH2O) {
      recuperada = true;
      tFin = samples[k]!.t;
      break;
    }
  }
  return { deltaCmH2O: min - onset.pawCmH2O, peepTotCmH2O: onset.pawCmH2O, minCmH2O: min, tMinS: tMin, recuperada, tFinS: tFin };
}

/**
 * Salto de la Pva ocluida (cmH₂O en un solo paso por encima de los pasos vecinos), P. El músculo baja la presión de
 * forma continua: aun un esfuerzo brusco (medio seno de 20 cmH₂O en 0,3 s) cambia su bajada entre pasos de 4 ms en
 * centésimas. Una fuga o una desconexión que aparecen con la vía ocluida la bajan de golpe: la Y pasa a ser un divisor
 * entre la vía aérea y el orificio (4,4 L/min a 10 cmH₂O con PEEP 5: ≈ 0,34 cmH₂O en un paso; desconexión: la PEEP
 * entera). Sin esta comprobación la P0.1 sumaba el salto: 1,90–2,08 en lugar de 1,56 con la fuga, 5,8 con la desconexión.
 */
export const OCCLUSION_STEP_CMH2O = 0.1;

/**
 * true si la Pva ocluida, sin latido, baja de golpe en algún paso entre el inicio de la oclusión y `tHastaS`: un paso que
 * cae `OCCLUSION_STEP_CMH2O` más que sus dos vecinos. Así se ve la fuga que empieza con la vía ya ocluida, aunque sea
 * justo con el esfuerzo.
 */
export function occlusionPressureStep(samples: readonly Muestra[], onset: OcclusionEffortOnset, tHastaS: number): boolean {
  const caida = (k: number): number => sinLatido(samples[k - 1]!) - sinLatido(samples[k]!);
  for (let k = 2; k < samples.length && samples[k - 1]!.t <= tHastaS + 1e-9; k++) {
    const vecinos = Math.max(caida(k - 1), k + 1 < samples.length ? caida(k + 1) : Number.NEGATIVE_INFINITY, 0);
    if (caida(k) > vecinos + OCCLUSION_STEP_CMH2O) return true;
  }
  return false;
}
