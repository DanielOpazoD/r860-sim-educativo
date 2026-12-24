/**
 * Panel docente: fisiología del paciente virtual, perfiles con deshacer, verdad del modelo, escenarios y lección.
 * Los cambios de paciente se envían como instructor; la pila de deshacer guarda los comandos inversos. Los eventos
 * súbitos (apnea, oclusión, fuga, desconexión) ya no tienen botones en el panel: `fault` queda para las pruebas.
 */
import { parseDecimal } from './numericSteps';
import type { Command } from '../domain/commands';
import type { EngineFrame } from '../engine/simulator';
import type { VcSettings } from '../domain/types';
import { formatTexto as f } from '../domain/units';
import { validateDomains, validateVcSettings } from '../domain/validation';
import { findScenario, type Scenario } from '../scenarios';
import type { AppContext } from './context';
import { $, $$, element, esc, put } from './dom';
import type { HoldPanel } from './holdPanel';
import { contextualHelpPanel } from './helpPanels';
import type { MetricsView } from './metricsView';
import {
  frRespaldoQueCede,
  matchesProfile,
  PATIENT_PROFILES,
  profileHint,
  profileShort,
  profileState,
  stableEqual,
} from './patientProfiles';
import { PATIENT_GROUPS, PATIENT_MAIN, PHYS, physHtml, presetHtml, type PhysSpec } from './patientControls';
import { TISSUE_PRESETS, TUBE_PRESETS } from '../domain/mechanicsPresets';
import type { PlotsView } from './plotsView';
import type { QuickEditor } from './quickEditor';
import { createSideFlyouts, type SideFlyouts } from './sideFlyouts';
import { mecanicaOculta, pesPlAlAbrir } from './caseEvaluation';
import { loadPrefs, savePrefs } from './prefs';
import { isMobile } from './labels';
import { DEFAULT_EXP_BRANCH_R_CMH2O_S_L } from '../engine/controller';
import { ACELERACION_EQUILIBRIO } from '../engine/gasExchange';

/** Cómo cargar un escenario además de su id: lo que la práctica «Reconocer curvas» cambia de él. */
export interface CargaEscenario {
  ajustes?: Partial<VcSettings>;
  seed?: number;
  /**
   * Textos que sustituyen a los del escenario (nombre, descripción, reflexión), sin su lección: la práctica carga escenarios
   * cuyo nombre es la respuesta («Disparo reverso», «Hambre de flujo»), y el nombre se ve en la barra superior.
   */
  presentacion?: Pick<Scenario, 'name' | 'description' | 'observe' | 'caution' | 'question' | 'answer'>;
}

export interface InstructorPanel {
  readonly teacherVisible: boolean;
  /** Construye perfiles y controles de paciente. */
  init(): void;
  /** Estado inicial del botón de mostrar/ocultar (tras medir el monitor, como en el arranque original). */
  initChrome(): void;
  updateTeacher(): void;
  setPhys(cmds: Command[], undo: Command[] | null): Promise<boolean>;
  fault(kind: string): Promise<void>;
  applyProfile(id: string): Promise<void>;
  /**
   * Carga un escenario. `carga` (práctica «Reconocer curvas»): ajustes que sustituyen a los del escenario y la semilla del
   * ruido de sensores y de la variabilidad del esfuerzo.
   */
  loadScenario(id: string, carga?: CargaEscenario): void;
  switchInstructor(tab: string): void;
  /** Paneles desplegables laterales del panel Paciente (mecánica avanzada y datos del modelo). */
  readonly flyouts: SideFlyouts;
  /** Muestra el panel lateral en la pestaña pedida (Paciente o Casos). */
  showPanel(tab: 'patient' | 'case'): void;
  toggleTeacher(): void;
  resetPatient(): Promise<void>;
  undoEvent(): Promise<void>;
  /** Arrastre de un deslizador fisiológico: sincroniza la casilla numérica y el relleno. */
  physRangeInput(el: HTMLInputElement): void;
  /** Cambio confirmado de un control fisiológico (deslizador o número). */
  physChange(el: HTMLInputElement | HTMLSelectElement): Promise<void>;
  stepPhys(key: string, direction: 1 | -1): Promise<void>;
  /** Selects de presets fisiológicos (U-37): aplican los campos del preset elegido con setPatient. */
  presetChange(el: HTMLSelectElement): void;
}

export function createInstructorPanel(
  ctx: AppContext,
  deps: { quick: QuickEditor; hold: HoldPanel; metrics: MetricsView; plots: PlotsView; initialVisible: boolean },
): InstructorPanel {
  let teacherVisible = deps.initialVisible;
  const flyouts = createSideFlyouts(ctx);
  const eventUndo: Command[][] = [];
  const physEditing = new Set<string>();
  let profileTruthJson: string | null = null;

  function renderToggle(): void {
    $('#workspace').classList.toggle('teacher-hidden', !teacherVisible);
    for (const tb of [$<HTMLButtonElement>('#teacher-toggle'), $<HTMLButtonElement>('#panel-button')]) {
      tb.setAttribute('aria-pressed', String(teacherVisible));
      tb.classList.toggle('active', teacherVisible);
      // El nombre accesible es el rótulo visible («Paciente y casos»); aria-pressed dice si está abierto.
      tb.setAttribute('title', `${teacherVisible ? 'Ocultar' : 'Mostrar'} el panel lateral`);
    }
  }
  /** Valor de un control fisiológico en sus tres sitios: la casilla, el texto que la sustituye en reposo y el deslizador. */
  function pintarValor(k: string, valor: string, deslizador: number): void {
    const sp = PHYS[k] as PhysSpec;
    const r = $<HTMLInputElement>(`[data-phys-range="${k}"]`);
    $<HTMLInputElement>(`[data-phys-number="${k}"]`).value = valor;
    put(`[data-phys-leido="${k}"]`, valor.replace('.', ','));
    if (Number(r.value) !== deslizador) r.value = String(deslizador);
    r.style.setProperty('--fill', `${(100 * (Number(r.value) - sp.min)) / (sp.max - sp.min)}%`);
  }
  /** «Restablecer» sólo se ofrece cuando el paciente ya no es el del escenario: si lo es, no haría nada. */
  function syncReset(truth: EngineFrame['truth']): void {
    const sc = ctx.scenario;
    $('#reset-patient').hidden =
      !!ctx.fixtureId ||
      (stableEqual(truth.patient, sc.patient) && stableEqual(truth.effort, sc.effort) && stableEqual(truth.sensors, sc.sensors));
  }
  function syncProfileButtons(patient: EngineFrame['truth']['patient'], effort: EngineFrame['truth']['effort'], oculta: boolean): void {
    // La referencia fotográfica llega después del primer pintado: los perfiles se bloquean al entrar en ella.
    const json = JSON.stringify([patient, effort, !!ctx.fixtureId, oculta]);
    if (json === profileTruthJson) return;
    profileTruthJson = json;
    let matched = false;
    for (const profile of PATIENT_PROFILES) {
      // Con la mecánica oculta, marcar el perfil que coincide diría sus números.
      const selected = !oculta && matchesProfile(patient, effort, profile);
      const button = document.querySelector<HTMLButtonElement>(`#patient-profiles [data-profile="${profile.id}"]`);
      button?.classList.toggle('active', selected);
      button?.setAttribute('aria-pressed', String(selected));
      if (button) button.disabled = !!ctx.fixtureId;
      matched ||= selected;
    }
    put('#profile-status', matched || oculta ? '' : 'Personalizado');
  }
  /**
   * Mecánica oculta (modo examen, o un caso sin resolver sin «Mostrar valores»): cada valor del paciente y del modelo se
   * tapa con «?», sus controles se bloquean y el deslizador desaparece (su posición también diría el valor). La nota del
   * panel dice por qué y, en un caso, ofrece «Mostrar valores».
   */
  function syncMechanicsMask(oculta: boolean): void {
    const enCaso = oculta && !ctx.examMode;
    const texto = ctx.examMode
      ? 'Modo examen: los valores de la mecánica están ocultos. Mídelos en el ventilador.'
      : 'Caso en curso: los valores de la mecánica están ocultos. Mídelos en el ventilador.';
    for (const id of ['#mech-hidden-note', '#model-hidden-note']) $(id).hidden = !oculta;
    put('#mech-hidden-text', texto);
    put('#model-hidden-note', texto);
    $('#show-values').hidden = !enCaso;
    $('.mini-muscle').hidden = oculta;
  }
  function updateTeacher(): void {
    const fr = ctx.frame as EngineFrame;
    const oculta = mecanicaOculta(ctx.examMode, ctx.scenario.clinical, ctx.lesson.flags);
    syncMechanicsMask(oculta);
    for (const [k, sp] of Object.entries(PHYS)) {
      const n = $<HTMLInputElement>(`[data-phys-number="${k}"]`),
        r = $<HTMLInputElement>(`[data-phys-range="${k}"]`);
      const v = sp.get(fr);
      n.closest('.phys-field')?.classList.toggle('masked', oculta);
      if (oculta) pintarValor(k, '?', sp.min);
      else if (!physEditing.has(k) && !n.closest('.phys-field')?.contains(document.activeElement))
        pintarValor(k, String(Math.round(v * 100) / 100), v);
      // Oculto, el número queda de sólo lectura y no deshabilitado: sigue enfocable y con su ayuda contextual.
      n.readOnly = oculta;
      if (oculta) syncDisabled(k, n, r, true, 'Valor oculto', false);
      else syncDisabled(k, n, r, sp.requires ? !sp.requires.on(fr) : false, sp.requires?.title ?? '');
    }
    const p = fr.truth.patient;
    // Con curva sigmoidea C ya no es la compliance a todo volumen: escala la curva respecto de la de referencia.
    const rotuloC = (p.sigmoid?.b ?? 0) > 0 ? 'Compliance de referencia' : (PHYS.compliance as PhysSpec).label;
    const labelC = document.querySelector('label[for="phys-compliance"]');
    if (labelC && labelC.textContent !== rotuloC) labelC.textContent = rotuloC;
    syncProfileButtons(p, fr.truth.effort, oculta);
    syncReset(fr.truth);
    syncPreset(
      $<HTMLSelectElement>('#preset-tissue'),
      TISSUE_PRESETS,
      (pre) => Math.abs((p.eVisc ?? 0) - pre.eVisc) < 1e-6 && Math.abs((p.tauViscS ?? 1.2) - pre.tauViscS) < 1e-6,
      (pre) => pre.note,
    );
    syncPreset(
      $<HTMLSelectElement>('#preset-tube'),
      TUBE_PRESETS,
      (pre) => Math.abs(p.r2 - pre.r2) < 1e-6,
      () => '',
    );
    // τ con la compliance local de la unidad principal (pendiente de la curva P-V, con lo reclutado): con curva
    // sigmoidea es la que usa el motor, no crs. La segunda unidad tiene su propia rama y no entra.
    const cMain = fr.truth.cLocal - (p.second && p.second.crs > 0 ? p.second.crs : 0);
    // Tapados, los valores de la mecánica del modelo: τ, PEEPi, volumen, compliance local, codos y piezas del modelo.
    const tapar = (sel: string, texto: string): void => put(sel, oculta ? '?' : texto);
    tapar('#truth-tauin', `${f(p.rInsp * cMain, 2)} s`);
    // El vaciamiento pasa también por la rama espiratoria del equipo: es la constante que se lee en la curva.
    tapar('#truth-tau', `${f((p.rExp + (p.rExpValve ?? DEFAULT_EXP_BRANCH_R_CMH2O_S_L)) * cMain, 2)} s`);
    tapar('#truth-auto', `${f(fr.truth.peepiEndExp, 1)} cmH₂O`);
    tapar('#truth-vabs', `${f(fr.truth.vAbsL * 1000, 0)} mL`);
    put('#truth-o2', `${f(fr.truth.fio2Delivered * 100, 0)} / ${f((fr.metrics.fio2?.value ?? 0) * 100, 1)} %`);
    const ox = fr.truth.oxy;
    put('#truth-shunt', ox ? `${f(ox.shunt * 100, 0)} % · ${f(ox.lowVqFrac * 100, 0)} %` : '—');
    put('#truth-pao2', ox ? `${f(ox.pAO2, 0)} / ${f(ox.pvo2, 0)} mmHg` : '—');
    const hc = fr.truth.circ;
    // La gasometría que no cabe en la línea del panel: oxigenación, circulación y el ritmo acelerado del CO₂ (E-128).
    put('#truth-pafi', ox ? `${f(ox.pao2, 0)} mmHg · ${f(ox.pafi, 0)}` : '—');
    put('#truth-gasto', hc ? `${f(hc.cardiacOutputLMin, 1)} L/min · ${f(hc.mapMmHg, 0)} mmHg` : '—');
    put('#truth-do2', hc ? `${f(hc.do2MlMin, 0)} mL/min` : '—');
    put('#truth-rapida', `PaCO₂ ≈ ${ACELERACION_EQUILIBRIO}× más rápida`);
    put('#truth-retorno', hc ? `${f(hc.pmsfMmHg, 1)} / ${f(hc.praMmHg, 1)} mmHg` : '—');
    put('#truth-transmision', hc ? `${f(hc.transmission * 100, 0)} %` : '—');
    tapar('#truth-pvisc', `${f(fr.truth.pVisc, 2)} cmH₂O`);
    tapar('#truth-clocal', `${f(fr.truth.cLocal * 1000, 1)} mL/cmH₂O`);
    const sg = fr.truth.patient.sigmoid;
    tapar('#truth-knees', sg ? `${f(sg.c - 1.317 * sg.d, 0)} / ${f(sg.c + 1.317 * sg.d, 0)} cmH₂O` : 'curva lineal');
    tapar('#muscle-value', `${f(fr.truth.pmus, 1)} cmH₂O`);
    // Inventario honesto del modelo activo: qué piezas opcionales están encendidas en este paciente.
    const opciones: string[] = [];
    if ((p.eVisc ?? 0) > 0) opciones.push('viscoelástica');
    if ((p.sigmoid?.b ?? 0) > 0) opciones.push('P-V sigmoidea');
    if (p.recruit) opciones.push(`reclutamiento ${Math.round(fr.truth.recruited * 100)} %`);
    if (p.r2 > 0) opciones.push('Rohrer');
    if (p.efl) opciones.push('limitación flujo esp.');
    if ((p.rExpVolumeDep?.gain ?? 0) > 0) opciones.push('Rexp(V)');
    if (p.second) opciones.push('2.ª unidad');
    if ((p.leakLpmAt10 ?? 0) > 0) opciones.push('fuga');
    if ((p.rExpValve ?? DEFAULT_EXP_BRANCH_R_CMH2O_S_L) !== DEFAULT_EXP_BRANCH_R_CMH2O_S_L) opciones.push('rama esp.');
    if ((p.circuitComplianceLPerCmH2O ?? 0) > 0) opciones.push('circuito compresible');
    if ((fr.truth.effort.expAmplitude ?? 0) > 0) opciones.push('espiración activa');
    if (fr.truth.effort.variability) opciones.push('esfuerzo variable');
    tapar('#truth-opciones', opciones.length ? opciones.join(', ') : 'lineal, un compartimento');
    const vcircCell = document.getElementById('truth-vcirc-cell');
    if (vcircCell) {
      const cc = p.circuitComplianceLPerCmH2O ?? 0;
      vcircCell.hidden = oculta || !(cc > 0);
      tapar('#truth-vcirc', `${f(fr.truth.vCircL * 1000, 0)} mL`);
    }
    const recruitCell = document.getElementById('truth-recruit-cell');
    if (recruitCell) {
      recruitCell.hidden = oculta || !p.recruit;
      tapar('#truth-recruit', `${Math.round(fr.truth.recruited * 100)} %`);
    }
    ($('#undo-event') as HTMLButtonElement).disabled = eventUndo.length === 0;
  }
  /**
   * Control deshabilitado (número, deslizador y botones): el que depende de otra función mientras esté apagada, y todos
   * mientras la mecánica esté oculta (`numero` falso: el número queda de sólo lectura, enfocable).
   */
  function syncDisabled(k: string, n: HTMLInputElement, r: HTMLInputElement, off: boolean, title: string, numero = true): void {
    if (r.disabled === off && n.disabled === (off && numero) && (!off || r.title === title)) return;
    for (const el of [n, r, ...$$<HTMLButtonElement>(`[data-phys-step="${k}"]`)]) {
      el.disabled = off && (el !== n || numero);
      if (!off) el.removeAttribute('title');
      else el.title = title;
    }
  }
  async function setPhys(cmds: Command[], undo: Command[] | null): Promise<boolean> {
    let ok = true;
    for (const c of cmds) {
      const r = await ctx.send(c, 'instructor');
      ok = ok && r.accepted;
    }
    if (ok && undo) eventUndo.push(undo);
    return ok;
  }
  async function fault(kind: string): Promise<void> {
    const fr = ctx.frame;
    if (!fr) return;
    const p = fr.truth.patient,
      e = fr.truth.effort;
    if (kind === 'apnea') {
      const on = e.enabled && e.amplitude > 0;
      await setPhys(
        [{ type: 'setEffort', params: on ? { enabled: false } : { enabled: true, amplitude: e.amplitude > 0 ? e.amplitude : 6 } }],
        [{ type: 'setEffort', params: { enabled: e.enabled, amplitude: e.amplitude } }],
      );
    } else if (kind === 'obstruction') {
      const on = p.rInsp >= 300;
      await setPhys([{ type: 'setPatient', params: { rInsp: on ? 10 : 400 } }], [{ type: 'setPatient', params: { rInsp: p.rInsp } }]);
    } else if (kind === 'leak')
      await setPhys(
        [{ type: 'setPatient', params: { leakLpmAt10: 6 } }],
        [{ type: 'setPatient', params: { leakLpmAt10: p.leakLpmAt10 ?? 0 } }],
      );
    else if (kind === 'disconnect')
      await setPhys(
        [{ type: 'setPatient', params: { disconnected: true } }],
        [{ type: 'setPatient', params: { disconnected: !!p.disconnected } }],
      );
  }
  function switchInstructor(tab: string): void {
    for (const e of $$('[data-instructor]')) {
      const on = e.dataset.instructor === tab;
      e.classList.toggle('active', on);
      e.setAttribute('aria-selected', String(on));
    }
    for (const id of ['patient', 'case']) $('#instructor-' + id).classList.toggle('active', id === tab);
    if (tab !== 'patient') flyouts.close();
    // Lo nuevo se lee desde el principio: elegir un caso al final de la lista dejaba su viñeta por encima de la vista.
    const panel = $('#instructor');
    panel.scrollTop = 0;
    if (panel.getBoundingClientRect().top < 0) alPrincipio();
  }
  /** Select de preset reflejando el estado: preset coincidente (tolerancia 1e-6) o «Personalizado», con su nota. */
  function syncPreset<T extends { id: string }>(
    sel: HTMLSelectElement,
    presets: readonly T[],
    coincide: (p: T) => boolean,
    nota: (p: T) => string,
  ): void {
    const activo = presets.find(coincide) ?? null;
    if (document.activeElement !== sel) sel.value = activo?.id ?? 'custom';
    put(`#${sel.id}-note`, activo ? nota(activo) : '');
  }
  function loadScenario(id: string, carga?: CargaEscenario): void {
    const original = findScenario(id);
    if (!original) return;
    const sc: Scenario = {
      ...original,
      ...(carga?.ajustes ? { settings: { ...original.settings, ...carga.ajustes } } : {}),
      ...(carga?.presentacion ? { ...carga.presentacion, lesson: undefined } : {}),
    };
    ctx.setScenario(sc);
    if (!ctx.fixtureId) savePrefs({ lastScenario: sc.id });
    ctx.lesson.setSessionImported(false);
    ctx.dialog.close();
    deps.quick.cancelQuick();
    deps.hold.closeHoldPanel();
    ctx.clearLock();
    eventUndo.length = 0;
    deps.metrics.resetLog();
    deps.plots.reset();
    // CC-09 se lee en la curva Pes/PL: se enciende sin guardarse; otro escenario vuelve a la elegida.
    const pesPl = pesPlAlAbrir(sc.clinical, ctx.fixtureId ? deps.plots.pesPl : loadPrefs().pesPlCurve);
    deps.plots.setPesPl(pesPl);
    $<HTMLInputElement>('#pes-pl-curve').checked = pesPl;
    $('#monitor').classList.add('loading');
    ctx.client.loadScenario(sc, false, carga?.seed); // la lección se reinicia al llegar el primer cuadro de la sesión nueva
    ctx.switchView('waves');
    $('#global-notice').hidden = true;
    $('#session-notice').hidden = true;
  }
  /**
   * En la tableta el panel va bajo el equipo y en una ventana baja (1000 × 700) empieza fuera de ella: quien lo pide tiene
   * que verlo llegar. Devuelve si hizo falta. En el teléfono es una hoja fija: siempre está a la vista.
   */
  function traerALaVista(): boolean {
    const { top, bottom } = $('#instructor').getBoundingClientRect();
    if (isMobile() || (top < innerHeight * 0.8 && bottom >= 0)) return false;
    alPrincipio();
    return true;
  }
  function alPrincipio(): void {
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('#instructor').scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
  }
  function toggleTeacher(): void {
    // Abierto pero sin verse: el botón lo trae, en vez de cerrar algo que no estaba a la vista.
    if (teacherVisible && traerALaVista()) return;
    teacherVisible = !teacherVisible;
    if (!teacherVisible) flyouts.close();
    renderToggle();
    if (!ctx.fixtureId && !isMobile()) savePrefs({ instructorVisible: teacherVisible });
    if (isMobile()) {
      if (teacherVisible) $('[data-instructor].active').focus();
      else $('#panel-button').focus();
    }
    if (teacherVisible) traerALaVista();
  }

  return {
    get teacherVisible() {
      return teacherVisible;
    },
    flyouts,
    init() {
      $('#patient-profiles').replaceChildren(
        element(
          'div',
          'profile-grid',
          ...PATIENT_PROFILES.map((profile) => {
            const button = element('button', 'profile-chip', element('b', '', profile.label), element('small', '', profileShort(profile)));
            button.dataset.profile = profile.id;
            button.setAttribute('aria-pressed', 'false');
            button.title = profileHint(profile);
            button.disabled = !!ctx.fixtureId;
            return button;
          }),
        ),
      );
      profileTruthJson = null;
      $('#patient-controls').innerHTML = physHtml(PATIENT_MAIN, contextualHelpPanel);
      // Mecánica avanzada: un grupo por pestaña, con su preajuste al comienzo (es lo primero que se elige).
      $('#advanced-tabs').innerHTML = PATIENT_GROUPS.map(
        (group) =>
          `<button class="flyout-tab" role="tab" type="button" id="tab-group-${group.id}" data-group="${group.id}" aria-controls="group-${group.id}" aria-selected="false">${esc(group.title)}</button>`,
      ).join('');
      $('#patient-extra-controls').innerHTML = PATIENT_GROUPS.map(
        (group) =>
          `<section class="phys-group" role="tabpanel" id="group-${group.id}" data-group="${group.id}" aria-labelledby="tab-group-${group.id}" hidden>${group.preset ? presetHtml(group.preset, contextualHelpPanel) : ''}${physHtml(group.keys, contextualHelpPanel)}${group.note ? `<p class="settings-annotation">${esc(group.note)}</p>` : ''}</section>`,
      ).join('');
      flyouts.init();
    },
    initChrome() {
      renderToggle();
    },
    updateTeacher,
    setPhys,
    fault,
    async applyProfile(id) {
      if (ctx.fixtureId) return;
      const frame = ctx.frame as EngineFrame | null;
      const profile = PATIENT_PROFILES.find((item) => item.id === id);
      if (!frame || !profile) return;
      const next = profileState(profile);
      const previousPatient = { ...frame.truth.patient };
      const previousEffort = { ...frame.truth.effort };
      // Un paciente que dispara lleva el ritmo en A/C: si la FR programada compite con la suya, baja a la que le cede
      // (E-127), también en CPAP/PS, donde es la FR que encontrará al pasar a A/C. En un caso la FR es del alumno.
      const programados = { ...frame.settings, ...(frame.pending ?? {}) };
      const frCede = frRespaldoQueCede(profile);
      const conFr = frCede === null ? null : { ...programados, rr: frCede };
      const bajaFr =
        conFr !== null &&
        !ctx.scenario.clinical &&
        programados.rr > conFr.rr &&
        validateDomains(conFr, ctx.profile.rules).length === 0 &&
        validateVcSettings(conFr, ctx.profile.crossLimits).ok;
      const applied = await setPhys(
        [
          { type: 'setPatient', params: { ...next.patient }, replace: true },
          { type: 'setEffort', params: { ...next.effort }, replace: true },
          ...(bajaFr ? [{ type: 'confirmSettings' as const, changes: { rr: frCede as number } }] : []),
        ],
        [
          { type: 'setPatient', params: previousPatient, replace: true },
          { type: 'setEffort', params: previousEffort, replace: true },
          ...(bajaFr ? [{ type: 'confirmSettings' as const, changes: { rr: programados.rr } }] : []),
        ],
      );
      if (applied) {
        ctx.toast(
          bajaFr
            ? `Perfil aplicado: ${profile.label}. FR de A/C ${f(programados.rr, 0)} → ${f(frCede as number, 0)}/min, por debajo de la del paciente, para que él dispare cada respiración.`
            : `Perfil aplicado: ${profile.label}. La programación del ventilador no cambia.`,
        );
        // En móvil el panel es una hoja que tapa parte de las curvas: se cierra para ver qué hizo el perfil (como «Aula ↓»).
        if (isMobile() && teacherVisible) toggleTeacher();
      }
    },
    loadScenario,
    switchInstructor,
    showPanel(tab) {
      switchInstructor(tab);
      if (!teacherVisible) {
        teacherVisible = true;
        renderToggle();
        if (isMobile()) $('[data-instructor].active').focus();
      }
      traerALaVista();
    },
    toggleTeacher,
    async resetPatient() {
      const scenario = ctx.scenario;
      await setPhys(
        [
          { type: 'setPatient', params: { ...scenario.patient }, replace: true },
          { type: 'setEffort', params: { ...scenario.effort }, replace: true },
          { type: 'setSensors', params: { ...scenario.sensors } },
        ],
        null,
      );
    },
    async undoEvent() {
      const u = eventUndo.pop();
      if (u) await setPhys(u, null);
      else ctx.toast('No hay cambios para deshacer.');
    },
    physRangeInput(el) {
      pintarValor(el.dataset.physRange as string, el.value, Number(el.value));
    },
    async physChange(el) {
      const k = ((el as HTMLInputElement).dataset.physRange ?? (el as HTMLInputElement).dataset.physNumber) as string;
      const sp = PHYS[k] as PhysSpec;
      const raw = el.value.trim();
      if (!raw) {
        el.setAttribute('aria-invalid', 'true');
        return;
      }
      const value = parseDecimal(raw);
      const steps = (value - sp.min) / sp.step;
      if (!Number.isFinite(value) || value < sp.min - 1e-9 || value > sp.max + 1e-9 || Math.abs(steps - Math.round(steps)) > 1e-6) {
        el.setAttribute('aria-invalid', 'true');
        return;
      }
      el.removeAttribute('aria-invalid');
      const frame = ctx.frame;
      if (frame) {
        await setPhys([sp.cmd(value, frame)], null);
        el.blur();
        if (ctx.frame) updateTeacher();
      }
    },
    async stepPhys(k, direction) {
      const input = $<HTMLInputElement>(`[data-phys-number="${k}"]`);
      const sp = PHYS[k] as PhysSpec;
      const raw = input.value.trim();
      const current = parseDecimal(raw);
      const next = raw && Number.isFinite(current) ? Math.min(sp.max, Math.max(sp.min, current + direction * sp.step)) : sp.min;
      const value = Number((sp.min + Math.round((next - sp.min) / sp.step) * sp.step).toFixed(6));
      pintarValor(k, String(value), value);
      physEditing.add(k);
      try {
        await this.physChange(input);
      } finally {
        physEditing.delete(k);
        if (ctx.frame) updateTeacher();
      }
    },
    presetChange(el) {
      const frame = ctx.frame;
      if (!frame) return;
      const cmds =
        el.dataset.physPreset === 'tissue'
          ? (() => {
              const pre = TISSUE_PRESETS.find((x) => x.id === el.value);
              return pre ? [{ type: 'setPatient' as const, params: { eVisc: pre.eVisc, tauViscS: pre.tauViscS } }] : [];
            })()
          : (() => {
              const pre = TUBE_PRESETS.find((x) => x.id === el.value);
              return pre ? [{ type: 'setPatient' as const, params: { r2: pre.r2 } }] : [];
            })();
      if (cmds.length) void setPhys(cmds, null).then(() => ctx.frame && updateTeacher());
    },
  };
}
