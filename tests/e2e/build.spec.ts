import { expect, test, type Page } from '@playwright/test';
import { ENGINE_VERSION } from '../../src/engine/version';
import { open } from './helpers';

/** Lleva al Aula desde la paleta, como lo haría quien no tiene un caso abierto. */
async function goToAula(page: Page): Promise<void> {
  await page.locator('.palette-trigger').click();
  await page.locator('#palette-input').fill('Aula: fundamentos');
  await page.locator('#palette-input').press('Enter');
}

test('el build carga los Fundamentos sólo al llegar a ellos y reutiliza su módulo sin red', async ({ page, context }) => {
  const modules: string[] = [];
  page.on('request', (request) => {
    if (/\/teachingView-[^/]+\.js$/.test(new URL(request.url()).pathname)) modules.push(request.url());
  });
  // Ventana baja: el espacio educativo empieza fuera de la vista y no debe cargarse hasta que se llegue a él.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 700 });
  await open(page, { paused: 1 });
  const html = await (await page.request.get('/')).text();
  expect(html).toContain(`id="version-tag">v${ENGINE_VERSION} · Offline`);
  expect(html).not.toContain('%ENGINE_VERSION%');
  expect(modules).toEqual([]);
  await expect(page.locator('#version-tag')).toContainText(`v${ENGINE_VERSION}`);
  await goToAula(page);
  await expect(page.locator('#teaching-body svg').first()).toBeVisible();
  expect(modules).toHaveLength(1);
  await context.setOffline(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('#monitor')).toBeInViewport();
  await goToAula(page);
  await expect(page.locator('#learn-theory')).toBeInViewport();
  await expect(page.locator('#teaching-body svg').first()).toBeVisible();
  expect(modules).toHaveLength(1);
});

test('una carga fallida deja el simulador operativo y permite recuperar los Fundamentos', async ({ page }) => {
  let fail = true;
  await page.route('**/assets/teachingView-*.js', (route) => (fail ? route.abort() : route.continue()));
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 700 });
  await open(page, { paused: 1 });
  await goToAula(page);
  const status = page.locator('#aula-theory-host [role="status"]');
  await expect(status).toContainText('No se pudo cargar');
  await expect(status).toContainText('reiniciará la simulación');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('#monitor')).toBeVisible();
  await page.locator('#sim-pause').click();
  await expect.poll(() => page.evaluate(() => window.__ventila.running)).toBe(true);
  fail = false;
  await goToAula(page);
  // Hasta que cargue la página nueva: con la máquina ocupada, la paleta se abría en la vieja y la recarga la cerraba.
  await Promise.all([page.waitForEvent('load'), status.getByRole('button', { name: 'Recargar página' }).click()]);
  await page.waitForFunction(() => !!window.__ventila?.frame);
  await goToAula(page);
  await expect(page.locator('#teaching-body svg').first()).toBeVisible();
});

test('ARR-01 · si la app no llega a montarse, la pantalla lo dice en vez de parecer un monitor sano', async ({ page }) => {
  // Un fallo al montar (aquí, matchMedia que lanza antes de que exista window.__ventila) dejaba la banda «Sin alarmas»,
  // «Inicializando» y un botón Pausar que no hacía nada.
  await page.addInitScript(() => {
    window.matchMedia = () => {
      throw new Error('fallo de montaje de prueba');
    };
  });
  await page.goto('/?seed=1');
  await expect(page.locator('#engine-banner')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#engine-banner')).toContainText('No se pudo iniciar el simulador');
  await expect(page.locator('#alarm-label')).toHaveText('Sin iniciar');
  await expect(page.locator('#workspace')).toBeVisible();
});

test('ARR-03 · si el programa no se descarga, el aviso sale en el acto y no a los 15 s', async ({ page }) => {
  await page.route('**/assets/index-*.js', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/?seed=1');
  await expect(page.locator('#engine-banner')).toBeVisible({ timeout: 3000 });
  await expect(page.locator('#workspace')).toBeVisible();
});

test('ARR-04 · la página a medio montar no se enseña, y sin JavaScript no queda en blanco', async ({ page, browser, baseURL }) => {
  let soltar = (): void => {};
  const espera = new Promise<void>((resolve) => (soltar = resolve));
  await page.route('**/assets/index-*.js', async (route) => {
    await espera;
    await route.continue();
  });
  await page.goto('/?seed=1', { waitUntil: 'commit' });
  await expect(page.locator('#workspace')).toBeAttached();
  await expect(page.locator('#workspace')).toBeHidden();
  soltar();
  await expect(page.locator('#workspace')).toBeVisible();
  const sinJs = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const otra = await sinJs.newPage();
  await otra.goto('/');
  await expect(otra.locator('#workspace')).toBeVisible();
  await sinJs.close();
});

test('ARR-02 · un escenario mal escrito en la dirección se avisa, y en minúsculas se reconoce', async ({ page }) => {
  await open(page, { scenario: 'cc-03' });
  await expect(page.locator('#scenario-name')).toHaveText('SDRA: volumen corriente protector');
  await open(page, { scenario: 'NO-EXISTE' });
  await expect(page.locator('#engine-banner')).toContainText('scenario=NO-EXISTE');
});
