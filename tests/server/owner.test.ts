import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { memoryDb, type MemoryDb } from '../../src/server/memory-db';
import { submit, getResult } from '../../src/server/handlers/submissions';
import { owner } from '../../src/server/handlers/owner';
import { event } from '../../src/server/handlers/event';
import { globalLimit, resetRefusals } from '../../src/server/ratelimit';
import { newToken } from '../../src/server/tokens';
import type { Deps } from '../../src/server/handlers/deps';
import { loadSeedContent } from '../helpers/content';

const sets: Record<string, unknown>[] = JSON.parse(readFileSync(new URL('../fixtures/answer-sets.json', import.meta.url), 'utf8'));
const { id: _id, ...answers } = sets[0];
type D = Deps & { db: MemoryDb };
const makeDeps = (env: object = {}): D => ({ db: memoryDb(loadSeedContent()), ai: null, env: { RATE_LIMIT_SALT: 's', ...env } as Deps['env'], now: () => new Date() }) as D;
let ip = 0;
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://x${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'CF-Connecting-IP': `10.1.0.${++ip}`, ...headers }, body: JSON.stringify(body) });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const j = async (r: Response): Promise<any> => r.json();
const create = async (d: D) => j(await submit(post('/api/submissions', { quiz: 'diagnostic', lang: 'fr', answers, free_text: 'Je travaille sur la levure.' }), d));
const read = (d: D, tok: string, q = '') => getResult(new Request(`http://x/api/results/${tok}${q}`), d, { token: tok });
const call = (d: D, body: unknown, h?: Record<string, string>) => owner(post('/api/owner', body, h), d);

describe('POST /api/owner', () => {
  it('opens a result with its answers for its owner only', async () => {
    const d = makeDeps();
    const s = await create(d);
    const r = await call(d, { key: s.delete_token, action: 'open', lang: 'fr' });
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    const b = await j(r);
    expect(b.answers).toMatchObject(answers);
    expect(b.public_token).toBe(s.public_token);
    expect(JSON.stringify(b)).not.toContain('levure');
    // the read-only link opens nothing here, and never shows the key, the answers or the free text
    expect((await call(d, { key: s.public_token, action: 'open' })).status).toBe(404);
    const shared = await (await read(d, s.public_token)).text();
    for (const x of [s.delete_token, 'levure', '"answers"']) expect(shared).not.toContain(x);
  });

  it('computes the same result again with new answers, and drops the AI text of the old one', async () => {
    const d = makeDeps();
    const s = await create(d);
    const r = await call(d, { key: s.delete_token, action: 'refine', lang: 'fr', answers: { ...answers, exp: 'gt5', prep: 'now' } });
    expect(r.status).toBe(200);
    expect((await j(r)).answers).toMatchObject({ exp: 'gt5', prep: 'now' });
    const row = (await d.db.getSubmissionByOwnerKey(s.delete_token))!;
    expect(row.answers).toMatchObject({ exp: 'gt5' });
    expect(row.analysis).toBeNull();
    expect(row.public_token).toBe(s.public_token);
    // a refused change leaves the saved result alone
    expect((await call(d, { key: s.delete_token, action: 'refine', answers: { ...answers, exp: 'forever' } })).status).toBe(400);
    expect((await d.db.getSubmissionByOwnerKey(s.delete_token))!.answers).toMatchObject({ exp: 'gt5' });
  });

  it('replaces the read-only link, and deletes', async () => {
    const d = makeDeps();
    const s = await create(d);
    const { public_token } = await j(await call(d, { key: s.delete_token, action: 'relink' }));
    expect((await read(d, s.public_token)).status).toBe(404);
    expect((await read(d, public_token)).status).toBe(200);
    expect((await call(d, { key: s.delete_token, action: 'delete' })).status).toBe(200);
    expect((await read(d, public_token)).status).toBe(404);
    expect((await call(d, { key: s.delete_token, action: 'open' })).status).toBe(404);
  });

  it('refuses unknown keys, fields, actions and other sites', async () => {
    const d = makeDeps();
    const s = await create(d);
    expect((await call(d, { key: newToken(), action: 'delete' })).status).toBe(404);
    expect((await call(d, { key: 'x', action: 'open' })).status).toBe(404);
    expect((await call(d, { key: s.delete_token, action: 'publish' })).status).toBe(400);
    expect((await call(d, { key: s.delete_token, action: 'open', free_text: 1 })).status).toBe(400);
    expect((await call(d, { key: s.delete_token, action: 'delete' }, { origin: 'https://evil.test' })).status).toBe(403);
    expect((await read(d, s.public_token)).status).toBe(200);
  });

  it('writes the plan for the career asked for, ignoring one that is not in the result', async () => {
    const d = makeDeps();
    const s = await create(d);
    const other = s.result.careers[3];
    const plan = async (q: string) => JSON.stringify((await j(await read(d, s.public_token, q))).texts.roadmap);
    expect(await plan(`?lang=fr&target=${other.id}`)).toContain(other.title);
    expect(await plan(`?lang=fr&target=${other.id}`)).not.toBe(await plan('?lang=fr'));
    expect(await plan('?lang=fr&target=%3Cscript%3E')).toBe(await plan('?lang=fr'));
  });
});

describe('POST /api/event', () => {
  it('counts known names only, without anything about the caller, and always answers 204', async () => {
    const d = makeDeps();
    for (const name of ['start', 'start', 'ai_ok', 'x', 3]) expect((await event(post('/api/event', { name }), d)).status).toBe(204);
    expect((await event(post('/api/event', { name: 'start' }, { origin: 'https://evil.test' }), d)).status).toBe(204);
    expect(JSON.stringify(d.db.inspectMetrics())).not.toMatch(/10\.1\.0|ai_ok/);
    expect(JSON.stringify(d.db.inspectMetrics())).toMatch(/start\D+2\b/);
  });
  it('stays silent when the database fails', async () => {
    const d = makeDeps();
    d.db.metricHit = async () => { throw new Error('down'); };
    expect((await event(post('/api/event', { name: 'start' }), d)).status).toBe(204);
  });
});

describe('site-wide AI cap', () => {
  it('stops at the limit whoever asks, and 0 turns the AI off', async () => {
    const d = makeDeps({ AI_DAILY_LIMIT: '2', TOOLS_DAILY_LIMIT: '0' });
    expect([await globalLimit(d, 'ai'), await globalLimit(d, 'ai'), await globalLimit(d, 'ai')]).toEqual([true, true, false]);
    expect(await globalLimit(d, 'tools')).toBe(false);
    resetRefusals();
    expect(await globalLimit(makeDeps({ AI_DAILY_LIMIT: 'abc' }), 'ai')).toBe(true); // a wrong value falls back to the default
  });
});
