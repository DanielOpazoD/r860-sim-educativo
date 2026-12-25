import { expect, test } from '@playwright/test';
import { frame, open } from './helpers';

// Modo A/C PC, edición libre con el deslizador (sólo valores admitidos), equivalencia ± / deslizador / rueda, y retroalimentación de bloqueos.
test.describe('A/C PC y edición', () => {
  test('cambiar a A/C PC desde el menú de modos: teclas rápidas, curvas y VT esperado', async ({ page }) => {
    await open(page, { speed: 4 });
    await page.locator('[data-action="modes"]').first().click();
    await page.click('.mode-option[data-mode="AC_PC"]');
    // En presión control el flujo es resultado: la línea de tiempos no lo da como si se programara.
    await expect(page.locator('#mode-timing')).toHaveText('Ti 1.00 s · Te 3.00 s · ciclo 4.00 s');
    await expect(page.locator('#mode-fields')).toContainText('controlado por presión');
    await page.click('[data-action="confirmModes"]');
    await expect(page.locator('#quick-mode')).toContainText('A/C PC');
    await expect.poll(async () => (await frame(page)).settings.mode).toBe('AC_PC');
    await expect(page.locator('#quick-controls [data-key]')).toHaveCount(6); // PC: sin Plimit
    expect(await page.$$eval('#quick-controls [data-key]', (e) => e.map((x) => (x as HTMLElement).dataset.key))).toEqual([
      'fio2',
      'pinsp',
      'rr',
      'ie',
      'peep',
      'pmax',
    ]);
    await expect.poll(async () => (await frame(page)).metrics.ppeak?.value ?? 0, { timeout: 15_000 }).toBeCloseTo(15, 0); // PEEP 5 + Pinsp 10
    // BM-03 en el motor: C 50 mL/cmH2O · Pinsp 10 · Ti 1 s → VT ≈ 432 mL (1 − e^−2)
    await expect.poll(async () => (await frame(page)).metrics.vte?.value ?? 0, { timeout: 15_000 }).toBeGreaterThan(0.4);
    expect((await frame(page)).metrics.vte?.value ?? 1).toBeLessThan(0.45);
  });

  test('deslizador recorre sólo valores admitidos; ± y deslizador coinciden; escritura fuera de rejilla sugiere el más cercano', async ({
    page,
    isMobile,
  }) => {
    await open(page, { speed: 4 });
    await page.click('[data-setting-quick="vt"]');
    const range = page.locator('#quick-range');
    await expect(range).toBeEnabled();
    expect(await range.getAttribute('step')).toBe('1');
    const start = Number(await range.inputValue());
    await page.click('[data-action="editPlus"]');
    await page.click('[data-action="editPlus"]');
    expect(Number(await range.inputValue())).toBe(start + 2);
    await expect.poll(() => page.evaluate(() => window.__ventila.edit.draftDisplay)).toBe(550);
    // El deslizador por índice produce exactamente el mismo escalón que dos «−».
    await range.evaluate((e: HTMLInputElement, v) => {
      e.value = String(v);
      e.dispatchEvent(new Event('input', { bubbles: true }));
    }, start);
    await expect.poll(() => page.evaluate(() => window.__ventila.edit.draftDisplay)).toBe(500);
    // Arrastrar a un extremo nunca sale de la rejilla ni del dominio.
    await range.evaluate((e: HTMLInputElement) => {
      e.value = e.max;
      e.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect.poll(() => page.evaluate(() => window.__ventila.edit.draftDisplay)).toBe(2000);
    await expect(page.locator('#quick-validation')).toBeHidden();
    await page.fill('#quick-value', '287');
    await expect(page.locator('#quick-validation')).toContainText('no es un valor admitido');
    await expect(page.locator('#quick-validation')).toContainText('285');
    await page.fill('#quick-value', '600');
    // En el teléfono la ventana queda sobre la perilla: se confirma con su botón.
    await page.click(isMobile ? '[data-action="confirmEdit"]' : '[data-action="knob"]');
    await expect.poll(async () => (await frame(page)).settings.vt, { timeout: 15_000 }).toBe(0.6);
  });

  test('PEEP: el primer paso del deslizador es Off, no 0', async ({ page }) => {
    await open(page, { speed: 4 });
    await page.click('[data-setting-quick="peep"]');
    const range = page.locator('#quick-range');
    await range.evaluate((e: HTMLInputElement) => {
      e.value = '0';
      e.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect.poll(() => page.evaluate(() => window.__ventila.edit.draftDisplay)).toBe('off');
    await range.evaluate((e: HTMLInputElement) => {
      e.value = '1';
      e.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect.poll(() => page.evaluate(() => window.__ventila.edit.draftDisplay)).toBe(1);
  });

  test('bloqueo inspiratorio rechazado por Pmáx: resultado no válido con motivo legible en el panel, sin aviso que lo tape', async ({
    page,
  }) => {
    await open(page, { scenario: 'SC-09', speed: 4 });
    await expect.poll(async () => (await frame(page)).simTimeMs, { timeout: 20_000 }).toBeGreaterThan(14_000);
    await page.click('[data-action="inspiratory"]');
    await page.click('#hold-run');
    await expect.poll(async () => (await frame(page)).procedure.last.inspHold?.quality ?? null, { timeout: 20_000 }).toBe('invalid');
    await expect(page.locator('#hold-status')).toContainText('No válida');
    // Sin reintentos: el aviso se va solo a los pocos segundos y una espera lo daría por ausente.
    expect(await page.locator('.toast').count()).toBe(0);
    await expect(page.locator('#hold-status')).not.toContainText('pmaxEndedInspiration');
  });

  test('▶ es idempotente mientras hay solicitud; «Cancelar» la anula y se anuncia', async ({ page }) => {
    await open(page, { speed: 0.25 }); // a un cuarto de velocidad la solicitud sigue en cola cuando se pulsa por segunda vez
    await page.click('[data-action="expiratory"]');
    await page.click('#hold-run');
    await expect.poll(async () => (await frame(page)).procedure.hold).not.toBeNull();
    await page.locator('#hold-run').dispatchEvent('click'); // doble pulsación: no cancela ni duplica
    await page.waitForTimeout(150);
    expect(((await frame(page)).procedure.hold as { procedureId?: string } | null)?.procedureId).toBe('p1');
    await expect(page.locator('#hold-cancel')).toBeVisible();
    await page.click('#hold-cancel');
    await expect(page.locator('.toast').last()).toContainText(/cancelad/);
    await expect.poll(async () => (await frame(page)).procedure.hold).toBeNull();
  });

  test('Escape cierra primero el diálogo y el reloj del monitor muestra la hora del día', async ({ page }) => {
    await open(page);
    await expect(page.locator('#monitor-clock')).toHaveText(/^21:0\d$/);
    await page.click('[data-action="alarms"]');
    await expect(page.locator('#app-dialog')).toHaveAttribute('open', '');
    await page.keyboard.press('Escape');
    await expect(page.locator('#app-dialog')).not.toHaveAttribute('open', '');
  });

  test('menú de modo: flujo de base y disparo por presión; el disparo por flujo no puede superar el flujo de base', async ({ page }) => {
    await open(page, { speed: 4 });
    await page.locator('[data-action="modes"]').first().click();
    // Flujo de base de fábrica del equipo en adultos: 3 L/min (URM SW10 11-9).
    await expect(page.locator('[data-mode-field="biasFlow"]')).toHaveValue('3');
    await expect(page.locator('[data-mode-field="pressureTrigger"]')).toHaveValue('-2');
    await page.fill('[data-mode-field="flowTrigger"]', '5');
    await page.dispatchEvent('[data-mode-field="flowTrigger"]', 'input');
    await expect(page.locator('#mode-error')).toContainText('flujo de base');
    await page.fill('[data-mode-field="biasFlow"]', '6');
    await page.dispatchEvent('[data-mode-field="biasFlow"]', 'input');
    await expect(page.locator('#mode-error')).not.toContainText('flujo de base');
    await page.locator('[data-mode-field="triggerByPressure"]').dispatchEvent('click');
    await page.click('[data-action="confirmModes"]');
    await expect.poll(async () => (await frame(page)).settings.triggerByPressure).toBe(true);
    expect((await frame(page)).settings.biasFlow).toBeCloseTo(0.1, 6);
  });
});

test.describe('Alarmas configuradas desde el diálogo', () => {
  test('VTesp bajo y FR alta configurados en el diálogo se activan mientras ventila y se reflejan en la banda', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0 });
    await page.locator('[data-action="alarmSetup"]').first().click();
    await page.fill('[data-limit="vteLow"]', '600');
    await page.dispatchEvent('[data-limit="vteLow"]', 'input');
    await page.click('[data-action="confirmLimits"]');
    await expect.poll(async () => (await frame(page)).alarmBar.color, { timeout: 20_000 }).toBe('yellow');
    await expect(page.locator('#alarm-band')).toContainText('VTesp bajo');
    // Como el equipo, la casilla en alarma muestra el límite que se viola (URM SW10 8-6).
    await expect(page.locator('[data-metric="vte"] .numeric-age')).toHaveText('Mín. 600');
    await page.locator('[data-action="alarmSetup"]').first().click();
    await page.fill('[data-limit="vteLow"]', '');
    await page.dispatchEvent('[data-limit="vteLow"]', 'input');
    await page.fill('[data-limit="rrHigh"]', '10');
    await page.dispatchEvent('[data-limit="rrHigh"]', 'input');
    await page.click('[data-action="confirmLimits"]');
    await expect
      .poll(async () => (await frame(page)).alarms.find((a) => a.id === 'rrHigh')?.conditionActive ?? false, { timeout: 20_000 })
      .toBe(true);
    await expect(page.locator('#alarm-band')).toContainText('FR alta');
  });
});

test.describe('Presentación del manómetro y del volumen medido', () => {
  test('la columna de presión desciende de forma progresiva al terminar la inspiración', async ({ page }) => {
    await open(page, { speed: 1, instructor: 0 });
    await page.waitForFunction(() => window.__ventila.frame?.live.phase === 'inspFlow');
    // 8 s cubren más de un ciclo a 12 rpm: si el navegador se salta los fotogramas de una bajada, la respiración
    // siguiente vuelve a ofrecerla. La afirmación es sobre la forma de la bajada, no sobre qué respiración la mostró.
    const serie = await page.evaluate(
      async () =>
        await new Promise<[number, number, string, number][]>((res) => {
          const out: [number, number, string, number][] = [];
          const t0 = performance.now();
          const step = (): void => {
            const f = window.__ventila.frame!;
            out.push([f.live.paw, window.__ventila.gaugePaw ?? 0, f.live.phase, f.simTimeMs]);
            if (performance.now() - t0 < 8000) requestAnimationFrame(step);
            else res(out);
          };
          requestAnimationFrame(step);
        }),
    );
    // La señal pierde de golpe lo resistivo (Ppico → presión alveolar) y luego baja con la válvula abriéndose.
    // La afirmación es que hay un descenso con valores intermedios, no un salto a PEEP. Si el primer fotograma tras
    // el cambio de fase ya está en PEEP puede ser un salto real o una bajada entera perdida entre fotogramas:
    // se distingue por el tiempo simulado entre las dos muestras — la bajada dura ~110–200 ms, así que un salto
    // en menos de 80 ms es una caída real instantánea (se evalúa y reprueba) y uno mayor es un hueco del
    // muestreo (se espera la siguiente transición).
    let elegido: { senal: number[]; bajada: number[] } | null = null;
    const descartadas: string[] = [];
    for (let k = 1; k + 13 <= serie.length && elegido === null; k++) {
      if (serie[k]![2] !== 'exp' || serie[k - 1]![2] === 'exp') continue;
      // Cuando el fin de la inspiración cae justo en el borde de un paso de 4 ms, el cuadro de ese instante ya dice
      // «espiración» pero todavía lleva la presión pico: la válvula no ha empezado a abrirse. Ese cuadro no es la bajada.
      const i = serie[k]![0] >= serie[k - 1]![0] - 3 ? k + 1 : k;
      const tramo = serie.slice(i, i + 12);
      const senal = tramo.map((s) => s[0]);
      const enBajada = senal[0]! < serie[i - 1]![0] - 3 && senal[0]! > 5.5;
      const saltoMs = tramo[0]![3] - serie[i - 1]![3];
      if (enBajada || (senal[0]! <= 5.5 && saltoMs <= 80)) elegido = { senal, bajada: tramo.map((s) => s[1]) };
      else descartadas.push(`exp en índice ${k}: paw ${senal[0]!.toFixed(1)} tras ${Math.round(saltoMs)} ms sin muestras`);
    }
    expect(elegido, `ninguna bajada quedó muestreada a mitad de camino (${descartadas.join('; ') || 'sin transiciones'})`).not.toBeNull();
    const { senal, bajada } = elegido!;
    expect(senal[0], 'todavía por encima de PEEP').toBeGreaterThan(5.5);
    expect(new Set(senal.map((v) => Math.round(v))).size, 'la bajada pasa por valores intermedios').toBeGreaterThan(1);
    // En ≈ 200 ms queda cerca de la PEEP: lo que sobra es la caída en la rama espiratoria del equipo mientras sale gas
    // (R_rama·|Q|, ≈ 2 cmH₂O al principio de la espiración), no la válvula todavía cerrada.
    expect(senal.at(-1)).toBeLessThan(8);
    expect(senal.at(-1)).toBeLessThan(senal[0]!);
    // La columna sigue esa bajada amortiguada, escalón a escalón: va por detrás de la señal, nunca por delante. (Exigía
    // estar por encima de 12 en el primer cuadro de la espiración; con la batería completa en paralelo el navegador se
    // salta cuadros, ese primer cuadro llega tarde y la columna ya había bajado: la prueba fallaba de forma intermitente.)
    expect(bajada[0], 'la columna no cae antes que la señal').toBeGreaterThanOrEqual(senal[0]! - 0.5);
    expect(bajada.at(-1)).toBeLessThan(bajada[0]!);
    for (let k = 1; k < bajada.length; k++) expect(bajada[k]!).toBeLessThanOrEqual(bajada[k - 1]! + 1e-9);
    expect(new Set(bajada.map((v) => Math.round(v * 10))).size).toBeGreaterThan(3);
  });

  test('el VTesp mostrado cambia entre ciclos alrededor del volumen programado', async ({ page }) => {
    await open(page, { speed: 4, instructor: 0, autopause: 60_000 });
    await page.waitForFunction(() => (window.__ventila.frame as unknown as { simTimeMs: number }).simTimeMs >= 60_000, null, {
      timeout: 60_000,
    });
    const vte = await page.evaluate(() =>
      (window.__ventila.frame as unknown as { trends: { vte: number }[] }).trends.slice(-10).map((t) => Math.round(t.vte * 1000)),
    );
    expect(new Set(vte).size).toBeGreaterThan(4);
    for (const v of vte) expect(Math.abs(v - 500)).toBeLessThanOrEqual(16);
  });
});
