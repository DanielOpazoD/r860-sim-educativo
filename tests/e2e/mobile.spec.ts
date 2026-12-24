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

  test('sin desbordamiento; las trece cifras a la vista y legibles; el monitor cabe en su ventana; el editor fuera del monitor', async ({
    page,
  }, info) => {
    await open(page, { autopause: 8000, speed: 4, instructor: 0 });
    await page.waitForFunction(() => (window.__ventila.frame as { simTimeMs: number }).simTimeMs >= 8000);
    await expectSafetyMark(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    // Antes #numeric-grid empezaba en x = 419 con la zona visible acabando en 392: la columna entera fuera de pantalla.
    const cajas = await page.$$eval('#numeric-grid .numeric', (els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { x: r.x, right: r.right, width: r.width, height: r.height };
      }),
    );
    expect(cajas.length).toBe(13);
    const ancho = await page.evaluate(() => window.innerWidth);
    for (const c of cajas) {
      expect(c.x).toBeGreaterThanOrEqual(-1);
      expect(c.right).toBeLessThanOrEqual(ancho + 1);
      expect(c.width).toBeGreaterThan(60);
    }
    // Legible de verdad: el valor mide ≥ 16 px en pantalla (descarta el falso arreglo de encoger).
    const k = await escala(page);
    const fuente = await page.$eval('#numeric-grid .numeric-value', (e) => parseFloat(getComputedStyle(e).fontSize));
    expect(fuente * k).toBeGreaterThanOrEqual(16);
    // El monitor queda dentro de su ventana y las curvas conservan su proporción.
    const [mon, win, lienzo] = await page.evaluate(() =>
      ['#monitor', '#screen-window', '#waves-canvas'].map((sel) => {
        const r = document.querySelector(sel)!.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, right: r.right, width: r.width, height: r.height };
      }),
    );
    expect(mon!.bottom).toBeLessThanOrEqual(win!.bottom + 2);
    expect(mon!.right).toBeLessThanOrEqual(win!.right + 2);
    expect(Math.abs(lienzo!.width / lienzo!.height - 608 / 488)).toBeLessThan(0.01 * (608 / 488));
    // Editor de ajustes fuera del monitor, legible.
    await page.locator('[data-setting-quick="vt"]').tap();
    await expect(page.locator('#quick-editor')).toBeVisible();
    await expect(page.locator('#quick-editor')).toHaveClass(/mobile-editor/);
    const box = await page.locator('#quick-value').boundingBox();
    expect(box!.height).toBeGreaterThan(30);
    await page.keyboard.press('Escape');
    await screenshot(page, info, 'vis-03-mobile');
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
      }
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
