/**
 * Resumen docente: las cuatro presiones que se miden a la cabecera, su fórmula y su rango de referencia.
 *
 * No calcula física. Todo sale de lo que el motor ya publica con su calidad y su procedencia (`metrics`, y los valores
 * de un bloqueo inspiratorio válido), de modo que esta pestaña no puede decir algo distinto del resto del monitor.
 *
 * Sobre los rangos: son referencias de LITERATURA CLÍNICA, no del fabricante, y no son ajustes sugeridos para ningún
 * paciente. Valen para un paciente **pasivo** en ventilación controlada; con esfuerzo espontáneo la Pplat y la ΔP
 * dejan de medir lo que se cree que miden. La Ppico no lleva rango a propósito: no tiene uno. La Cstat lleva lo medido en
 * intubados, sin veredicto: es un rango intercuartílico, y usarlo de corte dejaría fuera a la mitad de los normales.
 */
import type { EngineFrame } from '../engine/simulator';
import { formatTexto } from '../domain/units';

export interface Referencia {
  /** El techo que juzga el valor, o null si la referencia sólo informa. */
  max: number | null;
  maxExclusive?: boolean;
  /** La cifra y, junto a ella, su fuente como «Autor año»: la vista la enlaza. */
  texto: string;
}

export interface Tarjeta {
  id: string;
  titulo: string;
  /** La fórmula con símbolos. */
  formula: string;
  /** La misma fórmula con los números de esta respiración, o null si falta el dato. */
  sustituida: string | null;
  /** Qué falta para poder sustituir, cuando no se puede. Vacío si no falta nada. */
  faltaPara: string;
  valor: number | null;
  unidad: string;
  decimales: number;
  referencia: Referencia | null;
  /** `dentro` / `fuera` sólo cuando hay valor Y hay techo; `sinDato` cuando falta la medición. */
  estado: 'dentro' | 'fuera' | 'sinRango' | 'sinDato';
  /** Qué significa, o qué hay que hacer para medirlo. */
  nota: string;
  /**
   * Verdad del modelo que el equipo no ve: el bloqueo del que sale el número tuvo esfuerzo muscular. El valor es el que
   * mostró el ventilador; el aviso dice que no es mecánica pasiva. null sin aviso.
   */
  aviso?: string | null;
}

const REF_PPLAT: Referencia = { max: 30, texto: '≤ 30 cmH₂O · ARDSNet 2000' };
const REF_DRIVING: Referencia = { max: 15, maxExclusive: true, texto: '< 15 cmH₂O, corte del simulador · en el SDRA, ≤ 14 (Hohmann 2026)' };
const REF_CSTAT: Referencia = { max: null, texto: 'Normal en intubados ≈ 54 (44–64) · Arnal 2018' };

/** Presión medida más reciente, o null si no hay dato válido. */
function metrica(fr: EngineFrame, clave: string): number | null {
  const m = fr.metrics[clave];
  return m && m.quality === 'valid' ? m.value : null;
}

/** Lo que el equipo no puede saber y el Aula sí: hubo músculo activo durante la oclusión. */
export const AVISO_ESFUERZO =
  'Según el modelo hubo esfuerzo muscular durante este bloqueo: el ventilador lo midió como estable, pero no es mecánica pasiva.';

/** Valor de un bloqueo inspiratorio válido, o null. Los tres derivados sólo existen tras una oclusión. */
function delBloqueo(fr: EngineFrame, clave: string): { valor: number | null; motivo: string | null; aviso: string | null } {
  const h = fr.procedure.last.inspHold;
  if (!h || h.quality !== 'valid') return { valor: null, motivo: null, aviso: null };
  const v = h.values[clave];
  const aviso = h.passiveMechanicsValid === false ? AVISO_ESFUERZO : null;
  return v && v.quality === 'valid' ? { valor: v.value, motivo: v.reason, aviso } : { valor: null, motivo: v?.reason ?? null, aviso: null };
}

/**
 * El veredicto se decide sobre el valor REDONDEADO como se muestra: con el crudo, una meseta de 30,04 saldría como «30,0»
 * y a la vez marcada fuera de «≤ 30», y la tarjeta se contradiría a sí misma.
 */
function estado(valor: number | null, decimales: number, ref: Referencia | null): Tarjeta['estado'] {
  if (valor === null) return 'sinDato';
  if (!ref || ref.max === null) return 'sinRango';
  const factor = 10 ** decimales;
  const v = Math.round(valor * factor) / factor;
  return (ref.maxExclusive ? v >= ref.max : v > ref.max) ? 'fuera' : 'dentro';
}

const n = (v: number | null, d = 0): string => formatTexto(v, d);

/**
 * Qué PEEP hay de verdad en el denominador. Es el error más común al calcular la presión motriz: con atrapamiento
 * aéreo, restar la PEEP programada en vez de la total la subestima. El motor ya lo declara en el motivo de la muestra.
 */
function denominador(motivo: string | null): string {
  if (!motivo) return '';
  // Los tres motivos nombran la PEEPtot; sólo el que la usó dice «PEEPtot (bloqueo…». Buscar 'PEEPtot' a secas daba
  // «con PEEP total medida» también cuando el motor había restado la PEEPe (auditoría), el error que esta nota enseña.
  return motivo.includes('PEEPtot (bloqueo')
    ? 'Denominador con PEEP total medida.'
    : motivo.includes('otra mecánica')
      ? 'Denominador con PEEPe: la PEEP total medida es de otros ajustes o de otra mecánica.'
      : 'Denominador con PEEPe: sin PEEP total medida.';
}

export function tarjetas(fr: EngineFrame): Tarjeta[] {
  const peepProg = fr.settings.peep === 'off' ? 0 : (fr.settings.peep as number);
  const ppico = metrica(fr, 'ppeak');
  const peepe = metrica(fr, 'peepe');
  const pplat = delBloqueo(fr, 'pplat');
  const driving = delBloqueo(fr, 'driving');
  const cstat = delBloqueo(fr, 'cstat');
  const vtHold = delBloqueo(fr, 'vt');
  // La PEEP que hay REALMENTE en el denominador de la presión motriz. El motor resta la PEEP total cuando el alumno la
  // midió con un bloqueo espiratorio, y la PEEPe cuando no; aquí se recupera exactamente de la propia resta. Restar la
  // PEEPe siempre, como se hacía, rompía las identidades en pantalla en cuanto había atrapamiento aéreo: en un
  // obstructivo con auto-PEEP 8,3 la tarjeta decía «23,4 = 5,0 + 10,0» y el esquema marcaba una ΔP de 18,4 junto a una
  // tarjeta que decía 10,0. Dos presiones motrices distintas a la vez, en la pantalla que existe para enseñar eso.
  const peepUsada = pplat.valor !== null && driving.valor !== null ? pplat.valor - driving.valor : null;
  const base = peepUsada ?? peepe ?? peepProg;

  // Ppico: lo que la vía aérea alcanza con el flujo entrando. Se descompone en los tres sumandos de la ecuación de
  // movimiento, que es lo que hace legible el resto de la pestaña.
  const resistiva = ppico !== null && pplat.valor !== null ? ppico - pplat.valor : null;
  const elastica = pplat.valor !== null ? pplat.valor - base : null;
  const tarjetaPpico: Tarjeta = {
    id: 'ppico',
    titulo: 'Presión pico',
    formula: 'Ppico = PEEP + R·Q + VT/C',
    sustituida:
      ppico !== null && resistiva !== null && elastica !== null
        ? `${n(ppico, 1)} = ${n(base, 1)} + ${n(resistiva, 1)} + ${n(elastica, 1)}`
        : null,
    valor: ppico,
    unidad: 'cmH₂O',
    decimales: 1,
    referencia: null,
    estado: estado(ppico, 1, null),
    faltaPara: 'Haz un bloqueo inspiratorio para separar la parte resistiva de la elástica.',
    nota: 'Sin rango propio: sube con el flujo y con la resistencia.',
    aviso: pplat.aviso,
  };

  const tarjetaPplat: Tarjeta = {
    id: 'pplat',
    titulo: 'Presión meseta',
    formula: 'Pplat = PEEPtot + ΔP',
    sustituida: pplat.valor !== null && driving.valor !== null ? `${n(pplat.valor, 1)} = ${n(base, 1)} + ${n(driving.valor, 1)}` : null,
    valor: pplat.valor,
    unidad: 'cmH₂O',
    decimales: 1,
    referencia: REF_PPLAT,
    estado: estado(pplat.valor, 1, REF_PPLAT),
    faltaPara: 'Se mide ocluyendo al final de la inspiración: bloqueo inspiratorio.',
    nota: 'Con flujo cero sólo queda carga elástica. Exige ocluir.',
    aviso: pplat.aviso,
  };

  const tarjetaDriving: Tarjeta = {
    id: 'driving',
    titulo: 'Presión motriz (ΔP)',
    formula: 'ΔP = Pplat − PEEPtot',
    sustituida: pplat.valor !== null && driving.valor !== null ? `${n(driving.valor, 1)} = ${n(pplat.valor, 1)} − ${n(base, 1)}` : null,
    valor: driving.valor,
    unidad: 'cmH₂O',
    decimales: 1,
    referencia: REF_DRIVING,
    estado: estado(driving.valor, 1, REF_DRIVING),
    faltaPara: 'Necesita la meseta: bloqueo inspiratorio.',
    nota:
      'El VT normalizado por la compliance: ΔP = VT / Cstat. Amato 2015 la asoció a la mortalidad sin fijar un corte. ' +
      denominador(cstat.motivo),
    aviso: driving.aviso,
  };

  const cstatMl = cstat.valor === null ? null : cstat.valor * 1000;
  const vtMl = vtHold.valor === null ? null : vtHold.valor * 1000;
  const tarjetaCstat: Tarjeta = {
    id: 'cstat',
    titulo: 'Compliance estática',
    formula: 'Cstat = VT / ΔP',
    sustituida: cstatMl !== null && vtMl !== null && driving.valor !== null ? `${n(cstatMl)} = ${n(vtMl)} / ${n(driving.valor, 1)}` : null,
    valor: cstatMl,
    unidad: 'mL/cmH₂O',
    decimales: 0,
    referencia: REF_CSTAT,
    estado: estado(cstatMl, 0, REF_CSTAT),
    faltaPara: 'Necesita la meseta: bloqueo inspiratorio.',
    nota: 'Volumen admitido por cmH₂O elástico. Sólo vale con el paciente pasivo. El rango es el de la mitad central de los medidos, no un límite.',
    aviso: cstat.aviso,
  };

  return [tarjetaPpico, tarjetaPplat, tarjetaDriving, tarjetaCstat];
}

/** Las tres alturas que el esquema de la curva necesita, o null si aún no hay meseta medida. */
export interface Niveles {
  /** La PEEP de la que se mide la carga elástica: la total si se midió, y si no la espiratoria. */
  peep: number;
  /** La PEEP espiratoria, cuando difiere de la anterior: entre las dos está la PEEP intrínseca. */
  peepe: number | null;
  pplat: number | null;
  ppico: number | null;
  driving: number | null;
  /** De dónde sale la presión de base: resta de bloqueos (medición), métrica PEEPe (medición) o la consigna. */
  peepOrigen: 'bloqueo' | 'peepe' | 'consigna';
}

export function niveles(fr: EngineFrame): Niveles {
  const peepProg = fr.settings.peep === 'off' ? 0 : (fr.settings.peep as number);
  const peepeMedida = metrica(fr, 'peepe');
  const peepe = peepeMedida ?? peepProg;
  const pplat = delBloqueo(fr, 'pplat').valor;
  const driving = delBloqueo(fr, 'driving').valor;
  const delBloqueoValido = pplat !== null && driving !== null;
  const peep = delBloqueoValido ? pplat - driving : peepe;
  return {
    peep,
    peepe: Math.abs(peep - peepe) > 0.05 ? peepe : null,
    pplat,
    ppico: metrica(fr, 'ppeak'),
    driving,
    peepOrigen: delBloqueoValido ? 'bloqueo' : peepeMedida !== null ? 'peepe' : 'consigna',
  };
}

/** Lectura del índice de estrés: qué régimen describe y qué significa. */
export interface Estres {
  valor: number | null;
  /** Por qué no hay índice, cuando no lo hay. */
  motivo: string | null;
  regimen: 'reclutando' | 'recta' | 'sobredistension' | null;
  lectura: string;
}

/**
 * Bandas del índice de estrés (Grasso 2004). Por debajo de 0,9 la compliance mejora mientras entra el volumen; por encima de
 * 1,1 empeora. Entre medias la forma global es aproximadamente recta; no excluye procesos regionales simultáneos.
 */
const ESTRES_BAJO = 0.9;
const ESTRES_ALTO = 1.1;

export function estres(fr: EngineFrame): Estres {
  const m = fr.metrics.stressIndex;
  if (!m || m.quality !== 'valid' || m.value === null) {
    return { valor: null, motivo: m?.reason ?? 'sinDato', regimen: null, lectura: '' };
  }
  const b = m.value;
  // La rampa se mide con el flujo de la MÁQUINA: con fuga o circuito compresible ese flujo no es constante en el
  // pulmón, así que la forma de la presión no describe sólo su compliance. La auditoría lo vio: una fuga de
  // 40 L/min a 10 cmH₂O bajó el índice a 0,84 en un pulmón lineal y el panel lo contó como reclutamiento.
  if ((fr.truth.patient.leakLpmAt10 ?? 0) > 0 || (fr.truth.patient.circuitComplianceLPerCmH2O ?? 0) > 0) {
    return {
      valor: b,
      motivo: null,
      regimen: null,
      lectura:
        'Con fuga o circuito compresible el flujo de la máquina no es el del pulmón: la forma mezcla ambos y no permite inferir reclutamiento ni sobredistensión.',
    };
  }
  if (b < ESTRES_BAJO)
    return {
      valor: b,
      motivo: null,
      regimen: 'reclutando',
      lectura: 'La compliance mejora mientras entra el volumen: queda pulmón por abrir dentro del ciclo.',
    };
  if (b > ESTRES_ALTO)
    return {
      valor: b,
      motivo: null,
      regimen: 'sobredistension',
      lectura: 'La compliance empeora mientras entra el volumen: el ciclo llega a la zona de sobredistensión.',
    };
  return {
    valor: b,
    motivo: null,
    regimen: 'recta',
    lectura:
      'La relación presión-volumen global es aproximadamente recta dentro del volumen corriente; b ≈ 1 no excluye reclutamiento y sobredistensión regionales simultáneos.',
  };
}

/** Un punto de la curva de titulación que el alumno midió: la PEEP a la que ocluyó y la Cstat que obtuvo. */
export interface PuntoTitulacion {
  peep: number;
  cstat: number;
  /** Instante simulado de la medición: el historial conserva el orden para las comparaciones cronológicas. */
  t?: number;
}

/** La curva muestra un punto por PEEP —la medición más reciente— ordenados por consigna, y señala el mejor. */
export function titulacion(puntos: PuntoTitulacion[]): { puntos: PuntoTitulacion[]; mejor: PuntoTitulacion | null } {
  const ultimoPorPeep = new Map<number, PuntoTitulacion>();
  for (const p of puntos) ultimoPorPeep.set(p.peep, p);
  const orden = [...ultimoPorPeep.values()].sort((a, b) => a.peep - b.peep);
  const mejor = orden.reduce<PuntoTitulacion | null>((m, p) => (m === null || p.cstat > m.cstat ? p : m), null);
  return { puntos: orden, mejor };
}
