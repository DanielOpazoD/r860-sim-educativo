/** Controles del panel docente: mecánica del paciente virtual, esfuerzo y sensor de O₂ (especificación + plantilla HTML). */
import type { Command } from '../domain/commands';
import type { EngineFrame } from '../engine/simulator';
import { TISSUE_PRESETS, TUBE_PRESETS } from '../domain/mechanicsPresets';
import { DEFAULT_EXP_BRANCH_R_CMH2O_S_L } from '../engine/controller';
import { formatTexto } from '../domain/units';
import type { CirculationParams } from '../domain/types';
import { circulationParams } from '../engine/circulation';

export interface PhysSpec {
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  help: string;
  get: (fr: EngineFrame) => number;
  cmd: (v: number, fr: EngineFrame) => Command;
  /** Control que sólo actúa con otra función encendida: mientras esté apagada se deshabilita con este aviso. */
  requires?: { on: (fr: EngineFrame) => boolean; title: string };
}
const conCurva = (fr: EngineFrame): boolean => (fr.truth.patient.sigmoid?.b ?? 0) > 0;
const REQUIERE_CURVA = { on: conCurva, title: 'Activa primero la capacidad (b)' };
const REQUIERE_RECLUTAMIENTO = { on: (fr: EngineFrame) => !!fr.truth.patient.recruit, title: 'Activa primero la capacidad ganable' };
export const PHYS: Record<string, PhysSpec> = {
  compliance: {
    label: 'Compliance (C)',
    unit: 'mL/cmH₂O',
    min: 5,
    max: 150,
    step: 1,
    help: 'patient.compliance',
    get: (fr) => fr.truth.patient.crs * 1000,
    // Con curva sigmoidea la presión elástica sale de ella y no de crs: el control escala su capacidad en la misma
    // proporción, así que mover C cambia la compliance a todo volumen (antes no hacía nada en esos pulmones).
    cmd: (v, fr) => {
      const p = fr.truth.patient,
        s = p.sigmoid;
      return s && s.b > 0 && p.crs > 0
        ? { type: 'setPatient', params: { crs: v / 1000, sigmoid: { ...s, b: (s.b * (v / 1000)) / p.crs } } }
        : { type: 'setPatient', params: { crs: v / 1000 } };
    },
  },
  resistance: {
    label: 'Resistencia inspiratoria',
    unit: 'cmH₂O·s/L',
    min: 2,
    max: 100,
    step: 1,
    help: 'patient.resistance',
    get: (fr) => fr.truth.patient.rInsp,
    cmd: (v) => ({ type: 'setPatient', params: { rInsp: v } }),
  },
  expResistance: {
    label: 'Resistencia espiratoria',
    unit: 'cmH₂O·s/L',
    min: 2,
    max: 150,
    step: 1,
    help: 'patient.expResistance',
    get: (fr) => fr.truth.patient.rExp,
    cmd: (v) => ({ type: 'setPatient', params: { rExp: v } }),
  },
  expValve: {
    label: 'Resistencia de la rama espiratoria',
    unit: 'cmH₂O·s/L',
    min: 0,
    max: 6,
    step: 0.5,
    help: 'patient.expValve',
    get: (fr) => fr.truth.patient.rExpValve ?? DEFAULT_EXP_BRANCH_R_CMH2O_S_L,
    cmd: (v) => ({ type: 'setPatient', params: { rExpValve: v } }),
  },
  leak: {
    label: 'Fuga en la pieza en Y',
    unit: 'L/min a 10 cmH₂O',
    min: 0,
    max: 40,
    step: 1,
    help: 'patient.leak',
    get: (fr) => fr.truth.patient.leakLpmAt10 ?? 0,
    cmd: (v) => ({ type: 'setPatient', params: { leakLpmAt10: v } }),
  },
  circuitCompliance: {
    label: 'Compliance no compensada',
    unit: 'mL/cmH₂O',
    min: 0,
    max: 5,
    step: 0.5,
    help: 'patient.circuitCompliance',
    get: (fr) => (fr.truth.patient.circuitComplianceLPerCmH2O ?? 0) * 1000,
    cmd: (v) => ({ type: 'setPatient', params: { circuitComplianceLPerCmH2O: v / 1000 } }),
  },
  sigmoidB: {
    label: 'Curva P-V: capacidad (b)',
    unit: 'mL',
    min: 0,
    max: 3000,
    step: 100,
    help: 'patient.sigmoid',
    get: (fr) => (fr.truth.patient.sigmoid?.b ?? 0) * 1000,
    cmd: (v, fr) => ({
      type: 'setPatient',
      params: { sigmoid: v <= 0 ? undefined : { b: v / 1000, c: fr.truth.patient.sigmoid?.c ?? 18, d: fr.truth.patient.sigmoid?.d ?? 5 } },
    }),
  },
  sigmoidC: {
    label: 'Curva P-V: inflexión (c)',
    unit: 'cmH₂O',
    min: 0,
    max: 40,
    step: 1,
    help: 'patient.sigmoid',
    requires: REQUIERE_CURVA,
    get: (fr) => fr.truth.patient.sigmoid?.c ?? 18,
    cmd: (v, fr) => ({
      type: 'setPatient',
      params: fr.truth.patient.sigmoid ? { sigmoid: { ...fr.truth.patient.sigmoid, c: v } } : {},
    }),
  },
  sigmoidD: {
    label: 'Curva P-V: anchura (d)',
    unit: 'cmH₂O',
    min: 1,
    max: 15,
    step: 0.5,
    help: 'patient.sigmoid',
    requires: REQUIERE_CURVA,
    get: (fr) => fr.truth.patient.sigmoid?.d ?? 5,
    cmd: (v, fr) => ({
      type: 'setPatient',
      params: fr.truth.patient.sigmoid ? { sigmoid: { ...fr.truth.patient.sigmoid, d: v } } : {},
    }),
  },
  recruitFrac: {
    label: 'Reclutamiento: capacidad ganable',
    unit: '% de C',
    min: 0,
    max: 100,
    step: 5,
    help: 'patient.recruit',
    get: (fr) => (fr.truth.patient.recruit?.frac ?? 0) * 100,
    cmd: (v, fr) => ({
      type: 'setPatient',
      params: {
        recruit:
          v <= 0
            ? undefined
            : {
                frac: v / 100,
                pOpen: fr.truth.patient.recruit?.pOpen ?? 28,
                pClose: fr.truth.patient.recruit?.pClose ?? 10,
                tauOpenS: fr.truth.patient.recruit?.tauOpenS ?? 0.5,
                tauCloseS: fr.truth.patient.recruit?.tauCloseS ?? 5,
                // Los umbrales dispersos del escenario (CC-10) se conservan al mover la capacidad.
                ...(fr.truth.patient.recruit?.dist ? { dist: fr.truth.patient.recruit.dist } : {}),
              },
      },
    }),
  },
  recruitPOpen: {
    label: 'Reclutamiento: presión de apertura',
    unit: 'cmH₂O',
    min: 5,
    max: 45,
    step: 1,
    help: 'patient.recruit',
    requires: REQUIERE_RECLUTAMIENTO,
    get: (fr) => fr.truth.patient.recruit?.pOpen ?? 28,
    cmd: (v, fr) => ({
      type: 'setPatient',
      params: fr.truth.patient.recruit ? { recruit: { ...fr.truth.patient.recruit, pOpen: v } } : {},
    }),
  },
  recruitPClose: {
    label: 'Reclutamiento: presión de cierre',
    unit: 'cmH₂O',
    min: 0,
    max: 30,
    step: 1,
    help: 'patient.recruit',
    requires: REQUIERE_RECLUTAMIENTO,
    get: (fr) => fr.truth.patient.recruit?.pClose ?? 10,
    cmd: (v, fr) => ({
      type: 'setPatient',
      params: fr.truth.patient.recruit ? { recruit: { ...fr.truth.patient.recruit, pClose: v } } : {},
    }),
  },
  secondCrs: {
    label: 'Segunda unidad: compliance',
    unit: 'mL/cmH₂O',
    min: 0,
    max: 100,
    step: 1,
    help: 'patient.second',
    get: (fr) => (fr.truth.patient.second?.crs ?? 0) * 1000,
    cmd: (v, fr) => ({
      type: 'setPatient',
      params: {
        second:
          v <= 0 ? undefined : { crs: v / 1000, rInsp: fr.truth.patient.second?.rInsp ?? 60, rExp: fr.truth.patient.second?.rExp ?? 60 },
      },
    }),
  },
  secondR: {
    label: 'Segunda unidad: resistencia',
    unit: 'cmH₂O·s/L',
    min: 2,
    max: 300,
    step: 2,
    help: 'patient.second',
    requires: { on: (fr) => !!fr.truth.patient.second, title: 'Activa primero la compliance de la segunda unidad' },
    get: (fr) => fr.truth.patient.second?.rInsp ?? 60,
    cmd: (v, fr) => ({
      type: 'setPatient',
      params: fr.truth.patient.second ? { second: { ...fr.truth.patient.second, rInsp: v, rExp: v } } : {},
    }),
  },
  eflPcrit: {
    label: 'Colapso espiratorio: presión crítica',
    unit: 'cmH₂O',
    min: 0,
    max: 25,
    step: 1,
    help: 'patient.efl',
    get: (fr) => fr.truth.patient.efl?.pcrit ?? 0,
    cmd: (v, fr) => ({
      type: 'setPatient',
      params: { efl: v <= 0 ? undefined : { pcrit: v, rusFraction: fr.truth.patient.efl?.rusFraction ?? 0.5 } },
    }),
  },
  airwayCollapse: {
    label: 'Estrechamiento al vaciarse',
    unit: '×',
    min: 0,
    max: 8,
    step: 0.5,
    help: 'patient.airwayCollapse',
    get: (fr) => fr.truth.patient.rExpVolumeDep?.gain ?? 0,
    cmd: (v, fr) => ({
      type: 'setPatient',
      params: { rExpVolumeDep: v <= 0 ? undefined : { gain: v, vRefL: fr.truth.patient.rExpVolumeDep?.vRefL ?? 1 } },
    }),
  },
  viscoelastic: {
    label: 'Relajación viscoelástica (E₂)',
    unit: 'cmH₂O/L',
    min: 0,
    max: 20,
    step: 0.5,
    help: 'patient.viscoelastic',
    get: (fr) => fr.truth.patient.eVisc ?? 0,
    cmd: (v) => ({ type: 'setPatient', params: { eVisc: v } }),
  },
  viscTau: {
    label: 'Constante viscoelástica (τ₂)',
    unit: 's',
    min: 0.2,
    max: 4,
    step: 0.1,
    help: 'patient.viscTau',
    get: (fr) => fr.truth.patient.tauViscS ?? 1.2,
    cmd: (v) => ({ type: 'setPatient', params: { tauViscS: v } }),
  },
  rohrer: {
    label: 'Resistencia de Rohrer (K₂)',
    unit: 'cmH₂O/(L/s)²',
    min: 0,
    max: 20,
    step: 0.5,
    help: 'patient.rohrer',
    get: (fr) => fr.truth.patient.r2,
    cmd: (v) => ({ type: 'setPatient', params: { r2: v } }),
  },
  effort: {
    label: 'Esfuerzo (Pmus)',
    unit: 'cmH₂O',
    min: 0,
    max: 30,
    step: 0.5,
    help: 'patient.effort',
    get: (fr) => (fr.truth.effort.enabled ? fr.truth.effort.amplitude : 0),
    // Un 0 no apaga el generador: con enabled: false callaba también el disparo reverso. Un paciente pasivo (apagado)
    // sigue apagado, para no salir de su perfil por escribir el 0 que ya mostraba.
    cmd: (v, fr) => ({ type: 'setEffort', params: { enabled: v > 0 || fr.truth.effort.enabled, amplitude: v } }),
  },
  effortExp: {
    label: 'Esfuerzo espiratorio',
    unit: 'cmH₂O',
    min: 0,
    max: 15,
    step: 1,
    help: 'patient.effortExp',
    get: (fr) => fr.truth.effort.expAmplitude ?? 0,
    cmd: (v) => ({ type: 'setEffort', params: { expAmplitude: v > 0 ? v : undefined } }),
  },
  patientRR: {
    label: 'Frecuencia del paciente',
    unit: '/min',
    min: 3,
    max: 60,
    step: 1,
    help: 'patient.patientRR',
    get: (fr) => fr.truth.effort.ratePerMin,
    cmd: (v) => ({ type: 'setEffort', params: { ratePerMin: v } }),
  },
  muscleTi: {
    label: 'Tiempo neural hasta el pico',
    unit: 's',
    min: 0.3,
    max: 3,
    step: 0.1,
    help: 'patient.muscleTi',
    get: (fr) => fr.truth.effort.tiS,
    cmd: (v) => ({ type: 'setEffort', params: { tiS: v } }),
  },
  effortVariability: {
    label: 'Variabilidad del esfuerzo',
    unit: '±%',
    min: 0,
    max: 50,
    step: 5,
    help: 'patient.effortVariability',
    // Un solo control para las dos variabilidades (amplitud y período): muestra la mayor y al moverlo fija ambas.
    get: (fr) => Math.max(fr.truth.effort.variability?.amplitudeFrac ?? 0, fr.truth.effort.variability?.periodFrac ?? 0) * 100,
    cmd: (v) => ({
      type: 'setEffort',
      params: { variability: v > 0 ? { amplitudeFrac: v / 100, periodFrac: v / 100 } : undefined },
    }),
  },
  reverseAmp: {
    label: 'Disparo reverso (Pmus evocada)',
    unit: 'cmH₂O',
    min: 0,
    max: 15,
    step: 0.5,
    help: 'patient.reverse',
    get: (fr) => fr.truth.effort.reverse?.amplitude ?? 0,
    cmd: (v, fr) => ({
      type: 'setEffort',
      params: { reverse: v > 0 ? { amplitude: v, delayS: fr.truth.effort.reverse?.delayS ?? 0.5 } : undefined },
    }),
  },
  reverseDelay: {
    label: 'Latencia del disparo reverso',
    unit: 's',
    min: 0.1,
    max: 1.5,
    step: 0.1,
    help: 'patient.reverseDelay',
    requires: { on: (fr) => (fr.truth.effort.reverse?.amplitude ?? 0) > 0, title: 'Activa primero el disparo reverso' },
    get: (fr) => fr.truth.effort.reverse?.delayS ?? 0.5,
    // Sin disparo reverso no se crea uno de amplitud 0: dejaría el esfuerzo fuera de su perfil («Personalizado»).
    cmd: (v, fr) => {
      const r = fr.truth.effort.reverse;
      return { type: 'setEffort', params: r ? { reverse: { ...r, delayS: v } } : {} };
    },
  },
  o2Tau: {
    label: 'Sensor O₂: constante',
    unit: 's',
    min: 0.5,
    max: 60,
    step: 0.5,
    help: 'patient.o2Tau',
    get: (fr) => fr.truth.sensors.fio2TauS,
    cmd: (v) => ({ type: 'setSensors', params: { fio2TauS: v } }),
  },
  o2Bias: {
    label: 'Sensor O₂: sesgo',
    unit: 'puntos %',
    min: -20,
    max: 20,
    step: 1,
    help: 'patient.o2Bias',
    get: (fr) => Math.round(fr.truth.sensors.fio2Bias * 100),
    cmd: (v) => ({ type: 'setSensors', params: { fio2Bias: v / 100 } }),
  },
};
export const PATIENT_MAIN = ['compliance', 'resistance', 'expResistance', 'effort'];
/** Un parámetro de la circulación, con los demás como estén: `setPatient` reemplaza el grupo entero. */
const circ = (fr: EngineFrame, cambio: Partial<CirculationParams>): Command => ({
  type: 'setPatient',
  params: { circulation: { ...circulationParams(fr.truth.patient.circulation), ...cambio } },
});
PHYS.volemia = {
  label: 'Volemia (Pmsf)',
  unit: 'mmHg',
  min: 5,
  max: 18,
  step: 0.5,
  help: 'patient.volemia',
  get: (fr) => circulationParams(fr.truth.patient.circulation).pmsfMmHg,
  cmd: (v, fr) => circ(fr, { pmsfMmHg: v }),
};
PHYS.chestWall = {
  label: 'Compliance de la pared',
  unit: 'mL/cmH₂O',
  min: 30,
  max: 400,
  step: 10,
  help: 'patient.chestWall',
  get: (fr) => circulationParams(fr.truth.patient.circulation).chestWallComplianceL * 1000,
  cmd: (v, fr) => circ(fr, { chestWallComplianceL: v / 1000 }),
};
/**
 * Mecánica avanzada, en el panel desplegable lateral: un grupo por pestaña, del más usado al más técnico. Cada grupo
 * puede llevar su preajuste fisiológico (tubo en la vía aérea, tejido en el pulmón) y una nota de alcance.
 */
export const PATIENT_GROUPS: { id: string; title: string; keys: string[]; preset?: 'tissue' | 'tube'; note?: string }[] = [
  { id: 'esfuerzo', title: 'Esfuerzo', keys: ['patientRR', 'muscleTi', 'effortVariability', 'effortExp', 'reverseAmp', 'reverseDelay'] },
  { id: 'via', title: 'Vía aérea', keys: ['eflPcrit', 'airwayCollapse', 'rohrer'], preset: 'tube' },
  {
    id: 'pulmon',
    title: 'Pulmón',
    keys: [
      'sigmoidB',
      'sigmoidC',
      'sigmoidD',
      'recruitFrac',
      'recruitPOpen',
      'recruitPClose',
      'secondCrs',
      'secondR',
      'viscoelastic',
      'viscTau',
    ],
    preset: 'tissue',
  },
  {
    id: 'circulacion',
    title: 'Circulación',
    keys: ['volemia', 'chestWall'],
    note: 'Modelo del corazón-pulmón: retorno venoso de Guyton frenado por la presión pleural. No modela la poscarga del ventrículo derecho: en el SDRA subestima la caída del gasto con la PEEP.',
  },
  {
    id: 'circuito',
    title: 'Circuito',
    keys: ['expValve', 'leak', 'circuitCompliance', 'o2Tau', 'o2Bias'],
    note: 'La fuga es un orificio en la pieza en Y (Q ∝ P^0,56); el equipo no compensa la fuga ni la compliance del circuito.',
  },
];
export const PATIENT_EXTRA = PATIENT_GROUPS.flatMap((group) => group.keys);
/** Select de un preset fisiológico (U-37) junto a sus deslizadores (E₂/τ₂ o K₂): no cambia valores por omisión. */
export function presetHtml(preset: 'tissue' | 'tube', contextualPanel: (key: string, id: string) => string): string {
  const [label, help, presets] =
    preset === 'tissue'
      ? (['Tejido (E₂/τ₂)', 'patient.presetTissue', TISSUE_PRESETS] as const)
      : (['Tubo endotraqueal (K₂)', 'patient.presetTube', TUBE_PRESETS] as const);
  const id = `preset-${preset}`;
  const hid = `help-preset-${preset}`;
  return (
    `<div class="phys-field contextual-field"><div class="phys-field-header"><div class="parameter-label"><label for="${id}">${label}</label></div></div>` +
    `<select id="${id}" data-phys-preset="${preset}" aria-label="${label}" aria-describedby="${hid}">` +
    presets.map((p) => `<option value="${p.id}">${p.label}</option>`).join('') +
    `<option value="custom" disabled hidden>Personalizado</option></select>` +
    `<small class="preset-note" id="${id}-note"></small>${contextualPanel(help, hid)}</div>`
  );
}
/** Extremo de un deslizador con coma decimal y los decimales del propio valor (0,3 s, no «0»). */
const extremo = (v: number): string => formatTexto(v, (String(v).split('.')[1] ?? '').length);
export function physHtml(keys: string[], contextualPanel: (key: string, id: string) => string): string {
  return keys
    .map((k) => {
      const sp = PHYS[k] as PhysSpec;
      const id = `help-phys-${k}`;
      // `phys-leido`: el valor como texto. Con ratón ocupa el sitio de la casilla hasta que el puntero o el foco llegan a la fila.
      return `<div class="phys-field contextual-field"><div class="phys-field-header"><div class="parameter-label"><label for="phys-${k}">${sp.label}</label><small class="phys-unit">${sp.unit}</small></div><div class="phys-value"><span class="phys-leido" data-phys-leido="${k}" aria-hidden="true"></span><button class="step-button" type="button" data-phys-step="${k}" data-direction="-1" aria-label="Disminuir ${sp.label}" aria-describedby="${id}">−</button><input id="phys-${k}" data-phys-number="${k}" type="text" inputmode="decimal" autocomplete="off" aria-label="${sp.label} (${sp.unit})" aria-describedby="${id}"><button class="step-button" type="button" data-phys-step="${k}" data-direction="1" aria-label="Aumentar ${sp.label}" aria-describedby="${id}">+</button></div></div><input type="range" data-phys-range="${k}" min="${sp.min}" max="${sp.max}" step="${sp.step}" aria-label="Deslizador ${sp.label}" aria-describedby="${id}"><div class="phys-range-labels"><span>${extremo(sp.min)}</span><span>${extremo(sp.max)}</span></div>${contextualPanel(sp.help, id)}</div>`;
    })
    .join('');
}
