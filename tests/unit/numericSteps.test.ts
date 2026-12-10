import { describe, expect, it } from 'vitest';
import { gridValues } from '../../src/domain/validation';
import { REFERENCE_PROFILE } from '../../src/profiles';
import { ruleRangeIndex, ruleRangeValue, stepInputValue } from '../../src/ui/numericSteps';

describe('pasos numéricos según las reglas del perfil adulto', () => {
  const vt = REFERENCE_PROFILE.rules.vt;
  const rrLow = REFERENCE_PROFILE.alarmLimitRules.rrLow;

  it('cruza el escalón de VT de 300 a 325 mL y vuelve a 300', () => {
    expect(stepInputValue(vt, '300', 1)).toBe('325');
    expect(stepInputValue(vt, '325', -1)).toBe('300');
  });

  it('un campo requerido vacío vuelve al mínimo al decrementar', () => {
    expect(stepInputValue(vt, '', -1)).toBe(String(gridValues(vt)[0]));
  });

  it('conserva Off en el mínimo y sube desde Off al mínimo permitido', () => {
    const minimum = gridValues(rrLow)[0];
    expect(stepInputValue(rrLow, String(minimum), -1)).toBe('');
    expect(stepInputValue(rrLow, '', 1)).toBe(String(minimum));
  });

  it('convierte Off y los límites de VT entre índices del deslizador y valores', () => {
    expect(ruleRangeIndex(rrLow, 'off')).toBe(0);
    expect(ruleRangeValue(rrLow, ruleRangeIndex(rrLow, 'off'))).toBe('off');
    for (const value of [300, 325]) {
      expect(ruleRangeValue(vt, ruleRangeIndex(vt, value))).toBe(value);
    }
  });
});

// NUM-COMA · En una casilla `type="number"` Chromium descartaba la coma en silencio («2,5» → 25, diez veces más) y
// Firefox la dejaba vacía, que en un ajuste o un límite con «Off» lo apagaba. Las casillas son de texto con teclado
// decimal, y este lector acepta la coma del español sin aceptar basura.
describe('NUM-COMA · el número escrito se lee con coma o con punto, y lo demás no es un número', () => {
  it('acepta coma y punto decimales, signo y espacios alrededor', async () => {
    const { parseDecimal } = await import('../../src/ui/numericSteps');
    expect(parseDecimal('2,5')).toBe(2.5);
    expect(parseDecimal('2.5')).toBe(2.5);
    expect(parseDecimal(' 12 ')).toBe(12);
    expect(parseDecimal('-0,5')).toBe(-0.5);
    expect(parseDecimal(',5')).toBe(0.5);
    expect(parseDecimal('0')).toBe(0);
  });
  it('rechaza lo que no es un número en vez de recortarlo', async () => {
    const { parseDecimal } = await import('../../src/ui/numericSteps');
    for (const malo of ['', 'abc', '2,5,1', '2.5.1', '1e3', '2,5 mL', '--1', 'Infinity', 'NaN']) expect(parseDecimal(malo), malo).toBeNaN();
  });
});
