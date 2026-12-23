/** Panel de bloqueos (inspiratorio / espiratorio / P0.1): solicitud idempotente, resultado y avisos de medición. */
import type { SettingRule } from '../domain/settingRules';
import { gridValues } from '../domain/validation';
import { formatNumber as f } from '../domain/units';
import type { AppContext } from './context';
import { $, put } from './dom';
import { wallDate } from './format';
import { collapseHelp, helpNodes } from './helpPanels';
import { humanReason, learnerText } from './humanize';
import { isMobile } from './labels';
import type { PuntoTitulacion } from './teaching';
import type { QuickEditor } from './quickEditor';

export type HoldKind = 'inspHold' | 'expHold' | 'p01';

/** Lo que cambia de un bloqueo a otro en el panel: nombre, casillas y qué se espera. */
const TEXTOS: Record<
  HoldKind,
  { titulo: string; nombre: string; ayuda: string; v1: string; v2: string | null; unidad2: string; espera: string }
> = {
  inspHold: {
    titulo: 'Bloqueo inspiratorio',
    nombre: 'bloqueo inspiratorio',
    ayuda: 'procedure.inspiratory',
    v1: 'Pplat',
    v2: 'Cstat',
    unidad2: 'mL/cmH₂O',
    espera: 'Esperando fin de inspiración',
  },
  expHold: {
    titulo: 'Bloqueo espiratorio',
    nombre: 'bloqueo espiratorio',
    ayuda: 'procedure.expiratory',
    v1: 'PEEP total',
    v2: 'PEEPi',
    unidad2: 'cmH₂O',
    espera: 'Esperando fin de espiración',
  },
  p01: {
    titulo: 'P0.1 · presión de oclusión',
    nombre: 'P0.1',
    ayuda: 'procedure.p01',
    v1: 'P0.1',
    v2: null,
    unidad2: '',
    espera: 'Esperando que el flujo espiratorio se anule',
  },
};

export interface HoldPanel {
  readonly isOpen: boolean;
  openHold(kind: HoldKind): void;
  closeHoldPanel(): void;
  updateHold(): void;
  runHold(): Promise<void>;
  /** «Medir ahora» desde la ficha de Pplat, Cstat o ΔP: abre el panel e inicia el bloqueo inspiratorio. */
  measureNow(): Promise<void>;
  cancelHold(): Promise<void>;
  placeHoldPanel(): void;
}

/** Duración que ofrece el panel (s) y la que propone si la meseta no llega a asentarse: en la EPOC de CC-02, 4 a 6 (E-149).
 * No se propone más: con una fuga la presión tampoco se asienta, y a los 12 s el pulmón ya vacío daba una meseta falsa. */
const BLOQUEO_S = 3;
const BLOQUEO_LARGO_S = 6;

export function createHoldPanel(ctx: AppContext, deps: { quick: QuickEditor }): HoldPanel {
  const holdRule = (kind: HoldKind): SettingRule => ctx.profile.holdRules[kind];
  let holdType: HoldKind = 'inspHold';
  let lastHoldToastId: string | null = null;
  let holdOpenedAtMs = 0;
  /** Escenario del que es la duración elegida, y el último en que la de siempre no bastó. */
  let duracionDe: string | null = null;
  let largoEn: string | null = null;
  /** Solicitud en vuelo: ▶ es idempotente mientras se espera la respuesta del motor. */
  let holdRequestInFlight = false;

  function placeHoldPanel(): void {
    const panel = $('#hold-panel'),
      mobile = isMobile();
    const parent = mobile ? document.body : $('.monitor-body');
    if (panel.parentElement !== parent) parent.append(panel);
    panel.classList.toggle('mobile-hold', mobile);
    document.body.classList.toggle('hold-open', !panel.hidden && mobile);
  }
  function openHold(kind: HoldKind): void {
    const fr = ctx.frame;
    const active = fr?.procedure.hold;
    holdType = active ? active.kind : kind;
    if (deps.quick.edit.state.kind !== 'idle') {
      deps.quick.cancelQuick();
      ctx.toast('Ajuste cancelado al abrir el bloqueo. El valor anterior se mantiene.', true);
    }
    holdOpenedAtMs = fr?.simTimeMs ?? 0;
    lastHoldToastId = fr?.procedure.last[holdType]?.procedureId ?? null;
    const sel = $<HTMLSelectElement>('#hold-duration');
    // La duración elegida se conserva mientras dure el escenario: otro paciente empieza otra vez por la de siempre.
    const cur = duracionDe === ctx.scenario.id ? Number(sel.value) : 0;
    duracionDe = ctx.scenario.id;
    sel.replaceChildren(...gridValues(holdRule(holdType)).map((v) => new Option(`${v} s`, String(v), false, v === (cur || BLOQUEO_S))));
    $('#hold-panel').hidden = false;
    placeHoldPanel();
    updateHold();
    ctx.dialog.close();
  }
  function closeHoldPanel(): void {
    $('#hold-panel').hidden = true;
    document.body.classList.remove('hold-open');
  }
  function updateHold(): void {
    const fr = ctx.frame;
    if ($('#hold-panel').hidden || !fr) return;
    const running = ctx.running;
    const active = fr.procedure.hold;
    if (active) holdType = active.kind;
    const insp = holdType === 'inspHold',
      p01 = holdType === 'p01',
      tx = TEXTOS[holdType],
      key = tx.ayuda;
    put('#hold-title', tx.titulo);
    put('#hold-duration-label', holdRule(holdType).label);
    put('#hold-value-label', tx.v1);
    put('#hold-second-label', tx.v2 ?? '');
    put('#hold-second-unit', tx.unidad2);
    // La P0.1 es un solo número: la segunda casilla no tiene nada que decir (estilo en línea: `.hold-result` es flex y
    // taparía el atributo hidden).
    ($('#hold-second').parentElement as HTMLElement).style.display = tx.v2 === null ? 'none' : '';
    const helpBtn = $('#hold-help-button');
    helpBtn.setAttribute('aria-label', `Información sobre ${tx.nombre}`);
    if (helpBtn.dataset.helpKey !== key) {
      helpBtn.dataset.helpKey = key;
      $('#hold-help').replaceChildren(...helpNodes(key));
      $('#hold-help').hidden = true;
      helpBtn.setAttribute('aria-expanded', 'false');
    }
    const h = !active ? fr.procedure.last[holdType] : null;
    const v1 = insp ? h?.values.pplat : p01 ? h?.values.p01 : h?.values.peepTot,
      v2 = insp ? h?.values.cstat : p01 ? undefined : h?.values.peepi;
    // En examen el resultado es justo lo que se pide estimar: el panel lo tapa como las casillas numéricas.
    const tapar = ctx.examMode;
    const hay1 = v1?.value !== null && v1?.value !== undefined,
      hay2 = h?.quality === 'valid' && v2?.value !== null && v2?.value !== undefined;
    // Medición terminada sin resultado: el equipo pone una X roja en su casilla (URM SW10 7-7); sin medir, un guion.
    const falta = (hay: boolean): string => (h && !hay ? '✕' : '—');
    put('#hold-value', tapar && hay1 ? '?' : hay1 ? f(v1!.value as number, p01 ? 1 : 0) : falta(hay1));
    put(
      '#hold-second',
      tapar && h?.quality === 'valid' ? '?' : hay2 ? f(insp ? v2!.value! * 1000 : v2!.value!, insp ? 0 : 1) : falta(hay2),
    );
    for (const [sel, hay] of [
      ['#hold-value', hay1],
      ['#hold-second', hay2],
    ] as const) {
      const fallo = !!h && !hay;
      $(sel).classList.toggle('hold-x', fallo);
      if (fallo) $(sel).setAttribute('aria-label', 'Medición no disponible');
      else $(sel).removeAttribute('aria-label');
    }
    // ▶ sólo inicia; mientras hay una solicitud en cola o en curso queda deshabilitado y aparece «Cancelar».
    const run = $<HTMLButtonElement>('#hold-run');
    const busy = !!active || holdRequestInFlight;
    const lbl = active
      ? active.phase === 'queued'
        ? 'Solicitud en cola'
        : 'Bloqueo en curso'
      : !running
        ? p01
          ? 'Reanudar e iniciar P0.1'
          : 'Reanudar e iniciar bloqueo'
        : p01
          ? 'Iniciar P0.1'
          : 'Iniciar bloqueo';
    run.setAttribute('aria-label', lbl);
    run.title = lbl;
    run.disabled = busy;
    run.setAttribute('aria-disabled', String(busy));
    const cancel = $<HTMLButtonElement>('#hold-cancel');
    cancel.hidden = !active;
    put(cancel.querySelector('span'), active?.phase === 'queued' ? 'Cancelar solicitud' : 'Cancelar bloqueo');
    ($('#hold-duration') as HTMLSelectElement).disabled = !!active;
    let text = !running
      ? 'Pulsa iniciar para reanudar y medir.'
      : p01
        ? 'Elige la espera máxima del esfuerzo y pulsa iniciar.'
        : 'Selecciona tiempo y pulsa iniciar.';
    if (active?.phase === 'running')
      text = `${!running ? 'Pausado · ' : p01 ? 'Oclusión · esperando el esfuerzo · ' : 'Oclusión · '}${f(Math.max(0, active.durationS - active.elapsedS), 1)} s ${p01 ? 'como máximo' : 'restantes'}`;
    else if (active?.phase === 'queued') text = `${tx.espera}${!running ? ' · simulación pausada' : ''}`;
    else if (h) {
      // Con esfuerzo, el bloqueo espiratorio no da PEEP total, pero sí la caída que produce el músculo (ΔPocc).
      const dPocc = h.kind === 'expHold' && h.values.dPocc?.quality === 'valid' ? h.values.dPocc.value : null;
      const extra = dPocc !== null && !tapar ? ` · ΔPocc ${f(dPocc, 1)} cmH₂O` : '';
      text =
        h.quality === 'valid'
          ? `Medido${extra} · ${wallDate(h.wallTimeMs ?? 0)}`
          : `No válida: ${humanReason(h.reason)}${extra} · ${wallDate(h.wallTimeMs ?? 0)}`;
    }
    if (h && h.procedureId !== lastHoldToastId && (h.completedAtMs ?? 0) > holdOpenedAtMs) {
      lastHoldToastId = h.procedureId;
      if (h.reason === 'mesetaInestable' && (h.requestedDurationS ?? 0) < BLOQUEO_LARGO_S) {
        largoEn = ctx.scenario.id;
        $<HTMLSelectElement>('#hold-duration').value = String(BLOQUEO_LARGO_S);
      }
      // La práctica sólo guarda mecánica pasiva: una meseta estable con músculo activo la muestra el equipo, pero no
      // entra en la curva de titulación ni en los objetivos (verdad del modelo, `passiveMechanicsValid`).
      if (
        h.kind === 'inspHold' &&
        h.quality === 'valid' &&
        h.passiveMechanicsValid !== false &&
        h.values.pplat?.value !== null &&
        h.values.pplat?.value !== undefined
      ) {
        const previos = (ctx.lesson.flags.inspHolds as { d: number; p: number }[] | undefined) ?? [];
        ctx.lesson.flags.inspHolds = [...previos, { d: h.requestedDurationS ?? 0, p: h.values.pplat.value }];
        // Cada medición válida es un punto de la curva de titulación que el alumno construye por su cuenta: la PEEP a
        // la que midió y la compliance que le salió. No se inventa ninguno; sólo se guardan los que él tomó.
        const cstat = h.values.cstat?.value;
        const peep = ctx.frame?.settings.peep;
        if (typeof cstat === 'number' && typeof peep === 'number') {
          // Historial cronológico: cada medición se conserva (la curva deduplica por PEEP quedándose la última;
          // las pruebas como la decremental necesitan el orden, no un solo punto por consigna — auditoría SC-25).
          const puntos = (ctx.lesson.flags.titulacion as PuntoTitulacion[] | undefined) ?? [];
          ctx.lesson.flags.titulacion = [...puntos, { peep, cstat: cstat * 1000, t: h.completedAtMs ?? ctx.frame?.simTimeMs }];
        }
      }
      ctx.toast(
        p01
          ? h.quality === 'valid'
            ? ctx.examMode
              ? 'P0.1 medida · estima su valor en su casilla'
              : `P0.1 medida: ${f(v1?.value ?? null, 1)} cmH₂O`
            : `P0.1 no válida: ${humanReason(h.reason)}`
          : h.quality === 'valid'
            ? ctx.examMode
              ? `Bloqueo medido · estima ${insp ? 'Pplat y Cstat' : 'PEEP total y PEEPi'} en su casilla`
              : `Bloqueo medido: ${insp ? 'Pplat' : 'PEEP total'} ${f(v1?.value ?? null, 0)} cmH₂O`
            : `Bloqueo no válido: ${humanReason(h.reason)}`,
        h.quality !== 'valid',
      );
    }
    put('#hold-status', learnerText(text));
    $('#hold-status').classList.toggle('invalid', !!h && h.quality !== 'valid');
    $('#hold-panel').classList.toggle('is-occluding', active?.phase === 'running');
    $('#hold-panel').dataset.phase = active?.phase === 'running' ? 'occluding' : active ? 'waiting' : h ? 'measured' : 'ready';
  }
  async function runHold(): Promise<void> {
    // Idempotente: repeticiones mientras hay solicitud en vuelo, en cola o en curso se ignoran (no cancelan).
    if (holdRequestInFlight || ctx.frame?.procedure.hold) return;
    holdRequestInFlight = true;
    updateHold();
    try {
      const r = await ctx.send({
        type: 'requestHold',
        kind: holdType,
        durationS: Number(($('#hold-duration') as HTMLSelectElement).value),
      });
      if (r.accepted) {
        if (ctx.frozen) ctx.toggleFreeze();
        if (!['waves', 'basic'].includes(ctx.view)) ctx.switchView('waves');
        if (!ctx.running) ctx.client.resume();
        collapseHelp();
      }
    } finally {
      holdRequestInFlight = false;
      updateHold();
    }
  }
  /** El bloqueo inspiratorio por el camino de siempre: el panel abierto y la misma solicitud que ▶; 3 s, o 6 si aquí no bastaron. */
  async function measureNow(): Promise<void> {
    openHold('inspHold');
    // Con otro bloqueo en curso el panel muestra ése: no se pide uno nuevo.
    if (holdType !== 'inspHold') return;
    const sel = $<HTMLSelectElement>('#hold-duration');
    sel.value = String(largoEn === ctx.scenario.id ? BLOQUEO_LARGO_S : BLOQUEO_S);
    await runHold();
  }
  async function cancelHold(): Promise<void> {
    const active = ctx.frame?.procedure.hold;
    if (!active) return;
    const r = await ctx.send({ type: 'cancelProcedure' });
    const que = active.kind === 'p01' ? 'P0.1' : 'bloqueo';
    if (r.accepted)
      ctx.toast(
        active.phase === 'queued' ? `Solicitud de ${que} cancelada.` : `${que === 'P0.1' ? 'P0.1 cancelada' : 'Bloqueo cancelado'}.`,
      );
  }
  return {
    get isOpen() {
      return !$('#hold-panel').hidden;
    },
    openHold,
    closeHoldPanel,
    updateHold,
    runHold,
    measureNow,
    cancelHold,
    placeHoldPanel,
  };
}
