// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { uiHarness } from '../uiHarness';
import { $, element } from '../../src/ui/dom';
import { createActions } from '../../src/ui/actions';
import { createCaseSpace } from '../../src/ui/caseSpace';
import { createQuickEditor } from '../../src/ui/quickEditor';
import { createHoldPanel } from '../../src/ui/holdPanel';
import { createMetricsView } from '../../src/ui/metricsView';
import { createModeDialog } from '../../src/ui/modeDialog';
import { createAlarmsUi } from '../../src/ui/alarmsUi';
import { createPlotsView } from '../../src/ui/plotsView';
import { createInstructorPanel } from '../../src/ui/instructorPanel';
import { createCommandPalette } from '../../src/ui/commandPalette';
import { bindKeyboard } from '../../src/ui/keyboard';
import { loadPrefs } from '../../src/ui/prefs';
import { PATIENT_PROFILES } from '../../src/ui/patientProfiles';
import { CLINICAL_CASES } from '../../src/scenarios/cases';

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('despacha acciones delegadas, preferencias y atajos sin activarlos al escribir', async () => {
  const { ctx } = uiHarness();
  vi.useFakeTimers();
  const documentListeners: [string, EventListenerOrEventListenerObject][] = [];
  const windowListeners: [string, EventListenerOrEventListenerObject][] = [];
  const onDocument = document.addEventListener.bind(document);
  const onWindow = window.addEventListener.bind(window);
  vi.spyOn(document, 'addEventListener').mockImplementation((type, listener, options) => {
    documentListeners.push([type, listener]);
    onDocument(type, listener, options);
  });
  vi.spyOn(window, 'addEventListener').mockImplementation((type, listener, options) => {
    windowListeners.push([type, listener]);
    onWindow(type, listener, options);
  });
  try {
    const quick = createQuickEditor(ctx);
    const hold = createHoldPanel(ctx, { quick });
    const metrics = createMetricsView(ctx);
    const plots = createPlotsView(ctx, { teacherVisible: () => false });
    const instructor = createInstructorPanel(ctx, { quick, hold, metrics, plots, initialVisible: false });
    const cases = createCaseSpace(ctx, { loadScenario: instructor.loadScenario, switchTab: instructor.switchInstructor });
    const palette = createCommandPalette(() => []);
    const actions = createActions(ctx, {
      quick,
      hold,
      metrics,
      plots,
      instructor,
      cases,
      modes: createModeDialog(ctx, { cancelQuick: quick.cancelQuick }),
      alarms: createAlarmsUi(ctx),
      openPalette: palette.open,
    });
    quick.updateQuick();
    metrics.init();
    instructor.init();
    instructor.updateTeacher();
    cases.init();
    actions.bind();
    bindKeyboard(ctx, { quick, action: actions.action, palette });

    await actions.action('invalid-command');
    expect(ctx.toast).toHaveBeenLastCalledWith('Acción no disponible en esta versión.', true);
    // Elegir caso abre el panel lateral en la pestaña Caso con la lista; el Aula lleva al espacio educativo.
    $('[data-action="scenarios"]').click();
    expect($('#workspace').classList.contains('teacher-hidden')).toBe(false);
    expect($('#instructor-case').classList.contains('active')).toBe(true);
    expect($('#instructor-case').querySelectorAll('[data-case-id]').length).toBeGreaterThan(0);
    await actions.action('classroom');
    expect(ctx.lesson.flags.teaching).toBe(true);
    expect($('#learn-theory').scrollIntoView).toHaveBeenCalled();
    // La meseta anotada lleva al Aula en Presiones aunque el caso abra en otra pestaña.
    await actions.action('classroomPressures');
    expect(ctx.lesson.flags.aulaPestana).toBe('presiones');
    // Desde «Buscar»: los datos del modelo y la hoja de la vista.
    await actions.action('datosModelo');
    expect($('#flyout-model').hidden).toBe(false);
    await actions.action('datosModelo');
    expect($('#flyout-model').hidden).toBe(false);
    await actions.action('vista');
    expect($<HTMLDialogElement>('#wave-options').open).toBe(true);
    $<HTMLDialogElement>('#wave-options').close();

    $('#wave-options-button').click();
    expect($<HTMLDialogElement>('#wave-options').open).toBe(true);
    expect($('#wave-options-button').getAttribute('aria-expanded')).toBe('true');
    // Una hoja sin pestañas: todas las opciones a la vista desde que se abre.
    expect(document.querySelectorAll('#wave-options [role="tab"]')).toHaveLength(0);
    $('#view-options-close').click();
    expect($<HTMLDialogElement>('#wave-options').open).toBe(false);
    const descripciones = $<HTMLInputElement>('#variable-descriptions');
    descripciones.checked = false;
    descripciones.dispatchEvent(new Event('change', { bubbles: true }));
    // Las ayudas sobre las curvas son un botón de la barra que las apaga todas juntas; su estado se ve en el botón.
    const ayudas = $<HTMLButtonElement>('#wave-aids-toggle');
    plots.setWaveAids(true);
    ayudas.click();
    expect(loadPrefs()).toMatchObject({ variableDescriptions: false, waveGuides: false, waveAnnotations: false });
    expect($('#variable-legend').hidden).toBe(true);
    expect(plots.waveAids).toBe(false);
    expect(ayudas.getAttribute('aria-pressed')).toBe('false');
    ctx.fixtureId = 'P1';
    ayudas.click();
    expect(plots.waveAids).toBe(true);
    expect(loadPrefs().waveGuides).toBe(false);
    ctx.fixtureId = null;

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));
    expect(ctx.toggleFreeze).toHaveBeenCalledOnce();
    const input = $<HTMLInputElement>('#palette-input');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));
    expect(ctx.toggleFreeze).toHaveBeenCalledOnce();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
    expect(palette.isOpen).toBe(true);
    palette.close();

    await actions.action('lock');
    $('[data-setting-quick="peep"]').click();
    expect(quick.edit.state.kind).toBe('idle');
    expect(ctx.toast).toHaveBeenLastCalledWith('Mandos protegidos.');
    await actions.action('unlock');
    $('[data-setting-quick="peep"]').click();
    expect(quick.edit.state.kind).not.toBe('idle');
    await actions.action('editPlus');
    await actions.action('confirmEdit');
    expect(ctx.send).toHaveBeenCalledWith({ type: 'confirmSettings', changes: { peep: 6 } });
    await actions.action('manual');
    expect(ctx.send).toHaveBeenLastCalledWith({ type: 'manualBreath' });
    await actions.action('mute');
    expect(ctx.send).toHaveBeenLastCalledWith({ type: 'audioPause' });
    await actions.action('startOxygen');
    expect(ctx.send).toHaveBeenLastCalledWith({ type: 'increaseO2Start' });
    await actions.action('stopOxygen');
    expect(ctx.send).toHaveBeenLastCalledWith({ type: 'increaseO2Stop' });
    await actions.action('exam');
    expect(ctx.setExamMode).toHaveBeenLastCalledWith(true);
    for (const command of ['menu', 'session', 'patient', 'tools', 'help', 'model', 'standby', 'oxygen', 'powerInfo']) {
      await actions.action(command);
      expect($<HTMLDialogElement>('#app-dialog').open).toBe(true);
      expect($('#dialog-content').childElementCount).toBeGreaterThan(0);
      await actions.action('closeDialog');
    }

    await instructor.fault('obstruction');
    expect(ctx.send).toHaveBeenLastCalledWith({ type: 'setPatient', params: { rInsp: 400 } }, 'instructor');
    await instructor.undoEvent();
    expect(ctx.send).toHaveBeenLastCalledWith({ type: 'setPatient', params: { rInsp: ctx.frame!.truth.patient.rInsp } }, 'instructor');
    await instructor.applyProfile('stiff');
    expect(ctx.send).toHaveBeenCalledWith(expect.objectContaining({ type: 'setPatient', replace: true }), 'instructor');
    const compliance = $<HTMLInputElement>('[data-phys-number="compliance"]');
    compliance.value = '';
    await instructor.physChange(compliance);
    expect(compliance.getAttribute('aria-invalid')).toBe('true');
    compliance.value = '50';
    await instructor.physChange(compliance);
    expect(ctx.send).toHaveBeenLastCalledWith({ type: 'setPatient', params: { crs: 0.05 } }, 'instructor');
  } finally {
    for (const [type, listener] of documentListeners) document.removeEventListener(type, listener);
    for (const [type, listener] of windowListeners) window.removeEventListener(type, listener);
  }
});

it('PRF-01 · «Esfuerzo normal» baja la FR de A/C para llevar el ritmo, se deshace con el perfil y no toca un caso', async () => {
  const { ctx } = uiHarness();
  const quick = createQuickEditor(ctx);
  const hold = createHoldPanel(ctx, { quick });
  const metrics = createMetricsView(ctx);
  const plots = createPlotsView(ctx, { teacherVisible: () => false });
  const instructor = createInstructorPanel(ctx, { quick, hold, metrics, plots, initialVisible: false });
  expect(ctx.frame!.settings.rr).toBe(15);

  await instructor.applyProfile('spontaneous');
  expect(ctx.send).toHaveBeenLastCalledWith({ type: 'confirmSettings', changes: { rr: 12 } }, 'instructor');
  expect(ctx.toast).toHaveBeenLastCalledWith(expect.stringContaining('FR de A/C 15 → 12/min'));
  await instructor.undoEvent();
  expect(ctx.send).toHaveBeenLastCalledWith({ type: 'confirmSettings', changes: { rr: 15 } }, 'instructor');

  // Los demás perfiles no tocan el ventilador.
  vi.mocked(ctx.send).mockClear();
  await instructor.applyProfile('weak');
  expect(vi.mocked(ctx.send).mock.calls.some(([cmd]) => cmd.type === 'confirmSettings')).toBe(false);
  expect(ctx.toast).toHaveBeenLastCalledWith('Perfil aplicado: Esfuerzo inefectivo. La programación del ventilador no cambia.');

  // En un caso la FR es del alumno: el perfil cambia el paciente y nada más.
  ctx.scenario = structuredClone(CLINICAL_CASES[0]!);
  vi.mocked(ctx.send).mockClear();
  await instructor.applyProfile('spontaneous');
  expect(vi.mocked(ctx.send).mock.calls.some(([cmd]) => cmd.type === 'confirmSettings')).toBe(false);
  expect(ctx.toast).toHaveBeenLastCalledWith('Perfil aplicado: Esfuerzo normal. La programación del ventilador no cambia.');
});

it('la paleta conserva texto literal, búsqueda, foco, selección y cancelación', () => {
  uiHarness();
  const run = vi.fn();
  const hostile = '<img src=x onerror="alert(1)"> & \' " >';
  const palette = createCommandPalette(() => [
    { id: 'literal', group: 'Acciones', label: hostile, shortcut: 'F', run },
    { id: 'next', group: 'Vistas', label: 'Presiones', run },
  ]);
  const origin = element('button', '', 'Origen');
  document.body.append(origin);
  origin.focus();
  palette.open();
  const input = $<HTMLInputElement>('#palette-input');
  expect($('#palette-list').textContent).toContain(hostile);
  expect($('#palette-list').querySelector('img')).toBeNull();
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
  expect(input.getAttribute('aria-activedescendant')).toBe('palette-opt-1');
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  expect(run).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(origin);
  palette.open();
  input.value = 'no existe';
  input.dispatchEvent(new Event('input'));
  expect($('#palette-list').textContent).toBe('Sin resultados');
  expect(input.hasAttribute('aria-activedescendant')).toBe(false);
  $('#command-palette').dispatchEvent(new Event('cancel', { cancelable: true }));
  expect(palette.isOpen).toBe(false);
});

it('los perfiles mantienen sus etiquetas como texto y sus botones conservan ARIA', () => {
  const { ctx } = uiHarness();
  const profile = PATIENT_PROFILES[0]!;
  const original = profile.label;
  profile.label = '<img src=x> & " perfil';
  try {
    const quick = createQuickEditor(ctx);
    const hold = createHoldPanel(ctx, { quick });
    const metrics = createMetricsView(ctx);
    const plots = createPlotsView(ctx, { teacherVisible: () => false });
    const instructor = createInstructorPanel(ctx, { quick, hold, metrics, plots, initialVisible: false });
    instructor.init();
    expect($('#patient-profiles b').textContent).toBe(profile.label);
    expect($('#patient-profiles').querySelector('img')).toBeNull();
    expect($('#patient-profiles button').getAttribute('aria-pressed')).toBe('false');
    // Los eventos súbitos ya no tienen botones en el panel.
    expect(document.querySelector('#fault-grid')).toBeNull();
    // Mecánica avanzada en pestañas: un grupo a la vista, los demás ocultos.
    expect([...document.querySelectorAll('#advanced-tabs [data-group]')].map((t) => t.textContent)).toEqual([
      'Esfuerzo',
      'Vía aérea',
      'Pulmón',
      'Circulación',
      'Circuito',
    ]);
    expect(document.querySelectorAll('#patient-extra-controls [data-group]:not([hidden])')).toHaveLength(1);
  } finally {
    profile.label = original;
  }
});

it('EDI-01 · un valor cambiado sin confirmar no se pierde en silencio al pasar a otra tecla, a Modo o a un bloqueo', () => {
  const { ctx } = uiHarness();
  const quick = createQuickEditor(ctx);
  const hold = createHoldPanel(ctx, { quick });
  quick.updateQuick();
  quick.openQuick('vt');
  quick.openQuick('rr');
  expect(ctx.toast).not.toHaveBeenCalled(); // sin cambio no hay nada que avisar
  quick.typedQuick('20');
  quick.openQuick('vt');
  expect(ctx.toast).toHaveBeenLastCalledWith('Frecuencia sin confirmar: sigue en 15 /min', true);
  quick.typedQuick('600');
  hold.openHold('inspHold');
  expect(ctx.toast).toHaveBeenLastCalledWith('Volumen corriente sin confirmar: sigue en 500 mL', true);
  quick.openQuick('peep');
  quick.typedQuick('8');
  quick.descartarQuick();
  expect(ctx.toast).toHaveBeenLastCalledWith('PEEP sin confirmar: sigue en 5 cmH₂O', true);
  // Cancelar es una decisión: no se avisa. Y nada de esto confirma por su cuenta.
  vi.mocked(ctx.toast).mockClear();
  quick.openQuick('peep');
  quick.typedQuick('8');
  quick.cancelQuick();
  expect(ctx.toast).not.toHaveBeenCalled();
  expect(ctx.send).not.toHaveBeenCalled();
});

it('EDI-02 · la I:E también se escribe: «4», «1:4» y «2:1» valen; lo que no está en la lista se explica', () => {
  const { ctx } = uiHarness();
  const quick = createQuickEditor(ctx);
  quick.updateQuick();
  quick.openQuick('ie');
  expect($<HTMLInputElement>('#quick-value').readOnly).toBe(false);
  const borrador = (texto: string): number | 'off' => {
    quick.typedQuick(texto);
    const e = quick.edit.state;
    return e.kind === 'idle' ? 'off' : e.draftDisplay;
  };
  expect(borrador('4')).toBeCloseTo(1 / 4, 6);
  expect(borrador('1:1,5')).toBeCloseTo(1 / 1.5, 6);
  expect(borrador('2:1')).toBeCloseTo(2, 6);
  borrador('1:12');
  expect($('#quick-validation').textContent).toBe('1:12 no es un valor admitido; el más cercano es 1:9.');
  // Escribir el valor en uso no cuenta como cambio.
  borrador('1:3');
  expect(quick.edit.preview().changed).toBe(false);
  // «/» vale por «:», y el teclado del teléfono trae los dos sólo si no es el decimal.
  expect(borrador('1/4')).toBeCloseTo(1 / 4, 6);
  expect($<HTMLInputElement>('#quick-value').inputMode).toBe('text');
  quick.openQuick('vt');
  expect($<HTMLInputElement>('#quick-value').inputMode).toBe('decimal');
});

it('EDI-03 · con un valor no admitido, Enter no hace nada: queda lo escrito y el motivo, sin aviso ni «NaN»', () => {
  const { ctx } = uiHarness();
  const quick = createQuickEditor(ctx);
  quick.updateQuick();
  const campo = $<HTMLInputElement>('#quick-value');
  const enter = (texto: string): string => {
    campo.value = texto;
    quick.typedQuick(texto);
    quick.confirmQuick();
    expect(campo.value).toBe(texto);
    expect($('#quick-editor').hidden).toBe(false);
    return $('#quick-validation').textContent;
  };
  quick.openQuick('ie');
  for (const texto of ['', 'abc', '1:', '1:0', '0:4', '-4', '1:2:3', 'I:E 1:4', `1:${'9'.repeat(400)}`])
    expect(enter(texto), texto).toBe('Escribe, por ejemplo, 1:2.');
  expect(enter('1:12')).toBe('1:12 no es un valor admitido; el más cercano es 1:9.');
  enter('');
  quick.stepQuick(-1);
  expect(campo.value).toBe('1:3.1'); // el vecino del valor en uso, 1:3
  quick.openQuick('vt');
  vi.mocked(ctx.toast).mockClear(); // el de la I:E, que se quedó sin confirmar
  expect(enter('')).toBe('Escribe un valor.');
  expect(enter('5000')).toBe('5000 no es un valor admitido; el más cercano es 2000 mL.');
  expect(ctx.toast).not.toHaveBeenCalled();
  expect(ctx.send).not.toHaveBeenCalled();
});

it('BLO-01 · el botón del bloqueo dice «Cancelar» en cola y en curso; qué cancela va en su nombre accesible', () => {
  const { ctx, sim } = uiHarness();
  const hold = createHoldPanel(ctx, { quick: createQuickEditor(ctx) });
  const boton = $<HTMLButtonElement>('#hold-cancel');
  const visto = (): (string | null)[] => {
    ctx.frame = sim.frame();
    hold.updateHold();
    return [boton.textContent.trim(), boton.getAttribute('aria-label')];
  };
  while (sim.simTimeMs < 8_000) sim.step();
  sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 3 });
  hold.openHold('inspHold');
  expect(visto()).toEqual(['Cancelar', 'Cancelar solicitud']);
  for (let i = 0; i < 10_000 && sim.frame().procedure.hold?.phase !== 'running'; i++) sim.step();
  expect(visto()).toEqual(['Cancelar', 'Cancelar bloqueo']);
  expect(boton.hidden).toBe(false);
});

/** Banda de alarmas con el mensaje del motor que trae velocidad y motivo de la pausa. */
function banda(): { ctx: ReturnType<typeof uiHarness>['ctx']; sim: ReturnType<typeof uiHarness>['sim']; detalle: (m: object) => string } {
  const { ctx, sim } = uiHarness();
  const oyente = vi.spyOn(ctx.client, 'onFrame');
  const alarms = createAlarmsUi(ctx);
  const detalle = (m: object): string => {
    ctx.frame = sim.frame();
    oyente.mock.calls[0]![0]({ speed: 1, pauseReason: null, ...m } as Parameters<(typeof oyente.mock.calls)[0][0]>[0]);
    alarms.updateAlarm();
    return $('#alarm-detail').textContent;
  };
  return { ctx, sim, detalle };
}

it('BAN-01 · la banda dice a qué velocidad va la simulación y si está parada', () => {
  const { ctx, sim, detalle } = banda();
  expect(detalle({ speed: 1 })).toBe('Audio apagado · Simulación');
  expect(detalle({ speed: 2 })).toBe('Audio apagado · Simulación a 2×');
  expect(detalle({ speed: 0.25 })).toBe('Audio apagado · Simulación a 0,25×');
  ctx.running = false;
  expect(detalle({ speed: 2, pauseReason: 'usuario' })).toBe('En pausa');
  expect(detalle({ speed: 2, pauseReason: 'segundo plano' })).toBe('En pausa · pestaña oculta');
  // Con alarma, sin perder la cuenta de activas.
  while (sim.simTimeMs < 12_000) sim.step();
  sim.command({ type: 'setAlarmLimits', changes: { vteLow: 0.6 } });
  for (let i = 0; i < 4 * 1500 && !sim.alarms.get('vteLow')!.conditionActive; i++) sim.step();
  expect(detalle({ speed: 2, pauseReason: 'usuario' })).toBe('En pausa · 1 activa');
  ctx.running = true;
  expect(detalle({ speed: 2 })).toBe('1 activa · audio apagado · simulación a 2×');
  // La fotografía de referencia no tiene reloj.
  ctx.running = false;
  ctx.fixtureId = 'P1';
  expect(detalle({ speed: 2 })).not.toContain('En pausa');
});

it('BAN-02 · la ventana de alarmas las ordena por prioridad, no por llegada', () => {
  const { ctx, sim } = uiHarness();
  const alarms = createAlarmsUi(ctx);
  const base = structuredClone(sim.frame().alarms[0]!);
  const activa = (message: string, priority: 'high' | 'medium' | 'informational'): typeof base => ({
    ...base,
    message,
    priority,
    conditionActive: true,
    filteredBy: null,
  });
  ctx.frame = { ...sim.frame(), alarms: [activa('Aviso', 'informational'), activa('Media', 'medium'), activa('Alta', 'high')] };
  alarms.alarms();
  expect([...document.querySelectorAll('#live-alarms b')].map((b) => b.textContent)).toEqual(['Alta', 'Media', 'Aviso']);
});

it('APR-01 · en móvil, ir al espacio educativo cierra el panel de bloqueo, que es fijo y taparía el texto', async () => {
  const { ctx } = uiHarness();
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: vi.fn() }));
  const quick = createQuickEditor(ctx);
  const hold = createHoldPanel(ctx, { quick });
  const metrics = createMetricsView(ctx);
  const plots = createPlotsView(ctx, { teacherVisible: () => false });
  const instructor = createInstructorPanel(ctx, { quick, hold, metrics, plots, initialVisible: false });
  const cases = createCaseSpace(ctx, { loadScenario: instructor.loadScenario, switchTab: instructor.switchInstructor });
  const modes = createModeDialog(ctx, { cancelQuick: quick.cancelQuick });
  const alarms = createAlarmsUi(ctx);
  const actions = createActions(ctx, { quick, hold, metrics, plots, instructor, cases, modes, alarms, openPalette: vi.fn() });
  cases.init();
  hold.openHold('inspHold');
  expect(hold.isOpen).toBe(true);
  await actions.action('classroom');
  expect(hold.isOpen).toBe(false);
});
