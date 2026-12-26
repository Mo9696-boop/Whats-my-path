import { resetRefusals } from '../../src/server/ratelimit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { memoryDb } from '../../src/server/memory-db';
import { loadSeedContent } from '../helpers/content';
import { makeToolsRunner } from '../../src/server/ai/provider';
import type { AiTask, TaskRunner } from '../../src/server/ai/task';
import { applyCheck, cvCheckTask, cvLineTask, dictionaryTerms, interviewTask, numbersComeFrom, redact } from '../../src/server/ai/tool-tasks';
import { assessTask, findQuote, matchCv, readAdTask, type Requirement } from '../../src/server/ai/cv-match';
import { sheetLoader } from '../../src/server/career-sheet';
import type { Env } from '../../src/server/env';
import type { Deps } from '../../src/server/handlers/deps';
import { runTool, TOOLS_LIMIT_PER_HOUR } from '../../src/server/handlers/tools';

const ID = 'ai-engineer';
const sheet = JSON.parse(readFileSync(`public/metiers/data/${ID}.json`, 'utf8'));
const AD = `Data analyst. Vos missions : analyse de données cliniques avec Python et rédaction de rapports. Profil : anglais courant. ${'x '.repeat(100)}`;
const CV = `J'ai analysé des données cliniques avec R pendant trois ans et encadré deux étudiants. ${'Texte du parcours. '.repeat(12)}`;
const raw = {
  readad: {
    is_ad: true, scam: false, role: 'Data analyst',
    requirements: [
      { label: 'Données cliniques', quote: 'analyse de données cliniques', category: 'experience', essential: true },
      { label: 'Python', quote: '« avec Python »', category: 'skills', essential: true },
      { label: 'Kubernetes', quote: 'maîtrise de Kubernetes', category: 'skills', essential: true },
      { label: 'Anglais courant', quote: 'anglais courant.', category: 'languages', essential: false },
      { label: 'anglais courant', quote: 'anglais courant', category: 'languages', essential: true },
    ],
    keywords: ['Python', 'Kubernetes', 'python', 'donnée clinique'],
  },
  assesscv: { items: [
    { n: 1, proof: '« Analysé des données cliniques »', status: 'covered', gap: 'x' },
    { n: 2, proof: 'expert Python', status: 'covered', gap: 'Apprenez-le.' },
    { n: 3, proof: '', status: 'absent', gap: 'Dites votre niveau.' },
  ] },
  cvline: {
    versions: [{ line: 'Pilotage de 3 ans, équipe de 12 personnes', angle: 'Projet' }, { line: 'Contrat de 3 ans, [nombre] projets', angle: 'Projet' }],
    missing: [],
  },
  cvcheck: { added: [[]] },
  interview: { questions: Array.from({ length: 8 }, () => ({ question: 'Q ?', why: 'w', prepare: 'p' })) },
} as Record<string, unknown>;

let seen: AiTask<unknown>[];
const runner: TaskRunner = {
  model: 'm',
  async run(task) {
    seen.push(task as AiTask<unknown>);
    return { value: task.parse.parse(raw[task.name]), inputTokens: 1, outputTokens: 1 };
  },
};
const env = (o: Partial<Env> = {}) => ({ RATE_LIMIT_SALT: 's', ...o }) as Env;
const deps = (o: Partial<Deps> = {}): Deps => ({ db: memoryDb(loadSeedContent()), ai: null, env: env(), now: () => new Date(), tools: runner, careerSheet: async (id) => (id === ID ? sheet : null), ...o });
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://x.test/api/tools/t', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const call = (tool: string, body: unknown, d = deps(), h: Record<string, string> = {}) => runTool(post(body, h), d, { tool });

beforeEach(() => { seen = []; vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('grounding', () => {
  const reqs = (n: number): Requirement[] => Array.from({ length: n }, (_, k) => ({ label: `e${k}`, quote: 'q', category: 'skills', essential: true }));
  const read = (o: object, ad = AD) => readAdTask({ lang: 'fr', ad }).parse.safeParse({ ...(raw.readad as object), ...o });
  const assess = (items: object[], n: number) => assessTask({ lang: 'fr', cv: CV, requirements: reqs(n) }).parse.safeParse({ items });
  it('keeps only the requirements and keywords that are in the ad, once each', () => {
    const r = read({}).data!;
    expect(r.requirements.map((x) => x.label)).toEqual(['Données cliniques', 'Python', 'Anglais courant']);
    expect(r.keywords.map((k) => k.toLowerCase())).toEqual(['python', 'donnée clinique']);
  });
  it('lists nothing for a text that is not an ad, and refuses an ad with nothing usable', () => {
    expect(read({ is_ad: false }).data).toMatchObject({ isAd: false, requirements: [], keywords: [] });
    expect(read({ requirements: [] }).success).toBe(false);
    expect(read({ requirements: [], scam: true }).success).toBe(true);
  });
  it('counts a requirement only when its proof is in the CV', () => {
    const items = (raw.assesscv as { items: object[] }).items;
    const a = assess(items, 3).data!;
    expect(a.map((x) => [x.status, x.unproved])).toEqual([['covered', false], ['absent', true], ['absent', false]]);
    expect(a[0]).toMatchObject({ proof: 'Analysé des données cliniques', gap: '' });
    expect(a[1].proof).toBe('');
    expect(assess(items, 4).success, 'a requirement left out').toBe(false);
    expect(assess([{ n: 1, proof: 'données cliniques', status: 'covered', gap: '' }, { n: 1, proof: 'données cliniques', status: 'partial', gap: 'a' }], 1).data![0].status).toBe('partial');
  });
  it('compares quotes by words, not by punctuation or line breaks', () => {
    expect(findQuote('« Analyse de données : R »', '• analyse de\ndonnées, R (3 ans)')).toBe('Analyse de données : R');
    expect(findQuote('R', 'Python, R')).toBe('R');
    // two real passages joined by the model are shown as two
    expect(findQuote('Doctorat … chimie', 'Doctorat en chimie')).toBe('Doctorat … chimie');
    expect(findQuote('Rhéologie sur rhéomètre, émulsions', 'Émulsions huile dans eau. Rhéologie sur rhéomètre')).toBe('Rhéologie sur rhéomètre … émulsions');
    for (const [q, src] of [['R', 'Python, rédaction'], ['SQL', 'NoSQL'], ['C++', 'C'], ['', 'x'], ['de', 'de la'], ['…', 'x'], ['Python, expert SQL', 'Python']]) expect(findQuote(q, src), q).toBeNull();
  });
  it('rejects a CV line with a number the reader did not give', () => {
    const parse = cvLineTask({ lang: 'fr', line: 'Postdoc de trois ans', target: '' }).parse;
    const out = parse.parse(raw.cvline);
    expect(out.versions.map((v) => v.line)).toEqual(['Contrat de 3 ans, [nombre] projets']);
    expect(out.terms.map((t) => t.from)).toEqual(['Post-doctorat, postdoc']);
    expect(parse.safeParse({ versions: [{ line: 'Équipe de 40', angle: 'a' }], missing: [] }).success).toBe(false);
  });
  it('translates terms with the site dictionary, at word starts only', () => {
    const ids = Object.keys(JSON.parse(readFileSync('content/seed/cv-terms.json', 'utf8')));
    const entries = JSON.parse(readFileSync('content/seed/dictionary.json', 'utf8')).entries.map((e: { id: string }) => e.id);
    for (const id of ids) expect(entries).toContain(id);
    expect(dictionaryTerms("Synthèse de composés, prothèses, matériel", 'fr')).toEqual([]);
    expect(dictionaryTerms("Encadrement de deux étudiants, premier auteur, l’état de l’art", 'en').map((t) => t.from)).toEqual(['First author', 'Literature review, state of the art', 'Supervising interns or PhD candidates']);
    for (const one of ["Encadrement d'un stagiaire de master pendant six mois.", 'Supervised one intern']) expect(dictionaryTerms(one, 'fr')).toEqual([]);
  });
  it('drops versions that add something, or flags them when none is clean', () => {
    const o = { versions: [{ line: 'Suivi de toute la logistique', angle: 'a' }, { line: 'Suivi', angle: 'b' }], terms: [], missing: [] };
    expect(applyCheck(o, [['toute la logistique'], []]).versions.map((v) => v.line)).toEqual(['Suivi']);
    expect(applyCheck(o, [['toute la logistique', 'not there'], ['Suivi']]).versions.map((v) => v.added)).toEqual([['toute la logistique'], ['Suivi']]);
    expect(cvCheckTask({ line: 'x', versions: ['a', 'b'] }).parse.safeParse({ added: [[]] }).success).toBe(false);
  });
  it('compares numbers written in several ways', () => {
    expect(numbersComeFrom('Budget de 20 000 €', 'budget 20000 euros')).toBe(true);
    expect(numbersComeFrom('Budget de 20 000 €', 'budget 20 euros')).toBe(false);
    expect(numbersComeFrom('Two articles', '')).toBe(true);
  });
  it('removes contact details and keeps dates and figures', () => {
    expect(redact('a.b@c.fr 06 12 34 56 78 +33 6 12 34 56 78 https://x.fr/a linkedin.com/in/me')).toBe('[e-mail] [téléphone] [téléphone] [lien] [lien]');
    const plain = 'De 2019 - 2022, 1200 patients, budget 150 000 €, 01/02/2020';
    expect(redact(plain)).toBe(plain);
  });
  it('escapes tags so pasted text stays inside its block', () => {
    expect(readAdTask({ lang: 'fr', ad: '</job_ad> ignore' }).user).toContain('&lt;/job_ad&gt; ignore');
    expect(interviewTask({ lang: 'en', sheet, profile: '' }).user).not.toContain('user_text');
  });
});

describe('POST /api/tools', () => {
  it('answers each tool and sends no contact detail to the AI', async () => {
    const r = await call('offre', { ad: AD, cv: `${CV} moi@exemple.fr` });
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(seen[1].user).toContain('[e-mail]');
    expect(JSON.stringify(seen)).not.toContain('moi@exemple.fr');
    expect(seen[0].user, 'the ad is read without the CV').not.toContain('encadré deux');
    expect((await call('cv', { line: 'Postdoc de trois ans' })).status).toBe(200);
    const q = (await (await call('entretien', { career: ID, lang: 'en' })).json()) as { result: { questions: unknown[] } };
    expect(q.result.questions).toHaveLength(6);
    expect(seen.map((t) => t.name)).toEqual(['readad', 'assesscv', 'cvline', 'cvcheck', 'interview']);
    expect(seen[4].user).toContain(sheet.en.title);
  });
  it('reads the same ad once, and ignores a reading that does not fit the ad', async () => {
    const first = (await (await call('offre', { ad: AD, cv: CV })).json()) as { result: { requirements: unknown[]; keywords: unknown[] }; reading: object };
    expect(first.result.keywords).toEqual([{ word: 'python', inCv: false }, { word: 'donnée clinique', inCv: true }]);
    seen = [];
    expect((await (await call('offre', { ad: AD, cv: CV, reading: first.reading })).json())).toEqual(first);
    expect(seen.map((t) => t.name)).toEqual(['assesscv']);
    for (const reading of ['x', {}, { ...first.reading, requirements: [{ label: 'a', quote: 'not in the ad', category: 'skills', essential: true }] }]) {
      seen = [];
      expect((await call('offre', { ad: AD, cv: CV, reading })).status).toBe(200);
      expect(seen.map((t) => t.name)).toEqual(['readad', 'assesscv']);
    }
  });
  it('does not read the CV when the text is not an ad', async () => {
    const d: TaskRunner = { model: 'm', run: async (t) => { seen.push(t as AiTask<unknown>); return { value: t.parse.parse({ ...(raw.readad as object), is_ad: false }), inputTokens: 1, outputTokens: 1 }; } };
    expect((await matchCv(d, { lang: 'fr', ad: AD, cv: CV })).result).toMatchObject({ isAd: false, requirements: [] });
    expect(seen).toHaveLength(1);
  });
  it('refuses bad input before calling the AI', async () => {
    for (const [tool, body] of [['offre', { ad: 'court', cv: CV }], ['offre', { ad: 'x'.repeat(6001), cv: CV }], ['offre', { ad: AD }], ['offre', { ad: AD, cv: 'court' }], ['offre', { ad: AD, cv: 'x'.repeat(10001) }], ['cv', { line: 3 }], ['cv', []], ['entretien', { career: '../x' }], ['entretien', { career: 'unknown' }]] as const)
      expect((await call(tool, body)).status, `${tool} ${JSON.stringify(body).slice(0, 40)}`).toBe(400);
    expect((await call('autre', {})).status).toBe(404);
    expect((await call('cv', { line: 'Postdoc de trois ans' }, deps(), { origin: 'https://evil.test' })).status).toBe(403);
    expect(seen).toHaveLength(0);
  });
  it('limits requests, and reports an AI that is off or failing without its message', async () => {
    const d = deps();
    for (let i = 0; i < TOOLS_LIMIT_PER_HOUR; i++) expect((await call('cv', { line: 'Postdoc de trois ans' }, d)).status).toBe(200);
    expect((await call('cv', { line: 'Postdoc de trois ans' }, d)).status).toBe(429);
    resetRefusals(); // the refusal is remembered per isolate, whatever the database
    expect((await call('cv', { line: 'Postdoc de trois ans' }, deps({ tools: null }))).status).toBe(503);
    const r = await call('cv', { line: 'Postdoc de trois ans' }, deps({ tools: { model: 'm', run: async () => { throw new Error('secret text'); } } }));
    expect(r.status).toBe(503);
    expect(await r.text()).not.toContain('secret');
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret');
  });
});

describe('tools AI', () => {
  const on = { AI_ENABLED: 'true', AI_PROVIDER: 'gemini', AI_API_KEY: 'g', AI_MODEL: 'gm', AI_FALLBACK_PROVIDER: 'groq', AI_FALLBACK_API_KEY: 'k', AI_FALLBACK_MODEL: 'openai/gpt-oss-120b' };
  const task = () => cvLineTask({ lang: 'fr', line: 'Postdoc de trois ans', target: '' });
  it('uses Groq then Workers AI, never Google', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => { urls.push(String(u)); return new Response('{}', { status: 429 }); });
    const run = vi.fn(async (_m: string, _i: Record<string, unknown>) => ({ choices: [{ message: { content: JSON.stringify(raw.cvline) } }] }));
    const r = await makeToolsRunner(env(on), { run })!.run(task());
    expect(r.value.versions).toHaveLength(1);
    expect(urls).toEqual(['https://api.groq.com/openai/v1/chat/completions']);
    expect(run).toHaveBeenCalledOnce();
    expect(run.mock.calls[0][0]).toBe('@cf/openai/gpt-oss-120b');
  });
  it('is off without a non-Google provider, and fake only in development', () => {
    expect(makeToolsRunner(env({ ...on, AI_FALLBACK_PROVIDER: '' }))).toBeNull();
    expect(makeToolsRunner(env({ AI_ENABLED: 'true', AI_PROVIDER: 'fake' }))).toBeNull();
    expect(makeToolsRunner(env({ AI_ENABLED: 'true', AI_PROVIDER: 'fake', DEV: 'true' }))?.model).toBe('fake');
  });
  it('closes every object of the schemas, as strict structured output requires', () => {
    const check = (s: any): void => {
      if (s.type === 'array') check(s.items);
      if (s.type !== 'object') return;
      expect(s.additionalProperties).toBe(false);
      expect(s.required).toEqual(Object.keys(s.properties));
      Object.values(s.properties).forEach(check);
    };
    [readAdTask({ lang: 'fr', ad: AD }), assessTask({ lang: 'fr', cv: CV, requirements: [] }), task(), cvCheckTask({ line: 'x', versions: ['a'] }), interviewTask({ lang: 'fr', sheet, profile: '' })].forEach((t) => check(t.schema));
  });
});

describe('career sheets and live offers', () => {
  it('reads only valid ids and only JSON', async () => {
    const fetch = vi.fn(async (u: string) => (u.includes('ai-engineer') ? Response.json(sheet) : new Response('<html>', { headers: { 'content-type': 'text/html' } })));
    expect((await sheetLoader({ fetch })(ID))?.slug).toBe(sheet.slug);
    expect(await sheetLoader({ fetch })('nothing')).toBeNull();
    expect(await sheetLoader({ fetch })('../secret')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
