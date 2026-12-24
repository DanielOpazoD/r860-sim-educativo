/**
 * Pestaña «Resumen»: el esquema de una respiración con sus tres presiones marcadas, y las cuatro fórmulas con los
 * números de esta respiración sustituidos. Presentación pura sobre lo que el motor publica; aquí no se calcula física.
 */
import { ACELERACION_EQUILIBRIO, DEFAULT_GAS } from '../engine/gasExchange';
import type { EngineFrame } from '../engine/simulator';
import { diagnosticoPendiente } from './caseEvaluation';
import type { AppContext } from './context';
import { $, $$, esc } from './dom';
import { formatTexto as f } from '../domain/units';
import { DOCENTE as D } from '../render/monitorPalette';
import { conCitas } from './helpPanels';
import { humanReason } from './humanize';
import { estres, niveles, tarjetas, titulacion, type PuntoTitulacion, type Tarjeta } from './teaching';

export interface TeachingView {
  render(): void;
}

/** Esquema de una respiración en volumen control: rampa, meseta y espiración, a la escala de lo medido. */
function esquema(fr: EngineFrame, oculto: (k: string) => boolean): string {
  const nv = niveles(fr);
  // En examen cada llave enseña su número sólo si todas las mediciones que lo componen ya se estimaron; la consigna
  // (PEEP programada) no se tapa nunca: no es una medición.
  const ver = (k: string): boolean => !oculto(k);
  const verPeep = nv.peepOrigen === 'bloqueo' ? ver('pplat') && ver('driving') : nv.peepOrigen === 'peepe' ? ver('peepe') : true;
  const cifra = (visible: boolean, texto: string): string => (visible ? texto : '?');
  const techo = Math.max(40, (nv.ppico ?? 20) * 1.25);
  const W = 880,
    H = 156,
    izq = 58,
    der = 200, // se reserva la banda derecha para las llaves y sus rótulos
    base = H - 24,
    alto = base - 20;
  const y = (p: number): number => base - (p / techo) * alto;
  const x0 = izq,
    xIns = izq + 190, // fin de la rampa: Ppico
    xMes = izq + 300, // fin de la meseta: Pplat
    xFin = W - der;
  const peep = nv.peep;
  const peepe = nv.peepe; // sólo cuando difiere de la anterior: entre las dos está la PEEP intrínseca
  const pplat = nv.pplat;
  const ppico = nv.ppico;
  const hayMeseta = pplat !== null && ppico !== null;

  // Sin meseta medida se dibuja igualmente la forma, pero sin las llaves ni los números que exigen la oclusión.
  const pPico = ppico ?? peep + 15;
  const pPlat = pplat ?? peep + 10;
  // La curva de la vía aérea vuelve a la PEEP PROGRAMADA al espirar: la total es alveolar y no se ve en el trazado.
  const pBase = peepe ?? peep;
  const curva = `M ${x0} ${y(pBase)} L ${xIns} ${y(pPico)} L ${xIns} ${y(pPlat)} L ${xMes} ${y(pPlat)} L ${xMes} ${y(pBase)} L ${xFin} ${y(pBase)}`;

  const linea = (p: number, rotulo: string, color: string): string =>
    `<line x1="${izq}" y1="${y(p)}" x2="${xFin + 8}" y2="${y(p)}" stroke="${color}" stroke-width="1" stroke-dasharray="4 4" opacity=".65"/>` +
    `<text x="${izq - 8}" y="${y(p) + 4}" text-anchor="end" font-size="12" fill="${color}">${rotulo}</text>`;

  /**
   * Llave vertical con su rótulo en UNA línea, a la derecha del trazo. Las tres comparten columna: como cada una abarca
   * un tramo distinto de presión, sus rótulos caen a alturas distintas y no se pisan. Repartirlas en tres columnas los
   * hacía solaparse en horizontal, porque el texto es más ancho que la separación.
   */
  const llave = (pa: number, pb: number, titulo: string, valor: string, color: string): string => {
    const xs = xFin + 14;
    const ya = y(pa),
      yb = y(pb),
      ym = (ya + yb) / 2;
    return (
      `<path d="M ${xs} ${ya} h 8 V ${yb} h -8" fill="none" stroke="${color}" stroke-width="1.5"/>` +
      `<text x="${xs + 16}" y="${ym + 4}" font-size="12" fill="${color}" font-weight="600">${esc(valor)}` +
      `<tspan fill="${D.texto}" font-weight="400"> · ${esc(titulo)}</tspan></text>`
    );
  };

  const llaves = hayMeseta
    ? llave(pPico, pPlat, 'resistiva, R·Q', cifra(ver('ppeak') && ver('pplat'), `${f(pPico - pPlat, 1)} cmH₂O`), D.resistiva) +
      llave(pPlat, peep, 'elástica, ΔP', cifra(ver('pplat') && verPeep, `${f(pPlat - peep, 1)} cmH₂O`), D.elastica) +
      // Con atrapamiento la carga elástica se mide desde la PEEP TOTAL, y el tramo que va de la programada a la total
      // es la PEEP intrínseca: el esquema la dibuja aparte en vez de esconderla dentro de la elástica.
      (peepe !== null
        ? llave(peep, peepe, 'PEEP intrínseca', cifra(ver('peepe') && verPeep, `${f(peep - peepe, 1)} cmH₂O`), D.peepi)
        : '') +
      llave(
        peepe ?? peep,
        0,
        peepe !== null ? 'PEEP programada' : 'PEEP',
        cifra(peepe !== null ? ver('peepe') : verPeep, `${f(peepe ?? peep, 1)} cmH₂O`),
        D.peep,
      )
    : `<text x="${xFin + 14}" y="${y(pPlat)}" font-size="12" fill="${D.texto}">Haz un bloqueo inspiratorio</text>` +
      `<text x="${xFin + 14}" y="${y(pPlat) + 15}" font-size="12" fill="${D.texto}">para separar las dos cargas</text>`;

  return (
    `<svg viewBox="0 0 ${W} ${H}" class="edu-svg" role="img" aria-label="Esquema de la presión de vía aérea en una respiración, con la carga resistiva y la elástica separadas">` +
    `<line x1="${izq}" y1="${base}" x2="${xFin + 8}" y2="${base}" stroke="${D.eje}" stroke-width="1"/>` +
    `<text x="${izq + 4}" y="14" font-size="12" fill="${D.formula}" font-family="ui-monospace, Menlo, monospace">Pva = PEEP + R·Q + V/C</text>` +
    linea(peepe ?? peep, peepe !== null ? 'PEEP' : 'PEEP', D.peep) +
    (peepe !== null ? linea(peep, 'PEEPtot', D.peepi) : '') +
    (hayMeseta ? linea(pPlat, 'Pplat', D.elastica) + linea(pPico, 'Ppico', D.resistiva) : '') +
    `<path d="${curva}" fill="none" stroke="${D.traza}" stroke-width="2.5" stroke-linejoin="round"/>` +
    `<text x="${(x0 + xIns) / 2}" y="${base + 14}" text-anchor="middle" font-size="11" fill="${D.texto}">flujo entrando</text>` +
    `<text x="${(xIns + xMes) / 2}" y="${base + 14}" text-anchor="middle" font-size="11" fill="${D.texto}">oclusión</text>` +
    `<text x="${(xMes + xFin) / 2}" y="${base + 14}" text-anchor="middle" font-size="11" fill="${D.texto}">espiración</text>` +
    llaves +
    `</svg>`
  );
}

/** Qué métrica muestra cada tarjeta y qué mediciones mezcla su fórmula sustituida (para taparlas en examen). */
const CLAVE_TARJETA: Record<string, string> = { ppico: 'ppeak', pplat: 'pplat', driving: 'driving', cstat: 'cstat' };
const MEZCLA_TARJETA: Record<string, string[]> = {
  ppico: ['ppeak', 'pplat', 'driving', 'peepe'],
  pplat: ['pplat', 'driving'],
  driving: ['pplat', 'driving'],
  cstat: ['cstat', 'driving', 'vte'],
};

function tarjetaHTML(t: Tarjeta, oculto: (k: string) => boolean): string {
  const clave = CLAVE_TARJETA[t.id] ?? t.id;
  // Tapar el número pero dejar el color «dentro/fuera» delataría el veredicto: con el «?» el estado se neutraliza.
  const tapado = oculto(clave) && t.valor !== null;
  const valor = tapado ? '?' : t.valor === null ? '—' : f(t.valor, t.decimales);
  // La sustitución mezcla otras mediciones: se oculta entera si cualquiera de sus ingredientes sigue tapado,
  // o si la propia medición de la tarjeta lo está (enseñar «23 = 5 + 8 + 10» ya responde la estimación).
  const tapaSustitucion = tapado || (t.sustituida !== null && (MEZCLA_TARJETA[t.id] ?? []).some(oculto));
  const formula = tapaSustitucion
    ? `<code class="edu-formula">${esc(t.formula)}</code>`
    : t.sustituida
      ? `<code class="edu-formula">${esc(t.formula)} <span class="edu-flecha">→</span> <b>${esc(t.sustituida)}</b></code>`
      : `<code class="edu-formula">${esc(t.formula)}</code>`;
  const mensaje = tapado
    ? '<p class="edu-falta">En examen se revela al estimar la medición en la columna numérica.</p>'
    : t.valor === null
      ? `<p class="edu-falta">${esc(t.faltaPara)}</p>`
      : t.aviso
        ? `<p class="edu-falta">${esc(t.aviso)}</p>`
        : null;
  const ref = t.referencia
    ? `<p class="edu-ref">${conCitas(t.referencia.texto)}</p>`
    : '<p class="edu-ref edu-sinref">Sin rango de referencia</p>';
  return (
    `<article class="edu-card edu-${tapado ? 'sinDato' : t.estado}">` +
    `<header><h3>${esc(t.titulo)}</h3><b>${esc(valor)}<small>${esc(t.unidad)}</small></b></header>` +
    formula +
    (mensaje ?? ref) +
    `<details class="edu-more"><summary>Por qué</summary><p class="edu-nota">${conCitas(t.nota.trim())}</p></details>` +
    `</article>`
  );
}

/**
 * Los «Por qué» abiertos, por el título de su tarjeta, para volver a abrirlos tras repintar: las cifras cambian en cada
 * respiración, y lo que se estaba leyendo se cerraba solo. El foco del teclado vuelve también al suyo.
 */
function conservarPorQue(cuerpo: HTMLElement): () => void {
  const todos = (): HTMLDetailsElement[] => [...cuerpo.querySelectorAll<HTMLDetailsElement>('details.edu-more')];
  const clave = (d: HTMLDetailsElement): string => d.parentElement?.querySelector('h3')?.textContent ?? '';
  const abiertos = new Set(
    todos()
      .filter((d) => d.open)
      .map(clave),
  );
  const enfocado = todos().find((d) => d.contains(document.activeElement));
  const foco = enfocado && clave(enfocado);
  return () => {
    for (const d of todos()) {
      if (abiertos.has(clave(d))) d.open = true;
      if (foco !== undefined && clave(d) === foco) d.querySelector('summary')?.focus({ preventScroll: true });
    }
  };
}

/** Silueta de la rampa de presión para un exponente dado: la forma que tiene el índice de estrés. */
function silueta(b: number, activo: boolean, titulo: string, pie: string): string {
  const W = 132,
    H = 62,
    m = 8;
  const pts: string[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    pts.push(`${(m + u * (W - 2 * m)).toFixed(1)},${(H - m - Math.pow(u, b) * (H - 2 * m)).toFixed(1)}`);
  }
  const color = activo ? D.traza : D.inactiva;
  return (
    `<figure class="edu-silueta${activo ? ' activa' : ''}">` +
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(titulo)}">` +
    `<polyline points="${m},${H - m} ${W - m},${H - m}" fill="none" stroke="${D.eje}" stroke-width="1"/>` +
    `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>` +
    `</svg><figcaption><b>${esc(titulo)}</b><span>${esc(pie)}</span></figcaption></figure>`
  );
}

/** Curva de titulación con los puntos que el alumno midió; sin puntos, dice cómo construirla. */
function graficoTitulacion(puntos: PuntoTitulacion[], oculto: (k: string) => boolean): string {
  const { puntos: p, mejor } = titulacion(puntos);
  // Cada punto es una Cstat: con la métrica tapada, sus rótulos también (la posición ya la dibuja la geometría).
  const verCstat = !oculto('cstat');
  if (p.length < 2)
    return (
      `<p class="edu-falta">Mide la compliance con un bloqueo inspiratorio a distintas PEEP y aquí se dibuja tu curva. ` +
      `Llevas ${p.length} de los 2 puntos que hacen falta para empezar a verla.</p>`
    );
  const W = 380,
    H = 150,
    izq = 44,
    aba = 26;
  const xs = p.map((q) => q.peep),
    ys = p.map((q) => q.cstat);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y1 = Math.max(...ys) * 1.12;
  const X = (v: number): number => izq + ((v - x0) / Math.max(1e-9, x1 - x0)) * (W - izq - 12);
  const Y = (v: number): number => H - aba - (v / y1) * (H - aba - 12);
  const linea = p.map((q) => `${X(q.peep).toFixed(1)},${Y(q.cstat).toFixed(1)}`).join(' ');
  const circulos = p
    .map(
      (q) =>
        `<circle cx="${X(q.peep).toFixed(1)}" cy="${Y(q.cstat).toFixed(1)}" r="${q === mejor ? 5 : 3.5}" fill="${q === mejor ? D.elastica : D.formula}"/>`,
    )
    .join('');
  const marca = mejor
    ? `<text x="${Math.min(W - 90, X(mejor.peep) + 8).toFixed(1)}" y="${(Y(mejor.cstat) - 8).toFixed(1)}" font-size="11" fill="${D.elastica}" font-weight="600">` +
      `${verCstat ? f(mejor.cstat, 0) : '?'} a PEEP ${f(mejor.peep, 0)}</text>`
    : '';
  return (
    `<svg viewBox="0 0 ${W} ${H}" class="edu-titulacion" role="img" aria-label="Compliance estática medida a distintas PEEP">` +
    `<line x1="${izq}" y1="${H - aba}" x2="${W - 12}" y2="${H - aba}" stroke="${D.eje}" stroke-width="1"/>` +
    `<line x1="${izq}" y1="12" x2="${izq}" y2="${H - aba}" stroke="${D.eje}" stroke-width="1"/>` +
    `<polyline points="${linea}" fill="none" stroke="${D.formula}" stroke-width="1.5"/>` +
    circulos +
    marca +
    `<text x="${izq + 4}" y="12" font-size="10" fill="${D.texto}">${verCstat ? `${f(y1, 0)} mL/cmH₂O` : '?'}</text>` +
    `<text x="${izq - 6}" y="${H - aba}" text-anchor="end" font-size="10" fill="${D.texto}">0</text>` +
    `<text x="${izq}" y="${H - 8}" font-size="10" fill="${D.texto}">PEEP ${f(x0, 0)}</text>` +
    `<text x="${W - 12}" y="${H - 8}" text-anchor="end" font-size="10" fill="${D.texto}">PEEP ${f(x1, 0)}</text>` +
    `</svg>`
  );
}

/** Potencia mecánica con su descomposición: la energía que va contra la PEEP, la resistiva y la elástica de la última respiración. */
function potenciaHTML(fr: EngineFrame, oculto: (k: string) => boolean): string {
  const pm = fr.metrics.mechPower;
  const valor = pm && pm.value !== null ? (oculto('mechPower') ? '?' : `${f(pm.value, 1)}<small>J/min</small>`) : '—';
  const s = fr.settings;
  const peep = s.peep === 'off' ? 0 : s.peep;
  const vte = fr.metrics.vte?.value ?? null,
    ppeak = fr.metrics.ppeak?.value ?? null,
    pplat = fr.metrics.pplatCycle?.value ?? fr.procedure.last.inspHold?.values.pplat?.value ?? null,
    rr = fr.metrics.rr?.value ?? null;
  // En examen cada cifra medida se tapa por separado; la PEEP es consigna y queda a la vista.
  const cifra = (keys: string[], texto: string): string => (keys.every((k) => !oculto(k)) ? texto : '?');
  const hayVteRr = vte !== null && rr !== null;
  // Las partes son las de Gattinoni: flujo constante y la PEEP programada; la cabecera es la integral exacta. Con
  // auto-PEEP, una curva no lineal o fuera de VC no suman lo mismo (en SC-03 faltaba un 22 %), y se dice. Un «resto»
  // calculado no sirve: la cabecera promedia el último minuto y las partes son de una respiración.
  const contraPeep = hayVteRr ? 0.098 * rr * vte * peep : 0;
  const resistiva = hayVteRr && ppeak !== null && pplat !== null ? 0.098 * rr * vte * Math.max(0, ppeak - pplat) : 0;
  const elastica = hayVteRr && pplat !== null ? 0.098 * rr * vte * 0.5 * Math.max(0, pplat - peep) : 0;
  const notaAprox =
    ' (aproximación de flujo constante con la PEEP programada: no suma la cifra de arriba con auto-PEEP, una curva no lineal o en presión control)';
  const partes =
    hayVteRr && ppeak !== null
      ? `Con la última respiración (${cifra(['vte'], f(vte * 1000, 0))} mL a ${cifra(['rr'], f(rr, 0))}/min): contra la PEEP ${cifra(['vte', 'rr'], f(contraPeep, 1))} J/min` +
        (pplat !== null
          ? ` · resistiva ${cifra(['vte', 'rr', 'ppeak', 'pplat'], f(resistiva, 1))} · elástica ${cifra(['vte', 'rr', 'pplat'], f(elastica, 1))}${notaAprox}`
          : ' · resistiva y elástica juntas: mide una Pplat para separarlas') +
        '.'
      : 'Aparece con la ventana de respiraciones completa.';
  return (
    `<section class="edu-bloque">` +
    `<header><h3>Potencia mecánica</h3><b>${valor}</b></header>` +
    `<p class="edu-nota">${esc(partes)}</p>` +
    `<details class="edu-more"><summary>Por qué</summary><p class="edu-ref">Es el área presión-volumen de cada inspiración por la frecuencia: presión, volumen y frecuencia en un solo número (${conCitas('Gattinoni 2016')}). ` +
    `Bajar el VT la reduce; subir la frecuencia para mantener la PaCO₂ la devuelve.</p></details>` +
    `</section>`
  );
}

function proteccionHTML(fr: EngineFrame, puntos: PuntoTitulacion[], oculto: (k: string) => boolean): string {
  const e = estres(fr);
  // En examen el número, el régimen que describe y la silueta activa van tapados: cualquiera de los tres respondería
  // la estimación antes de que el alumno la escriba.
  const taparEstres = oculto('stressIndex') && e.valor !== null;
  const activo = (r: string): boolean => !taparEstres && e.regimen === r;
  const cabecera = taparEstres ? '?' : e.valor === null ? '—' : f(e.valor, 2);
  const lectura = taparEstres
    ? 'En examen se revela al estimar la medición en la columna numérica.'
    : e.valor === null
      ? `No se puede leer aquí: ${humanReason(e.motivo)}.`
      : e.lectura;
  const grafico = graficoTitulacion(puntos, oculto);
  const tituloCurva = 'Tu propia curva: cada punto es una compliance que mediste con un bloqueo a esa PEEP.';
  const mensajeCurva = puntos.length < 2 ? grafico : `${grafico}<p class="edu-nota">${tituloCurva}</p>`;
  const porQueCurva =
    puntos.length < 2
      ? `${tituloCurva} El máximo es la mayor Cstat de los puntos medidos en este modelo; no identifica una PEEP clínicamente segura ni demuestra beneficio.`
      : 'El máximo es la mayor Cstat de los puntos medidos en este modelo; no identifica una PEEP clínicamente segura ni demuestra beneficio.';
  return (
    `<div class="edu-prot">` +
    `<section class="edu-bloque">` +
    `<header><h3>Índice de estrés</h3><b>${esc(cabecera)}</b></header>` +
    `<div class="edu-siluetas">` +
    silueta(0.6, activo('reclutando'), 'b < 0,9', 'sigue reclutando') +
    silueta(1.0, activo('recta'), 'b ≈ 1', 'recta') +
    silueta(1.55, activo('sobredistension'), 'b > 1,1', 'sobredistensión') +
    `</div>` +
    `<p class="edu-nota">${esc(lectura)}</p>` +
    `<details class="edu-more"><summary>Por qué</summary><p class="edu-ref">Es la forma de la rampa de presión con <b>flujo constante</b>: con el volumen creciendo a ritmo fijo, ` +
    `esa forma es la de la curva presión-volumen dentro del volumen corriente. Sólo se lee con el paciente pasivo y sin techo de presión de por medio. Las bandas de 0,9 y 1,1 se estudiaron en cerdos (${conCitas('Grasso 2004')}).</p>` +
    `</details>` +
    `</section>` +
    `<section class="edu-bloque">` +
    `<header><h3>Titulación de PEEP</h3><b>${puntos.length}<small>${puntos.length === 1 ? 'punto' : 'puntos'}</small></b></header>` +
    mensajeCurva +
    `<details class="edu-more"><summary>Por qué</summary><p class="edu-ref">${esc(porQueCurva)}</p></details>` +
    `</section>` +
    potenciaHTML(fr, oculto) +
    `</div>`
  );
}

/** Lectura en una frase de hacia dónde va el CO₂ con la ventilación de ahora; no es un diagnóstico. */
function tendencia(paco2: number, objetivo: number | null): string {
  if (objetivo === null) return 'Sin ventilación alveolar: el CO₂ sólo se acumula.';
  if (objetivo > paco2 + 1) return `Con esta ventilación sube hacia ${f(objetivo, 0)} mmHg.`;
  if (objetivo < paco2 - 1) return `Con esta ventilación baja hacia ${f(objetivo, 0)} mmHg.`;
  return 'Estable: la ventilación alveolar elimina lo que se produce.';
}

/** Pantalla «Ventilación»: la gasometría que el modelo deriva de la ventilación alveolar. Nunca va al monitor del equipo. */
function ventilacionHTML(fr: EngineFrame): string {
  const g = fr.truth.gas;
  if (!g) return `<p class="edu-pie">Esta referencia fotográfica no tiene motor: no hay gasometría que calcular.</p>`;
  const gp = fr.truth.patient.gas ?? {};
  const vd = (gp.deadspaceL ?? DEFAULT_GAS.deadspaceL) * 1000,
    alveolar = gp.alveolarDeadspaceFrac ?? DEFAULT_GAS.alveolarDeadspaceFrac,
    vco2 = gp.vco2MlMin ?? DEFAULT_GAS.vco2MlMin;
  const rr = fr.metrics.rr?.value ?? null;
  const sustitucion =
    g.vaLMin !== null && g.vtL !== null && rr !== null
      ? `(VT ${f(g.vtL * 1000, 0)} − VD ${f(vd, 0)}) mL × ${f(1 - alveolar, 2)} × ${f(rr, 0)}/min ≈ ${f(g.vaLMin, 1)} L/min`
      : 'Aparece al completar la primera respiración.';
  const ecuacion =
    g.vaLMin !== null && g.vaLMin > 0 && g.paco2Target !== null
      ? `${f(0.863, 3)} × ${f(vco2, 0)} mL/min ÷ ${f(g.vaLMin, 1)} L/min = ${f(g.paco2Target, 0)} mmHg`
      : 'Sin ventilación alveolar no hay equilibrio: la PaCO₂ sube sin techo.';
  return (
    `<div class="edu-prot">` +
    `<section class="edu-bloque" data-testid="gasometria">` +
    `<header><h3>Gasometría (modelo)</h3><b>${f(g.paco2, 0)}<small>mmHg PaCO₂</small></b></header>` +
    `<dl class="edu-gases">` +
    `<dt>pH</dt><dd>${f(g.ph, 2)}</dd>` +
    `<dt>HCO₃⁻</dt><dd>${f(g.hco3, 0)} <small>mEq/L</small></dd>` +
    `<dt>Equilibrio</dt><dd>${g.paco2Target === null ? '—' : `${f(g.paco2Target, 0)} <small>mmHg</small>`}</dd>` +
    `<dt>Tramo lento τ</dt><dd>${g.tauMin === null ? '—' : `${f(g.tauMin, 1)} <small>min</small>`}</dd>` +
    `</dl>` +
    `<p class="edu-nota">${esc(tendencia(g.paco2, g.paco2Target))}</p>` +
    `<details class="edu-more"><summary>Por qué</summary><p class="edu-ref">El CO₂ del cuerpo está en dos depósitos: el ` +
    `pulmón, pequeño, se pone al día en segundos; la sangre y los tejidos, grandes, en minutos (τ, más lenta cuanto menos ` +
    `se ventila). Por eso en un paciente la gasometría de control se pide a los 20–30 minutos y no tras la siguiente ` +
    `respiración, y en apnea la PaCO₂ sube ≈ 12 mmHg el primer minuto y ≈ 3,4 por minuto después ` +
    `(${conCitas('Stock 1989')}, en anestesiados). Este modelo llega al mismo equilibrio ≈ ${ACELERACION_EQUILIBRIO} veces más ` +
    `deprisa, en unos minutos; la apnea también sube más rápido, y la τ que se muestra es la suya. El bicarbonato se mueve ` +
    `poco y rápido por los tampones (+1 mEq/L por cada 10 mmHg al subir la PaCO₂, −2 al bajar); la compensación ` +
    `renal tarda días y aquí no ocurre.</p></details>` +
    `</section>` +
    `<section class="edu-bloque">` +
    `<header><h3>Ventilación alveolar</h3><b>${g.vaLMin === null ? '—' : `${f(g.vaLMin, 1)}<small>L/min</small>`}</b></header>` +
    `<p class="edu-nota">${esc(sustitucion)}</p>` +
    `<p class="edu-nota">${esc(ecuacion)}</p>` +
    `<details class="edu-more"><summary>Por qué</summary><p class="edu-ref">Sólo ventila el alvéolo lo que pasa del espacio ` +
    `muerto de la vía aérea (VD): con el mismo volumen minuto, un VT más bajo a más frecuencia elimina menos CO₂. Del ` +
    `gas que llega al alvéolo, una fracción va a unidades sin perfusión (espacio muerto alveolar: ${f(alveolar, 2)} aquí) ` +
    `y tampoco elimina CO₂; esa parte crece con la enfermedad, no con el VT. Cuenta el gas que sale del pulmón, no el ` +
    `que mide el ventilador: la fuga y el gas del circuito no ventilan.</p></details>` +
    `</section>` +
    `</div>` +
    `<p class="edu-pie">Gasometría del <b>modelo</b>, no del equipo: el ventilador no mide PaCO₂ ni pH. Producción de CO₂, ` +
    `espacio muerto y bicarbonato son los del paciente virtual.</p>`
  );
}

export function createTeachingView(ctx: AppContext): TeachingView {
  let firma = '';
  let montado = false;
  /** La pestaña elegida desde que se cargó el escenario; si no se eligió ninguna, la del tema del caso. */
  const pestana = (): 'presiones' | 'proteccion' | 'ventilacion' =>
    (ctx.lesson.flags.aulaPestana as 'presiones' | 'proteccion' | 'ventilacion' | undefined) ?? ctx.scenario.clinical?.aula ?? 'presiones';

  /** Pantallas breves en vez de una larga: el resumen tiene que caber de un vistazo. */
  function montarNav(): void {
    if (montado) return;
    montado = true;
    $('#teaching-tabs').addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest('[data-edu-tab]') as HTMLElement | null;
      if (!b) return;
      ctx.lesson.flags.aulaPestana = b.dataset.eduTab;
      firma = '';
      render();
    });
  }

  function render(): void {
    const fr = ctx.frame;
    if (!fr) return;
    montarNav();
    const pantalla = pestana();
    for (const b of $$('[data-edu-tab]')) {
      const activa = b.dataset.eduTab === pantalla;
      b.classList.toggle('chosen', activa);
      b.setAttribute('aria-pressed', String(activa));
    }
    const puntos = (ctx.lesson.flags.titulacion as PuntoTitulacion[] | undefined) ?? [];
    const t = tarjetas(fr);
    const oculto = (k: string): boolean => ctx.examMasked(k);
    // Sólo se vuelve a pintar cuando algún número cambia: la pestaña no debe parpadear a cada cuadro. La firma
    // incluye qué métricas están tapadas: al estimar una, el resumen tiene que revelar su parte.
    const tapadas = ctx.examMode
      ? ['ppeak', 'peepe', 'pplat', 'driving', 'cstat', 'vte', 'rr', 'mechPower', 'stressIndex'].filter(oculto)
      : [];
    // La gasometría cambia en décimas a cada respiración: la firma usa lo que se muestra, no el valor en bruto.
    const g = fr.truth.gas;
    const gases =
      g && pantalla === 'ventilacion' ? [g.paco2, g.ph, g.paco2Target, g.vaLMin, g.tauMin].map((x) => (x === null ? null : f(x, 2))) : null;
    // El alcance de un caso nombra su problema («Fuga en la pieza en Y…»): espera a que el alumno responda.
    const alcance = diagnosticoPendiente(ctx.scenario.clinical, ctx.lesson.flags) ? '' : ctx.scenario.caution;
    const nueva = JSON.stringify([
      ctx.scenario.id,
      alcance,
      pantalla,
      t.map((x) => [x.valor, x.estado, x.sustituida, x.aviso]),
      niveles(fr),
      estres(fr),
      puntos,
      tapadas,
      gases,
    ]);
    if (nueva === firma) return;
    firma = nueva;
    const reponer = conservarPorQue($('#teaching-body'));
    $('#teaching-body').innerHTML =
      pantalla === 'presiones'
        ? `<div class="edu-diagram">${esquema(fr, oculto)}</div><div class="edu-cards">${t.map((x) => tarjetaHTML(x, oculto)).join('')}</div>` +
          `<p class="edu-pie">Las referencias valen para un paciente <b>pasivo</b> en ventilación controlada: con esfuerzo ` +
          `espontáneo la meseta y la presión motriz dejan de medir lo que se cree que miden.</p>`
        : pantalla === 'proteccion'
          ? proteccionHTML(fr, puntos, oculto)
          : ventilacionHTML(fr);
    // Sin rótulo, la advertencia del escenario se leía como una frase suelta sobre las tarjetas («No se denomina
    // "paciente normal"…»): dice de qué escenario es, para que se entienda a qué se refiere.
    if (alcance)
      $('#teaching-body').insertAdjacentHTML(
        'afterbegin',
        `<p class="notice-box"><b>Alcance de «${esc(ctx.scenario.name)}»:</b> ${esc(alcance)}</p>`,
      );
    reponer();
  }

  // Las pestañas están en el HTML desde el inicio: escucharlas al crear la vista, no al primer pintado. Si no, un clic
  // entre la carga diferida del módulo y el primer cuadro se perdía y la pestaña elegida no se abría.
  montarNav();
  return { render };
}
