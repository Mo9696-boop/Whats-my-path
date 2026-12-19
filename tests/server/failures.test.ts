import { describe, expect, it, vi } from 'vitest';
import { memoryDb, type MemoryDb } from '../../src/server/memory-db';
import { content, careerById, careersList } from '../../src/server/handlers/content';
import { stats } from '../../src/server/handlers/stats';
import { signup, unsubscribe, erase } from '../../src/server/handlers/emails';
import { generateAnalysis } from '../../src/server/handlers/analysis';
import { DbError } from '../../src/server/db';
import { newToken } from '../../src/server/tokens';
import type { Deps } from '../../src/server/handlers/deps';
import { loadSeedContent } from '../helpers/content';

// Every handler's catch-all logs a fixed label plus the DbError code (or the error's name) and nothing else.

const SECRET = 'db.secret: connection to 10.0.0.1 refused for a@b.fr';

function depsFailing(method: keyof MemoryDb): Deps & { db: MemoryDb } {
  const db = memoryDb(loadSeedContent());
  (db as unknown as Record<string, unknown>)[method] = async () => {
    throw new DbError(SECRET, '08006');
  };
  return { db, ai: null, env: { RATE_LIMIT_SALT: 's', AI_ENABLED: 'false' } as Deps['env'], now: () => new Date() };
}

const get = (path: string) => new Request(`http://x${path}`);
const post = (body?: unknown) =>
  new Request('http://x/p', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '10.7.0.1' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const cases: [string, () => Promise<Response>][] = [
  ['content.quiz', () => content(get('/api/content/diagnostic'), depsFailing('loadContent'), { quiz: 'diagnostic' })],
  ['content.careers', () => careersList(get('/api/careers'), depsFailing('loadContent'), {})],
  ['content.career', () => careerById(get('/api/careers/x'), depsFailing('getCareer'), { id: 'x' })],
  ['stats', () => stats(get('/api/stats?dims=profile'), depsFailing('statsCounts'))],
  [
    'emails.signup',
    () => signup(post({ email: 'a@b.fr', consent: true, consent_text: 'I agree.' }), depsFailing('upsertEmail')),
  ],
  ['emails.unsubscribe', () => unsubscribe(get('/u'), depsFailing('unsubscribe'), { token: newToken() })],
  ['emails.erase', () => erase(post(), depsFailing('eraseEmail'), { token: newToken() })],
  [
    'analysis.generate',
    () => generateAnalysis(post(), depsFailing('getSubmissionByPublicToken'), { token: newToken() }),
  ],
];

describe('handler failures', () => {
  it.each(cases)('%s: generic uncached JSON 500, logged as label + code only', async (label, run) => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    spy.mockClear();
    const res = await run();
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: { code: 'internal', message: 'Something went wrong' } });
    expect(text).not.toContain('secret');

    expect(spy.mock.calls).toEqual([[`[${label}] failed:`, 'DbError 08006']]);
    const logged = JSON.stringify(spy.mock.calls);
    for (const leak of ['secret', '10.0.0.1', 'a@b.fr']) expect(logged).not.toContain(leak);
  });

  it('a non-Error throw logs only its type', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    spy.mockClear();
    const deps = depsFailing('statsCounts');
    deps.db.statsCounts = () => Promise.reject('raw string with a@b.fr');
    expect((await stats(get('/api/stats?dims=profile'), deps)).status).toBe(500);
    expect(spy.mock.calls).toEqual([['[stats] failed:', 'string']]);
  });
});
