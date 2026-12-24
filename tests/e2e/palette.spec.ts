import { expect, test } from '@playwright/test';
import { hidePanel, open, showPanel } from './helpers';

test.describe('Paleta de comandos', () => {
  test('Ctrl+K abre la paleta y permite aplicar un perfil', async ({ page, isMobile }) => {
    await open(page);
    const dialog = page.locator('#command-palette');
    const input = page.locator('#palette-input');

    await page.keyboard.press('Control+k');
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await input.fill('restrictivo');
    await expect(page.getByRole('option', { name: 'Perfil: Restrictivo' })).toBeVisible();
    await input.press('Enter');
    await expect(dialog).not.toBeVisible();
    if (!isMobile) {
      await showPanel(page, 'patient');
      await expect(page.locator('[data-phys-number="compliance"]')).toHaveValue('25');
    }
  });

  test('filtra vistas y ejecuta la selección con las flechas', async ({ page }) => {
    await open(page);
    await page.locator('.palette-trigger').click();
    const input = page.locator('#palette-input');
    await input.fill('tabla');
    await expect(page.getByRole('option', { name: 'Tabla de mediciones' })).toBeVisible();
    await input.press('ArrowDown');
    await input.press('ArrowUp');
    await expect(input).toHaveAttribute('aria-activedescendant', 'palette-opt-0');
    await input.press('Enter');
    await expect(page.locator('#command-palette')).not.toBeVisible();
    await expect(page.locator('[data-view-panel="data"]')).toHaveClass(/active/);
  });

  test('Escape cierra la paleta y devuelve el foco al botón', async ({ page }) => {
    await open(page);
    const trigger = page.locator('.palette-trigger');
    await trigger.click();
    // Con texto escrito, el navegador gasta el primer Esc en borrarlo: hacían falta dos.
    await page.locator('#palette-input').fill('tabla');
    await page.locator('#palette-input').press('Escape');
    await expect(page.locator('#command-palette')).not.toBeVisible();
    await expect(trigger).toBeFocused();
  });

  test('una consulta sin coincidencias no ejecuta nada', async ({ page }) => {
    await open(page);
    const input = page.locator('#palette-input');
    await page.locator('.palette-trigger').click();
    await input.fill('zzzz');
    await expect(page.getByText('Sin resultados')).toBeVisible();
    await input.press('Enter');
    await expect(page.locator('#command-palette')).toBeVisible();
    await expect(page.locator('#scenario-name')).toHaveText('Exploración libre');
  });

  test('permite cargar un caso clínico por su identificador y lo presenta en el panel', async ({ page }) => {
    await open(page);
    const input = page.locator('#palette-input');
    await page.locator('.palette-trigger').click();
    await input.fill('CC-05');
    await expect(page.getByRole('option', { name: /Hipercapnia/ })).toBeVisible();
    await input.press('Enter');
    await expect(page.locator('#command-palette')).not.toBeVisible();
    await expect(page.locator('#scenario-name')).toHaveText('Hipercapnia con pulmones sanos');
    await expect(page.locator('#instructor-case .case-title')).toHaveText('Hipercapnia con pulmones sanos');
  });

  test('Enter abre lo que se busca: «auto-PEEP», «velocidad», «P/F» y «caso 5»', async ({ page }) => {
    await open(page);
    const buscar = async (texto: string): Promise<void> => {
      await page.locator('.palette-trigger').click();
      await page.locator('#palette-input').fill(texto);
      await page.keyboard.press('Enter');
      await expect(page.locator('#command-palette')).not.toBeVisible();
    };
    await buscar('auto-PEEP');
    await expect(page.locator('#hold-title')).toHaveText('Bloqueo espiratorio');
    await buscar('velocidad');
    await expect(page.locator('#wave-options')).toBeVisible();
    await page.keyboard.press('Escape');
    await buscar('P/F');
    await expect(page.locator('#flyout-model')).toBeVisible();
    await expect(page.locator('#truth-pafi')).toHaveText(/\d/);
    await page.locator('#flyout-model [data-flyout-close]').click();
    await hidePanel(page);
    await buscar('caso 5');
    await expect(page.locator('#scenario-name')).toHaveText('Hipercapnia con pulmones sanos');
  });

  test('desde el Aula, lo que sale en el equipo se trae a la vista: el bloqueo no se abre por encima del borde', async ({ page }) => {
    await open(page, { scenario: 'CC-05', instructor: 0 });
    await page.locator('#learn-theory').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await expect.poll(() => page.locator('#screen-window').evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(-100);
    await page.keyboard.press('ControlOrMeta+k');
    await page.locator('#palette-input').fill('meseta');
    await page.locator('#palette-input').press('Enter');
    await expect(page.locator('#hold-panel')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#waves-canvas')).toBeInViewport();
  });

  test('la cabecera no desborda horizontalmente', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  });
});
