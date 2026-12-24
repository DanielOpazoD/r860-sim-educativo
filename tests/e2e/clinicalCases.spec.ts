import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { findScenario } from '../../src/scenarios';
import { CLINICAL_CASES } from '../../src/scenarios/cases';
import { juzgarCurva, NOMBRE_CURVA, serieDeCurvas, TIPOS_CURVA } from '../../src/ui/reconocerCurvas';
import { frame, hidePanel, open, showPanel } from './helpers';

/** La pista que el caso declara para un criterio: la que «Comprobar» debe mostrar si no se cumple. */
const pista = (caso: string, criterio: string): string =>
  CLINICAL_CASES.find((c) => c.id === caso)!.clinical!.criteria.find((cr) => cr.id === criterio)!.hint;

test.describe('CASOS · una sola pantalla: el caso en el panel, el desarrollo bajo el equipo', () => {
  test('el panel abre en Paciente (perfiles, mecánica y eventos) en escritorio y cerrado en móvil; Casos tiene la lista', async ({
    page,
  }, info) => {
    await open(page);
    if (info.project.name === 'mobile') await expect(page.locator('#workspace')).toHaveClass(/teacher-hidden/);
    else {
      await expect(page.locator('#workspace')).not.toHaveClass(/teacher-hidden/);
      await expect(page.locator('[data-instructor="patient"]')).toHaveText('Paciente');
      await expect(page.locator('[data-instructor="patient"]')).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('#patient-profiles [data-profile]').first()).toBeVisible();
      await expect(page.locator('#fault-grid')).toHaveCount(0);
      // «Deshacer perfil» aparece cuando hay algo que deshacer («aplica, deshace y restablece» en interaction.spec.ts lo pulsa).
      await expect(page.locator('#undo-event')).toBeHidden();
      // La gasometría es del modelo, no una medición del equipo: está en el panel, rotulada, y nunca en el monitor.
      await expect(page.locator('#case-gas .gas-tag')).toHaveText('modelo');
      // Una línea al abrir: el valor al inicio llega con el primer cambio (FDU-04).
      await expect(page.locator('#case-gas')).toContainText('PaCO₂');
      await expect(page.locator('#case-gas')).not.toContainText('inicio');
      await expect(page.locator('#case-gas')).not.toContainText('Tiende');
      await page.click('[data-instructor="case"]');
      await expect(page.locator('#instructor-case [data-case-id]')).toHaveCount(11);
      await expect(page.locator('#instructor-case [data-case-id]').first()).toBeVisible();
    }
    await expect(page.locator('[data-instructor]')).toHaveCount(2);
    await expect(page.locator('#monitor #view-teaching')).toHaveCount(0);
    await expect(page.locator('#monitor')).not.toContainText('PaCO₂');
    expect(await page.locator('#view-teaching').evaluate((el) => el.closest('#aula-theory-host') !== null)).toBe(true);
  });

  test('CC-01: se elige en el panel, se resuelve en el ventilador con la mecánica oculta y se revela al aprobar', async ({ page }) => {
    await open(page, { speed: 4 });
    await page.locator('.app-context').click();
    await expect(page.locator('#instructor-case [data-case-id]')).toHaveCount(11);
    await page.locator('#instructor-case [data-case-id="CC-01"]').click();
    await expect(page.locator('#instructor-case .case-title')).toHaveText('Presión pico alta');
    await expect(page.locator('#scenario-name')).toHaveText('Presión pico alta');
    // Qué lograr y la referencia temática, a la vista en el panel.
    await expect(page.locator('#instructor-case .case-goal')).toBeVisible();
    await expect(page.locator('#instructor-case .case-refs a').first()).toHaveAttribute(
      'href',
      'https://pubmed.ncbi.nlm.nih.gov/25336536/',
    );
    const comprobar = page.locator('#instructor-case [data-action="checkCase"]');
    await page.click('[data-case-option="r"]');

    // El panel Paciente sigue operativo durante el caso: una línea recuerda que cambiarlo altera el caso.
    await page.click('[data-instructor="patient"]');
    await expect(page.locator('#case-lock-note')).toBeVisible();
    await expect(page.locator('#case-lock-note [data-action="freeExplore"]')).toBeVisible();
    await expect(page.locator('#patient-controls [data-phys-number="resistance"]')).toBeVisible();
    await expect(page.locator('#patient-controls [data-phys-number="expResistance"]')).toBeVisible();
    await page.click('[data-instructor="case"]');
    // Antes de aprobar, el desarrollo no adelanta la respuesta.
    await expect(page.locator('#learn-case-body')).toContainText('Se revela al aprobar');
    await expect(page.locator('#learn-case-body .case-reveal')).toHaveCount(0);
    await expect(page.locator('#learn-case-body .case-solution')).toHaveCount(0);
    // Comprobar sin medir: la respuesta es la buena, pero falta la meseta; nada se revela y el caso no se gasta.
    await comprobar.click();
    await expect(page.locator('#instructor-case .case-verdict')).toHaveText('Aún falta');
    await expect(page.locator('#instructor-case .case-checks li.no .case-hint')).toHaveText([pista('CC-01', 'mide')]);
    // Sin medir, la respuesta no se juzga: ni ✓ ni ×, aunque sea la buena.
    await expect(page.locator('#instructor-case .case-checks li.pendiente')).toContainText('Mide primero');
    await expect(page.locator('#learn-case-body .case-solution')).toHaveCount(0);

    await hidePanel(page);
    await page.click('[data-action="inspiratory"]');
    await page.click('#hold-run');
    await expect
      .poll(() => page.evaluate(() => window.__ventila.frame?.procedure.last.inspHold?.quality ?? null), { timeout: 20_000 })
      .toBe('valid');
    await page.click('[data-action="closeHold"]');
    await showPanel(page, 'case');
    // El bloqueo dura más que la espera entre comprobaciones: se puede volver a comprobar.
    await expect(comprobar).toHaveText('Comprobar');
    await comprobar.click();

    await expect(page.locator('#instructor-case .case-criteria')).toContainText('Caso resuelto');
    await expect(page.locator('#case-lock-note')).toBeHidden();
    await expect(page.locator('#learn-case .case-verdict')).toHaveText('Caso resuelto');
    await expect(page.locator('#learn-case .case-truth')).toContainText('25 / 20');
    // Cómo se resuelve, antes de la explicación: aquí no hay ajuste que cambiar, sólo la medición.
    await expect(page.locator('#learn-case .case-solution')).toContainText('se resuelve midiendo');
    await expect(page.locator('#learn-case .case-steps li')).toHaveText(/Bloqueo inspiratorio/);
    await page.locator('#instructor-case [data-action="caseDevelopment"]').click();
    await expect(page.locator('#learn-case .case-reveal')).toBeInViewport();
    await showPanel(page, 'case');
    await page.locator('#instructor-case [data-action="scenarios"]').click();
    await expect(page.locator('#instructor-case [data-case-id="CC-01"]')).toContainText('Resuelto');
  });

  test('CC-03: «Comprobar» marca con × lo que falta y su pista sin revelar la solución; con VT 400, FR 28 y un bloqueo se resuelve y la revela', async ({
    page,
  }, info) => {
    await open(page, { scenario: 'CC-03', speed: 4 });
    await showPanel(page, 'case');
    // El pH de equilibrio se juzga con siete respiraciones: 26 s con FR 16.
    await page.waitForFunction(() => window.__ventila.frame!.simTimeMs > 30_000, null, { timeout: 20_000 });
    const comprobar = page.locator('#instructor-case [data-action="checkCase"]');
    await comprobar.click();
    await expect(page.locator('#instructor-case .case-verdict')).toHaveText('Aún falta');
    // Con VT 600 faltan el VT, la meseta medida, la Pplat y la presión motriz; FR, PEEP y pH ya cumplen.
    await expect(page.locator('#instructor-case .case-checks li.no .case-hint')).toHaveText(
      ['vt', 'mide', 'pplat', 'dp'].map((id) => pista('CC-03', id)),
    );
    await expect(page.locator('#instructor-case .case-checks li.ok')).toHaveCount(3);
    // La solución sigue oculta: ni el desarrollo, ni la tabla, ni la explicación.
    await expect(page.locator('#learn-case-body .case-solution')).toHaveCount(0);
    await expect(page.locator('#learn-case-body .case-reveal')).toHaveCount(0);
    await expect(page.locator('#learn-case-body .case-truth')).toHaveCount(0);
    await expect(page.locator('#instructor-case [data-action="showSolution"]')).toBeVisible();
    // «Reiniciar» borra el caso sin preguntar: junto al veredicto y lejos de «Ver solución».
    const fila = await page.locator('#instructor-case .case-verdict-row > *').evaluateAll((els) =>
      els.map((e) => {
        const { left, right } = e.getBoundingClientRect();
        return { texto: e.textContent, left, right };
      }),
    );
    expect(fila.map((x) => x.texto)).toEqual(['Aún falta', 'Reiniciar', 'Ver solución']);
    expect(fila[2]!.left - fila[1]!.right).toBeGreaterThan(4 * (fila[1]!.left - fila[0]!.right));
    // En el teléfono la hoja ocupa media pantalla: al comprobar se desplaza hasta la lista, entera y bajo la cabecera fija.
    if (info.project.name === 'mobile') {
      await expect(page.locator('#instructor-case .case-criteria')).toBeInViewport({ ratio: 1 });
      const [cabecera, lista] = await Promise.all(
        ['.instructor-head', '#instructor-case .case-criteria'].map((s) => page.locator(s).boundingBox()),
      );
      expect(lista!.y).toBeGreaterThanOrEqual(cabecera!.y + cabecera!.height - 1);
    }
    // Entre dos comprobaciones hay una espera corta de tiempo simulado.
    await expect(comprobar).toHaveAttribute('aria-disabled', 'true');
    await expect(comprobar).toHaveText(/^Comprobar · \d s$/);

    await hidePanel(page);
    for (const [clave, valor] of [
      ['vt', '400'],
      ['rr', '28'],
    ] as const) {
      await page.click(`[data-setting-quick="${clave}"]`);
      await page.fill('#quick-value', valor);
      await page.locator('[data-action="confirmEdit"]').click();
      await expect(page.locator('#quick-editor')).toBeHidden();
    }
    await expect.poll(async () => (await frame(page)).settings).toMatchObject({ vt: 0.4, rr: 28 });
    // Como la solución del caso: 30 s para que el equilibrio refleje la ventilación nueva, y después el bloqueo.
    const tAjuste = (await frame(page)).simTimeMs;
    await page.waitForFunction((t) => (window.__ventila.frame?.simTimeMs ?? 0) >= t + 30_000, tAjuste, { timeout: 30_000 });
    await page.click('[data-action="inspiratory"]');
    await page.click('#hold-run');
    await expect
      .poll(() => page.evaluate(() => window.__ventila.frame?.procedure.last.inspHold?.quality ?? null), { timeout: 20_000 })
      .toBe('valid');
    await page.click('[data-action="closeHold"]');
    await showPanel(page, 'case');
    await comprobar.click();

    await expect(page.locator('#instructor-case .case-verdict')).toHaveText('Caso resuelto');
    await expect(page.locator('#instructor-case .case-checks li.no')).toHaveCount(0);
    // El equilibrio dice su cifra: la gasometría de al lado todavía va de camino.
    await expect(page.locator('#instructor-case .case-checks')).toContainText(/pH de equilibrio 7,\d\d/);
    await expect(page.locator('#instructor-case [data-action="restartCase"]')).toBeVisible();
    // Ahora sí, la solución: el veredicto, la tabla con «Tu entrega» y la explicación.
    await expect(page.locator('#learn-case .case-verdict')).toHaveText('Caso resuelto');
    await expect(page.locator('#learn-case .case-solution thead')).toContainText('Tu entrega');
    await expect(page.locator('#learn-case .case-solution tbody tr').first()).toContainText('400 mL');
    await expect(page.locator('#learn-case .case-reveal')).toHaveCount(1);
    // En el Aula, el borde izquierdo de la meseta y la presión motriz lleva el color de su veredicto.
    await page.locator('#instructor-case [data-action="classroom"]').click();
    const tarjeta = page.locator('.classroom .edu-card.edu-dentro').first();
    await expect(tarjeta).toBeVisible();
    // Se reintenta: el Aula rehace sus tarjetas con cada lectura, y una ya retirada no tiene estilo.
    await expect(async () => {
      const [izquierdo, superior] = await tarjeta.evaluate((e) => [
        getComputedStyle(e).borderLeftColor,
        getComputedStyle(e).borderTopColor,
      ]);
      expect(superior).toMatch(/^rgb/);
      expect(izquierdo).not.toBe(superior);
    }).toPass({ timeout: 5000 });
  });

  test('durante la espera entre comprobaciones el foco del teclado sigue en el enlace de la referencia', async ({ page }) => {
    await open(page, { scenario: 'CC-03', speed: 1 });
    await showPanel(page, 'case');
    const comprobar = page.locator('#instructor-case [data-action="checkCase"]');
    await comprobar.click();
    await expect(comprobar).toHaveText(/^Comprobar · \d s$/);
    const enlace = page.locator('#instructor-case .case-refs a').first();
    await enlace.focus();
    // Antes, el panel se rehacía con cada segundo de la cuenta atrás y el foco caía en <body>.
    const primero = await comprobar.textContent();
    await expect(comprobar).not.toHaveText(primero!);
    await expect(enlace).toBeFocused();
    await expect(comprobar).toHaveText('Comprobar', { timeout: 10_000 });
    await expect(enlace).toBeFocused();
    await expect(comprobar).not.toHaveAttribute('aria-disabled');
  });

  test('«Ver solución» revela el desarrollo sin aprobar y el caso queda como resuelto con ayuda', async ({ page }) => {
    await open(page, { scenario: 'CC-05', speed: 4 });
    await showPanel(page, 'case');
    await expect(page.locator('#instructor-case [data-action="showSolution"]')).toHaveCount(0);
    await page.locator('#instructor-case [data-action="checkCase"]').click();
    await page.locator('#instructor-case [data-action="showSolution"]').click();
    await expect(page.locator('#learn-case .case-verdict')).toHaveText('Solución a la vista');
    await expect(page.locator('#learn-case .case-solution')).toBeVisible();
    await expect(page.locator('#learn-case .case-solution')).toBeInViewport();
    await showPanel(page, 'case');
    await expect(page.locator('#instructor-case [data-action="showSolution"]')).toHaveCount(0);
    await expect(page.locator('#instructor-case [data-action="checkCase"]')).toBeVisible();
    await page.locator('#instructor-case [data-action="scenarios"]').click();
    await expect(page.locator('#instructor-case [data-case-id="CC-05"]')).toContainText('Intentado');
    const progreso = await page.evaluate(() => JSON.parse(localStorage.getItem('ventila.cases') ?? '{}') as unknown);
    expect(progreso).toEqual({
      'CC-05': { intentos: 1, resuelto: false, sinAyuda: false, solucionVista: true, respuestaFallida: false, valoresVistos: false },
    });
  });

  test('volver al caso en curso no lo reinicia; elegir otro caso carga su paciente y limpia la reflexión', async ({ page }) => {
    await open(page, { scenario: 'CC-03', speed: 4 });
    await page.locator('#reflection-notes').fill('La meseta sube con el VT.');
    await page.locator('#sim-pause').click();
    await expect.poll(() => page.evaluate(() => window.__ventila.running)).toBe(false);
    const before = await frame(page);

    await page.locator('.app-context').click();
    await page.locator('#instructor-case [data-case-id="CC-03"]').click();
    await expect(page.locator('#instructor-case .case-title')).toHaveText('SDRA: volumen corriente protector');
    const after = await frame(page);
    expect({ simTimeMs: after.simTimeMs, breathCount: after.breathCount, settings: after.settings }).toEqual({
      simTimeMs: before.simTimeMs,
      breathCount: before.breathCount,
      settings: before.settings,
    });
    await expect(page.locator('#reflection-notes')).toHaveValue('La meseta sube con el VT.');

    await page.locator('#instructor-case [data-action="scenarios"]').click();
    await page.locator('#instructor-case [data-case-id="CC-04"]').click();
    await expect(page.locator('#scenario-name')).toHaveText('PEEP decremental tras reclutamiento');
    await expect(page.locator('#instructor-case .case-title')).toHaveText('PEEP decremental tras reclutamiento');
    await expect(page.locator('#reflection-notes')).toHaveValue('');
  });

  test('«Aula» lleva a los Fundamentos bajo el equipo; en escritorio el caso sigue a la vista y nada desborda', async ({ page }, info) => {
    await open(page, { scenario: 'CC-03', paused: 1 });
    await showPanel(page, 'case');
    await page.locator('#instructor-case [data-action="classroom"]').click();
    await expect(page.locator('#learn-theory')).toBeInViewport();
    await expect(page.locator('#teaching-body svg').first()).toBeVisible();
    await expect(page.locator('#learn-theory')).toBeFocused();
    if (info.project.name !== 'mobile') {
      // El panel acompaña el desplazamiento: el caso y la gasometría siguen a la vista.
      await expect(page.locator('#instructor-case .case-title')).toBeInViewport();
      await expect(page.locator('#case-gas')).toBeInViewport();
    } else await expect(page.locator('#workspace')).toHaveClass(/teacher-hidden/);
    const widths = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: innerWidth }));
    expect(widths.document).toBeLessThanOrEqual(widths.viewport + 1);
  });

  test('la URL heredada ?view=teaching lleva a los Fundamentos y el monitor sigue en Curvas', async ({ page }) => {
    await open(page, { view: 'teaching' });
    await expect(page.locator('#learn-theory')).toBeInViewport();
    await expect(page.locator('#teaching-body svg').first()).toBeVisible();
    await expect(page.locator('[data-view="waves"]')).toHaveClass(/chosen/);
    await expect.poll(() => page.evaluate(() => window.__ventila.view)).toBe('waves');
  });

  test('el resumen de práctica se descarga con el caso y su estado', async ({ page }) => {
    await open(page, { scenario: 'CC-03', paused: 1 });
    await page.locator('.palette-trigger').click();
    await page.locator('#palette-input').fill('Resumen de práctica');
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#palette-input').press('Enter')]);
    const text = fs.readFileSync(await download.path(), 'utf8');
    expect(text).toContain('Caso CC-03 · SDRA · ventilación protectora: sin comprobar.');
    expect(text).toContain('AJUSTES');
  });

  test('«Salir del caso» vuelve a la exploración libre con el panel Paciente abierto', async ({ page }) => {
    await open(page, { scenario: 'CC-02', paused: 1 });
    await showPanel(page, 'patient');
    await page.locator('#case-lock-note [data-action="freeExplore"]').click();
    await expect(page.locator('#scenario-name')).toHaveText('Exploración libre');
    await expect(page.locator('#case-lock-note')).toBeHidden();
    await expect(page.locator('[data-instructor="patient"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#patient-controls [data-phys-number="resistance"]')).toBeVisible();
  });

  test('cada caso se lee entero en el panel sin desplazarse, con el título en una línea, antes y después de comprobar', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop-1440', 'medición de escritorio: una vez basta');
    test.setTimeout(90_000);
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1200, height: 768 },
    ]) {
      await page.setViewportSize(viewport);
      for (const id of ['CC-01', 'CC-02', 'CC-03', 'CC-04', 'CC-05', 'CC-06', 'CC-07', 'CC-08', 'CC-09', 'CC-10', 'CC-11']) {
        await open(page, { scenario: id, paused: 1 });
        const titulo = page.locator('#instructor-case .case-title');
        await expect(titulo).toBeVisible();
        const cabe = () =>
          page.evaluate(() => {
            const panel = document.querySelector('#instructor') as HTMLElement;
            const t = document.querySelector('#instructor-case .case-title') as HTMLElement;
            return { panel: panel.scrollHeight <= panel.clientHeight + 1, titulo: t.scrollWidth <= t.clientWidth + 1 };
          });
        expect(await cabe(), `${id} a ${viewport.width}×${viewport.height}`).toEqual({ panel: true, titulo: true });
        await expect(page.locator('#instructor-case .case-refs a').first()).toBeInViewport();
        // El peor caso: comprobar al empezar, sin respuesta elegida, con casi todos los criterios en × y su pista.
        await page.locator('#instructor-case [data-action="checkCase"]').click();
        await expect(page.locator('#instructor-case .case-verdict')).toBeVisible();
        expect(await cabe(), `${id} comprobado a ${viewport.width}×${viewport.height}`).toEqual({ panel: true, titulo: true });
        // El objetivo sigue a la vista con sus cifras, y hay cómo volver a empezar.
        await expect(page.locator('#instructor-case .case-goal > p')).toBeInViewport();
        await expect(page.locator('#instructor-case [data-action="restartCase"]')).toBeInViewport();
        // Cada pista en una línea: una que salta a dos se come el margen del panel (CC-04 tiene seis criterios).
        const enDosLineas = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('#instructor-case .case-checks li:not(.ok)')]
            .filter((li) => li.getBoundingClientRect().height > 1.5 * parseFloat(getComputedStyle(li).lineHeight))
            .map((li) => li.textContent),
        );
        expect(enDosLineas, `${id} a ${viewport.width}×${viewport.height}`).toEqual([]);
        await page.locator('#instructor-case [data-action="showSolution"]').click();
        await expect(page.locator('#learn-case .case-solution')).toBeAttached();
        expect(await cabe(), `${id} con la solución a ${viewport.width}×${viewport.height}`).toEqual({ panel: true, titulo: true });
      }
    }
  });
});

test.describe('LEC-RC-E2E · práctica «Reconocer curvas»', () => {
  test('seis curvas con la lectura en vivo apagada; al responder, la marca sobre la curva y la frase; al terminar, la puntuación guardada', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const SEMILLA = 7;
    const serie = serieDeCurvas(SEMILLA);
    await open(page, { speed: 4, semilla: SEMILLA });
    await page.locator('.app-context').click();
    await page.locator('#instructor-case [data-action="curves"]').click();
    for (const [i, item] of serie.entries()) {
      await expect(page.locator('#instructor-case .case-top .aula-kicker')).toHaveText(`Práctica · Curva ${i + 1} de 6`);
      // El nombre de varios escenarios es la respuesta («Disparo reverso»): la barra dice sólo que es la práctica.
      await expect(page.locator('#scenario-name')).toHaveText('Práctica · Reconocer curvas');
      await expect(page.locator('#scenario-name')).not.toHaveText(findScenario(item.escenario)!.name);
      await expect(page.locator('#reflection-question')).toHaveText('¿Qué ves en la curva?');
      // El primer cuadro del ítem ya trae el calentamiento del motor: la curva y lo que la lectura leyó en ella.
      // (El calentamiento es el de warmUpEndMs: tres ciclos de la FR programada, entre 12 y 20 s.)
      await page.waitForFunction(() => {
        const v = window.__ventila;
        const rr = Number(v.frame?.settings.rr ?? 15);
        return v.running && (v.frame?.simTimeMs ?? 0) >= Math.min(Math.max(180_000 / rr, 12_000), 20_000) + 500;
      });
      // Mientras pregunta, ni la línea bajo el equipo ni las marcas sobre la curva: darían la respuesta.
      await expect(page.locator('#live-reading')).toBeHidden();
      expect(await page.evaluate(() => window.__ventila.lecturaLabels)).toEqual([]);
      const responder = page.locator('#instructor-case [data-action="curvesAnswer"]');
      await expect(responder).toBeDisabled();
      // La primera, mal a propósito; las demás, bien.
      const respuesta = i === 0 ? TIPOS_CURVA.find((t) => juzgarCurva(item, t) === 'no')! : item.tipo;
      await page.locator(`#instructor-case [data-curva="${respuesta}"]`).click();
      await responder.click();
      await expect(page.locator('#instructor-case .case-verdict')).toContainText(i === 0 ? `Era ${NOMBRE_CURVA[item.tipo]}` : 'Correcto');
      // La frase de la lectura en vivo con las cifras de esa respiración, y su marca sobre la curva, ya quieta.
      await expect(page.locator('#instructor-case .curvas-frase')).toContainText(/\d/);
      await expect.poll(() => page.evaluate(() => window.__ventila.lecturaLabels)).toContain(NOMBRE_CURVA[item.tipo]);
      expect(await page.evaluate(() => window.__ventila.running)).toBe(false);
      await expect(page.locator('#instructor-case [data-curva]').first()).toBeDisabled();
      await page.locator('#instructor-case [data-action="curvesNext"]').click();
    }
    await expect(page.locator('#instructor-case .case-title')).toHaveText('Serie terminada');
    await expect(page.locator('#instructor-case .case-verdict')).toHaveText('5 de 6');
    const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem('ventila.curvas') ?? 'null') as unknown);
    expect(guardado).toEqual({ series: 1, mejor: { aciertos: 5, total: 6 }, fallos: { [serie[0]!.tipo]: 1 } });
    await expect(page.locator('#instructor-case')).toContainText(`Para repasar: ${NOMBRE_CURVA[serie[0]!.tipo]} (1)`);
    // De vuelta en la lista, la práctica dice la mejor serie; la lectura en vivo vuelve a la curva.
    await page.locator('#instructor-case [data-action="scenarios"]').click();
    await expect(page.locator('#instructor-case [data-action="curves"]')).toContainText('Mejor 5 de 6');
    await expect(page.locator('#instructor-case [data-case-id]')).toHaveCount(11);
  });

  test('la pregunta y la respuesta caben en el panel sin desplazarse', async ({ page }, info) => {
    test.skip(info.project.name === 'desktop-1440', 'medición a 1280 y en el teléfono');
    await open(page, { speed: 4, semilla: 3 });
    await showPanel(page, 'case');
    await page.locator('#instructor-case [data-action="curves"]').click();
    // En escritorio el panel entero sin desplazarse. En el teléfono el panel es una hoja sobre el equipo: durante la práctica
    // baja a media altura para que la curva quede a la vista encima, y la práctica se lee desplazando la
    // hoja; a lo ancho, nada sale de la pantalla.
    const movil = info.project.name === 'mobile';
    const cabe = () =>
      page.evaluate(() => {
        const panel = document.querySelector('#instructor') as HTMLElement;
        const practica = document.querySelector('#instructor-case') as HTMLElement;
        const ancho = [...practica.querySelectorAll<HTMLElement>('*')].every((el) => el.getBoundingClientRect().right <= innerWidth + 0.5);
        const alto = panel.scrollHeight <= panel.clientHeight + 1;
        return { alto, ancho };
      });
    await expect(page.locator('#instructor-case [data-curva]')).toHaveCount(8);
    if (movil) {
      await expect(page.locator('#case-gas')).toBeHidden();
      // Con la página desplazada hasta el equipo, las curvas por encima del borde de la hoja.
      await page.locator('#device-shell').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      const vista = await page.evaluate(() => {
        const hoja = document.querySelector('#instructor')!.getBoundingClientRect().top;
        const ondas = [...document.querySelectorAll<HTMLElement>('#monitor canvas')].filter((c) => c.offsetParent !== null);
        return { hoja, fondoOndas: Math.max(...ondas.map((c) => c.getBoundingClientRect().bottom)), n: ondas.length };
      });
      expect(vista.n).toBeGreaterThan(0);
      expect(vista.fondoOndas, JSON.stringify(vista)).toBeLessThanOrEqual(vista.hoja);
    }
    expect(await cabe(), 'pregunta').toMatchObject(movil ? { ancho: true } : { alto: true, ancho: true });
    await page.locator('#instructor-case [data-curva="doble"]').click();
    await page.locator('#instructor-case [data-action="curvesAnswer"]').click();
    await expect(page.locator('#instructor-case .curvas-frase')).toBeVisible();
    // Se responde con la hoja bajada: el veredicto no puede quedar bajo su cabecera.
    if (movil) {
      const [cabecera, veredicto] = await Promise.all(
        ['.instructor-head', '#instructor-case .case-verdict'].map((s) => page.locator(s).boundingBox()),
      );
      expect(veredicto!.y).toBeGreaterThanOrEqual(cabecera!.y + cabecera!.height - 1);
    }
    expect(await cabe(), 'respuesta').toMatchObject(movil ? { ancho: true } : { alto: true, ancho: true });
    // Respondido, las respuestas ya no se tocan y dejan los 44 px: «Siguiente» asoma sin desplazar la hoja.
    if (movil) await page.locator('#instructor').evaluate((el) => el.scrollTo(0, 0));
    await expect(page.locator('#instructor-case [data-action="curvesNext"]')).toBeInViewport();
  });
});
