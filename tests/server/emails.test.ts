import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { memoryDb, type MemoryDb } from '../../src/server/memory-db';
import { signup, unsubscribe, erase } from '../../src/server/handlers/emails';
import { submit, deleteResult } from '../../src/server/handlers/submissions';
import { newToken } from '../../src/server/tokens';
import { DbError } from '../../src/server/db';
import type { Deps } from '../../src/server/handlers/deps';
import { loadSeedContent } from '../helpers/content';

const sets: Record<string, unknown>[] = JSON.parse(
  readFileSync(new URL('../fixtures/answer-sets.json', import.meta.url), 'utf8'),
);
const { id: _id, ...valid } = sets[0];

function makeDeps(): Deps & { db: MemoryDb } {
  return {
    db: memoryDb(loadSeedContent()),
    ai: null,
    env: { RATE_LIMIT_SALT: 'test-salt', AI_ENABLED: 'false' } as Deps['env'],
    now: () => new Date(),
  };
}

let ipSeq = 0;
const freshIp = () => `10.1.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;
const post = (body: unknown, ip = freshIp(), raw = false) =>
  new Request('http://x/api/emails', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': ip },
    body: raw ? (body as string) : JSON.stringify(body),
  });
const good = (extra: Record<string, unknown> = {}) => ({
  email: 'a@b.fr',
  consent: true,
  consent_text: 'I agree to be contacted.',
  lang: 'en',
  ...extra,
});
const get = () => new Request('http://x/u');
const postReq = () => new Request('http://x/u', { method: 'POST' });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const jbody = async (r: Response): Promise<any> => r.json();

async function makeSubmission(deps: Deps) {
  const res = await submit(
    new Request('http://x/api/submissions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'CF-Connecting-IP': freshIp() },
      body: JSON.stringify({ quiz: 'diagnostic', answers: valid }),
    }),
    deps,
  );
  return jbody(res);
}

describe('POST /api/emails', () => {
  it('normalises and dedupes: " Foo@Bar.FR " then "foo@bar.fr" -> one row, identical 200 responses', async () => {
    const deps = makeDeps();
    const r1 = await signup(post(good({ email: ' Foo@Bar.FR ' })), deps);
    const r2 = await signup(post(good({ email: 'foo@bar.fr' })), deps);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(await r1.clone().text()).toBe(await r2.clone().text());
    expect(await jbody(r1)).toEqual({ ok: true });
    expect(r1.headers.get('cache-control')).toBe('no-store');
    const rows = deps.db.inspectEmails();
    expect(rows).toHaveLength(1);
    expect(rows[0].email).toBe('foo@bar.fr');
  });

  it('honeypot filled: 200 {ok:true}, nothing stored', async () => {
    const deps = makeDeps();
    const r = await signup(post(good({ website: 'http://spam' })), deps);
    expect(r.status).toBe(200);
    expect(await jbody(r)).toEqual({ ok: true });
    expect(deps.db.inspectEmails()).toHaveLength(0);
  });

  it('empty honeypot is accepted and stores', async () => {
    const deps = makeDeps();
    expect((await signup(post(good({ website: '' })), deps)).status).toBe(200);
    expect(deps.db.inspectEmails()).toHaveLength(1);
  });

  it('rejects missing or non-true consent', async () => {
    const deps = makeDeps();
    for (const consent of [undefined, false, 'true', 1, null]) {
      const b: Record<string, unknown> = good();
      if (consent === undefined) delete b.consent;
      else b.consent = consent;
      expect((await signup(post(b), deps)).status).toBe(400);
    }
    expect(deps.db.inspectEmails()).toHaveLength(0);
  });

  it('rejects bad emails, bad consent_text, bad lang, unknown keys, bad bodies', async () => {
    const deps = makeDeps();
    const bad: unknown[] = [
      good({ email: 'nope' }),
      good({ email: 'a@b' }),
      good({ email: 'a b@c.fr' }),
      good({ email: `${'x'.repeat(250)}@b.fr` }),
      good({ email: 5 }),
      good({ email: undefined }),
      good({ consent_text: '' }),
      good({ consent_text: '   ' }),
      good({ consent_text: 5 }),
      good({ consent_text: undefined }),
      good({ consent_text: 'x'.repeat(1001) }),
      good({ consent_text: 'a\u0000b' }),
      good({ consent_text: 'a\ud800b' }),
      good({ lang: 'de' }),
      good({ extra: 1 }),
      good({ public_token: 5 }),
      [],
      'str',
    ];
    for (const b of bad) expect((await signup(post(b), deps)).status).toBe(400);
    expect((await signup(post('{nope', freshIp(), true), deps)).status).toBe(400);
    expect(deps.db.inspectEmails()).toHaveLength(0);
  });

  it('lang defaults to fr', async () => {
    const deps = makeDeps();
    const b: Record<string, unknown> = good();
    delete b.lang;
    expect((await signup(post(b), deps)).status).toBe(200);
  });

  it('links a known public_token; unknown or malformed tokens store unlinked with the same 200', async () => {
    const deps = makeDeps();
    const sub = await makeSubmission(deps);
    const r1 = await signup(post(good({ email: 'a@b.fr', public_token: sub.public_token })), deps);
    const r2 = await signup(post(good({ email: 'c@b.fr', public_token: newToken() })), deps);
    const r3 = await signup(post(good({ email: 'd@b.fr', public_token: 'short' })), deps);
    for (const r of [r1, r2, r3]) expect(r.status).toBe(200);
    const rows = deps.db.inspectEmails();
    const id = (await deps.db.getSubmissionByPublicToken(sub.public_token))!.id;
    expect(rows.find((x) => x.email === 'a@b.fr')!.submission_id).toBe(id);
    expect(rows.find((x) => x.email === 'c@b.fr')!.submission_id).toBeNull();
    expect(rows.find((x) => x.email === 'd@b.fr')!.submission_id).toBeNull();
  });

  it('retries unlinked when the submission vanishes between lookup and insert (FK 23503)', async () => {
    const deps = makeDeps();
    const sub = await makeSubmission(deps);
    const real = deps.db.upsertEmail.bind(deps.db);
    let first = true;
    deps.db.upsertEmail = async (e) => {
      if (first) {
        first = false;
        await deleteResult(new Request('http://x', { method: 'POST' }), deps, { token: sub.delete_token });
      }
      return real(e);
    };
    const r = await signup(post(good({ public_token: sub.public_token })), deps);
    expect(r.status).toBe(200);
    const rows = deps.db.inspectEmails();
    expect(rows).toHaveLength(1);
    expect(rows[0].submission_id).toBeNull();
  });

  it('db errors give a generic JSON 500 with no message leak', async () => {
    const deps = makeDeps();
    deps.db.upsertEmail = async () => {
      throw new DbError('db.upsertEmail: secret detail', '08006');
    };
    const r = await signup(post(good()), deps);
    expect(r.status).toBe(500);
    expect(JSON.stringify(await jbody(r))).not.toContain('secret');
  });

  it('rate limits at 5/hour per IP, before body validation', async () => {
    const deps = makeDeps();
    const ip = '9.9.9.9';
    for (let i = 0; i < 5; i++) expect((await signup(post(good({ email: `u${i}@b.fr` }), ip), deps)).status).toBe(200);
    expect((await signup(post(good({ email: 'u9@b.fr' }), ip), deps)).status).toBe(429);
    expect((await signup(post('garbage', ip, true), deps)).status).toBe(429);
  });
});

describe('unsubscribe and erase', () => {
  async function signedUp() {
    const deps = makeDeps();
    await signup(post(good()), deps);
    return { deps, token: deps.db.inspectEmails()[0].unsubscribe_token };
  }

  it('unsubscribe marks the row, is idempotent, keeps the row', async () => {
    const { deps, token } = await signedUp();
    for (let i = 0; i < 2; i++) {
      const r = await unsubscribe(get(), deps, { token });
      expect(r.status).toBe(200);
      expect(await jbody(r)).toEqual({ unsubscribed: true });
    }
    expect(deps.db.inspectEmails()[0].unsubscribed).toBe(true);
  });

  it('erase removes the row; afterwards unsubscribe and erase give 404', async () => {
    const { deps, token } = await signedUp();
    const r = await erase(postReq(), deps, { token });
    expect(r.status).toBe(200);
    expect(await jbody(r)).toEqual({ erased: true });
    expect(deps.db.inspectEmails()).toHaveLength(0);
    expect((await unsubscribe(get(), deps, { token })).status).toBe(404);
    expect((await erase(postReq(), deps, { token })).status).toBe(404);
  });

  it('unknown, malformed or missing tokens give 404, never 500', async () => {
    const { deps } = await signedUp();
    for (const params of [{ token: newToken() }, { token: 'x' }, { token: "' or 1=1 --" }, {}, { token: ['a'] }]) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((await unsubscribe(get(), deps, params as any)).status).toBe(404);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((await erase(postReq(), deps, params as any)).status).toBe(404);
    }
  });

  it('deleting the linked submission removes its email row; its token then 404s', async () => {
    const deps = makeDeps();
    const sub = await makeSubmission(deps);
    await signup(post(good({ public_token: sub.public_token })), deps);
    const token = deps.db.inspectEmails()[0].unsubscribe_token;
    const del = await deleteResult(new Request('http://x', { method: 'POST' }), deps, { token: sub.delete_token });
    expect(del.status).toBe(200);
    expect(deps.db.inspectEmails()).toHaveLength(0);
    expect((await unsubscribe(get(), deps, { token })).status).toBe(404);
  });

  it('db errors give a generic JSON 500', async () => {
    const { deps, token } = await signedUp();
    deps.db.unsubscribe = async () => {
      throw new DbError('secret', '08006');
    };
    const r = await unsubscribe(get(), deps, { token });
    expect(r.status).toBe(500);
    expect(JSON.stringify(await jbody(r))).not.toContain('secret');
  });
});
