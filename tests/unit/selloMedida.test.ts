import { describe, expect, it } from 'vitest';
import { haceTiempo } from '../../src/ui/format';

describe('MED-01 · sello relativo de las medidas, en tiempo de simulación', () => {
  it('«hace 12 s», «hace 3 min», «hace 1 h»; nunca negativo', () => {
    expect(haceTiempo(51.4, 39.1)).toBe('hace 12 s');
    expect(haceTiempo(39, 39)).toBe('hace 0 s');
    expect(haceTiempo(10, 39)).toBe('hace 0 s');
    expect(haceTiempo(39 + 185, 39)).toBe('hace 3 min');
    expect(haceTiempo(39 + 3700, 39)).toBe('hace 1 h');
  });
});
