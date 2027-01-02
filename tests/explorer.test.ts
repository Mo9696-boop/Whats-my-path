import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { careerRef, explorerPage, offerWords, publicationsPage, references, sentences } from '../scripts/build-explorer.mjs';
import { sheetRows } from '../scripts/refresh-data.mjs';

const read = (p: string) => readFileSync(p, 'utf8');
const json = (p: string) => JSON.parse(read(p));
const r = references();
const published = json('content/seed/careers.json').filter((c: { published: boolean }) => c.published).map((c: { id: string }) => c.id).sort();
const pages: Record<string, string> = { explorer: explorerPage(r), publications: publicationsPage() };
const Sources = new Function(`${read('public/app/sources.js')};return Sources`)();
/** Answers below are made-up fixtures in the shape of the real services; no name in them is a real result. */
const fixture = json('tests/fixtures/open-services.json');

describe('official references', () => {
  it('maps every published career once, with a confidence level', () => {
    expect(r.mapping.map((m) => m.id).sort()).toEqual(published);
    for (const m of r.mapping) {
      expect(r.rome.sheets[m.rome], m.id).toBeDefined();
      expect(['e', 'c', 'r'], m.id).toContain(m.romeLevel);
      expect(['e', 'c', 'r'], m.id).toContain(m.escoLevel);
      if (m.esco && m.escoLevel !== 'r') expect(r.esco.occupations[m.esco], m.id).toBeDefined();
      if (m.fap) expect(r.bmo.families[m.fap], m.id).toBeDefined();
      expect(m.employers.length, m.id).toBeGreaterThan(0);
      for (const g of m.employers) expect(r.naf[g], `${m.id} ${g}`).toBeDefined();
      expect(m.training, m.id).toBeTruthy();
    }
  });
  it('does not show a European occupation that still has to be reviewed', () => {
    for (const m of r.mapping.filter((x) => x.escoLevel === 'r')) expect(careerRef(m, r, []).esco, m.id).toBeNull();
  });
  it('writes the files the page loads from the current sources', () => {
    const match = json('content/seed/career-match.json');
    expect(readdirSync('public/ref/metiers').sort()).toEqual(published.map((id: string) => `${id}.json`).sort());
    for (const m of r.mapping) expect(json(`public/ref/metiers/${m.id}.json`), m.id).toEqual(JSON.parse(JSON.stringify(careerRef(m, r, match[m.id].skills.map((s: { id: string }) => s.id)))));
    for (const [k, v] of Object.entries(r.bmo.families)) expect(json(`public/ref/bmo/${k}.json`)).toEqual(v);
    expect(json('content/referentiels/offers.json')).toEqual(offerWords(r));
  });
  it('adds the survey up without guessing the hidden numbers', () => {
    for (const f of Object.values(r.bmo.families) as { all: Record<string, number>; regions: Record<string, Record<string, number>> }[]) {
      const sum = (k: string) => Object.values(f.regions).reduce((n, x) => n + x[k], 0);
      for (const k of ['n', 'hard', 'base', 'hidden']) expect(sum(k)).toBe(f.all[k]);
      expect(f.all.hard).toBeLessThanOrEqual(f.all.base);
      expect(f.all.base).toBeLessThanOrEqual(f.all.n);
    }
    expect(Object.keys(r.bmo.departments).length).toBe(101);
  });
  it('gives each employer group its own name', () => {
    for (const l of ['fr', 'en'] as const) { const names = Object.values(r.naf).map((g) => g[l]); expect(new Set(names).size).toBe(names.length); }
  });
  it('puts back missing full stops and touches nothing else', () => {
    expect(sentences('Structure ces données Développe des algorithmes Peut animer une équipe')).toBe('Structure ces données. Développe des algorithmes. Peut animer une équipe.');
    expect(sentences('Dirige la Recherche et Développement.')).toBe('Dirige la Recherche et Développement.');
  });
  it('reads a sheet with empty and shared cells', () => {
    expect(sheetRows('<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><v>12</v></c></row>', ['Aube'])).toEqual([['Aube', '', '12']]);
  });
});

describe('pages', () => {
  it('are built from the current sources, with labels and French typography', () => {
    for (const [k, html] of Object.entries(pages)) {
      expect(read(`public/${k}.html`), k).toBe(html);
      const fr = [...html.matchAll(/data-l="fr" lang="fr">([^<]*)</g)].map((m) => m[1]).join('\n');
      expect(fr.match(/.{0,20} [;:!?»].{0,10}|« .{0,10}/g), k).toBeNull();
      expect(fr).not.toMatch(/·|\bnous\b/i);
      for (const [, id] of html.matchAll(/<(?:textarea|input|select)[^>]*\bid="([^"]+)"/g)) expect(html, id).toContain(`<label for="${id}">`);
    }
    for (const id of published) expect(pages.explorer).toContain(`<option value="${id}"`);
    for (const id of ['career', 'dep']) expect(pages.explorer).toContain(`<select id="${id}" data-combo>`);
    expect(pages.explorer.indexOf('/app/combo.js')).toBeGreaterThan(pages.explorer.indexOf('/app/explorer.js'));
  });
  it('have the same texts in both languages and credit their sources', () => {
    for (const f of ['explorer', 'publications']) {
      const js = read(`public/app/${f}.js`);
      const T = new Function(`${js.slice(js.indexOf('var T = '), js.indexOf('\n  };') + 5)};return T`)();
      expect(Object.keys(T.en).sort(), f).toEqual(Object.keys(T.fr).sort());
      expect(js, f).not.toMatch(/innerHTML/);
    }
    const js = read('public/app/explorer.js');
    expect(js).toContain('This service uses the ESCO classification of the European Commission');
    for (const s of ['ROME 4.0', "Besoins en Main-d'Œuvre", 'Insee', 'Caisse des Dépôts']) expect(js).toContain(s);
  });
  it('are reachable from the result, the career pages, the tools and the sitemap', () => {
    expect(read('public/app/fit.js')).toContain('/explorer?metier=');
    expect(read('public/metiers/ingenieur-ia.html')).toContain('/explorer?metier=ai-engineer');
    for (const k of ['explorer', 'publications']) { expect(read('public/outils/index.html')).toContain(`href="/${k}"`); expect(read('public/sitemap.xml')).toContain(`/${k}</loc>`); }
  });
});

describe('open services (fixtures)', () => {
  const kept = fixture.employers.map((e: object) => Sources.employer(e, '69'));
  it('keeps the establishment that matches, and drops universities and public research bodies', () => {
    expect(kept[0]).toMatchObject({ name: 'ENTREPRISE FICTIVE', city: 'LYON', size: [20, 49], url: 'https://annuaire-entreprises.data.gouv.fr/entreprise/000000001' });
    expect(kept[0]).toMatchObject({ siteSize: [10, 19], hq: 'PARIS', sizeYear: '2024' });
    expect(kept.slice(1)).toEqual([null, null, null]);
    expect(JSON.stringify(kept)).not.toContain('PERSONNE FICTIVE');
  });
  it('leaves out a company whose site in the département is closed or has no staff', () => {
    const [e] = fixture.employers, closed = { ...e, matching_etablissements: [e.matching_etablissements[0]] };
    expect(Sources.employer(closed, '69')).toBeNull();
    expect(Sources.employer({ ...e, matching_etablissements: [{ ...e.matching_etablissements[1], tranche_effectif_salarie: '00' }] }, '69')).toBeNull();
    expect(Sources.employer({ ...e, etat_administratif: 'C' }, '69')).toBeNull();
    const masked = { ...e.matching_etablissements[1], libelle_commune: '[PROTÉGÉ]', code_postal: '[NON-DIFFUSIBLE]' };
    expect(Sources.employer({ ...e, matching_etablissements: [masked] }, '69')).toMatchObject({ city: null, postcode: null });
    expect(Sources.employer({ ...e, matching_etablissements: [masked, e.matching_etablissements[1]] }, '69')).toMatchObject({ city: 'LYON' });
    expect(Sources.employer(closed, '')).toMatchObject({ city: 'PARIS', hq: null, siteSize: null });
  });
  it('removes companies in liquidation and flags the other court procedures', () => {
    const rec = (s: string, nature: string, more = '') => ({ registre: [s], dateparution: '2026-12-04', url_complete: 'https://www.bodacc.fr/x', jugement: JSON.stringify({ nature, complementJugement: more }) });
    const n = Sources.notices([rec('000000001', "Jugement d'ouverture d'une procédure de sauvegarde"), rec('000000002', 'Jugement arrêtant un plan de cession'), rec('000000003', 'Autre jugement', 'conversion en liquidation judiciaire'), rec('000000004', "Jugement d'interdiction de gérer"), { registre: ['000000005'], jugement: '{' }]);
    expect(n['000000001']).toMatchObject({ gone: false, what: "Jugement d'ouverture d'une procédure de sauvegarde", date: '2026-12-04' });
    expect([n['000000002'].gone, n['000000003'].gone]).toEqual([true, true]);
    expect(Object.keys(n)).toHaveLength(3);
  });
  it('shows what a course does not say as missing', () => {
    expect(Sources.course(fixture.course)).toMatchObject({ title: 'Formation fictive', hours: null, min: null, max: null, url: null, remote: true });
  });
  it("cannot be tricked by quotes in a search, and leaves out master's degrees", () => {
    const where = new URL(Sources.continuingUrl({ q: 'data" or 1=1 "', dep: '69" or "' })).searchParams.get('where')!;
    expect(where.match(/"/g)!.length % 2).toBe(0);
    expect(where).not.toContain('code_departement');
    expect(where).toContain('not search(intitule_certification,"master")');
  });
  it('recognises identifiers and refuses names', () => {
    expect(Sources.identify('https://doi.org/10.1038/nature12373')).toEqual({ kind: 'doi', id: '10.1038/nature12373' });
    expect(Sources.identify('https://orcid.org/0000-0002-1825-0097')).toEqual({ kind: 'orcid', id: '0000-0002-1825-0097' });
    expect(Sources.identify('0000-0002-1825-0098')).toBeNull();
    expect(Sources.identify('marie-curie')).toEqual({ kind: 'idhal', id: 'marie-curie' });
    expect(Sources.identify('hal-01234567v2')).toEqual({ kind: 'hal', id: 'hal-01234567' });
    for (const x of ['Marie Curie', 'Curie', '', 'a"b']) expect(Sources.identify(x), x).toBeNull();
  });
  it('writes references with only what the service gave', () => {
    const full = Sources.halDoc(fixture.hal), bare = Sources.orcidDoc(fixture.orcid);
    expect(Sources.cite(full, 'full')).toBe('Ada Fictive, Bo Fictif (2024). Un titre fictif ? Revue fictive, 12(3), 4-9. https://doi.org/10.5555/fictif');
    expect(Sources.cite(full, 'short')).toBe('Un titre fictif ? Revue fictive, 2024. https://doi.org/10.5555/fictif');
    expect(bare.authors).toEqual([]);
    expect(Sources.cite(bare, 'full')).toBe('A made-up title.');
    expect(Sources.crossrefDoc(fixture.crossref)).toMatchObject({ title: 'A made-up title', authors: ['Ada Fictive', 'Fictive Consortium'], year: 2023, where: null });
  });
  it('shows at most two results of one provider', () => {
    expect(Sources.varied([1, 2, 3].map((n) => ({ provider: 'x', n })).concat([{ provider: 'y', n: 4 }]), 10).map((x: { n: number }) => x.n)).toEqual([1, 2, 4]);
  });
});
