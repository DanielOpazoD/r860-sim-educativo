/**
 * Despacho de acciones (`data-action`) y oyentes delegados del documento (click / input / change).
 * Cada caso reenvía a su rasgo; aquí sólo viven las acciones sin dueño propio (sesión, exportaciones, espera, O₂).
 */
import { ENGINE_VERSION } from '../engine/version';
import type { AlarmsUi } from './alarmsUi';
import type { CaseResult } from './caseEvaluation';
import type { CaseSpace, LearnBlock } from './caseSpace';
import type { AppContext } from './context';
import { CANCEL_BTN, CLOSE_BTN } from './dialogHost';
import { debriefText, helpHTML, menuHTML, oxygenHTML, patientHTML, powerHTML, sessionHTML, standbyHTML, toolsHTML } from './dialogs';
import { type CommandId, isCommandId } from './commands';
import { $, btn, put } from './dom';
import { downloadBlob, textBlob } from './exports';
import { stamp } from './format';
import { toggleHelp } from './helpPanels';
import type { HoldPanel } from './holdPanel';
import type { InstructorPanel } from './instructorPanel';
import { isMobile } from './labels';
import { resetViewPrefs, savePrefs } from './prefs';
import type { MetricsView } from './metricsView';
import type { ModeDialog } from './modeDialog';
import type { PlotsView } from './plotsView';
import type { QuickEditor } from './quickEditor';
import type { AlarmLimits, SettingsKey, VentMode } from '../domain/types';
import { segmentedValue } from './segmented';
import { createSessionExports } from './sessionExports';

export interface Features {
  cases: CaseSpace;
  quick: QuickEditor;
  hold: HoldPanel;
  modes: ModeDialog;
  alarms: AlarmsUi;
  metrics: MetricsView;
  plots: PlotsView;
  instructor: InstructorPanel;
  openPalette(): void;
}

export interface Actions {
  action(a: string): Promise<void>;
  /** Oyentes delegados de click / input / change, importación de sesión, rueda del mando, visibilidad y reubicación. */
  bind(): void;
}

export function createActions(ctx: AppContext, fx: Features): Actions {
  const { quick, hold, modes, alarms, metrics, plots, instructor } = fx;
  const debriefInput = () => ({
    scenario: ctx.scenario,
    simS: ctx.simS(),
    result: (ctx.lesson.flags.caseCheck as CaseResult | undefined) ?? null,
    solutionSeen: ctx.lesson.flags.caseSolutionSeen === true,
  });
  /** Espacio educativo bajo el equipo. En móvil el panel es una hoja que lo taparía: se cierra antes de desplazarse. */
  const learn = (block: LearnBlock): void => {
    if (isMobile() && instructor.teacherVisible) instructor.toggleTeacher();
    fx.cases.scrollTo(block);
  };
  /** Casos en el panel lateral: lo abre en la pestaña Caso y muestra la lista. */
  const chooseCase = (): void => {
    ctx.dialog.close();
    instructor.showPanel('case');
    fx.cases.list();
  };
  function standbyDialog(): void {
    if (ctx.frame?.ventilation === 'standby') {
      void ctx.send({ type: 'startVentilation' });
      return;
    }
    ctx.dialog.open('standby', '¿Pasar a espera virtual?', standbyHTML(), CANCEL_BTN + btn('Pasar a espera', 'confirmStandby'), 'compact');
  }
  function oxygenDialog(): void {
    const o2 = ctx.frame?.procedure.o2;
    ctx.dialog.open(
      'oxygen',
      'Oxígeno temporal',
      oxygenHTML(o2, ctx.frame?.simTimeMs ?? 0),
      CANCEL_BTN + (o2?.active ? btn('Finalizar incremento', 'stopOxygen') : btn('Iniciar 100 % · 120 s', 'startOxygen')),
      'compact',
    );
  }
  const exportaciones = createSessionExports(ctx, { plots, hold });
  const openHelp = (tab: string): void => ctx.dialog.open('help', 'Guía del simulador', helpHTML(tab), CLOSE_BTN, 'wide');

  const handlers: Record<CommandId, () => void | Promise<unknown>> = {
    classroom: () => learn('theory'),
    // Desde la meseta anotada: el Aula, en la pestaña Presiones (si la vista aún no cargó, ya abre en ella).
    classroomPressures: () => {
      document.querySelector<HTMLButtonElement>('#teaching-tabs [data-edu-tab="presiones"]')?.click();
      learn('theory');
    },
    caseDevelopment: () => learn('case'),
    checkCase: () => fx.cases.checkCase(),
    // La solución se lee en el desarrollo, bajo el equipo: se revela y se lleva la vista hasta ella.
    showSolution: () => {
      fx.cases.showSolution();
      if (ctx.lesson.flags.caseSolutionSeen === true) learn('case');
    },
    // Los valores de la mecánica del paciente, tapados durante el caso: cuenta como ayuda, como «Ver solución».
    showValues: () => fx.cases.showValues(),
    restartCase: () => instructor.loadScenario(ctx.scenario.id),
    palette: () => fx.openPalette(),
    // Práctica «Reconocer curvas», en la pestaña Casos del panel lateral.
    curves: () => {
      ctx.dialog.close();
      instructor.showPanel('case');
      fx.cases.curves('iniciar');
    },
    curvesAnswer: () => fx.cases.curves('responder'),
    curvesNext: () => fx.cases.curves('siguiente'),
    home: () => {
      ctx.dialog.close();
      ctx.switchView('waves');
    },
    menu: () => ctx.dialog.open('menu', 'Menú', menuHTML()),
    modes: () => modes.openModes(),
    confirmModes: () => modes.confirmModes(),
    // Los casos se eligen en el panel lateral; los escenarios guiados antiguos quedan como datos para futuros casos.
    scenarios: () => chooseCase(),
    // Salir de un caso es volver a la exploración libre (SC-01), con el panel Paciente a mano.
    freeExplore: () => {
      instructor.loadScenario('SC-01');
      instructor.showPanel('patient');
    },
    'welcome-free': () => ctx.dialog.close(),
    'welcome-guided': () => chooseCase(),
    teacher: () => instructor.toggleTeacher(),
    pause: () => {
      if (ctx.running) ctx.client.pause('usuario');
      else ctx.client.resume();
      $('#global-notice').hidden = true;
    },
    freeze: () => ctx.toggleFreeze(),
    // Desde otra vista del equipo, «Curvas grandes» también vuelve a las curvas.
    pantalla: () => {
      const grandes = !ctx.curvasGrandes;
      ctx.setPantalla(grandes ? 'curvas' : 'equipo');
      if (grandes && ctx.view !== 'waves') ctx.switchView('waves');
    },
    sound: () => alarms.toggleAudio(),
    fullscreen: async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        ctx.toast('No se pudo activar pantalla completa.', true);
      }
    },
    alarms: () => alarms.alarms(),
    alarmSetup: () => alarms.alarmSetup(),
    confirmLimits: () => alarms.confirmLimits(),
    mute: () => ctx.send({ type: 'audioPause' }),
    acknowledge: () => ctx.send({ type: 'acknowledgeAlarms' }),
    inspiratory: () => hold.openHold('inspHold'),
    expiratory: () => hold.openHold('expHold'),
    p01: () => hold.openHold('p01'),
    closeHold: async () => {
      if (ctx.frame?.procedure.hold) await ctx.send({ type: 'cancelProcedure' });
      hold.closeHoldPanel();
    },
    runHold: () => hold.runHold(),
    measureNow: () => hold.measureNow(),
    cancelHold: () => hold.cancelHold(),
    manual: async () => {
      await ctx.send({ type: 'manualBreath' });
      ctx.dialog.close();
    },
    oxygen: () => oxygenDialog(),
    startOxygen: async () => {
      await ctx.send({ type: 'increaseO2Start' });
      ctx.dialog.close();
    },
    stopOxygen: async () => {
      await ctx.send({ type: 'increaseO2Stop' });
      ctx.dialog.close();
    },
    cancelEdit: () => quick.cancelQuick(),
    confirmEdit: () => quick.confirmQuick(),
    editMinus: () => quick.stepQuick(-1),
    editPlus: () => quick.stepQuick(1),
    knob: () => {
      if (quick.edit.state.kind !== 'idle') quick.confirmQuick();
      else ctx.toast('Selecciona primero un parámetro de la barra inferior.');
    },
    lock: () => ctx.setLocked(!ctx.locked),
    unlock: () => ctx.setLocked(false),
    standby: () => standbyDialog(),
    confirmStandby: async () => {
      await ctx.send({ type: 'enterStandby' });
      ctx.dialog.close();
    },
    startVentilation: async () => {
      await ctx.send({ type: 'startVentilation' });
      ctx.dialog.close();
    },
    powerInfo: () => ctx.dialog.open('power', 'Entorno de simulación', powerHTML(), '', 'compact'),
    patient: () => ctx.dialog.open('patient', 'Paciente virtual · adulto', patientHTML(), CLOSE_BTN, 'compact'),
    resetPatient: () => instructor.resetPatient(),
    undoEvent: () => instructor.undoEvent(),
    loopReference: () => plots.saveLoopReference(),
    // Ayudas sobre las curvas, todas juntas: el botón muestra su estado; no hace falta un aviso aparte.
    waveAids: () => {
      const on = !plots.waveAids;
      plots.setWaveAids(on);
      if (!ctx.fixtureId) savePrefs({ waveGuides: on, waveAnnotations: on });
      ctx.updateUI();
    },
    clearLoop: () => plots.clearLoopReference(),
    waveReference: () => {
      if (plots.waveRefAt !== null) plots.clearWaveReference();
      else plots.saveWaveReference();
    },
    exam: () => ctx.setExamMode(!ctx.examMode),
    examSubmit: () => metrics.submitEstimate(),
    tools: () => ctx.dialog.open('tools', 'Mecánica y procedimientos', toolsHTML()),
    mechanics: () => metrics.mechanics(),
    session: () => {
      ctx.dialog.open(
        'session',
        'Sesión y archivos',
        sessionHTML(ctx.scenario.name, ctx.simS(), ENGINE_VERSION, ctx.profile.profileVersion),
        CLOSE_BTN,
        'wide',
      );
    },
    resetPrefs: () => {
      resetViewPrefs();
      ctx.dialog.close();
      ctx.toast('Preferencias de vista restablecidas: se aplican al recargar');
    },
    exportSession: () => exportaciones.exportSession(),
    importSession: () => $('#session-input').click(),
    csv: () => exportaciones.exportCSV(false),
    signalCSV: () => exportaciones.exportCSV(true),
    snapshot: () => exportaciones.snapshot(),
    exportDebrief: () => {
      if (ctx.frame) downloadBlob(textBlob(debriefText(debriefInput(), ctx.frame, ctx.profile.rules)), `Ventila_practica_${stamp()}.txt`);
    },
    help: () => openHelp('start'),
    model: () => openHelp('model'),
    closeDialog: () => ctx.dialog.close(),
  };
  async function action(a: string): Promise<void> {
    if (!isCommandId(a)) {
      ctx.toast('Acción no disponible en esta versión.', true);
      return;
    }
    await handlers[a]();
  }

  function bind(): void {
    const viewDialog = $<HTMLDialogElement>('#wave-options');
    const viewButton = $('#wave-options-button');
    viewButton.addEventListener('click', () => {
      viewDialog.showModal();
      viewButton.setAttribute('aria-expanded', 'true');
      viewDialog.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
    });
    viewDialog.addEventListener('close', () => {
      viewButton.setAttribute('aria-expanded', 'false');
      viewButton.focus();
    });
    $('#view-options-close').addEventListener('click', () => viewDialog.close());
    const viewTabs = [...viewDialog.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const selectViewTab = (tab: HTMLButtonElement): void => {
      const selectedTab = viewTabs.find((item) => item.getAttribute('aria-selected') === 'true');
      if (selectedTab !== tab) viewDialog.querySelector<HTMLElement>('.view-settings-body')!.scrollTop = 0;
      for (const item of viewTabs) {
        const selected = item === tab;
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = selected ? 0 : -1;
        $('#' + item.getAttribute('aria-controls')).hidden = !selected;
      }
      tab.focus();
    };
    for (const [index, tab] of viewTabs.entries()) {
      tab.addEventListener('click', () => selectViewTab(tab));
      tab.addEventListener('keydown', (e) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const next =
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? viewTabs.length - 1
              : (index + (e.key === 'ArrowLeft' ? -1 : 1) + viewTabs.length) % viewTabs.length;
        selectViewTab(viewTabs[next]!);
      });
    }
    const morePopover = { button: $<HTMLButtonElement>('#more-button'), panel: $('#more-menu') };
    const popovers = [morePopover];
    const setPopoverOpen = (popover: (typeof popovers)[number], open: boolean, returnFocus = false): void => {
      popover.panel.hidden = !open;
      popover.button.setAttribute('aria-expanded', String(open));
      if (returnFocus) popover.button.focus();
    };
    for (const popover of popovers) {
      popover.button.addEventListener('click', () => {
        const open = popover.panel.hidden;
        for (const other of popovers) setPopoverOpen(other, false);
        if (open) {
          setPopoverOpen(popover, true);
          popover.panel.querySelector<HTMLElement>('button, input')?.focus();
        }
      });
    }
    const speedOptions = $('#speed-options');
    speedOptions.addEventListener('click', (e) => {
      const option = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-speed]');
      if (!option) return;
      ctx.setSpeed(Number(option.dataset.speed));
      if (!ctx.fixtureId) savePrefs({ speed: Number(option.dataset.speed) });
    });
    speedOptions.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      const options = [...speedOptions.querySelectorAll<HTMLButtonElement>('[data-speed]:not(:disabled)')];
      const current = options.indexOf(document.activeElement as HTMLButtonElement);
      const index =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? options.length - 1
            : (current + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + options.length) % options.length;
      const next = options[index];
      if (!next) return;
      e.preventDefault();
      next.focus();
      next.click();
    });
    // Menú «…»: flechas, Inicio y Fin recorren sus opciones, como pide role="menu".
    morePopover.panel.addEventListener('keydown', (e) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      const items = [...morePopover.panel.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]')].filter(
        (b) => !b.hidden && !b.disabled,
      );
      if (!items.length) return;
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const up = e.key === 'ArrowUp';
      const index =
        e.key === 'Home'
          ? 0
          : e.key === 'End' || (up && current < 0)
            ? items.length - 1
            : (current + (up ? -1 : 1) + items.length) % items.length;
      e.preventDefault();
      items[index]!.focus();
    });
    morePopover.panel.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[role="menuitem"], [role="menuitemcheckbox"]')) setPopoverOpen(morePopover, false, true);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = popovers.find((popover) => !popover.panel.hidden);
      if (!open) return;
      e.preventDefault();
      setPopoverOpen(open, false, true);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Home' && e.key !== 'End') return;
      const group = (e.target as HTMLElement).closest<HTMLElement>('.inline-segment');
      if (!group) return;
      const choices = [...group.querySelectorAll<HTMLInputElement>('input[type="radio"]:not(:disabled)')];
      const choice = e.key === 'Home' ? choices[0] : choices[choices.length - 1];
      if (!choice) return;
      e.preventDefault();
      choice.focus();
      choice.click();
    });
    document.addEventListener('click', (e) => {
      const target = e.target as Node;
      for (const popover of popovers) {
        if (!popover.panel.hidden && !popover.panel.contains(target) && !popover.button.contains(target)) setPopoverOpen(popover, false);
      }
    });
    document.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>(
        '[data-action],[data-view],[data-instructor],[data-setting-quick],[data-profile],[data-event],[data-metric],[data-help-tab],[data-help-target],[data-mode],[data-mode-step],[data-phys-step],[data-limit-step]',
      );
      if (!el) return;
      e.preventDefault();
      if (el.dataset.helpTarget) {
        toggleHelp(el);
        return;
      }
      if (el.dataset.profile) {
        if (!(el as HTMLButtonElement).disabled) void instructor.applyProfile(el.dataset.profile);
        return;
      }
      if (el.dataset.modeStep) {
        modes.stepModeField(el.dataset.modeStep as SettingsKey, el.dataset.direction === '-1' ? -1 : 1);
        return;
      }
      if (el.dataset.physStep) {
        void instructor.stepPhys(el.dataset.physStep, el.dataset.direction === '-1' ? -1 : 1);
        return;
      }
      if (el.dataset.limitStep) {
        alarms.stepLimit(el.dataset.limitStep as keyof AlarmLimits, el.dataset.direction === '-1' ? -1 : 1);
        return;
      }
      if (ctx.locked && el.closest('#monitor') && !['mute', 'alarms', 'unlock', 'closeHold'].includes(el.dataset.action ?? '')) {
        ctx.toast('Mandos protegidos.');
        return;
      }
      if (el.dataset.action) {
        void action(el.dataset.action).catch((err: Error) => ctx.notice(err.message));
        return;
      }
      if (el.dataset.view) ctx.switchView(el.dataset.view);
      if (el.dataset.instructor) instructor.switchInstructor(el.dataset.instructor);
      if (el.dataset.event) void instructor.fault(el.dataset.event);
      if (el.dataset.settingQuick) quick.openQuick(el.dataset.settingQuick as SettingsKey, el);
      if (el.dataset.mode && !(el as HTMLButtonElement).disabled) modes.selectMode(el.dataset.mode as VentMode);
      if (el.dataset.metric) metrics.metricClick(el.dataset.metric);
      if (el.dataset.helpTab) openHelp(el.dataset.helpTab);
    });
    document.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id === 'quick-value') quick.typedQuick(el.value);
      if (el.id === 'quick-range') quick.slidQuick(Number(el.value));
      if (el.dataset.physRange) instructor.physRangeInput(el);
      if (el.dataset.modeRange) modes.slideModeField(el);
      if (el.dataset.modeField) modes.readModeField(el);
      if (el.dataset.limit) alarms.readLimits();
      if (el.id === 'history-slider') plots.slideHistory(Number(el.value));
      if (el.id === 'cursor-slider') plots.slideCursor(Number(el.value), 'A');
      if (el.id === 'cursor-b-slider') plots.slideCursor(Number(el.value), 'B');
    });
    document.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement | HTMLSelectElement;
      if (el instanceof HTMLInputElement && el.id === 'variable-descriptions') {
        $('#variable-legend').hidden = !el.checked;
        if (!ctx.fixtureId) savePrefs({ variableDescriptions: el.checked });
      }
      if (el instanceof HTMLInputElement && el.id === 'pes-pl-curve') {
        plots.setPesPl(el.checked);
        if (!ctx.fixtureId) savePrefs({ pesPlCurve: el.checked });
      }
      if ((el as HTMLInputElement).dataset.physRange || (el as HTMLInputElement).dataset.physNumber) instructor.physChange(el);
      if (el.dataset.physPreset) instructor.presetChange(el as HTMLSelectElement);
      if (el.id === 'scenario-topic') {
        for (const group of document.querySelectorAll<HTMLElement>('[data-scenario-topic]'))
          group.hidden = !!el.value && group.dataset.scenarioTopic !== el.value;
        $('#scenario-all .scenario-reference').hidden = !!el.value;
      }
      if (el instanceof HTMLInputElement && el.type === 'radio' && el.name) {
        const value = segmentedValue(el.name);
        if (value !== null && el.name === 'numeric-density' && (value === '6' || value === '13')) {
          ctx.setTileDensity(Number(value) as 6 | 13);
          if (!ctx.fixtureId) savePrefs({ tileDensity: Number(value) as 6 | 13 });
        }
        if (value !== null && el.name === 'wave-window') plots.setWaveWindow(Number(value));
        if (value !== null && el.name === 'wave-style') plots.setWaveStyle(value as 'sweep' | 'scroll');
        if (value !== null && el.name === 'wave-scale') plots.setWaveScaleMode(value as 'auto' | 'fixed');
        if (!ctx.fixtureId && value !== null && el.name === 'wave-window') savePrefs({ waveWindow: value as '6' | '12' | '24' });
        if (!ctx.fixtureId && value !== null && el.name === 'wave-style') savePrefs({ waveStyle: value as 'sweep' | 'scroll' });
        if (!ctx.fixtureId && value !== null && el.name === 'wave-scale') savePrefs({ waveScale: value as 'auto' | 'fixed' });
      }
      if ((el as HTMLInputElement).dataset.modeField) modes.readModeField(el as HTMLInputElement);
    });
    $('#session-input').addEventListener('change', async (e) => {
      const input = e.target as HTMLInputElement;
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        ctx.toast('Archivo demasiado grande (máximo 2 MB).', true);
        return;
      }
      const text = await file.text();
      // Antes de esperar la respuesta: el motor manda el primer cuadro de la sesión reproducida justo después de ella, y
      // los objetivos del escenario anterior no deben evaluarse contra él ni un cuadro.
      const previa = ctx.lesson.sessionImported;
      ctx.lesson.setSessionImported(true);
      // Reproducir una sesión larga tarda unos segundos y el motor no atiende nada mientras tanto: se dice.
      ctx.toast('Reproduciendo la sesión…');
      // Sin Worker la reproducción ocupa el hilo de la página: se deja pintar el aviso antes de empezar.
      await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      const r = await ctx.client.importSession(text);
      // Si mientras se reproducía se cargó un escenario (loadScenario devuelve la marca a false), el motor termina en él:
      // ni la sesión ni su aviso siguen en pantalla.
      const vigente = ctx.lesson.sessionImported;
      if (r.ok && vigente) {
        // Sin plots.reset(): la traza ya se reinicia al ver la generación nueva de la sesión importada. Aquí borraba,
        // sin Worker, el cuadro reproducido que ya había llegado, y como la sesión queda en pausa no llegaba otro: las
        // tres curvas quedaban planas (auditoría).
        ctx.clearFixture();
        ctx.dialog.close();
        ctx.toast('Sesión importada y reproducida en pausa. Pulsa Reanudar.');
        // El aviso de una reproducción que puede no ser idéntica (otro motor, ajustes completados) no cabe en un toast de
        // 3 s: queda en su franja mientras la sesión siga cargada, también al reanudar (U-46).
        put('#session-notice', r.warnings?.join(' ') ?? '');
        $('#session-notice').hidden = !r.warnings?.length;
      } else if (!r.ok) {
        // Un archivo rechazado no cambia el mundo: si había una sesión importada, sigue cargada.
        if (vigente) ctx.lesson.setSessionImported(previa);
        ctx.toast(`Rechazada: ${r.errors?.join(' · ')}`, true);
      }
    });
    $('#trim-knob').addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        quick.stepQuick((e as WheelEvent).deltaY < 0 ? 1 : -1);
      },
      { passive: false },
    );
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && ctx.frame && ctx.running && !ctx.fixtureId) {
        ctx.client.visibility(true);
      }
    });
    setInterval(() => {
      const now = performance.now();
      quick.edit.tick(now);
      quick.renderCountdown(now);
    }, 500);
    window.addEventListener('resize', () => {
      if (quick.edit.state.kind !== 'idle') quick.placeQuickEditor();
      if (hold.isOpen) hold.placeHoldPanel();
    });
  }
  return { action, bind };
}
