import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { toolsData, dictionaryPage } from '../scripts/build-tools.mjs';

// The two CV tools of the results page (transferable skills, academia → industry dictionary) and the static /dictionnaire
// page. Content: content/seed/{skills,dictionary}.json (ids, weights, tags) and content/text/{fr,en}/… (the words).

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const skillsMap = read('content/seed/skills.json');
const dictMap = read('content/seed/dictionary.json');
const text = {
  fr: { skills: read('content/text/fr/skills.json'), dict: read('content/text/fr/dictionary.json') },
  en: { skills: read('content/text/en/skills.json'), dict: read('content/text/en/dictionary.json') },
};
const options = read('content/seed/options.json');
const sectors: { id: string }[] = read('content/seed/sectors.json');
const categories: { id: string }[] = read('content/seed/categories.json');

/** Every string under a value, with its path. */
function strings(v: unknown, path: string, out: [string, string][] = []): [string, string][] {
  if (typeof v === 'string') out.push([path, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strings(x, `${path}.${k}`, out);
  return out;
}
/** Same keys, same list lengths in both languages. */
function shape(v: unknown): unknown {
  if (typeof v === 'string') return 's';
  if (Array.isArray(v)) return v.map(shape);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]));
  return v;
}

// ── browser code of public/index.html, pulled out by name (same approach as app-page.test.ts) ──
const page = readFileSync('public/index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)![1];
function fnSource(src: string, name: string): string {
  const lines = src.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`function ${name}(`));
  if (start < 0) throw new Error(`function ${name} not found`);
  const end = lines.findIndex((l, i) => i > start && l === '}');
  return lines.slice(start, end + 1).join('\n');
}
const ctx = vm.createContext({});
vm.runInContext(['pickSkills', 'skillsText', 'dictMine'].map((n) => fnSource(page, n)).join('\n'), ctx);
type Skill = { id: string; name: string; proof: string; cv: string; keywords: string[]; useful: string[] };
type Group = { id: string; label: string; items: Skill[] };
type Profile = {
  edu: string | null; field: string | null; cats: string[]; goals: string[]; values: string[];
  workstyle: string | null; risk: string | null; careers: { title: string; sector: string; cats: string[] }[];
};
const pickSkills = (p: Profile, lang: 'fr' | 'en' = 'fr'): Group[] => vm.runInContext('pickSkills', ctx)(p, skillsMap, text[lang].skills);
const skillsText = (g: Group[], L: Record<string, string>): string => vm.runInContext('skillsText', ctx)(g, L);
const dictMine = (item: unknown, p: Profile): boolean => vm.runInContext('dictMine', ctx)(item, p);
const ids = (g: Group[]) => g.flatMap((x) => x.items.map((s) => s.id));

const lifeSciPhd: Profile = {
  edu: 'pg', field: 'life_sci', cats: ['bench', 'design', 'data'], goals: ['rd'], values: ['intellectual', 'building'],
  workstyle: 'small_team', risk: 'moderate',
  careers: [
    { title: 'Chargé(e) de recherche', sector: 'pharma-rd', cats: ['bench', 'design'] },
    { title: 'Ingénieur(e) R&D diagnostic in vitro', sector: 'diagnostics-cosmetics-agrifood', cats: ['bench'] },
    { title: 'Biostatisticien(ne)', sector: 'data-ai', cats: ['data'] },
  ],
};
const socialMaster: Profile = {
  edu: 'ms', field: 'social', cats: ['communication', 'synthesis', 'partnerships'], goals: ['policy', 'scicomm'],
  values: ['impact', 'teaching'], workstyle: 'stakeholders', risk: 'moderate',
  careers: [
    { title: 'Chargé(e) de communication scientifique', sector: 'clinical', cats: ['communication'] },
    { title: "Chargé(e) d'affaires innovation", sector: 'innovation-ip-funding', cats: ['partnerships', 'synthesis'] },
  ],
};
const fromLink: Profile = {
  edu: null, field: null, cats: ['data'], goals: [], values: [], workstyle: null, risk: null,
  careers: [{ title: 'Data scientist', sector: 'data-ai', cats: ['data'] }],
};

describe('CV tools content', () => {
  it('gives every skill and every dictionary entry its text in both languages, nothing more', () => {
    for (const l of ['fr', 'en'] as const) {
      expect(Object.keys(text[l].skills.skills).sort()).toEqual(skillsMap.skills.map((s: { id: string }) => s.id).sort());
      expect(Object.keys(text[l].skills.groups)).toEqual(skillsMap.groups);
      expect(Object.keys(text[l].dict.entries).sort()).toEqual(dictMap.entries.map((e: { id: string }) => e.id).sort());
      expect(Object.keys(text[l].dict.examples).sort()).toEqual(dictMap.examples.map((e: { id: string }) => e.id).sort());
      expect(Object.keys(text[l].dict.categories)).toEqual(dictMap.categories);
      expect(Object.keys(text[l].skills.work).sort()).toEqual(['master', 'phd', 'postdoc', 'unknown']);
    }
    expect(shape(text.en.skills)).toEqual(shape(text.fr.skills));
    expect(shape(text.en.dict)).toEqual(shape(text.fr.dict));
  });

  it('maps only to real quiz options, sectors and categories', () => {
    const known: Record<string, Set<string>> = {
      cats: new Set(categories.map((c) => c.id)),
      goals: new Set(options.goals.map((o: { id: string }) => o.id)),
      values: new Set(options.values.map((o: { id: string }) => o.id)),
      workstyle: new Set(options.workstyle.map((o: { id: string }) => o.id)),
      risk: new Set(options.risk.map((o: { id: string }) => o.id)),
      fields: new Set(options.field.map((o: { id: string }) => o.id)),
      sectors: new Set(sectors.map((s) => s.id)),
      edu: new Set(options.edu.map((o: { id: string }) => o.id)),
    };
    for (const s of skillsMap.skills) {
      expect(skillsMap.groups, s.id).toContain(s.group);
      if (s.field) expect(known.fields.has(s.field), s.id).toBe(true);
      for (const [k, w] of Object.entries(s.w ?? {})) for (const id of Object.keys(w as object)) expect(known[k]?.has(id), `${s.id} ${k}.${id}`).toBe(true);
    }
    // one expertise skill per field
    for (const f of known.fields) expect(skillsMap.skills.filter((s: { field?: string }) => s.field === f), f).toHaveLength(1);
    for (const e of [...dictMap.entries, ...dictMap.examples]) {
      if (e.cat) expect(dictMap.categories, e.id).toContain(e.cat);
      for (const [k, list] of Object.entries(e.tags)) for (const id of list as string[]) expect(known[k === 'workstyle' ? 'workstyle' : k]?.has(id), `${e.id} ${k}.${id}`).toBe(true);
    }
  });

  it('tells the reader to remove the entries marked avoid', () => {
    for (const e of dictMap.entries.filter((x: { avoid?: boolean }) => x.avoid)) {
      expect(text.fr.dict.entries[e.id].industry).toBe('À retirer');
      expect(text.en.dict.entries[e.id].industry).toBe('Remove');
    }
  });

  it('holds no figure: numbers are left to the reader as [placeholders]', () => {
    for (const l of ['fr', 'en'] as const) for (const [p, s] of strings({ ...text[l].skills, ...text[l].dict }, l)) expect(s, p).not.toMatch(/\d/);
  });

  it('only uses the {work} placeholder, and reads well with every variant', () => {
    for (const l of ['fr', 'en'] as const) {
      for (const [p, s] of strings(text[l], l)) expect(s.replace(/\{work\}/g, ''), p).not.toMatch(/[{}]/);
      for (const v of Object.values(text[l].skills.work) as string[]) {
        for (const [p, s] of strings(text[l].skills.skills, l)) expect(s.split('{work}').join(v), p).not.toMatch(/\s{2}|\s[.,]/);
      }
    }
  });

  it('follows French typography and voice', () => {
    for (const [p, s] of strings({ skills: text.fr.skills, dict: text.fr.dict }, 'fr')) {
      expect(s, p).not.toMatch(/[ \u202f][:;?!»]/);
      expect(s, p).not.toMatch(/[^\u00a0][:;?!](\s|$)/);
      expect(s, p).not.toMatch(/«[^\u00a0]/);
      expect(s, p).not.toMatch(/[^\u00a0]»/);
      expect(s, p).not.toContain('·');
      expect(s, p).not.toMatch(/(^|[^\p{L}])(nous|nos|notre)([^\p{L}]|$)/iu);
      expect(s, p).not.toMatch(/\(e\)|\.e\b/);
    }
    for (const [p, s] of strings({ skills: text.en.skills, dict: text.en.dict }, 'en')) expect(s, p).not.toMatch(/\b(we|our|ours|us)\b/i);
  });

  it('points to no academic career', () => {
    const all = strings({ fr: text.fr, en: text.en }, '$').map(([, s]) => s).join(' ');
    expect(all).not.toMatch(/maître de conférences|professeur des universités|concours de recrutement|tenure|faculty position|academic job/i);
  });
});

describe('pickSkills (results page)', () => {
  it('gives a life sciences PhD and a social science master different, relevant skills', () => {
    const a = pickSkills(lifeSciPhd);
    const b = pickSkills(socialMaster);
    const sa = ids(a), sb = ids(b);
    expect(sa).toContain('exp-life_sci');
    expect(sa).toContain('conception-etudes');
    expect(sa).toContain('analyse-donnees');
    expect(sa).not.toContain('exp-social');
    expect(sb).toContain('exp-social');
    expect(sb).toContain('vulgarisation');
    expect(sb).toContain('veille');
    expect(sb).toContain('parties-prenantes');
    expect(sb).not.toContain('exp-life_sci');
    // a master's student is never credited with supervision, budgets or grant writing
    for (const id of ['encadrement', 'budget', 'argumentation']) expect(sb).not.toContain(id);
    const diff = sa.filter((x) => !sb.includes(x)).length;
    expect(diff).toBeGreaterThanOrEqual(4);
  });

  it('speaks of the thesis to a PhD and of the research dissertation to a master', () => {
    const proof = (g: Group[], id: string) => g.flatMap((x) => x.items).find((s) => s.id === id)?.proof ?? '';
    expect(proof(pickSkills(lifeSciPhd), 'conduite-projet')).toContain('votre thèse');
    expect(proof(pickSkills(socialMaster), 'conduite-projet')).toContain('votre mémoire de recherche');
    expect(proof(pickSkills({ ...lifeSciPhd, edu: 'pd' }), 'conduite-projet')).toContain('vos projets de recherche');
    expect(proof(pickSkills(lifeSciPhd, 'en'), 'conduite-projet')).toContain('your PhD');
  });

  it('ties skills to the top careers they serve', () => {
    const items = pickSkills(lifeSciPhd).flatMap((x) => x.items);
    expect(items.find((s) => s.id === 'conception-etudes')?.useful).toContain('Chargé(e) de recherche');
    for (const s of items) expect(s.useful.length).toBeLessThanOrEqual(2);
    expect(items.find((s) => s.id === 'exp-life_sci')?.useful).toEqual([]);
  });

  it('works from a private link (answers unknown): generic expertise, no skill that needs a known education stage', () => {
    const s = ids(pickSkills(fromLink));
    expect(s).toContain('exp-generic');
    for (const id of ['encadrement', 'budget', 'argumentation']) expect(s).not.toContain(id);
    expect(pickSkills(fromLink).flatMap((x) => x.items).find((x) => x.id === 'conduite-projet')?.proof).toContain('vos travaux de recherche');
  });

  it('returns twelve distinct skills, at most three per group, in group order, for every fixture answer set', () => {
    const sets = read('tests/fixtures/answer-sets.json') as Record<string, unknown>[];
    for (const set of sets) {
      const p = { ...(set as unknown as Profile), careers: [] };
      for (const lang of ['fr', 'en'] as const) {
        const g = pickSkills(p, lang);
        const all = ids(g);
        expect(all, String(set.id)).toHaveLength(skillsMap.pick.total);
        expect(new Set(all).size).toBe(all.length);
        for (const x of g) expect(x.items.length).toBeLessThanOrEqual(skillsMap.pick.perGroup);
        expect(g.map((x) => x.id)).toEqual(skillsMap.groups.filter((id: string) => g.some((x) => x.id === id)));
        for (const s of g.flatMap((x) => x.items)) expect(s.proof).not.toContain('{work}');
      }
      expect(pickSkills(p)).toEqual(pickSkills(p)); // deterministic
    }
  });

  it('copies as plain text with the CV line and keywords of every skill', () => {
    const g = pickSkills(lifeSciPhd);
    const out = skillsText(g, { head: 'Mes compétences transférables', cv: 'Sur votre CV\u00a0:', kw: 'Mots-clés\u00a0:' });
    expect(out.startsWith('Mes compétences transférables\n')).toBe(true);
    for (const x of g) {
      expect(out).toContain(x.label.toUpperCase());
      for (const s of x.items) {
        expect(out).toContain(`- ${s.name}`);
        expect(out).toContain(`Sur votre CV\u00a0: ${s.cv}`);
      }
    }
    expect(out).not.toMatch(/<[a-z]/);
  });
});

describe('dictMine (dictionary highlights)', () => {
  const entry = (id: string) => dictMap.entries.find((e: { id: string }) => e.id === id);
  it('highlights terms of the reader field, categories and top-career sectors', () => {
    expect(dictMine(entry('entretiens'), socialMaster)).toBe(true);
    expect(dictMine(entry('entretiens'), lifeSciPhd)).toBe(false);
    expect(dictMine(entry('protocole'), lifeSciPhd)).toBe(true);
    expect(dictMine(entry('valorisation'), socialMaster)).toBe(true); // a top career in technology transfer
    expect(dictMine({ tags: {} }, lifeSciPhd)).toBe(false);
  });
  it('never highlights a master-only term for a doctor, and the reverse', () => {
    expect(dictMine(entry('stage-m2'), socialMaster)).toBe(true);
    expect(dictMine(entry('stage-m2'), lifeSciPhd)).toBe(false);
    expect(dictMine(entry('doctorat'), lifeSciPhd)).toBe(true);
    for (const id of ['doctorat', 'mission-doctorale', 'ater-vacations', 'td', 'encadrement']) expect(dictMine(entry(id), socialMaster), id).toBe(false);
  });
  it('highlights the core CV terms for everyone, and only unrestricted ones when the answers are unknown', () => {
    expect(dictMine(entry('cv-long'), socialMaster)).toBe(true);
    expect(dictMine(entry('cv-long'), fromLink)).toBe(true);
    expect(dictMine(entry('doctorat'), fromLink)).toBe(false);
    expect(dictMine(entry('scripts'), fromLink)).toBe(true);
  });
});

describe('generated files', () => {
  it('ships outils.json and dictionnaire.html exactly as scripts/build-tools.mjs builds them', () => {
    const data = toolsData();
    expect(read('public/outils/outils.json')).toEqual(data);
    expect(readFileSync('public/dictionnaire.html', 'utf8')).toBe(dictionaryPage(data));
  });

  it('makes /dictionnaire an indexable French page with every term in both languages', () => {
    const html = readFileSync('public/dictionnaire.html', 'utf8');
    expect(html).toMatch(/^<html lang="fr">$/m);
    expect(html).toContain('<link rel="canonical" href="https://apres-these.pages.dev/dictionnaire">');
    expect(html).toContain('"@type":"DefinedTermSet"');
    expect(html).not.toContain('noindex');
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    for (const l of ['fr', 'en'] as const) for (const e of Object.values(text[l].dict.entries) as { academic: string }[]) expect(html).toContain(esc(e.academic));
    expect(html).toContain('<div id="fr" lang="fr">');
    expect(html).toContain('<div id="en" lang="en">');
    expect(readFileSync('public/sitemap.xml', 'utf8')).toContain('<loc>https://apres-these.pages.dev/dictionnaire</loc>');
  });

  it('links « Dictionnaire CV » from every footer', () => {
    for (const p of ['public/methode.html', 'public/privacy.html', 'public/404.html', 'public/metiers/index.html', 'public/dictionnaire.html']) {
      expect(readFileSync(p, 'utf8'), p).toContain('href="/dictionnaire"');
    }
    expect(fnSource(page, 'footerHTML')).toContain('href="/dictionnaire"');
  });
});
