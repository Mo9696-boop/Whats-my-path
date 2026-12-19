import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { memoryDb, type MemoryDb } from '../../src/server/memory-db';
import { submit, deleteResult } from '../../src/server/handlers/submissions';
import { signup, erase } from '../../src/server/handlers/emails';
import { generateAnalysis } from '../../src/server/handlers/analysis';
import { forbiddenOrigin, unsupportedMediaType } from '../../src/server/http';
import type { AiProvider } from '../../src/server/ai/provider';
import type { Deps } from '../../src/server/handlers/deps';
import { loadSeedContent } from '../helpers/content';

const sets: Record<string, unknown>[] = JSON.parse(
  readFileSync(new URL('../fixtures/answer-sets.json', import.meta.url), 'utf8'),
);
const { id: _id, ...answers } = sets[0];

const ORIGIN = 'https://site.example';

function makeDeps(): Deps & { db: MemoryDb; ai: AiProvider & { generate: ReturnType<typeof vi.fn> } } {
  return {
    db: memoryDb(loadSeedContent()),
    ai: {
      name: 'fake',
      model: 'fake-model',
      generate: vi.fn(async () => ({
        sections: { opening: 'o', strengths: 's', careerFit: 'c', challenge: 'h', nextSteps: ['n'] },
        inputTokens: 1,
        outputTokens: 1,
      })),
    },
    env: { RATE_LIMIT_SALT: 'test-salt', AI_ENABLED: 'true' } as Deps['env'],
    now: () => new Date(),
  };
}

let ipSeq = 0;
const freshIp = () => `10.9.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;

function req(path: string, opts: { origin?: string; type?: string | null; body?: unknown } = {}): Request {
  const headers: Record<string, string> = { 'CF-Connecting-IP': freshIp() };
  if (opts.origin !== undefined) headers.origin = opts.origin;
  if (opts.type !== undefined && opts.type !== null) headers['content-type'] = opts.type;
  const init: RequestInit = { method: 'POST', headers };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  // an explicit null type means "let the platform pick": a string body then becomes text/plain
  return new Request(`${ORIGIN}${path}`, init);
}

const submission = { quiz: 'diagnostic', lang: 'en', answers, free_text: 'I study yeast.' };
const emailBody = { email: 'a@b.fr', consent: true, consent_text: 'I agree.', lang: 'en' };

async function created(deps: Deps) {
  const res = await submit(req('/api/submissions', { type: 'application/json', body: submission }), deps);
  expect(res.status).toBe(201);
  return (await res.json()) as { public_token: string; delete_token: string };
}

async function count(deps: Deps): Promise<number> {
  return (await deps.db.statsCounts('profile')).reduce((n, b) => n + b.n, 0);
}

async function expectRefused(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(((await res.json()) as { error: { code: string } }).error.code).toBe(code);
}

describe('http guards', () => {
  it('forbiddenOrigin: absent or same origin passes; other, null or different port/scheme is refused', () => {
    const r = (origin?: string) => new Request(`${ORIGIN}/x`, { method: 'POST', headers: origin ? { origin } : {} });
    expect(forbiddenOrigin(r())).toBeNull();
    expect(forbiddenOrigin(r(ORIGIN))).toBeNull();
    for (const o of ['https://evil.example', 'null', 'http://site.example', 'https://site.example:8443']) {
      expect(forbiddenOrigin(r(o))?.status).toBe(403);
    }
  });

  it('unsupportedMediaType: only application/json (any parameters, any case) passes', () => {
    const r = (type?: string) =>
      new Request(`${ORIGIN}/x`, { method: 'POST', headers: type ? { 'content-type': type } : {}, body: '{}' });
    expect(unsupportedMediaType(r('application/json'))).toBeNull();
    expect(unsupportedMediaType(r('Application/JSON; charset=utf-8'))).toBeNull();
    for (const t of [undefined, 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x']) {
      expect(unsupportedMediaType(r(t))?.status).toBe(415);
    }
  });
});

describe('POST /api/submissions', () => {
  it('415s a text/plain body (a CORS simple request) and stores nothing', async () => {
    const deps = makeDeps();
    await expectRefused(await submit(req('/api/submissions', { type: null, body: submission }), deps), 415, 'unsupported_media_type');
    await expectRefused(await submit(req('/api/submissions', { type: 'text/plain', body: submission }), deps), 415, 'unsupported_media_type');
    expect(await count(deps)).toBe(0);
  });

  it('403s a foreign Origin and stores nothing; same origin and no Origin are accepted', async () => {
    const deps = makeDeps();
    const res = await submit(req('/api/submissions', { origin: 'https://evil.example', type: 'application/json', body: submission }), deps);
    await expectRefused(res, 403, 'forbidden_origin');
    expect(await count(deps)).toBe(0);
    expect((await submit(req('/api/submissions', { origin: ORIGIN, type: 'application/json', body: submission }), deps)).status).toBe(201);
    expect((await submit(req('/api/submissions', { type: 'application/json', body: submission }), deps)).status).toBe(201);
  });
});

describe('POST /api/emails', () => {
  it('415s a text/plain body and 403s a foreign Origin; nothing is stored', async () => {
    const deps = makeDeps();
    await expectRefused(await signup(req('/api/emails', { type: 'text/plain', body: emailBody }), deps), 415, 'unsupported_media_type');
    await expectRefused(
      await signup(req('/api/emails', { origin: 'https://evil.example', type: 'application/json', body: emailBody }), deps),
      403,
      'forbidden_origin',
    );
    expect(deps.db.inspectEmails()).toHaveLength(0);
    expect((await signup(req('/api/emails', { origin: ORIGIN, type: 'application/json', body: emailBody }), deps)).status).toBe(200);
    expect(deps.db.inspectEmails()).toHaveLength(1);
  });
});

describe('POST /api/delete/:token', () => {
  it('403s a foreign Origin without deleting; same origin deletes', async () => {
    const deps = makeDeps();
    const c = await created(deps);
    await expectRefused(
      await deleteResult(req('/api/delete/x', { origin: 'https://evil.example' }), deps, { token: c.delete_token }),
      403,
      'forbidden_origin',
    );
    expect(await count(deps)).toBe(1);
    expect((await deleteResult(req('/api/delete/x', { origin: ORIGIN }), deps, { token: c.delete_token })).status).toBe(200);
    expect(await count(deps)).toBe(0);
  });
});

describe('POST /api/results/:token/analysis', () => {
  it('403s a foreign Origin without calling the provider; same origin generates', async () => {
    const deps = makeDeps();
    const c = await created(deps);
    await expectRefused(
      await generateAnalysis(req('/a', { origin: 'https://evil.example' }), deps, { token: c.public_token }),
      403,
      'forbidden_origin',
    );
    expect(deps.ai.generate).not.toHaveBeenCalled();
    const ok = await generateAnalysis(req('/a', { origin: ORIGIN }), deps, { token: c.public_token });
    expect(ok.status).toBe(200);
    expect(deps.ai.generate).toHaveBeenCalledTimes(1);
  });
});

describe('POST /api/unsubscribe/:token/erase', () => {
  it('403s a foreign Origin without erasing; same origin erases', async () => {
    const deps = makeDeps();
    expect((await signup(req('/api/emails', { type: 'application/json', body: emailBody }), deps)).status).toBe(200);
    const token = deps.db.inspectEmails()[0].unsubscribe_token;
    await expectRefused(await erase(req('/e', { origin: 'https://evil.example' }), deps, { token }), 403, 'forbidden_origin');
    expect(deps.db.inspectEmails()).toHaveLength(1);
    expect((await erase(req('/e', { origin: ORIGIN }), deps, { token })).status).toBe(200);
    expect(deps.db.inspectEmails()).toHaveLength(0);
  });
});
