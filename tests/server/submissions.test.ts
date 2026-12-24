import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryDb, type MemoryDb } from '../../src/server/memory-db';
import { submit, getResult, deleteResult, SUBMIT_LIMIT_PER_HOUR } from '../../src/server/handlers/submissions';
import { pickProfileType } from '../../src/engine/profile';
import { isTokenShaped, newToken } from '../../src/server/tokens';
import { DbError, INVALID_JSON_BODY, UNTRANSLATABLE_CHARACTER } from '../../src/server/db';
import type { Answers, AnalysisSections } from '../../src/engine/types';
import type { Deps } from '../../src/server/handlers/deps';
import { loadSeedContent } from '../helpers/content';
import { resetMemos } from '../../src/server/memo';
import { makeDeps as makeRealDeps } from '../../src/server/make-deps';
import type { AiProvider } from '../../src/server/ai/provider';

const sets: Record<string, unknown>[] = JSON.parse(
  readFileSync(new URL('../fixtures/answer-sets.json', import.meta.url), 'utf8'),
);
const { id: _id, ...valid } = sets[0];
const answers = valid as unknown as Answers;

// a configured provider; submissions never call it, only its presence matters (ai_available)
const stubAi: AiProvider = {
  name: 'stub',
  model: 'stub-model',
  generate: async () => {
    throw new Error('not called');
  },
};

function makeDeps(aiEnabled = 'false'): Deps & { db: MemoryDb } {
  return {
    db: memoryDb(loadSeedContent()),
    ai: aiEnabled === 'true' ? stubAi : null,
    env: { RATE_LIMIT_SALT: 'test-salt', AI_ENABLED: aiEnabled } as Deps['env'],
    now: () => new Date(),
  };
}

let ipSeq = 0;
const freshIp = () => `10.0.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;

function post(body: unknown, ip = freshIp(), raw = false): Request {
  return new Request('http://x/api/submissions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': ip },
    body: raw ? (body as string) : JSON.stringify(body),
  });
}
const get = (path: string) => new Request(`http://x${path}`);
const postDel = (path: string) => new Request(`http://x${path}`, { method: 'POST' });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const jbody = async (r: Response | Promise<Response>): Promise<any> => (await r).json();

async function submissionCount(deps: Deps): Promise<number> {
  return (await deps.db.statsCounts('profile')).reduce((n, b) => n + b.n, 0);
}

const goodBody = (extra: Record<string, unknown> = {}) => ({ quiz: 'diagnostic', lang: 'en', answers: valid, ...extra });

describe('POST /api/submissions', () => {
  it('stores a valid submission and returns tokens + result', async () => {
    const deps = makeDeps();
    const res = await submit(post(goodBody()), deps);
    expect(res.status).toBe(201);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await jbody(res);
    expect(isTokenShaped(body.public_token)).toBe(true);
    expect(isTokenShaped(body.delete_token)).toBe(true);
    expect(body.public_token).not.toBe(body.delete_token);
    expect(body.result.profile.id).toBe(pickProfileType(answers));
    expect(body.result.lang).toBe('en');
    expect(body.ai_available).toBe(false);
    expect(await submissionCount(deps)).toBe(1);

    const row = await deps.db.getSubmissionByPublicToken(body.public_token);
    expect(row!.quiz_id).toBe('diagnostic');
    expect(row!.quiz_version).toBe(loadSeedContent().quiz.version);
    expect(row!.career_scores.length).toBeGreaterThan(0);
    expect(row!.free_text).toBeNull();
    expect(row!.result_snapshot).toEqual(body.result);
  });

  it('gives the written texts of a saved result in the other language, without the answers', async () => {
    const deps = makeDeps();
    const { public_token, result } = await jbody(submit(post(goodBody()), deps));
    const get = (lang: string) => jbody(getResult(new Request(`http://x/api/results/${public_token}?lang=${lang}`), deps, { token: public_token }));
    expect((await get('en')).texts).toEqual({ lang: 'en', analysis: result.analysis, roadmap: result.roadmap });
    const fr = await get('fr');
    const own = (await jbody(submit(post(goodBody({ lang: 'fr' })), deps))).result;
    expect(fr.texts).toEqual({ lang: 'fr', analysis: own.analysis, roadmap: own.roadmap });
    expect(fr.result).toEqual(result);
    expect(fr.answers).toBeUndefined();
  });

  it('defaults lang to fr and honours en', async () => {
    const deps = makeDeps();
    const { lang: _l, ...noLang } = goodBody();
    const a = await jbody(submit(post(noLang), deps));
    expect(a.result.lang).toBe('fr');
    expect((await deps.db.getSubmissionByPublicToken(a.public_token))!.lang).toBe('fr');
    expect((await jbody(submit(post(goodBody({ lang: 'en' })), deps))).result.lang).toBe('en');
  });

  it('trims free_text, stores empty as null, and sets ai_available only when AI is enabled', async () => {
    const on = makeDeps('true');
    const a = await jbody(submit(post(goodBody({ free_text: '  hello  ' })), on));
    expect(a.ai_available).toBe(true);
    expect((await on.db.getSubmissionByPublicToken(a.public_token))!.free_text).toBe('hello');

    const b = await jbody(submit(post(goodBody({ free_text: '   ' })), on));
    expect(b.ai_available).toBe(false);
    expect((await on.db.getSubmissionByPublicToken(b.public_token))!.free_text).toBeNull();

    const off = makeDeps('false');
    expect((await jbody(submit(post(goodBody({ free_text: 'hello' })), off))).ai_available).toBe(false);
  });

  it('ai_available follows the built provider: AI_ENABLED=true without AI_MODEL is false', async () => {
    const base = {
      SUPABASE_URL: 'http://127.0.0.1:1',
      SUPABASE_SERVICE_ROLE_KEY: 'k',
      RATE_LIMIT_SALT: 's',
      AI_ENABLED: 'true',
      AI_PROVIDER: 'gemini',
      AI_API_KEY: 'key',
    };
    const noModel = { ...makeRealDeps(base), db: memoryDb(loadSeedContent()) };
    expect(noModel.ai).toBeNull();
    expect((await jbody(submit(post(goodBody({ free_text: 'hello' })), noModel))).ai_available).toBe(false);

    const withModel = { ...makeRealDeps({ ...base, AI_MODEL: 'm' }), db: memoryDb(loadSeedContent()) };
    expect((await jbody(submit(post(goodBody({ free_text: 'hello' })), withModel))).ai_available).toBe(true);
  });

  it('accepts free_text of exactly 600 characters, counted as code points like the database', async () => {
    const deps = makeDeps();
    const res = await submit(post(goodBody({ free_text: ` ${'😀'.repeat(600)} ` })), deps);
    expect(res.status).toBe(201);
  });

  const { goals: _g, ...noGoals } = valid;
  const tampered: [string, unknown][] = [
    ['unknown option id', goodBody({ answers: { ...valid, field: 'nope' } })],
    ['unknown cats id', goodBody({ answers: { ...valid, cats: ['bench', 'nope'] } })],
    ['duplicate in multi-select', goodBody({ answers: { ...valid, goals: ['rd', 'rd'] } })],
    ['empty multi-select', goodBody({ answers: { ...valid, cats: [] } })],
    ['missing answer field', goodBody({ answers: noGoals })],
    ['extra answer field', goodBody({ answers: { ...valid, foo: 'x' } })],
    ['number where string expected', goodBody({ answers: { ...valid, field: 3 } })],
    ['array where string expected', goodBody({ answers: { ...valid, risk: ['stable'] } })],
    ['object where array expected', goodBody({ answers: { ...valid, goals: { 0: 'rd' } } })],
    ['answers is an array', goodBody({ answers: [valid] })],
    ['answers is a string', goodBody({ answers: 'x' })],
    ['answers is null', goodBody({ answers: null })],
    ['answers missing', { quiz: 'diagnostic', lang: 'en' }],
    ['free_text of 601 chars', goodBody({ free_text: 'a'.repeat(601) })],
    ['free_text not a string', goodBody({ free_text: 42 })],
    ['free_text containing NUL', goodBody({ free_text: 'a\u0000b' })],
    ['free_text with a lone high surrogate', goodBody({ free_text: 'a\ud83d' })],
    ['free_text with a lone low surrogate', goodBody({ free_text: '\ude00b' })],
    ['unknown quiz', goodBody({ quiz: 'other' })],
    ['quiz missing', { lang: 'en', answers: valid }],
    ['bad lang', goodBody({ lang: 'de' })],
    ['extra top-level field', goodBody({ admin: true })],
    ['body is an array', [goodBody()]],
    ['body is a string', 'diagnostic'],
    ['body is null', null],
    ['body is a number', 7],
  ];

  it.each(tampered)('rejects %s with 400 invalid_answers and stores nothing', async (_name, body) => {
    const deps = makeDeps();
    const res = await submit(post(body), deps);
    expect(res.status).toBe(400);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const b = await jbody(res);
    expect(b.error.code).toBe('invalid_answers');
    expect(JSON.stringify(b).length).toBeLessThan(200);
    expect(await submissionCount(deps)).toBe(0);
  });

  it.each([
    ['non-JSON body', '{not json'],
    ['empty body', ''],
    ['oversized body', JSON.stringify(goodBody({ free_text: 'a'.repeat(20_000) }))],
  ])('rejects %s with 400 invalid_answers', async (_name, raw) => {
    const deps = makeDeps();
    const res = await submit(post(raw, freshIp(), true), deps);
    expect(res.status).toBe(400);
    expect((await jbody(res)).error.code).toBe('invalid_answers');
    expect(await submissionCount(deps)).toBe(0);
  });

  it('rate-limits one address after 60 submissions in the hour, not a whole laboratory after 10', async () => {
    const deps = makeDeps();
    for (let i = 0; i < SUBMIT_LIMIT_PER_HOUR; i++) expect((await submit(post(goodBody(), '1.2.3.4'), deps)).status).toBe(201);
    const res = await submit(post(goodBody(), '1.2.3.4'), deps);
    expect(res.status).toBe(429);
    expect((await jbody(res)).error.code).toBe('rate_limited');
    expect(await submissionCount(deps)).toBe(SUBMIT_LIMIT_PER_HOUR);
    // another IP is unaffected
    expect((await submit(post(goodBody(), '5.6.7.8'), deps)).status).toBe(201);
  });

  it('rate-limits before looking at the body', async () => {
    const deps = makeDeps();
    for (let i = 0; i < SUBMIT_LIMIT_PER_HOUR; i++) await submit(post(null, '9.9.9.9'), deps);
    expect((await submit(post(null, '9.9.9.9'), deps)).status).toBe(429);
  });
});

describe('database failures', () => {
  const failing = (method: 'insertSubmission' | 'getSubmissionByPublicToken' | 'deleteSubmissionByDeleteToken' | 'loadContent') => {
    resetMemos(); // content may already be memoized by an earlier call in the same test
    const deps = makeDeps();
    (deps.db as unknown as Record<string, unknown>)[method] = async () => {
      throw new DbError('db.secret: connection to 10.0.0.1 refused', '08006');
    };
    return deps;
  };
  const expect500 = async (res: Response) => {
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const text = await res.text();
    expect(JSON.parse(text).error.code).toBe('internal');
    expect(text).not.toContain('secret');
    expect(text).not.toContain('10.0.0.1');
  };
  it('returns a JSON 500 without the DbError message', async () => {
    await expect500(await submit(post(goodBody()), failing('insertSubmission')));
    await expect500(await submit(post(goodBody()), failing('loadContent')));
    await expect500(await getResult(get('/'), failing('getSubmissionByPublicToken'), { token: newToken() }));
    await expect500(await deleteResult(postDel('/'), failing('deleteSubmissionByDeleteToken'), { token: newToken() }));
  });

  afterEach(() => vi.restoreAllMocks());

  it('logs a fixed label and the db code only: never the message or input values', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await submit(post(goodBody({ free_text: 'my private words' })), failing('insertSubmission'));
    await getResult(get('/'), failing('getSubmissionByPublicToken'), { token: newToken() });
    await deleteResult(postDel('/'), failing('deleteSubmissionByDeleteToken'), { token: newToken() });
    expect(spy).toHaveBeenCalledTimes(3);
    const logged = JSON.stringify(spy.mock.calls);
    for (const label of ['submissions.submit', 'submissions.get', 'submissions.delete']) expect(logged).toContain(label);
    expect(logged).toContain('08006');
    expect(logged).not.toContain('secret');
    expect(logged).not.toContain('10.0.0.1');
    expect(logged).not.toContain('my private words');
  });

  it('logs only the error name for a non-db error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const deps = makeDeps();
    deps.db.insertSubmission = async () => {
      throw new TypeError('boom at user@example.org');
    };
    expect((await submit(post(goodBody()), deps)).status).toBe(500);
    expect(spy.mock.calls).toEqual([['[submissions.submit] failed:', 'TypeError']]);
  });
});

describe('memoryDb mirrors Postgres text rules', () => {
  it.each([
    ['NUL', 'a\u0000b', UNTRANSLATABLE_CHARACTER],
    ['lone surrogate', 'a\ud83d', INVALID_JSON_BODY],
  ])('rejects free_text with %s as %s, like local Supabase', async (_n, text, code) => {
    const deps = makeDeps();
    const ok = await jbody(submit(post(goodBody()), deps));
    const row = (await deps.db.getSubmissionByPublicToken(ok.public_token))!;
    const { id: _i, created_at: _c, analysis: _a, analysis_source: _s, ai_started_at: _t, ...base } = row;
    await expect(
      deps.db.insertSubmission({ ...base, public_token: newToken(), delete_token: newToken(), free_text: text }),
    ).rejects.toMatchObject({ code });
  });
});

describe('GET /api/results/:token and POST /api/delete/:token', () => {
  async function created(deps: Deps, extra: Record<string, unknown> = {}) {
    return jbody(submit(post(goodBody(extra)), deps));
  }

  it('returns the stored snapshot for the public token, without private fields', async () => {
    const deps = makeDeps('true');
    const c = await created(deps, { free_text: 'my private words' });
    const res = await getResult(get(`/api/results/${c.public_token}`), deps, { token: c.public_token });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await jbody(res);
    expect(body.result).toEqual(c.result);
    expect(body.analysis_source).toBe('template');
    expect(body.analysis).toBeNull();
    expect(body.ai_available).toBe(true);
    expect(Object.keys(body).sort()).toEqual(['ai_available', 'analysis', 'analysis_source', 'result', 'texts']);
    const text = JSON.stringify(body);
    expect(text).not.toContain(c.delete_token);
    expect(text).not.toContain('my private words');
  });

  it('reports ai_available false once an analysis exists', async () => {
    const deps = makeDeps('true');
    const c = await created(deps, { free_text: 'hi' });
    const row = await deps.db.getSubmissionByPublicToken(c.public_token);
    const analysis = c.result.analysis as AnalysisSections;
    await deps.db.saveAiAnalysis(row!.id, analysis);
    const body = await jbody(getResult(get('/'), deps, { token: c.public_token }));
    expect(body.analysis_source).toBe('ai');
    expect(body.analysis).toEqual(analysis);
    expect(body.ai_available).toBe(false);
  });

  it('ai_available is false without free_text', async () => {
    const deps = makeDeps('true');
    const c = await created(deps);
    expect((await jbody(getResult(get('/'), deps, { token: c.public_token }))).ai_available).toBe(false);
  });

  it('404s for the delete token, garbage, wrong length, unknown and non-string tokens', async () => {
    const deps = makeDeps();
    const c = await created(deps);
    const bad: unknown[] = [
      c.delete_token,
      'abc',
      c.public_token.slice(0, 42),
      c.public_token + 'A',
      newToken(),
      '../../etc/passwd',
      "' or 1=1 --",
      '',
      [c.public_token],
      undefined,
    ];
    for (const token of bad) {
      const res = await getResult(get('/api/results/x'), deps, { token: token as string });
      expect(res.status).toBe(404);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect((await jbody(res)).error.code).toBe('not_found');
    }
  });

  it('deletes with the delete token; then results and repeat delete 404', async () => {
    const deps = makeDeps();
    const c = await created(deps);
    const other = await created(deps);

    // the public token cannot delete
    expect((await deleteResult(postDel('/'), deps, { token: c.public_token })).status).toBe(404);
    expect(await submissionCount(deps)).toBe(2);

    const res = await deleteResult(postDel('/'), deps, { token: c.delete_token });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await jbody(res)).toEqual({ deleted: true });

    expect((await getResult(get('/'), deps, { token: c.public_token })).status).toBe(404);
    expect((await deleteResult(postDel('/'), deps, { token: c.delete_token })).status).toBe(404);
    // the other person's result is untouched
    expect((await getResult(get('/'), deps, { token: other.public_token })).status).toBe(200);
    expect(await submissionCount(deps)).toBe(1);
  });

  it('delete 404s for garbage and malformed tokens', async () => {
    const deps = makeDeps();
    await created(deps);
    for (const token of ['abc', 'x'.repeat(44), newToken(), '', [newToken()], undefined]) {
      const res = await deleteResult(postDel('/'), deps, { token: token as string });
      expect(res.status).toBe(404);
    }
    expect(await submissionCount(deps)).toBe(1);
  });
});
