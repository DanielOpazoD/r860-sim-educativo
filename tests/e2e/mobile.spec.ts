import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { expectSafetyMark, frame, open, screenshot, showPanel } from './helpers';

test.describe('NAV móvil · opciones de cabecera', () => {
  test('la cabecera muestra Buscar y ⋯; el menú añade Sesión', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'sólo proyecto móvil');
    await open(page, { instructor: 0 });
    await expect(page.locator('.top-actions button:visible')).toHaveCount(3);
    await expect(page.locator('.palette-trigger')).toBeVisible();
    await expect(page.locator('#more-button')).toBeVisible();
    await expect(page.locator('#panel-button')).toBeVisible();
    await page.locator('#more-button').click();
    await expect(page.locator('#more-menu')).toBeVisible();
    await expect(page.locator('#more-menu [data-action="session"]')).toBeVisible();
    await expect(page.locator('#more-menu [role^="menuitem"]:visible')).toHaveCount(5);
  });
});

// Monitor vertical en teléfono: nada se desplaza de lado, cada cifra queda a la vista y sigue siendo legible.
test.describe('VIS-03 móvil · monitor vertical y editor fuera del monitor', () => {
  test.skip(({ isMobile }) => !isMobile, 'sólo proyecto móvil');

  /** Escala efectiva del monitor (transform) para convertir tamaños CSS en píxeles de pantalla. */
  const escala = (page: Page): Promise<number> =>
    page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('#monitor')!).transform).a);

  test('sin desbordamiento; seis cifras legibles y las nueve teclas de ajuste a la vista; el editor, abajo, no tapa las curvas', async ({
    page,
  }, info) => {
    await open(page, { autopause: 8000, speed: 4, instructor: 0 });
    await page.waitForFunction(() => (window.__ventila.frame as { simTimeMs: number }).simTimeMs >= 8000);
    await expectSafetyMark(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    // Antes #numeric-grid empezaba en x = 419 con la zona visible acabando en 392: la columna entera fuera de pantalla.
    const cifras = (): Promise<{ clave: string; x: number; right: number; width: number }[]> =>
      page.$$eval('#numeric-grid .numeric', (els) =>
        els
          .filter((e) => (e as HTMLElement).offsetParent)
          .map((e) => ({ clave: (e as HTMLElement).dataset.metric!, r: e.getBoundingClientRect() }))
          .sort((a, b) => a.r.y - b.r.y || a.r.x - b.r.x)
          .map(({ clave, r }) => ({ clave, x: r.x, right: r.right, width: r.width })),
      );
    const cajas = await cifras();
    expect(cajas.map((c) => c.clave)).toEqual(['ppeak', 'pplat', 'driving', 'vte', 'mve', 'rr']);
    const ancho = await page.evaluate(() => window.innerWidth);
    for (const c of cajas) {
      expect(c.x).toBeGreaterThanOrEqual(-1);
      expect(c.right).toBeLessThanOrEqual(ancho + 1);
      expect(c.width).toBeGreaterThan(60);
    }
    // Legible de verdad: el valor mide ≥ 16 px en pantalla (descarta el falso arreglo de encoger), y lo demás ≥ 8,5: el nombre
    // de la cifra medía 7, su unidad 6 y el de la tecla 6,6.
    const k = await escala(page);
    const letra = (sel: string): Promise<number> =>
      page
        .locator(sel)
        .first()
        .evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect((await letra('#numeric-grid .numeric-value')) * k).toBeGreaterThanOrEqual(16);
    for (const sel of ['.numeric-label', '.numeric-unit', '.quick-key small', '.quick-key em', '.alarm-message small'])
      expect((await letra(sel)) * k, sel).toBeGreaterThanOrEqual(8.5);
    // Las curvas se escriben con 10 px o más, en un lienzo dibujado más pequeño que su caja.
    const enLienzo = await page.$eval('#waves-canvas', (c) => {
      const e = c as HTMLCanvasElement;
      return e.getBoundingClientRect().width / (e.width / Math.min(devicePixelRatio, 2));
    });
    expect(10 * enLienzo).toBeGreaterThanOrEqual(8.5);
    // Con trece cifras no se veía ninguna tecla de ajuste sin bajar la página.
    expect(await page.$$eval('.quick-key', (els) => els.filter((e) => e.getBoundingClientRect().bottom <= innerHeight + 1).length)).toBe(9);
    // El monitor queda dentro de su ventana y las curvas conservan su proporción.
    const [mon, win, lienzo] = await page.evaluate(() =>
      ['#monitor', '#screen-window', '#waves-canvas'].map((sel) => {
        const r = document.querySelector(sel)!.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, right: r.right, width: r.width, height: r.height };
      }),
    );
    expect(mon!.bottom).toBeLessThanOrEqual(win!.bottom + 2);
    expect(mon!.right).toBeLessThanOrEqual(win!.right + 2);
    expect(Math.abs(lienzo!.width / lienzo!.height - 400 / 300)).toBeLessThan(0.01 * (400 / 300));
    // Editor de ajustes fuera del monitor, legible.
    await page.locator('[data-setting-quick="vt"]').tap();
    await expect(page.locator('#quick-editor')).toBeVisible();
    await expect(page.locator('#quick-editor')).toHaveClass(/mobile-editor/);
    const box = await page.locator('#quick-value').boundingBox();
    expect(box!.height).toBeGreaterThan(30);
    // En el centro tapaba el 83 % de las curvas, y enfocar el campo saca el teclado.
    const editor = await page.locator('#quick-editor').boundingBox();
    expect(editor!.y).toBeGreaterThanOrEqual((await page.locator('#waves-canvas').boundingBox())!.y + lienzo!.height);
    await expect(page.locator('#quick-value')).not.toBeFocused();
    // «Ajuste confirmado» sale encima del editor siguiente, no sobre su aviso de error.
    await page.locator('#quick-editor [data-action="editPlus"]').tap();
    await page.locator('#quick-editor [data-action="confirmEdit"]').tap();
    await page.locator('[data-setting-quick="vt"]').tap();
    const aviso = await page.locator('.toast').first().boundingBox();
    expect(aviso!.y + aviso!.height).toBeLessThanOrEqual((await page.locator('#quick-editor').boundingBox())!.y);
    await page.keyboard.press('Escape');
    await expect(page.locator('#quick-editor')).toBeHidden();
    // «Modo y ajustes» baja hasta el final de la pantalla del equipo: con el alto de las curvas se veía un 30 % menos.
    await page.locator('.mode-key').tap();
    const [ventana, pantalla] = [(await page.locator('#app-dialog').boundingBox())!, (await page.locator('#screen-window').boundingBox())!];
    expect(
      Math.abs(ventana.y + ventana.height - Math.min(pantalla.y + pantalla.height, page.viewportSize()!.height - 8)),
    ).toBeLessThanOrEqual(2);
    await page.keyboard.press('Escape');
    // Las trece siguen en «Personalizar vista», que deja ver la Pva y el Flujo; lo elegido se recuerda.
    await page.locator('#wave-options-button').tap();
    const vista = await page.locator('#wave-options').boundingBox();
    expect(vista!.y).toBeGreaterThanOrEqual((await page.locator('#waves-canvas').boundingBox())!.y + (lienzo!.height * 2) / 3 - 1);
    await page.locator('#numeric-density label').first().tap();
    await page.locator('#view-options-close').tap();
    expect(await cifras()).toHaveLength(13);
    await page.reload();
    await page.waitForFunction(() => window.__ventila?.frame);
    expect(await cifras()).toHaveLength(13);
    await screenshot(page, info, 'vis-03-mobile');
  });

  // Medir y ajustar es el trabajo de la sesión: la ventana de bloqueo tapaba las teclas y había que cerrarla para cambiar algo.
  test('con la ventana de bloqueo abierta se llega a todas las teclas de ajuste, y los avisos salen sobre ella', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await open(page, { scenario: 'SC-01', instructor: 0 });
    await page.locator('[data-setting-quick="peep"]').tap();
    await page.locator('#quick-editor [data-action="editPlus"]').tap();
    await page.locator('#quick-editor [data-action="confirmEdit"]').tap();
    await page.locator('.monitor-top [data-action="inspiratory"]').tap();
    const bloqueo = page.locator('#hold-panel');
    await expect(bloqueo).toBeVisible();
    const aviso = (await page.locator('.toast').first().boundingBox())!;
    expect(aviso.y + aviso.height).toBeLessThanOrEqual((await bloqueo.boundingBox())!.y);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const borde = (await bloqueo.boundingBox())!.y;
    const teclas = await page.$$eval('.quick-key', (els) => els.map((e) => e.getBoundingClientRect().bottom));
    expect(teclas).toHaveLength(9);
    expect(Math.max(...teclas)).toBeLessThanOrEqual(borde);
    // La ventana del ajuste sale encima de la del bloqueo, no detrás: se cambia y se confirma. También la segunda vez.
    await expect.poll(async () => (await frame(page)).settings.peep, { timeout: 15_000 }).toBe(6);
    for (const [clave, tecla] of [
      ['fio2', 'editPlus'],
      ['peep', 'editMinus'],
    ] as const) {
      const antes = (await frame(page)).settings[clave] as number;
      await page.locator(`[data-setting-quick="${clave}"]`).tap();
      await page.locator(`#quick-editor [data-action="${tecla}"]`).tap();
      const editor = (await page.locator('#quick-editor').boundingBox())!;
      for (const otro of await page.locator('.toast').all()) {
        const caja = await otro.boundingBox();
        if (caja) expect(caja.y + caja.height, clave).toBeLessThanOrEqual(editor.y + 0.5);
      }
      await page.locator('#quick-editor [data-action="confirmEdit"]').tap();
      await expect.poll(async () => (await frame(page)).settings[clave], { timeout: 15_000 }).not.toBe(antes);
    }
    await expect(bloqueo).toBeVisible();
  });

  test('sin cerrar el editor se llega a todas las teclas, y con los mandos protegidos el bloqueo tampoco responde', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await open(page, { scenario: 'SC-01', instructor: 0 });
    await page.locator('[data-setting-quick="peep"]').tap();
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const borde = (await page.locator('#quick-editor').boundingBox())!.y;
    const teclas = await page.$$eval('.quick-key', (els) => els.map((e) => e.getBoundingClientRect().bottom));
    expect(Math.max(...teclas)).toBeLessThanOrEqual(borde);
    await page.keyboard.press('Escape');
    // La ventana de bloqueo cuelga de la página y no del monitor: la protección no la alcanzaba.
    await page.locator('.monitor-top [data-action="inspiratory"]').tap();
    await page.locator('#lock-key').tap();
    await page.locator('#hold-run').tap();
    await expect(page.locator('.toast').last()).toContainText('Mandos protegidos');
    expect((await frame(page)).procedure.hold).toBeFalsy();
    await expect(page.locator('#hold-cancel')).toBeHidden();
  });

  /** La ayuda de cada campo, justo bajo él y a todo lo ancho de su rejilla. */
  const ayudas = async (page: Page, rejilla: string, campos: string[], ancho: number): Promise<void> => {
    for (const campo of campos) {
      await page.locator(campo).focus();
      const [ayuda, caja, todo] = await page.locator(campo).evaluate((e, r) => {
        const f = e.closest('.contextual-field')!;
        return [f.querySelector('.contextual-help')!, f, e.closest(r)!].map((x) => {
          const b = x.getBoundingClientRect();
          return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
        });
      }, rejilla);
      expect(Math.abs(ayuda!.left - todo!.left), `${campo} a ${ancho}`).toBeLessThanOrEqual(1);
      expect(Math.abs(ayuda!.right - todo!.right), `${campo} a ${ancho}`).toBeLessThanOrEqual(1);
      expect(Math.abs(ayuda!.top - caja!.bottom), `${campo} a ${ancho}`).toBeLessThanOrEqual(6);
    }
  };

  test('la ayuda de un campo se lee entera bajo él, también la de la columna derecha', async ({ page }) => {
    for (const [width, height] of [
      [390, 844],
      [320, 568],
    ] as const) {
      await page.setViewportSize({ width, height });
      await open(page, { scenario: 'SC-01', instructor: 0 });
      await page.locator('.mode-key').tap();
      await ayudas(
        page,
        '.settings-grid',
        ['fio2', 'peep', 'rr', 'ie', 'plimit'].map((c) => `#setting-${c}`),
        width,
      );
      // Al desplazar, las pestañas de los modos quedan por encima de la ayuda.
      await page.locator('#setting-peep').focus();
      const tapada = await page.evaluate(() => {
        const pestanas = document.querySelector('.device-dialog .mode-selector')!;
        const ayuda = document.querySelector('#setting-peep')!.closest('.contextual-field')!.querySelector('.contextual-help')!;
        const lista = document.querySelector('#dialog-content')!;
        lista.scrollTop += ayuda.getBoundingClientRect().top - pestanas.getBoundingClientRect().top - 10;
        const p = pestanas.getBoundingClientRect(),
          a = ayuda.getBoundingClientRect(),
          y = Math.max(p.top, a.top) + 5;
        return {
          cruzan: a.top < p.bottom && a.bottom > p.top,
          encima: !!document.elementFromPoint(p.left + 30, y)?.closest('.mode-selector'),
        };
      });
      expect(tapada).toEqual({ cruzan: true, encima: true });
    }
  });

  test('en los límites de alarma, la ayuda de los mínimos y de los máximos se lee entera', async ({ page }) => {
    await open(page, { scenario: 'SC-01', instructor: 0 });
    await page.locator('#monitor [data-action="alarmSetup"]').first().tap();
    await ayudas(
      page,
      '.alarm-edit-grid',
      ['vteLow', 'vteHigh', 'fio2Low', 'ppeakLow'].map((c) => `[data-limit="${c}"]`),
      390,
    );
  });

  test('a 320 px, durante el bloqueo caben «Cancelar», de 44 px, y las dos cifras con su unidad', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page, { scenario: 'SC-01', instructor: 0 });
    await page.locator('.monitor-top [data-action="inspiratory"]').tap();
    // «Cancelar» salía bajo el dedo: un doble toque en ▶ pedía el bloqueo y lo anulaba.
    const play = (await page.locator('#hold-run').boundingBox())!;
    const dedo = [play.x + play.width / 2, play.y + play.height / 2] as const;
    await page.touchscreen.tap(...dedo);
    const cancelar = page.locator('#hold-cancel');
    await expect(cancelar).toBeVisible();
    await page.touchscreen.tap(...dedo);
    await page.waitForTimeout(300);
    expect((await frame(page)).procedure.hold).toBeTruthy();
    await expect(cancelar).toBeVisible();
    expect((await cancelar.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const panel = (await page.locator('#hold-panel').boundingBox())!;
    for (const id of ['#hold-value-unit', '#hold-second-unit']) {
      const unidad = (await page.locator(id).boundingBox())!;
      expect(unidad.x + unidad.width, id).toBeLessThanOrEqual(panel.x + panel.width);
    }
    await cancelar.tap();
    await expect(cancelar).toBeHidden();
    await expect(page.locator('#hold-duration')).toBeVisible();
  });

  test('a las seis cifras se suma la fuga cuando la hay (SC-22) y la que alarma', async ({ page }) => {
    await open(page, { scenario: 'SC-01', instructor: 0, speed: 8 });
    await expect.poll(async () => (await frame(page)).breathCount, { timeout: 20_000 }).toBeGreaterThanOrEqual(3);
    await expect(page.locator('#numeric-leak')).toBeHidden();
    await expect(page.locator('#numeric-grid [data-metric="peepe"]')).toBeHidden();
    // Con la PEEP en 5, un mínimo de 7 la hace alarmar.
    await page.locator('#monitor [data-action="alarmSetup"]').first().tap();
    await page.fill('[data-limit="peepeLow"]', '7');
    await page.locator('[data-action="confirmLimits"]').tap();
    await expect(page.locator('#numeric-grid [data-metric="peepe"]')).toBeVisible({ timeout: 20_000 });
    await open(page, { scenario: 'SC-22', instructor: 0, speed: 8 });
    const fuga = page.locator('#numeric-leak');
    await expect(fuga).toBeVisible({ timeout: 20_000 });
    await expect(fuga).toHaveText(/^Fuga % \d+$/);
    const caja = (await fuga.boundingBox())!;
    expect(caja.x + caja.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  });

  test('a 320 px las cinco velocidades caben enteras', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page, { scenario: 'SC-01', instructor: 0 });
    await page.locator('#wave-options-button').tap();
    const cajas = await page.$$eval('.speed-option', (els) =>
      els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.x, right: r.right, width: r.width })),
    );
    expect(cajas).toHaveLength(5);
    const menu = (await page.locator('#wave-options').boundingBox())!;
    for (const c of cajas) {
      expect(c.right).toBeLessThanOrEqual(menu.x + menu.width);
      expect(c.width).toBeGreaterThanOrEqual(40);
    }
  });

  test('en Bucles, la barra para cambiar de vista queda en la pantalla', async ({ page }) => {
    for (const [width, height] of [
      [390, 844],
      [430, 932],
    ] as const) {
      await page.setViewportSize({ width, height });
      await open(page, { scenario: 'SC-01', instructor: 0 });
      await page.locator('.nav-key[data-view="loops"]').tap();
      await expect(page.locator('#fv-canvas')).toBeVisible();
      await expect.poll(async () => Math.round(await page.evaluate(() => scrollY)), `${width}`).toBe(0);
      const barra = (await page.locator('.nav-key[data-view="waves"]').boundingBox())!;
      expect(barra.y + barra.height, `${width}`).toBeLessThanOrEqual(height);
    }
  });

  // El teclado del teléfono deja la mitad de la pantalla: a la altura del monitor quedaban 113 px para los campos.
  test('con el teclado abierto, «Modo y ajustes» sube hasta arriba y deja sitio a los campos', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await open(page, { scenario: 'SC-01', instructor: 0 });
    await page.locator('.mode-key').tap();
    await expect(page.locator('#app-dialog')).toBeVisible();
    await page.setViewportSize({ width: 390, height: 328 });
    await expect.poll(async () => (await page.locator('#app-dialog').boundingBox())!.y).toBeLessThanOrEqual(8);
    expect(await page.$eval('#dialog-content', (e) => e.clientHeight)).toBeGreaterThanOrEqual(180);
    // El teclado sale después de tocar el campo: el que se escribe sigue a la vista cuando la ventana encoge.
    for (const campo of ['peep', 'pressureTrigger']) {
      await page.setViewportSize({ width: 390, height: 664 });
      await page.locator(`#setting-${campo}`).focus();
      await page.locator(`#setting-${campo}`).evaluate((e) => e.scrollIntoView({ block: 'end' }));
      await page.setViewportSize({ width: 390, height: 328 });
      await expect
        .poll(() =>
          page.locator(`#setting-${campo}`).evaluate((e) => {
            const [r, c] = [e.getBoundingClientRect(), document.querySelector('#dialog-content')!.getBoundingClientRect()];
            return r.top >= c.top - 1 && r.bottom <= c.bottom + 1;
          }),
        )
        .toBe(true);
    }
  });

  test('en ninguno de los tres modos se sale de su tecla el nombre de un ajuste', async ({ page }) => {
    for (const scenario of ['SC-01', 'SC-13', 'CC-06'])
      for (const width of [360, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await open(page, { scenario, instructor: 0 });
        const salidos = await page.$$eval('.quick-key small', (els) =>
          els.filter((e) => e.getBoundingClientRect().width > e.parentElement!.getBoundingClientRect().width).map((e) => e.textContent),
        );
        expect(salidos, `${scenario} a ${width}`).toEqual([]);
      }
  });

  test('datos grandes: los seis valores a la vista en dos columnas; bucles apilados; la alarma no se recorta', async ({ page }, info) => {
    await open(page, { scenario: 'SC-09', autopause: 20000, speed: 4, instructor: 0 });
    await page.waitForFunction(() => (window.__ventila.frame as { simTimeMs: number }).simTimeMs >= 20000, null, { timeout: 25_000 });
    expect((await frame(page)).alarmBar.color).toBe('red');
    const recorte = await page.$eval('#alarm-label', (e) => e.scrollHeight - e.clientHeight);
    expect(recorte).toBeLessThanOrEqual(1);
    await page.locator('#monitor .nav-key[data-view="basic"]').tap();
    const grandes = await page.$$eval('#big-metrics .big-numeric', (els) =>
      els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.x, right: r.right })),
    );
    const ancho = await page.evaluate(() => window.innerWidth);
    expect(grandes.length).toBe(6);
    for (const g of grandes) {
      expect(g.x).toBeGreaterThanOrEqual(-1);
      expect(g.right).toBeLessThanOrEqual(ancho + 1);
    }
    await screenshot(page, info, 'vis-09-mobile-basic', { view: 'basic', scenario: 'SC-09' });
    await page.locator('#monitor .nav-key[data-view="loops"]').tap();
    const bucles = await page.$$eval('#view-loops canvas', (els) =>
      els.map((e) => e.getBoundingClientRect()).map((r) => ({ top: r.top, right: r.right })),
    );
    expect(bucles.length).toBe(2);
    expect(bucles[1]!.top).toBeGreaterThan(bucles[0]!.top + 50); // apilados, no lado a lado
    for (const b of bucles) expect(b.right).toBeLessThanOrEqual(ancho + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
});

test.describe('Vista por omisión: ventana de 12 s y velocidad 2× en todos los anchos', () => {
  test('la captura PNG es la misma desde Curvas, Bucles y Tabla, y las curvas vuelven a su tamaño', async ({ page }, info) => {
    await open(page, { speed: 8, autopause: 16_000 });
    await page.waitForFunction(() => (window.__ventila.frame?.simTimeMs ?? 0) >= 16_000, null, { timeout: 30_000 });
    const lienzo = (): Promise<number[]> =>
      page.locator('#waves-canvas').evaluate((c) => [(c as HTMLCanvasElement).width, (c as HTMLCanvasElement).height]);
    const capturar = async (vista: string): Promise<Buffer> => {
      await page.locator(`.nav-key[data-view="${vista}"]`).click();
      const antes = await lienzo();
      const [descarga] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('f')]);
      expect(await lienzo()).toEqual(antes);
      const ruta = info.outputPath(`${vista}.png`);
      await descarga.saveAs(ruta);
      return fs.readFileSync(ruta);
    };
    const curvas = await capturar('waves');
    for (const vista of ['loops', 'data', 'basic']) expect((await capturar(vista)).equals(curvas), vista).toBe(true);
  });

  test('la ventana arranca en 12 s y el tiempo a 2×', async ({ page }) => {
    await open(page, { instructor: 0 }, { appDefaults: true });
    await expect(page.locator('#wave-window input[value="12"]')).toBeChecked();
    await expect(page.locator('.speed-option[data-speed="2"]')).toHaveAttribute('aria-checked', 'true');
    expect(await page.evaluate(() => window.__ventila.speed)).toBe(2);
  });
});

test('con una red lenta, el hueco del equipo dice «Cargando…» tras un segundo y lo quita al montarse', async ({ page }) => {
  await page.route('**/assets/*.js', async (ruta) => {
    await new Promise((listo) => setTimeout(listo, 3000));
    await ruta.continue();
  });
  await page.goto('/', { waitUntil: 'commit' });
  // El rótulo está desde el primer cuadro, sin verse: en una carga normal no llega a parpadear.
  const alPrincipio = await page.waitForFunction(() => {
    const rotulo = getComputedStyle(document.body, '::after');
    return rotulo.content === '"Cargando…"' && rotulo.visibility;
  });
  expect(await alPrincipio.jsonValue()).toBe('hidden');
  await page.waitForFunction(() => getComputedStyle(document.body, '::after').visibility === 'visible');
  expect(await page.evaluate(() => !!window.__ventila)).toBe(false);
  await page.waitForFunction(() => window.__ventila);
  expect(await page.evaluate(() => getComputedStyle(document.body, '::after').content)).toBe('none');
});

test.describe('VIS-10 móvil · bisel y vistas sin desbordamiento', () => {
  test.skip(({ isMobile }) => !isMobile, 'sólo proyecto móvil');

  test('sin desborde al cargar, abrir Menú y cambiar cada vista', async ({ page }) => {
    await open(page, { instructor: 0 });

    const comprobarGeometríaMóvil = async () => {
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      const medición = await page.evaluate(() => {
        const bisel = document.querySelector('.bezel-bottom')!.getBoundingClientRect();
        const perilla = document.querySelector('#trim-knob')!.getBoundingClientRect();
        const pantalla = document.querySelector('#screen-window')!.getBoundingClientRect();
        const transform = document.querySelector<HTMLElement>('#monitor')!.style.transform;
        const escalaMonitor = Number(transform.match(/^scale\(([^)]+)\)$/)?.[1]);
        const barraEl = document.querySelector('.signal-toolbar')!;
        const barra = barraEl.getBoundingClientRect();
        const teclas = [...document.querySelectorAll('.bezel-bottom .hard-key')].map((el) => {
          const { width, height } = el.getBoundingClientRect();
          return { width, height };
        });
        return {
          innerWidth,
          clientWidth: document.documentElement.clientWidth,
          scrollWidth: document.documentElement.scrollWidth,
          screenWidth: pantalla.width,
          monitorScale: escalaMonitor,
          biselRight: bisel.right,
          perillaRight: perilla.right,
          barraRight: barra.right,
          barraClientWidth: barraEl.clientWidth,
          barraScrollWidth: barraEl.scrollWidth,
          barraHeight: barra.height,
          teclas,
        };
      });
      expect(medición.scrollWidth).toBeLessThanOrEqual(medición.clientWidth);
      expect(medición.innerWidth).toBe(medición.clientWidth);
      expect(medición.screenWidth).toBeGreaterThanOrEqual(medición.innerWidth - 24);
      if (medición.innerWidth === 360) expect(medición.monitorScale).toBeGreaterThanOrEqual(0.55);
      expect(medición.perillaRight).toBeLessThanOrEqual(medición.biselRight - 6);
      expect(medición.barraRight).toBeLessThanOrEqual(medición.clientWidth);
      expect(medición.barraScrollWidth).toBeLessThanOrEqual(medición.barraClientWidth + 1);
      expect(medición.barraHeight).toBeLessThan(60);
      expect(medición.teclas.every(({ width, height }) => width >= 30 && height >= 30)).toBe(true);
    };

    await comprobarGeometríaMóvil();
    for (const viewport of [
      { width: 360, height: 780 },
      { width: 390, height: 844 },
      { width: 412, height: 915 },
    ]) {
      await page.setViewportSize(viewport);
      await comprobarGeometríaMóvil();

      await page.locator('[data-action="menu"]').tap();
      await expect(page.locator('#app-dialog')).toBeVisible();
      await comprobarGeometríaMóvil();
      await page.keyboard.press('Escape');
      await expect(page.locator('#app-dialog')).toBeHidden();

      for (const botón of await page.locator('#monitor .nav-key[data-view]').all()) {
        const vista = await botón.getAttribute('data-view');
        await botón.tap();
        await expect.poll(() => page.evaluate(() => window.__ventila.view)).toBe(vista);
        await comprobarGeometríaMóvil();
        // «Tendencias» medía 934 px lógicos: su mitad derecha, la banda de alarmas y el reloj quedaban fuera, sin poder llegar.
        const fuera = await page.evaluate(() => {
          const borde = document.querySelector('#screen-window')!.getBoundingClientRect().right + 1;
          return [...document.querySelectorAll('.device-view.active *, .monitor-top > *, .monitor-nav > *, .quick-key')]
            .filter((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > borde)
            .map((e) => e.id || e.className);
        });
        expect(fuera, `${vista} a ${viewport.width}`).toEqual([]);
      }
      // Las siete teclas de vista: separadas y con 44 px o más de sitio para el dedo cada una (medían 23 y estaban pegadas).
      const centros = await page
        .locator('.monitor-nav .nav-key')
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => r.x + r.width / 2));
      for (let n = 1; n < centros.length; n++) expect(centros[n]! - centros[n - 1]!).toBeGreaterThanOrEqual(44);
    }
  });

  test('sin caso arranca con el panel cerrado; al entrar a un caso, su hoja se abre sola', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await open(page, { scenario: 'SC-02' });
    await expect(page.locator('.mobile-toolbar')).toHaveCount(0);
    await expect(page.locator('#panel-button')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#instructor')).toBeHidden();
    // Sin caso, el espacio educativo no se muestra hasta que se pide (FDU-08).
    await expect(page.locator('#learn')).toBeHidden();
    // En un caso empieza bajo el equipo: nada se interpone entre la cabecera y el ventilador.
    await open(page, { scenario: 'CC-01' });
    const [equipo, aula] = await Promise.all([page.locator('#device-shell').boundingBox(), page.locator('#learn').boundingBox()]);
    expect(aula!.y).toBeGreaterThan(equipo!.y + equipo!.height);
    // Quien entra por el enlace de un caso ve qué se le pide sin buscar el panel…
    await expect(page.locator('.case-vignette')).toBeInViewport();
    // …salvo que el enlace o su propia elección digan lo contrario.
    await open(page, { scenario: 'CC-01', instructor: 0 });
    await expect(page.locator('#instructor')).toBeHidden();
    await page.evaluate(() => localStorage.setItem('ventila.prefs', JSON.stringify({ v: 1, welcomed: true, instructorVisible: false })));
    await open(page, { scenario: 'CC-01' });
    await expect(page.locator('#instructor')).toBeHidden();
  });

  test('con la hoja abierta se ven Pva y Flujo; las respuestas miden 44 px y «Comprobar» se alcanza', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, { scenario: 'CC-06' });
    const [curvas, hoja] = await Promise.all(['#waves-canvas', '#instructor'].map((s) => page.locator(s).boundingBox()));
    expect(hoja!.y).toBeGreaterThanOrEqual(curvas!.y + (curvas!.height * 2) / 3);
    const altos = await page.locator('.case-option').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    expect(altos.length).toBeGreaterThan(1);
    expect(Math.min(...altos)).toBeGreaterThanOrEqual(44);
    await page.locator('[data-action="checkCase"]').tap();
    await expect(page.locator('.case-verdict')).toBeVisible();
  });

  // La hoja del caso se abre sola y tapaba «Confirmar» e «Iniciar»: con un caso no se podía aplicar un ajuste ni medir.
  test('con la hoja del caso abierta, el editor y el bloqueo quedan encima: se confirma un ajuste y se inicia', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, { scenario: 'CC-06' });
    await expect(page.locator('#instructor')).toBeVisible();
    await page.locator('[data-setting-quick="psupport"]').tap();
    await page.locator('#quick-value').fill('14');
    await page.locator('[data-action="confirmEdit"]').tap();
    await expect.poll(async () => (await frame(page)).settings.psupport, { timeout: 15_000 }).toBe(14);
    await page.locator('.monitor-top [data-action="expiratory"]').tap();
    await page.locator('#hold-run').tap();
    await expect(page.locator('#hold-cancel')).toBeVisible();
    await expect(page.locator('#instructor')).toBeVisible();
  });

  // Medido, el panel seguía sobre la hoja y tapaba «Comprobar» y la lista.
  test('medido el bloqueo, tocar la hoja del caso cierra su panel: «Comprobar» y su resultado quedan a la vista', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await open(page, { scenario: 'CC-02', speed: 4 });
    const panel = page.locator('#hold-panel');
    await page.locator('.monitor-top [data-action="expiratory"]').tap();
    await page.locator('#hold-duration').selectOption('6'); // con 3 s, la meseta de este EPOC no se asienta
    await page.locator('#hold-run').tap();
    await expect(page.locator('#hold-cancel')).toBeVisible();
    // Con el bloqueo en marcha, tocar la hoja no lo pierde de vista.
    await page.locator('#instructor').dispatchEvent('pointerdown');
    await expect(panel).toBeVisible();
    await expect(page.locator('#hold-value')).toHaveText(/\d/, { timeout: 20_000 });
    // La cabecera de la hoja asoma sobre el panel.
    await page.locator('#instructor [data-instructor="case"]').tap();
    await expect(panel).toBeHidden();
    await page.locator('#instructor-case [data-action="checkCase"]').tap();
    await expect(page.locator('#instructor-case .case-criteria')).toBeInViewport({ ratio: 1 });
    // El aviso sale sobre la hoja, no encima de los criterios.
    const aviso = (await page.locator('#toast-stack .toast').last().boundingBox())!;
    expect(aviso.y + aviso.height).toBeLessThanOrEqual((await page.locator('#instructor').boundingBox())!.y + 0.5);
  });

  test('la hoja del panel docente abre, cierra con el botón o Escape y devuelve el foco', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await open(page, { scenario: 'SC-02' });
    const preferences = await page.evaluate(() => localStorage.getItem('ventila.prefs'));
    const alto = page.viewportSize()!.height;
    const panel = page.locator('#instructor');
    const button = page.locator('#panel-button');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(button).toHaveClass(/active/);
    await expect(panel).toBeVisible();
    await expect(page.locator('[data-instructor="patient"]')).toBeFocused();
    expect((await panel.boundingBox())!.y).toBeGreaterThanOrEqual(alto * 0.5);
    await page.locator('#instructor-close').click();
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect(button).not.toHaveClass(/active/);
    await expect(panel).toBeHidden();
    await expect(button).toBeFocused();
    await button.click();
    await page.keyboard.press('Escape');
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect(panel).toBeHidden();
    await expect(button).toBeFocused();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('ventila.prefs'))).toBe(preferences);
  });

  test('Paciente conserva targets táctiles; la mecánica avanzada se abre a pantalla completa sobre la hoja', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, { scenario: 'SC-02' });
    await showPanel(page, 'patient');

    await expect(page.locator('#flyout-advanced')).toBeHidden();
    // «Restablecer» aparece cuando el paciente deja de ser el del escenario.
    await expect(page.locator('#reset-patient')).toBeHidden();
    await page.locator('[data-phys-step="compliance"][data-direction="1"]').click();
    await expect(page.locator('#reset-patient')).toBeVisible();
    const targets = page.locator(
      '#patient-profiles .profile-chip, #patient-controls [data-phys-step], #undo-event, [data-action="resetPatient"], [data-flyout]',
    );
    await expect(targets).toHaveCount(17);
    const heights = await targets.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);

    const sheet = page.locator('#instructor');
    await sheet.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(page.locator('[data-flyout="advanced"]')).toBeInViewport();
    await page.locator('[data-flyout="advanced"]').click();
    const panel = page.locator('#flyout-advanced');
    await expect(panel).toBeVisible();
    const caja = (await panel.boundingBox())!;
    expect(caja.width).toBeGreaterThanOrEqual(389);
    await page.locator('#flyout-advanced [data-flyout-close]').click();
    await expect(panel).toBeHidden();
  });

  test('la hoja vuelve a la columna del panel al ensanchar el viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, { scenario: 'SC-02' });
    const panel = page.locator('#instructor');
    await page.locator('#panel-button').click();
    await expect(panel).toHaveCSS('position', 'fixed');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(panel).toBeVisible();
    await expect(panel).toHaveCSS('position', 'sticky');
    await expect(page.locator('#instructor-close')).toBeHidden();
  });
});

test.describe('NAV móvil · la barra de señal vive en la cabecera fija', () => {
  test.skip(({ isMobile }) => !isMobile, 'sólo proyecto móvil');

  test('nada flota sobre los ajustes: Pausar y Personalizar quedan en la cabecera, siempre a la vista', async ({ page }) => {
    await open(page, { instructor: 0 });
    const toolbar = page.locator('.app-top .signal-toolbar');
    await expect(toolbar).toBeVisible();
    await expect(page.locator('#scenario-name')).toBeVisible();
    await expect(page.locator('#scenario-name')).not.toBeEmpty();

    const medición = await page.evaluate(() => {
      const barra = document.querySelector('.signal-toolbar')!.getBoundingClientRect();
      const ajustes = [...document.querySelectorAll<HTMLElement>('#monitor button')].filter((el) =>
        /Pmáx|PEEP|Modo actual/.test(el.textContent ?? ''),
      );
      const solapes = ajustes.filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.left < barra.right && r.right > barra.left && r.top < barra.bottom && r.bottom > barra.top;
      });
      const exteriores = [...document.querySelectorAll<HTMLElement>('.app-top button, .app-top a')].filter(
        (el) => el.offsetParent !== null,
      );
      const pequeños = exteriores.filter((el) => el.getBoundingClientRect().height < 44 || el.getBoundingClientRect().width < 44);
      return {
        posicion: getComputedStyle(document.querySelector('.signal-toolbar')!).position,
        solapes: solapes.length,
        pequeños: pequeños.map((el) => el.id || el.className),
      };
    });
    expect(medición.posicion).toBe('static');
    expect(medición.solapes).toBe(0);
    expect(medición.pequeños).toEqual([]);

    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await expect(page.locator('#sim-pause')).toBeInViewport();
    await expect(page.locator('#wave-options-button')).toBeInViewport();
    await page.locator('#sim-pause').click();
    await expect(page.locator('#sim-pause')).toContainText('Reanudar');
  });
});

test.describe('OBJ-01 móvil · las ventanas tienen objetivos táctiles de 44 px', () => {
  test.skip(({ isMobile }) => !isMobile, 'sólo proyecto móvil');

  /** Controles visibles de la ventana abierta con lado < 44 px, salvo los que van dentro de una etiqueta que sí los cumple. */
  const pequeños = (page: Page) =>
    page.evaluate(() => {
      const dlg = [...document.querySelectorAll<HTMLElement>('dialog[open]')].pop()!;
      return [...dlg.querySelectorAll<HTMLElement>('button, a, input, select, summary, [role="tab"]')]
        .filter((e) => e.getClientRects().length > 0)
        .filter((e) => {
          const lado = (r: DOMRect) => Math.min(r.width, r.height);
          if (lado(e.getBoundingClientRect()) >= 43.5) return false;
          const etiqueta = e.closest('label');
          return !etiqueta || lado(etiqueta.getBoundingClientRect()) < 43.5;
        })
        .map((e) => e.getAttribute('aria-label') || e.textContent?.trim().slice(0, 24) || e.tagName);
    });

  for (const [nombre, abrir] of [
    ['modos', (p: Page) => p.locator('[data-action="modes"]').first().click()],
    ['límites', (p: Page) => p.locator('.alarm-setup').first().click()],
    ['menú', (p: Page) => p.locator('[data-action="menu"]').first().click()],
    ['guía', (p: Page) => p.keyboard.press('?')],
  ] as const)
    test(`${nombre}: cerrar, campos, deslizadores, interruptores y pestañas`, async ({ page }) => {
      await open(page, { instructor: 0 });
      await abrir(page);
      await expect(page.locator('dialog[open]').last()).toBeVisible();
      expect(await pequeños(page)).toEqual([]);
    });
});

test.describe('GEO-01 · la guía conserva su alto al cambiar de pestaña', () => {
  test('las cuatro pestañas dan la misma ventana, en el mismo sitio', async ({ page }) => {
    await open(page, { instructor: 0 });
    await page.keyboard.press('?');
    const dlg = page.locator('#app-dialog');
    await expect(dlg).toBeVisible();
    const pestañas = dlg.locator('.help-tabs button');
    const cajas: string[] = [];
    for (let i = 0; i < (await pestañas.count()); i++) {
      await pestañas.nth(i).click();
      const b = (await dlg.boundingBox())!;
      cajas.push(`${Math.round(b.y)}·${Math.round(b.height)}`);
    }
    expect(cajas.length).toBeGreaterThanOrEqual(4);
    expect(new Set(cajas).size, cajas.join(' | ')).toBe(1);
  });
});
