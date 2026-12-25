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

  test('en una tableta de 800 px las curvas van a todo lo ancho; debajo, el panel del caso y después el Aula', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 1000 });
    await grandes(page, { scenario: 'CC-06' });
    await expect.poll(() => porcentaje(page)).toBeGreaterThanOrEqual(35);
    const [monitor, panel, aula] = await Promise.all(['#monitor', '#instructor', '#learn'].map((s) => page.locator(s).boundingBox()));
    expect(panel!.y).toBeGreaterThan(monitor!.y + monitor!.height);
    // El Aula iba antes y mandaba las preguntas del caso 2.200 px más abajo.
    expect(aula!.y).toBeGreaterThanOrEqual(panel!.y + panel!.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });

  test('en una ventana baja, el nombre del caso trae el panel a la vista', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 700 });
    await grandes(page);
    expect((await page.locator('#instructor').boundingBox())!.y).toBeGreaterThan(600);
    await page.locator('.app-context').click();
    await expect(page.locator('[data-case-id="CC-06"]')).toBeInViewport();
  });

  for (const width of [768, 826])
    test(`a ${width} px la barra cabe en una línea y cada botón recibe su toque`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ baseURL, hasTouch: true, viewport: { width, height: 1024 } });
      const page = await context.newPage();
      await grandes(page, { scenario: 'CC-06' });
      const centros = await page.locator('.app-top button:visible').evaluateAll((els) =>
        els.map((e) => {
          const r = e.getBoundingClientRect();
          return Math.round(r.top + r.height / 2);
        }),
      );
      expect(Math.max(...centros) - Math.min(...centros)).toBeLessThanOrEqual(2);
      // La segunda línea de la barra quedaba bajo «Buscar» y «Paciente y casos»: el toque abría otra cosa.
      await page.locator('#sim-pause').tap({ timeout: 3000 });
      await expect(page.locator('#sim-pause')).toContainText('Reanudar');
      await page.locator('#wave-options-button').tap({ timeout: 3000 });
      await expect(page.locator('#wave-options')).toBeVisible();
      await context.close();
    });

  // − y + medían 29 px, «Cancelar» y «Confirmar» 25 de alto, el deslizador 11 y el aspa del bloqueo 11 × 11.
  for (const [width, height] of [
    [1024, 768],
    [768, 1024],
    [844, 390], // un teléfono en horizontal
  ] as const)
    test(`${width > 800 && height < 700 ? 'pantalla táctil' : 'tableta'} de ${width} × ${height}: ajustar y bloquear con el dedo, con 44 px en cada botón`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: { width, height } });
      const page = await context.newPage();
      await grandes(page);
      const pequenos = (sel: string): Promise<string[]> =>
        page.locator(sel).evaluateAll((els) =>
          els
            .filter((e) => (e as HTMLElement).offsetParent)
            .map((e) => ({ e, r: e.getBoundingClientRect() }))
            .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
            .map(({ e, r }) => `${e.id || e.getAttribute('aria-label') || e.textContent} ${Math.round(r.width)}×${Math.round(r.height)}`),
        );
      const dentro = async (sel: string): Promise<void> => {
        const [caja, monitor] = [(await page.locator(sel).boundingBox())!, (await page.locator('#screen-window').boundingBox())!];
        expect(caja.y).toBeGreaterThanOrEqual(monitor.y);
        expect(caja.x + caja.width).toBeLessThanOrEqual(monitor.x + monitor.width + 1);
        expect(caja.y + caja.height).toBeLessThanOrEqual(monitor.y + monitor.height + 1);
      };
      await page.locator('[data-setting-quick="vt"]').tap();
      expect(await pequenos('#quick-editor :is(button, [type="range"])')).toEqual([]);
      await dentro('#quick-editor');
      await page.locator('#quick-editor .secondary-button').tap();
      await page.locator('.monitor-top [data-action="inspiratory"]').tap();
      expect(await pequenos('#hold-panel :is(button, select)')).toEqual([]);
      await dentro('#hold-panel');
      // Las cifras bajan con la ventana: ninguna queda debajo.
      const [panel, ppico] = [
        (await page.locator('#hold-panel').boundingBox())!,
        (await page.locator('[data-metric="ppeak"] .numeric-label').boundingBox())!,
      ];
      expect(ppico.y).toBeGreaterThanOrEqual(panel.y + panel.height - 1);
      // «Cancelar» no sale bajo el dedo, tampoco en el borde de ▶: un doble toque pedía el bloqueo y lo anulaba.
      const play = (await page.locator('#hold-run').boundingBox())!;
      await page.touchscreen.tap(play.x + 4, play.y + play.height / 2);
      const cancelar = page.locator('#hold-cancel');
      await expect(cancelar).toBeVisible();
      const sale = (await cancelar.boundingBox())!;
      expect(sale.x + sale.width).toBeLessThanOrEqual(play.x + 1);
      expect(await pequenos('#hold-panel button')).toEqual([]);
      await cancelar.tap();
      await expect(cancelar).toBeHidden();
      // En la pantalla del equipo, las siete teclas de vista: cada una con 44 px de ancho para el dedo (medían 24–28, casi pegadas).
      await page.locator('#hold-panel [data-action="closeHold"]').tap();
      await page.locator('#screen-toggle').tap();
      const centros = await page
        .locator('.monitor-nav .nav-key')
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => r.x + r.width / 2));
      expect(centros).toHaveLength(7);
      for (let n = 1; n < centros.length; n++) expect(centros[n]! - centros[n - 1]!).toBeGreaterThanOrEqual(43.5);
      await context.close();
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
    // Con una alarma de verdad: ponerle la clase a mano fallaba a veces, porque el siguiente cuadro del motor la quita.
    await grandes(page, { speed: 4 });
    const peep = page.locator('#numeric-grid [data-metric="peepe"]');
    await expect(peep).toBeHidden();
    await expect(page.locator('.alarm-silence')).toBeHidden();
    // Los límites están a un clic de la banda: «Config. de alarmas» no ocupa la pantalla.
    await page.locator('.alarm-message').click();
    await page.locator('#app-dialog [data-action="alarmSetup"]').click();
    await page.locator('[data-limit="peepeLow"]').fill('8');
    await page.locator('[data-action="confirmLimits"]').click();
    await expect(peep).toBeVisible({ timeout: 20_000 });
    await expect(peep.locator('.numeric-age')).toHaveText('Mín. 8');
    await expect(page.locator('.alarm-silence')).toBeVisible();
  });

  test('ANT · tras bajar el VT, la Ppico y el VTesp dicen «antes…»; y una Pplat medida de nuevo, también', async ({ page }) => {
    await grandes(page, { speed: 4 });
    const nota = (k: string) => page.locator(`#numeric-grid [data-metric="${k}"] .numeric-age`);
    const medir = async (hasta: string): Promise<void> => {
      await page.locator('[data-action="inspiratory"]').first().click();
      await page.locator('#hold-run').click();
      await expect(page.locator('#numeric-grid [data-metric="pplat"] .numeric-value')).toHaveText(hasta, { timeout: 20_000 });
      await page.locator('[data-action="closeHold"]').click();
    };
    await medir('15');
    await expect(nota('ppeak')).toBeEmpty();
    await page.locator('[data-setting-quick="vt"]').click();
    for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(nota('ppeak')).toHaveText('antes 20', { timeout: 20_000 });
    await expect(nota('vte')).toHaveText(/^antes (4[89]|50|51)\d$/);
    // La FR baja sola tras un bloqueo de 3 s (alarga su ciclo): no es efecto del VT y no se compara. Y la Pplat sigue siendo la
    // de antes hasta que se mida otra vez.
    await expect(nota('rr')).toBeEmpty();
    await expect(nota('pplat')).toHaveText(/^hace/);
    await medir('13');
    await expect(nota('pplat')).toHaveText('antes 15');
    // Quitar la curva «Antes» quita también las cifras.
    await page.locator('#wave-aids-toggle').click();
    await expect(nota('ppeak')).toBeEmpty();
  });

  test('con el panel Paciente abierto hay menos de 40 controles a la vista (antes, 49)', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await grandes(page);
    await showPanel(page, 'patient');
    await page.mouse.move(700, 400);
    const aLaVista = (): Promise<number> =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('button,input,select,a')].filter((e) => {
            const r = e.getBoundingClientRect(),
              s = getComputedStyle(e);
            return (
              r.width > 1 &&
              r.height > 1 &&
              s.visibility !== 'hidden' &&
              Number(s.opacity) > 0 &&
              r.top < innerHeight &&
              r.bottom > 0 &&
              !e.classList.contains('skip-link')
            );
          }).length,
      );
    await expect.poll(aLaVista).toBeLessThan(40);
    // El valor se lee; la casilla para escribirlo aparece al llegar a la fila, con el ratón o con el teclado.
    const leido = page.locator('[data-phys-leido="compliance"]');
    const casilla = page.locator('[data-phys-number="compliance"]');
    await expect(leido).toHaveText('50');
    await expect(casilla).toHaveCSS('opacity', '0');
    await page.locator('[data-phys-range="compliance"]').focus();
    await expect(casilla).toHaveCSS('opacity', '1');
    await casilla.fill('30');
    await casilla.press('Enter');
    await expect(leido).toHaveText('30');
    // «Restablecer» se ofrece ahora que hay algo que restablecer, y al usarlo se va.
    await page.locator('#reset-patient').click();
    await expect(leido).toHaveText('50');
    await expect(page.locator('#reset-patient')).toBeHidden();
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
    // Pasar a espera está en el menú: junto a «Pausar» eran dos maneras de parar a la vista.
    await expect(page.locator('.standby-key')).toBeHidden();
    await page.locator('[data-action="menu"]').click();
    await page.locator('#app-dialog [data-action="standby"]').click();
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
