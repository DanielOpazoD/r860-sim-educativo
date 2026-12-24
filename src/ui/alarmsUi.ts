/** Banda de alarmas, diálogo de alarmas, edición de límites y audio de alarmas (dueño de AlarmAudio). */
import type { SettingRule } from '../domain/settingRules';
import type { AlarmLimits, AlarmPriority, AlarmState, SettingsKey } from '../domain/types';
import { gridValues, isOnGrid, nearestGridValue } from '../domain/validation';
import type { EngineFrame } from '../engine/simulator';
import { formatTexto } from '../domain/units';
import { AlarmAudio, sonidoDeAlarma } from './audio';
import type { AppContext } from './context';
import { $, $$, btn, esc, icon, put } from './dom';
import { clock, unitText } from './format';
import { contextualHelpPanel, infoButton, infoPanel } from './helpPanels';
import { alarmBandLabel, CHANNEL, joinSentences, learnerText, PRIORITY } from './humanize';
import { parseDecimal, stepInputValue } from './numericSteps';

export interface AlarmsUi {
  updateAlarm(): void;
  alarms(): void;
  alarmSetup(): void;
  readLimits(): string[];
  stepLimit(key: keyof AlarmLimits, direction: 1 | -1): void;
  confirmLimits(): Promise<void>;
  toggleAudio(): Promise<void>;
}

/** Alarmas sin límite propio: su valor y su umbral se leen con la regla del ajuste que las define. */
const AJUSTE_DE_ALARMA: Partial<Record<string, SettingsKey>> = {
  pmax: 'pmax',
  plimit: 'plimit',
  disconnect: 'pmax',
  vtNotDelivered: 'vt',
  apnea: 'apneaTimeS',
};
/** Orden de la ventana: primero la más urgente. */
const ORDEN_PRIORIDAD: Record<AlarmPriority, number> = { high: 0, medium: 1, informational: 2 };

export function createAlarmsUi(ctx: AppContext): AlarmsUi {
  const audio = new AlarmAudio();
  let alarmSignature = '';
  let limitsDraft: AlarmLimits | null = null;
  let velocidad = 1,
    motivoPausa: string | null = null;
  ctx.client.onFrame((m) => {
    velocidad = m.speed;
    motivoPausa = m.pauseReason;
  });
  ctx.dialog.onOpen(() => {
    alarmSignature = '';
  });
  ctx.dialog.onClose(() => {
    limitsDraft = null;
  });

  /** Valor de una alarma en unidades de pantalla y con su unidad («600 mL», «30 %»); viene en la escala interna. */
  function valorAlarma(id: string, v: number): string {
    const ajuste = AJUSTE_DE_ALARMA[id];
    const r: SettingRule | undefined =
      ctx.profile.alarmLimitRules[id as keyof AlarmLimits] ?? (ajuste ? ctx.profile.rules[ajuste] : undefined);
    if (!r) return formatTexto(v, 1);
    const unidad = unitText(r.displayUnit);
    const x = v * r.displayFactor;
    // Con la resolución del monitor (URM SW10 13-23): VT entero desde 50 mL; VMesp con dos decimales sólo bajo 1 L/min.
    const decimales = unidad === 'mL' ? (Math.abs(x) < 50 ? 1 : 0) : unidad === 'L/min' ? (Math.abs(x) < 1 ? 2 : 1) : r.decimals;
    const texto = formatTexto(x, decimales);
    return unidad ? `${texto} ${unidad}` : texto;
  }
  function alarmHTML(): string {
    const fr = ctx.frame as EngineFrame;
    // Las filtradas por otra activa no se listan, como en el equipo (URM SW10 8-25).
    const active = fr.alarms
        .filter((a) => a.conditionActive && !a.filteredBy)
        .sort((a, b) => ORDEN_PRIORIDAD[a.priority] - ORDEN_PRIORIDAD[b.priority]),
      pending = fr.alarms.filter((a) => !a.conditionActive && a.latching && a.resolvedAtMs !== null && a.acknowledgedAtMs === null);
    const row = (a: AlarmState): string =>
      `<div class="alarm-row ${a.conditionActive ? (a.priority === 'high' ? 'high' : 'medium') : 'resolved'}"><span class="alarm-priority">${icon(a.conditionActive ? 'bell' : 'check')}</span><div><b>${esc(learnerText(a.message))}</b><p>${esc(CHANNEL[a.source] ?? a.source)}${a.rawValueAtOnset !== null ? ` · valor al inicio ${valorAlarma(a.id, a.rawValueAtOnset)}` : ''}${a.threshold !== null ? ` · umbral ${valorAlarma(a.id, a.threshold)}` : ''}</p><small>${a.conditionActive ? 'ACTIVA' : 'RESUELTA · PENDIENTE DE RECONOCER'} · ${clock((a.onsetAtMs ?? 0) / 1000)}${a.acknowledgedAtMs !== null ? ' · reconocida' : ''} · prioridad ${PRIORITY[a.priority] ?? a.priority}</small></div></div>`;
    const items = [...active, ...pending];
    return items.length
      ? items.map(row).join('')
      : '<p class="empty-note">No hay alarmas activas ni eventos pendientes de reconocimiento.</p>';
  }
  /**
   * Segunda línea de la banda: cuenta de activas y, si ya se reconocieron, lo dice sin ocultar que la condición sigue.
   * También dice si el reloj está parado y si no va a 1×: quien cuente respiraciones con su reloj no debe creer que la
   * FR está mal.
   */
  function alarmDetailText(fr: EngineFrame): string {
    const bar = fr.alarmBar;
    const audioTxt = audio.enabled ? 'audio habilitado' : 'audio apagado';
    // La fotografía de referencia no tiene reloj: ni pausa ni velocidad que contar.
    const pausa = ctx.running || ctx.fixtureId ? '' : `En pausa${motivoPausa === 'segundo plano' ? ' · pestaña oculta' : ''}`;
    const ritmo = ctx.running && velocidad !== 1 ? ` a ${String(velocidad).replace('.', ',')}×` : '';
    // En pausa no suena nada: el sitio del audio es para decir que está parada.
    const conReloj = (texto: string): string =>
      [pausa, texto, !pausa && audioTxt, ritmo && `simulación${ritmo}`].filter(Boolean).join(' · ');
    if (fr.ventilation === 'standby') return pausa || 'En espera';
    if (bar.activeCount) {
      const acked = fr.alarms.filter((a) => a.conditionActive && !a.filteredBy && a.acknowledgedAtMs !== null).length;
      const n = bar.activeCount;
      if (acked === n)
        return conReloj(`${n} reconocida${n === 1 ? '' : 's'} · ${n === 1 ? 'condición sigue activa' : 'condiciones siguen activas'}`);
      const ack = acked ? ` · ${acked} reconocida${acked === 1 ? '' : 's'}` : '';
      return conReloj(`${n} activa${n === 1 ? '' : 's'}${ack}`);
    }
    if (bar.pendingAckCount) return [pausa, 'Reconocer eventos anteriores', ritmo && `simulación${ritmo}`].filter(Boolean).join(' · ');
    return pausa || `${audioTxt[0]!.toUpperCase() + audioTxt.slice(1)} · Simulación${ritmo}`;
  }
  /**
   * Como en la banda del equipo (capturas del manual SW10, 8-8): la prioridad arriba, pequeña, y el mensaje debajo, en
   * grande. El texto sigue siendo «Prioridad alta · mensaje» (el separador sólo se oye), para lectores de pantalla.
   */
  function pintarEtiqueta(texto: string): void {
    const el = $('#alarm-label');
    if (el.dataset.texto === texto) return;
    el.dataset.texto = texto;
    const [prioridad, ...resto] = texto.split(' · ');
    if (!resto.length) {
      el.textContent = texto;
      return;
    }
    const kicker = document.createElement('span'),
      sep = document.createElement('span'),
      msg = document.createElement('span');
    kicker.className = 'alarm-kicker';
    kicker.textContent = prioridad ?? '';
    sep.className = 'sr-only';
    sep.textContent = ' · ';
    msg.className = 'alarm-msg';
    msg.textContent = resto.join(' · ');
    el.replaceChildren(kicker, sep, msg);
  }
  function updateAlarm(): void {
    const fr = ctx.frame as EngineFrame;
    const bar = fr.alarmBar;
    const lev = bar.color === 'red' ? 'high' : bar.color === 'yellow' ? 'medium' : bar.color === 'grey' ? 'previous' : '';
    $('#alarm-band').className = 'alarm-band ' + lev;
    const muteLeft = fr.audioPauseUntilMs !== null ? fr.audioPauseUntilMs - fr.simTimeMs : 0;
    // La luz del equipo: a la derecha el color de la prioridad (roja y amarilla intermitentes, azul fija para la baja) y
    // a la izquierda azul mientras dura la pausa de audio (URM SW10 8-6, D).
    const luz = bar.color === 'blue' ? 'low' : lev === 'previous' ? '' : lev;
    $('#bezel-light').className = `bezel-light ${luz}${muteLeft > 0 ? ' pausa' : ''}`;
    // Curvas grandes sólo enseña la tecla de silenciar cuando hay algo que silenciar (o ya está en pausa).
    $('#alarm-band').classList.toggle('silenciable', bar.activeCount > 0 || muteLeft > 0);
    pintarEtiqueta(alarmBandLabel(bar));
    put('#alarm-detail', alarmDetailText(fr));
    put('#mute-time', muteLeft > 0 ? clock(Math.ceil(muteLeft / 1000)) : '');
    const flags = ctx.lesson.flags;
    if (bar.activeCount) flags.alarmSeen = flags.alarmSeen || ctx.dialog.kind === 'alarms';
    const sig = JSON.stringify(fr.alarms.map((a) => [a.id, a.conditionActive, a.filteredBy ?? null, a.acknowledgedAtMs]));
    if (ctx.dialog.kind === 'alarms' && sig !== alarmSignature) {
      alarmSignature = sig;
      const el = document.getElementById('live-alarms');
      if (el) el.innerHTML = alarmHTML();
    }
    if (ctx.running) audio.drive(sonidoDeAlarma(fr.alarms, fr.simTimeMs, fr.audioPauseUntilMs, ctx.profile.audioPauseMs), fr.simTimeMs);
  }
  function alarms(): void {
    ctx.lesson.flags.alarmSeen = true;
    ctx.dialog.open(
      'alarms',
      'Alarmas y reconocimiento',
      `<div class="context-help-row"><span>Información sobre alarmas</span>${infoButton('procedure.alarms', 'help-alarms')}</div>${infoPanel('procedure.alarms', 'help-alarms')}<div id="live-alarms" class="alarm-list">${alarmHTML()}</div>`,
      btn('Límites', 'alarmSetup', 'secondary-button') +
        btn('Silenciar 120 s', 'mute', 'secondary-button') +
        btn('Reconocer', 'acknowledge'),
    );
  }
  function alarmSetup(): void {
    const frame = ctx.frame;
    if (!frame) return;
    limitsDraft = { ...frame.alarmLimits };
    const rows: [string, string, keyof AlarmLimits | null, keyof AlarmLimits | null][] = [
      ['VTesp', 'mL', 'vteLow', 'vteHigh'],
      ['VMesp', 'L/min', 'mveLow', 'mveHigh'],
      ['Frecuencia', '/min', 'rrLow', 'rrHigh'],
      ['PEEPe', 'cmH₂O', 'peepeLow', 'peepeHigh'],
      ['FiO₂', '%', 'fio2Low', 'fio2High'],
      ['Ppico', 'cmH₂O', 'ppeakLow', null],
    ];
    const cell = (k: keyof AlarmLimits | null, label: string, which: string): string => {
      if (!k) return `<span class="settings-annotation">Pmáx ${ctx.frame?.settings.pmax}</span>`;
      const r = ctx.profile.alarmLimitRules[k];
      const v = limitsDraft![k];
      const id = `help-limit-${k}`;
      return `<div class="limit-field contextual-field"><div class="limit-input"><button class="step-button" type="button" data-limit-step="${k}" data-direction="-1" aria-label="Disminuir ${label} ${which}" aria-describedby="${id}">−</button><input class="form-control" type="text" inputmode="decimal" autocomplete="off" data-limit="${k}" value="${v === 'off' ? '' : (v as number) * r.displayFactor}" placeholder="${r.allowOff ? 'Off' : ''}" aria-label="${label} ${which}" aria-describedby="${id}"><button class="step-button" type="button" data-limit-step="${k}" data-direction="1" aria-label="Aumentar ${label} ${which}" aria-describedby="${id}">+</button></div>${contextualHelpPanel('procedure.alarms', id)}</div>`;
    };
    ctx.dialog.open(
      'alarmSetup',
      'Límites de alarma',
      `<div class="context-help-row"><span>Información sobre límites</span>${infoButton('procedure.alarms', 'help-alarm-limits')}</div>${infoPanel('procedure.alarms', 'help-alarm-limits')}<div class="alarm-edit-grid"><b>Parámetro</b><b>Bajo</b><b>Alto</b>${rows.map(([label, u, lo, hi]) => `<label>${label} <small>${u}</small></label>${cell(lo, label, 'bajo')}${cell(hi, label, 'alto')}`).join('')}</div><p class="settings-annotation">Vacío = Off (la alarma no se evalúa); VMesp y FiO₂ baja no se apagan, como en el equipo. Pmáx se ajusta en la tecla rápida y termina la inspiración.</p><div id="limits-error" class="mode-error" role="status"></div>`,
      btn('Ver alarmas', 'alarms', 'secondary-button') + btn('Confirmar límites', 'confirmLimits'),
    );
  }
  function readLimits(): string[] {
    const errors: string[] = [];
    if (!limitsDraft) return ['sin borrador'];
    for (const el of $$<HTMLInputElement>('[data-limit]')) {
      const k = el.dataset.limit as keyof AlarmLimits;
      const r = ctx.profile.alarmLimitRules[k];
      const raw = el.value.trim();
      if (raw === '' && !r.allowOff) {
        el.setAttribute('aria-invalid', 'true');
        errors.push(`${r.label}: el equipo no deja apagarla; el mínimo es ${gridValues(r)[0]} ${unitText(r.displayUnit)}.`);
        continue;
      }
      if (raw === '') {
        el.removeAttribute('aria-invalid');
        limitsDraft[k] = 'off';
        continue;
      }
      const v = parseDecimal(raw);
      if (!Number.isFinite(v) || !isOnGrid(r, v)) {
        el.setAttribute('aria-invalid', 'true');
        errors.push(
          `${r.label}: ${raw} no es un valor admitido; el más cercano es ${nearestGridValue(r, Number.isFinite(v) ? v : 0)} ${unitText(r.displayUnit)}.`,
        );
      } else {
        el.removeAttribute('aria-invalid');
        (limitsDraft as unknown as Record<string, unknown>)[k] = v / r.displayFactor;
      }
    }
    put('#limits-error', joinSentences(errors));
    const b = document.querySelector<HTMLButtonElement>('[data-action="confirmLimits"]');
    if (b) b.disabled = errors.length > 0;
    return errors;
  }
  function stepLimit(k: keyof AlarmLimits, direction: 1 | -1): void {
    const input = document.querySelector<HTMLInputElement>(`[data-limit="${k}"]`);
    if (!input) return;
    input.value = stepInputValue(ctx.profile.alarmLimitRules[k], input.value, direction);
    readLimits();
  }
  async function confirmLimits(): Promise<void> {
    const errs = readLimits();
    const frame = ctx.frame;
    if (errs.length || !limitsDraft || !frame) return;
    const changes: Partial<AlarmLimits> = {};
    for (const k of Object.keys(limitsDraft) as (keyof AlarmLimits)[])
      if (limitsDraft[k] !== frame.alarmLimits[k]) (changes as Record<string, unknown>)[k] = limitsDraft[k];
    if (!Object.keys(changes).length) {
      ctx.dialog.close();
      return;
    }
    const r = await ctx.send({ type: 'setAlarmLimits', changes });
    if (r.accepted) {
      ctx.dialog.close();
    }
  }
  async function toggleAudio(): Promise<void> {
    if (!audio.enabled) {
      const ok = await audio.enable();
      if (!ok) {
        ctx.toast(audio.blockedReason ?? 'Audio no disponible.', true);
        return;
      }
    } else {
      audio.enabled = false;
    }
    $('#sound-toggle use').setAttribute('href', `#i-${audio.enabled ? 'sound' : 'muted'}`);
    $('#sound-toggle').setAttribute('aria-checked', String(audio.enabled));
    if (ctx.frame) updateAlarm();
  }
  return { updateAlarm, alarms, alarmSetup, readLimits, stepLimit, confirmLimits, toggleAudio };
}
