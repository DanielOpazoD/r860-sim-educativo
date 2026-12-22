import { describe, expect, it } from 'vitest';
import { medidaCurvasGrandes } from '../../src/ui/views';

describe('CG · tamaño lógico del monitor en «Curvas grandes»', () => {
  it('llena el sitio que hay: ancho y alto lógicos por la escala dan los de la ventana', () => {
    for (const [ancho, alto] of [
      [926, 642],
      [1480, 954],
      [634, 642],
      [2400, 1300],
    ] as const) {
      const { k, w, h } = medidaCurvasGrandes(ancho, alto);
      expect(w * k).toBeCloseTo(ancho, 6);
      expect(h * k).toBeCloseTo(alto, 6);
    }
  });
  it('nunca baja de 960 × 600 px lógicos: las teclas y las seis cifras caben siempre', () => {
    for (const [ancho, alto] of [
      [926, 642],
      [300, 900],
      [1300, 420],
    ] as const) {
      const { w, h } = medidaCurvasGrandes(ancho, alto);
      expect(w).toBeGreaterThanOrEqual(960 - 1e-6);
      expect(h).toBeGreaterThanOrEqual(600 - 1e-6);
    }
  });
  it('en una pantalla grande la letra deja de crecer (1,25) y el resto es para las curvas', () => {
    expect(medidaCurvasGrandes(2400, 1300)).toEqual({ k: 1.25, w: 1920, h: 1040 });
  });
  it('una caja sin tamaño (pestaña oculta) no da una escala nula ni infinita', () => {
    const { k, w, h } = medidaCurvasGrandes(0, 0);
    expect(k).toBeGreaterThan(0);
    expect(Number.isFinite(w) && Number.isFinite(h)).toBe(true);
  });
});
