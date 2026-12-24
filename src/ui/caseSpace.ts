/**
 * Casos clínicos en la misma pantalla del ventilador. El panel lateral elige el caso, dice qué lograr y deja comprobarlo
 * las veces que haga falta; bajo el equipo, con scroll, está el espacio educativo: el desarrollo del caso (al aprobar o
 * con «Ver solución»), los Fundamentos y la reflexión.
 *
 * Entrega formativa. Antes, «Entregar» evaluaba y revelaba la solución a la vez: el primer intento gastaba el caso.
 * Ahora «Comprobar» evalúa sin revelar y marca cada criterio con ✓, × y su pista, o «–» si aún no se puede juzgar; aprobar
 * revela la solución, y «Ver solución» la revela sin aprobar (cuenta como ayuda). «Entregar» desaparece: entregar sin
 * aprobar sería «Ver solución», y entregar aprobando, una comprobación que aprueba. Dos botones con la misma semántica
 * confundirían.
 */
import { SCENARIOS } from '../scenarios';
import { checkWaitMs, diagnosticoPendiente, equilibrioLegible, evaluateCase, respuestaJuzgada, type CaseResult } from './caseEvaluation';
import { loadCaseProgress, loadCurvasProgress, recordCaseCheck, recordSolutionSeen, recordValuesShown } from './caseProgress';
import { caseBriefNodes, caseDevelopmentNodes, caseListNodes, hayDesarrollo, updateCheckButton, verdad } from './caseView';
import type { AppContext } from './context';
import { $ } from './dom';
import { createGasView } from './gasView';
import type { CargaEscenario } from './instructorPanel';
import { isMobile } from './labels';
import { createLazyView } from './lazyView';
import type { PlotsView } from './plotsView';
import { createReconocerCurvas } from './reconocerCurvas';

export type LearnBlock = 'case' | 'theory' | 'reflection';

/** Lo que reveló el desarrollo: una comprobación (aprobada, o cualquiera tras ver la solución) o la petición de solución. */
interface CaseReveal {
  result: CaseResult;
  vista: 'comprobado' | 'solucion';
  /** Los valores de equilibrio del desarrollo ya valen. Con la solución pedida nada más ajustar, se escriben al llegar. */
  legible: boolean;
}

export interface CaseSpace {
  init(): void;
  render(): void;
  /** El panel muestra la lista de casos. */
  list(): void;
  /** El panel muestra el caso actual (si es un caso clínico). */
  brief(): void;
  /** Evalúa el caso con el cuadro de ahora y marca cada criterio; si aprueba, revela el desarrollo. */
  checkCase(): void;
  /** Revela la solución y el desarrollo sin aprobar: cuenta como ayuda usada. */
  showSolution(): void;
  /** Muestra los valores de la mecánica del paciente durante el caso: cuenta como ayuda usada. */
  showValues(): void;
  /** Desplaza la página al bloque del espacio educativo, cargando los Fundamentos si hace falta. */
  scrollTo(block: LearnBlock): void;
  /** Práctica «Reconocer curvas» en el panel: empezar una serie, responder o pasar a la curva siguiente. */
  curves(paso: 'iniciar' | 'responder' | 'siguiente'): void;
}

export function createCaseSpace(
  ctx: AppContext,
  deps: {
    loadScenario(id: string, carga?: CargaEscenario): void;
    switchTab(tab: 'patient' | 'case'): void;
    /** Las curvas, para la práctica «Reconocer curvas»; sin ellas (pruebas de DOM) la práctica no ve lecturas. */
    plots?: Pick<PlotsView, 'lecturasLeidas' | 'setPracticaCurvas'>;
  },
): CaseSpace {
  const cases = SCENARIOS.filter((sc) => sc.clinical);
  // La práctica carga sus escenarios por el mismo camino que un caso; mientras dura, ocupa el panel de Casos.
  const curvas = createReconocerCurvas(ctx, {
    plots: deps.plots ?? { lecturasLeidas: { lecturas: [], finesEsp: [] }, setPracticaCurvas: () => {} },
    loadScenario: deps.loadScenario,
  });
  let scenarioId = '';
  /**
   * Sin caso, el espacio educativo bajo el equipo (Aula) no se muestra hasta que se pide: desde un caso («Aula ↓»), la
   * paleta, la meseta de la curva o ?view=teaching. Cambiar de escenario lo vuelve a esconder si no hay caso.
   */
  let aulaPedida = false;
  let listing = !ctx.scenario.clinical;
  let paneSignature = '';
  const gas = createGasView(ctx);
  // El espacio educativo vive bajo el equipo: sus Fundamentos se cargan y se pintan sólo cuando se acercan a la vista.
  let learnInView = typeof IntersectionObserver === 'undefined';
  const theory = createLazyView(
    $('#aula-theory-host'),
    () => learnInView,
    async () => (await import('./teachingView')).createTeachingView(ctx),
  );

  // Estado del caso en curso, en las banderas de la lección: se borra al cargar o reiniciar un escenario.
  const caseAnswer = (): string | null => (ctx.lesson.flags.caseAnswer as string | undefined) ?? null;
  const caseCheck = (): CaseResult | null => (ctx.lesson.flags.caseCheck as CaseResult | undefined) ?? null;
  const caseReveal = (): CaseReveal | null => (ctx.lesson.flags.caseReveal as CaseReveal | undefined) ?? null;
  const solutionSeen = (): boolean => ctx.lesson.flags.caseSolutionSeen === true;
  const solved = (): boolean => !!caseCheck()?.passed;
  const waitMs = (): number => checkWaitMs(caseCheck()?.atSimMs ?? null, ctx.frame?.simTimeMs ?? 0);

  /**
   * Rehace el contenido de un contenedor sin perder el foco del teclado, que vuelve al botón equivalente si sigue ahí. Sólo
   * se rehace cuando cambia el estado del caso (comprobar, elegir una respuesta, ver la solución); la cuenta atrás de la
   * espera no lo rehace (`updateCheckButton`).
   */
  function replaceKeepingFocus(host: HTMLElement, nodes: HTMLElement[]): void {
    const activo = document.activeElement as HTMLElement | null;
    const dentro = !!activo && host.contains(activo);
    const accion = dentro ? activo.dataset.action : undefined;
    const opcion = dentro ? (activo.dataset.caseOption ?? activo.dataset.curva) : undefined;
    host.replaceChildren(...nodes);
    if (!accion && !opcion) return;
    const nuevo = [...host.querySelectorAll<HTMLElement>('button')].find((b) =>
      accion ? b.dataset.action === accion : (b.dataset.caseOption ?? b.dataset.curva) === opcion,
    );
    nuevo?.focus({ preventScroll: true });
  }

  function render(): void {
    theory.render();
    curvas.tick();
    if (scenarioId !== ctx.scenario.id) {
      // La primera pintura no cuenta como cambio: ?view=teaching pide el Aula antes de ella.
      if (scenarioId) aulaPedida = false;
      scenarioId = ctx.scenario.id;
      listing = !ctx.scenario.clinical;
      // Un caso abre en su pestaña, y la práctica sigue en ella; sin caso, el panel vuelve a Paciente.
      deps.switchTab(ctx.scenario.clinical || curvas.activa ? 'case' : 'patient');
      $<HTMLTextAreaElement>('#reflection-notes').value = '';
      $<HTMLDetailsElement>('#reflection').open = false;
    }
    const clinical = ctx.scenario.clinical;
    $('#learn').hidden = !clinical && !aulaPedida;
    const answer = caseAnswer();
    const check = caseCheck();
    const reveal = caseReveal();
    const visto = solutionSeen();
    if (reveal && !reveal.legible) {
      const contexto = ctx.lesson.context();
      reveal.legible = !!contexto && equilibrioLegible(contexto);
      // Sólo cambian esas cifras: rehacer el panel y el desarrollo quitaría el foco de quien esté en una referencia.
      const cifras = reveal.legible ? $('#learn-case-body').querySelector('.case-truth') : null;
      cifras?.replaceWith(verdad(ctx.frame, true)!);
    }
    const waitS = Math.ceil(waitMs() / 1000);
    // El panel Paciente queda siempre a mano; mientras el caso no esté resuelto, una línea recuerda que cambiarlo lo altera.
    $('#case-lock-note').hidden = !clinical || solved();
    gas.render();
    const firma = JSON.stringify([
      ctx.scenario.id,
      listing,
      answer,
      ctx.lesson.flags.caseChecks ?? 0,
      check?.atSimMs ?? null,
      visto,
      ctx.lesson.flags.caseAnswerJudged === true,
      reveal?.vista ?? null,
      reveal?.result.atSimMs ?? null,
      ctx.lesson.sessionImported,
      curvas.firma,
    ]);
    // La cuenta atrás cambia cada segundo: se escribe en el botón que ya está, sin rehacer el panel.
    const boton = $('#instructor-case').querySelector<HTMLElement>('[data-action="checkCase"]');
    if (boton) updateCheckButton(boton, waitS);
    // En el teléfono el panel es una hoja sobre el equipo: durante la práctica se quita la gasometría (CSS) para dejar sitio
    // a las respuestas.
    $('#instructor').classList.toggle('curvas-activa', curvas.activa);
    if (firma === paneSignature) return;
    paneSignature = firma;
    replaceKeepingFocus(
      $('#instructor-case'),
      curvas.activa
        ? curvas.nodes()
        : listing || !clinical
          ? caseListNodes(cases, ctx.scenario.id, loadCaseProgress(), loadCurvasProgress())
          : caseBriefNodes(
              ctx.scenario,
              {
                answer,
                check,
                solutionSeen: visto,
                desarrollo: hayDesarrollo(clinical, !!reveal, diagnosticoPendiente(clinical, ctx.lesson.flags)),
                waitS,
              },
              ctx.lesson.sessionImported,
            ),
    );
    $('#learn-case').hidden = !clinical;
    if (clinical) {
      // La programación con que el caso arranca: la del perfil con la del caso encima, como la carga la interfaz.
      const inicial = { ...ctx.profile.defaults.settings, ...(ctx.scenario.settings ?? {}) };
      $('#learn-case-body').replaceChildren(
        ...caseDevelopmentNodes(
          ctx.scenario,
          ctx.frame,
          reveal?.result ?? null,
          inicial,
          ctx.profile.rules,
          reveal?.vista,
          diagnosticoPendiente(clinical, ctx.lesson.flags),
          reveal?.legible,
        ),
      );
    }
  }

  /**
   * Lo que depende de cómo va el caso fuera de este panel —la reflexión, el nombre de las marcas sobre la curva y los
   * valores del panel Paciente— se repinta ya, también con la simulación en pausa, cuando no llega ningún cuadro nuevo.
   */
  function afterReveal(): void {
    ctx.lesson.render();
    ctx.markDirty();
    ctx.updateUI();
  }

  /**
   * En el teléfono la hoja ocupa media pantalla y el resultado quedaba fuera de su borde: se lleva a él, justo debajo de la
   * cabecera fija (las pestañas y la gasometría, que ocupa de una a tres filas según el caso).
   */
  function aLaVista(selector: string): void {
    const nodo = $('#instructor-case').querySelector<HTMLElement>(selector);
    if (!nodo || !isMobile()) return;
    nodo.style.scrollMarginTop = `${$('.instructor-head').offsetHeight}px`;
    nodo.scrollIntoView({ block: 'start' });
  }

  function show(nextListing: boolean): void {
    // Volver a la lista desde la práctica la termina: el escenario de la última curva queda cargado.
    if (nextListing) curvas.salir();
    listing = nextListing || !ctx.scenario.clinical;
    render();
  }

  function scrollTo(block: LearnBlock): void {
    aulaPedida = true;
    $('#learn').hidden = false;
    const target = $(`#learn-${block}`);
    const quieto = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ir = (): void => target.scrollIntoView?.({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
    if (block === 'theory') {
      ctx.lesson.flags.teaching = true;
      learnInView = true;
      // Los fundamentos llegan aparte: hasta entonces la página es más corta y el primer salto se quedaba a media pantalla.
      void theory.open().then(ir);
    }
    ir();
    target.focus({ preventScroll: true });
  }

  return {
    init() {
      const teaching = $('#view-teaching');
      teaching.classList.remove('device-view');
      $('#aula-theory-host').append(teaching);
      for (const id of ['learn-case', 'learn-theory', 'learn-reflection']) $(`#${id}`).tabIndex = -1;
      if (typeof IntersectionObserver !== 'undefined')
        new IntersectionObserver((entries) => {
          learnInView = entries.some((e) => e.isIntersecting);
          if (learnInView) {
            ctx.lesson.flags.teaching = true;
            void theory.open();
          }
        }).observe($('#learn-theory'));
      $('#instructor-case').addEventListener('click', (event) => {
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
        if (!button || button.disabled) return;
        if (button.dataset.curva) {
          curvas.elegir(button.dataset.curva);
          render();
          return;
        }
        const option = button.dataset.caseOption;
        if (option && ctx.scenario.clinical && !solved()) {
          ctx.lesson.flags.caseAnswer = option;
          render();
        }
        const id = button.dataset.caseId;
        if (!id) return;
        // Volver al caso en curso no lo reinicia; elegir otro carga su paciente y su programación.
        if (id === ctx.scenario.id) show(false);
        else deps.loadScenario(id);
      });
      render();
    },
    render,
    list: () => show(true),
    brief: () => show(false),
    checkCase() {
      const spec = ctx.scenario.clinical;
      if (!spec || solved()) return;
      const contexto = ctx.lesson.context();
      if (!contexto) return;
      const espera = checkWaitMs(caseCheck()?.atSimMs ?? null, contexto.frame.simTimeMs);
      if (espera > 0) {
        const pausa = ctx.running ? '' : ' (la simulación está en pausa)';
        ctx.toast(`Podrás volver a comprobar en ${Math.ceil(espera / 1000)} s simulados${pausa}.`);
        return;
      }
      // Evaluar no tiene efectos: aquí se decide qué se guarda y qué se revela.
      const result = evaluateCase(spec, contexto, caseAnswer());
      ctx.lesson.flags.caseCheck = result;
      ctx.lesson.flags.caseChecks = ((ctx.lesson.flags.caseChecks as number | undefined) ?? 0) + 1;
      if (result.passed || solutionSeen())
        ctx.lesson.flags.caseReveal = { result, vista: 'comprobado', legible: false } satisfies CaseReveal;
      // Una respuesta juzgada y fallada: acertar después cuenta como resuelto con ayuda, o probar las opciones una a una
      // resolvería el caso sin pensar. Juzgada (bien o mal), la lectura en vivo ya puede nombrar lo que marca.
      const juzgada = respuestaJuzgada(spec, result);
      const fallida = juzgada && !result.answer!.ok;
      if (juzgada) ctx.lesson.flags.caseAnswerJudged = true;
      recordCaseCheck(ctx.scenario.id, result.passed, fallida);
      ctx.toast(
        result.passed
          ? 'Caso resuelto.'
          : fallida
            ? 'Esa respuesta no es: si aciertas ahora, contará como resuelto con ayuda.'
            : result.soloEspera
              ? 'Falta esperar: el último ajuste aún no se puede juzgar.'
              : 'Aún falta: revisa los criterios marcados.',
      );
      afterReveal();
      show(false);
      aLaVista('.case-criteria');
    },
    showSolution() {
      const spec = ctx.scenario.clinical;
      if (!spec || solved() || solutionSeen()) return;
      const contexto = ctx.lesson.context();
      if (!contexto) return;
      ctx.lesson.flags.caseSolutionSeen = true;
      const result = evaluateCase(spec, contexto, caseAnswer());
      ctx.lesson.flags.caseReveal = { result, vista: 'solucion', legible: false } satisfies CaseReveal;
      recordSolutionSeen(ctx.scenario.id);
      ctx.toast('Solución a la vista: si ahora lo resuelves, contará como resuelto con ayuda.');
      afterReveal();
      show(false);
    },
    showValues() {
      if (!ctx.scenario.clinical || solved() || ctx.examMode || ctx.lesson.flags.caseValuesShown === true) return;
      ctx.lesson.flags.caseValuesShown = true;
      recordValuesShown(ctx.scenario.id);
      ctx.toast('Valores a la vista: si ahora lo resuelves, contará como resuelto con ayuda.');
      ctx.updateUI();
    },
    scrollTo,
    curves(paso) {
      if (paso === 'iniciar') curvas.iniciar();
      else if (paso === 'responder') curvas.responder();
      else curvas.siguiente();
      render();
      if (paso === 'responder') aLaVista('.case-verdict');
    },
  };
}
