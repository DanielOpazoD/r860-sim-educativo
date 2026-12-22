import { expect, test, type Page } from '@playwright/test';
import { open } from './helpers';

// VR-01 · regresión visual. Cada estado se lleva a un instante fijo (simulación determinista, reloj de pared fijo,
// pausa automática) y su imagen se compara píxel a píxel con su referencia: el equipo y sus ventanas (sin el cromo
// exterior) y, desde la entrega de pulido, también el exterior —el panel, sus paneles laterales, las ventanas del exterior
// y el Aula—. Las referencias son por plataforma (tests/e2e/capturas/<plataforma>/): macOS y el Linux del CI dibujan
// distinto las fuentes. Cómo se actualizan tras un cambio visual intencional: docs/04-arquitectura.md §5.

const RELOJ = new Date('2026-10-13T12:00:00-03:00');

interface Estado {
  id: string;
  escenario: string;
  ms: number;
  /**
   * Clics con el reloj parado en la primera de dos pausas automáticas (`autopause=primera,ms`), antes de esperar a `ms`:
   * así un bloqueo se pide siempre en el mismo instante de simulación.
   */
  primero?: { pausaMs: number; pasos: string[] };
  pasos?: string[];
  /** Pasos que no son un clic (teclas, la paleta). */
  antes?: (page: Page) => Promise<void>;
  /** Qué se captura: el equipo (por omisión), una ventana o 'pagina' (lo que se ve). */
  objetivo?: string;
  /** Con el panel lateral abierto. */
  panel?: boolean;
  /** Es del exterior: se captura con su cromo (la barra y las herramientas). */
  exterior?: boolean;
  movil?: boolean;
  /** En «Curvas grandes» (la vista por omisión de la app) y no en la pantalla completa del equipo. */
  curvas?: boolean;
}
const paleta = (texto: string) => async (page: Page) => {
  await page.locator('.palette-trigger').click();
  await page.locator('#palette-input').fill(texto);
  await page.locator('#palette-input').press('Enter');
};
/** La práctica «Reconocer curvas» abierta en el panel, con una respuesta elegida (fuera de ESTADOS: VR-02 lee sus llaves). */
const practicaCurvas = async (page: Page) => {
  await page.locator('[data-instructor="case"]').click();
  await page.locator('#instructor-case [data-action="curves"]').click();
  await page.locator('#instructor-case [data-curva="autodisparo"]').click();
};
const BLOQUEO_A_LOS_8_S = { pausaMs: 8_000, pasos: ['[data-action="inspiratory"]', '#hold-run'] };
/** El aviso «Bloqueo medido» dura 3,2 s de reloj de pared: la captura espera a que se vaya. */
const sinAvisos = async (page: Page) => {
  await expect(page.locator('#toast-stack .toast')).toHaveCount(0, { timeout: 10_000 });
};
const ESTADOS: Estado[] = [
  { id: 'curvas', escenario: 'SC-13', ms: 16_000, movil: true },
  { id: 'datos-grandes', escenario: 'SC-13', ms: 16_000, pasos: ['[data-view="basic"]'] },
  { id: 'bucles', escenario: 'SC-13', ms: 18_000, pasos: ['[data-view="loops"]'] },
  { id: 'tendencias', escenario: 'SC-13', ms: 30_000, pasos: ['[data-view="trends"]'] },
  { id: 'tabla', escenario: 'SC-13', ms: 16_000, pasos: ['[data-view="data"]'] },
  { id: 'alarma-alta', escenario: 'SC-09', ms: 20_000, pasos: ['[data-view="waves"]'], movil: true },
  { id: 'fuga', escenario: 'SC-22', ms: 20_000 },
  { id: 'bloqueo', escenario: 'SC-13', ms: 16_000, pasos: ['[data-action="inspiratory"]'] },
  // La meseta anotada: bloqueo inspiratorio de 3 s pedido a los 8 s en el banco SC-01 y mirado a los 16 s, con los
  // corchetes R·Q y ΔP sobre la respiración del bloqueo.
  {
    id: 'bloqueo-anotado',
    escenario: 'SC-01',
    ms: 16_000,
    primero: BLOQUEO_A_LOS_8_S,
    pasos: ['[data-action="closeHold"]'],
    antes: sinAvisos,
    movil: true,
  },
  { id: 'editor', escenario: 'SC-13', ms: 16_000, pasos: ['[data-setting-quick="peep"]'] },
  { id: 'espera', escenario: 'SC-13', ms: 16_000, pasos: ['.standby-key', '[data-action="confirmStandby"]'], movil: true },
  { id: 'modos', escenario: 'SC-13', ms: 16_000, pasos: ['[data-action="modes"]'], objetivo: '#app-dialog', movil: true },
  { id: 'limites', escenario: 'SC-13', ms: 16_000, pasos: ['.alarm-setup'], objetivo: '#app-dialog', movil: true },
  // Curvas grandes: en reposo, con una alarma (la banda no empuja las curvas) y con la ventana de bloqueo al lado.
  { id: 'curvas-grandes', escenario: 'SC-13', ms: 16_000, curvas: true },
  { id: 'curvas-grandes-alarma', escenario: 'SC-09', ms: 20_000, curvas: true },
  { id: 'curvas-grandes-bloqueo', escenario: 'SC-01', ms: 16_000, primero: BLOQUEO_A_LOS_8_S, antes: sinAvisos, curvas: true },
  // El exterior.
  { id: 'panel', escenario: 'SC-13', ms: 8_000, panel: true, objetivo: 'pagina', exterior: true, movil: true },
  {
    id: 'datos-modelo',
    escenario: 'SC-19',
    ms: 20_000,
    panel: true,
    pasos: ['[data-flyout="model"]'],
    objetivo: '#flyout-model',
    exterior: true,
  },
  { id: 'guia', escenario: 'SC-13', ms: 8_000, antes: (p) => p.keyboard.press('?'), objetivo: '#app-dialog', exterior: true, movil: true },
  {
    id: 'sesion',
    escenario: 'SC-13',
    ms: 8_000,
    pasos: ['.top-actions [aria-haspopup]', '[data-action="session"]'],
    objetivo: '#app-dialog',
    exterior: true,
  },
  { id: 'vista', escenario: 'SC-13', ms: 8_000, pasos: ['#wave-options-button'], objetivo: '#wave-options', exterior: true },
  { id: 'aula', escenario: 'SC-13', ms: 8_000, antes: paleta('Aula: fundamentos'), objetivo: '#learn-theory', exterior: true },
  // La práctica «Reconocer curvas» en el panel: una pregunta, ocho respuestas en dos columnas y un botón. Se captura el
  // panel de la práctica y no la curva, que se pausa al final de su ventana con la resolución del cuadro de la página. La
  // serie sale de la semilla, que con el reloj fijo es siempre la misma.
  {
    id: 'practica-curvas',
    escenario: 'SC-13',
    ms: 8_000,
    panel: true,
    antes: practicaCurvas,
    objetivo: '#instructor-case',
    exterior: true,
    movil: true,
  },
];

async function llevar(page: Page, e: Estado): Promise<void> {
  await page.clock.setFixedTime(RELOJ);
  await open(page, {
    scenario: e.escenario,
    speed: 4,
    instructor: e.panel ? 1 : 0,
    pantalla: e.curvas ? 'curvas' : 'equipo',
    autopause: e.primero ? `${e.primero.pausaMs},${e.ms}` : e.ms,
  });
  if (e.primero) {
    await page.waitForFunction((t) => (window.__ventila?.frame?.simTimeMs ?? 0) >= t, e.primero.pausaMs, { timeout: 45_000 });
    for (const sel of e.primero.pasos) await page.locator(sel).first().click();
  }
  await page.waitForFunction((t) => (window.__ventila?.frame?.simTimeMs ?? 0) >= t, e.ms, { timeout: 45_000 });
  for (const sel of e.pasos ?? []) await page.locator(sel).first().click();
  if (e.antes) await e.antes(page);
  if (e.objetivo && e.objetivo !== 'pagina') await expect(page.locator(e.objetivo)).toBeVisible();
  // Sin interacción pendiente: el foco no debe dejar un anillo que dependa de cómo se llegó.
  await page.mouse.move(0, 0);
}

for (const e of ESTADOS)
  test(`VR-01 · ${e.id}`, async ({ page }, info) => {
    const proyecto = info.project.name;
    test.skip(proyecto === 'desktop-1440', 'una sola anchura de escritorio basta para la imagen');
    test.skip(proyecto === 'mobile' && !e.movil, 'en el teléfono sólo los estados que cambian de disposición');
    await llevar(page, e);
    // Estricto: dos pasadas en la misma plataforma dan la misma imagen (simulación y reloj fijos), así que se admite sólo
    // el ruido de antialiasado de unos pocos píxeles. Con el umbral por omisión (0,2 por píxel y 0,1 % de la imagen) pasaba
    // un cambio real: la opacidad de las líneas de las ayudas (#163).
    const opciones = {
      animations: 'disabled' as const,
      caret: 'hide' as const,
      threshold: 0.05,
      maxDiffPixels: 25,
      // El equipo, sin el cromo exterior que puede quedarle encima al desplazar la página.
      ...(e.exterior ? {} : { stylePath: 'tests/e2e/regresion.css' }),
      // En el teléfono las pestañas del panel son una fila fija (sticky) de la hoja inferior, y el Chromium del CI dibuja
      // su texto unas veces con suavizado LCD y otras en grises: tres pasadas sobre el mismo código dieron tres imágenes,
      // con hasta 350 píxeles distintos sólo ahí. Se tapa esa fila; las pestañas siguen comparándose en el escritorio.
      ...(proyecto === 'mobile' && e.panel ? { mask: [page.locator('#instructor .instructor-tabs')], maskColor: '#ff00ff' } : {}),
    };
    if (e.objetivo === 'pagina') await expect(page).toHaveScreenshot(`${e.id}.png`, opciones);
    else await expect(page.locator(e.objetivo ?? '#device-shell')).toHaveScreenshot(`${e.id}.png`, opciones);
  });
