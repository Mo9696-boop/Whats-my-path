import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { memoryDb, type MemoryDb } from '../../src/server/memory-db';
import { content, careersList } from '../../src/server/handlers/content';
import { submit } from '../../src/server/handlers/submissions';
import { generateAnalysis } from '../../src/server/handlers/analysis';
import { stats } from '../../src/server/handlers/stats';
import { CONTENT_TTL_MS, STATS_TTL_MS, TtlMemo, resetMemos } from '../../src/server/memo';
import type { AiProvider } from '../../src/server/ai/provider';
import type { Deps } from '../../src/server/handlers/deps';
import { loadSeedContent } from '../helpers/content';

const sets: Record<string, unknown>[] = JSON.parse(
  readFileSync(new URL('../fixtures/answer-sets.json', import.meta.url), 'utf8'),
);
const { id: _id, ...answers } = sets[0];

/** Deps on a controllable clock, counting the db reads the memo should absorb. */
function clocked(ai: AiProvider | null = null) {
  let t = Date.parse('2026-12-19T10:00:00Z');
  const db = memoryDb(loadSeedContent());
  const calls = { loadContent: 0, statsCounts: 0 };
  const realLoad = db.loadContent.bind(db);
  const realStats = db.statsCounts.bind(db);
  db.loadContent = (q) => (calls.loadContent++, realLoad(q));
  db.statsCounts = (d) => (calls.statsCounts++, realStats(d));
  const deps: Deps & { db: MemoryDb } = {
    db,
    ai,
    env: { RATE_LIMIT_SALT: 's', AI_ENABLED: ai ? 'true' : 'false' } as Deps['env'],
    now: () => new Date(t),
  };
  return { deps, calls, advance: (ms: number) => (t += ms) };
}

let ipSeq = 0;
const ip = () => `10.8.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;
const get = (path: string) => new Request(`http://x${path}`);
const postJson = (body: unknown) =>
  new Request('http://x/api/submissions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': ip() },
    body: JSON.stringify(body),
  });

describe('TtlMemo', () => {
  it('serves a value until its TTL, then reloads; failures and rejected values are not kept', async () => {
    const m = new TtlMemo<number | null>(1000);
    let n = 0;
    const load = async () => ++n;
    const t0 = new Date(0);
    expect(await m.get('k', t0, load)).toBe(1);
    expect(await m.get('k', new Date(999), load)).toBe(1);
    expect(await m.get('k', new Date(1000), load)).toBe(2);
    expect(await m.get('other', t0, load)).toBe(3);

    await expect(m.get('f', t0, () => Promise.reject(new Error('x')))).rejects.toThrow();
    expect(await m.get('f', t0, load)).toBe(4);

    expect(await m.get('n', t0, async () => null, (v) => v !== null)).toBeNull();
    expect(await m.get('n', t0, async () => 7, (v) => v !== null)).toBe(7);
  });
});

describe('content memo (10 min, per isolate)', () => {
  it('content, careers, submissions and analysis share one loadContent per quiz until the TTL', async () => {
    const ai: AiProvider = {
      name: 'fake',
      model: 'm',
      generate: async () => ({
        sections: { opening: 'o', strengths: 's', careerFit: 'c', challenge: 'h', nextSteps: ['n'] },
        inputTokens: 1,
        outputTokens: 1,
      }),
    };
    const { deps, calls, advance } = clocked(ai);
    expect((await content(get('/api/content/diagnostic?lang=en'), deps, { quiz: 'diagnostic' })).status).toBe(200);
    expect((await content(get('/api/content/diagnostic?lang=fr'), deps, { quiz: 'diagnostic' })).status).toBe(200);
    expect((await careersList(get('/api/careers'), deps, {})).status).toBe(200);
    const sub = await submit(postJson({ quiz: 'diagnostic', lang: 'en', answers, free_text: 'yeast' }), deps);
    expect(sub.status).toBe(201);
    const { public_token } = (await sub.json()) as { public_token: string };
    const a = await generateAnalysis(
      new Request('http://x/a', { method: 'POST', headers: { 'CF-Connecting-IP': ip() } }),
      deps,
      { token: public_token },
    );
    expect(a.status).toBe(200);
    expect(calls.loadContent).toBe(1);

    advance(CONTENT_TTL_MS - 1);
    await content(get('/api/content/diagnostic'), deps, { quiz: 'diagnostic' });
    expect(calls.loadContent).toBe(1);
    advance(1);
    await content(get('/api/content/diagnostic'), deps, { quiz: 'diagnostic' });
    expect(calls.loadContent).toBe(2);
  });

  it('does not memoize a missing quiz, and resetMemos forgets everything', async () => {
    const { deps, calls } = clocked();
    expect((await content(get('/api/content/nope'), deps, { quiz: 'nope' })).status).toBe(404);
    expect((await content(get('/api/content/nope'), deps, { quiz: 'nope' })).status).toBe(404);
    expect(calls.loadContent).toBe(2);
    await content(get('/api/content/diagnostic'), deps, { quiz: 'diagnostic' });
    resetMemos();
    await content(get('/api/content/diagnostic'), deps, { quiz: 'diagnostic' });
    expect(calls.loadContent).toBe(4);
  });
});

describe('stats memo (900 s, per normalized dims)', () => {
  it('reuses counts for the same dim set in any order until the TTL; Cache-Control unchanged', async () => {
    const { deps, calls, advance } = clocked();
    const r1 = await stats(get('/api/stats?dims=profile,field'), deps);
    expect(r1.headers.get('cache-control')).toBe('public, max-age=900');
    expect(calls.statsCounts).toBe(2);

    const r2 = await stats(get('/api/stats?dims=field,profile,field'), deps);
    expect(calls.statsCounts).toBe(2);
    expect(Object.keys(await r2.json())).toEqual(['field', 'profile']); // requested order kept
    expect(await r1.json()).toEqual({ profile: { total: '<5', buckets: {} }, field: { total: '<5', buckets: {} } });

    await stats(get('/api/stats?dims=profile'), deps); // a different set is its own entry
    expect(calls.statsCounts).toBe(3);

    advance(STATS_TTL_MS - 1);
    await stats(get('/api/stats?dims=profile,field'), deps);
    expect(calls.statsCounts).toBe(3);
    advance(1);
    await stats(get('/api/stats?dims=profile,field'), deps);
    expect(calls.statsCounts).toBe(5);
  });
});
