import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLINICAL_CASES, REF } from '../../src/scenarios/cases';
import { SOURCES } from '../../src/ui/dialogs';
import { HELP } from '../../src/ui/help';
import { conCitas } from '../../src/ui/helpPanels';

// CIT · Un nombre que no se puede abrir pide un acto de fe: todo autor citado a la vista tiene su ficha y su enlace.

/** Palabras con mayúscula a mitad de frase que no son autores: magnitudes y el resistor de Starling. */
const NO_SON_AUTORES = new Set(['Pplat', 'Ppico', 'Cstat', 'Rexp', 'Pmus', 'Starling']);
/** Autores: con mayúscula a mitad de frase, o al empezarla si lo que sigue es lo que hicieron («Suter vio…»). */
const A_MITAD = /(?<=[\p{Ll}\d,;(] ?)\p{Lu}\p{Ll}(?=[\p{L}'-]*\p{Ll}{2})[\p{L}'-]+/gu;
const AL_EMPEZAR =
  /(?<=^|[.:;] |\n)(\p{Lu}[\p{L}'-]{3,})(?: y (\p{Lu}[\p{L}'-]+))? (?:casi nunca )?(?:vio|\p{Ll}+(?:ó|ieron|aron))(?!\p{L})/gu;
const autores = (t: string): string[] =>
  [...[...t.matchAll(A_MITAD)].map((m) => m[0]), ...[...t.matchAll(AL_EMPEZAR)].flatMap((m) => [m[1]!, m[2] ?? ''])].filter(
    (n) => n && !NO_SON_AUTORES.has(n),
  );

const caso = (id: string) => CLINICAL_CASES.find((x) => x.id === id)!;

describe('CIT · citas de los casos, la ayuda y las fuentes', () => {
  it('todo autor nombrado en un caso está entre las referencias de ese caso', () => {
    let nombrados = 0;
    for (const sc of CLINICAL_CASES) {
      const c = sc.clinical!;
      const textos = [
        ...[sc.description, sc.question, sc.answer, sc.observe, sc.caution, c.vignette, c.question, c.reveal, c.answerHint ?? ''],
        ...(c.concept?.points ?? []),
        ...(c.options ?? []).flatMap((o) => [o.text, o.why]),
        ...c.criteria.flatMap((cr) => [cr.text, cr.hint]),
      ];
      const fichas = c.references.map((r) => r.citation).join(' ');
      for (const nombre of textos.flatMap((t) => autores(t ?? ''))) {
        nombrados++;
        expect(fichas, `${sc.id} cita a ${nombre}`).toContain(nombre);
      }
    }
    expect(nombrados).toBeGreaterThan(30);
  });

  it('las guías vigentes acompañan a los dos casos que reclutan, sin decir que desaconsejan titular la PEEP', () => {
    for (const id of ['CC-04', 'CC-10']) {
      const c = caso(id).clinical!;
      expect(c.references, id).toEqual(expect.arrayContaining([REF.grasselli2023, REF.qadir2024]));
      // La ATS no llegó a un consenso sobre las maniobras breves: no reclutar de rutina lo sugiere sólo la ESICM.
      expect(c.reveal, id).toContain(
        'La ESICM sugiere no reclutar de rutina, y ella y la ATS recomiendan en contra de las maniobras prolongadas',
      );
    }
  });

  it('lo que se atribuye a un autor es lo que dice su resumen', () => {
    // CC-02: 11 de 13 con enfermedad pulmonar, no «casi todos los EPOC». CC-07: ≈ 2 L/min es el grupo sin autodisparo.
    expect(caso('CC-02').clinical!.reveal).toMatch(/Armaganidis encontró [^:]*11 de 13 pacientes ventilados por enfermedad pulmonar/);
    expect(caso('CC-07').clinical!.reveal).toMatch(/Imanaka midió [^)]*en quienes no autodisparaban/);
    // CC-09: Grieco lo propone como sustituto, no lo valida; Behazin y Fumagalli ven la pared casi normal.
    expect(caso('CC-09').caution).toMatch(
      /pared es casi normal[^.]*\(Behazin, Fumagalli\)\. .*Grieco da el cociente [^.]*por buen sustituto/,
    );
    // CC-10: el colapso empieza en la PEEP del máximo; contado desde el primer descenso saldría un escalón menos.
    expect(caso('CC-10').clinical!.reveal).toMatch(/Suarez-Sipmann, en cerdos, situó [^,]* en la PEEP de la compliance máxima/);
  });

  it('CC-05 no quita el intercambiador sin poner otra humidificación', () => {
    expect(caso('CC-05').clinical!.reveal).toContain('Cambiar el intercambiador por un humidificador activo');
  });

  it('cada ficha consta en «Referencias verificadas» de docs/08', () => {
    const doc = readFileSync(new URL('../../docs/08-casos-clinicos.md', import.meta.url), 'utf8').split('## Referencias verificadas')[1]!;
    for (const r of Object.values(REF)) {
      const pmid = /\/(\d+)\/$/.exec(r.url)?.[1];
      expect(doc, r.short).toContain(pmid ? `| PMID ${pmid} ` : 'ardsnet.org');
    }
  });

  it('el desarrollo de cada caso va en tres o cuatro bloques, no en un párrafo único', () => {
    for (const sc of CLINICAL_CASES) {
      const bloques = sc.clinical!.reveal.split('\n\n');
      expect(bloques.length, sc.id).toBeGreaterThanOrEqual(3);
      expect(bloques.length, sc.id).toBeLessThanOrEqual(4);
      for (const b of bloques) expect(b.split(/\s+/).length, `${sc.id}: ${b.slice(0, 40)}…`).toBeLessThanOrEqual(130);
    }
  });

  it('cada «Autor año» de la ayuda sale enlazado', () => {
    for (const [clave, h] of Object.entries(HELP))
      for (const t of h.text)
        expect(conCitas(t).replace(/<a .*?<\/a>/g, ''), clave).not.toMatch(/\p{Lu}[\p{L}'’-]+ \(?(?:19|20)\d{2}(?!\d)/u);
  });

  it('cada ficha enlaza a su artículo por https —ni búsquedas ni http— y «Fuentes» enseña su cita completa', () => {
    for (const r of Object.values(REF)) {
      expect(r.url, r.short).toMatch(/^https:\/\/(pubmed\.ncbi\.nlm\.nih\.gov\/\d+\/|www\.ardsnet\.org\/files\/[\w.-]+\.pdf)$/);
      expect(SOURCES, r.short).toContainEqual([r.citation, expect.any(String), r.url]);
    }
  });
});
