import { describe, expect, it } from 'vitest';
import { memoryDb } from '../../src/server/memory-db';
import { CAREER_ALIASES, content, careerById, careersList } from '../../src/server/handlers/content';
import { makeDeps } from '../../src/server/make-deps';
import { loadCountries, loadSeedContent } from '../helpers/content';
import type { Deps } from '../../src/server/handlers/deps';

function depsWith(unpublishedId?: string): Deps {
  const seed = loadSeedContent();
  if (unpublishedId) seed.careers.find((c) => c.id === unpublishedId)!.published = false;
  return { db: memoryDb(seed), ai: null, env: {} as Deps['env'], now: () => new Date() };
}
const get = (path: string) => new Request(`http://x${path}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const jbody = async (r: Response | Promise<Response>): Promise<any> => (await r).json();

describe('GET /api/content/:quiz', () => {
  it('returns the diagnostic quiz with its 18 questions, 208 published careers and countries', async () => {
    const res = await content(get('/api/content/diagnostic'), depsWith(), { quiz: 'diagnostic' });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
    const body = await jbody(res);
    expect(body.quiz.questions).toHaveLength(18);
    expect(body.careers).toHaveLength(208);
    expect(body.specialties.chemistry).toContain('orgchem');
    expect(body.countries).toEqual(loadCountries());
    expect(typeof body.careers[0].title).toBe('string');
    expect(typeof body.categories[0].label).toBe('string');
    expect(typeof body.profileTypes[0].name).toBe('string');
    expect(typeof body.quiz.title).toBe('string');
    expect('published' in body.careers[0]).toBe(false);
  });

  it('labels every career sector in the requested language', async () => {
    const d = depsWith();
    const fr = await jbody(content(get('/api/content/diagnostic?lang=fr'), d, { quiz: 'diagnostic' }));
    const ids = new Set(fr.sectors.map((x: { id: string }) => x.id));
    for (const c of fr.careers) expect(ids.has(c.sector)).toBe(true);
    expect(fr.sectors.find((x: { id: string }) => x.id === 'Academia').label).toBe('Monde académique');
  });

  it('serves French for lang=fr and English for lang=en', async () => {
    const d = depsWith();
    const en = await jbody(content(get('/api/content/diagnostic?lang=en'), d, { quiz: 'diagnostic' }));
    const fr = await jbody(content(get('/api/content/diagnostic?lang=fr'), d, { quiz: 'diagnostic' }));
    expect(fr.careers.length).toBe(en.careers.length);
    expect(fr.careers.some((c: { title: string }, i: number) => c.title !== en.careers[i].title)).toBe(true);
    expect(fr.quiz.questions[0].prompt).not.toBe(en.quiz.questions[0].prompt);
  });

  it('404s (uncached) for unknown and malformed quiz ids', async () => {
    for (const q of ['nope', '../x', 'a b', '', 'x'.repeat(200)]) {
      const res = await content(get('/api/content/x'), depsWith(), { quiz: q });
      expect(res.status).toBe(404);
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
    expect((await content(get('/api/content/x'), depsWith(), {})).status).toBe(404);
  });

  it('omits unpublished careers', async () => {
    const id = loadSeedContent().careers[0].id;
    const body = await jbody(content(get('/api/content/diagnostic'), depsWith(id), { quiz: 'diagnostic' }));
    expect(body.careers).toHaveLength(207);
    expect(body.careers.some((c: { id: string }) => c.id === id)).toBe(false);
  });
});

describe('content completeness', () => {
  it('carries category sub/icon/colors and question copy', async () => {
    const body = await jbody(content(get('/api/content/diagnostic'), depsWith(), { quiz: 'diagnostic' }));
    for (const k of body.categories) {
      expect(typeof k.sub).toBe('string');
      expect(k.icon_svg).toContain('<');
      expect(Object.keys(k.colors).sort()).toEqual(['bg', 'light', 'mid', 'text']);
    }
    const qs = body.quiz.questions;
    for (const q of qs) {
      expect(typeof q.prompt).toBe('string');
      expect(q.prompt.length).toBeGreaterThan(0);
      expect(Number.isInteger(q.step)).toBe(true);
    }
    expect(qs.map((q: { step: number }) => q.step)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 11, 11, 11, 11, 12]);
    expect(qs[0].prompt).toBe('Où vous trouvez-vous actuellement\u00a0?'); // French is the default
    expect(qs[9].title).toBe(qs[10].title);
    expect(qs[9].prompt).not.toBe(qs[10].prompt);
    // timeline is the optional question added after edu; the three multi questions are capped at 3
    expect(qs[2]).toMatchObject({ id: 'timeline', type: 'single', required: false });
    expect(qs[4]).toMatchObject({ id: 'know', type: 'multi', required: false, max: 15 });
    expect(qs.filter((q: { max?: number }) => q.max === 3).map((q: { id: string }) => q.id)).toEqual(['goals', 'cats', 'values']);
  });

  it.each(['en', 'fr'])('has no unresolved I18n objects (lang=%s)', async (lang) => {
    const body = await jbody(content(get(`/api/content/diagnostic?lang=${lang}`), depsWith(), { quiz: 'diagnostic' }));
    const walk = (v: unknown, path: string) => {
      if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
      else if (v && typeof v === 'object') {
        expect('en' in v, `unresolved I18n at ${path}`).toBe(false);
        for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
      }
    };
    walk(body, '$');
  });
});

describe('GET /api/careers', () => {
  it('503s uncached when content is unavailable', async () => {
    const d = depsWith();
    d.db = { ...d.db, loadContent: async () => null };
    const res = await careersList(get('/api/careers'), d, {});
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('lists published careers as {id,title,sector,description}', async () => {
    const id = loadSeedContent().careers[0].id;
    const res = await careersList(get('/api/careers'), depsWith(id), {});
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
    const list = await jbody(res);
    expect(list).toHaveLength(207);
    expect(Object.keys(list[0]).sort()).toEqual(['description', 'id', 'sector', 'title']);
    expect(list.some((c: { id: string }) => c.id === id)).toBe(false);
  });
});

describe('GET /api/careers/:id', () => {
  it('returns one career', async () => {
    const id = loadSeedContent().careers[0].id;
    const res = await careerById(get(`/api/careers/${id}`), depsWith(), { id });
    expect(res.status).toBe(200);
    const body = await jbody(res);
    expect(body.id).toBe(id);
    expect(typeof body.title).toBe('string');
    expect('published' in body).toBe(false);
    expect(Array.isArray(body.fields)).toBe(true);
  });

  it('resolves the id of a retired career to the closest career of the catalogue', async () => {
    const res = await careerById(get('/api/careers/x'), depsWith(), { id: 'science-writer' });
    expect(res.status).toBe(200);
    expect((await jbody(res)).id).toBe('medical-writer');
  });

  it('only aliases retired ids to published careers', () => {
    const careers = loadSeedContent().careers;
    for (const [from, to] of Object.entries(CAREER_ALIASES)) {
      expect(careers.find((c) => c.id === from)?.published, from).toBe(false);
      expect(careers.find((c) => c.id === to)?.published, to).toBe(true);
    }
  });

  it('404s for unpublished, unknown and malformed ids', async () => {
    const id = loadSeedContent().careers[0].id;
    for (const [d, p] of [[depsWith(id), id], [depsWith(), 'nope'], [depsWith(), '../../etc'], [depsWith(), '']] as const) {
      const res = await careerById(get('/api/careers/x'), d, { id: p });
      expect(res.status).toBe(404);
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
  });
});

describe('makeDeps', () => {
  it('builds deps from env, ai null', () => {
    const d = makeDeps({ SUPABASE_URL: 'http://localhost:1', SUPABASE_SERVICE_ROLE_KEY: 'k', RATE_LIMIT_SALT: 's' });
    expect(d.ai).toBeNull();
    expect(d.now()).toBeInstanceOf(Date);
  });
  it('names missing variables without leaking values', () => {
    expect(() => makeDeps({ SUPABASE_URL: 'http://secret-host' })).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(() => makeDeps({ SUPABASE_URL: 'http://secret-host' })).not.toThrow(/secret-host/);
  });
});
