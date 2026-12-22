import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { frame, open, showPanel } from './helpers';

// CG · Curvas grandes: la vista con que abre la app en escritorio. Las tres curvas, seis cifras y los ajustes del modo; el
// equipo completo, a un clic. Cada prueba es una comprobación de «terminado» medida antes en la pantalla del equipo.

const grandes = (page: Page, params: Record<string, string | number> = {}): Promise<void> => open(page, { pantalla: 'curvas', ...params });
const clase = /(^| )curvas-grandes( |$)/;

/** Porcentaje de la ventana que ocupan las curvas. */
const porcentaje = (page: Page): Promise<number> =>
  page.locator('#waves-canvas').evaluate((c) => {
    const r = c.getBoundingClientRect();
    return (100 * r.width * r.height) / (innerWidth * innerHeight);
  });

test.describe('CG · curvas grandes', () => {
  test.skip(({ isMobile }) => isMobile, 'en el teléfono el monitor ya es vertical y las curvas van a todo lo ancho');

  test('es la vista por omisión y a 1366 × 768 las curvas ocupan al menos el 35 % de la pantalla (antes, 13,8 %)', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.addInitScript(() => localStorage.setItem('ventila.prefs', JSON.stringify({ v: 1, welcomed: true })));
    await page.goto('/?seed=1');
    await page.waitForFunction(() => window.__ventila?.frame);
    await expect(page.locator('#workspace')).toHaveClass(clase);
    await expect.poll(() => porcentaje(page)).toBeGreaterThanOrEqual(35);
    // Ocultar el panel agranda las curvas (en el equipo completo no cambiaba nada).
    await page.locator('#teacher-toggle').click();
    await expect.poll(() => porcentaje(page)).toBeGreaterThanOrEqual(50);
    // Ninguna barra de desplazamiento lateral.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });

  test('en una tableta de 800 px las curvas van a todo lo ancho y el panel queda debajo', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 1000 });
    await grandes(page);
    await expect.poll(() => porcentaje(page)).toBeGreaterThanOrEqual(35);
    const [monitor, panel] = await Promise.all(['#monitor', '#instructor'].map((s) => page.locator(s).boundingBox()));
    expect(panel!.y).toBeGreaterThan(monitor!.y + monitor!.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });

  test('el dibujo del lienzo tiene el tamaño de su caja: ni estirado ni recortado', async ({ page }) => {
    await grandes(page);
    const medidas = (): Promise<number[]> =>
      page.locator('#waves-canvas').evaluate((c) => {
        const e = c as HTMLCanvasElement,
          dpr = Math.min(devicePixelRatio || 1, 2);
        return [Math.abs(e.width / dpr - e.offsetWidth), Math.abs(e.height / dpr - e.offsetHeight)];
      });
    await expect.poll(async () => Math.max(...(await medidas()))).toBeLessThanOrEqual(1);
    await page.setViewportSize({ width: 1100, height: 700 });
    await expect.poll(async () => Math.max(...(await medidas()))).toBeLessThanOrEqual(1);
  });

  test('seis cifras, con la ΔP bajo la Pplat, y las flechas las recorren en el orden que se ve', async ({ page }) => {
    await grandes(page);
    const visibles = page.locator('#numeric-grid [data-metric]:visible');
    await expect(visibles).toHaveCount(6);
    const enOrden = await visibles.evaluateAll((els) =>
      els
        .map((e) => ({ k: (e as HTMLElement).dataset.metric, y: e.getBoundingClientRect().y }))
        .sort((a, b) => a.y - b.y)
        .map((x) => x.k),
    );
    expect(enOrden).toEqual(['ppeak', 'pplat', 'driving', 'mve', 'rr', 'vte']);
    await page.locator('#numeric-grid [data-metric="ppeak"]').focus();
    for (const k of enOrden.slice(1)) {
      await page.keyboard.press('ArrowDown');
      await expect(page.locator(`#numeric-grid [data-metric="${k}"]`)).toBeFocused();
    }
  });

  test('una cifra que no está entre las seis aparece mientras alarma', async ({ page }) => {
    await grandes(page);
    const peep = page.locator('#numeric-grid [data-metric="peepe"]');
    await expect(peep).toBeHidden();
    await peep.evaluate((e) => e.classList.add('alarm-value'));
    await expect(peep).toBeVisible();
  });

  test('la fuga sólo se lee cuando la hay (SC-22), no con un circuito estanco', async ({ page }) => {
    await grandes(page, { speed: 8 });
    await expect.poll(async () => (await frame(page)).breathCount, { timeout: 20_000 }).toBeGreaterThanOrEqual(6);
    await expect(page.locator('#numeric-leak')).toBeHidden();
    await grandes(page, { speed: 8, scenario: 'SC-22' });
    await expect(page.locator('#numeric-leak')).toBeVisible({ timeout: 20_000 });
    // Al volver a la exploración libre (SC-01, sin fuga) la línea se va enseguida, sin arrastrar las respiraciones de antes.
    await page.locator('.palette-trigger').click();
    await page.locator('#palette-input').fill('Exploración libre');
    await page.locator('#palette-input').press('Enter');
    await expect(page.locator('#numeric-leak')).toBeHidden();
  });

  test('un ajuste se cambia sin salir: la PEEP pasa de 5 a 6 y el editor no tapa su tecla', async ({ page }) => {
    await grandes(page);
    await page.locator('[data-setting-quick="peep"]').click();
    const editor = page.locator('#quick-editor');
    await expect(editor).toBeVisible();
    const [e, t] = [await editor.boundingBox(), await page.locator('[data-setting-quick="peep"]').boundingBox()];
    expect(e!.y + e!.height).toBeLessThanOrEqual(t!.y + 1);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await frame(page)).settings.peep, { timeout: 15_000 }).toBe(6);
  });

  test('medir la Pplat no tapa las curvas: la ventana de bloqueo queda a su lado', async ({ page }) => {
    await grandes(page, { speed: 4 });
    await page.locator('[data-action="inspiratory"]').first().click();
    await expect(page.locator('#hold-panel')).toBeVisible();
    await expect
      .poll(async () => {
        const [c, p] = [await page.locator('#waves-canvas').boundingBox(), await page.locator('#hold-panel').boundingBox()];
        return p!.x - (c!.x + c!.width);
      })
      .toBeGreaterThanOrEqual(-1);
    await page.locator('#hold-run').click();
    await expect(page.locator('#numeric-grid [data-metric="pplat"] .numeric-value')).toHaveText('15', { timeout: 20_000 });
    await expect(page.locator('#numeric-grid [data-metric="driving"] .numeric-value')).toHaveText(/^10/);
  });

  test('una alarma no mueve las curvas ni su banda las pisa', async ({ page }) => {
    await grandes(page, { scenario: 'SC-09', speed: 8 });
    const antes = await page.locator('#waves-canvas').boundingBox();
    await expect(page.locator('#alarm-band .alarm-msg')).toBeVisible({ timeout: 20_000 });
    const despues = await page.locator('#waves-canvas').boundingBox();
    expect(despues).toEqual(antes);
    const banda = await page.locator('#alarm-band').boundingBox();
    expect(banda!.y + banda!.height).toBeLessThanOrEqual(despues!.y + 1);
  });

  test('en espera y al volver, la disposición es la misma', async ({ page }) => {
    await grandes(page);
    await page.locator('.standby-key').click();
    await page.locator('[data-action="confirmStandby"]').click();
    await expect(page.locator('#standby-overlay')).toBeVisible();
    await page.locator('#standby-overlay button').click();
    await expect.poll(async () => (await frame(page)).ventilation, { timeout: 15_000 }).not.toBe('standby');
    await expect(page.locator('#workspace')).toHaveClass(clase);
  });

  test('«Equipo completo» y «Curvas grandes» van y vuelven; la elección se recuerda al recargar', async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('ventila.prefs')) localStorage.setItem('ventila.prefs', JSON.stringify({ v: 1, welcomed: true }));
    });
    await page.goto('/?seed=1');
    await page.waitForFunction(() => window.__ventila?.frame);
    const boton = page.locator('#screen-toggle');
    await expect(boton).toHaveText('Equipo completo');
    await boton.click();
    await expect(page.locator('#workspace')).not.toHaveClass(clase);
    await expect(page.locator('.monitor-nav')).toBeVisible();
    await expect(page.locator('#gauge-canvas')).toBeVisible();
    await page.reload();
    await page.waitForFunction(() => window.__ventila?.frame);
    await expect(page.locator('#workspace')).not.toHaveClass(clase);
    // Desde otra vista del equipo, «Curvas grandes» vuelve a las curvas.
    await page.locator('[data-view="loops"]').click();
    await expect(boton).toHaveText('Curvas grandes');
    await boton.click();
    await expect(page.locator('#workspace')).toHaveClass(clase);
    await expect.poll(() => page.evaluate(() => window.__ventila.view)).toBe('waves');
  });

  test('una dirección con una pantalla que no existe se avisa y abre la de siempre', async ({ page }) => {
    await grandes(page, { pantalla: 'cine' });
    await expect(page.locator('#engine-banner')).toContainText('pantalla=cine');
    await expect(page.locator('#workspace')).toHaveClass(clase);
  });

  test('la captura PNG es la pantalla del equipo, sin curvas estiradas, y el lienzo vuelve a su tamaño', async ({ page }, info) => {
    await grandes(page, { speed: 8, autopause: 16_000 });
    await page.waitForFunction(() => (window.__ventila.frame?.simTimeMs ?? 0) >= 16_000, null, { timeout: 30_000 });
    const lienzo = (): Promise<number[]> =>
      page.locator('#waves-canvas').evaluate((c) => [(c as HTMLCanvasElement).width, (c as HTMLCanvasElement).height]);
    const antes = await lienzo();
    const [grande] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('f')]);
    expect(await lienzo()).toEqual(antes);
    await page.locator('#screen-toggle').click();
    const [equipo] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('f')]);
    const [a, b] = [info.outputPath('grandes.png'), info.outputPath('equipo.png')];
    await grande.saveAs(a);
    await equipo.saveAs(b);
    expect(fs.readFileSync(a).equals(fs.readFileSync(b))).toBe(true);
  });

  test('el caso y las curvas se ven a la vez: abrir un caso no cambia la vista', async ({ page }) => {
    await grandes(page, { scenario: 'CC-08' });
    await showPanel(page, 'case');
    await expect(page.locator('#instructor')).toContainText('Incomodidad en presión de soporte');
    // Entero, salvo el redondeo de la escala (a 1440 px la proporción medida es 0,99999988).
    await expect(page.locator('#waves-canvas')).toBeInViewport({ ratio: 0.999 });
  });
});
