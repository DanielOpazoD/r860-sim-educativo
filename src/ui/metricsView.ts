/** Casillas numéricas, datos grandes, tabla de datos, registro de eventos y diálogos de mecánica / medición. */
import type { EngineFrame } from '../engine/simulator';
import { formatNumber as f } from '../domain/units';
import type { AppContext } from './context';
import { parseDecimal } from './numericSteps';
import { CANCEL_BTN, CLOSE_BTN } from './dialogHost';
import { $, $$, btn, element, esc, icon, iconNode, put } from './dom';
import { cifraAntes } from './cifrasAntes';
import { clock, haceTiempo } from './format';
import { DEFINICION_BREVE } from './help';
import { helpContent, helpEntry, infoButton, infoPanel } from './helpPanels';
import { eventSentence, humanReason, learnerText, shortReason } from './humanize';
import {
  ALL_METRICS,
  BIG_METRICS,
  CORE_METRICS,
  CURVAS_METRICS,
  DATA_TABLE_GROUPS,
  METRIC_HELP,
  METRICS,
  metricInAlarm,
  metricInHighAlarm,
  metricQuality,
  metricSample,
  metricStatus,
  metricValue,
  type MetricSpec,
  veredictoEstimacion,
  decimalesMostrados,
  limiteEnAlarma,
  seguirCambioDeModo,
} from './metricsTable';

const EVENT_KIND: Record<string, string> = {
  setting: 'ajuste',
  alarm: 'alarma',
  procedure: 'maniobra',
  breath: 'ciclo',
  state: 'estado',
  scenario: 'escenario',
  pause: 'reloj',
  audio: 'audio',
  discontinuity: 'reloj',
  rejected: 'rechazo',
  mode: 'modo',
};

/** Casillas que sólo da un bloqueo inspiratorio: sin valor, su ficha ofrece «Medir ahora». */
export const MEDIBLES_AHORA: readonly string[] = ['pplat', 'cstat', 'driving'];

function setAttributeIfChanged(el: Element, name: string, value: string): void {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

export interface MetricsView {
  /** Construye las rejillas de casillas (tabindex itinerante: una sola entrada por Tab). */
  init(): void;
  updateMetrics(): void;
  updateLogs(): void;
  /** Obliga a repintar el registro en el próximo cuadro (escenario nuevo). */
  resetLog(): void;
  /** Diálogo de mecánica respiratoria o, con `metric`, la ficha de una medición. */
  mechanics(metric?: string | null): void;
  /** Clic sobre una medición: en examen sin estimar abre el diálogo de estimación; si no, su ficha. */
  metricClick(metric: string): void;
  /** Registra la estimación escrita en el diálogo y muestra el valor real con el error cometido. */
  submitEstimate(): void;
  /** Cuántas mediciones ya estimó el alumno en el escenario actual. */
  readonly examEstimateCount: number;
  /** La medición ya fue estimada en este examen (el resto de vistas la destapa con `ctx.examMasked`). */
  examEstimated(key: string): boolean;
}

/**
 * Celda de valor de la tabla. El dato ausente se marca como ausencia y no como un número: un guión del tamaño de la
 * cifra se leía como una regla o como una muestra de leyenda.
 */
function celdaValor(texto: string, unidad: string): (Node | string)[] {
  if (texto === '—') return [element('span', 'sin-dato', '—')];
  return [texto, ...(unidad ? [element('small', '', unidad)] : [])];
}

const RESPIRACIONES_CON_FUGA = 4;

export function createMetricsView(ctx: AppContext): MetricsView {
  let logSignature = '';
  /** Estimaciones del alumno en modo examen: la medición tapada se revela sólo tras escribir una cifra. */
  const examEstimates = new Map<string, { guess: number; actual: number }>();
  // La referencia se fija al abrir la pregunta: si la simulación sigue corriendo, el valor no se mueve mientras
  // el alumno piensa su respuesta (auditoría).
  let examPending: { key: string; actual: number } | null = null;
  const cambioDeModo = seguirCambioDeModo();
  /** Fuga (%) de las últimas respiraciones, para distinguir una fuga de una respiración a medias. */
  let fugas: number[] = [];
  let fugaVista = -1;
  /** La cifra ya no describe lo que pasa: el motor la da por antigua, o es del modo anterior. Se atenúa. */
  const desactualizada = (fr: EngineFrame, spec: MetricSpec): boolean =>
    metricSample(fr, spec.key)?.quality === 'stale' || cambioDeModo.delModoAnterior(fr, spec);
  const value = (spec: MetricSpec): number | null => metricValue(ctx.frame, spec);
  const quality = (spec: MetricSpec): string => metricQuality(ctx.frame, spec);
  /** El dato existe pero en examen todavía no se estimó: la casilla enseña «?» en su lugar. */
  const oculto = (key: string): boolean => ctx.examMasked(key);
  /**
   * Definición de una línea de la casilla bajo el puntero o con el foco. Va fuera de la columna de casillas —a su
   * izquierda, sobre el borde de las curvas, o encima de la rejilla si a la izquierda no hay sitio (teléfono)— para no
   * tapar las cifras vecinas. Una casilla sin dato añade cómo obtenerlo.
   */
  let refrescarDefinicion: () => void = () => {};
  function montarDefiniciones(): void {
    let tip = document.getElementById('numeric-tip');
    if (!tip) {
      tip = element('div', 'numeric-tip');
      tip.id = 'numeric-tip';
      tip.setAttribute('role', 'tooltip');
      tip.hidden = true;
      document.body.append(tip);
    }
    const caja = tip;
    let actual: HTMLElement | null = null;
    const ocultar = (): void => {
      actual = null;
      caja.hidden = true;
    };
    const mostrar = (casilla: HTMLElement): void => {
      const key = casilla.dataset.metric ?? '';
      const spec = ALL_METRICS.find((x) => x.key === key);
      const definicion = DEFINICION_BREVE[METRIC_HELP[key] ?? ''];
      if (!spec || !definicion) return ocultar();
      actual = casilla;
      const sinDato = casilla.querySelector('.sin-dato') !== null;
      const pista = sinDato
        ? spec.source === 'hold' && ctx.frame?.ventilation !== 'standby'
          ? 'Sin valor: pulsa y «Medir ahora».'
          : casilla.dataset.motivo
            ? `Sin valor: ${casilla.dataset.motivo}.`
            : ''
        : '';
      // Se repinta en cada cuadro mientras se ve (la casilla pudo recibir su dato): sólo si cambió lo que dice.
      const firma = `${key}|${definicion}|${pista}`;
      if (caja.dataset.firma !== firma) {
        caja.dataset.firma = firma;
        caja.replaceChildren(
          element('b', '', spec.label),
          ` · ${definicion}`,
          ...(pista ? [element('span', 'numeric-tip-pista', ` ${pista}`)] : []),
        );
      }
      caja.hidden = false;
      const r = casilla.getBoundingClientRect();
      const columna = (casilla.closest('.numeric-column, .big-metrics') as HTMLElement | null)?.getBoundingClientRect() ?? r;
      const ancho = Math.min(460, window.innerWidth - 16);
      caja.style.maxWidth = `${ancho}px`;
      const t = caja.getBoundingClientRect();
      if (columna.left - t.width - 8 >= 8) {
        caja.style.left = `${columna.left - t.width - 8}px`;
        caja.style.top = `${Math.max(8, Math.min(window.innerHeight - t.height - 8, r.top + (r.height - t.height) / 2))}px`;
      } else {
        caja.style.left = `${Math.max(8, Math.min(window.innerWidth - t.width - 8, columna.left))}px`;
        caja.style.top = `${Math.max(8, columna.top - t.height - 6)}px`;
      }
    };
    for (const rejilla of [$('#numeric-grid'), $('#big-metrics')]) {
      rejilla.addEventListener('pointerover', (e) => {
        const casilla = (e.target as HTMLElement).closest<HTMLElement>('[data-metric]');
        if (casilla && casilla !== actual && (e as PointerEvent).pointerType !== 'touch') mostrar(casilla);
      });
      rejilla.addEventListener('pointerleave', () => {
        if (actual && actual !== document.activeElement) ocultar();
      });
      // Sólo el foco del teclado: el que devuelve un diálogo al cerrarse tras un clic dejaba la definición abierta.
      rejilla.addEventListener('focusin', (e) => {
        const casilla = (e.target as HTMLElement).closest<HTMLElement>('[data-metric]');
        if (casilla?.matches(':focus-visible')) mostrar(casilla);
      });
      rejilla.addEventListener('focusout', ocultar);
    }
    // Al pulsar se abre la ficha, y al desplazar la casilla se mueve: la definición sobra en los dos casos.
    refrescarDefinicion = () => {
      if (actual && !caja.hidden) mostrar(actual);
    };
    window.addEventListener('scroll', ocultar, { passive: true });
    document.addEventListener('pointerdown', ocultar, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') ocultar();
    });
  }
  /** Celdas vivas de la tabla de mediciones, por clave: se crean una vez y se actualizan en cada cuadro. */
  const filasTabla = new Map<string, { valor: HTMLTableCellElement; estado: HTMLTableCellElement }>();
  function construirTabla(): void {
    filasTabla.clear();
    const fila = (key: string): HTMLTableRowElement[] => {
      const m = ALL_METRICS.find((candidate) => candidate.key === key);
      if (!m) return [];
      const name = element('button', 'metric-name', m.label, iconNode('info'));
      name.dataset.metric = m.key;
      const valor = element('td', '');
      const estado = element('td', 'metric-status');
      filasTabla.set(m.key, { valor, estado });
      const row = element('tr', '', element('td', '', name), valor, estado);
      row.dataset.row = m.key;
      return [row];
    };
    const grupos = (items: (typeof DATA_TABLE_GROUPS)[number]): HTMLTableRowElement[] =>
      items.flatMap((group) => {
        const heading = element('th', '', group.title);
        heading.colSpan = 3;
        heading.scope = 'colgroup';
        return [element('tr', 'group-row', heading), ...group.keys.flatMap(fila)];
      });
    $('#data-table-body').replaceChildren(...grupos(DATA_TABLE_GROUPS[0]!));
    $('#data-table-body-2').replaceChildren(...grupos(DATA_TABLE_GROUPS[1]!));
  }
  return {
    init() {
      $('#variable-legend').innerHTML =
        '<h2>Variables del monitor</h2><dl>' +
        METRICS.map(
          (m) =>
            `<div><dt>${esc(m.label)}</dt><dd>${esc(helpEntry(METRIC_HELP[m.key] ?? '')?.text[0] ?? 'Descripción no disponible.')}</dd></div>`,
        ).join('') +
        '</dl>';
      // «Fuga % N» encabeza el grupo de volumen y frecuencia, como en la foto P1 y en las pantallas del manual (E-025).
      $('#numeric-grid').innerHTML = METRICS.map(
        (m, i) =>
          `<button class="numeric" data-metric="${m.key}" data-core="${CORE_METRICS.includes(m.key)}" data-curvas="${CURVAS_METRICS.includes(m.key)}" tabindex="${i === 0 ? 0 : -1}" aria-label="${m.label}" aria-describedby="numeric-tip"><span class="numeric-label">${m.label}</span><strong class="numeric-value"><span>—</span></strong><span class="numeric-unit">${m.unit}</span><span class="numeric-age"></span></button>` +
          (m.key === 'pmean' ? '<div class="numeric-leak" id="numeric-leak">Fuga % <b>—</b></div>' : ''),
      ).join('');
      $('#big-metrics').innerHTML = BIG_METRICS.map(
        ([k, l, u], i) =>
          `<button class="big-numeric" data-metric="${k}" tabindex="${i === 0 ? 0 : -1}" aria-describedby="numeric-tip"><span>${l}</span><b>—</b><em>${u}</em></button>`,
      ).join('');
      montarDefiniciones();
    },
    updateMetrics() {
      const fr = ctx.frame as EngineFrame;
      cambioDeModo.actualizar(fr);
      // Fuga de la última respiración en enteros, como la muestra el equipo («Leak % 5»).
      const fuga = fr.metrics.leakPct;
      put(
        document.querySelector('#numeric-leak b'),
        fuga?.value === null || fuga?.value === undefined || fuga.quality === 'unavailable' ? '—' : String(Math.round(fuga.value * 100)),
      );
      // En curvas grandes la línea sólo se ve si hay fuga. Una respiración a medias (un esfuerzo que se apila) también da
      // VTi − VTe > 0: se pide que las cuatro últimas la tengan.
      if (fr.breathCount !== fugaVista) {
        if (fr.breathCount < fugaVista) fugas = []; // otro escenario: empieza de cero
        fugaVista = fr.breathCount;
        fugas = [...fugas, Math.round((fuga?.value ?? 0) * 100)].slice(-RESPIRACIONES_CON_FUGA);
      }
      $('#numeric-leak').classList.toggle('con-fuga', fugas.length === RESPIRACIONES_CON_FUGA && fugas.every((x) => x > 0));
      for (const m of METRICS) {
        const el = $(`#numeric-grid [data-metric="${m.key}"]`);
        const valor = el.querySelector('.numeric-value > span') as HTMLElement;
        const h = fr.procedure.last.inspHold;
        const medido = metricValue(fr, m);
        const sinDato = medido === null;
        const muestra = metricSample(fr, m.key);
        const razon = humanReason(muestra?.reason, m.key);
        let motivoCompleto = '';
        let motivoCorto = '';
        if (sinDato && fr.ventilation !== 'standby') {
          if (m.source === 'hold' && !h) {
            motivoCompleto = 'requiere un bloqueo inspiratorio';
            // Una sola pista para las tres casillas que dependen del bloqueo: va en la primera (Pplat), con el rótulo
            // literal de la tecla que la da. Cstat y ΔP siguen con su «—».
            if (m.key === 'pplat') motivoCorto = 'Bloqueo insp';
          } else if (m.source === 'hold' && h && h.quality !== 'valid') {
            motivoCompleto = razon || 'bloqueo no válido';
            motivoCorto = 'Bloqueo no válido';
          } else {
            motivoCompleto = razon || 'sin dato';
            motivoCorto = shortReason(muestra?.reason);
          }
          valor.classList.add('sin-dato');
          put(valor, '—');
          el.dataset.motivo = motivoCompleto;
        } else {
          delete el.dataset.motivo;
          valor.classList.remove('sin-dato');
          put(valor, oculto(m.key) ? '?' : f(medido, decimalesMostrados(m, medido)));
          // Sin `title`: el globo nativo tapaba las casillas vecinas. El motivo va al nombre accesible y a la definición
          // que aparece al pasar el puntero o enfocar la casilla.
          if (muestra?.quality === 'invalid') {
            motivoCorto = 'Mecánica no válida';
            motivoCompleto = `presión observada · ${razon}`;
            el.dataset.motivo = motivoCompleto;
          } else if (desactualizada(fr, m)) motivoCompleto = 'valor antiguo';
        }
        el.classList.toggle('desactualizada', !sinDato && desactualizada(fr, m));
        el.classList.toggle('exam-masked', !sinDato && oculto(m.key));
        el.classList.toggle('alarm-value', metricInAlarm(fr, m.key));
        el.classList.toggle('alarm-high', metricInHighAlarm(fr, m.key));
        if (m.key === 'ppeak') el.classList.toggle('plimit-limited', fr.live.plimitLimited); // indicador discreto, no alarma (E-036)
        // Con dos unidades en paralelo la Cstat/R son aproximadas: el aviso va pegado a la unidad porque la línea de
        // edad (fija en una celda de alto limitado) no tiene sitio para otra fila sin pintarse sobre la de abajo.
        put(
          el.querySelector('.numeric-unit'),
          metricSample(fr, m.key)?.reason?.startsWith('twoCompartments') ? `${m.unit} · aprox.` : m.unit,
        );
        const est = examEstimates.get(m.key);
        // En alarma, el límite que se viola se muestra junto al valor, como en el equipo (URM SW10 8-6).
        const limite = sinDato ? null : limiteEnAlarma(fr, m);
        const antes = oculto(m.key) || desactualizada(fr, m) ? null : cifraAntes(fr, m, ctx.cifrasAntes);
        const conAntes = !motivoCorto && !limite && !est && antes !== null;
        el.classList.toggle('con-antes', conAntes);
        // El nombre accesible sustituye a lo que hay dentro de la casilla: lleva la cifra, salvo si el examen la tapa.
        const tapada = !sinDato && oculto(m.key);
        const cifra = sinDato || tapada ? '' : ` ${valor.textContent} ${m.unit}`.trimEnd();
        const nombre = [`${m.label}${cifra}`, limite, antes].filter(Boolean).join(', ');
        const motivo = tapada ? 'oculta hasta que la estimas' : motivoCompleto;
        setAttributeIfChanged(el, 'aria-label', motivo ? `${nombre}: ${motivo}` : nombre);
        put(
          el.querySelector('.numeric-age'),
          motivoCorto ||
            limite ||
            (conAntes ? antes : '') ||
            (est
              ? `Est. ${f(est.guess, m.decimals)}`
              : m.source === 'hold' && h && h.quality === 'valid' && metricSample(fr, m.key)?.value !== null
                ? // Relativo y en tiempo de simulación: «Med. 00:39» se confundía con el reloj del monitor.
                  haceTiempo(fr.simTimeMs / 1000, (h.completedAtMs ?? 0) / 1000)
                : ''),
        );
      }
      refrescarDefinicion();
      for (const e of $$('#big-metrics [data-metric]')) {
        const spec = METRICS.find((m) => m.key === e.dataset.metric) as MetricSpec;
        put(e.querySelector('b'), oculto(spec.key) && value(spec) !== null ? '?' : f(value(spec), decimalesMostrados(spec, value(spec))));
        e.classList.toggle('desactualizada', value(spec) !== null && desactualizada(fr, spec));
      }
      if (ctx.view === 'data') {
        // Las filas se crean una vez; cada cuadro sólo reescribe el valor y el estado que cambiaron. Reconstruirlas en
        // cada cuadro destruía el botón del nombre entre el pulsar y el soltar, y el clic se perdía.
        if (!filasTabla.values().next().value?.valor.isConnected) construirTabla();
        for (const [key, fila] of filasTabla) {
          const m = ALL_METRICS.find((candidate) => candidate.key === key) as MetricSpec;
          const est = examEstimates.get(m.key);
          const status = metricStatus(ctx.frame, m, cambioDeModo.delModoAnterior(fr, m));
          const valor = oculto(m.key) && value(m) !== null ? '?' : f(value(m), decimalesMostrados(m, value(m)));
          if (fila.valor.dataset.texto !== valor) {
            fila.valor.dataset.texto = valor;
            fila.valor.replaceChildren(...celdaValor(valor, m.unit));
          }
          const firma = JSON.stringify([est?.guess ?? null, status.tone, status.label, status.source]);
          if (fila.estado.dataset.firma !== firma) {
            fila.estado.dataset.firma = firma;
            fila.estado.replaceChildren(
              ...(est ? [element('span', 'q-estimate', `Estimaste ${f(est.guess, m.decimals)} · `)] : []),
              element('span', `q-chip q-${status.tone}`, status.label),
              ...(status.source ? [element('span', 'q-src', status.source)] : []),
            );
          }
          if (fila.estado.title !== status.detail) fila.estado.title = status.detail;
        }
      }
    },
    updateLogs() {
      const fr = ctx.frame as EngineFrame;
      const last = fr.eventsTail[fr.eventsTail.length - 1];
      const sig = `${fr.eventsTail.length}:${last?.sequence}`;
      if (sig === logSignature) return;
      logSignature = sig;
      const events = [...fr.eventsTail].reverse();
      $('#device-event-log').replaceChildren(
        ...events.map((e) =>
          element(
            'div',
            `event-log-row ${e.kind === 'alarm' ? 'alert-event' : ''}`,
            element('time', '', clock(e.simTimeMs / 1000)),
            element('span', '', EVENT_KIND[e.kind] ?? e.kind),
            element('span', '', learnerText(eventSentence(e, ctx.profile.rules))),
          ),
        ),
      );
      put('#log-count', `${events.length} eventos visibles`);
    },
    resetLog() {
      logSignature = '';
      examEstimates.clear(); // las respuestas del examen son del escenario, no de la sesión
    },
    get examEstimateCount() {
      return examEstimates.size;
    },
    examEstimated(key) {
      return examEstimates.has(key);
    },
    metricClick(metric: string): void {
      const spec = ALL_METRICS.find((m) => m.key === metric);
      if (!spec) return;
      const actual = value(spec);
      if (oculto(metric) && actual !== null) {
        examPending = { key: metric, actual };
        ctx.dialog.open(
          'examEstimate',
          `Estimar ${spec.label}`,
          `<div class="exam-estimate-body"><p>¿Cuánto crees que marca ${spec.label} ahora mismo? Escribe tu estimación y se revela el valor medido.</p><div class="editor-value"><input type="text" id="exam-estimate-input" inputmode="decimal" autocomplete="off" aria-label="Tu estimación de ${spec.label}"><span>${spec.unit}</span></div></div>`,
          CANCEL_BTN + btn('Comprobar', 'examSubmit', 'primary-button'),
          'compact',
        );
        setTimeout(() => {
          if (ctx.dialog.kind === 'examEstimate') document.querySelector<HTMLElement>('#exam-estimate-input')?.focus();
        }, 0);
        return;
      }
      this.mechanics(metric);
    },
    submitEstimate(): void {
      const pending = examPending;
      const spec = pending && ALL_METRICS.find((m) => m.key === pending.key);
      const input = $<HTMLInputElement>('#exam-estimate-input');
      if (!spec || !pending || !input) return;
      const texto = input.value.trim();
      // El campo vacío no vale como «0»: `Number('')` lo devuelve y la auditoría lo cazó como acierto gratis.
      const guess = texto === '' ? Number.NaN : parseDecimal(texto);
      if (!Number.isFinite(guess)) {
        ctx.toast('Escribe un número para estimar.', true);
        return;
      }
      const actual = pending.actual;
      examEstimates.set(spec.key, { guess, actual });
      examPending = null;
      ctx.lesson.flags.examEstimate = true;
      ctx.lesson.evaluate();
      ctx.dialog.close();
      const veredicto = veredictoEstimacion(guess, actual, spec.decimals, spec.unit);
      ctx.toast(
        `${spec.label}: estimaste ${f(guess, spec.decimals)} y el monitor marcaba ${f(actual, spec.decimals)} ${spec.unit} (${veredicto}).`,
      );
      ctx.updateUI();
    },
    mechanics(metric = null) {
      if (metric) {
        const entry = ALL_METRICS.find((x) => x.key === metric);
        if (!entry) return;
        // Pplat, Cstat y ΔP sin valor: la ficha ofrece medirlas ya, con el bloqueo inspiratorio (en frío, de la
        // casilla a la cifra en dos clics). El bloqueo es el mismo que el del panel: misma solicitud, mismo resultado.
        const medible =
          MEDIBLES_AHORA.includes(entry.key) && value(entry) === null && ctx.frame?.ventilation !== 'standby' && !ctx.frame?.procedure.hold;
        ctx.dialog.open(
          'measurement',
          helpEntry(METRIC_HELP[metric] ?? '')?.title ?? entry.label,
          `<div class="measurement-summary"><strong>${f(value(entry), entry.decimals)} <small>${entry.unit}</small></strong><span>${esc(quality(entry))}</span></div>` +
            (medible
              ? `<p class="measurement-now">Se obtiene con un bloqueo inspiratorio: el flujo se detiene al final de la inspiración y la presión cae a la meseta.</p>`
              : '') +
            `<div class="measurement-explanation">${helpContent(METRIC_HELP[metric] ?? '')}</div>`,
          medible ? CLOSE_BTN + btn('Medir ahora', 'measureNow') : CLOSE_BTN,
          'compact',
        );
        return;
      }
      const rows = ALL_METRICS.filter((x) => ['pplat', 'cstat', 'driving', 'peepe', 'vti', 'vte', 'pplatCycle'].includes(x.key));
      ctx.dialog.open(
        'mechanics',
        'Mecánica respiratoria',
        `<table class="info-table"><thead><tr><th>Dato</th><th>Resultado</th><th>Medición</th></tr></thead><tbody>${rows.map((m) => `<tr><td><button class="metric-name" data-metric="${m.key}">${m.label}${icon('info')}</button></td><td>${oculto(m.key) && value(m) !== null ? '?' : f(value(m), m.decimals)} ${m.unit}</td><td>${esc(quality(m))}</td></tr>`).join('')}</tbody></table><div class="context-help-row"><span>Cómo se obtiene Cstat</span>${infoButton('metric.cstat', 'help-mechanics')}</div>${infoPanel('metric.cstat', 'help-mechanics')}`,
        btn('Bloqueo espiratorio', 'expiratory', 'secondary-button') + btn('Bloqueo inspiratorio', 'inspiratory'),
        'wide',
      );
    },
  };
}
