// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { uiHarness } from '../uiHarness';
import { $, $$, element, iconNode } from '../../src/ui/dom';
import { createCaseSpace } from '../../src/ui/caseSpace';
import { caseBriefNodes, refCorta } from '../../src/ui/caseView';
import { createMetricsView } from '../../src/ui/metricsView';
import { createQuickEditor } from '../../src/ui/quickEditor';
import { createHoldPanel } from '../../src/ui/holdPanel';
import { benchSim, runUntilBreath } from '../helpers';
import { createModeDialog } from '../../src/ui/modeDialog';
import { createAlarmsUi } from '../../src/ui/alarmsUi';
import { SCENARIOS } from '../../src/scenarios';
import { loadCaseProgress, progressLabel } from '../../src/ui/caseProgress';

const hostile = '<img src=x onerror="alert(1)"> & \' " >';
let harness: ReturnType<typeof uiHarness>;
beforeEach(() => {
  harness = uiHarness();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Casos, Aula y texto recibido', () => {
  it('construye texto literal e iconos SVG sin convertir datos en etiquetas', () => {
    const node = element('div', 'test', hostile, iconNode('check'));
    expect(node.textContent).toBe(hostile);
    expect(node.querySelector('img')).toBeNull();
    expect(node.querySelector('svg')?.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(node.querySelector('use')?.getAttribute('href')).toBe('#i-check');
  });

  it('lista y elige casos en el panel, preservando IDs, temas y viñetas literales', () => {
    const { ctx } = harness;
    const base = SCENARIOS.find((s) => s.clinical?.kind === 'diagnostico')!;
    const scenario = {
      ...base,
      id: hostile,
      name: hostile,
      clinical: {
        ...base.clinical!,
        theme: hostile,
        vignette: hostile,
        question: hostile,
        reveal: hostile,
        options: base.clinical!.options!.map((o) => ({ ...o, text: hostile })),
      },
    };
    SCENARIOS.push(scenario);
    try {
      const loadScenario = vi.fn();
      const cases = createCaseSpace(ctx, { loadScenario, switchTab: vi.fn() });
      cases.init();
      // Sin caso clínico en curso, el panel ofrece la lista.
      const card = [...document.querySelectorAll<HTMLButtonElement>('#instructor-case [data-case-id]')].find(
        (b) => b.dataset.caseId === hostile,
      )!;
      expect(card.querySelector('strong')?.textContent).toBe(hostile);
      expect($('#instructor-case').querySelector('img')).toBeNull();
      expect($('#learn-case').hidden).toBe(true);
      card.click();
      expect(loadScenario).toHaveBeenCalledWith(hostile);

      // Con el caso cargado, el panel dice qué lograr y oculta la mecánica hasta entregar.
      ctx.scenario = scenario;
      cases.render();
      expect($('#instructor-case .case-title').textContent).toBe(hostile);
      expect($('#instructor-case .case-vignette').textContent).toBe(hostile);
      // El panel Paciente sigue operativo durante el caso; una línea avisa que cambiarlo altera el caso.
      expect($('#case-lock-note').hidden).toBe(false);
      expect($('#instructor-patient').contains($('#case-lock-note'))).toBe(true);
      expect($('#learn-case').hidden).toBe(false);
      expect($('#learn-case-body').textContent).toContain('Se revela al aprobar el caso o con «Ver solución»');
      // Comprobar no espera a la respuesta: dice también que falta elegirla. «Ver solución» llega tras comprobar.
      expect($<HTMLButtonElement>('#instructor-case [data-action="checkCase"]').disabled).toBe(false);
      expect(document.querySelector('#instructor-case [data-action="showSolution"]')).toBeNull();
      cases.checkCase();
      expect($('#instructor-case .case-verdict').textContent).toBe('Aún falta');
      expect([...$$('#instructor-case .case-checks li.no .case-hint')].map((e) => e.textContent)).toEqual([
        ...base.clinical!.criteria.map((cr) => cr.hint),
        'Elige una respuesta.',
      ]);
      expect(document.querySelector('#learn-case-body .case-solution')).toBeNull();
      expect($('#learn-case-body').textContent).toContain('Se revela al aprobar');
      // Entre dos comprobaciones hay que esperar 5 s simulados: el botón lo dice y pulsarlo no evalúa.
      expect($('#instructor-case [data-action="checkCase"]').textContent).toBe('Comprobar · 5 s');
      expect($('#instructor-case [data-action="checkCase"]').getAttribute('aria-disabled')).toBe('true');
      const primera = ctx.lesson.flags.caseCheck;
      $<HTMLButtonElement>('#instructor-case [data-case-option]').click();
      expect(ctx.lesson.flags.caseAnswer).toBe(base.clinical!.options![0]!.id);
      cases.checkCase();
      expect(ctx.lesson.flags.caseCheck).toBe(primera);
      expect(ctx.toast).toHaveBeenLastCalledWith('Podrás volver a comprobar en 5 s simulados.');
      ctx.frame = { ...ctx.frame!, simTimeMs: ctx.frame!.simTimeMs + 5000 };
      cases.render();
      expect($('#instructor-case [data-action="checkCase"]').textContent).toBe('Comprobar');
      cases.checkCase();
      expect(ctx.lesson.flags.caseCheck).toMatchObject({ answer: { id: base.clinical!.options![0]!.id } });
      expect(ctx.lesson.flags.caseChecks).toBe(2);

      // «Ver solución» revela el desarrollo sin aprobar; el caso sigue abierto para comprobar.
      cases.showSolution();
      expect(ctx.lesson.flags.caseSolutionSeen).toBe(true);
      expect($('#learn-case-body .case-verdict').textContent).toBe('Solución a la vista');
      expect($('#learn-case-body .case-reveal').textContent).toBe(hostile);
      expect($('#learn-case-body').querySelector('img')).toBeNull();
      expect(document.querySelector('#instructor-case [data-action="showSolution"]')).toBeNull();
      expect($('#instructor-case [data-action="checkCase"]')).not.toBeNull();
      expect($('#case-lock-note').hidden).toBe(false);

      // «Todos los casos» vuelve a la lista sin reiniciar el caso; elegirlo de nuevo vuelve a su ficha.
      cases.list();
      expect($('#instructor-case .case-item.current').dataset.caseId).toBe(hostile);
      $<HTMLButtonElement>('#instructor-case .case-item.current').click();
      expect(loadScenario).toHaveBeenCalledTimes(1);
      expect($('#instructor-case .case-title').textContent).toBe(hostile);
    } finally {
      SCENARIOS.pop();
    }
  });

  it('CC-01: la respuesta se juzga sólo con la meseta medida, y acertar tras fallarla cuenta como resuelto con ayuda', () => {
    const { ctx, sim } = harness;
    const cc01 = SCENARIOS.find((s) => s.id === 'CC-01')!;
    ctx.scenario = cc01;
    ctx.lesson.reset();
    const cases = createCaseSpace(ctx, { loadScenario: vi.fn(), switchTab: vi.fn() });
    cases.init();
    const respuesta = (): HTMLElement => [...$$('#instructor-case .case-checks li')].at(-1)!;
    const esperar = (): void => {
      sim.run(5000);
      ctx.frame = sim.frame();
      cases.render();
    };

    // Sin medir, la respuesta no se juzga: ni ✓ ni × (antes, un × con «la meseta que mediste» sin haber medido).
    $<HTMLButtonElement>('#instructor-case [data-case-option="c"]').click();
    cases.checkCase();
    expect(respuesta().className).toBe('pendiente');
    expect(respuesta().textContent).toBe('–Mide primero: tu respuesta se juzga con lo medido.');
    expect($('#instructor-case').textContent).not.toContain(cc01.clinical!.answerHint!);
    // Tampoco con la buena: el panel no deja saber cuál es sin medir.
    esperar();
    $<HTMLButtonElement>('#instructor-case [data-case-option="r"]').click();
    cases.checkCase();
    expect(respuesta().className).toBe('pendiente');
    expect(loadCaseProgress()['CC-01']).toMatchObject({ intentos: 2, respuestaFallida: false });

    // Con la meseta medida, una respuesta mala se marca con × y su pista, y queda anotada.
    sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 3 });
    for (let i = 0; i < 6000 && !sim.procedures.last.inspHold; i++) sim.step();
    expect(sim.procedures.last.inspHold?.quality).toBe('valid');
    esperar();
    $<HTMLButtonElement>('#instructor-case [data-case-option="c"]').click();
    cases.checkCase();
    expect(respuesta().className).toBe('no');
    expect(respuesta().querySelector('.case-hint')!.textContent).toBe(cc01.clinical!.answerHint);
    expect(ctx.toast).toHaveBeenLastCalledWith('Esa respuesta no es: si aciertas ahora, contará como resuelto con ayuda.');
    expect(loadCaseProgress()['CC-01']).toMatchObject({ intentos: 3, resuelto: false, respuestaFallida: true });

    // Acertar después resuelve el caso, pero con ayuda: probar las cuatro opciones ya no da «Resuelto».
    esperar();
    $<HTMLButtonElement>('#instructor-case [data-case-option="r"]').click();
    cases.checkCase();
    expect($('#instructor-case .case-verdict').textContent).toBe('Caso resuelto');
    expect(progressLabel(loadCaseProgress()['CC-01'])).toBe('Resuelto con ayuda');
  });

  it('recién ajustado, el equilibrio queda pendiente: «–» y «Falta esperar»; el objetivo sigue a la vista y se puede reiniciar', () => {
    const { ctx, sim } = harness;
    ctx.scenario = SCENARIOS.find((s) => s.id === 'CC-05')!;
    ctx.lesson.reset();
    const cases = createCaseSpace(ctx, { loadScenario: vi.fn(), switchTab: vi.fn() });
    cases.init();
    expect(document.querySelector('#instructor-case [data-action="restartCase"]')).toBeNull();
    ctx.lesson.noteSettingsChange();
    cases.checkCase();
    const paco2 = (): HTMLElement => $('#instructor-case .case-checks li');
    expect(paco2().className).toBe('pendiente');
    expect(paco2().textContent).toBe('–PaCO₂ de equilibrio: espera unas respiraciones.');
    expect($('#instructor-case .case-verdict').textContent).toBe('Falta esperar');
    expect(ctx.toast).toHaveBeenLastCalledWith('Falta esperar: el último ajuste aún no se puede juzgar.');
    // El objetivo no se pliega: es la meta, con sus cifras.
    expect($('#instructor-case .case-goal > p').textContent).toBe(ctx.scenario.clinical!.question);
    expect($('#instructor-case .case-verdict-row [data-action="restartCase"]').textContent).toBe('Reiniciar');
    // Unas respiraciones después se cumple, y la línea dice la cifra. (El simulador de la prueba no es el del caso.)
    sim.run(35_000);
    ctx.frame = sim.frame();
    cases.render();
    cases.checkCase();
    expect(paco2().className).toBe('ok');
    expect(paco2().textContent).toMatch(/^PaCO₂ de equilibrio \d+ mmHg/);
  });

  it('la solución pedida nada más ajustar no da por equilibrio lo que aún se mueve: lo escribe una vez, al llegar', () => {
    const { ctx, sim } = harness;
    ctx.scenario = SCENARIOS.find((s) => s.id === 'CC-02')!;
    ctx.lesson.reset();
    const cases = createCaseSpace(ctx, { loadScenario: vi.fn(), switchTab: vi.fn() });
    cases.init();
    const fila = (): string =>
      [...document.querySelectorAll('#learn-case-body .case-truth dl > div')].find((d) =>
        d.children[0]!.textContent!.startsWith('PaCO₂ y pH de equilibrio'),
      )!.children[1]!.textContent!;
    const pasar = (ms: number): void => {
      sim.run(ms);
      ctx.frame = sim.frame();
      cases.render();
    };
    ctx.lesson.noteSettingsChange();
    pasar(8_000);
    cases.showSolution();
    expect(fila()).toBe('aún sin bastantes respiraciones');
    // Escribirla no rehace el panel: quien recorre las referencias con el teclado sigue donde estaba.
    const referencia = $<HTMLAnchorElement>('#instructor-case .case-refs a');
    referencia.focus();
    expect(document.activeElement).toBe(referencia);
    pasar(35_000);
    expect(document.activeElement).toBe(referencia);
    const escrita = fila();
    expect(escrita).toMatch(/^\d+ mmHg · 7,\d\d$/);
    // Ya escrita, probar la solución no la vuelve a poner en espera mientras se lee.
    ctx.lesson.noteSettingsChange();
    pasar(8_000);
    expect(fila()).toBe(escrita);
  });

  it('en el teléfono, comprobar lleva la hoja a la lista de criterios; en escritorio no se mueve nada', () => {
    const { ctx } = harness;
    ctx.scenario = SCENARIOS.find((s) => s.id === 'CC-03')!;
    const cases = createCaseSpace(ctx, { loadScenario: vi.fn(), switchTab: vi.fn() });
    cases.init();
    const desplazar = vi.mocked(HTMLElement.prototype.scrollIntoView);
    const comprobar = (movil: boolean): void => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: movil && query.includes('max-width'), media: query }));
      ctx.lesson.reset();
      cases.checkCase();
    };
    comprobar(false);
    expect(desplazar).not.toHaveBeenCalled();
    comprobar(true);
    expect(desplazar).toHaveBeenCalledExactlyOnceWith({ block: 'start' });
    expect(desplazar.mock.contexts[0]).toBe($('#instructor-case .case-criteria'));
  });

  it('el objetivo sigue a la vista falte algo o no; el porqué va bajo la respuesta sólo en un diagnóstico', () => {
    for (const sc of SCENARIOS.filter((s) => s.clinical)) {
      const c = sc.clinical!;
      const answer = c.options?.find((o) => o.correct)?.id ?? null;
      const panel = (passed: boolean): HTMLElement => {
        const criteria = c.criteria.map((cr) => ({ id: cr.id, text: cr.text, hint: cr.hint, ok: passed }));
        const check = {
          criteria,
          answer: answer ? { id: answer, ok: true } : null,
          passed,
          atSimMs: 0,
          settings: harness.ctx.frame!.settings,
        };
        return element('div', '', ...caseBriefNodes(sc, { answer, check, solutionSeen: false, desarrollo: passed, waitS: 0 }));
      };
      for (const resuelto of [false, true]) expect(panel(resuelto).querySelector('.case-goal > p')?.textContent, sc.id).toBe(c.question);
      expect(panel(true).querySelectorAll('.case-why'), sc.id).toHaveLength(c.kind === 'diagnostico' ? 1 : 0);
    }
  });

  it('la cuenta atrás entre comprobaciones no rehace el panel: el foco sigue en el enlace', () => {
    const { ctx } = harness;
    ctx.scenario = SCENARIOS.find((s) => s.id === 'CC-03')!;
    ctx.lesson.reset();
    const cases = createCaseSpace(ctx, { loadScenario: vi.fn(), switchTab: vi.fn() });
    cases.init();
    cases.checkCase();
    const comprobar = $('#instructor-case [data-action="checkCase"]');
    const enlace = $<HTMLAnchorElement>('#instructor-case .case-refs a');
    expect(comprobar.textContent).toBe('Comprobar · 5 s');
    enlace.focus();
    const t0 = ctx.frame!.simTimeMs;
    for (const s of [1, 2, 3, 4]) {
      ctx.frame = { ...ctx.frame!, simTimeMs: t0 + s * 1000 };
      cases.render();
      // El mismo botón, con el texto al día; el enlace, el mismo y con el foco.
      expect($('#instructor-case [data-action="checkCase"]')).toBe(comprobar);
      expect(comprobar.textContent).toBe(`Comprobar · ${5 - s} s`);
      expect(document.activeElement).toBe(enlace);
    }
    ctx.frame = { ...ctx.frame!, simTimeMs: t0 + 5000 };
    cases.render();
    expect(comprobar.textContent).toBe('Comprobar');
    expect(comprobar.hasAttribute('aria-disabled')).toBe(false);
    expect(document.activeElement).toBe(enlace);
  });

  it('muestra la gasometría del modelo, limpia la reflexión al cambiar de caso y no evalúa sesiones importadas', () => {
    const { ctx } = harness;
    const cases = createCaseSpace(ctx, { loadScenario: vi.fn(), switchTab: vi.fn() });
    cases.init();
    // Bajo el título, una línea: PaCO₂, pH y SaO₂ de ahora, rotulados como del modelo; sin «inicio» hasta un cambio, sin circulación ni P/F
    // fuera de los casos que las juzgan, sin columna de equilibrio ni avisos. La salvedad de la aceleración docente
    // (E-128) está en «Datos del modelo» (FDU-04, e2e).
    const gas = (): string => $('#case-gas').textContent ?? '';
    expect($('#case-gas').querySelectorAll('.gas-now b')).toHaveLength(3);
    for (const t of ['PaCO₂', 'pH', 'SaO₂']) expect(gas()).toContain(t);
    for (const t of ['GC', 'PAM', 'DO₂', 'P/F', '→', 'Tiende', 'rápida']) expect(gas()).not.toContain(t);
    expect($('#case-gas .gas-tag').textContent).toBe('modelo');
    // Tras un cambio, de cuánto a cuánto; mientras no se mueva, la cifra sola.
    ctx.lesson.noteSettingsChange();
    cases.render();
    expect(gas()).not.toContain('→');
    const fr = ctx.frame!;
    const inicio = fr.truth.gas!.paco2;
    /** El cuadro con la PaCO₂ `d` mmHg por encima de la del inicio y la última respiración terminada a los `s` segundos. */
    const con = (d: number, s = 60, masS = 0): string => {
      const trends = [{ tMs: s * 1000 }] as typeof fr.trends;
      ctx.frame = {
        ...fr,
        simTimeMs: fr.simTimeMs + masS * 1000,
        trends,
        truth: { ...fr.truth, gas: { ...fr.truth.gas!, paco2: inicio + d } },
      };
      cases.render();
      return gas();
    };
    // El modelo fija el equilibrio con la primera respiración que termina a los 20 s o después: hasta entonces, nada cambió.
    expect(con(-2, 19)).not.toContain('→');
    expect(con(0, 23)).not.toContain('→');
    expect(con(7)).toContain(`PaCO₂ ${Math.round(inicio)} → ${Math.round(inicio + 7)}`);
    // De vuelta casi al inicio se queda mientras oscila, y se quita al deshacerse el cambio: decidido por la cifra redondeada,
    // «42 → 41» parpadeaba con cada respiración.
    // Al borde del redondeo: desde `salto` por encima del inicio se escribe otra cifra, y por debajo la misma.
    const salto = Math.round(inicio) + 0.5 - inicio;
    const otra = Math.max(salto, 0.5) + 0.05;
    expect(con(7)).toContain('→');
    for (const d of [0.98, otra, 0.98]) expect(con(d), `${d}`).toContain('→');
    for (const d of [0.4, 0.9, 0.4]) expect(con(d), `${d}`).not.toContain('→');
    // Nunca «38 → 38»: volviendo despacio, la flecha se va en cuanto las dos cifras se escriben igual, y no reaparece.
    expect(con(7)).toContain('→');
    for (let d = 1.2; d > 0; d -= 0.05) {
      const [, a, b] = /PaCO₂ (\d+) → (\d+)/.exec(con(d)) ?? [];
      if (a) expect(a, `${d}`).not.toBe(b);
    }
    // También por debajo: ahí las cifras redondeadas coinciden mientras la resta aún no es cero.
    expect(con(-7)).toContain('→');
    let vistas = 0;
    for (let d = -1.95; d < 0; d += 0.05) {
      const [, a, b] = /PaCO₂ (\d+) → (\d+)/.exec(con(d)) ?? [];
      if (!a) continue;
      vistas++;
      expect(a, `${d}`).not.toBe(b);
    }
    expect(vistas).toBeGreaterThan(0);
    expect(gas()).not.toContain('→');
    // Oscilando junto al borde (SC-05, CC-09) tampoco parpadea: para volver, medio umbral más o 15 s escribiéndose distintas.
    for (const [k, d] of [1.1, 0, 1.3, 0, 1.4].entries()) expect(con(d, 60, k * 2), `${d}`).not.toContain('→');
    expect(con(1.4, 60, 20)).not.toContain('→');
    expect(con(1.4, 60, 22)).toContain('→');
    expect(con(0, 60, 24)).not.toContain('→');
    expect(con(1.6, 60, 26)).toContain('→');
    ctx.frame = fr;
    // CC-04 juzga la P/F y la DO₂: las muestra.
    const scenarioAntes = ctx.scenario;
    ctx.scenario = SCENARIOS.find((s) => s.id === 'CC-04')!;
    cases.render();
    expect($('#case-gas abbr').textContent).toBe('P/F');
    expect($('#case-gas abbr').title).toBe('PaO₂/FiO₂ (mmHg)');
    expect(gas()).toContain('DO₂');
    ctx.scenario = scenarioAntes;
    $<HTMLTextAreaElement>('#reflection-notes').value = 'reflexión';
    // Un caso de ajuste: en uno con diagnóstico pendiente la reflexión no muestra su pregunta hasta responder.
    ctx.scenario = { ...SCENARIOS.find((s) => s.clinical?.kind === 'ajuste')!, question: hostile };
    ctx.lesson.render();
    cases.render();
    expect($<HTMLTextAreaElement>('#reflection-notes').value).toBe('');
    expect($('#reflection-question').textContent).toBe(hostile);
    expect($('#reflection-question').querySelector('img')).toBeNull();
    ctx.lesson.setSessionImported(true);
    cases.checkCase();
    cases.showSolution();
    expect(ctx.lesson.flags.caseCheck).toBeUndefined();
    expect(ctx.lesson.flags.caseReveal).toBeUndefined();
  });
});

describe('edición, medición y navegación de diálogos', () => {
  it('mantiene el ajuste vigente hasta confirmar y permite cancelar el borrador', async () => {
    const { ctx } = harness;
    const quick = createQuickEditor(ctx);
    quick.updateQuick();
    const before = $('[data-quick-val="peep"]').textContent;
    quick.openQuick('peep');
    quick.typedQuick('8');
    expect($('[data-quick-val="peep"]').textContent).toBe(before);
    expect($<HTMLButtonElement>('[data-action="confirmEdit"]').disabled).toBe(false);
    quick.confirmQuick();
    await Promise.resolve();
    expect(ctx.send).toHaveBeenCalledWith({ type: 'confirmSettings', changes: { peep: 8 } });
    expect($('#quick-editor').hidden).toBe(true);
    quick.openQuick('peep');
    quick.typedQuick('');
    expect($<HTMLButtonElement>('[data-action="confirmEdit"]').disabled).toBe(true);
    expect($('#quick-validation').textContent).toContain('Escribe un valor');
    quick.cancelQuick();
    expect(ctx.send).toHaveBeenCalledTimes(1);
    ctx.locked = true;
    quick.openQuick('peep');
    expect($('#quick-editor').hidden).toBe(true);
  });

  it('ofrece duraciones válidas y conserva selección sin duplicar solicitudes de bloqueo', async () => {
    const { ctx } = harness;
    const quick = createQuickEditor(ctx);
    const hold = createHoldPanel(ctx, { quick });
    hold.openHold('inspHold');
    const select = $<HTMLSelectElement>('#hold-duration');
    expect(select.value).toBe('3');
    expect([...select.options].every((o) => o.textContent === `${o.value} s`)).toBe(true);
    select.value = '2';
    hold.closeHoldPanel();
    hold.openHold('expHold');
    expect(select.value).toBe('2');
    const first = hold.runHold();
    const second = hold.runHold();
    expect(ctx.send).toHaveBeenCalledTimes(1);
    expect(ctx.send).toHaveBeenCalledWith({ type: 'requestHold', kind: 'expHold', durationS: 2 });
    await Promise.all([first, second]);
    expect($<HTMLButtonElement>('#hold-run').disabled).toBe(false);
    hold.closeHoldPanel();
    expect(hold.isOpen).toBe(false);
  });

  it('una medición de bloqueo sin resultado se marca con una X roja, como el equipo; sin medir, un guion', () => {
    const { ctx } = harness;
    const quick = createQuickEditor(ctx);
    const hold = createHoldPanel(ctx, { quick });
    // Con el paciente respirando la oclusión no da una meseta estable: Cstat no sale (URM SW10 7-7: «a red X»).
    const sim = benchSim({ effort: { enabled: true, amplitude: 8, ratePerMin: 20, tiS: 0.8, phaseS: 0.5 } });
    runUntilBreath(sim, 3);
    ctx.frame = sim.frame();
    hold.openHold('inspHold');
    hold.updateHold();
    expect($('#hold-second').textContent).toBe('—');
    expect($('#hold-second').classList.contains('hold-x')).toBe(false);
    sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 3 });
    for (let i = 0; i < 20_000 && !sim.procedures.last.inspHold; i++) sim.step();
    expect(sim.procedures.last.inspHold!.quality).not.toBe('valid');
    ctx.frame = sim.frame();
    hold.updateHold();
    expect($('#hold-second').textContent).toBe('✕');
    expect($('#hold-second').classList.contains('hold-x')).toBe(true);
    expect($('#hold-second').getAttribute('aria-label')).toBe('Medición no disponible');
  });

  it('en espera, como el equipo: barra de presión tostada y teclas de procedimiento grises e inactivas', () => {
    const { ctx, sim } = harness;
    const quick = createQuickEditor(ctx);
    const procedimientos = () =>
      $$<HTMLButtonElement>(
        '.monitor-top [data-action="inspiratory"], .monitor-top [data-action="expiratory"], .monitor-top [data-action="manual"], .monitor-top [data-action="oxygen"]',
      );
    ctx.frame = sim.frame();
    quick.updateQuick();
    expect($('.monitor-body').classList.contains('en-espera')).toBe(false);
    expect(procedimientos().every((b) => !b.disabled)).toBe(true);
    sim.command({ type: 'enterStandby' });
    ctx.frame = sim.frame();
    quick.updateQuick();
    expect($('#standby-overlay').hidden).toBe(false);
    expect($('.monitor-body').classList.contains('en-espera')).toBe(true);
    expect(procedimientos()).toHaveLength(4);
    expect(procedimientos().every((b) => b.disabled)).toBe(true);
    sim.command({ type: 'startVentilation' });
    ctx.frame = sim.frame();
    quick.updateQuick();
    expect(procedimientos().every((b) => !b.disabled)).toBe(true);
  });

  it('selecciona modos en el equipo y descarta el borrador al cerrar', async () => {
    const { ctx } = harness;
    const modes = createModeDialog(ctx, { cancelQuick: vi.fn() });
    modes.openModes();
    expect($('#app-dialog').classList.contains('device-dialog')).toBe(true);
    modes.selectMode('AC_PC');
    expect(ctx.send).not.toHaveBeenCalled();
    await modes.confirmModes();
    expect(ctx.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'confirmSettings', changes: expect.objectContaining({ mode: 'AC_PC' }) }),
    );
    modes.openModes();
    modes.selectMode('CPAP_PS');
    ctx.dialog.close();
    await modes.confirmModes();
    expect(ctx.send).toHaveBeenCalledTimes(1);
  });

  it('valida límites de alarma antes de enviarlos y permite Off', async () => {
    const { ctx } = harness;
    const alarms = createAlarmsUi(ctx);
    alarms.alarmSetup();
    const field = $<HTMLInputElement>('[data-limit="vteLow"]');
    field.value = '999999';
    expect(alarms.readLimits().length).toBeGreaterThan(0);
    await alarms.confirmLimits();
    expect(ctx.send).not.toHaveBeenCalled();
    field.value = '';
    expect(alarms.readLimits()).toEqual([]);
    await alarms.confirmLimits();
    expect(ctx.send).toHaveBeenCalledWith({ type: 'setAlarmLimits', changes: { vteLow: 'off' } });
    expect(ctx.dialog.kind).toBe('');
  });

  it('la luz del bisel como la del equipo: prioridad a la derecha y mitad azul durante la pausa de audio', () => {
    const { ctx, sim } = harness;
    const alarms = createAlarmsUi(ctx);
    ctx.frame = sim.frame();
    alarms.updateAlarm();
    expect($('#bezel-light').className.trim()).toBe('bezel-light');
    // VTesp bajo (media) con un límite por encima de lo entregado.
    while (sim.simTimeMs < 12_000) sim.step();
    sim.command({ type: 'setAlarmLimits', changes: { vteLow: 0.6 } });
    for (let i = 0; i < 4 * 1500 && !sim.alarms.get('vteLow')!.conditionActive; i++) sim.step();
    ctx.frame = sim.frame();
    alarms.updateAlarm();
    expect($('#bezel-light').classList.contains('medium')).toBe(true);
    expect($('#bezel-light').classList.contains('pausa')).toBe(false);
    // La banda, como en el equipo: prioridad pequeña arriba y mensaje grande debajo; el texto se lee igual que antes.
    expect($('#alarm-label .alarm-kicker').textContent).toBe('Prioridad media');
    expect($('#alarm-label .alarm-msg').textContent).toBe('VTesp bajo');
    expect($('#alarm-label').textContent).toBe('Prioridad media · VTesp bajo');
    sim.command({ type: 'audioPause' });
    ctx.frame = sim.frame();
    alarms.updateAlarm();
    expect($('#bezel-light').classList.contains('medium')).toBe(true);
    expect($('#bezel-light').classList.contains('pausa')).toBe(true);
  });

  it('la lista de alarmas da valor y umbral en unidades de pantalla, con su unidad', () => {
    const { ctx, sim } = harness;
    const alarms = createAlarmsUi(ctx);
    while (sim.simTimeMs < 12_000) sim.step();
    sim.command({ type: 'setAlarmLimits', changes: { vteLow: 0.6 } });
    for (let i = 0; i < 4 * 1500 && !sim.alarms.get('vteLow')!.conditionActive; i++) sim.step();
    ctx.frame = sim.frame();
    alarms.alarms();
    const texto = $('#live-alarms').textContent ?? '';
    expect(texto).toContain('umbral 600 mL');
    expect(texto).toMatch(/valor al inicio \d+ mL/);
    expect(texto).not.toContain('0.6');
  });

  it('la tabla de mediciones conserva sus filas entre cuadros: sólo cambian valor y estado', () => {
    const { ctx, sim } = harness;
    ctx.view = 'data';
    ctx.frame = sim.frame();
    const metrics = createMetricsView(ctx);
    metrics.init();
    metrics.updateMetrics();
    const boton = $('#data-table-body [data-metric="ppeak"]');
    const antes = $('tr[data-row="ppeak"] td:nth-child(2)').textContent;
    while (sim.simTimeMs < 12_000) sim.step();
    ctx.frame = sim.frame();
    metrics.updateMetrics();
    expect($('#data-table-body [data-metric="ppeak"]')).toBe(boton);
    expect($('tr[data-row="ppeak"] td:nth-child(2)').textContent).not.toBe(antes);
    expect($$('#data-table-body tr[data-row], #data-table-body-2 tr[data-row]').length).toBe(23); // 20 del equipo y del cálculo, 3 de la esofágica simulada
  });

  it('VMesp y FiO2 baja no se apagan, como en el equipo: el campo vacío es un error con el mínimo', async () => {
    const { ctx } = harness;
    const alarms = createAlarmsUi(ctx);
    alarms.alarmSetup();
    const field = $<HTMLInputElement>('[data-limit="mveLow"]');
    expect(field.placeholder).toBe('');
    expect($<HTMLInputElement>('[data-limit="vteLow"]').placeholder).toBe('Off');
    field.value = '';
    expect(alarms.readLimits().join()).toMatch(/no deja apagarla; el mínimo es 0.01 L\/min/);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    await alarms.confirmLimits();
    expect(ctx.send).not.toHaveBeenCalled();
    field.value = '0.35';
    expect(alarms.readLimits()).toEqual([]);
  });

  it('«Fuga % N» encabeza el grupo de volumen como en el equipo: un entero, «—» sin dato', () => {
    const { ctx, sim } = harness;
    ctx.frame = sim.frame();
    const metrics = createMetricsView(ctx);
    metrics.init();
    metrics.updateMetrics();
    expect($('#numeric-leak').textContent).toBe('Fuga % —');
    // Entre Pmedia y VMesp, como «Leak % 5» en las pantallas del manual.
    const orden = [...$('#numeric-grid').children].map((e) => (e as HTMLElement).dataset.metric ?? e.id);
    expect(orden.indexOf('numeric-leak')).toBe(orden.indexOf('pmean') + 1);
    expect(orden.indexOf('mve')).toBe(orden.indexOf('numeric-leak') + 1);
    while (sim.simTimeMs < 12_000) sim.step();
    ctx.frame = sim.frame();
    metrics.updateMetrics();
    expect($('#numeric-leak b').textContent).toBe('0');
    expect($('#numeric-leak').classList.contains('con-fuga')).toBe(false);
    // Añadida la fuga, el monitor la dice en enteros y la línea se ve en curvas grandes.
    expect(sim.command({ type: 'setPatient', params: { leakLpmAt10: 4.4 } }).accepted).toBe(true);
    while (sim.simTimeMs < 60_000) sim.step();
    ctx.frame = sim.frame();
    metrics.updateMetrics();
    const medida = 100 * ctx.frame.metrics.leakPct!.value!;
    expect(medida).toBeGreaterThan(30);
    expect($('#numeric-leak b').textContent).toBe(String(Math.round(medida)));
    expect($('#numeric-leak').classList.contains('con-fuga')).toBe(true);
    // En examen no la revela: ni la cifra ni que la línea aparezca.
    ctx.examMasked = () => true;
    metrics.updateMetrics();
    expect($('#numeric-leak b').textContent).toBe('?');
    expect($('#numeric-leak').classList.contains('con-fuga')).toBe(false);
  });

  it('actualiza métricas, enmascara examen y fija la referencia al abrir la estimación', () => {
    const { ctx, sim } = harness;
    while (sim.simTimeMs < 12_000) sim.step();
    ctx.frame = sim.frame();
    const metrics = createMetricsView(ctx);
    metrics.init();
    metrics.updateMetrics();
    expect($('#numeric-grid').querySelectorAll('[data-metric]').length).toBeGreaterThan(6);
    expect($('#numeric-grid [data-metric="ppeak"] .numeric-value').textContent).not.toBe('—');
    ctx.examMasked = (key) => ctx.examMode && !metrics.examEstimated(key);
    ctx.examMode = true;
    metrics.updateMetrics();
    expect($('#numeric-grid [data-metric="ppeak"] .numeric-value').textContent).toBe('?');
    metrics.metricClick('ppeak');
    metrics.submitEstimate();
    expect(metrics.examEstimateCount).toBe(0);
    $<HTMLInputElement>('#exam-estimate-input').value = '20';
    metrics.submitEstimate();
    expect(metrics.examEstimated('ppeak')).toBe(true);
    expect(metrics.examEstimateCount).toBe(1);
    metrics.mechanics('ppeak');
    expect(ctx.dialog.kind).toBe('measurement');
    metrics.resetLog();
    expect(metrics.examEstimateCount).toBe(0);
  });

  it('conserva eventos literales, orden inverso y alarma destacada', () => {
    const { ctx, sim } = harness;
    for (let i = 0; i < 10; i++) sim.noteEvent('scenario', 'instructor', { scenarioId: 'importado', name: `${i} ${hostile}` });
    sim.noteEvent('alarm', 'system', { apnea: hostile });
    ctx.frame = sim.frame();
    const metrics = createMetricsView(ctx);
    metrics.updateLogs();
    expect($('#device-event-log').firstElementChild?.classList.contains('alert-event')).toBe(true);
    const rows = [...$('#device-event-log').children];
    expect(rows[1]?.textContent).toContain(`9 ${hostile}`);
    const first = rows[0];
    metrics.updateLogs();
    expect($('#device-event-log').firstElementChild).toBe(first);
  });

  it('abre fundamentos con diagramas SVG y cambia de tema sin perder ocultación de examen', async () => {
    const { ctx, sim } = harness;
    while (sim.simTimeMs < 12_000) sim.step();
    ctx.frame = sim.frame();
    const cases = createCaseSpace(ctx, { loadScenario: vi.fn(), switchTab: vi.fn() });
    cases.init();
    cases.scrollTo('theory');
    expect($('#aula-theory-host').contains($('#view-teaching'))).toBe(true);
    await vi.waitFor(() => expect($('#teaching-body').querySelector('svg')).not.toBeNull());
    $<HTMLButtonElement>('[data-edu-tab="proteccion"]').click();
    expect($('[data-edu-tab="proteccion"]').getAttribute('aria-pressed')).toBe('true');
    expect($('#teaching-body').textContent).toContain('Potencia mecánica');
    ctx.examMode = true;
    ctx.examMasked = () => true;
    cases.render();
    expect($('#teaching-body').textContent).toContain('?');
  });

  it('el Aula abre en la pestaña del tema del caso; la que se elige se respeta hasta cargar otro', async () => {
    const { ctx } = harness;
    const cases = createCaseSpace(ctx, { loadScenario: vi.fn(), switchTab: vi.fn() });
    cases.init();
    cases.scrollTo('theory');
    const abierta = (): string | undefined => $$('[data-edu-tab]').find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.eduTab;
    await vi.waitFor(() => expect($('#teaching-body').querySelector('svg')).not.toBeNull());
    expect(abierta()).toBe('presiones');
    const cargar = (id: string): void => {
      ctx.scenario = SCENARIOS.find((s) => s.id === id)!;
      ctx.lesson.reset();
      cases.render();
    };
    // CC-05 trata del CO₂; antes abría en Presiones, que pide un bloqueo inspiratorio.
    cargar('CC-05');
    expect(abierta()).toBe('ventilacion');
    expect($('#teaching-body').textContent).toContain('Ventilación alveolar');
    expect($('#teaching-body').textContent).toContain('Alcance de');
    $<HTMLButtonElement>('[data-edu-tab="presiones"]').click();
    cases.render();
    expect(abierta()).toBe('presiones');
    cargar('CC-10');
    expect(abierta()).toBe('proteccion');
    // El alcance de un caso nombra su problema («Fuga en la pieza en Y…»): no está hasta que se responde.
    cargar('CC-07');
    expect(abierta()).toBe('presiones');
    expect($('#teaching-body').textContent).not.toMatch(/Alcance|[Ff]uga/);
    ctx.lesson.flags.caseAnswerJudged = true;
    cases.render();
    expect($('#teaching-body').textContent).toContain('Fuga en la pieza en Y');
  });

  it('«Desarrollo ↓» sólo está cuando hay algo que leer', () => {
    const { ctx } = harness;
    const cases = createCaseSpace(ctx, { loadScenario: vi.fn(), switchTab: vi.fn() });
    const enlace = (): Element | null => document.querySelector('#instructor-case .case-actions [data-action="caseDevelopment"]');
    const cargar = (id: string): void => {
      ctx.scenario = SCENARIOS.find((s) => s.id === id)!;
      ctx.lesson.reset();
      cases.render();
    };
    cases.init();
    // Al abrir, el desarrollo sólo dice que aún no se ve: sin enlace. Con la solución, sí.
    cargar('CC-05');
    expect(enlace()).toBeNull();
    cases.checkCase();
    expect(enlace()).toBeNull();
    cases.showSolution();
    expect(enlace()?.textContent).toBe('Desarrollo ↓');
    // CC-02 guarda ahí el concepto, que aparece al juzgarse la respuesta.
    cargar('CC-02');
    expect(enlace()).toBeNull();
    $<HTMLButtonElement>('#instructor-case [data-case-option]').click();
    cases.checkCase();
    expect(document.querySelector('#learn-case-body .case-concept')).not.toBeNull();
    expect(enlace()).not.toBeNull();
  });

  it('la trayectoria de la PaCO₂ empieza con el paciente nuevo: el cuadro del anterior no deja un punto', () => {
    const { ctx } = harness;
    const cases = createCaseSpace(ctx, { loadScenario: vi.fn(), switchTab: vi.fn() });
    cases.init();
    const cuadro = (simTimeMs: number, paco2: number): void => {
      const fr = ctx.frame!;
      const trends = [{ tMs: simTimeMs - 500 }] as typeof fr.trends;
      ctx.frame = { ...fr, simTimeMs, trends, truth: { ...fr.truth, gas: { ...fr.truth.gas!, paco2 } } };
    };
    cuadro(5_000, 40);
    cases.render();
    // Al elegir el caso cambia el escenario, y el cuadro sigue siendo el del paciente anterior hasta que llega el suyo, que
    // empieza más tarde: el reloj no retrocede y no avisa de que la historia es otra.
    ctx.scenario = SCENARIOS.find((s) => s.id === 'CC-05')!;
    cases.render();
    cuadro(8_000, 40);
    cases.render();
    cuadro(21_000, 88);
    ctx.lesson.reset();
    cases.render();
    cuadro(24_000, 88);
    ctx.lesson.noteSettingsChange();
    cases.render();
    expect($('#case-gas').textContent).toContain('PaCO₂ 88');
    const alturas = document
      .querySelector('#case-gas .gas-trend-line')!
      .getAttribute('points')!
      .split(' ')
      .map((p) => p.split(',')[1]);
    expect(alturas).toHaveLength(2);
    expect(new Set(alturas).size, 'una PaCO₂ que no ha cambiado es una línea plana').toBe(1);
    // La trayectoria va en la línea del título: al llegar no empuja las cifras.
    expect(document.querySelector('#case-gas .gas-head .gas-trend')).not.toBeNull();
  });
});

describe('referencias del caso', () => {
  it('muestran autor y año; sin año, la referencia tal cual', () => {
    expect(refCorta('Hess, Respir Care 2014')).toBe('Hess 2014');
    expect(refCorta('Mireles-Cabodevila y Chatburn, Eur Heart J Acute Cardiovasc Care 2025')).toBe('Mireles-Cabodevila y Chatburn 2025');
    expect(refCorta('ARDSNet, resumen del protocolo')).toBe('ARDSNet, resumen del protocolo');
  });
});
