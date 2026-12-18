import { describe, expect, it } from 'vitest';
import { memoryDb } from '../../src/server/memory-db';
import { content, careerById, careersList } from '../../src/server/handlers/content';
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
  it('returns the diagnostic quiz with 9 questions, 50 careers and countries', async () => {
    const res = await content(get('/api/content/diagnostic'), depsWith(), { quiz: 'diagnostic' });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
    const body = await jbody(res);
    expect(body.quiz.questions).toHaveLength(9);
    expect(body.careers).toHaveLength(50);
    expect(body.countries).toEqual(loadCountries());
    expect(typeof body.careers[0].title).toBe('string');
    expect(typeof body.categories[0].label).toBe('string');
    expect(typeof body.profileTypes[0].name).toBe('string');
    expect(typeof body.quiz.title).toBe('string');
    expect('published' in body.careers[0]).toBe(false);
  });

  it('falls back to English for lang=fr when no French text exists', async () => {
    const d = depsWith();
    const en = await jbody(content(get('/api/content/diagnostic'), d, { quiz: 'diagnostic' }));
    const fr = await jbody(content(get('/api/content/diagnostic?lang=fr'), d, { quiz: 'diagnostic' }));
    expect(fr.careers[0].title).toBe(en.careers[0].title);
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
    expect(body.careers).toHaveLength(49);
    expect(body.careers.some((c: { id: string }) => c.id === id)).toBe(false);
  });
});

describe('GET /api/careers', () => {
  it('lists published careers as {id,title,sector,description}', async () => {
    const id = loadSeedContent().careers[0].id;
    const res = await careersList(get('/api/careers'), depsWith(id), {});
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
    const list = await jbody(res);
    expect(list).toHaveLength(49);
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
