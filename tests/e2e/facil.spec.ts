import { expect, test, type Page } from '@playwright/test';
import { frame, open } from './helpers';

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
