/** Paneles de ayuda contextual (botón «i» + panel plegable) sobre el catálogo estático de HELP. */
import type { CaseReference } from '../scenarios';
import { REF } from '../scenarios/cases';
import { refCorta } from './caseView';
import { $$, element, esc, icon } from './dom';
import { HELP, type HelpEntry } from './help';

/** Las fichas por la forma en que se citan a la vista: «Telias 2020». */
const FICHA_DE = new Map<string, CaseReference>(Object.values(REF).map((r) => [refCorta(r.short), r]));
const CITAS = new RegExp(`(${[...FICHA_DE.keys()].join('|')})`);
/** Un texto como HTML, con cada «Autor año» que tiene ficha enlazado a su fuente. */
export const conCitas = (texto: string): string =>
  texto
    .split(CITAS)
    .map((t) => {
      const r = FICHA_DE.get(t);
      return r ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" title="${esc(r.citation)}">${esc(t)}</a>` : esc(t);
    })
    .join('');
const parrafo = (texto: string): HTMLElement => {
  const p = element('p');
  p.innerHTML = conCitas(texto);
  return p;
};

export const helpEntry = (key: string): HelpEntry | null => HELP[key] ?? null;
export function helpNodes(key: string): HTMLElement[] {
  const h = helpEntry(key);
  return h
    ? [element('h3', '', h.title), ...h.text.map(parrafo), ...(h.equation ? [element('div', 'help-equation', h.equation)] : [])]
    : [];
}
export function helpContent(key: string): string {
  const h = helpEntry(key);
  if (!h) return '';
  return `<h3>${esc(h.title)}</h3>${h.text.map((t) => `<p>${conCitas(t)}</p>`).join('')}${h.equation ? `<div class="help-equation">${esc(h.equation)}</div>` : ''}`;
}
export function infoButton(key: string, id: string): string {
  const h = helpEntry(key);
  return `<button type="button" class="info-button" data-help-key="${esc(key)}" data-help-target="${esc(id)}" aria-controls="${esc(id)}" aria-expanded="false" aria-label="Información sobre ${esc(h?.title ?? key)}" title="Información">${icon('info')}</button>`;
}
export const infoPanel = (key: string, id: string): string =>
  `<div id="${esc(id)}" class="parameter-help" hidden>${helpContent(key)}</div>`;
export const contextualHelpPanel = (key: string, id: string): string =>
  `<div id="${esc(id)}" class="parameter-help contextual-help" role="note">${helpContent(key)}</div>`;
/** Pliega todos los paneles abiertos; devuelve true si había alguno. */
export function collapseHelp(): boolean {
  let any = false;
  for (const b of $$('[data-help-target][aria-expanded="true"]')) {
    const panel = document.getElementById(b.dataset.helpTarget as string);
    if (panel) panel.hidden = true;
    b.setAttribute('aria-expanded', 'false');
    any = true;
  }
  return any;
}
export function toggleHelp(button: HTMLElement): void {
  const panel = document.getElementById(button.dataset.helpTarget as string);
  if (!panel) return;
  const show = panel.hidden;
  collapseHelp();
  panel.hidden = !show;
  button.setAttribute('aria-expanded', String(show));
}
/** Rellena los paneles declarados en el HTML estático que aún no tienen contenido. */
export function fillStaticHelp(): void {
  for (const b of $$('[data-help-key]')) {
    const panel = document.getElementById(b.dataset.helpTarget as string);
    if (panel && !panel.hasChildNodes()) panel.replaceChildren(...helpNodes(b.dataset.helpKey as string));
  }
}
