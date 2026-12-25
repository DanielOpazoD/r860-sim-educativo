import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs/promises';
import { ENGINE_VERSION } from '../../src/engine/version';
import type { SessionFile } from '../../src/history/session';
import { PATIENT_PROFILES, profileState } from '../../src/ui/patientProfiles';
import {
  closePersonalization,
  expectSafetyMark,
  frame,
  hidePanel,
  open,
  openFundamentos,
  openModelData,
  openMoreParams,
  openPersonalization,
  backToMonitor,
  showPanel,
  toggleExam,
} from './helpers';

async function chooseRadio(page: Page, groupId: string, value: string) {
  const radio = page.locator(`#${groupId} input[type="radio"][value="${value}"]`);
  await radio.locator('xpath=..').click();
  await expect(radio).toBeChecked();
}

/** Ancho lógico de las curvas: 608 en la pantalla del equipo, menos en el teléfono (LIENZOS en views.ts). */
const anchoLogico = (page: Page): Promise<number> =>
  page.locator('#waves-canvas').evaluate((c: HTMLCanvasElement) => c.width / Math.min(devicePixelRatio || 1, 2));

test.describe('NAV · opciones de cabecera y diálogos del equipo', () => {
  test('escritorio agrupa las opciones en ⋯ y Audio alterna aria-checked', async ({ page, isMobile }) => {
    test.skip(isMobile, 'sólo escritorio');
    await open(page, { instructor: 0 });
    await expect(page.locator('.top-actions button:visible')).toHaveCount(3);
    await expect(page.locator('.top-actions > [data-action="session"]')).toHaveCount(0);

    const button = page.locator('#more-button');
    const menu = page.locator('#more-menu');
    await button.click();
    await expect(menu).toBeVisible();
    await expect(menu.locator('[role^="menuitem"]:visible')).toHaveCount(5);
    await expect(menu.locator('[data-action="session"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();

    await button.click();
    const sound = page.locator('#sound-toggle');
    await sound.click();
    await expect(sound).toHaveAttribute('aria-checked', 'true');
    await expect(sound).toContainText('Audio de alarmas');
    await button.click();
    await sound.click();
    await expect(sound).toHaveAttribute('aria-checked', 'false');

    await button.click();
    await menu.locator('[data-action="help"]').click();
    await expect(page.locator('#app-dialog')).toBeVisible();
    await expect(page.locator('#dialog-title')).toHaveText('Guía del simulador');
  });

  test('el Menú del equipo conserva sólo sus cinco entradas funcionales', async ({ page }) => {
    await open(page, { instructor: 0 });
    await page.locator('#monitor [data-action="menu"]').click();
    const entries = page.locator('#dialog-content .menu-entry');
    await expect(entries).toHaveCount(5);
    for (const action of ['session', 'scenarios', 'help']) {
      await expect(page.locator(`#dialog-content .menu-entry[data-action="${action}"]`)).toHaveCount(0);
    }
  });

  test('Modo explica en texto los modos que no se simulan', async ({ page }) => {
    await open(page, { instructor: 0 });
    await page.locator('#monitor [data-action="menu"]').click();
    await page.locator('#dialog-content .menu-entry[data-action="modes"]').click();
    await expect(page.locator('.mode-option[disabled]')).toHaveCount(0);
    await expect(page.locator('.mode-other-note')).toHaveText('Otros modos (PRVC, SIMV, BiLevel, APRV, VNI) no se simulan.');
  });
});

test.describe('INT · selección, edición, confirmación y cancelación', () => {
  test('el contexto del encabezado muestra el caso y abre la lista de casos en el panel, sin diálogo', async ({ page }) => {
    await open(page, { instructor: 0 });
    await expect(page.locator('.app-context #scenario-name')).not.toBeEmpty();
    await expect(page.locator('#workspace')).toHaveClass(/teacher-hidden/);
    await page.click('.app-context');
    await expect(page.locator('#app-dialog')).toBeHidden();
    await expect(page.locator('#workspace')).not.toHaveClass(/teacher-hidden/);
    await expect(page.locator('[data-instructor="case"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#instructor-case [data-case-id]')).toHaveCount(11);
  });
  test('el diálogo de personalización cierra con Escape y devuelve el foco', async ({ page }) => {
    await open(page);
    const button = page.locator('#wave-options-button');
    await openPersonalization(page);
    await chooseRadio(page, 'wave-window', '24');
    await expect(button).toHaveAccessibleName('Personalizar vista');
    await closePersonalization(page);
    await expect(button).toBeFocused();
  });
  test('la versión vive en Más opciones y ya no existe el listón de seguridad', async ({ page }) => {
    await open(page);
    await expect(page.locator('.safety-strip')).toHaveCount(0);
    await expect(page.locator('#version-tag').locator('xpath=..')).toHaveAttribute('id', 'more-menu');
  });
  test('INT-01 · seleccionar PEEP y girar sin confirmar no cambia ajustes ni motor', async ({ page }) => {
    await open(page, { autopause: 4000, speed: 4, instructor: 0 });
    await page.waitForFunction(() => (window.__ventila.frame as { simTimeMs: number }).simTimeMs >= 4000);
    const before = await frame(page);
    await page.click('[data-setting-quick="peep"]');
    await expect(page.locator('#quick-editor')).toBeVisible();
    await expect(page.locator('[data-setting-quick="peep"]')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    // El borrador vive en el editor; la cara del equipo sigue mostrando lo que el ventilador ENTREGA.
    await expect(page.locator('#quick-value')).toHaveValue('7');
    await expect(page.locator('[data-quick-val="peep"]')).toHaveText('5');
    await expect(page.locator('[data-quick-next="peep"]')).toBeHidden();
    const after = await frame(page);
    expect(after.settings.peep).toBe(before.settings.peep);
    expect(after.pending).toBeNull();
    await page.keyboard.press('Escape');
    await expect(page.locator('#quick-editor')).toBeHidden();
    await expect(page.locator('[data-quick-val="peep"]')).toHaveText('5');
  });
  test('INT-02 · confirmar edición válida: se aplica en la siguiente respiración', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0 });
    await page.click('[data-setting-quick="vt"]');
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('#quick-value')).toHaveValue('525');
    await page.keyboard.press('Enter');
    await expect(page.locator('#quick-editor')).toBeHidden();
    await page.waitForFunction(
      () => {
        const f = window.__ventila.frame as { settings: { vt: number } } | null;
        return !!f && Math.abs(f.settings.vt - 0.525) < 1e-9;
      },
      null,
      { timeout: 15_000 },
    );
    await expect(page.locator('[data-quick-val="vt"]')).toHaveText('525');
  });
  test('INT-02b · valor escrito fuera de rejilla se rechaza con explicación, no se aproxima', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0 });
    await page.click('[data-setting-quick="vt"]');
    await page.fill('#quick-value', '287');
    await expect(page.locator('#quick-validation')).toContainText('no es un valor admitido');
    await expect(page.locator('[data-action="confirmEdit"]')).toBeDisabled();
    await page.fill('#quick-value', '300');
    await expect(page.locator('[data-action="confirmEdit"]')).toBeEnabled();
    await page.keyboard.press('Escape');
    expect((await frame(page)).settings.vt).toBe(0.5);
  });
  test('INT-03 · cancelar y vencimiento del plazo no mutan ajustes', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0, editTimeout: 1500 });
    await page.click('[data-setting-quick="rr"]');
    await page.keyboard.press('ArrowUp');
    // El lector de pantalla oye el plazo UNA vez; la cuenta visible cambia cada segundo sin región viva. Se comprueba
    // lo primero: con un plazo de 1,5 s, cualquier espera anterior bajo carga se lo come.
    await expect(page.locator('#quick-announce')).toContainText('para confirmar o cancelar');
    await expect(page.locator('#quick-countdown')).not.toHaveAttribute('aria-live', /.+/);
    await expect(page.locator('#quick-value')).toHaveValue('16');
    await expect(page.locator('[data-quick-val="rr"]')).toHaveText('15'); // el borrador no se pinta en la tecla
    await page.waitForTimeout(2600);
    await expect(page.locator('#quick-editor')).toBeHidden();
    await expect(page.locator('[data-quick-val="rr"]')).toHaveText('15');
    await expect(page.locator('.toast').last()).toHaveText('Frecuencia sin confirmar: sigue en 15 /min');
    const f = await frame(page);
    expect(f.settings.rr).toBe(15);
    expect(f.pending).toBeNull();
  });
  test('INT-04 · EN ESPERA: cancelar sigue ventilando; confirmar entra en espera; iniciar reanuda', async ({ page, isMobile }) => {
    await open(page, { speed: 4, instructor: 0 });
    await page.click('[data-action="standby"]');
    await expect(page.locator('#app-dialog')).toBeVisible();
    await page.click('#app-dialog [data-action="closeDialog"]');
    const a = await frame(page);
    expect(a.ventilation).toBe('ventilating');
    await page.waitForFunction((n) => (window.__ventila.frame as { breathCount: number }).breathCount > n, a.breathCount, {
      timeout: 15_000,
    });
    await page.click('[data-action="standby"]');
    await page.click('[data-action="confirmStandby"]');
    await page.waitForFunction(() => (window.__ventila.frame as { ventilation: string }).ventilation === 'standby');
    await expect(page.locator('#standby-overlay')).toBeVisible();
    await expect(page.locator('#numeric-grid [data-metric="ppeak"] .numeric-value')).toHaveText('—');
    // En el teléfono medía 24 px de alto, y es lo único que se puede pulsar aquí.
    if (isMobile) expect((await page.locator('#standby-overlay button').boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await page.click('#standby-overlay [data-action="startVentilation"]');
    await page.waitForFunction(() => (window.__ventila.frame as { ventilation: string }).ventilation === 'ventilating');
    await expect(page.locator('#standby-overlay')).toBeHidden();
  });
  test('INT-05 · cambiar de vista 100 veces no reinicia ni duplica el motor', async ({ page }) => {
    test.setTimeout(120_000);
    await open(page, { speed: 4, instructor: 0 });
    const before = await frame(page);
    for (let i = 0; i < 50; i++) {
      await page.locator('.monitor-nav [data-view="basic"]').dispatchEvent('click');
      await page.locator('.monitor-nav [data-view="waves"]').dispatchEvent('click');
    }
    await page.waitForTimeout(500);
    const after = await frame(page);
    expect(after.simTimeMs).toBeGreaterThan(before.simTimeMs);
    expect(after.breathCount).toBeGreaterThanOrEqual(before.breathCount);
    expect(after.settings).toEqual(before.settings);
    expect(await page.evaluate(() => window.__ventila.mode)).toBe(await page.evaluate(() => window.__ventila.mode));
  });
  test('INT-06 · rueda sin selección, flechas sin selección y bloqueo de controles no cambian nada', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0 });
    const before = await frame(page);
    await page.mouse.move(600, 400);
    await page.mouse.wheel(0, -300);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowDown');
    await page.locator('#trim-knob').hover();
    await page.mouse.wheel(0, -200);
    await page.waitForTimeout(300);
    let f = await frame(page);
    expect(f.settings).toEqual(before.settings);
    expect(f.pending).toBeNull();
    await page.click('#lock-key');
    await expect(page.locator('#lock-overlay')).toBeVisible();
    await page.click('[data-setting-quick="peep"]', { force: true });
    await expect(page.locator('#quick-editor')).toBeHidden();
    await page.click('#lock-overlay [data-action="unlock"]');
    await page.click('[data-setting-quick="peep"]');
    await expect(page.locator('#quick-editor')).toBeVisible();
    await page.keyboard.press('Escape');
    f = await frame(page);
    expect(f.settings).toEqual(before.settings);
  });
  test('cargar un caso con los mandos protegidos los suelta del todo: las teclas de ajuste vuelven a abrir el editor', async ({ page }) => {
    await open(page);
    await page.click('#lock-key');
    await expect(page.locator('#lock-overlay')).toBeVisible();
    await showPanel(page, 'case');
    await page.click('#instructor-case [data-case-id="CC-01"]');
    await expect(page.locator('#lock-overlay')).toBeHidden();
    await expect(page.locator('#lock-key')).toHaveAttribute('aria-pressed', 'false');
    await page.click('[data-setting-quick="peep"]');
    await expect(page.locator('#quick-editor')).toBeVisible();
  });
  test('PRC-01 (UI) · bloqueo inspiratorio válido, con hora, que persiste al cerrar y reabrir el panel', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0 });
    const pplat = page.locator('#numeric-grid [data-metric="pplat"]');
    await expect(pplat.locator('.numeric-value')).toHaveText('—');
    // Bajo el guion, el rótulo literal de la tecla que da el valor (FDU-03); el motivo completo, en su nombre accesible.
    await expect(pplat.locator('.numeric-age')).toHaveText('Bloqueo insp');
    await expect(pplat).toHaveAttribute('aria-label', 'Pplat: requiere un bloqueo inspiratorio');
    await page.click('[data-action="inspiratory"]');
    await expect(page.locator('#hold-panel')).toBeVisible();
    await page.click('#hold-run');
    await expect(page.locator('#hold-status')).toContainText(/Esperando|Oclusión|Medido/);
    await expect(page.locator('#hold-value')).toHaveText('15', { timeout: 20_000 });
    // El panel ya da la cifra: no la repite un aviso flotante, que en el teléfono caía encima. Sin reintentos: se va solo.
    expect(await page.locator('.toast').count()).toBe(0);
    await expect(page.locator('#hold-second')).toHaveText('50');
    await expect(pplat.locator('.numeric-value')).not.toHaveText('—');
    // Sello relativo en tiempo de simulación («hace 3 s»), no una hora que se confunda con el reloj del monitor.
    await expect(pplat.locator('.numeric-age')).toHaveText(/^hace \d+ (s|min)$/);
    // Sin globo nativo (tapaba las casillas vecinas): la definición de una línea la pone la propia interfaz.
    await expect(pplat).not.toHaveAttribute('title', /./);
    await expect(pplat).toHaveAttribute('aria-label', 'Pplat 15 cmH₂O');
    const status = await page.locator('#hold-status').textContent();
    const wallTimeMs = (await frame(page)).procedure.last.inspHold?.wallTimeMs as number;
    const expectedDate = await page.evaluate((ms) => {
      const d = new Date(ms);
      const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
      return `${String(d.getDate()).padStart(2, '0')}-${months[d.getMonth()]}-${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    }, wallTimeMs);
    expect(status).toBe(`Medido · ${expectedDate}`);
    await page.click('[data-action="closeHold"]');
    await expect(page.locator('#hold-panel')).toBeHidden();
    await page.waitForTimeout(1500);
    await page.click('[data-action="inspiratory"]');
    await expect(page.locator('#hold-value')).toHaveText('15');
    expect(await page.locator('#hold-status').textContent()).toBe(status);
    await expect(page.locator('#numeric-grid [data-metric="pplat"] .numeric-age')).toContainText('hace');
    expect((await frame(page)).procedure.last.inspHold?.quality).toBe('valid');
  });
  test('P01-E · P0.1 desde el panel de bloqueos en SC-19: un valor con su hora', async ({ page }) => {
    await open(page, { scenario: 'SC-19', speed: 4, instructor: 0 });
    await page.waitForFunction(() => (window.__ventila?.frame?.breathCount ?? 0) >= 2, null, { timeout: 20_000 });
    // Se elige como los demás bloqueos: desde «Mecánica y procedimientos» (aquí por la paleta, que llega a la misma acción).
    await page.locator('.palette-trigger').click();
    await page.locator('#palette-input').fill('P0.1');
    await page.locator('#palette-input').press('Enter');
    await expect(page.locator('#hold-panel')).toBeVisible();
    await expect(page.locator('#hold-title')).toHaveText('P0.1 · presión de oclusión');
    await expect(page.locator('#hold-duration-label')).toHaveText('Espera máx.');
    await expect(page.locator('#hold-value-label')).toHaveText('P0.1');
    await expect(page.locator('#hold-second')).toBeHidden();
    // Una P0.1 puede salir inválida con motivo cierto según dónde caiga el esfuerzo respecto a la oclusión (p. ej. «base
    // corta» si llega antes de 0,2 s de base), y ese instante depende del reloj de pared: como haría un clínico, se repite
    // hasta tres veces. Cada intento inválido debe traer su motivo; ninguno puede quedar sin resultado.
    const leerP01 = () =>
      page.evaluate(() => {
        const r = window.__ventila.frame?.procedure.last.p01;
        return r ? { id: r.procedureId, quality: r.quality, reason: r.reason ?? null } : null;
      });
    let anterior: string | null = null;
    let ultimo: { id: string; quality: string; reason: string | null } | null = null;
    for (let intento = 0; intento < 3; intento++) {
      await page.click('#hold-run');
      await expect
        .poll(async () => ((ultimo = await leerP01()) && ultimo.id !== anterior ? ultimo.quality : null), { timeout: 25_000 })
        .not.toBeNull();
      if (ultimo!.quality === 'valid') break;
      expect(ultimo!.reason, `P0.1 inválida sin motivo (intento ${intento + 1})`).toBeTruthy();
      anterior = ultimo!.id;
    }
    expect(ultimo!.quality, `P0.1 inválida tres veces: ${ultimo!.reason}`).toBe('valid');
    const h = (await frame(page)).procedure.last.p01!;
    const valor = h.values.p01!.value as number;
    // SC-19: esfuerzo de 8 cmH₂O ± 35 % con Ti 0,8 s → P0.1 entre 1,0 y 2,1 (8·sin(π·0,1/1,6) = 1,56 sin variación).
    expect(valor).toBeGreaterThan(0.9);
    expect(valor).toBeLessThan(2.2);
    await expect(page.locator('#hold-value')).toHaveText(valor.toFixed(1));
    const expectedDate = await page.evaluate((ms) => {
      const d = new Date(ms);
      const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
      return `${String(d.getDate()).padStart(2, '0')}-${months[d.getMonth()]}-${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    }, h.wallTimeMs as number);
    await expect(page.locator('#hold-status')).toHaveText(`Medido · ${expectedDate}`);
    // La ventilación sigue después de la oclusión corta.
    const n = (await frame(page)).breathCount;
    await page.waitForFunction((b) => (window.__ventila?.frame?.breathCount ?? 0) >= b + 2, n, { timeout: 20_000 });
  });
  test('ACC-01 · teclado: Tab llega a la tecla, Enter la abre, flechas ajustan, Enter confirma, Escape cancela', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0 });
    await page.locator('[data-setting-quick="peep"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#quick-editor')).toBeVisible();
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('#quick-value')).toHaveValue('6');
    await expect(page.locator('[data-quick-val="peep"]')).toHaveText('5');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => (window.__ventila.frame as unknown as { settings: { peep: number } }).settings.peep === 6, null, {
      timeout: 15_000,
    });
    await page.locator('[data-setting-quick="rr"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Escape');
    await expect(page.locator('#quick-editor')).toBeHidden();
    expect((await frame(page)).settings.rr).toBe(15);
    await expectSafetyMark(page);
  });
  test('TIM-03b · una pestaña que nace oculta también se pausa, con su motivo', async ({ page }) => {
    // Abierta con clic central o desde la plataforma del curso: nunca recibe visibilitychange mientras sigue oculta, y
    // simulaba a velocidad completa (auditoría: 20 s simulados en 10 s).
    await page.addInitScript(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    });
    await open(page, { speed: 4, instructor: 0 });
    await page.waitForFunction(() => window.__ventila.running === false);
    await expect(page.locator('#sim-pause')).toHaveAccessibleName(/Reanudar simulación · segundo plano/);
    const t1 = (await frame(page)).simTimeMs;
    await page.waitForTimeout(1500);
    expect((await frame(page)).simTimeMs).toBe(t1);
  });
  test('TIM-03 · pestaña oculta: pausa discreta y reanudación manual sin salto de reloj', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0 });
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForFunction(() => window.__ventila.running === false);
    await expect(page.locator('#global-notice')).toBeHidden();
    await expect(page.locator('#alarm-detail')).toHaveText('En pausa · pestaña oculta');
    await expect(page.locator('#sim-pause')).toHaveAccessibleName(/Reanudar simulación · segundo plano/);
    const t1 = (await frame(page)).simTimeMs;
    await page.waitForTimeout(1500);
    const t2 = (await frame(page)).simTimeMs;
    expect(t2).toBe(t1);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(800);
    expect((await frame(page)).simTimeMs).toBe(t2); // sigue pausada: reanudación manual
    const reanudadaEn = Date.now();
    await page.click('#sim-pause');
    await page.waitForFunction((t) => (window.__ventila.frame as { simTimeMs: number }).simTimeMs > t, t2, { timeout: 5000 });
    const paredTranscurrida = Date.now() - reanudadaEn;
    expect((await frame(page)).simTimeMs - t2).toBeLessThanOrEqual(4 * (paredTranscurrida + 1000));
  });
  test('ALM-02/03 (UI) · reconocer no resuelve; resolver sin reconocer deja banda gris; reconocer después la limpia', async ({ page }) => {
    await open(page, { scenario: 'SC-09', speed: 4 });
    await page.waitForFunction(() => (window.__ventila.frame as { alarmBar: { color: string } }).alarmBar.color === 'red', null, {
      timeout: 30_000,
    });
    await page.click('[data-action="alarms"]');
    await expect(page.locator('#live-alarms')).toContainText('ACTIVA');
    await page.click('[data-action="acknowledge"]');
    await page.waitForFunction(() =>
      (window.__ventila.frame as { alarms: { id: string; acknowledgedAtMs: number | null }[] }).alarms.some(
        (a) => a.id === 'pmax' && a.acknowledgedAtMs !== null,
      ),
    );
    expect((await frame(page)).alarmBar.color).toBe('red'); // reconocida pero la condición persiste
    await page.keyboard.press('Escape');
    // Resolver la causa desde el panel docente (Rinsp 400 → 10). Con los límites por omisión también saltan VTesp y
    // VMesp bajos. Si se activaron después del reconocimiento, la banda queda gris; bajo mucha carga pueden haber
    // quedado reconocidas en el mismo lote y pasar directamente a verde. La segunda oclusión de abajo fija de forma
    // determinista el contrato «resuelta sin reconocer».
    await showPanel(page, 'patient');
    await page.fill('[data-phys-number="resistance"]', '10');
    await page.locator('[data-phys-number="resistance"]').press('Enter');
    await page.locator('[data-phys-number="resistance"]').dispatchEvent('change');
    await hidePanel(page);
    // VMesp bajo se resuelve con la ventana de ocho respiraciones (32 s simulados): bajo carga, a 4× no bastan 20 s de reloj.
    await page.waitForFunction(() => (window.__ventila.frame as { alarmBar: { color: string } }).alarmBar.color !== 'red', null, {
      timeout: 45_000,
    });
    if ((await frame(page)).alarmBar.color === 'grey') {
      await page.click('[data-action="alarms"]');
      await page.click('[data-action="acknowledge"]');
      await page.keyboard.press('Escape');
    }
    await page.waitForFunction(() => (window.__ventila.frame as { alarmBar: { color: string } }).alarmBar.color === 'green', null, {
      timeout: 20_000,
    });
    // Nueva oclusión sin reconocer y resolución: banda gris (resuelta, pendiente de reconocer) hasta reconocer.
    await showPanel(page, 'patient');
    await page.evaluate(() => window.__ventila.fault('obstruction'));
    await page.waitForFunction(() => (window.__ventila.frame as { alarmBar: { color: string } }).alarmBar.color === 'red', null, {
      timeout: 20_000,
    });
    await page.click('[data-action="undoEvent"]');
    await page.waitForFunction(() => (window.__ventila.frame as { alarmBar: { color: string } }).alarmBar.color === 'grey', null, {
      timeout: 20_000,
    });
    await expect(page.locator('#alarm-label')).toHaveText('Alarmas resueltas');
    await hidePanel(page);
    await page.click('[data-action="alarms"]');
    await expect(page.locator('#live-alarms')).toContainText('PENDIENTE DE RECONOCER');
    await page.click('[data-action="acknowledge"]');
    await page.waitForFunction(() => (window.__ventila.frame as { alarmBar: { color: string } }).alarmBar.color === 'green', null, {
      timeout: 5000,
    });
  });
  test('SC-09 · la oclusión se resuelve con controles visibles: reconocer y Restablecer mecánica', async ({ page }) => {
    await open(page, { scenario: 'SC-09', speed: 4 });
    await page.waitForFunction(() => (window.__ventila.frame as { alarmBar: { color: string } }).alarmBar.color === 'red', null, {
      timeout: 30_000,
    });
    await page.click('[data-action="alarms"]');
    await page.click('[data-action="acknowledge"]');
    await page.keyboard.press('Escape');
    await showPanel(page, 'patient');
    await page.click('[data-action="resetPatient"]');
    await page.waitForFunction(
      () => (window.__ventila.frame as unknown as { truth: { patient: { rInsp: number } } }).truth.patient.rInsp === 10,
    );
    await page.waitForFunction(() => (window.__ventila.frame as { alarmBar: { color: string } }).alarmBar.color !== 'red', null, {
      timeout: 45_000,
    });
    if ((await frame(page)).alarmBar.color === 'grey') {
      await hidePanel(page);
      await page.click('[data-action="alarms"]');
      await page.click('[data-action="acknowledge"]');
      await page.keyboard.press('Escape');
    }
    await page.waitForFunction(() => (window.__ventila.frame as { alarmBar: { color: string } }).alarmBar.color === 'green');
  });
  test('SEC-01/02 · sin tráfico externo; marca de simulación discreta presente en todas las vistas y en el bisel', async ({
    page,
    baseURL,
  }) => {
    const local = new URL(baseURL!).host;
    const external: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (u.host !== local) external.push(r.url());
    });
    await open(page, { speed: 4, instructor: 0 });
    for (const v of ['basic', 'loops', 'data', 'trends', 'log', 'waves']) {
      await page.click(`[data-view="${v}"]`);
      await expectSafetyMark(page);
    }
    expect(external).toEqual([]);
  });
});

test.describe('CFG · parámetros de la dirección que no son números', () => {
  test('un `speed` ilegible se descarta con aviso y el motor avanza igual', async ({ page }) => {
    // Antes `?speed=abc` daba NaN: el acumulador del reloj se quedaba en NaN, el motor no ejecutaba ni un paso y la
    // interfaz seguía diciendo «en marcha» con el tiempo simulado clavado en 0.
    await open(page, { speed: 'abc', seed: 'xyz', instructor: 0 });
    await expect(page.locator('#engine-banner')).toBeVisible();
    await expect(page.locator('#engine-banner')).toContainText('speed=abc');
    await expect(page.locator('#engine-banner')).toContainText('seed=xyz');
    await page.waitForFunction(() => (window.__ventila.frame as { simTimeMs: number }).simTimeMs > 0, null, { timeout: 15_000 });
    const f = await frame(page);
    expect(f.simTimeMs).toBeGreaterThan(0);
    expect(f.ventilation).toBe('ventilating');
  });
});

test.describe('CFG · contrato de estado del ajuste', () => {
  test('la tecla muestra lo entregado; la propuesta confirmada se anuncia aparte con su flecha', async ({ page }) => {
    // El borrador se pintaba en la tecla con el mismo tratamiento que un ajuste vigente, incluso siendo inválido:
    // escribir 99 en PEEP hacía que el equipo dijera «PEEP 99». Eso es lo contrario de «seleccionar ≠ aplicar».
    await open(page, { paused: 1, instructor: 0 });
    const valor = page.locator('[data-quick-val="peep"]');
    const propuesta = page.locator('[data-quick-next="peep"]');
    await expect(valor).toHaveText('5');
    await expect(propuesta).toBeHidden();

    await page.click('[data-setting-quick="peep"]');
    await page.fill('#quick-value', '99'); // fuera de rango: no se entrega nunca
    await expect(valor).toHaveText('5');
    await expect(propuesta).toBeHidden();

    await page.fill('#quick-value', '10');
    await expect(valor).toHaveText('5');
    await page.click('[data-action="confirmEdit"]');
    // Confirmado y pendiente: la tecla sigue diciendo lo entregado y añade la propuesta.
    await expect(valor).toHaveText('5');
    await expect(propuesta).toBeVisible();
    await expect(propuesta).toHaveText('→ 10');
    expect((await frame(page)).settings.peep).toBe(5);
  });
});

test.describe('EDU · pestaña Resumen', () => {
  test('cada tarjeta deja como máximo un párrafo visible fuera de «Por qué»', async ({ page }) => {
    await open(page, { scenario: 'SC-02', instructor: 0 });
    await openFundamentos(page);
    const visibleParagraphs = async (): Promise<number[]> =>
      page
        .locator('.edu-card, .edu-bloque')
        .evaluateAll((cards) =>
          cards.map(
            (card) =>
              [...card.querySelectorAll('p')].filter(
                (paragraph) => !paragraph.closest('details') && getComputedStyle(paragraph).display !== 'none',
              ).length,
          ),
        );
    await expect.poll(visibleParagraphs).toEqual([1, 1, 1, 1]);
    await page.click('[data-edu-tab="proteccion"]');
    await expect.poll(visibleParagraphs).toEqual([1, 1, 1]);
    await expect(page.locator('details.edu-more[open]')).toHaveCount(0);
    await page.click('[data-edu-tab="presiones"]');
    const why = page.locator('.edu-card').first().locator('.edu-more');
    await why.locator('summary').click();
    await expect(why.locator('.edu-nota')).toBeVisible();
  });

  test('sin bloqueo no inventa números; con bloqueo enseña la cuenta con los del monitor', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0 });
    await openFundamentos(page);
    await expect(page.locator('#view-teaching')).toBeVisible();
    // La Ppico se lee siempre; la meseta y sus derivados exigen ocluir, y la pestaña lo dice en vez de rellenar.
    await expect(page.locator('.edu-card').first()).toContainText('Presión pico');
    await expect(page.locator('.edu-falta').first()).toContainText('bloqueo inspiratorio');
    await expect(page.locator('.edu-sub')).toHaveCount(0);

    await backToMonitor(page);
    await page.click('[data-action="inspiratory"]');
    await page.click('[data-action="runHold"]');
    await page.waitForFunction(
      () => (window.__ventila.frame as unknown as { procedure: { last: { inspHold: unknown } } })?.procedure.last.inspHold !== null,
      null,
      { timeout: 40_000 },
    );
    await page.click('[data-action="closeHold"]');
    // El bloqueo lleva el monitor a las curvas, que es lo que se quiere ver durante la maniobra: se vuelve al resumen.
    await openFundamentos(page);
    // Las cuatro tarjetas con su sustitución, y el número de la meseta es el mismo que publicó el bloqueo.
    await expect(page.locator('.edu-card')).toHaveCount(4);
    await expect(page.locator('.edu-formula b')).toHaveCount(4);
    const pplat = await page.evaluate(
      () =>
        (window.__ventila.frame as unknown as { procedure: { last: { inspHold: { values: { pplat: { value: number } } } } } }).procedure
          .last.inspHold.values.pplat.value,
    );
    await expect(page.locator('.edu-card').nth(1)).toContainText(pplat.toFixed(1).replace('.', ','));
    // Y en escritorio la pestaña cabe sin desplazarse: es un resumen, no un documento. En móvil las cuatro tarjetas se
    // apilan y el desplazamiento es inevitable y correcto, así que ahí no se exige.
    const alturas = await page.evaluate(() => {
      const b = document.querySelector('#teaching-body') as HTMLElement;
      return { cliente: b.clientHeight, contenido: b.scrollHeight };
    });
    if ((page.viewportSize()?.width ?? 0) >= 1000) expect(alturas.contenido).toBeLessThanOrEqual(alturas.cliente);
    else expect(alturas.contenido).toBeGreaterThan(0);
  });

  test('la pantalla de ventilación muestra la gasometría del modelo y el monitor nunca la muestra', async ({ page }) => {
    await open(page, { speed: 8, instructor: 0 });
    await openFundamentos(page);
    // Esperar al primer pintado de Fundamentos: la vista se carga bajo demanda.
    await expect(page.locator('#teaching-body .edu-card').first()).toBeVisible();
    await page.click('[data-edu-tab="ventilacion"]');
    await expect(page.locator('[data-edu-tab="ventilacion"]')).toHaveAttribute('aria-pressed', 'true');
    const bloque = page.locator('[data-testid="gasometria"]');
    // Banco SC-01 (VT 500 mL, 15/min; vía aérea 165 mL y fracción alveolar 0,12): V̇A 4,4 L/min y PaCO₂ ≈ 39 mmHg.
    await expect(bloque.locator('header b')).toHaveText(/^3[89]mmHg PaCO₂$/, { timeout: 15_000 });
    await expect(page.locator('.edu-bloque').nth(1)).toContainText(/− VD 165\) mL × 0[.,]88 × 15\/min/);
    await expect(bloque.locator('.edu-gases')).toContainText('pH');
    await expect(page.locator('.edu-bloque').nth(1)).toContainText('L/min');
    await expect(page.locator('.edu-pie')).toContainText('no del equipo');
    await backToMonitor(page);
    await expect(page.locator('#monitor')).not.toContainText('PaCO');
  });

  test('la pantalla de protección lee el índice de estrés y construye la titulación con lo medido', async ({ page }) => {
    await open(page, { scenario: 'SC-15', speed: 8, instructor: 0 });
    await openFundamentos(page);
    await page.click('[data-edu-tab="proteccion"]');
    // El índice se lee del ciclo actual; la titulación empieza vacía y dice cuántos puntos faltan.
    await expect(page.locator('.edu-siluetas .activa')).toHaveCount(1);
    await expect(page.locator('.edu-falta')).toContainText('0 de los 2 puntos');

    for (const peep of [8, 14]) {
      await backToMonitor(page);
      await page.click('.monitor-nav [data-view="waves"]');
      // Hay que esperar a un bloqueo DISTINTO del anterior: el previo ya era válido y satisfacía la condición al
      // instante, así que la prueba cerraba el panel antes de que el nuevo terminara. De ahí venía su intermitencia.
      const previo = await page.evaluate(
        () =>
          (window.__ventila.frame as unknown as { procedure: { last: { inspHold: { procedureId: string } | null } } })?.procedure.last
            .inspHold?.procedureId ?? '',
      );
      await page.click('[data-setting-quick="peep"]');
      await page.fill('#quick-value', String(peep));
      await page.click('[data-action="confirmEdit"]');
      await page.waitForFunction((p) => (window.__ventila.frame as unknown as { settings: { peep: number } }).settings.peep === p, peep, {
        timeout: 20_000,
      });
      await page.click('[data-action="inspiratory"]');
      await page.click('[data-action="runHold"]');
      // Esperar a que el bloqueo sea VÁLIDO y a esa misma PEEP: sólo entonces existe el punto. Esperar un plazo fijo
      // hacía la prueba dependiente de la máquina, y en el runner llegaba tarde.
      await page.waitForFunction(
        ([p, anterior]) => {
          const fr = window.__ventila.frame as unknown as {
            settings: { peep: number };
            procedure: {
              last: { inspHold: { procedureId: string; quality: string; values: { cstat?: { value: number | null } } } | null };
            };
          };
          const h = fr?.procedure.last.inspHold;
          return (
            fr?.settings.peep === p &&
            !!h &&
            h.procedureId !== anterior &&
            h.quality === 'valid' &&
            typeof h.values.cstat?.value === 'number'
          );
        },
        [peep, previo] as [number, string],
        { timeout: 40_000 },
      );
      await page.click('[data-action="closeHold"]');
      await openFundamentos(page);
    }
    await openFundamentos(page);
    await page.click('[data-edu-tab="proteccion"]');
    // Dos mediciones propias: la curva aparece con sus dos puntos y ninguno inventado.
    await expect(page.locator('.edu-titulacion')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.edu-titulacion circle')).toHaveCount(2);
    // El textContent pega el número y su unidad, como en las tarjetas: «2» + «puntos».
    await expect(page.locator('.edu-bloque').nth(1).locator('header b')).toHaveText('2puntos');
  });
});

test.describe('CUR · medir sobre la curva congelada', () => {
  /** Deja 30 s de curva, pausa y congela. */
  async function congelar(page: Page): Promise<void> {
    await open(page, { speed: 4, instructor: 0, autopause: 30_000 });
    await page.waitForFunction(() => (window.__ventila.frame as unknown as { simTimeMs: number }).simTimeMs >= 30_000, null, {
      timeout: 40_000,
    });
    await openPersonalization(page);
    await page.locator('#freeze-button').click();
    await closePersonalization(page);
    await expect(page.locator('#signal-inspector')).toBeVisible();
  }
  /** Mueve un deslizador como lo haría el usuario: valor nuevo y evento `input`. */
  const mover = (page: Page, id: string, v: number): Promise<void> =>
    page.locator(id).evaluate((el, val) => {
      (el as HTMLInputElement).value = String(val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, v);

  test('el cursor se maneja con el teclado, se anuncia, y sigue midiendo al recorrer la historia', async ({ page }) => {
    await congelar(page);
    const cursor = page.locator('#cursor-slider');
    await cursor.focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    const etiqueta = page.locator('#inspector-label');
    await expect(etiqueta).toContainText('Pva');
    await expect(etiqueta).toContainText('Ti/Δt');
    await expect(etiqueta).toContainText('τesp');
    const lectura = (await etiqueta.textContent()) ?? '';
    await expect(cursor).toHaveAttribute('aria-valuetext', lectura);
    await expect(page.locator('#cursor-b-slider')).toHaveAttribute('aria-valuetext', lectura);
    await mover(page, '#history-slider', 0);
    await expect(etiqueta).toContainText('Pva');
    await expect(etiqueta).not.toHaveText(lectura);
  });

  test('tocar o pulsar la curva congelada basta para medir', async ({ page }, info) => {
    await congelar(page);
    const lienzo = page.locator('#waves-canvas');
    const caja = (await lienzo.boundingBox())!;
    const donde = { x: caja.width * 0.5, y: caja.height * 0.3 };
    if (info.project.use.hasTouch) await lienzo.tap({ position: donde });
    else await lienzo.click({ position: donde });
    await expect(page.locator('#inspector-label')).toContainText('Pva');
  });

  /** La lectura del cursor A solo: con unidades y sin el instante de la sesión, que no está en el eje. */
  const LECTURA = /^Pva -?[\d.]+ cmH₂O · Flujo -?[\d.]+ L\/min · V -?\d+ mL$/;

  test('en pausa, tocar la curva basta para leerla; reanudar la suelta, salvo que la congelara la persona', async ({
    page,
    isMobile,
  }, info) => {
    await open(page, { speed: 4, instructor: 0, autopause: 30_000 });
    await page.waitForFunction(() => !window.__ventila.running && window.__ventila.frame!.simTimeMs >= 30_000, null, {
      timeout: 40_000,
    });
    const lienzo = page.locator('#waves-canvas');
    const tocar = async (): Promise<void> => {
      const caja = (await lienzo.boundingBox())!;
      const donde = { x: caja.width * 0.5, y: caja.height * 0.8 };
      if (info.project.use.hasTouch) await lienzo.tap({ position: donde });
      else await lienzo.click({ position: donde });
    };
    const escala = (): Promise<unknown> => page.evaluate(() => window.__ventila.waveBounds!.bounds);
    const antes = await escala();
    // Pausar sola no congela ni cambia la imagen.
    await expect(page.locator('#frozen-ribbon')).toBeHidden();
    await tocar();
    // En el teléfono la lectura va en la cinta (prueba siguiente); en escritorio, bajo el equipo y a la vista.
    if (!isMobile) {
      await expect(page.locator('#frozen-ribbon')).toHaveText('Simulación en pausa');
      await expect(page.locator('#inspector-label')).toBeInViewport({ ratio: 1 });
    }
    await expect(page.locator('#inspector-label')).toHaveText(LECTURA);
    expect(await escala()).toEqual(antes);
    await page.click('#sim-pause');
    await expect(page.locator('#frozen-ribbon')).toBeHidden();
    // Lo congelado a propósito sigue congelado al reanudar.
    await page.keyboard.press('c');
    await expect(page.locator('#frozen-ribbon')).toContainText('La ventilación continúa');
    await page.click('#sim-pause');
    await tocar();
    await expect(page.locator('#frozen-ribbon')).toHaveText('Curvas congeladas · Simulación en pausa');
    await page.click('#sim-pause');
    await expect(page.locator('#frozen-ribbon')).toContainText('La ventilación continúa');
  });

  test('en el teléfono, con la hoja de un caso abierta, la lectura sale sobre la curva sin mover la página', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'sólo teléfono');
    for (const [width, height] of [
      [390, 844],
      [360, 640],
    ] as const) {
      await page.setViewportSize({ width, height });
      await open(page, { scenario: 'CC-06', speed: 4, autopause: 20_000 });
      await page.waitForFunction(() => !window.__ventila.running && window.__ventila.frame!.simTimeMs >= 20_000, null, { timeout: 40_000 });
      await expect(page.locator('#instructor-case')).toBeInViewport();
      const lienzo = page.locator('#waves-canvas');
      const caja = (await lienzo.boundingBox())!;
      await lienzo.tap({ position: { x: caja.width * 0.45, y: caja.height * 0.15 } });
      const cinta = page.locator('#frozen-ribbon');
      await expect(cinta).toHaveText(LECTURA);
      await expect(cinta).toBeInViewport({ ratio: 0.99 });
      expect((await lienzo.boundingBox())!.y).toBe(caja.y);
      // Letra de 11 px o más en pantalla, en la línea del título: entre «Pva» y «cmH₂O», sin llegar al trazo.
      const k = caja.width / 608;
      const letra = await cinta.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
      expect(letra * k).toBeGreaterThanOrEqual(10.99);
      const c = (await cinta.boundingBox())!;
      expect(c.x).toBeGreaterThan(caja.x + 76 * k);
      expect(c.x + c.width).toBeLessThan(caja.x + 566 * k);
      expect(c.y + c.height).toBeLessThanOrEqual(caja.y + 21 * k);
      // Con la página bajada, la cabecera fija taparía la cinta: baja con ella.
      await page.evaluate(() => scrollTo(0, 140));
      await expect
        .poll(async () => (await cinta.boundingBox())!.y - (await page.locator('.app-top').boundingBox())!.height)
        .toBeGreaterThanOrEqual(-0.5);
      // Pasada la curva, no la sigue: ahí están las cifras.
      await page.evaluate(() => scrollBy(0, document.querySelector('#waves-canvas')!.getBoundingClientRect().bottom - 80));
      await expect.poll(async () => (await lienzo.boundingBox())!.y + (await lienzo.boundingBox())!.height).toBeLessThan(90);
      await expect(cinta).not.toBeInViewport();
    }
  });

  test('recorrer la historia desplaza la ventana en el tiempo', async ({ page }) => {
    await congelar(page);
    const tiempoA = async (): Promise<number> => {
      const texto = (await page.locator('#inspector-label').textContent()) ?? '';
      const m = /A · t ([\d.,]+) s/.exec(texto);
      expect(m, texto).not.toBeNull();
      return Number((m as RegExpExecArray)[1]!.replace(',', '.'));
    };
    await mover(page, '#history-slider', 0);
    const temprano = await tiempoA();
    await mover(page, '#history-slider', 1000);
    const tarde = await tiempoA();
    expect(tarde - temprano).toBeGreaterThanOrEqual(10);
  });

  test('el cursor cae donde apunta el puntero: el centro de la rejilla es el centro de la ventana', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0, autopause: 30_000 });
    await page.waitForFunction(() => (window.__ventila.frame as unknown as { simTimeMs: number }).simTimeMs >= 30_000, null, {
      timeout: 40_000,
    });
    // En continuo el centro del área de trazado es «final − ventana/2». La conversión anterior usaba márgenes distintos
    // de los del dibujo y el cursor caía unos 90 ms más allá. La ventana por omisión es 12 s en escritorio y 6 s en
    // teléfono, así que se fija: la cuentas del centro dependen de ella.
    await openPersonalization(page);
    await chooseRadio(page, 'wave-window', '12');
    await chooseRadio(page, 'wave-style', 'scroll');
    await page.click('#freeze-button');
    await closePersonalization(page);
    const lienzo = page.locator('#waves-canvas');
    const caja = (await lienzo.boundingBox())!;
    // Los márgenes son los del dibujo (47 y 9 px lógicos); el ancho lógico es otro en el teléfono.
    const ancho = await anchoLogico(page);
    await lienzo.click({ position: { x: ((47 + (ancho - 56) / 2) * caja.width) / ancho, y: caja.height * 0.3 } });
    const texto = (await page.locator('#inspector-label').textContent()) ?? '';
    const t = Number((/t ([\d.,]+) s/.exec(texto) as RegExpExecArray)[1]!.replace(',', '.'));
    const fin = (await frame(page)).simTimeMs / 1000;
    expect(Math.abs(t - (fin - 6)), texto).toBeLessThan(0.025);
  });
});

test.describe('IMP · sesión importada', () => {
  test('una sesión importada no evalúa el caso clínico que estaba abierto', async ({ page }, info) => {
    await open(page, { scenario: 'CC-03', speed: 4 });
    await page.locator('.palette-trigger').click();
    await page.locator('#palette-input').fill('Sesión y archivos');
    await page.locator('#palette-input').press('Enter');
    const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="exportSession"]')]);
    const ruta = info.outputPath('sesion.json');
    await descarga.saveAs(ruta);
    await page.keyboard.press('Escape');
    // Bloqueada la pantalla, la sesión importada la deja abierta, como al cargar un caso.
    await page.locator('#lock-key').dispatchEvent('click');
    await expect(page.locator('#lock-overlay')).toBeVisible();
    await page.setInputFiles('#session-input', ruta);
    // La sesión no dice de qué caso es: el panel lo avisa y no ofrece comprobar.
    await showPanel(page, 'case');
    await expect(page.locator('#lock-overlay')).toBeHidden();
    await expect(page.locator('#instructor-case')).toContainText('Sesión importada', { timeout: 15_000 });
    await expect(page.locator('#instructor-case [data-action="checkCase"]')).toHaveCount(0);
  });

  test('IMP-02 · sin Worker, la sesión importada se ve en las curvas', async ({ page }, info) => {
    // En página el primer cuadro reproducido llegaba antes de que la interfaz terminara de esperar la importación, y un
    // reset posterior lo borraba: como la sesión queda en pausa, las tres curvas quedaban planas.
    await open(page, { scenario: 'SC-01', speed: 4, inline: 1 });
    await page.waitForFunction(() => window.__ventila.frame!.simTimeMs > 20_000);
    await page.locator('.palette-trigger').click();
    await page.locator('#palette-input').fill('Sesión y archivos');
    await page.locator('#palette-input').press('Enter');
    const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="exportSession"]')]);
    const ruta = info.outputPath('sesion-en-pagina.json');
    await descarga.saveAs(ruta);
    await page.keyboard.press('Escape');
    await page.setInputFiles('#session-input', ruta);
    await page.waitForFunction(() => window.__ventila.running === false && (window.__ventila.frame?.simTimeMs ?? 0) > 20_000);
    await expect.poll(() => page.evaluate(() => window.__ventila.points)).toBeGreaterThan(1000);
  });

  test('VER-02 · una sesión de otro motor avisa en una franja que sigue al reanudar; una desconocida se rechaza (U-46)', async ({
    page,
  }) => {
    await open(page, { scenario: 'SC-01', speed: 4 });
    await page.locator('.palette-trigger').click();
    await page.locator('#palette-input').fill('Sesión y archivos');
    await page.locator('#palette-input').press('Enter');
    const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="exportSession"]')]);
    const sesion = JSON.parse(await fs.readFile((await descarga.path())!, 'utf8')) as SessionFile;
    await page.keyboard.press('Escape');
    const importar = (engineVersion: string) =>
      page.setInputFiles('#session-input', {
        name: 'sesion.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ ...sesion, engineVersion })),
      });
    const aviso = page.locator('#session-notice');
    const ultimoToast = page.locator('#toast-stack .toast').last();

    await importar('0.4.0');
    await expect(aviso).toBeVisible({ timeout: 15_000 });
    await expect(aviso).toContainText(`motor 0.4.0 y reproducida con el ${ENGINE_VERSION}`);
    await expect(aviso).toContainText('la reproducción puede no ser idéntica');
    // El aviso no es un toast: sigue a la vista mientras se mira la reproducción.
    await page.locator('#sim-pause').click();
    await expect.poll(() => page.evaluate(() => window.__ventila.running)).toBe(true);
    await expect(aviso).toBeVisible();

    await importar('9.9.9');
    await expect(ultimoToast).toContainText('Rechazada: engineVersion no soportada: 9.9.9');
    await expect(aviso).toBeVisible(); // la sesión anterior sigue cargada, y con ella su aviso

    await importar(ENGINE_VERSION);
    await expect(ultimoToast).toContainText('Sesión importada y reproducida en pausa');
    await expect(aviso).toBeHidden();

    // Cargar un caso deja atrás la sesión, y con ella su aviso.
    await importar('0.4.0');
    await expect(aviso).toBeVisible({ timeout: 15_000 });
    await page.locator('.palette-trigger').click();
    await page.locator('#palette-input').fill('CC-05');
    await page.locator('#palette-input').press('Enter');
    await expect(page.locator('#scenario-name')).toHaveText('Hipercapnia con pulmones sanos');
    await expect(aviso).toBeHidden();
  });
});

test.describe('DESC · desconexión del circuito', () => {
  test('abrir el circuito en la Y dispara la alarma alta; deshacer la resuelve y reconocer devuelve la banda al azul', async ({ page }) => {
    await open(page, { scenario: 'SC-23', speed: 4 });
    await showPanel(page, 'patient');
    await page.evaluate(() => window.__ventila.fault('disconnect'));
    await expect(page.locator('#alarm-label')).toHaveText('Prioridad alta · Paciente desconectado', { timeout: 20_000 });
    await expect(page.locator('#alarm-band')).toHaveClass(/high/);
    await expect.poll(async () => (await frame(page)).metrics.vte?.value ?? 1, { timeout: 15_000 }).toBeLessThan(0.01);
    await page.click('[data-action="undoEvent"]');
    await expect(page.locator('#alarm-label')).toHaveText('Alarmas resueltas', { timeout: 20_000 });
    await hidePanel(page);
    await page.click('[data-action="alarms"]');
    await page.click('[data-action="acknowledge"]');
    await page.waitForFunction(() => (window.__ventila.frame as { alarmBar: { color: string } }).alarmBar.color === 'green');
    await page.keyboard.press('Escape');
    await expect(page.locator('#alarm-label')).toHaveText('Sin alarmas');
  });
});

test.describe('TIE · controles de tiempo en la barra de curvas', () => {
  test('Pausar, velocidad y Congelar viven en .signal-toolbar y no se confunden', async ({ page }, info) => {
    await open(page, { speed: 4 });
    // En escritorio, además, «Curvas grandes / Equipo completo».
    await expect(page.locator('.signal-toolbar button:visible')).toHaveCount(info.project.name === 'mobile' ? 3 : 4);
    await expect(page.locator('#sim-pause')).toBeVisible();
    await expect(page.locator('#wave-options-button')).toBeVisible();
    await openPersonalization(page);
    await expect(page.locator('#freeze-button')).toBeVisible();
    await expect(page.locator('#speed-options')).toHaveAttribute('role', 'radiogroup');
    await expect(page.locator('#speed-options [role="radio"]')).toHaveCount(5);
    await page.click('#freeze-button');
    await expect(page.locator('#freeze-button')).toHaveClass(/active/);
    await expect(page.locator('#frozen-ribbon')).toBeVisible();
    await expect(page.locator('#sim-pause')).toContainText('Pausar'); // congelar no detiene la simulación
    await closePersonalization(page);
    await page.click('#sim-pause');
    await expect(page.locator('#sim-pause')).toHaveText('Reanudar');
    await page.click('#sim-pause');
    await expect(page.locator('#sim-pause')).toHaveText('Pausar');
    await openPersonalization(page);
    await expect(page.locator('#speed-options [aria-checked="true"]')).toHaveText('4×');
  });
  test('la velocidad se actualiza desde el menú y Escape devuelve el foco', async ({ page }) => {
    await open(page);
    await openPersonalization(page);
    await page.locator('#speed-options [data-speed="2"]').click();
    await expect.poll(() => page.evaluate(() => window.__ventila.speed)).toBe(2);
    await expect(page.locator('#speed-options [data-speed="2"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#speed-options')).toBeVisible();
    await expect(page.locator('#simulation-clock')).toContainText('2×');
    await page.locator('#speed-options [data-speed="4"]').focus();
    await closePersonalization(page);
    await expect(page.locator('#wave-options-button')).toBeFocused();
    await openPersonalization(page);
    await page.locator('#freeze-button').click();
    await expect(page.locator('#freeze-button')).toHaveClass(/active/);
  });
  test('una velocidad personalizada de la URL aparece entre las opciones', async ({ page }) => {
    await open(page, { speed: 3 });
    await openPersonalization(page);
    await expect(page.locator('#speed-options [data-speed="3"]')).toHaveAttribute('aria-checked', 'true');
  });
  test('la escala alterna entre automática y fija', async ({ page }) => {
    await open(page);
    await expect(page.locator('#wave-scale input[value="auto"]')).toBeChecked();
    await openPersonalization(page);
    await chooseRadio(page, 'wave-scale', 'fixed');
    await expect.poll(() => page.evaluate(() => window.__ventila.waveScale)).toBe('fixed');
    await chooseRadio(page, 'wave-scale', 'auto');
    await expect.poll(() => page.evaluate(() => window.__ventila.waveScale)).toBe('auto');
  });
  test('los controles de tiempo caben sin desbordar el ancho del viewport', async ({ page }, info) => {
    await open(page);
    await expect(page.locator('.signal-toolbar button:visible')).toHaveCount(info.project.name === 'mobile' ? 3 : 4);
    const d = await page.locator('.signal-toolbar').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(d.scroll).toBeLessThanOrEqual(d.client + 1);
  });
  test('la barra muestra como máximo cinco controles interactivos', async ({ page }) => {
    await open(page);
    const count = await page
      .locator('.signal-toolbar button:visible, .signal-toolbar select:visible, .signal-toolbar input:visible')
      .count();
    expect(count).toBeLessThanOrEqual(await page.evaluate(() => (matchMedia('(max-width:700px)').matches ? 6 : 5)));
  });
});

test.describe('CUR · comparación antes/después', () => {
  test('una intervención conserva automáticamente la última respiración completa como «Antes»', async ({ page }) => {
    await open(page, { speed: 4 });
    await expect.poll(async () => (await frame(page)).breathCount, { timeout: 20_000 }).toBeGreaterThanOrEqual(2);
    expect(await page.evaluate(() => window.__ventila.waveRef)).toBeNull();
    await page.click('[data-setting-quick="peep"]');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => window.__ventila.waveRef)).not.toBeNull();
    await expect(page.locator('#wave-ref-button')).toHaveClass(/active/);
  });
  test('Comparar última respiración dibuja el ciclo previo atenuado bajo la traza actual', async ({ page }) => {
    await open(page, { speed: 4 });
    await expect.poll(async () => (await frame(page)).breathCount, { timeout: 20_000 }).toBeGreaterThanOrEqual(2);
    await openPersonalization(page);
    await page.click('#wave-ref-button');
    await expect(page.locator('#wave-ref-button')).toHaveClass(/active/);
    await expect(page.locator('#wave-ref-button')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#wave-ref-button')).toContainText('Dejar de comparar');
    await expect.poll(() => page.evaluate(() => window.__ventila.waveRef)).not.toBeNull();
    await expect(page.locator('#wave-ref-clear')).toHaveCount(0);
    await closePersonalization(page);
    // Para que el fantasma no quede escondido bajo una curva idéntica, suben PEEP y Vt: la referencia queda
    // con la línea de base y el volumen viejos bajo la traza nueva — la separación es el punto didáctico.
    const bc0 = (await frame(page)).breathCount;
    await page.click('[data-setting-quick="peep"]');
    for (let k = 0; k < 6; k++) await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await page.click('[data-setting-quick="vt"]');
    for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await frame(page)).breathCount, { timeout: 20_000 }).toBeGreaterThanOrEqual(bc0 + 2);
    // Con la traza congelada el dibujo es estático: los únicos píxeles que cambian al quitar la referencia son
    // los del fantasma. La línea base se toma tras el primer repintado congelado.
    await openPersonalization(page);
    await page.click('#freeze-button');
    await expect(page.locator('#frozen-ribbon')).toBeVisible();
    await closePersonalization(page);
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>('#waves-canvas')!;
      (window as unknown as { __ventilashot: number[] }).__ventilashot = Array.from(
        c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data,
      );
    });
    const cambiados = () =>
      page.evaluate(() => {
        const c = document.querySelector<HTMLCanvasElement>('#waves-canvas')!;
        const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        const a = (window as unknown as { __ventilashot: number[] }).__ventilashot;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] !== a[i] || d[i + 1] !== a[i + 1] || d[i + 2] !== a[i + 2]) n++;
        return n;
      });
    // Un solo botón apaga todas las ayudas: curva previa, marcas de fase y presión, líneas de PEEP y Pmáx.
    await page.locator('#wave-aids-toggle').click();
    await expect(page.locator('#wave-aids-toggle')).toHaveAttribute('aria-pressed', 'false');
    await openPersonalization(page);
    await expect(page.locator('#wave-ref-button')).toBeDisabled();
    await closePersonalization(page);
    await expect.poll(cambiados, { timeout: 10_000 }).toBeGreaterThan(80);
    expect(await page.evaluate(() => window.__ventila.waveRef)).not.toBeNull();
    await page.locator('#wave-aids-toggle').click();
    await openPersonalization(page);
    await expect(page.locator('#wave-ref-button')).toBeEnabled();
    await closePersonalization(page);
    await expect.poll(cambiados, { timeout: 10_000 }).toBe(0);
  });
});

test.describe('CUR-07 · con la referencia a la vista, los ejes no se mueven salvo para no recortar', () => {
  const escala = (page: Page) => page.evaluate(() => window.__ventila.waveBounds!);
  const simMs = (page: Page, ms: number) =>
    page.waitForFunction((t) => (window.__ventila.frame?.simTimeMs ?? 0) >= t, ms, { timeout: 40_000 });

  test('SC-01: de VT 500 a 625 los ejes se mantienen y el pico de volumen sube ≥ 1,2× en el panel', async ({ page }) => {
    await open(page, { scenario: 'SC-01', speed: 4, instructor: 0, autopause: 20_000 });
    await simMs(page, 20_000);
    await openPersonalization(page);
    await page.click('#wave-ref-button');
    await closePersonalization(page);
    await expect.poll(() => page.evaluate(() => window.__ventila.waveRef)).not.toBeNull();
    const antes = await escala(page);
    expect(antes.bounds).toMatchObject({ pressure: 30, flow: 60, volume: 600 });
    await page.click('[data-setting-quick="vt"]');
    for (let k = 0; k < 5; k++) await page.keyboard.press('ArrowUp');
    await expect(page.locator('#quick-value')).toHaveValue('625');
    await page.keyboard.press('Enter');
    // 625 mL no caben bajo el techo de 600: el eje de volumen crece al confirmar, antes de que la curva se recorte, y
    // lo avisa. Presión y flujo siguen cabiendo y no se mueven.
    await expect.poll(async () => (await escala(page)).bounds.volume).toBe(800);
    const alConfirmar = await escala(page);
    expect(alConfirmar.avisos).toEqual(['volume']);
    await page.locator('#sim-pause').click();
    await simMs(page, 33_000);
    const despues = await escala(page);
    expect(despues.alcance.volume, 'ya se ven respiraciones de 625 mL').toBeGreaterThan(620);
    expect(despues.bounds, 'los ejes no se movieron con las respiraciones nuevas').toEqual(alConfirmar.bounds);
    expect({ pressure: despues.bounds.pressure, flow: despues.bounds.flow }).toEqual({
      pressure: antes.bounds.pressure,
      flow: antes.bounds.flow,
    });
    // Altura del pico de volumen en el panel, desde su suelo: 500 mL al confirmar, 625 mL después, con los mismos ejes.
    const altura = (e: typeof antes, picoMl: number) => (picoMl - e.bounds.minVolume) / (e.bounds.volume - e.bounds.minVolume);
    expect(altura(despues, despues.alcance.volume) / altura(alConfirmar, alConfirmar.alcance.volume)).toBeGreaterThanOrEqual(1.2);
  });

  test('«Restrictivo»: la respiración de transición no lleva el eje de flujo más allá de ±120', async ({ page }) => {
    // Al empezar la espiración (29,06 s) el transitorio es el mayor: con la escala de antes, ±160 durante una ventana.
    await open(page, { scenario: 'SC-01', speed: 4, instructor: 1, autopause: 29_060 });
    await simMs(page, 29_060);
    await showPanel(page, 'patient');
    await page.locator('#patient-profiles [data-profile="stiff"]').click();
    await expect
      .poll(() => page.evaluate(() => (window.__ventila.frame as unknown as { truth: { patient: { crs: number } } }).truth.patient.crs))
      .toBe(0.025);
    await page.evaluate(() => {
      const w = window as unknown as { __maxFlujo: number };
      w.__maxFlujo = 0;
      setInterval(() => (w.__maxFlujo = Math.max(w.__maxFlujo, window.__ventila.waveBounds?.bounds.flow ?? 0)), 20);
    });
    await page.locator('#sim-pause').click();
    await simMs(page, 43_500);
    const maxFlujo = await page.evaluate(() => (window as unknown as { __maxFlujo: number }).__maxFlujo);
    expect(maxFlujo).toBeLessThanOrEqual(120);
    // El paciente nuevo sí hace crecer el eje: su flujo espiratorio (≈ 82 L/min) no cabía en ±60.
    expect((await escala(page)).bounds.flow).toBe(100);
  });
});

test.describe('EXM · modo examen', () => {
  test('los valores medidos se ocultan hasta que el alumno los estima', async ({ page }) => {
    await open(page, { speed: 4 });
    await expect.poll(async () => (await frame(page)).metrics.ppeak?.value, { timeout: 20_000 }).not.toBeNull();
    const pico = page.locator('#numeric-grid [data-metric="ppeak"]');
    // Con los dos bloqueos hechos, la curva y su captura tienen las cinco cifras que el examen debe callar.
    for (const [boton, tipo] of [
      ['expiratory', 'expHold'],
      ['inspiratory', 'inspHold'],
    ] as const) {
      await page.locator(`.monitor-top [data-action="${boton}"]`).click();
      await page.click('#hold-run');
      await expect.poll(async () => (await frame(page)).procedure.last[tipo]?.quality, { timeout: 20_000 }).toBe('valid');
    }
    const real = (await frame(page)).metrics.ppeak!.value;
    await expect(pico.locator('.numeric-value')).not.toHaveText('?');
    await toggleExam(page);
    await expect(page.locator('#exam-toggle')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#exam-toggle')).toHaveClass(/active/);
    await expect.poll(() => page.evaluate(() => window.__ventila.exam.active)).toBe(true);
    await backToMonitor(page);
    // Las casillas con dato muestran «?»; las sin medición conservan el guion y explican el motivo debajo.
    await expect(pico.locator('.numeric-value')).toHaveText('?');
    await page.click('#numeric-grid [data-metric="ppeak"]');
    await expect(page.locator('#app-dialog')).toBeVisible();
    await expect(page.locator('#dialog-title')).toContainText('Estimar');
    await page.fill('#exam-estimate-input', String(Math.round(real! * 1.2)));
    await page.click('[data-action="examSubmit"]');
    await expect(page.locator('#app-dialog')).not.toBeVisible();
    await expect(pico.locator('.numeric-value')).toHaveText(String(Math.round(real!)));
    await expect(pico.locator('.numeric-age')).toContainText('Est.');
    await expect.poll(() => page.evaluate(() => window.__ventila.exam.estimates)).toBe(1);
    await expect(page.locator('.toast').last()).toContainText('estimaste');
    // La tabla de mediciones aplica la misma regla: estimada muestra el valor y la estimación; las demás siguen «?».
    await page.click('[data-view="data"]');
    const filaPico = page.locator('#data-table-body tr', { has: page.locator('[data-metric="ppeak"]') });
    await expect(filaPico).toContainText('Estimaste');
    const filaVte = page.locator('#data-table-body tr', { has: page.locator('[data-metric="vte"]') });
    await expect(filaVte).toContainText('?');
    await page.click('[data-view="waves"]');
    // La captura que se lleva el alumno tapa lo mismo que la pantalla: se lee lo que escribe en su lienzo.
    const escribe = (): Promise<string[]> =>
      page.evaluate(() => {
        const textos: string[] = [];
        const proto = CanvasRenderingContext2D.prototype,
          original = proto.fillText;
        proto.fillText = function (this: CanvasRenderingContext2D, ...args: Parameters<typeof original>) {
          textos.push(args[0]);
          return original.apply(this, args);
        };
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
        proto.fillText = original;
        return textos;
      });
    const captura = await escribe();
    // El aparato y su columna: el VTesp va con «?» en las dos partes, y la Ppico estimada, con su cifra.
    expect(captura.filter((s) => s === '?').length).toBeGreaterThan(5);
    expect(captura).toContain(String(Math.round(real!)));
    // El cuadro da el VTesp en litros y la casilla lo escribe en mililitros.
    expect(captura).not.toContain(String(Math.round((await frame(page)).metrics.vte!.value! * 1000)));
    // Las curvas de la captura y la ventana de bloqueo tampoco dan las cifras que faltan por estimar.
    expect(captura.filter((s) => /(Pplat|PEEPtot|PEEPe|ΔP|R·Q|Cstat) \d/.test(s))).toEqual([]);
    expect(captura.filter((s) => s.startsWith('Pplat ? cmH₂O'))).toHaveLength(1);
    // Al apagar el modo examen todo vuelve; al encenderlo de nuevo la estimación ya hecha sigue visible.
    await expect(page.locator('#exam-toggle')).toHaveAttribute('aria-checked', 'true');
    await toggleExam(page);
    await expect(pico.locator('.numeric-value')).toHaveText(String(Math.round(real!)));
    await expect(page.locator('#numeric-grid [data-metric="vte"] .numeric-value')).not.toHaveText('?');
    await toggleExam(page);
    await expect(page.locator('#numeric-grid [data-metric="vte"] .numeric-value')).toHaveText('?');
    await expect(pico.locator('.numeric-value')).toHaveText(String(Math.round(real!)));
  });

  test('el campo vacío no vale como cero y el Resumen no revela las cifras tapadas', async ({ page }) => {
    // Auditoría: `Number('')` aceptaba el vacío como 0, y la pestaña Resumen mostraba lo que la columna tapaba.
    await open(page, { speed: 4 });
    await expect.poll(async () => (await frame(page)).metrics.ppeak?.value, { timeout: 20_000 }).not.toBeNull();
    await toggleExam(page);
    const pico = page.locator('#numeric-grid [data-metric="ppeak"]');
    await expect(pico.locator('.numeric-value')).toHaveText('?');
    await page.click('#numeric-grid [data-metric="ppeak"]');
    await page.click('[data-action="examSubmit"]'); // sin escribir nada
    // El diálogo sigue abierto y no se registró estimación: el vacío no es una respuesta.
    await expect(page.locator('#app-dialog')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__ventila.exam.estimates)).toBe(0);
    await page.click('[data-action="closeDialog"]');
    // El Resumen no filtra lo que la columna tapa: ni el valor de la tarjeta ni la fórmula sustituida.
    await openFundamentos(page);
    await expect(page.locator('.edu-card').first().locator('header b')).toContainText('?');
    await expect(page.locator('.edu-card').first()).not.toContainText(/\d+ = /);
    // El modo examen vive en el menú «…» y se alterna desde cualquier lugar; al salir, la cifra y la sustitución vuelven.
    await toggleExam(page);
    await openFundamentos(page);
    await expect(page.locator('.edu-card').first().locator('header b')).not.toContainText('?');
  });
});

test.describe('LEC-E · lectura en vivo', () => {
  test('SC-24 nombra el disparo reverso bajo el equipo; en examen y con las ayudas apagadas se oculta', async ({ page }) => {
    await open(page, { scenario: 'SC-24', speed: 4 });
    const lectura = page.locator('#live-reading');
    // Antes de los 40 s todas las respiraciones son de la máquina: la única lectura es la contracción evocada.
    await expect(lectura).toBeVisible({ timeout: 20_000 });
    await expect(lectura).toContainText('Disparo reverso');
    await expect(lectura).toContainText('sedación');
    await toggleExam(page);
    await expect(lectura).toBeHidden();
    await toggleExam(page);
    await expect(lectura).toBeVisible();
    await page.locator('#wave-aids-toggle').click();
    await expect(page.locator('#wave-aids-toggle')).toHaveAttribute('aria-pressed', 'false');
    await expect(lectura).toBeHidden();
  });

  test('CC-08: la línea sigue nombrando el esfuerzo inefectivo aunque la misma respiración cicle tarde', async ({ page }) => {
    await open(page, { scenario: 'CC-08', speed: 4 });
    // Los nombres aparecen cuando el caso ya se respondió: aquí, con la respuesta juzgada en una comprobación.
    await responderCaso(page, 'tardio');
    // Se anotan los rótulos que pasan por la línea: el ciclado tardío de una respiración no debe tapar al inefectivo
    // de su espiración previa, que se lee a la vez.
    await page.evaluate(() => {
      const vistos = new Set<string>();
      (window as unknown as { __rotulos: Set<string> }).__rotulos = vistos;
      const caja = document.getElementById('live-reading')!;
      new MutationObserver(() => caja.querySelectorAll('p > b').forEach((b) => vistos.add(b.textContent ?? ''))).observe(caja, {
        childList: true,
        subtree: true,
      });
    });
    const rotulos = (): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __rotulos: Set<string> }).__rotulos]);
    await expect
      .poll(rotulos, { timeout: 45_000, intervals: [1000] })
      .toEqual(expect.arrayContaining(['Esfuerzo inefectivo', 'Ciclado tardío']));
  });
});

test.describe('LEC-F · lo medido no se vuelve a pedir', () => {
  test('la línea pide la PEEP total; tras el bloqueo dice cuánto dio, y otro ajuste la vuelve a pedir', async ({ page }) => {
    await open(page, { speed: 4 });
    await showPanel(page, 'patient');
    await page.locator('#patient-profiles [data-profile="obstructive"]').click();
    const lectura = page.locator('#live-reading');
    await expect(lectura).toContainText('Mide la PEEP total con un bloqueo espiratorio', { timeout: 20_000 });
    // Unas respiraciones para que el pulmón se asiente tras el cambio de paciente.
    const asentado = async (): Promise<void> => {
      const n = (await frame(page)).breathCount;
      await expect.poll(async () => (await frame(page)).breathCount, { timeout: 30_000 }).toBeGreaterThan(n + 8);
    };
    await asentado();
    await page.click('[data-action="expiratory"]');
    await page.selectOption('#hold-duration', '6');
    await page.click('#hold-run');
    await expect.poll(async () => (await frame(page)).procedure.last.expHold?.quality ?? null, { timeout: 20_000 }).toBe('valid');
    await expect(lectura).toContainText(/Medido: PEEP total \d+ y PEEPi \d+,\d cmH₂O/, { timeout: 20_000 });
    await expect(lectura).not.toContainText('Mide la PEEP');
    // Las cifras son las del panel del bloqueo.
    const [total, intrinseca] = [await page.locator('#hold-value').innerText(), await page.locator('#hold-second').innerText()];
    await expect(lectura).toContainText(`PEEP total ${total} y PEEPi ${intrinseca.replace('.', ',')} cmH₂O`);
    // Con otra FR ya no es ésa: pide repetirla, y tras medirla con el pulmón asentado dice la nueva.
    await page.click('[data-action="closeHold"]');
    await page.locator('[data-setting-quick="rr"]').click();
    await page.fill('#quick-value', '28');
    await page.locator('[data-action="confirmEdit"]').click();
    await expect(lectura).toContainText('Repite el bloqueo espiratorio: lo que mediste ya no vale', { timeout: 20_000 });
    await asentado();
    await page.click('[data-action="expiratory"]');
    await page.click('#hold-run');
    await expect(lectura).toContainText(/Medido: PEEP total \d+/, { timeout: 30_000 });
    expect(Number(await page.locator('#hold-value').innerText())).toBeGreaterThan(Number(total));
  });
});

/** Elige una respuesta del caso en curso y comprueba: la respuesta queda juzgada (en un mixto, siempre). */
async function responderCaso(page: Page, opcion: string): Promise<void> {
  await showPanel(page, 'case');
  await page.locator(`#instructor-case [data-case-option="${opcion}"]`).click();
  await page.locator('#instructor-case [data-action="checkCase"]').click();
  await expect.poll(() => page.evaluate(() => window.__ventila.lessonFlags.caseAnswerJudged)).toBe(true);
  await hidePanel(page);
}

test.describe('LEC-D · la lectura en vivo no responde por el alumno', () => {
  test('CC-06: antes de responder, la marca está en la curva sin nombre; tras responder, la línea dice «Esfuerzo inefectivo»', async ({
    page,
  }) => {
    await open(page, { scenario: 'CC-06', speed: 4 });
    const lectura = page.locator('#live-reading');
    // La marca aparece en la curva, rotulada «Asincronía»…
    await expect.poll(() => page.evaluate(() => window.__ventila.lecturaLabels), { timeout: 30_000 }).toContain('Asincronía');
    await expect(lectura).toBeVisible();
    await expect(lectura).toContainText('Asincronía');
    // …y ni la curva ni la línea dicen cuál es.
    await expect(lectura).not.toContainText(/inefectivo/i);
    expect(await page.evaluate(() => window.__ventila.lecturaLabels.some((l) => /inefectivo/i.test(l)))).toBe(false);
    // La reflexión tampoco la nombra.
    await expect(page.locator('#reflection-question')).not.toContainText(/sincron|soporte/i);

    await responderCaso(page, 'inefectivos');
    await expect(lectura).toContainText('Esfuerzo inefectivo', { timeout: 30_000 });
    await expect.poll(() => page.evaluate(() => window.__ventila.lecturaLabels), { timeout: 30_000 }).toContain('Esfuerzo inefectivo');
    await expect(page.locator('#reflection-question')).toContainText('soporte');
  });
});

test.describe('EXM · la mecánica del paciente no se ve en el examen ni durante un caso', () => {
  test('CC-01 en examen: el panel Paciente y «Datos del modelo» muestran «?» en la mecánica (ni R 25 ni τ)', async ({ page }) => {
    await open(page, { scenario: 'CC-01', speed: 4 });
    await expect.poll(async () => (await frame(page)).simTimeMs, { timeout: 20_000 }).toBeGreaterThan(2000);
    await toggleExam(page);
    await showPanel(page, 'patient');
    const controles = page.locator('#patient-controls');
    const valores = (): Promise<string[]> => controles.locator('input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
    await expect(controles).not.toContainText('25');
    expect(await valores()).not.toContain('25');
    expect(await controles.locator('[data-phys-number]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).toEqual([
      '?',
      '?',
      '?',
      '?',
    ]);
    await expect(page.locator('#mech-hidden-note')).toContainText('Modo examen');
    // En el examen no hay «Mostrar valores».
    await expect(page.locator('#show-values')).toBeHidden();
    await openModelData(page);
    for (const id of ['#truth-tauin', '#truth-tau', '#truth-auto', '#truth-clocal']) await expect(page.locator(id)).toHaveText('?');
    await expect(page.locator('#flyout-model')).not.toContainText(/\d,\d\d s/);
    await expect(page.locator('#flyout-model .mini-muscle')).toBeHidden();
  });

  test('CC-01 fuera del examen: la mecánica queda tras «Mostrar valores», que cuenta como ayuda', async ({ page }) => {
    await open(page, { scenario: 'CC-01', speed: 4 });
    await expect.poll(async () => (await frame(page)).simTimeMs, { timeout: 20_000 }).toBeGreaterThan(2000);
    await showPanel(page, 'patient');
    const resistencia = page.locator('#patient-controls [data-phys-number="resistance"]');
    await expect(resistencia).toHaveValue('?');
    await expect(resistencia).not.toBeEditable();
    await expect(page.locator('#patient-controls [data-phys-range="resistance"]')).toBeDisabled();
    await page.locator('#show-values').click();
    await expect(resistencia).toHaveValue('25');
    await expect(page.locator('#mech-hidden-note')).toBeHidden();
    const progreso = await page.evaluate(() => JSON.parse(localStorage.getItem('ventila.cases') ?? '{}'));
    expect(progreso['CC-01']).toMatchObject({ valoresVistos: true });
    // Fuera de un caso, sin examen, la mecánica está a la vista.
    await page.locator('#case-lock-note [data-action="freeExplore"]').click();
    await expect(page.locator('#patient-controls [data-phys-number="resistance"]')).toHaveValue('10');
  });
});

test.describe('EXM · ubicación del modo examen', () => {
  test('el interruptor vive en el menú «…» y no en el monitor', async ({ page }) => {
    await open(page);
    const button = page.locator('#exam-toggle');
    expect(await button.evaluate((el) => el.closest('#more-menu'))).not.toBeNull();
    await expect(page.locator('#monitor #exam-toggle')).toHaveCount(0);
    expect(await button.evaluate((el) => el.closest('.signal-toolbar'))).toBeNull();
    await page.locator('#more-button').click();
    await expect(button).toBeVisible();
    await expect(button).toContainText('Modo examen');
    await expect(button).toHaveAttribute('aria-checked', 'false');
  });
});

test.describe('BLD · bucle docente con presión muscular', () => {
  test('el bucle Pva·V con presión total se ve en el panel docente', async ({ page }) => {
    await open(page, { scenario: 'SC-19' });
    await showPanel(page, 'patient');
    await openModelData(page);
    const canvas = page.locator('#muscle-loop-canvas');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box && box.width > 0 && box.height > 0).toBe(true);
  });
});

test.describe('DEN · densidad de la columna numérica', () => {
  test('Casillas vive en Pantalla y se oculta fuera de Curvas', async ({ page }) => {
    await open(page);
    const density = page.locator('#numeric-density');
    expect(await density.evaluate((el) => el.tagName.toLowerCase())).toBe('fieldset');
    expect(await density.evaluate((el) => el.closest('#wave-options'))).not.toBeNull();
    await openPersonalization(page);
    await expect(density).toBeVisible();
    await closePersonalization(page);
    await page.locator('.monitor-nav [data-view="loops"]').click();
    await expect(density).toHaveJSProperty('hidden', true);
    await page.locator('.monitor-nav [data-view="waves"]').click();
    await expect(density).toHaveJSProperty('hidden', false);
    await openPersonalization(page);
    await expect(density).toBeVisible();
    await closePersonalization(page);
    await page.locator('.monitor-nav [data-view="data"]').click();
    await openPersonalization(page);
    await expect(density).toHaveJSProperty('hidden', true);
    await closePersonalization(page);
  });

  test('la selección de 6 casillas grandes persiste y vuelve a 13 sin romper la tabla', async ({ page, isMobile }) => {
    await open(page);
    const visibles = () => page.locator('#numeric-grid .numeric:visible');
    // El teléfono parte de seis.
    await expect(visibles()).toHaveCount(isMobile ? 6 : 13);
    await openPersonalization(page);
    await chooseRadio(page, 'numeric-density', '13');
    await expect(visibles()).toHaveCount(13);
    await chooseRadio(page, 'numeric-density', '6');
    await expect(visibles()).toHaveCount(6);
    await expect(page.locator('#numeric-density input[value="6"]')).toBeChecked();
    const rotulos = await visibles().locator('.numeric-label').allTextContents();
    // El orden es el de la rejilla completa (METRICS), con VTesp en su lugar habitual tras FR.
    // En el teléfono, las de «Curvas grandes»: la FiO₂ y la PEEP ya están en sus teclas.
    expect(rotulos).toEqual(
      isMobile ? ['Ppico', 'Pplat', 'VMesp', 'FR', 'VTesp', 'ΔP estática'] : ['Ppico', 'PEEPe', 'Pplat', 'FR', 'VTesp', 'FiO₂'],
    );
    const vista = await page.locator('#view-waves').evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
    expect(vista.scroll).toBeLessThanOrEqual(vista.client + 1);
    // La preferencia persiste entre recargas.
    await page.reload();
    await expect(page.locator('#numeric-grid .numeric:visible')).toHaveCount(6);
    await openPersonalization(page);
    await chooseRadio(page, 'numeric-density', '13');
    await expect(page.locator('#numeric-grid .numeric:visible')).toHaveCount(13);
    await expect(page.locator('#numeric-density input[value="13"]')).toBeChecked();
    // La tabla «Datos» completa no cambia con las casillas: diez filas en la primera tabla y trece en la segunda (las tres
    // últimas, de la esofágica simulada).
    await closePersonalization(page);
    await page.locator('.monitor-nav [data-view="data"]').click();
    await expect(page.locator('#data-table-body tr[data-row]')).toHaveCount(10);
    await expect(page.locator('#data-table-body-2 tr[data-row]')).toHaveCount(13);
  });
});

test.describe('RT · disparo reverso (SC-24)', () => {
  test('cargar SC-24 muestra la amplitud evocada 8 en el panel del paciente', async ({ page }) => {
    await open(page, { scenario: 'SC-24' });
    await showPanel(page, 'patient');
    await openMoreParams(page, 'esfuerzo');
    await expect(page.locator('[data-phys-number="reverseAmp"]')).toHaveValue('8');
    await expect(page.locator('[data-phys-number="reverseDelay"]')).toHaveValue('0.5');
  });
});

test.describe('PRE · presets de mecánica del paciente', () => {
  test('«TET 7,0 mm» fija el deslizador K₂ a 9,2 y moverlo a mano deja «Personalizado»', async ({ page }) => {
    await open(page);
    await showPanel(page, 'patient');
    await openMoreParams(page, 'via');
    const tubo = page.locator('#preset-tube');
    await expect(tubo).toHaveValue('none');
    await tubo.selectOption('id70');
    await expect(page.locator('[data-phys-number="rohrer"]')).toHaveValue('9.2');
    await expect(tubo).toHaveValue('id70');
    // Mover el deslizador a mano deja el preset en «Personalizado» (opción oculta, seleccionada).
    await page.locator('[data-phys-range="rohrer"]').fill('5');
    await expect(page.locator('[data-phys-range="rohrer"]')).toHaveValue('5');
    await expect(tubo).toHaveValue('custom');
    await openMoreParams(page, 'pulmon');
    const tejido = page.locator('#preset-tissue');
    await tejido.selectOption('healthy');
    await expect(page.locator('[data-phys-number="viscoelastic"]')).toHaveValue('3');
    await expect(page.locator('#preset-tissue-note')).toContainText('D’Angelo');
  });
});

test.describe('PAC · panel Paciente esencial', () => {
  test('cuatro controles a la vista (con las dos resistencias); la mecánica avanzada sale de la barra en cinco pestañas, un grupo a la vez', async ({
    page,
  }) => {
    await open(page, { scenario: 'SC-02' });
    await showPanel(page, 'patient');
    await expect(page.locator('#instructor-patient [data-phys-range]:visible')).toHaveCount(4);
    await expect(page.locator('#instructor-patient [data-phys-range="expResistance"]')).toBeVisible();
    await expect(page.locator('#flyout-advanced')).toBeHidden();

    await openMoreParams(page, 'via');
    await expect(page.locator('#advanced-tabs [data-group]')).toHaveCount(5);
    await expect(page.locator('#patient-extra-controls [data-group]:visible')).toHaveCount(1);
    await expect(page.locator('[data-phys-range="eflPcrit"]')).toBeVisible();
    await expect(page.locator('[data-phys-range="effortExp"]')).toBeHidden();
    await openMoreParams(page, 'esfuerzo');
    await expect(page.locator('[data-phys-range="effortExp"]')).toBeVisible();
  });

  test('los paneles laterales: uno a la vez, Esc devuelve el foco y se cierran al ir a Casos', async ({ page }, info) => {
    // En móvil el panel ocupa la pantalla y tapa la barra: allí se prueba abrirlo y cerrarlo (mobile.spec.ts).
    test.skip(info.project.name === 'mobile', 'sólo escritorio');
    await open(page, { scenario: 'SC-02' });
    await showPanel(page, 'patient');
    await openMoreParams(page, 'pulmon');
    await openModelData(page);
    await expect(page.locator('#flyout-advanced')).toBeHidden();
    await expect(page.locator('[data-flyout="model"]')).toHaveAttribute('aria-expanded', 'true');
    // Sale del borde derecho de la barra, sin taparla.
    const [barra, panel] = await Promise.all([page.locator('#instructor').boundingBox(), page.locator('#flyout-model').boundingBox()]);
    expect(panel!.x).toBeGreaterThanOrEqual(barra!.x + barra!.width);
    await page.locator('#flyout-model-title').press('Escape');
    await expect(page.locator('#flyout-model')).toBeHidden();
    await expect(page.locator('[data-flyout="model"]')).toBeFocused();
    await openModelData(page);
    await page.locator('[data-instructor="case"]').click();
    await expect(page.locator('#flyout-model')).toBeHidden();
  });
});

test.describe('RC · reclutamiento alveolar con histéresis (SC-25)', () => {
  const ponerPeep = async (page: Page, peep: number): Promise<void> => {
    await page.click('[data-setting-quick="peep"]');
    await page.fill('#quick-value', String(peep));
    await page.click('[data-action="confirmEdit"]');
    await page.waitForFunction((p) => (window.__ventila.frame as unknown as { settings: { peep: number } }).settings.peep === p, peep, {
      timeout: 20_000,
    });
  };
  const reclutado = (page: Page): Promise<number> =>
    page.evaluate(() => (window.__ventila.frame as unknown as { truth: { recruited: number } }).truth.recruited);

  test('subir PEEP por encima de la apertura recluta; bajarla por encima del cierre lo conserva', async ({ page }) => {
    await open(page, { scenario: 'SC-25', speed: 8 });
    await showPanel(page, 'patient');
    await openModelData(page);
    // La celda del modelo aparece sólo con reclutamiento configurado, y arranca en 0 % (PEEP 5, picos ~22 < pOpen 28).
    await expect(page.locator('#truth-recruit-cell')).toBeVisible();
    expect(await reclutado(page)).toBeLessThan(0.05);
    await hidePanel(page);
    // PEEP 20: los picos inspiratorios (~37) superan pOpen y la fracción abierta sube respiración a respiración.
    await ponerPeep(page, 20);
    await page.waitForFunction(() => (window.__ventila.frame as unknown as { truth: { recruited: number } }).truth.recruited > 0.9, null, {
      timeout: 40_000,
    });
    // De vuelta a PEEP 10 —dentro de la banda, por encima del cierre— se conserva lo abierto: histéresis.
    await ponerPeep(page, 10);
    const n = (await frame(page)).breathCount;
    await page.waitForFunction((b) => (window.__ventila.frame as unknown as { breathCount: number }).breathCount >= b + 4, n, {
      timeout: 40_000,
    });
    expect(await reclutado(page)).toBeGreaterThan(0.9);
    await expect(page.locator('#truth-recruit')).not.toHaveText(/^0\s*%$/);
  });
});

test.describe('PREF · bienvenida y memoria de preferencias', () => {
  test('la primera visita ofrece explorar o casos clínicos; la bienvenida no se repite', async ({ page }) => {
    await open(page, {}, { firstRun: true });
    await expect(page.locator('#dialog-title')).toHaveText('Bienvenido a Ventila Lab');
    await expect(page.locator('#welcome-free')).toBeFocused();
    await expect(page.locator('#dialog-content')).toContainText('Un ventilador virtual para aprender mecánica respiratoria sin riesgo.');
    // Casos clínicos lleva a la lista de casos, en el panel lateral.
    await page.click('#welcome-guided');
    await expect(page.locator('#app-dialog')).toBeHidden();
    await expect(page.locator('#instructor-case [data-case-id="CC-01"]')).toBeVisible();
    await page.reload();
    await page.waitForFunction(() => !!window.__ventila && window.__ventila.frame !== null, null, { timeout: 15_000 });
    await expect(page.locator('#app-dialog')).toBeHidden();
  });

  test('restaura escenario, vista y ventana de curvas al recargar', async ({ page }) => {
    await open(page);
    await page.click('.app-context');
    const card = page.locator('#instructor-case [data-case-id="CC-03"]');
    const scenarioName = (await card.locator('strong').textContent())?.trim() ?? '';
    await card.click();
    await expect(page.locator('#scenario-name')).toHaveText(scenarioName);
    await hidePanel(page);
    await page.locator('.monitor-nav [data-view="loops"]').click();
    await expect(page.locator('#view-loops')).toHaveClass(/active/);
    await openPersonalization(page);
    await chooseRadio(page, 'wave-window', '24');
    await page.reload();
    await page.waitForFunction(() => !!window.__ventila && window.__ventila.frame !== null, null, { timeout: 15_000 });
    await expect(page.locator('#scenario-name')).toHaveText(scenarioName);
    await expect(page.locator('#view-loops')).toHaveClass(/active/);
    await expect(page.locator('#wave-window input[value="24"]')).toBeChecked();
    await expect(page.locator('#toast-stack .toast').last()).toContainText(`Continúas en: ${scenarioName}`);
  });

  test('un escenario de la dirección tiene prioridad sobre el guardado', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('ventila.prefs', JSON.stringify({ v: 1, lastScenario: 'SC-03', welcomed: true }));
    });
    await open(page, { scenario: 'SC-01' }, { firstRun: true });
    await expect(page.locator('#scenario-name')).toHaveText('Exploración libre');
  });

  test('restablecer preferencias borra las de vista, conserva bienvenida y escenario, y avisa que se aplicará al recargar', async ({
    page,
  }) => {
    await open(page);
    await page.evaluate(() =>
      localStorage.setItem(
        'ventila.prefs',
        JSON.stringify({ v: 1, welcomed: true, lastScenario: 'SC-01', waveWindow: '6', tileDensity: 6 }),
      ),
    );
    await page.locator('.palette-trigger').click();
    await page.locator('#palette-input').fill('Sesión y archivos');
    await page.locator('#palette-input').press('Enter');
    await page.click('#app-dialog [data-action="resetPrefs"]');
    await expect(page.locator('#toast-stack .toast').last()).toHaveText('Preferencias de vista restablecidas: se aplican al recargar');
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ventila.prefs') ?? '{}')))
      .toEqual({ v: 1, welcomed: true, lastScenario: 'SC-01' });
  });
});

test.describe('PAT · perfiles del paciente', () => {
  test('aplicar un perfil en Paciente conserva sesión, tiempo, ajustes y lo hecho en la práctica', async ({ page }) => {
    await open(page, { scenario: 'SC-01', speed: 4 });
    await page.click('[data-action="inspiratory"]');
    await page.click('#hold-run');
    await expect
      .poll(() => page.evaluate(() => window.__ventila.frame?.procedure.last.inspHold?.quality ?? null), { timeout: 25_000 })
      .toBe('valid');
    await page.click('[data-action="closeHold"]');
    await page.locator('#sim-pause').click();
    await expect.poll(() => page.evaluate(() => window.__ventila.running)).toBe(false);
    const estado = () =>
      page.evaluate(() => {
        const current = window.__ventila.frame as unknown as {
          simTimeMs: number;
          settings: unknown;
          truth: { patient: unknown; effort: unknown };
        };
        return {
          simTimeMs: current.simTimeMs,
          settings: current.settings,
          patient: current.truth.patient,
          effort: current.truth.effort,
          scenario: document.querySelector('#scenario-name')?.textContent,
          lessonFlags: (window.__ventila as unknown as { lessonFlags: Record<string, unknown> }).lessonFlags,
        };
      });
    const before = await estado();
    const profile = PATIENT_PROFILES.find((item) => item.id === 'stiff')!;
    const expected = JSON.parse(JSON.stringify(profileState(profile))) as { patient: unknown; effort: unknown };
    await showPanel(page, 'patient');
    await page.locator('#patient-profiles [data-profile="stiff"]').click();
    await expect(page.locator('#toast-stack .toast').last()).toContainText('Perfil aplicado: Restrictivo');
    await expect.poll(async () => (await estado()).patient).toEqual(expected.patient);
    const after = await estado();
    expect(after.effort).toEqual(expected.effort);
    expect(after.settings).toEqual(before.settings);
    expect(after.scenario).toBe(before.scenario);
    expect(after.simTimeMs).toBe(before.simTimeMs);
    expect(after.lessonFlags).toEqual(before.lessonFlags);
  });

  test('los perfiles están deshabilitados en una referencia fotográfica', async ({ page }) => {
    await open(page, { fixture: 'P1' });
    await expect(page.locator('#scenario-name')).toContainText('Referencia fotográfica P1');
    await showPanel(page, 'patient');
    await expect(page.locator('#patient-profiles [data-profile]')).toHaveCount(PATIENT_PROFILES.length);
    await expect(page.locator('#patient-profiles [data-profile]:disabled')).toHaveCount(PATIENT_PROFILES.length);
  });

  test('aplica, deshace y restablece mecánica con perfiles completos', async ({ page }) => {
    await open(page, { scenario: 'SC-01' });
    await showPanel(page, 'patient');
    await expect(page.locator('#patient-profiles')).toBeVisible();
    const programmedSettings = (await frame(page)).settings;

    const healthy = page.locator('#patient-profiles [data-profile="healthy"]');
    const stiff = page.locator('#patient-profiles [data-profile="stiff"]');
    await expect(healthy).toHaveAttribute('aria-pressed', 'true');
    await stiff.click();
    await expect(page.locator('[data-phys-number="compliance"]')).toHaveValue('25');
    await expect(stiff).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#profile-status')).toHaveText('');
    await expect(page.locator('#toast-stack .toast').last()).toHaveText(
      'Perfil aplicado: Restrictivo. La programación del ventilador no cambia.',
    );
    expect((await frame(page)).settings).toEqual(programmedSettings);
    // En el teléfono la hoja se cierra con el aviso del perfil para dejar ver las curvas (FDU-07): se vuelve a abrir.
    await showPanel(page);

    const compliance = page.locator('[data-phys-number="compliance"]');
    await compliance.fill('40');
    await compliance.dispatchEvent('change');
    await expect
      .poll(() =>
        page.evaluate(() => (window.__ventila.frame as unknown as { truth: { patient: { crs: number } } }).truth.patient.crs * 1000),
      )
      .toBe(40);
    await expect(page.locator('.profile-chip[aria-pressed="true"]')).toHaveCount(0);
    await expect(page.locator('#profile-status')).toHaveText('Personalizado');

    // Deshacer sólo se ve cuando hay algo que deshacer; revierte el último perfil aplicado: vuelve el de partida, aunque luego se tocara un control a mano.
    await page.click('#undo-event');
    await expect(page.locator('[data-phys-number="compliance"]')).toHaveValue('50');
    await expect(healthy).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#profile-status')).toHaveText('');

    await page.locator('#patient-profiles [data-profile="obstructive"]').click();
    await expect(page.locator('#toast-stack .toast').last()).toContainText('Perfil aplicado: Obstructivo');
    await showPanel(page);
    await expect(page.locator('#patient-profiles [data-profile="obstructive"]')).toHaveAttribute('aria-pressed', 'true');
    await page.click('[data-action="resetPatient"]');
    await expect(page.locator('[data-phys-number="compliance"]')).toHaveValue('50');
    await expect(healthy).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#profile-status')).toHaveText('');
    const resetPatient = await page.evaluate(
      () =>
        (
          window.__ventila.frame as unknown as {
            truth: { patient: { crs: number; recruit?: unknown; sigmoid?: unknown; second?: unknown } };
          }
        ).truth.patient,
    );
    expect(resetPatient.crs).toBe(0.05);
    expect(resetPatient.recruit).toBeUndefined();
    expect(resetPatient.sigmoid).toBeUndefined();
    expect(resetPatient.second).toBeUndefined();
  });
});

test.describe('MES · meseta anotada y mediciones a un clic', () => {
  const meseta = (page: Page) => page.evaluate(() => window.__ventila.meseta);
  /**
   * Bloqueo inspiratorio de 3 s pedido con el reloj parado a los 8 s (primera pausa automática) y mirado a los 16 s
   * (segunda): la respiración del bloqueo ya terminó y la meseta sigue en la ventana.
   */
  async function bloqueoALos8(page: Page, scenario: string, antes?: () => Promise<void>): Promise<void> {
    await open(page, { scenario, speed: 4, instructor: 0, autopause: '8000,16000' });
    await page.waitForFunction(() => (window.__ventila.frame?.simTimeMs ?? 0) >= 8000);
    if (antes) await antes();
    await page.click('[data-action="inspiratory"]');
    await page.click('#hold-run');
    await page.waitForFunction(() => (window.__ventila.frame?.simTimeMs ?? 0) >= 16000 && !window.__ventila.running, null, {
      timeout: 20_000,
    });
    await page.click('[data-action="closeHold"]');
    expect((await frame(page)).procedure.last.inspHold?.quality).toBeTruthy();
  }

  test('MES-E1 · tras un bloqueo válido en SC-01 la curva lleva R·Q y ΔP con las cifras del bloqueo', async ({ page }) => {
    await bloqueoALos8(page, 'SC-01');
    const h = (await frame(page)).procedure.last.inspHold!;
    expect(h.quality).toBe('valid');
    await expect.poll(() => meseta(page)).not.toBeNull();
    const m = (await meseta(page))!;
    const pplat = h.values.pplat!.value!,
      dp = h.values.driving!.value!;
    expect(Math.abs(m.meseta.pplat - pplat)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(m.meseta.dp - dp)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(m.meseta.rq - (m.meseta.ppico - pplat))).toBeLessThanOrEqual(0.05);
    expect(m.meseta.rq).toBeCloseTo(5, 0);
    expect(m.meseta.dp).toBeCloseTo(10, 0);
    // Los corchetes caen dentro del panel de presión (el primer tercio del lienzo).
    const ancho = await anchoLogico(page);
    for (const c of m.cajas) {
      expect(c.x0).toBeGreaterThanOrEqual(47 - 2);
      expect(c.x1).toBeLessThanOrEqual(ancho - 9 + 2);
      expect(c.y0).toBeGreaterThanOrEqual(0);
      expect(c.y1).toBeLessThanOrEqual((ancho * (491 / 608)) / 3);
    }
  });

  for (const caso of ['examen', 'sin ayudas'] as const)
    test(`MES-E2 · ${caso}: el bloqueo válido no se anota`, async ({ page }) => {
      await bloqueoALos8(page, 'SC-01', async () => {
        if (caso === 'examen') await toggleExam(page);
        else await page.click('#wave-aids-toggle');
      });
      expect((await frame(page)).procedure.last.inspHold?.quality).toBe('valid');
      // Tras pintar al menos un cuadro con la respiración del bloqueo ya registrada.
      await page.waitForTimeout(300);
      expect(await meseta(page)).toBeNull();
    });

  test('MES-E3 · con esfuerzo (SC-10) la meseta no es válida y no se anota', async ({ page }) => {
    await bloqueoALos8(page, 'SC-10');
    expect((await frame(page)).procedure.last.inspHold?.quality).toBe('invalid');
    await page.waitForTimeout(300);
    expect(await meseta(page)).toBeNull();
  });

  test('MES-E4 · pulsar un corchete abre el Aula en Presiones', async ({ page }) => {
    await bloqueoALos8(page, 'SC-01');
    // El Aula abierta en otra pestaña: el corchete tiene que llevar a Presiones.
    await openFundamentos(page);
    await page.click('#teaching-tabs [data-edu-tab="proteccion"]');
    await expect(page.locator('#teaching-tabs [data-edu-tab="proteccion"]')).toHaveAttribute('aria-pressed', 'true');
    await backToMonitor(page);
    const m = (await meseta(page))!;
    expect(m).not.toBeNull();
    const caja = (await page.locator('#waves-canvas').boundingBox())!;
    const c = m.cajas[0]!;
    const k = caja.width / (await anchoLogico(page));
    await page.mouse.click(caja.x + ((c.x0 + c.x1) / 2) * k, caja.y + ((c.y0 + c.y1) / 2) * k);
    await expect(page.locator('#learn-theory')).toBeInViewport({ timeout: 15_000 });
    await expect(page.locator('#teaching-tabs [data-edu-tab="presiones"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#teaching-body')).toContainText('Pva = PEEP + R·Q + V/C');
  });

  test('MES-E5 · en frío, de la casilla Pplat a su valor en dos clics', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0 });
    const pplat = page.locator('#numeric-grid [data-metric="pplat"]');
    await expect(pplat.locator('.numeric-value')).toHaveText('—');
    await pplat.click(); // 1
    await page.getByRole('button', { name: 'Medir ahora' }).click(); // 2
    await expect(page.locator('#hold-panel')).toBeVisible();
    await expect(page.locator('#hold-duration')).toHaveValue('3');
    await expect(pplat.locator('.numeric-value')).toHaveText(/^\d+$/, { timeout: 20_000 });
    await expect(pplat.locator('.numeric-age')).toHaveText(/^hace \d+ s$/);
    // Con valor la ficha ya no ofrece medir.
    await page.click('[data-action="closeHold"]');
    await pplat.click();
    await expect(page.locator('#app-dialog')).toBeVisible();
    await expect(page.locator('[data-action="measureNow"]')).toHaveCount(0);
  });

  test('MES-E5b · si la meseta no se asienta, el panel propone 6 s y al repetir mide (EPOC de CC-02); otro paciente vuelve a 3 s', async ({
    page,
  }) => {
    await open(page, { scenario: 'CC-02', speed: 4, instructor: 0 });
    const pplat = page.locator('#numeric-grid [data-metric="pplat"] .numeric-value');
    await page.locator('#numeric-grid [data-metric="pplat"]').click();
    await page.getByRole('button', { name: 'Medir ahora' }).click();
    await expect(page.locator('#hold-status')).toContainText('No válida: la presión aún no se asienta', { timeout: 20_000 });
    await expect(page.locator('#hold-duration')).toHaveValue('6');
    await expect(pplat).toHaveText('—');
    await page.click('#hold-run');
    await expect(pplat).toHaveText(/^\d+$/, { timeout: 20_000 });
    // Al cambiar de paciente, la duración de siempre: la de la EPOC no se hereda.
    await page.click('[data-action="closeHold"]');
    const nombre = await page.locator('#scenario-name').innerText();
    await page.locator('.app-context').click();
    await page.locator('#instructor-case [data-case-id="CC-01"]').click();
    await expect(page.locator('#scenario-name')).not.toHaveText(nombre);
    await page.locator('[data-action="inspiratory"]').click();
    await expect(page.locator('#hold-duration')).toHaveValue('3');
  });

  test('MES-E5c · con una fuga la presión no se asienta por más tiempo que se le dé: el panel no pasa de 6 s', async ({ page }) => {
    await open(page, { scenario: 'SC-22', speed: 4, instructor: 0 });
    await page.locator('[data-action="inspiratory"]').click();
    for (let i = 0; i < 2; i++) {
      const previo = await page.evaluate(() => window.__ventila.frame?.procedure.last.inspHold?.procedureId);
      await page.click('#hold-run');
      await page.waitForFunction(
        (id) => {
          const h = window.__ventila.frame?.procedure.last.inspHold;
          return !!h && h.procedureId !== id;
        },
        previo,
        { timeout: 20_000 },
      );
      await expect(page.locator('#hold-status')).toContainText('No válida');
      await expect(page.locator('#hold-duration')).toHaveValue('6');
    }
    await expect(page.locator('#hold-value')).toHaveText('✕');
  });

  test('MES-E6 · la definición de una casilla aparece al pasar el puntero y no tapa ninguna cifra', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0 });
    for (const key of ['pplat', 'vte', 'driving']) {
      const casilla = page.locator(`#numeric-grid [data-metric="${key}"]`);
      await casilla.hover();
      const tip = page.locator('#numeric-tip');
      await expect(tip).toBeVisible();
      if (key === 'pplat') await expect(tip).toContainText('Pplat · Presión con el flujo detenido');
      if (key === 'pplat') await expect(tip).toContainText('Medir ahora');
      const t = (await tip.boundingBox())!;
      const casillas = await page
        .locator('#numeric-grid .numeric')
        .evaluateAll((els) =>
          els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => e.getBoundingClientRect().toJSON() as DOMRect),
        );
      for (const r of casillas) {
        const pisa = t.x < r.right && t.x + t.width > r.left && t.y < r.bottom && t.y + t.height > r.top;
        expect(pisa, `la definición de ${key} tapa una casilla`).toBe(false);
      }
    }
    await page.mouse.move(0, 0);
    await expect(page.locator('#numeric-tip')).toBeHidden();
  });
});
