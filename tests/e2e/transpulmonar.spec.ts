import { expect, test, type Page } from '@playwright/test';
import { open } from './helpers';

// PLU-E2E · presión transpulmonar en la interfaz: tres filas de la tabla de mediciones rotuladas como del modelo
// («esofágica simulada») y una curva Pes/PL apagada por omisión, que se enciende en «Personalizar vista».

async function bloqueo(page: Page, accion: 'expiratory' | 'inspiratory', kind: 'expHold' | 'inspHold'): Promise<void> {
  const previo = await page.evaluate((k) => window.__ventila.frame?.procedure.last[k]?.procedureId ?? null, kind);
  await page.click(`[data-action="${accion}"]`);
  await expect(page.locator('#hold-panel')).toBeVisible();
  await page.click('#hold-run');
  await page.waitForFunction(
    ([k, p]) => {
      const h = window.__ventila.frame?.procedure.last[k as string];
      return !!h && h.procedureId !== p && h.quality === 'valid';
    },
    [kind, previo] as const,
    { timeout: 30_000 },
  );
  await page.click('[data-action="closeHold"]');
}

test('PLU-E2E-01 · la tabla publica PL,ee, PL de meseta y ΔPL, marcadas como del modelo', async ({ page }) => {
  await open(page, { speed: 4, instructor: 0 });
  await page.click('[data-view="data"]');
  const fila = (k: string) => page.locator(`#view-data tr[data-row="${k}"]`);
  await expect(page.locator('#view-data .group-row', { hasText: 'Esofágica simulada · modelo' })).toBeVisible();
  await expect(fila('plPlat')).toContainText('Requiere bloqueo');
  await expect(fila('plEe')).toContainText('Requiere bloqueo esp.');
  await expect(fila('deltaPl')).toContainText('Modelo');
  await bloqueo(page, 'expiratory', 'expHold');
  await bloqueo(page, 'inspiratory', 'inspHold');
  await page.click('[data-view="data"]'); // el bloqueo abre las curvas
  // Banco: Crs 50 y la pared del adulto (200) → ΔPL = ΔP · 0,75. Pplat 15 sobre PEEP 5: ΔPL 7,5 y PL de meseta 11,3.
  await expect(fila('deltaPl')).toContainText('7.5');
  await expect(fila('plPlat')).toContainText('11.3');
  for (const k of ['plPlat', 'plEe', 'deltaPl']) {
    await expect(fila(k)).toContainText('Modelo');
    await expect(fila(k).locator('.metric-status')).toHaveAttribute('title', /esofágica simulada/);
  }
  // El monitor no cambia: ninguna casilla de la PL.
  await expect(page.locator('#numeric-grid [data-metric="plPlat"]')).toHaveCount(0);
});

test('PLU-E2E-02 · la curva Pes/PL está apagada por omisión y se recuerda al encenderla', async ({ page }, info) => {
  await open(page, { speed: 4, instructor: 0 });
  expect(await page.evaluate(() => window.__ventila.pesPl)).toBe(false);
  await page.click('#wave-options-button');
  const llave = page.locator('#pes-pl-curve');
  await expect(llave).not.toBeChecked();
  await llave.check();
  expect(await page.evaluate(() => window.__ventila.pesPl)).toBe(true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window.__ventila.frame?.simTimeMs ?? 0) > 8_000, null, { timeout: 20_000 });
  await page.locator('#waves-canvas').screenshot({ path: info.outputPath('curva-pes-pl.png') });
  await page.reload();
  await page.waitForFunction(() => window.__ventila && window.__ventila.frame !== null);
  expect(await page.evaluate(() => window.__ventila.pesPl)).toBe(true);
  await page.click('#wave-options-button');
  await expect(page.locator('#pes-pl-curve')).toBeChecked();
});
