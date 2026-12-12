import { expect, test, type Page } from '@playwright/test';
import { CLINICAL_CASES } from '../../src/scenarios/cases';
import { frame, hidePanel, open, openFundamentos, openModelData, showPanel } from './helpers';

// FDU · facilidad de uso. Cada prueba es la comprobación de «terminado» de un arreglo de la auditoría con Playwright:
// la app tiene que entenderse sola, sin manual, y la pantalla del ventilador sigue pareciéndose a un R860.

/** Luminancia relativa (WCAG) del color de texto de un elemento: sobre el azul del monitor, menos luz es menos contraste. */
async function luminancia(page: Page, selector: string): Promise<number> {
  return page.locator(selector).evaluate((el) => {
    const [r, g, b] = (getComputedStyle(el).color.match(/\d+(\.\d+)?/g) ?? []).map(Number) as [number, number, number];
    const f = (c: number): number => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  });
}

async function confirmarModo(page: Page, modo: 'AC_VC' | 'AC_PC' | 'CPAP_PS'): Promise<void> {
  await page.locator('[data-action="modes"]').first().click();
  await page.click(`.mode-option[data-mode="${modo}"]`);
  await page.click('[data-action="confirmModes"]');
}

test.describe('FDU-01 · cifras del modo anterior', () => {
  test('10 s después de confirmar CPAP/PS con el paciente pasivo, FR, VMesp y VTesp se atenúan; FiO₂ no', async ({ page }) => {
    await open(page, { speed: 2 });
    // Con ventilación normal no se atenúa nada.
    await expect.poll(async () => (await frame(page)).breathCount, { timeout: 15_000 }).toBeGreaterThanOrEqual(3);
    await expect(page.locator('#numeric-grid .numeric.desactualizada')).toHaveCount(0);
    await page.locator('#numeric-grid').scrollIntoViewIfNeeded();
    const confirmado = (await frame(page)).simTimeMs;
    await confirmarModo(page, 'CPAP_PS');
    await expect.poll(async () => (await frame(page)).simTimeMs, { timeout: 15_000 }).toBeGreaterThanOrEqual(confirmado + 10_000);
    for (const key of ['rr', 'mve', 'vte'])
      await expect(page.locator(`#numeric-grid [data-metric="${key}"]`)).toHaveClass(/desactualizada/);
    await expect(page.locator('#numeric-grid [data-metric="fio2"]')).not.toHaveClass(/desactualizada/);
    const fio2 = await luminancia(page, '#numeric-grid [data-metric="fio2"] .numeric-value');
    for (const key of ['rr', 'mve', 'vte'])
      expect(await luminancia(page, `#numeric-grid [data-metric="${key}"] .numeric-value`), key).toBeLessThan(fio2);
  });
});

test.describe('FDU-02 · el rótulo del modo cabe en su tecla', () => {
  /** El rótulo no se recorta ni de lado ni por abajo: su caja queda dentro de la tecla. */
  async function cabe(page: Page, texto: string): Promise<void> {
    await expect(page.locator('#quick-mode')).toHaveText(texto);
    await expect
      .poll(() =>
        page.locator('#quick-mode').evaluate((b) => {
          const t = b.parentElement!.getBoundingClientRect(),
            r = b.getBoundingClientRect();
          return b.scrollWidth <= b.clientWidth && r.left >= t.left - 0.5 && r.right <= t.right + 0.5 && r.bottom <= t.bottom + 0.5;
        }),
      )
      .toBe(true);
  }
  test('«A/C VC», «CPAP/PS» y «Respaldo A/C PC» a 1440 y a 390 px', async ({ page }, info) => {
    test.skip(info.project.name === 'desktop-1280', 'a 1440 y en el teléfono');
    if (info.project.name === 'mobile') await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await cabe(page, 'A/C VC');
    await open(page, { scenario: 'SC-19', speed: 4 });
    await cabe(page, 'CPAP/PS');
    await page.evaluate(() => window.__ventila.fault('apnea'));
    await expect.poll(async () => (await frame(page)).live.respaldo, { timeout: 30_000 }).not.toBeNull();
    await cabe(page, 'Respaldo A/C PC');
  });
});

test.describe('FDU-03 · Pplat dice cómo obtenerla', () => {
  test('al abrir, la casilla Pplat lleva «Bloqueo insp» y Cstat y ΔP no; tras un bloqueo, su valor y «hace N s»', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0 });
    const casilla = (k: string) => page.locator(`#numeric-grid [data-metric="${k}"]`);
    await expect(casilla('pplat')).toContainText('Bloqueo insp');
    await expect(casilla('pplat').locator('.numeric-value')).toHaveText('—');
    for (const k of ['cstat', 'driving']) {
      await expect(casilla(k).locator('.numeric-value')).toHaveText('—');
      await expect(casilla(k)).not.toContainText('Bloqueo insp');
    }
    await page.click('[data-action="inspiratory"]');
    await page.click('#hold-run');
    await expect(page.locator('#hold-value')).toHaveText('15', { timeout: 20_000 });
    await page.click('[data-action="closeHold"]');
    await expect(casilla('pplat').locator('.numeric-value')).toHaveText('15');
    await expect(casilla('pplat').locator('.numeric-age')).toHaveText(/^hace \d+ s$/);
    await expect(casilla('pplat')).not.toContainText('Bloqueo insp');
  });
});

test.describe('FDU-04 · gasometría corta', () => {
  test('al abrir, una línea de tres cifras; «inicio» tras cambiar el VT; P/F en un caso que la juzga; el resto en «Datos del modelo»', async ({
    page,
  }) => {
    await open(page, { speed: 2 });
    await showPanel(page, 'patient');
    const gas = page.locator('#case-gas');
    await expect(gas.locator('.gas-now b')).toHaveCount(3);
    for (const t of ['PaCO₂', 'pH', 'SaO₂']) await expect(gas).toContainText(t);
    for (const t of ['GC', 'PAM', 'DO₂', 'P/F', 'inicio']) await expect(gas).not.toContainText(t);
    // Las cifras que salen de la línea y la salvedad de la aceleración, en «Datos del modelo».
    await openModelData(page);
    await expect(page.locator('#flyout-model')).toContainText('PaCO₂ ≈ 10× más rápida');
    for (const id of ['#truth-pafi', '#truth-gasto', '#truth-do2']) await expect(page.locator(id)).toHaveText(/\d/);
    await page.locator('#flyout-model [data-flyout-close]').click();
    // Cambiar el VT: aparece el valor al inicio.
    await hidePanel(page);
    await page.locator('[data-setting-quick="vt"]').click();
    await page.locator('[data-action="editPlus"]').click();
    await page.locator('[data-action="confirmEdit"]').click();
    await showPanel(page);
    await expect(gas).toContainText('inicio');
    // CC-10 juzga la P/F de equilibrio: se ve.
    await open(page, { scenario: 'CC-10', speed: 2 });
    await showPanel(page);
    await expect(gas.locator('abbr', { hasText: 'P/F' })).toBeVisible();
  });
});

test.describe('FDU-05 · nombres que se entienden', () => {
  test('al abrir, ningún texto visible dice «Banco»; la bienvenida cuenta los casos que hay', async ({ page }) => {
    await open(page, {}, { firstRun: true });
    const bienvenida = page.locator('#welcome-free');
    await expect(bienvenida).toBeVisible();
    await expect(bienvenida).toContainText('Paciente sedado');
    expect(CLINICAL_CASES).toHaveLength(11);
    await expect(page.locator('#welcome-guided')).toContainText('11 casos');
    expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/banco/i);
    await bienvenida.click();
    await expect(bienvenida).toBeHidden();
    await expect(page.locator('#scenario-name')).toHaveText('Exploración libre');
    expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/banco/i);
  });
});

/** Compliance del sistema respiratorio del paciente (L/cmH₂O) que usa el motor. */
const crs = (page: Page): Promise<number> =>
  page.evaluate(() => (window.__ventila.frame as unknown as { truth: { patient: { crs: number } } }).truth.patient.crs);

test.describe('FDU-06 · empezar de nuevo a la vista', () => {
  test('la primera fila de la lista de la cabecera devuelve VT 500, A/C VC y C 50; la paleta la encuentra con «empezar»', async ({
    page,
  }) => {
    await open(page, { speed: 2 });
    await showPanel(page, 'patient');
    await page.locator('#patient-profiles [data-profile="stiff"]').click();
    await expect.poll(() => crs(page)).toBe(0.025);
    await hidePanel(page);
    await page.locator('[data-setting-quick="vt"]').click();
    await page.locator('[data-action="editPlus"]').click();
    await page.locator('[data-action="confirmEdit"]').click();
    await expect.poll(async () => (await frame(page)).settings.vt).not.toBe(0.5);
    await confirmarModo(page, 'CPAP_PS');
    await expect.poll(async () => (await frame(page)).settings.mode).toBe('CPAP_PS');
    // La cabecera abre la lista de casos; la primera fila es empezar de cero.
    await page.locator('.app-context').click();
    const primera = page.locator('#instructor-case .case-list > button').first();
    await expect(primera).toHaveText('Exploración libre · desde cero');
    await primera.click();
    await expect.poll(async () => (await frame(page)).settings.vt).toBe(0.5);
    const f = await frame(page);
    expect(f.settings.mode).toBe('AC_VC');
    expect(await crs(page)).toBe(0.05);
    await expect(page.locator('#quick-mode')).toHaveText('A/C VC');
    // La paleta la encuentra con «empezar».
    await page.keyboard.press('Control+k');
    await page.locator('#palette-input').fill('empezar');
    await expect(page.getByRole('option', { name: 'Exploración libre · desde cero' })).toBeVisible();
  });
});

test.describe('FDU-07 · el perfil no tapa las curvas en el teléfono', () => {
  test('a 390×844, tras tocar «Obstructivo» la hoja se cierra y las curvas se ven', async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'la hoja sólo existe en el teléfono');
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await showPanel(page, 'patient');
    await expect(page.locator('#instructor')).toBeInViewport();
    await page.locator('#patient-profiles [data-profile="obstructive"]').click();
    await expect(page.locator('#toast-stack .toast').last()).toContainText('Perfil aplicado: Obstructivo');
    await expect(page.locator('#panel-button')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#instructor')).not.toBeInViewport();
    const curvas = page.locator('#waves-canvas');
    await expect(curvas).toBeInViewport();
    // Lo que hay en el centro de las curvas son las curvas, no la hoja.
    expect(
      await curvas.evaluate((c) => {
        const r = c.getBoundingClientRect();
        return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === c;
      }),
    ).toBe(true);
  });
});

test.describe('FDU-10 · sin atajos de teclado en una pantalla táctil', () => {
  test('el editor no muestra «Rueda / ↑ ↓…» con puntero táctil; con ratón, sí', async ({ page }, info) => {
    test.skip(info.project.name === 'desktop-1280', 'táctil (teléfono) y ratón (1440)');
    await open(page);
    await page.locator('[data-setting-quick="vt"]').click();
    await expect(page.locator('#quick-editor')).toBeVisible();
    const tactil = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    expect(tactil).toBe(info.project.name === 'mobile');
    if (tactil) await expect(page.locator('.knob-hint')).toBeHidden();
    else await expect(page.locator('.knob-hint')).toBeVisible();
  });
});

test.describe('FDU-08 · sin Aula en la exploración libre', () => {
  /** Algún texto «Aula» a la vista (en la ventana y sin ocultar). */
  const aulaVisible = (page: Page): Promise<boolean> =>
    page.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!/\bAula\b/.test(n.textContent ?? '')) continue;
        const el = n.parentElement!;
        const r = el.getBoundingClientRect();
        if (el.checkVisibility() && r.width > 0 && r.bottom > 0 && r.top < innerHeight) return true;
      }
      return false;
    });
  test('a 1440×900, en exploración libre no se ve «Aula» ni desplazándose; desde CC-01 sí, y la paleta la abre', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1440', 'a 1440×900');
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    await expect(page.locator('#learn')).toBeHidden();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await aulaVisible(page)).toBe(false);
    // Desde un caso, «Aula ↓» está en el panel y el espacio educativo bajo el equipo.
    await open(page, { scenario: 'CC-01' });
    await showPanel(page, 'case');
    await expect(page.locator('#instructor-case [data-action="classroom"]')).toBeVisible();
    expect(await aulaVisible(page)).toBe(true);
    await expect(page.locator('#learn')).toBeVisible();
    // Y la búsqueda lo abre también sin caso.
    await open(page);
    await openFundamentos(page);
    await expect(page.locator('#learn-theory')).toBeInViewport();
  });
});

test.describe('FDU-09 · el botón del panel dice qué abre', () => {
  test('ningún botón dice sólo «Panel»; en el teléfono «Paciente y casos» cabe junto al nombre del escenario', async ({ page }, info) => {
    const anchos = info.project.name === 'mobile' ? [390, 360] : [info.project.name === 'desktop-1440' ? 1440 : 1280];
    for (const ancho of anchos) {
      await page.setViewportSize({ width: ancho, height: 844 });
      await open(page);
      const rotulos = await page.locator('button:visible').evaluateAll((bs) => bs.map((b) => (b as HTMLElement).innerText.trim()));
      expect(rotulos, `${ancho} px`).not.toContain('Panel');
      const boton = page.locator(info.project.name === 'mobile' ? '#panel-button' : '#teacher-toggle');
      await expect(boton).toHaveAccessibleName('Paciente y casos');
      // Abre y cierra el panel: en escritorio arranca abierto, en el teléfono cerrado.
      const abierto = (await boton.getAttribute('aria-pressed')) === 'true';
      await boton.click();
      await expect(boton).toHaveAttribute('aria-pressed', String(!abierto));
      if (abierto) await expect(page.locator('#instructor')).toBeHidden();
      else await expect(page.locator('#instructor')).toBeVisible();
      if (ancho === 390) {
        // A 390 la cabecera sigue en dos filas: el nombre del escenario, entero, en la fila del logo.
        await hidePanel(page);
        const [logo, contexto] = await Promise.all([page.locator('.wordmark').boundingBox(), page.locator('.app-context').boundingBox()]);
        expect(Math.abs(logo!.y - contexto!.y)).toBeLessThan(12);
        expect(await page.locator('#scenario-name').evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
      }
    }
  });
});

test.describe('FDU-13 · pausar dice sólo pausar', () => {
  test('a 2× el botón dice «Pausar» y luego «Reanudar», sin la velocidad', async ({ page }) => {
    await open(page, { speed: 2 });
    await expect.poll(() => page.evaluate(() => window.__ventila.speed)).toBe(2);
    await expect(page.locator('#sim-pause')).toHaveText('Pausar');
    await page.locator('#sim-pause').click();
    await expect(page.locator('#sim-pause')).toHaveText('Reanudar');
  });
});

test.describe('FDU-12 · el caso de diagnóstico conserva su pregunta', () => {
  test('CC-01: tras «Comprobar» la pregunta sigue a la vista; acertado, el porqué bajo la respuesta', async ({ page }) => {
    await open(page, { scenario: 'CC-01', speed: 4 });
    await showPanel(page, 'case');
    const pregunta = CLINICAL_CASES.find((s) => s.id === 'CC-01')!.clinical!;
    const objetivo = page.locator('#instructor-case .case-goal p');
    await expect(objetivo).toHaveText(pregunta.question);
    const comprobar = page.locator('#instructor-case [data-action="checkCase"]');
    await page.click('[data-case-option="r"]');
    await comprobar.click();
    await expect(page.locator('#instructor-case .case-verdict')).toHaveText('Aún falta');
    await expect(objetivo).toBeVisible();
    await expect(page.locator('#instructor-case details.case-goal-more')).toHaveCount(0);
    // Medir y volver a comprobar: resuelto, con el porqué de la respuesta elegida.
    await hidePanel(page);
    await page.click('[data-action="inspiratory"]');
    await page.click('#hold-run');
    await expect
      .poll(() => page.evaluate(() => window.__ventila.frame?.procedure.last.inspHold?.quality ?? null), { timeout: 20_000 })
      .toBe('valid');
    await page.click('[data-action="closeHold"]');
    await showPanel(page, 'case');
    await expect(comprobar).toHaveText('Comprobar');
    await comprobar.click();
    await expect(page.locator('#instructor-case .case-verdict')).toHaveText('Caso resuelto');
    await expect(objetivo).toBeVisible();
    const elegida = pregunta.options!.find((o) => o.id === 'r')!;
    await expect(page.locator('#instructor-case .case-why')).toHaveText(elegida.why);
    // Justo bajo la respuesta elegida.
    expect(
      await page
        .locator('#instructor-case .case-why')
        .evaluate((p) => (p.previousElementSibling as HTMLElement | null)?.dataset.caseOption ?? null),
    ).toBe('r');
  });
});

test.describe('FDU-11 · los rótulos de la Pva no se pisan', () => {
  test('tras confirmar un VT nuevo, «Antes · Después», «Inicio», «Ppico» y el resto quedan cada uno en su sitio', async ({ page }) => {
    await open(page, { speed: 2 });
    await hidePanel(page);
    await expect.poll(async () => (await frame(page)).breathCount, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
    await page.locator('[data-setting-quick="vt"]').click();
    for (let k = 0; k < 6; k++) await page.locator('[data-action="editPlus"]').click();
    await page.locator('[data-action="confirmEdit"]').click();
    // Una pasada entera del barrido (12 s simulados) con la referencia a la vista: en ningún cuadro se pisan dos rótulos.
    const desde = (await frame(page)).simTimeMs;
    let vistaLeyenda = false;
    while ((await frame(page)).simTimeMs < desde + 13_000) {
      // Letra de 10 px: dos líneas base a menos de 12 px, con los extremos en x cruzados, se tocan.
      const rotulos = await page.evaluate(() => window.__ventila.rotulosPva);
      if (rotulos.some((r) => r.texto === 'Antes · Después')) vistaLeyenda = true;
      const pisados = rotulos.flatMap((a, k) =>
        rotulos.slice(k + 1).flatMap((b) => (a.x0 < b.x1 && a.x1 > b.x0 && Math.abs(a.y - b.y) < 12 ? [`${a.texto} / ${b.texto}`] : [])),
      );
      expect(pisados).toEqual([]);
      await page.waitForTimeout(100);
    }
    expect(vistaLeyenda).toBe(true);
  });
});
