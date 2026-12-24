// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { uiHarness } from '../uiHarness';
import { $ } from '../../src/ui/dom';
import { createTeachingView } from '../../src/ui/teachingView';

afterEach(() => vi.unstubAllGlobals());

describe('EDU · un «Por qué» abierto sigue abierto mientras se lee', () => {
  it('las cifras cambian en cada respiración; ni lo cierran, ni abren otro, ni quitan el foco', () => {
    const { ctx, sim } = uiHarness();
    const vista = createTeachingView(ctx);
    const pasar = (ms: number): void => {
      sim.run(ms);
      ctx.frame = sim.frame();
      vista.render();
    };
    const abiertos = (): string[] =>
      [...$('#teaching-body').querySelectorAll('details.edu-more[open]')].map((d) => d.parentElement!.querySelector('h3')!.textContent!);
    pasar(20_000);
    expect(abiertos()).toEqual([]);
    const primero = $<HTMLDetailsElement>('#teaching-body details.edu-more');
    const titulo = primero.parentElement!.querySelector('h3')!.textContent!;
    primero.open = true;
    primero.querySelector('summary')!.focus();
    // Un bloqueo cambia las cifras de las cuatro tarjetas: se repintan todas.
    sim.command({ type: 'requestHold', kind: 'inspHold', durationS: 2 });
    pasar(12_000);
    expect(primero.isConnected).toBe(false);
    expect(abiertos()).toEqual([titulo]);
    expect(document.activeElement?.closest('details')?.parentElement?.querySelector('h3')?.textContent).toBe(titulo);
    // Otra sección no hereda lo abierto en ésta.
    $<HTMLButtonElement>('[data-edu-tab="proteccion"]').click();
    vista.render();
    expect(abiertos()).toEqual([]);
  });
});
