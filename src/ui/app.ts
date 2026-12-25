/**
 * Punto de composición de la interfaz de Ventila Lab sobre el motor determinista de este proyecto.
 * Estructura de interacción derivada de «R860 Lab» v1.1 (src/app.js, MIT 2026) y reescrita en TypeScript:
 * la UI sólo envía comandos tipados; los borradores viven en EditController; requestAnimationFrame sólo dibuja.
 * Aquí viven el estado de sesión (cuadro, marcha, escenario, fixture, bloqueo) y el arranque del motor; cada rasgo
 * (editor rápido, bloqueos, modos, alarmas, curvas, panel docente…) es un módulo `createX(ctx)` con su propio estado.
 */
import { EngineClient } from '../app/engineClient';
import type { Discontinuity } from '../app/protocol';
import type { Command } from '../domain/commands';
import type { EngineFrame, SimulatorInit } from '../engine/simulator';
import { ENGINE_VERSION } from '../engine/version';
import { frameFromFixture, PHOTO_FIXTURES } from '../fixtures/photoFixtures';
import type { ProfileSpec } from '../domain/profile';
import { defaultInit } from '../profiles';
import { findScenario, SCENARIOS, type Scenario } from '../scenarios';
import { createActions } from './actions';
import { createCaseSpace } from './caseSpace';
import { createAlarmsUi } from './alarmsUi';
import { createCommandPalette, type PaletteCommand } from './commandPalette';
import { EN_EL_EQUIPO, PALETTE_COMMANDS, shortcutLabel, VIEW_KEYWORDS, VIEW_LABELS } from './commands';
import type { Actor, AppContext, CommandResult, FixtureId } from './context';
import { createDialogHost } from './dialogHost';
import { $, icon, put } from './dom';
import { clock, wallDate } from './format';
import { fillStaticHelp } from './helpPanels';
import { createHoldPanel } from './holdPanel';
import { learnerText } from './humanize';
import { createInstructorPanel } from './instructorPanel';
import { bindKeyboard } from './keyboard';
import { isMobile } from './labels';
import { createLessonTracker } from './lessonTracker';
import { createMetricsView } from './metricsView';
import { createModeDialog } from './modeDialog';
import { createPlotsView } from './plotsView';
import { createQuickEditor } from './quickEditor';
import { createViews, VIEWS } from './views';
import { welcomeHTML } from './dialogs';
import { esPantalla, loadPrefs, savePrefs } from './prefs';
import { pesPlAlAbrir } from './caseEvaluation';
import { PATIENT_PROFILES, profileHint } from './patientProfiles';
import { setSegmentedValue } from './segmented';

const PHASE_TEXT: Record<string, string> = {
  inspFlow: 'Inspiración',
  inspLimited: 'Inspiración · Plimit',
  inspPause: 'Pausa inspiratoria',
  inspPressure: 'Inspiración · presión',
  inspSupport: 'Inspiración · soporte',
  exp: 'Espiración',
  holdInsp: 'Bloqueo inspiratorio',
  holdExp: 'Bloqueo espiratorio',
  standby: 'En espera',
};
/**
 * Motivo de pausa en la línea de estado del monitor, que mide 196 px: «SIMULACIÓN PAUSADA · pausa automática» repetía
 * «pausa» y se cortaba. La frase completa sigue en el nombre accesible y el título del botón Reanudar.
 */
const PAUSE_REASON_SHORT: Record<string, string> = {
  usuario: '',
  'sesión reiniciada tras el fallo del motor; el avance se perdió': 'motor reiniciado',
  'pausa automática': 'automática',
  'segundo plano': 'pestaña oculta',
  'sesión importada (reproducida); pulse Reanudar': 'sesión importada',
  'fixture visual': 'foto de referencia',
};
/** Plazo para recibir el primer cuadro del motor antes de avisar (ms). */
const FIRST_FRAME_TIMEOUT_MS = 5000;

export interface AppOptions {
  params: URLSearchParams;
  /**
   * Perfil del equipo que se simula. Lo elige quien monta la página, no un módulo de interfaz: así la interfaz depende
   * del contrato `ProfileSpec` y no de un equipo concreto, que es lo que hace posible un perfil pediátrico o de otro
   * ventilador sin tocarla. Antes `app.ts` importaba `REFERENCE_PROFILE` directamente y era la única referencia al perfil
   * concreto fuera de `src/profiles` — deuda registrada como U-45.
   */
  profile: ProfileSpec;
}

export function startApp(opts: AppOptions): void {
  // Si la red de arranque de index.html avisó antes de tiempo (una carga muy lenta), la app sí llegó: se retira aquí,
  // al empezar, para no ocultar después un aviso legítimo del montaje (sin Worker, parámetros ignorados).
  const avisoArranque = document.getElementById('engine-banner');
  if (avisoArranque?.dataset.arranque) {
    delete avisoArranque.dataset.arranque;
    avisoArranque.hidden = true;
  }
  const params = opts.params;
  const prefs = params.has('fixture') ? null : loadPrefs();
  const client = new EngineClient({ forceInline: params.get('inline') === '1' });
  const profile = opts.profile;
  // ---------- estado de sesión ----------
  let frame: EngineFrame | null = null;
  let running = true,
    speed = 1,
    pauseReason: string | null = null,
    discontinuities: Discontinuity[] = [],
    generation = -1;
  let locked = false;
  /** Modo examen: las mediciones muestran «?» hasta que el alumno escribe su estimación. */
  let examMode = false;
  /** La elegida; sin elegir, seis casillas en el teléfono (trece empujaban los ajustes fuera de la pantalla) y trece en el resto. */
  let tileDensity: 6 | 13 | null = prefs?.tileDensity ?? null;
  // Los identificadores van en mayúsculas («CC-03»): un enlace del docente escrito «cc-03» abre el mismo caso.
  const scenarioParam = params.get('scenario')?.trim().toUpperCase() ?? null;
  let scenario: Scenario = findScenario(scenarioParam ?? prefs?.lastScenario ?? 'SC-01') ?? (SCENARIOS[0] as Scenario);
  let fixtureId: FixtureId | null = null;

  // ---------- utilidades ----------
  function toast(message: string, warn = false): void {
    const e = document.createElement('div');
    e.className = 'toast' + (warn ? ' warn' : '');
    e.textContent = learnerText(message);
    const stack = $('#toast-stack');
    stack.append(e);
    // Tres a la vez: el aviso de un objetivo llega en el mismo cuadro que el resultado del bloqueo que lo cumplió, y no
    // debe expulsarlo de la pantalla.
    while (stack.children.length > 3) stack.firstElementChild?.remove();
    setTimeout(() => e.remove(), 3200);
  }
  function notice(message: string): void {
    put('#global-notice', message);
    $('#global-notice').hidden = false;
  }
  /** Aviso persistente sobre el estado del motor (sin Worker o sin arrancar). */
  function engineBanner(message: string | null): void {
    const b = $('#engine-banner');
    b.hidden = !message;
    put(b, message ?? '');
  }
  function versionTag(): void {
    const how = client.mode === 'worker' ? 'Worker' : client.degradedReason ? 'en página (sin Worker)' : 'en página';
    put('#version-tag', `v${ENGINE_VERSION} · Offline · ${how}`);
  }
  async function send(cmd: Command, actor: Actor = 'learner'): Promise<CommandResult> {
    const r = await client.command(cmd, actor);
    if (!r.accepted) toast(r.reason ?? 'No se pudo aplicar.', true);
    return r;
  }
  function setLocked(on: boolean): void {
    locked = on;
    $('#lock-overlay').hidden = !on;
    $('#lock-key').setAttribute('aria-pressed', String(on));
    if (on) quick.descartarQuick(); // antes de bloquear, que cancela el borrador sin decirlo
    quick.edit.setLocked(on);
  }

  // ---------- contexto y rasgos (los accesores se resuelven en uso, nunca durante la construcción) ----------
  const ctx: AppContext = {
    client,
    profile,
    editTimeoutMs: params.get('editTimeout') ? Number(params.get('editTimeout')) : profile.editTimeoutMs,
    get frame() {
      return frame;
    },
    get running() {
      return running;
    },
    get fixtureId() {
      return fixtureId;
    },
    get scenario() {
      return scenario;
    },
    setScenario(sc) {
      scenario = sc;
      ctx.clearFixture();
    },
    clearFixture() {
      const salia = fixtureId !== null;
      fixtureId = null;
      if (salia) views.aplicarPantalla(); // la fotografía se ve siempre en la pantalla completa del equipo
    },
    setSpeed(s) {
      speed = s;
      client.setSpeed(speed);
      ponerVelocidad(speed);
    },
    simS: () => (frame?.simTimeMs ?? 0) / 1000,
    send,
    toast,
    notice,
    get dialog() {
      return dialog;
    },
    get lesson() {
      return lesson;
    },
    get view() {
      return views.view;
    },
    switchView: (v) => {
      // Los Fundamentos ya no son una vista del equipo: viven en el espacio educativo, bajo el ventilador.
      if (v === 'teaching') cases.scrollTo('theory');
      else views.switchView(v);
    },
    get curvasGrandes() {
      return views.curvasGrandes;
    },
    setPantalla: (p) => views.setPantalla(p),
    get frozen() {
      return plots.frozen;
    },
    toggleFreeze: () => plots.toggleFreeze(),
    get tileDensity() {
      return tileDensity ?? (isMobile() ? 6 : 13);
    },
    setTileDensity(d) {
      tileDensity = d ?? tileDensity;
      const grid = $('#numeric-grid');
      grid.classList.toggle('six', ctx.tileDensity === 6);
      setSegmentedValue('numeric-density', String(ctx.tileDensity));
      // La casilla con tabindex 0 puede quedar oculta: la entrada de Tab pasa a la primera visible.
      const visibles = [...grid.querySelectorAll<HTMLElement>('[data-metric]')].filter((x) => x.offsetParent !== null);
      if (visibles.length && !visibles.some((x) => x.tabIndex === 0)) {
        for (const x of grid.querySelectorAll<HTMLElement>('[data-metric]')) x.tabIndex = -1;
        (visibles[0] as HTMLElement).tabIndex = 0;
      }
    },
    get locked() {
      return locked;
    },
    setLocked,
    get examMode() {
      return examMode;
    },
    setExamMode(on: boolean) {
      examMode = on;
      $('#monitor').classList.toggle('exam-on', on);
      const boton = $<HTMLButtonElement>('#exam-toggle');
      boton.classList.toggle('active', on);
      boton.setAttribute('aria-checked', String(on));
      toast(on ? 'Modo examen: las mediciones se ocultan hasta que las estimas.' : 'Modo examen desactivado.');
      updateUI();
    },
    examMasked(key) {
      return examMode && !metrics.examEstimated(key);
    },
    get cifrasAntes() {
      return plots.cifrasAntes;
    },
    clearLock: () => setLocked(false),
    markDirty: () => plots.markDirty(),
    updateUI,
  };
  const dialog = createDialogHost();
  let welcomeOpen = false;
  dialog.onClose(() => {
    if (welcomeOpen) {
      welcomeOpen = false;
      savePrefs({ welcomed: true });
    }
  });
  const lesson = createLessonTracker(ctx);
  // La dirección manda sobre lo guardado (un enlace del docente); si no la entiende, se dice al arrancar el motor.
  const pantallaParam = params.get('pantalla');
  const views = createViews(ctx, esPantalla(pantallaParam) ? pantallaParam : (prefs?.pantalla ?? 'curvas'));
  const quick = createQuickEditor(ctx);
  const hold = createHoldPanel(ctx, { quick });
  const modes = createModeDialog(ctx, { cancelQuick: () => quick.cancelQuick() });
  const alarms = createAlarmsUi(ctx);
  const metrics = createMetricsView(ctx);
  const plots = createPlotsView(ctx, {
    teacherVisible: () => instructor.teacherVisible,
    abrirAulaPresiones: () => void actions.action('classroomPressures'),
  });
  const instructor = createInstructorPanel(ctx, {
    quick,
    hold,
    metrics,
    plots,
    // Desplegado por omisión en escritorio; en móvil, donde es una hoja sobre el equipo, sólo con un caso: sin ella, quien
    // abre su enlace encuentra un ventilador sin enunciado. Una preferencia guardada manda.
    initialVisible: params.has('instructor')
      ? params.get('instructor') !== '0'
      : (prefs?.instructorVisible ?? true) && (!isMobile() || !!scenario.clinical),
  });
  const cases = createCaseSpace(ctx, {
    loadScenario: (id, carga) => instructor.loadScenario(id, carga),
    switchTab: (tab) => instructor.switchInstructor(tab),
    plots,
  });
  let openPalette = (): void => {};
  const actions = createActions(ctx, {
    quick,
    hold,
    modes,
    alarms,
    metrics,
    plots,
    instructor,
    cases,
    openPalette: () => openPalette(),
  });
  /** Desde el Aula, «meseta» y Enter abría el bloqueo por encima del borde de la ventana: no se veía que pasara nada. */
  function verEquipo(): void {
    if ($('#screen-window').getBoundingClientRect().top >= 0) return;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({ top: 0, behavior: quieto ? 'auto' : 'smooth' });
  }
  const palette = createCommandPalette(() => {
    const commands: PaletteCommand[] = [
      ...PALETTE_COMMANDS.map((item) => ({
        ...item,
        group: 'Acciones' as const,
        shortcut: shortcutLabel(item.id),
        run: async () => {
          await actions.action(item.id).catch((error: Error) => ctx.notice(error.message));
          if (EN_EL_EQUIPO.has(item.id)) verEquipo();
        },
      })),
      ...VIEWS.map((id) => ({
        id: `view-${id}`,
        group: 'Vistas' as const,
        label: VIEW_LABELS[id] ?? id,
        keywords: VIEW_KEYWORDS[id],
        run: () => {
          ctx.switchView(id);
          verEquipo();
        },
      })),
      ...SCENARIOS.filter((s) => s.clinical).map((scenarioItem) => ({
        id: `scenario-${scenarioItem.id}`,
        group: 'Casos clínicos' as const,
        label: scenarioItem.name,
        // El número suelto: «caso 5», «cc 05».
        keywords: `${scenarioItem.id} ${scenarioItem.id.slice(3)} ${Number(scenarioItem.id.slice(3))} ${scenarioItem.clinical?.theme ?? ''}`,
        run: () => {
          instructor.loadScenario(scenarioItem.id);
          instructor.showPanel('case');
        },
      })),
    ];
    if (!ctx.fixtureId) {
      commands.push(
        ...PATIENT_PROFILES.map((patientProfile) => ({
          id: `profile-${patientProfile.id}`,
          group: 'Perfiles' as const,
          label: `Perfil: ${patientProfile.label}`,
          keywords: `${profileHint(patientProfile)} ${patientProfile.busca ?? ''}`,
          run: () => instructor.applyProfile(patientProfile.id),
        })),
      );
    }
    return commands;
  });
  openPalette = () => palette.open();
  const paletteKey = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl K';
  const paletteKbd = document.querySelector<HTMLElement>('.palette-kbd');
  if (paletteKbd) paletteKbd.textContent = paletteKey;
  const paletteTrigger = document.querySelector<HTMLElement>('.palette-trigger');
  if (paletteTrigger) paletteTrigger.title = `Buscar comandos (${paletteKey})`;
  function showWelcome(): void {
    welcomeOpen = true;
    dialog.open('welcome', 'Bienvenido a Ventila Lab', welcomeHTML(), null, 'compact');
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('#welcome-free')?.focus());
  }

  // ---------- pintado ----------
  function updateUI(): void {
    const fr = frame;
    if (!fr) return;
    put('#scenario-name', fixtureId ? `Referencia fotográfica ${fixtureId} (transcripción, sin motor)` : scenario.name);
    // Un solo canal: la propuesta se anuncia en la tecla que cambia («5 → 10») y, al confirmar, en un aviso efímero.
    put(
      '#phase-status',
      !running
        ? ['SIMULACIÓN PAUSADA', pauseReason === null ? '' : (PAUSE_REASON_SHORT[pauseReason] ?? pauseReason)].filter(Boolean).join(' · ')
        : fr.ventilation === 'standby'
          ? 'En espera'
          : (PHASE_TEXT[fr.live.phase] ?? fr.live.phase),
    );
    put('#monitor-clock', wallDate(fr.wallTimeMs).slice(-8, -3));
    put(
      '#simulation-clock',
      `Sesión ${clock(fr.simTimeMs / 1000)} · ${speed}×${!running ? ' · pausada' : ''}${discontinuities.length ? ` · ${discontinuities.length} discontinuidad(es)` : ''}`,
    );
    $('#live-dot').classList.toggle('paused', !running);
    // Sólo la acción: la velocidad se elige y se lee en «Personalizar vista» (y en el reloj de la sesión).
    $('#sim-pause').innerHTML = icon(running ? 'pause' : 'play') + `<span>${running ? 'Pausar' : 'Reanudar'}</span>`;
    $('#sim-pause').setAttribute(
      'aria-label',
      running ? 'Pausar simulación' : `Reanudar simulación${pauseReason ? ' · ' + pauseReason : ''}`,
    );
    $('#sim-pause').setAttribute('title', running ? 'Pausar simulación' : `Reanudar simulación${pauseReason ? ' · ' + pauseReason : ''}`);
    ponerVelocidad(speed);
    const o2 = fr.procedure.o2;
    $('#o2-key').classList.toggle('o2-active', !!o2?.active);
    put('#o2-time', o2?.active ? clock(Math.ceil((o2.endsAtMs - fr.simTimeMs) / 1000)) : '');
    metrics.updateMetrics();
    quick.updateQuick();
    alarms.updateAlarm();
    hold.updateHold();
    instructor.updateTeacher();
    metrics.updateLogs();
    lesson.evaluate();
    cases.render();
  }
  function ingest(
    fr: EngineFrame,
    m: { running: boolean; speed: number; pauseReason: string | null; discontinuities: Discontinuity[]; generation: number },
  ): void {
    const prev = frame;
    const newSession = m.generation !== generation;
    generation = m.generation;
    frame = fr;
    running = m.running;
    speed = m.speed;
    pauseReason = m.pauseReason;
    discontinuities = m.discontinuities;
    if (newSession) plots.reset();
    plots.ingest(prev, fr);
    if (newSession) {
      lesson.reset(); // la lección arranca con el primer cuadro de la sesión nueva, nunca con cuadros de la anterior
      $('#monitor').classList.remove('loading');
    } else if (prev && JSON.stringify(prev.truth.patient) !== JSON.stringify(fr.truth.patient)) lesson.notePatientChange(fr.simTimeMs);
    updateUI();
  }

  // ---------- arranque ----------
  /** Degradación del motor (sin Worker o sin arrancar): aviso persistente y etiqueta de versión honesta. */
  function onDegraded(reason: string): void {
    const text = learnerText(reason);
    const failedInit = /inici|init|par[áa]metro|inv[áa]lid|\bdt\b/i.test(reason);
    engineBanner(
      client.sessionRestarted
        ? `Falló el Worker y la sesión se reinició en la página con la configuración vigente al arrancar: quedó en pausa y el avance se perdió.`
        : failedInit && frame === null
          ? `No se pudo iniciar la simulación: ${text}. Revisa los parámetros de la dirección o recarga la página.`
          : `El motor de simulación se ejecuta sin Worker: ${text}. La simulación continúa en la página; puede perder fluidez.`,
    );
    versionTag();
  }
  function wireDegraded(): void {
    // `onDegraded` es una propiedad asignable, y sólo eso. Aquí había un atajo que la trataba también como método de
    // suscripción; como una propiedad ya asignada ES una función, esa rama habría llamado onDegraded(onDegraded).
    client.onDegraded = onDegraded;
    if (client.degradedReason) onDegraded(client.degradedReason);
  }
  /**
   * Un parámetro numérico de la dirección que no sea un número no puede pasar en silencio. `?speed=abc` daba NaN, el
   * acumulador del reloj se quedaba en NaN y el motor no avanzaba ni un paso mientras la interfaz seguía diciendo
   * «en marcha»; `?seed=abc` producía exactamente la misma secuencia que `seed=0`, perdiendo la única fuente de
   * aleatoriedad del motor sin avisar. Lo que no se entienda se descarta y se dice cuál era.
   */
  const parametrosMalos: string[] = [];
  function numParam(nombre: string, min: number, max: number): number | undefined {
    const bruto = params.get(nombre);
    if (bruto === null || bruto.trim() === '') return undefined;
    const v = Number(bruto);
    if (!Number.isFinite(v) || v < min || v > max) {
      parametrosMalos.push(`${nombre}=${bruto}`);
      return undefined;
    }
    return v;
  }

  /** Pausas automáticas de la dirección: una cifra o varias separadas por comas, crecientes y en rango. */
  function autopausas(): number | number[] | undefined {
    const bruto = params.get('autopause');
    if (bruto === null || !bruto.includes(',')) return numParam('autopause', 0, 24 * 3600 * 1000);
    const lista = bruto.split(',').map((x) => Number(x.trim()));
    const valida = lista.every((v, k) => Number.isFinite(v) && v >= 0 && v <= 24 * 3600 * 1000 && (k === 0 || v > lista[k - 1]!));
    if (valida) return lista;
    parametrosMalos.push(`autopause=${bruto}`);
    return undefined;
  }

  function ponerVelocidad(v: number): void {
    const options = $('#speed-options');
    const speedOptions = [...options.querySelectorAll<HTMLButtonElement>('[data-speed]')];
    if (!speedOptions.some((o) => Number(o.dataset.speed) === v)) {
      const option = document.createElement('button');
      option.className = 'speed-option';
      option.type = 'button';
      option.setAttribute('role', 'radio');
      option.setAttribute('aria-checked', 'false');
      option.dataset.speed = String(v);
      option.textContent = `${v}×`;
      options.append(option);
    }
    for (const option of options.querySelectorAll<HTMLButtonElement>('[data-speed]')) {
      option.setAttribute('aria-checked', String(Number(option.dataset.speed) === v));
      option.tabIndex = Number(option.dataset.speed) === v ? 0 : -1;
    }
  }

  function startEngine(): void {
    const t0 = params.get('t0');
    const t0Ms = t0 ? new Date(t0).getTime() : Number.NaN;
    if (t0 && !Number.isFinite(t0Ms)) parametrosMalos.push(`t0=${t0}`);
    const seed = numParam('seed', 0, Number.MAX_SAFE_INTEGER);
    // El rango del motor (0,5–20 ms): con el de antes (0,1–50) ?dt=0.25 no se avisaba como parámetro ignorado y dejaba la
    // app sin simulación.
    const dt = numParam('dt', 0.5, 20);
    if (scenarioParam !== null && !findScenario(scenarioParam))
      parametrosMalos.push(`scenario=${params.get('scenario')} (no existe: se abre ${scenario.name})`);
    const init: SimulatorInit = defaultInit(
      {
        startWallTimeMs: Number.isFinite(t0Ms) ? t0Ms : Date.now(),
        ...(seed !== undefined ? { seed } : {}),
        ...(dt !== undefined ? { dtMs: dt } : {}),
        patient: { ...scenario.patient },
        effort: { ...scenario.effort },
        sensors: { ...scenario.sensors },
        settings: { ...defaultInit({}, profile).settings, ...(scenario.settings ?? {}) },
        alarmLimits: { ...defaultInit({}, profile).alarmLimits, ...(scenario.alarmLimits ?? {}) },
        initialV: scenario.initialV ?? 'equilibrium',
      },
      profile,
    );
    // Por omisión 2×: la PaCO₂ y los cambios de modo se ven sin esperar. La dirección manda sobre lo guardado.
    speed = numParam('speed', 0.1, 10) ?? prefs?.speed ?? 2;
    ponerVelocidad(speed);
    // `autopause=8000` o, para una captura que pide algo con el reloj parado y lo mira después, `autopause=8000,16000`.
    const autopause = autopausas();
    if (pantallaParam !== null && !esPantalla(pantallaParam)) parametrosMalos.push(`pantalla=${pantallaParam}`);
    if (parametrosMalos.length)
      engineBanner(
        `Parámetros de la dirección ignorados por no ser válidos: ${parametrosMalos.join(' · ')}. Se usan los valores por omisión.`,
      );
    client.init(init, speed, params.get('paused') !== '1', autopause, true, scenario);
    setTimeout(() => {
      // Si el motor ya dijo por qué no arrancó (initError), ese motivo preciso se queda: no se pisa con el genérico.
      if (frame === null && !fixtureId && !client.degradedReason) {
        engineBanner(
          'No se pudo iniciar la simulación: el motor no envió ningún dato en 5 segundos. Recarga la página o revisa los parámetros de la dirección.',
        );
        put('#phase-status', 'Motor sin respuesta');
      }
    }, FIRST_FRAME_TIMEOUT_MS);
  }
  function showFixture(fx: FixtureId): void {
    fixtureId = fx;
    client.pause('fixture visual');
    frame = frameFromFixture(PHOTO_FIXTURES[fx]);
    running = false;
    pauseReason = 'fixture visual';
    views.switchView(fx === 'P1' ? 'waves' : 'basic');
    plots.clearPoints();
    updateUI();
    if (fx === 'P1') hold.openHold('inspHold');
  }

  metrics.init();
  $<HTMLInputElement>('#variable-descriptions').checked = prefs?.variableDescriptions ?? false;
  $('#variable-legend').hidden = !(prefs?.variableDescriptions ?? false);
  // La curva Pes/PL es del modelo, no del equipo: apagada salvo que se haya pedido o que el caso abierto se lea en ella.
  const pesPl = pesPlAlAbrir(scenario.clinical, prefs?.pesPlCurve);
  $<HTMLInputElement>('#pes-pl-curve').checked = pesPl;
  plots.setPesPl(pesPl);
  // Las ayudas se encienden y apagan juntas; de preferencias antiguas con valores distintos, manda el apagado.
  plots.setWaveAids((prefs?.waveGuides ?? true) && (prefs?.waveAnnotations ?? true));
  ctx.setTileDensity();
  instructor.init();
  fillStaticHelp();
  // 12 s por omisión en todos los anchos (el valor marcado en el HTML); la ventana guardada manda.
  const waveWindow = prefs?.waveWindow;
  if (waveWindow) {
    setSegmentedValue('wave-window', waveWindow);
    plots.setWaveWindow(Number(waveWindow));
  }
  if (prefs?.waveStyle) {
    setSegmentedValue('wave-style', prefs.waveStyle);
    plots.setWaveStyle(prefs.waveStyle);
  }
  if (prefs?.waveScale) {
    setSegmentedValue('wave-scale', prefs.waveScale);
    plots.setWaveScaleMode(prefs.waveScale);
  }
  views.initMonitorScale();
  instructor.initChrome();
  cases.init();
  versionTag();
  dialog.bind();
  actions.bind();
  bindKeyboard(ctx, { quick, action: actions.action, palette });
  lesson.render();
  wireDegraded();
  client.onFrame((m) => {
    if (fixtureId) return;
    ingest(m.frame, m);
    // Una pestaña que nace oculta (abierta con clic central o desde la plataforma del curso) nunca recibe
    // visibilitychange mientras siga oculta, y simulaba a velocidad completa: se pausa por el mismo camino que al
    // ocultarla, con su motivo y su registro. Idempotente: el anfitrión sólo pausa si está en marcha.
    if (document.hidden && m.running) client.visibility(true);
  });
  plots.start();
  void client.ready.then(() => {
    startEngine();
    const fx = params.get('fixture');
    if (fx === 'P1' || fx === 'P3') setTimeout(() => showFixture(fx), 80);
    // Los Fundamentos ya no son una vista guardada: sólo la URL heredada ?view=teaching lleva a ellos al abrir.
    const v = params.get('view') ?? (prefs?.view === 'teaching' ? undefined : prefs?.view);
    if (v) ctx.switchView(v);
    if (!params.has('scenario') && !params.has('fixture') && prefs?.welcomed && scenario.id !== 'SC-01')
      toast(`Continúas en: ${scenario.name}`);
    if (!params.has('scenario') && !params.has('fixture') && !params.has('view') && !prefs?.welcomed) showWelcome();
  });
  (window as unknown as { __ventila: unknown }).__ventila = {
    get frame() {
      return frame;
    },
    get gaugePaw() {
      return plots.gaugePaw;
    },
    get edit() {
      return quick.edit.state;
    },
    get view() {
      return views.view;
    },
    /** Las curvas grandes están a la vista (si no, la pantalla completa del equipo). */
    get curvasGrandes() {
      return views.curvasGrandes;
    },
    get mode() {
      return client.mode;
    },
    get running() {
      return running;
    },
    get speed() {
      return speed;
    },
    get points() {
      return plots.points.length;
    },
    get waveRef() {
      return plots.waveRefAt;
    },
    get waveScale() {
      return plots.waveScaleMode;
    },
    /** Escala de la última curva dibujada, hasta dónde llega su señal y los ejes que avisan «escala ↑». */
    get waveBounds() {
      return plots.waveScaleState;
    },
    /** Rótulos de las marcas de la lectura en vivo sobre la última curva dibujada. */
    get lecturaLabels() {
      return plots.lecturaLabels;
    },
    /** Meseta anotada en la última curva dibujada: sus cifras y lo que se puede pulsar (píxeles del lienzo). */
    get meseta() {
      return plots.mesetaPintada;
    },
    /** Rótulos escritos sobre la Pva (texto y caja en píxeles del lienzo) en la última curva dibujada. */
    get rotulosPva() {
      return plots.rotulosPva;
    },
    /** Curva Pes/PL del modelo encendida. */
    get pesPl() {
      return plots.pesPl;
    },
    get exam() {
      return { active: examMode, estimates: metrics.examEstimateCount };
    },
    /** Banderas de la lección: las pruebas de extremo a extremo esperan por ellas en vez de por un plazo fijo. */
    get lessonFlags() {
      return lesson.flags;
    },
    get degraded() {
      return client.degradedReason;
    },
    /** Eventos súbitos (apnea, oclusión, fuga, desconexión) sin botón en el panel: sólo para las pruebas. */
    fault: (kind: string) => instructor.fault(kind),
  };
  document.documentElement.classList.remove('arrancando');
}
