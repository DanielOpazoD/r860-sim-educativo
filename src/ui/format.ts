/** Formatos de tiempo y unidades para el alumno (puros, sin DOM). */
export const clock = (tS: number): string => {
  const t = Math.max(0, Math.floor(tS || 0));
  return `${Math.floor(t / 60)
    .toString()
    .padStart(2, '0')}:${(t % 60).toString().padStart(2, '0')}`;
};
/**
 * Sello relativo de una medida, en tiempo de SIMULACIÓN: «hace 12 s», «hace 3 min», «hace 1 h». Sustituye a «Med. 00:39»,
 * que se leía como una hora del reloj del monitor (el reloj de la sesión marcaba otra cosa). Pausada la simulación, el
 * sello no avanza: la medida no envejece mientras el paciente no respira.
 */
export const haceTiempo = (ahoraS: number, medidaS: number): string => {
  const d = Math.max(0, Math.floor((ahoraS || 0) - (medidaS || 0)));
  if (d < 60) return `hace ${d} s`;
  if (d < 3600) return `hace ${Math.floor(d / 60)} min`;
  return `hace ${Math.floor(d / 3600)} h`;
};
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const wallDate = (ms: number): string => {
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, '0')}-${MONTHS[d.getMonth()]}-${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
};
export const stamp = (): string => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
/** Unidades con la grafía de pantalla: cmH₂O y «mL» (nunca «ml»). */
export const unitText = (u: string): string =>
  u
    .replace('cmH2O', 'cmH₂O')
    .replace(/\bml\b/g, 'mL')
    .replace(/\bl\/min\b/g, 'L/min');
export function ieText(ratio: number): string {
  if (ratio <= 1 + 1e-9) {
    const e = Math.round((1 / ratio) * 100) / 100;
    return `1:${e}`;
  }
  return `${Math.round(ratio * 100) / 100}:1`;
}
