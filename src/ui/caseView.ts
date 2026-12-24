/**
 * Vistas del caso clínico. En el panel lateral: la lista de casos y, con un caso activo, qué debe lograr el alumno,
 * «Comprobar» con su ✓ o × por criterio y sus referencias. Bajo el ventilador: el desarrollo, que se revela al aprobar o
 * con «Ver solución». Presentación pura.
 */
import type { SettingRule } from '../domain/settingRules';
import type { SettingsKey, VcSettings, VentMode } from '../domain/types';
import { formatTexto as f } from '../domain/units';
import { DEFAULT_GAS } from '../engine/gasExchange';
import { DEFAULT_CIRCULATION } from '../engine/circulation';
import { PES_OFFSET_CMH2O, pesOffset } from '../engine/patient';
import type { EngineFrame } from '../engine/simulator';
import type { CaseStep, ClinicalCase, Scenario } from '../scenarios';
import type { CaseResult } from './caseEvaluation';
import { progressLabel, type CaseProgress, type CurvasProgress } from './caseProgress';
import { autoPeepFigure } from './autoPeepFigure';
import { element, iconNode } from './dom';
import { unitText } from './format';
import { displaySetting, MODE_LABEL, QUICK_LABEL } from './labels';

function boton(clase: string, texto: string, action: string): HTMLButtonElement {
  const b = element('button', clase, texto);
  b.dataset.action = action;
  return b;
}

/** «Hess, Respir Care 2014» → «Hess 2014»: autor y año a la vista; la cita completa, en la ayuda emergente. */
export function refCorta(short: string): string {
  const año = /(\d{4})\s*$/.exec(short)?.[1];
  return año ? `${short.split(',')[0]!.trim()} ${año}` : short;
}

/** Espacio duro tras un signo y entre la cifra y su unidad: el renglón no parte «≈ 2,3 s» ni «400 mL». */
export const sinCortes = (texto: string): string =>
  texto.replace(/([≈=≤≥]) /g, '$1\u00a0').replace(/(\d) (?=(?:mL|cmH₂O|L\/min|mmHg|min|kg|s|%)(?![\p{L}\p{N}]))/gu, '$1\u00a0');

/** Referencias en una línea: autor y año enlazados a la fuente. */
function referencias(c: ClinicalCase): HTMLElement {
  const nodos: (Node | string)[] = [element('span', 'case-refs-label', 'Referencias')];
  c.references.forEach((r, i) => {
    const a = element('a', '', refCorta(r.short));
    a.href = r.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.title = r.citation;
    nodos.push(i === 0 ? ' ' : ' · ', a);
  });
  return element('p', 'case-refs', ...nodos);
}

/** La práctica «Reconocer curvas» en la lista: seis curvas, y la mejor serie si ya hay una. */
function practicaCurvas(curvas: CurvasProgress | undefined): HTMLElement {
  const mejor = curvas?.mejor ? `Mejor ${curvas.mejor.aciertos} de ${curvas.mejor.total}` : '';
  const b = element(
    'button',
    'case-item practice',
    element('span', 'aula-kicker', ['Práctica', 'Seis curvas', mejor].filter(Boolean).join(' · ')),
    element('strong', '', 'Reconocer curvas'),
  );
  b.dataset.action = 'curves';
  return b;
}

/**
 * Primera fila de la lista: volver a empezar sin caso, con el paciente y el ventilador de la apertura (freeExplore, el
 * mismo reinicio que «Salir del caso»). Sin `data-case-id`: no es un caso.
 */
function exploracionLibre(currentId: string): HTMLElement {
  const b = element(
    'button',
    `case-item${currentId === 'SC-01' ? ' current' : ''}`,
    element('strong', '', 'Exploración libre · desde cero'),
  );
  b.dataset.action = 'freeExplore';
  return b;
}

/** Lista de casos del panel: empezar de cero, la práctica «Reconocer curvas» y cada caso con su código, tema, título y estado. */
export function caseListNodes(
  cases: Scenario[],
  currentId: string,
  progress: Record<string, CaseProgress>,
  curvas?: CurvasProgress,
): HTMLElement[] {
  return [
    element('p', 'case-panel-lead', 'Elige un caso. Cada uno prepara el paciente y el ventilador, y te dice qué debes lograr.'),
    element(
      'div',
      'case-list',
      exploracionLibre(currentId),
      practicaCurvas(curvas),
      ...cases.map((sc) => {
        const estado = progressLabel(progress[sc.id]);
        const b = element(
          'button',
          `case-item${sc.id === currentId ? ' current' : ''}${progress[sc.id]?.resuelto ? ' solved' : ''}`,
          element('span', 'aula-kicker', [sc.id, sc.clinical!.theme, estado].filter(Boolean).join(' · ')),
          element('strong', '', sc.name),
        );
        b.dataset.caseId = sc.id;
        return b;
      }),
    ),
  ];
}

/** Estado del caso en curso que el panel necesita para dibujarse. */
export interface CaseBriefState {
  answer: string | null;
  /** Última comprobación: un ✓, un × o un «–» por criterio, con la cifra, la pista o lo que hay que esperar. */
  check: CaseResult | null;
  /** Se pidió «Ver solución»: cuenta como ayuda y el desarrollo ya está a la vista. */
  solutionSeen: boolean;
  /** El desarrollo tiene algo que leer: el concepto del caso o la solución. */
  desarrollo: boolean;
  /** Segundos simulados que faltan para poder volver a comprobar (0: ya se puede). */
  waitS: number;
}

/**
 * «Comprobar» con la espera que queda. Durante la espera el botón sigue enfocable (aria-disabled, no disabled): pulsarlo
 * dice cuánto falta. La cuenta atrás se escribe sobre el botón que ya está en el panel, sin redibujarlo: rehacer el
 * panel cada segundo quitaba el foco del teclado de los enlaces y del objetivo, y un lector de pantalla veía cambiar la
 * región entera.
 */
export function updateCheckButton(b: HTMLElement, waitS: number): void {
  const texto = waitS > 0 ? `Comprobar · ${waitS} s` : 'Comprobar';
  if (b.textContent !== texto) b.textContent = texto;
  if (waitS > 0) b.setAttribute('aria-disabled', 'true');
  else b.removeAttribute('aria-disabled');
  b.title = waitS > 0 ? `Podrás volver a comprobar en ${waitS} s simulados` : 'Comprueba lo que llevas; no revela la solución';
}

const MARCA = { ok: 'Cumplido', no: 'Falta', pendiente: 'Pendiente' } as const;

/**
 * Una línea de la comprobación: ✓, × o «–» y una sola frase. Texto y pista juntos no caben a 1200×768 con siete criterios
 * (CC-03) o con las respuestas a la vista (CC-01): si la frase no es el texto, éste queda en la ayuda emergente.
 */
function linea(estado: keyof typeof MARCA, texto: string, frase = texto): HTMLElement {
  const li = element(
    'li',
    estado,
    element('span', 'case-check', estado === 'ok' ? iconNode('check') : estado === 'no' ? '×' : '–'),
    element('span', estado === 'ok' ? '' : 'case-hint', frase),
  );
  if (frase !== texto) li.title = texto;
  li.setAttribute('aria-label', `${MARCA[estado]}: ${texto}${frase === texto ? '' : `. ${frase}`}`);
  return li;
}

/**
 * La línea «Tu respuesta». En un diagnóstico sólo se juzga con lo medido en regla: antes, un ✓ o un × dejaba probar las
 * opciones sin medir, y la pista hablaba de una meseta que nadie había medido. Hasta entonces queda pendiente. En un mixto
 * es un criterio más: se juzga en cada comprobación, con su pista.
 */
function respuesta(c: ClinicalCase, check: CaseResult): HTMLElement {
  const texto = 'Tu respuesta';
  if (!check.answer) return linea('no', texto, 'Elige una respuesta.');
  if (c.kind === 'diagnostico' && check.criteria.some((x) => !x.ok))
    return linea('pendiente', texto, 'Mide primero: tu respuesta se juzga con lo medido.');
  return check.answer.ok ? linea('ok', texto) : linea('no', texto, c.answerHint ?? 'Revisa tu respuesta.');
}

/**
 * Caso activo en el panel, compacto para leerse entero sin desplazarse: tema, título en una línea, viñeta, objetivo
 * (cada consigna ya nombra sus criterios), respuestas si es diagnóstico, «Comprobar» y referencias. Tras comprobar, cada
 * criterio lleva su ✓, su × o, si aún no se puede juzgar, «–»; en un ×, la pista ocupa el lugar del texto (que queda en la
 * ayuda emergente y en el objetivo, siempre a la vista): dice qué falta. «Reiniciar» y «Ver solución» aparecen tras la
 * primera comprobación, en la línea del veredicto: primero se intenta, y así no cuestan una línea más.
 */
export function caseBriefNodes(sc: Scenario, estado: CaseBriefState, imported = false): HTMLElement[] {
  const c = sc.clinical!;
  const { answer, check, solutionSeen, desarrollo, waitS } = estado;
  const resuelto = !!check?.passed;
  const volver = boton('case-back', '←', 'scenarios');
  volver.setAttribute('aria-label', 'Todos los casos');
  volver.title = 'Todos los casos';
  const titulo = element('h2', 'case-title', sc.name);
  titulo.title = sc.name;
  const nodos: HTMLElement[] = [
    element('div', 'case-top', volver, element('span', 'aula-kicker', `${sc.id} · ${c.theme}`)),
    titulo,
    element('p', 'case-vignette', c.vignette),
    element('div', 'case-goal', element('span', 'aula-kicker', 'Objetivo'), element('p', '', c.question)),
  ];
  if (c.kind !== 'ajuste' && c.options) {
    // Resuelto, ya no se elige: quedan sólo la respuesta del alumno y la correcta. Con la solución a la vista se marca la
    // correcta, y se puede seguir eligiendo para comprobar.
    const visibles = resuelto ? c.options.filter((o) => o.correct || o.id === answer) : c.options;
    const marcar = resuelto || solutionSeen;
    const opciones = element(
      'div',
      // Comprobado, las respuestas se compactan: dejan sitio a la lista de criterios.
      check ? 'case-options compact' : 'case-options',
      ...visibles.flatMap((o) => {
        const b = element('button', `case-option${answer === o.id ? ' chosen' : ''}${marcar && o.correct ? ' correct' : ''}`, o.text);
        b.dataset.caseOption = o.id;
        b.setAttribute('aria-pressed', String(answer === o.id));
        b.disabled = resuelto;
        // En un diagnóstico acertado, bajo la respuesta, su porqué (el mismo del desarrollo). En un mixto, sólo en el
        // desarrollo: con el objetivo y los criterios no cabe a 1200×768 (CC-09, CC-10 y CC-11).
        return resuelto && c.kind === 'diagnostico' && o.correct && o.id === answer ? [b, element('p', 'case-why', o.why)] : [b];
      }),
    );
    opciones.setAttribute('role', 'group');
    opciones.setAttribute('aria-label', 'Respuestas posibles');
    nodos.push(opciones);
  }
  if (check) {
    const items = check.criteria.map((x) =>
      x.ok ? linea('ok', x.text, x.cifra) : x.espera ? linea('pendiente', x.text, x.espera) : linea('no', x.text, x.hint),
    );
    // En un mixto la respuesta va primero, como se pide: nombrar el problema antes de corregirlo.
    if (c.kind === 'mixto') items.unshift(respuesta(c, check));
    else if (c.kind === 'diagnostico') items.push(respuesta(c, check));
    const veredicto = element(
      'div',
      'case-verdict-row',
      check.soloEspera
        ? element('p', 'case-verdict', 'Falta esperar')
        : element('p', `case-verdict ${resuelto ? 'ok' : 'revisar'}`, resuelto ? 'Caso resuelto' : 'Aún falta'),
    );
    if (!resuelto) {
      const ayuda = solutionSeen ? boton('case-link', 'Solución ↓', 'caseDevelopment') : boton('case-link', 'Ver solución', 'showSolution');
      if (!solutionSeen) ayuda.title = 'Muestra la solución y el desarrollo; el caso contará como resuelto con ayuda';
      const reiniciar = boton('case-link', 'Reiniciar', 'restartCase');
      reiniciar.title = 'Vuelve al paciente y a los ajustes del inicio';
      veredicto.append(reiniciar, ayuda);
    }
    nodos.push(element('div', 'case-criteria', veredicto, element('ul', 'case-checks', ...items)));
  }
  const acciones = element('div', 'case-actions');
  // Una sesión importada no dice de qué caso es: evaluarla juzgaría al alumno por algo que no hizo aquí.
  if (imported && !resuelto) {
    nodos.push(element('p', 'case-panel-lead', 'Sesión importada: no se evalúa como este caso.'));
    acciones.append(boton('button secondary-button', 'Reiniciar el caso', 'restartCase'));
  } else if (!resuelto) {
    const comprobar = boton('primary-button', 'Comprobar', 'checkCase');
    updateCheckButton(comprobar, waitS);
    acciones.append(comprobar);
  } else acciones.append(boton('button secondary-button', 'Repetir', 'restartCase'));
  // El enlace al desarrollo, sólo cuando hay algo que leer: antes bajaba 900 px para decir que aún no se podía ver.
  if (desarrollo) acciones.append(boton('case-link', 'Desarrollo ↓', 'caseDevelopment'));
  acciones.append(boton('case-link', 'Aula ↓', 'classroom'));
  nodos.push(acciones, referencias(c));
  return nodos;
}

function fila(label: string, valor: string): HTMLElement {
  return element('div', '', element('dt', '', label), element('dd', '', valor));
}

/**
 * Lo que el modelo sabía y el alumno no veía: sólo con la solución a la vista. Además de la mecánica, la variable que enseña el caso
 * cuando el modelo la tiene: el espacio muerto (CC-03, CC-05 y los EPOC), la presión crítica de la limitación al flujo
 * (CC-02, CC-06) y la pared con la pleura de reposo (CC-09). Con coma decimal: es texto del caso, no el monitor.
 */
export function verdad(frame: EngineFrame | null, legible: boolean): HTMLElement | null {
  if (!frame) return null;
  const t = frame.truth;
  const p = t.patient;
  const g = t.gas;
  const s = p.sigmoid && p.sigmoid.b > 0 ? p.sigmoid : null;
  const filas = [
    // Con curva sigmoidea no hay una sola compliance: se dice la máxima y dónde empieza a caer.
    s
      ? fila('Compliance', `no lineal · máxima ${f((s.b / (4 * s.d)) * 1000, 0)} mL/cmH₂O; cae sobre ≈ ${f(s.c + 1.317 * s.d, 0)} cmH₂O`)
      : fila('Compliance', `${f(p.crs * 1000, 0)} mL/cmH₂O`),
    // La del paciente: el bloqueo mide además la del tubo, que crece con el flujo.
    fila(p.r2 ? 'Resistencia insp / esp (sin el tubo)' : 'Resistencia insp / esp', `${f(p.rInsp, 0)} / ${f(p.rExp, 0)} cmH₂O·s/L`),
    fila('Auto-PEEP verdadera', `${f(t.peepiEndExp, 1)} cmH₂O`),
  ];
  if (p.efl) filas.push(fila('Presión crítica (limitación al flujo)', `${f(p.efl.pcrit, 0)} cmH₂O`));
  // La pared y la pleura de reposo, cuando el caso las cambia (CC-09): la Pes en el volumen de relajación del sistema.
  if (!s && (pesOffset(p) !== PES_OFFSET_CMH2O || t.chestWallL !== DEFAULT_CIRCULATION.chestWallComplianceL))
    filas.push(
      fila('Pared torácica y pleura (modelo)', `${f(t.chestWallL * 1000, 0)} mL/cmH₂O · Pes en reposo ${f(pesOffset(p), 0)} cmH₂O`),
    );
  const gp = p.gas;
  if (gp && (gp.deadspaceL !== undefined || gp.alveolarDeadspaceFrac !== undefined)) {
    const via = (gp.deadspaceL ?? DEFAULT_GAS.deadspaceL) * 1000;
    const alveolar = gp.alveolarDeadspaceFrac ?? DEFAULT_GAS.alveolarDeadspaceFrac;
    const vdvt = g && g.vdVt !== null ? ` · VD/VT ${f(g.vdVt, 2)}` : '';
    filas.push(fila('Espacio muerto', `vía aérea ${f(via, 0)} mL · fracción alveolar ${f(alveolar, 2)}${vdvt}`));
  }
  if (t.effort.enabled)
    filas.push(
      // Con impulso químico la amplitud programada es la de su PaCO₂ habitual, no la de ahora.
      fila(
        'Esfuerzo del paciente',
        `${f(t.effort.amplitude, 0)} cmH₂O${t.effort.chemo ? ' a su PaCO₂ habitual' : ''} · ${f(t.effort.ratePerMin, 0)}/min · Ti ${f(t.effort.tiS, 1)} s`,
      ),
    );
  // Recién ajustado, el valor de equilibrio aún se mueve: con FR 10 en CC-02 pasa de 50–59 mmHg a los 20 s a 74 al minuto.
  const equilibrio = (valor: string): string => (legible ? valor : 'aún sin bastantes respiraciones');
  if (g && g.paco2Target !== null && g.phTarget !== null)
    filas.push(fila('PaCO₂ y pH de equilibrio', equilibrio(`${f(g.paco2Target, 0)} mmHg · ${f(g.phTarget, 2)}`)));
  const o = t.oxy;
  if (o && o.pafiTarget !== null)
    filas.push(fila('PaO₂/FiO₂ de equilibrio y shunt', equilibrio(`${f(o.pafiTarget, 0)} · shunt ${f(o.shunt * 100, 0)} % del gasto`)));
  const h = t.circ;
  if (h)
    filas.push(
      fila('Gasto, PAM y entrega de O₂', `${f(h.cardiacOutputLMin, 1)} L/min · ${f(h.mapMmHg, 0)} mmHg · DO₂ ${f(h.do2MlMin, 0)} mL/min`),
    );
  return element('div', 'case-truth', element('h3', 'aula-kicker', 'Lo que el modelo sabía'), element('dl', 'edu-gases', ...filas));
}

/** Un ajuste de la programación, el modo incluido: el alumno puede resolver (o no) cambiando de modo. */
type Clave = keyof VcSettings;
type Valor = VcSettings[Clave];
// «Volumen corriente», el término de los casos, aunque la tecla rápida diga otro.
const rotulo = (k: Clave): string => (k === 'mode' ? 'Modo' : k === 'vt' ? 'Volumen corriente' : QUICK_LABEL[k]);

/** Un ajuste con su unidad, como en la tecla rápida pero con coma decimal: «500 mL», «1:2,5», «6 L/min». */
function valorAjuste(rules: Record<SettingsKey, SettingRule>, k: Clave, v: Valor): string {
  if (k === 'mode') return MODE_LABEL[v as VentMode];
  const texto = displaySetting(rules, k, v as VcSettings[SettingsKey]).replace(/\./g, ',');
  const unidad = typeof v === 'number' && k !== 'ie' ? unitText(rules[k].displayUnit) : '';
  return unidad ? `${texto} ${unidad}` : texto;
}

/** Programación que deja la solución: la del inicio con cada ajuste encima, en orden; con `ultimo`, éste sustituye al último. */
function programacionFinal(inicial: VcSettings, pasos: CaseStep[], ultimo?: Partial<VcSettings>): VcSettings {
  const ajustes = pasos.filter((p) => p.kind === 'ajuste');
  return ajustes.reduce<VcSettings>((s, p, i) => ({ ...s, ...(ultimo && i === ajustes.length - 1 ? ultimo : p.changes) }), { ...inicial });
}

const ESPERA = (s: number): string => (s >= 60 ? `${Math.round(s / 60)} min` : `${s} s`);
const BLOQUEO = { inspHold: 'Bloqueo inspiratorio', expHold: 'Bloqueo espiratorio' } as const;

/**
 * Cómo se resuelve, de un vistazo: una tabla con cada ajuste que importa —al inicio, el del alumno al comprobar y el de la
 * solución (y el de otra solución válida, si la hay)— y debajo los pasos en orden, con lo que mide cada bloqueo y cuánto
 * esperar. Las filas son los ajustes que la solución cambia y los que el alumno cambió: así se ve qué tocó de más o de menos.
 */
function solucion(c: ClinicalCase, result: CaseResult, inicial: VcSettings, rules: Record<SettingsKey, SettingRule>): HTMLElement {
  const pasos = c.solution.steps;
  const final = programacionFinal(inicial, pasos);
  const otras = (c.solution.alternatives ?? []).map((alt) => programacionFinal(inicial, pasos, alt));
  // Un resultado guardado antes de que la entrega registrara la programación no la trae: entonces no hay columna.
  const entregado = result.settings as VcSettings | undefined;
  // Se compara lo que se muestra, no el número interno: deshacer un cambio con el editor no deja una fila fantasma.
  const distinto = (k: Clave, v: Valor): boolean => valorAjuste(rules, k, v) !== valorAjuste(rules, k, inicial[k]);
  const claves = new Set<Clave>();
  for (const p of pasos) if (p.kind === 'ajuste') for (const k of Object.keys(p.changes) as Clave[]) claves.add(k);
  for (const alt of c.solution.alternatives ?? []) for (const k of Object.keys(alt) as Clave[]) claves.add(k);
  if (entregado) for (const k of Object.keys(inicial) as Clave[]) if (distinto(k, entregado[k])) claves.add(k);

  const nodos: HTMLElement[] = [element('h3', 'aula-kicker', 'Cómo se resuelve')];
  if (claves.size) {
    const celda = (k: Clave, v: Valor, clase: string): HTMLElement => {
      const cambia = distinto(k, v);
      const flecha = cambia && typeof v === 'number' && typeof inicial[k] === 'number' ? (v > (inicial[k] as number) ? ' ↑' : ' ↓') : '';
      return element(
        'td',
        `${clase}${cambia ? ' cambia' : ''}`,
        valorAjuste(rules, k, v),
        flecha ? element('span', 'case-arrow', flecha) : '',
      );
    };
    const columnas: [string, string][] = [
      ['Ajuste', ''],
      ['Al inicio', ''],
      ...(entregado ? ([['Tu entrega', '']] as [string, string][]) : []),
      ['Solución', 'sol'],
      ...otras.map((): [string, string] => ['También vale', 'sol alt']),
    ];
    const cabeza = element('thead', '', element('tr', '', ...columnas.map(([t, clase]) => element('th', clase, t))));
    const filas = [...claves].map((k) =>
      element(
        'tr',
        '',
        element('th', '', rotulo(k)),
        element('td', 'inicio', valorAjuste(rules, k, inicial[k])),
        ...(entregado ? [celda(k, entregado[k], 'tuyo')] : []),
        celda(k, final[k], 'sol'),
        ...otras.map((o) => celda(k, o[k], 'sol alt')),
      ),
    );
    const tabla = element('table', 'case-solution-table', cabeza, element('tbody', '', ...filas));
    tabla.setAttribute('aria-label', 'Ajustes al inicio, en tu entrega y en la solución');
    nodos.push(element('div', 'case-solution-scroll', tabla));
  } else nodos.push(element('p', 'aula-caption', 'No hace falta cambiar la programación: el caso se resuelve midiendo.'));

  let previa: VcSettings = { ...inicial };
  const lista = element(
    'ol',
    'case-steps',
    ...pasos.map((p) => {
      if (p.kind === 'bloqueo') return element('li', '', element('b', '', BLOQUEO[p.which]), element('span', 'case-step-note', p.note));
      const cambios = (Object.keys(p.changes) as Clave[]).map(
        (k) => `${rotulo(k)} ${valorAjuste(rules, k, previa[k])} → ${valorAjuste(rules, k, p.changes[k] as Valor)}`,
      );
      previa = { ...previa, ...p.changes };
      return element(
        'li',
        '',
        element('b', '', cambios.join(' · ')),
        element('span', 'case-step-note', [p.note, `espera ≈ ${ESPERA(p.waitS)}`].filter(Boolean).join(' · ')),
      );
    }),
  );
  nodos.push(lista);
  return element('section', 'case-solution', ...nodos);
}

const FIGURAS = { autoPeep: autoPeepFigure } as const;

/** El desarrollo ya tiene algo que leer: lo que se reveló o el concepto del caso, que espera a que se nombre el problema. */
export const hayDesarrollo = (c: ClinicalCase, revelado: boolean, pendiente: boolean): boolean => revelado || (!!c.concept && !pendiente);

/** El concepto del caso con su esquema: qué buscar y cómo medirlo, a la vista antes y después de la solución. */
function concepto(c: ClinicalCase): HTMLElement | null {
  if (!c.concept) return null;
  const nodos: HTMLElement[] = [element('h3', 'aula-kicker', c.concept.title)];
  if (c.concept.figure) {
    const figura = element('div', 'edu-diagram case-concept-figure');
    figura.innerHTML = FIGURAS[c.concept.figure](); // esquema constante, sin datos del usuario
    nodos.push(figura);
  }
  nodos.push(element('ul', 'case-concept-points', ...c.concept.points.map((p) => element('li', '', p))));
  return element('section', 'case-concept', ...nodos);
}

/**
 * Desarrollo del caso bajo el ventilador. El concepto que el caso pide medir se ve desde el inicio, salvo mientras el
 * caso espera que el alumno nombre el problema (`diagnosticoPendiente`): el concepto lo nombraría por él («La auto-PEEP»
 * en CC-02). La respuesta, la solución, la explicación y la verdad del modelo, sólo al aprobar o con «Ver solución».
 * `result` es la comprobación que lo reveló o, con `vista` 'solucion', la evaluación del momento en que se pidió la
 * solución: da la columna «Tu entrega» y el veredicto.
 */
export function caseDevelopmentNodes(
  sc: Scenario,
  frame: EngineFrame | null,
  result: CaseResult | null,
  inicial: VcSettings,
  rules: Record<SettingsKey, SettingRule>,
  vista: 'comprobado' | 'solucion' = 'comprobado',
  diagnosticoPendiente = false,
  /** Pasaron bastantes respiraciones para leer los valores de equilibrio (`equilibrioLegible`). */
  legible = true,
): HTMLElement[] {
  const c = sc.clinical!;
  const idea = diagnosticoPendiente ? null : concepto(c);
  if (!result)
    return [
      ...(idea ? [idea] : []),
      ...(diagnosticoPendiente && c.concept
        ? [element('p', 'aula-caption', 'Cuando respondas qué está pasando, aquí aparece qué buscar y cómo medirlo.')]
        : []),
      element(
        'p',
        'aula-caption',
        'Se revela al aprobar el caso o con «Ver solución»: la explicación, la respuesta y lo que el modelo sabía.',
      ),
    ];
  const elegida = c.options?.find((o) => o.id === result.answer?.id);
  const correcta = c.options?.find((o) => o.correct);
  // Pedir la solución no es aprobar, aunque la programación de ese momento ya cumpliera: se aprueba comprobando.
  const aprobado = vista === 'comprobado' && result.passed;
  const comprobado = result.passed ? 'Caso resuelto' : result.soloEspera ? 'Falta esperar' : 'Revisa lo que faltó';
  const veredicto = vista === 'solucion' ? 'Solución a la vista' : comprobado;
  const nodos: HTMLElement[] = [
    element('h2', 'learn-title', sc.name),
    element('div', `case-verdict ${aprobado ? 'ok' : 'revisar'}`, veredicto),
  ];
  if (elegida) nodos.push(element('p', 'aula-caption', `Tu respuesta: ${elegida.text}. ${elegida.why}`));
  if (correcta && correcta !== elegida) nodos.push(element('p', 'aula-caption', `Correcta: ${correcta.text}. ${correcta.why}`));
  const explicacion = c.reveal.split('\n\n').map((bloque) => element('p', '', sinCortes(bloque)));
  nodos.push(solucion(c, result, inicial, rules), element('div', 'case-reveal', ...explicacion));
  if (idea) nodos.push(idea);
  const v = verdad(frame, legible);
  if (v) nodos.push(v);
  return nodos;
}
