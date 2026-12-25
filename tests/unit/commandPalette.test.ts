import { describe, expect, it } from 'vitest';
import { PALETTE_COMMANDS, VIEW_KEYWORDS, VIEW_LABELS } from '../../src/ui/commands';
import { filterCommands, normalize, type PaletteCommand } from '../../src/ui/commandPalette';

const command = (label: string, keywords = '', group: PaletteCommand['group'] = 'Acciones'): PaletteCommand => ({
  id: label,
  group,
  label,
  keywords,
  run: () => {},
});

/** Las acciones y las vistas, como las monta la aplicación. */
const entradas = (): PaletteCommand[] => [
  ...PALETTE_COMMANDS.map((c): PaletteCommand => ({ ...c, group: 'Acciones', run: () => {} })),
  ...Object.entries(VIEW_LABELS).map(([id, label]): PaletteCommand => ({
    id: `view-${id}`,
    group: 'Vistas',
    label,
    keywords: VIEW_KEYWORDS[id],
    run: () => {},
  })),
];

describe('Paleta de comandos', () => {
  it('normaliza mayúsculas y diacríticos', () => {
    expect(normalize('Pulmón RÍGIDO')).toBe('pulmon rigido');
  });

  it('tampoco cuentan los guiones ni los subíndices', () => {
    expect(normalize('auto-PEEP')).toBe('autopeep');
    expect(normalize('FiO₂ y PaCO₂')).toBe('fio2 y paco2');
  });

  it('busca desde el principio de las palabras: «talla» no encuentra «pantalla»', () => {
    expect(filterCommands([command('Pantalla completa')], 'talla')).toEqual([]);
    expect(filterCommands([command('Resumen (texto)')], 'texto')).toHaveLength(1);
  });

  // Lo que escribiría quien aprende ventilación mecánica; antes, 18 de 25 términos daban «Sin resultados».
  it.each([
    ['auto-PEEP', 'expiratory'],
    ['autopeep', 'expiratory'],
    ['peep', 'modes'],
    ['meseta', 'inspiratory'],
    ['pausa inspiratoria', 'inspiratory'],
    ['pausa espiratoria', 'expiratory'],
    ['tiempo inspiratorio', 'modes'],
    ['pco2', 'panelPaciente'],
    ['SaO2', 'panelPaciente'],
    ['PaO2', 'datosModelo'],
    ['sincronía', 'curves'],
    ['atrapamiento', 'expiratory'],
    ['compliance', 'panelPaciente'],
    ['resistencia', 'panelPaciente'],
    ['driving pressure', 'inspiratory'],
    ['presión motriz', 'inspiratory'],
    ['plateau', 'inspiratory'],
    ['gasometría', 'panelPaciente'],
    ['pH', 'panelPaciente'],
    ['PaCO2', 'panelPaciente'],
    ['CO2', 'panelPaciente'],
    ['P/F', 'datosModelo'],
    ['datos del modelo', 'datosModelo'],
    ['VT', 'modes'],
    ['volumen corriente', 'modes'],
    ['FR', 'modes'],
    ['frecuencia', 'modes'],
    ['trigger', 'modes'],
    ['FiO2', 'modes'],
    ['presión control', 'modes'],
    ['presión soporte', 'modes'],
    ['I:E', 'modes'],
    ['velocidad', 'vista'],
    ['asincronía', 'curves'],
    ['asistida controlada', 'modes'],
    ['pico', 'waveAids'],
    ['presión pico', 'inspiratory'],
    ['presión', 'modes'],
    ['P 0.1', 'p01'],
    ['TI', 'modes'],
    ['AC', 'modes'],
    ['PL', 'vista'],
    ['hambre de flujo', 'curves'],
    ['PaO₂/FiO₂', 'datosModelo'],
    ['PSV', 'modes'],
    ['en', 'standby'],
    ['en es', 'standby'],
    ['en esp', 'standby'],
    ['presión de oclusión', 'p01'],
    ['curva', 'view-waves'],
    ['curva de flujo', 'view-waves'],
    ['curva de presión', 'view-waves'],
    ['curvas de volumen', 'view-waves'],
    ['curva presión volumen', 'view-loops'],
    ['curva de presión volumen', 'view-loops'],
    ['curva presión-volumen', 'view-loops'],
    ['presión-volumen', 'view-loops'],
    ['curva flujo volumen', 'view-loops'],
    ['flujo-volumen', 'view-loops'],
    ['bucles', 'view-loops'],
    ['fuga', 'view-data'],
    ['volumen minuto', 'view-data'],
  ])('«%s» y Enter: su entrada es la primera', (texto, id) => {
    const lista = entradas();
    expect(filterCommands(lista, texto)[0]?.id).toBe(id);
  });

  it('el nombre completo de cada entrada, con sus signos, la encuentra la primera', () => {
    const lista = entradas();
    for (const c of lista) expect(filterCommands(lista, c.label)[0]?.id, c.label).toBe(c.id);
  });

  it('una acción va antes que un caso o un perfil, que cambian de paciente', () => {
    const lista: PaletteCommand[] = [
      { ...command('Meseta alta en obesidad mórbida'), group: 'Casos clínicos' },
      { ...command('Perfil: Meseta'), group: 'Perfiles' },
      command('Bloqueo inspiratorio', 'pplat meseta'),
    ];
    expect(filterCommands(lista, 'meseta').map((c) => c.group)).toEqual(['Acciones', 'Casos clínicos', 'Perfiles']);
  });

  it('devuelve todos los comandos en el orden original con la consulta vacía', () => {
    const list = [command('Congelar curvas'), command('Pausar o reanudar'), command('Curvas y datos', '', 'Vistas')];
    expect(filterCommands(list, '')).toEqual(list);
  });

  it('encuentra texto con diacríticos ignorados', () => {
    const profile = command('Perfil: Esfuerzo inefectivo', 'débil', 'Perfiles');
    expect(filterCommands([profile], 'debil')).toEqual([profile]);
  });

  it('requiere que coincidan todos los tokens', () => {
    const inspiratory = command('Bloqueo inspiratorio');
    const expiratory = command('Bloqueo espiratorio');
    expect(filterCommands([inspiratory, expiratory], 'bloqueo esp')).toEqual([expiratory]);
  });

  it('prioriza coincidencias de prefijo y conserva el orden dentro de cada bloque', () => {
    const list = [command('Exportar tabla'), command('Tabla de mediciones', '', 'Vistas')];
    expect(filterCommands(list, 'tabla')).toEqual([list[1], list[0]]);
  });

  it('incluye las palabras clave en la búsqueda', () => {
    const expiratory = command('Bloqueo espiratorio', 'autopeep peep intrinseca');
    expect(filterCommands([expiratory], 'autopeep')).toEqual([expiratory]);
  });

  it('no devuelve elementos sin coincidencia', () => {
    expect(filterCommands([command('Sesión y archivos')], 'zzzz')).toEqual([]);
  });
});
