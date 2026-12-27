import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p: string) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const schema = read('content/careers/career.schema.json');
const careers: { id: string; published: boolean }[] = read('content/seed/careers.json');
const published = new Set(careers.filter((c) => c.published).map((c) => c.id));
const files = readdirSync(new URL('content/careers/', root)).filter((f) => f.endsWith('.json') && f !== 'career.schema.json');

type Json = unknown;
type Schema = Record<string, any>;

/** Validates the subset of JSON Schema used by career.schema.json; returns error paths. */
function validate(value: Json, s: Schema, path = '$'): string[] {
  if (s.$ref) return validate(value, s.$ref.split('/').slice(1).reduce((o: any, k: string) => o[k], schema), path);
  const errs: string[] = [];
  const type = Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;
  if (s.type === 'integer' ? !Number.isInteger(value) : s.type && s.type !== type) return [`${path}: expected ${s.type}`];
  if (typeof value === 'string') {
    if (s.minLength && value.length < s.minLength) errs.push(`${path}: too short`);
    if (s.pattern && !new RegExp(s.pattern).test(value)) errs.push(`${path}: does not match ${s.pattern}`);
  }
  if (typeof value === 'number') {
    if (s.minimum !== undefined && value < s.minimum) errs.push(`${path}: < ${s.minimum}`);
    if (s.maximum !== undefined && value > s.maximum) errs.push(`${path}: > ${s.maximum}`);
  }
  if (Array.isArray(value)) {
    if (s.minItems !== undefined && value.length < s.minItems) errs.push(`${path}: fewer than ${s.minItems} items`);
    if (s.maxItems !== undefined && value.length > s.maxItems) errs.push(`${path}: more than ${s.maxItems} items`);
    if (s.items) value.forEach((v, i) => errs.push(...validate(v, s.items, `${path}[${i}]`)));
  }
  if (type === 'object') {
    const o = value as Record<string, Json>;
    for (const k of s.required ?? []) if (!(k in o)) errs.push(`${path}.${k}: missing`);
    for (const [k, v] of Object.entries(o)) {
      if (s.properties?.[k]) errs.push(...validate(v, s.properties[k], `${path}.${k}`));
      else if (s.additionalProperties === false) errs.push(`${path}.${k}: not allowed`);
    }
  }
  return errs;
}

/** Every string under a value, with its path. */
function strings(v: Json, path: string, out: [string, string][] = []): [string, string][] {
  if (typeof v === 'string') out.push([path, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strings(x, `${path}.${k}`, out);
  return out;
}

/** The same shape in both languages: same keys, same list lengths, same flags and source indices. */
function shape(v: Json): Json {
  if (typeof v === 'string') return 's';
  if (Array.isArray(v)) return v.map(shape);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]));
  return v;
}

describe('career page content', () => {
  it('has at least one content file and a schema', () => {
    expect(files.length).toBeGreaterThan(0);
    expect(schema.required).toContain('fr');
  });

  it('uses unique slugs', () => {
    const slugs = files.map((f) => read(`content/careers/${f}`).slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  for (const f of files) {
    const c = read(`content/careers/${f}`);
    describe(f, () => {
      it('matches the schema and a published career', () => {
        expect(validate(c, schema)).toEqual([]);
        expect(f).toBe(`${c.id}.json`);
        expect(published.has(c.id), `${c.id} is a published career`).toBe(true);
        for (const r of c.related) {
          expect(published.has(r), `related ${r}`).toBe(true);
          expect(r).not.toBe(c.id);
        }
      });

      it('mirrors French and English', () => {
        expect(shape(c.en)).toEqual(shape(c.fr));
      });

      it('sources every figure', () => {
        for (const s of c.sources) {
          expect(s.name.trim().length).toBeGreaterThan(2);
          expect(s.url).toMatch(/^https:\/\/[^\s]+$/);
          expect(Number.isInteger(s.year)).toBe(true);
        }
        for (const lang of ['fr', 'en'] as const) {
          for (const item of c[lang].salary.items) {
            const src = c.sources[item.source];
            expect(src, `${lang} salary item points to a source`).toBeTruthy();
          }
          // Digits only inside sourced salary items and job-ad conditions that quote a salary from a
          // named ad: no invented count, share or amount anywhere else.
          const { items: _items, ...rest } = c[lang].salary;
          const { conditions, ...adRest } = c[lang].jobAd;
          const free = strings({ ...c[lang], salary: rest, jobAd: adRest }, lang);
          for (const s of conditions as string[]) {
            if (!/\d/.test(s)) continue;
            const m = lang === 'fr' ? s.match(/\(offre ([^,]+), ([^,]+), consultée en [a-zé]+ \d{4}\)\.$/) : s.match(/\(([^,]+) ad, ([^,]+), consulted [A-Z][a-z]+ \d{4}\)\.$/);
            expect(m, `${lang} job-ad figure names its ad: ${s}`).toBeTruthy();
            const [, title, site] = m!;
            expect(c.jobAdSources.some((src: { name: string }) => src.name.includes(title) && src.name.includes(site)), `${title}, ${site} is in jobAdSources`).toBe(true);
          }
          for (const [p, s] of free) expect(s, p).not.toMatch(/\d/);
          if (c[lang].salary.items.length === 0) {
            expect(c[lang].salary.note).toContain(lang === 'fr' ? "Je n'ai pas trouvé de source publique fiable" : 'I have not found a reliable public source');
          }
        }
        for (const [p, s] of strings(c.titles, 'titles')) expect(s, p).not.toMatch(/\d/);
      });

      it('has a typical job ad built from real ads, with their links and dates', () => {
        expect(c.jobAdSources.length).toBeGreaterThanOrEqual(2);
        for (const s of c.jobAdSources) {
          expect(s.url).toMatch(/^https:\/\/[^\s]+$/);
          expect(s.consulted).toMatch(/^20\d\d-\d\d-\d\d$/);
          expect(Number.isNaN(Date.parse(s.consulted))).toBe(false);
        }
        for (const lang of ['fr', 'en'] as const) {
          const a = c[lang].jobAd;
          expect(a.missions.length).toBeGreaterThanOrEqual(5);
          expect(a.missions.length).toBeLessThanOrEqual(7);
          expect(a.profile.length).toBeGreaterThanOrEqual(4);
          expect(a.profile.length).toBeLessThanOrEqual(6);
        }
        // no academic post sold as the career or as the way in
        const fr = strings(c.fr, 'fr').map(([, s]) => s).join(' ');
        expect(fr).not.toMatch(/post-doctorat|postdoc|maître de conférences|chargé de recherche (au|à l')|concours/i);
      });

      it('follows French typography and voice', () => {
        for (const [p, s] of strings(c.fr, 'fr')) {
          expect(s, p).not.toMatch(/[ \u202f][:;?!»]/);
          expect(s, p).not.toMatch(/[^\u00a0][:;?!](\s|$)/);
          expect(s, p).not.toMatch(/«[^\u00a0]/);
          expect(s, p).not.toMatch(/[^\u00a0]»/);
          expect(s, p).not.toContain('·');
          expect(s, p).not.toMatch(/(^|[^\p{L}])nous([^\p{L}]|$)/iu);
          expect(s, p).not.toMatch(/\d [\d€]/);
        }
      });
    });
  }
});

describe('generated career pages', () => {
  const pages: Record<string, string> = existsSync(new URL('public/metiers/pages.json', root)) ? read('public/metiers/pages.json') : {};

  it('lists every content file in pages.json and writes its page', { timeout: 30_000 }, () => {
    for (const f of files) {
      const c = read(`content/careers/${f}`);
      expect(pages[c.id]).toBe(c.slug);
      const html = readFileSync(new URL(`public/metiers/${c.slug}.html`, root), 'utf8');
      expect(html).toContain(`<link rel="canonical" href="https://www.xn--laprs-thse-26ae.fr/metiers/${c.slug}">`);
      expect(html).toContain('"@type":"Occupation"');
      expect(html).toContain('https://www.xn--laprs-thse-26ae.fr/img/og.png');
    }
  });

  it('lists all published careers on /metiers and in the sitemap', () => {
    const index = readFileSync(new URL('public/metiers/index.html', root), 'utf8');
    for (const id of published) expect(index, id).toContain(`data-id="${id}"`);
    const sitemap = readFileSync(new URL('public/sitemap.xml', root), 'utf8');
    expect(sitemap).toContain('<loc>https://www.xn--laprs-thse-26ae.fr/metiers/</loc>');
    for (const slug of Object.values(pages)) expect(sitemap).toContain(`<loc>https://www.xn--laprs-thse-26ae.fr/metiers/${slug}</loc>`);
    // no page left behind for a career that left the catalogue
    const html = readdirSync(new URL('public/metiers/', root)).filter((f) => f.endsWith('.html') && f !== 'index.html');
    expect(html.sort()).toEqual(Object.values(pages).map((s) => `${s}.html`).sort());
    expect(index).toContain('id="f-q"');
    // every filter keeps its real list of options: the suggestions are read from it
    for (const id of ['f-level', 'f-sector', 'f-field']) expect(index).toMatch(new RegExp(`<label for="${id}">[\\s\\S]*?</label><select id="${id}" data-combo><option value=""`));
    expect(index).toMatch(/<script src="\/app\/combo\.js\?v=[0-9a-f]{8}"><\/script>/);
    // titles used in ads are searchable too ("Aussi appelé")
    expect(index).toContain('Data engineer');
    expect(index.match(/ data-t="/g)?.length).toBeGreaterThanOrEqual(199);
  });

  it('shows the typical job ad collapsed, with its note and sources', () => {
    for (const f of files) {
      const c = read(`content/careers/${f}`);
      const html = readFileSync(new URL(`public/metiers/${c.slug}.html`, root), 'utf8');
      expect(html).toContain('<details class="ad">');
      expect(html).toContain('<summary>Voir une fiche de poste type</summary>');
      expect(html).toContain('<summary>See a typical job ad</summary>');
      expect(html).toContain('Fiche de poste type, rédigée à partir de plusieurs offres réelles consultées en décembre 2026.');
      for (const s of c.jobAdSources) expect(html).toContain(`href="${s.url.replace(/&/g, '&amp;')}"`);
    }
  });

  it('links /metiers from every static page footer', () => {
    for (const p of ['public/methode.html', 'public/privacy.html', 'public/404.html']) {
      expect(readFileSync(new URL(p, root), 'utf8'), p).toContain('href="/metiers/"');
    }
  });
});

describe('degree and experience on the career pages', () => {
  const access = read('content/seed/career-access.json') as Record<string, { degree: string }>;
  const slugs = read('public/metiers/pages.json') as Record<string, string>;
  const html = (id: string) => readFileSync(new URL(`public/metiers/${slugs[id]}.html`, root), 'utf8');
  it('says on every page which degree and experience are asked for', () => {
    for (const id of published) expect(html(id).match(/<ul class="entry">/g)?.length, id).toBe(2);
    for (const [id, a] of Object.entries(access)) if (a.degree === 'phd') expect(html(id), id).toContain('doctorat exigé');
  });
  it("never speaks of a master's degree: the site serves PhD students, PhD graduates and postdocs", () => {
    for (const id of published) expect(html(id), id).not.toMatch(/\bmaster (?:ou|en|de)\b|\b(?:un|en|le|niveau) master\b|\bmaster['’]s\b/i);
  });
});

it('holds no broken character in the content', () => {
  const dirs = ['content/seed/', 'content/careers/', 'content/text/fr/', 'content/text/en/'];
  for (const d of dirs) for (const f of readdirSync(new URL(d, root))) if (f.endsWith('.json')) expect(readFileSync(new URL(d + f, root), 'utf8'), d + f).not.toContain('\ufffd');
});
