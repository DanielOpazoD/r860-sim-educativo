import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Cadenas de un archivo TypeScript: literales entre comillas simples, dobles o invertidas, sin los comentarios. Basta un
 * recorrido carácter a carácter (no hace falta el árbol de sintaxis): «//» dentro de una cadena no abre comentario.
 */
function cadenas(fuente: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < fuente.length) {
    const c = fuente[i]!,
      d = fuente[i + 1];
    if (c === '/' && d === '/') i = fuente.indexOf('\n', i) === -1 ? fuente.length : fuente.indexOf('\n', i);
    else if (c === '/' && d === '*') i = fuente.indexOf('*/', i + 2) + 2;
    else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1,
        s = '';
      while (j < fuente.length && fuente[j] !== c) {
        if (fuente[j] === '\\') {
          s += fuente[j + 1] ?? '';
          j += 2;
        } else s += fuente[j++];
      }
      out.push(s);
      i = j + 1;
    } else i++;
  }
  return out;
}

function archivos(dir: URL): URL[] {
  return readdirSync(dir).flatMap((n) => {
    const u = new URL(n, dir);
    return statSync(u).isDirectory() ? archivos(new URL(`${n}/`, dir)) : n.endsWith('.ts') ? [u] : [];
  });
}

describe('PVA-01 · el monitor dice «Pva» y el Aula también', () => {
  it('ninguna cadena visible de src/ui ni del HTML dice «Paw» (los identificadores internos sí pueden)', () => {
    const fuera: string[] = [];
    for (const f of archivos(new URL('../../src/ui/', import.meta.url)))
      for (const s of cadenas(readFileSync(f, 'utf8')))
        if (/\bPaw\b/.test(s)) fuera.push(`${f.pathname.split('/src/')[1]}: ${s.slice(0, 60)}`);
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
    if (/\bPaw\b/.test(html)) fuera.push('index.html');
    expect(fuera).toEqual([]);
  });
  it('el recorrido de cadenas no confunde comentarios con texto', () => {
    expect(cadenas("const a = 'x // y'; // Paw\n/* Paw */ const b = `Pva ${1}`;")).toEqual(['x // y', 'Pva ${1}']);
  });
});
