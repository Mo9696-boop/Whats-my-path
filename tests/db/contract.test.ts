import { describe, it, expect, afterAll } from 'vitest';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { Db, SubmissionRow } from '../../src/server/db';
import { supabaseDb, FK_VIOLATION } from '../../src/server/db';
import { memoryDb, type MemoryDb } from '../../src/server/memory-db';
import { loadSeedContent } from '../helpers/content';
import type { Answers, ResultSnapshot } from '../../src/engine/types';

const url = process.env.SUPABASE_TEST_URL;
const serviceKey = process.env.SUPABASE_TEST_SERVICE_KEY;
if (url && !serviceKey) throw new Error('SUPABASE_TEST_URL is set but SUPABASE_TEST_SERVICE_KEY is not');

const token = () => randomBytes(24).toString('base64url');

type NewRow = Parameters<Db['insertSubmission']>[0];

function newRow(overrides: Partial<NewRow> = {}): NewRow {
  const answers: Answers = {
    location: 'FR',
    edu: 'pd',
    field: 'life_sci',
    satisfaction: 'ok',
    goals: ['industry'],
    cats: ['bench', 'data'],
    values: ['impact'],
    workstyle: 'small_team',
    risk: 'moderate',
  };
  return {
    public_token: token(),
    delete_token: token(),
    quiz_id: 'diagnostic',
    quiz_version: 1,
    answers,
    free_text: 'some thoughts',
    profile_type: 'data_thinker',
    career_scores: [{ id: 'data-scientist', score: 80, matchedCategories: ['data'] }],
    result_snapshot: { lang: 'en' } as unknown as ResultSnapshot,
    lang: 'en',
    ...overrides,
  };
}

interface Impl {
  name: string;
  make: () => Db;
  /** Removes rows this suite created that the Db interface itself can't reach. */
  cleanupRateLimits: (keyHashes: string[]) => Promise<void>;
  /** Removes email rows not tied to a submission. */
  cleanupEmails: (tokens: string[]) => Promise<void>;
  /** ai_usage rows for a submission (not readable through the Db interface). */
  aiUsageCount: (db: Db, submissionId: string) => Promise<number>;
}

const impls: Impl[] = [
  {
    name: 'memoryDb',
    make: () => memoryDb(loadSeedContent()),
    cleanupRateLimits: async () => {},
    cleanupEmails: async () => {},
    aiUsageCount: async (db, id) => (db as MemoryDb).inspectAiUsageCount(id),
  },
];

if (url) {
  const key: string = serviceKey!; // checked above
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  impls.push({
    name: 'supabaseDb',
    make: () =>
      supabaseDb({
        SUPABASE_URL: url,
        SUPABASE_SERVICE_ROLE_KEY: key,
        AI_API_KEY: '',
        AI_PROVIDER: '',
        AI_MODEL: '',
        AI_ENABLED: '',
        RATE_LIMIT_SALT: 'test',
        DEV: '',
        AI_FALLBACK_PROVIDER: '',
        AI_FALLBACK_API_KEY: '',
        AI_FALLBACK_MODEL: '',
      }),
    cleanupRateLimits: async (keys) => {
      if (keys.length) await admin.from('rate_limits').delete().in('key_hash', keys);
    },
    cleanupEmails: async (tokens) => {
      if (tokens.length) await admin.from('email_signups').delete().in('unsubscribe_token', tokens);
    },
    aiUsageCount: async (_db, id) => {
      const { count, error } = await admin
        .from('ai_usage')
        .select('*', { count: 'exact', head: true })
        .eq('submission_id', id);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
  });
}

describe.each(impls)('Db contract: $name', (impl) => {
  const db = impl.make();
  const deleteTokens: string[] = [];
  const rateKeys: string[] = [];
  const emailTokens: string[] = [];

  async function insert(overrides: Partial<NewRow> = {}): Promise<SubmissionRow> {
    const row = newRow(overrides);
    deleteTokens.push(row.delete_token);
    return db.insertSubmission(row);
  }

  afterAll(async () => {
    for (const t of deleteTokens) await db.deleteSubmissionByDeleteToken(t);
    await impl.cleanupRateLimits(rateKeys);
    await impl.cleanupEmails(emailTokens);
  });

  it('ping resolves', async () => {
    await expect(db.ping()).resolves.toBeUndefined();
  });

  it('loadContent returns the seeded content for the quiz', async () => {
    const content = await db.loadContent('diagnostic');
    const seed = loadSeedContent();
    // unpublished careers (merged duplicates kept for their id) are never loaded
    expect(content).toEqual({ ...seed, careers: seed.careers.filter((c) => c.published) });
  });

  it('loadContent returns null for an unknown quiz', async () => {
    expect(await db.loadContent('zz_no_such_quiz')).toBeNull();
  });

  it('getCareer returns a published career, null for an unknown id', async () => {
    const seed = loadSeedContent().careers[0];
    expect(await db.getCareer(seed.id)).toEqual(seed);
    expect(await db.getCareer('zz-no-such-career')).toBeNull();
  });

  it('insertSubmission → getSubmissionByPublicToken round-trips the row', async () => {
    const row = await insert();
    expect(row.id).toEqual(expect.any(String));
    expect(row.analysis).toBeNull();
    expect(row.analysis_source).toBe('template');
    expect(row.ai_started_at).toBeNull();
    expect(Number.isNaN(Date.parse(row.created_at))).toBe(false);

    const got = await db.getSubmissionByPublicToken(row.public_token);
    expect(got).toEqual(row);
  });

  it('getSubmissionByPublicToken does not accept the delete token', async () => {
    const row = await insert();
    expect(await db.getSubmissionByPublicToken(row.delete_token)).toBeNull();
    expect(await db.getSubmissionByPublicToken(token())).toBeNull();
  });

  it('deleteSubmissionByDeleteToken returns true then false, and the row is gone', async () => {
    const row = await insert();
    expect(await db.deleteSubmissionByDeleteToken(row.public_token)).toBe(false);
    expect(await db.deleteSubmissionByDeleteToken(row.delete_token)).toBe(true);
    expect(await db.deleteSubmissionByDeleteToken(row.delete_token)).toBe(false);
    expect(await db.getSubmissionByPublicToken(row.public_token)).toBeNull();
  });

  it('deleting a submission removes its email signup and ai_usage', async () => {
    const row = await insert();
    const unsubscribe_token = token();
    emailTokens.push(unsubscribe_token);
    const email = `zz-test-${token().toLowerCase()}@example.com`;
    await db.upsertEmail({ email, consent_text: 'c', lang: 'en', submission_id: row.id, unsubscribe_token });
    await db.logAiUsage({ submission_id: row.id, model: 'm', input_tokens: 1, output_tokens: 2, ok: true });
    expect(await impl.aiUsageCount(db, row.id)).toBe(1);
    expect(await db.deleteSubmissionByDeleteToken(row.delete_token)).toBe(true);
    // the signup is gone, so its token no longer resolves
    expect(await db.eraseEmail(unsubscribe_token)).toBe(false);
    expect(await impl.aiUsageCount(db, row.id)).toBe(0);
  });

  it('logAiUsage / upsertEmail for a deleted submission reject with a foreign-key error', async () => {
    const row = await insert();
    expect(await db.deleteSubmissionByDeleteToken(row.delete_token)).toBe(true);
    const fk = expect.objectContaining({ code: FK_VIOLATION });
    await expect(
      db.logAiUsage({ submission_id: row.id, model: 'm', input_tokens: 1, output_tokens: 1, ok: true }),
    ).rejects.toEqual(fk);
    const t = token();
    emailTokens.push(t);
    const email = `zz-test-${token().toLowerCase()}@example.com`;
    await expect(
      db.upsertEmail({ email, consent_text: 'c', lang: 'en', submission_id: row.id, unsubscribe_token: t }),
    ).rejects.toEqual(fk);
    // nothing was stored: the same address can still sign up without a submission
    expect(await db.upsertEmail({ email, consent_text: 'c', lang: 'en', submission_id: null, unsubscribe_token: t })).toBe(
      'created',
    );
  });

  it('claimAiGeneration: two parallel claims → exactly one wins', async () => {
    const row = await insert();
    const now = new Date();
    const results = await Promise.all([db.claimAiGeneration(row.id, now), db.claimAiGeneration(row.id, now)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const got = await db.getSubmissionByPublicToken(row.public_token);
    expect(got!.ai_started_at).not.toBeNull();
  });

  it('claimAiGeneration: a stale claim (> 2 min) can be retaken, a fresh one cannot', async () => {
    const row = await insert();
    const t0 = new Date();
    expect(await db.claimAiGeneration(row.id, t0)).toBe(true);
    expect(await db.claimAiGeneration(row.id, new Date(t0.getTime() + 60_000))).toBe(false);
    expect(await db.claimAiGeneration(row.id, new Date(t0.getTime() + 3 * 60_000))).toBe(true);
  });

  it('saveAiAnalysis stores the analysis and blocks further claims', async () => {
    const row = await insert();
    const now = new Date();
    expect(await db.claimAiGeneration(row.id, now)).toBe(true);
    const analysis = { opening: 'o', strengths: 's', careerFit: 'c', challenge: 'ch', nextSteps: ['a', 'b'] };
    await db.saveAiAnalysis(row.id, analysis);
    const got = await db.getSubmissionByPublicToken(row.public_token);
    expect(got!.analysis).toEqual(analysis);
    expect(got!.analysis_source).toBe('ai');
    expect(await db.claimAiGeneration(row.id, new Date(now.getTime() + 10 * 60_000))).toBe(false);
  });

  it('claimAiGeneration returns false for an unknown id', async () => {
    expect(await db.claimAiGeneration('00000000-0000-4000-8000-000000000000', new Date())).toBe(false);
  });

  it('upsertEmail: same email twice → created then exists (case/space-insensitive)', async () => {
    const local = `zz-test-${token().toLowerCase()}`;
    const t1 = token();
    const t2 = token();
    emailTokens.push(t1, t2);
    const base = { consent_text: 'I agree', lang: 'fr' as const, submission_id: null };
    expect(await db.upsertEmail({ ...base, email: `${local}@example.com`, unsubscribe_token: t1 })).toBe('created');
    expect(await db.upsertEmail({ ...base, email: `  ${local.toUpperCase()}@Example.COM `, unsubscribe_token: t2 })).toBe(
      'exists',
    );
    // only the first token was stored
    expect(await db.unsubscribe(t2)).toBe(false);
    expect(await db.unsubscribe(t1)).toBe(true);
  });

  it('unsubscribe is idempotent for a valid token; eraseEmail removes the signup', async () => {
    const t = token();
    emailTokens.push(t);
    const email = `zz-test-${token().toLowerCase()}@example.com`;
    await db.upsertEmail({ email, consent_text: 'c', lang: 'en', submission_id: null, unsubscribe_token: t });
    expect(await db.unsubscribe(t)).toBe(true);
    expect(await db.unsubscribe(t)).toBe(true);
    expect(await db.unsubscribe(token())).toBe(false);
    expect(await db.eraseEmail(t)).toBe(true);
    expect(await db.eraseEmail(t)).toBe(false);
    expect(await db.unsubscribe(t)).toBe(false);
    // erased, so the address can sign up again
    const t2 = token();
    emailTokens.push(t2);
    expect(await db.upsertEmail({ email, consent_text: 'c', lang: 'en', submission_id: null, unsubscribe_token: t2 })).toBe(
      'created',
    );
  });

  it('rateLimitHit returns 1, 2, 3 for the same key; other keys/buckets are independent', async () => {
    const key = `zz-test-${token()}`;
    const other = `zz-test-${token()}`;
    rateKeys.push(key, other);
    expect(await db.rateLimitHit('submit', key, 60)).toBe(1);
    expect(await db.rateLimitHit('submit', key, 60)).toBe(2);
    expect(await db.rateLimitHit('submit', key, 60)).toBe(3);
    expect(await db.rateLimitHit('submit', other, 60)).toBe(1);
    expect(await db.rateLimitHit('email', key, 60)).toBe(1);
  });

  it('statsCounts returns raw counts for a dimension, unsuppressed', async () => {
    const bucket = `zz_test_field_${token()}`;
    const row = newRow();
    await insert({ answers: { ...row.answers, field: bucket } });
    const counts = await db.statsCounts('field');
    expect(counts).toContainEqual({ bucket, n: 1 });
  });

  it('statsCounts rejects an unknown dimension', async () => {
    await expect(db.statsCounts('free_text')).rejects.toThrow();
  });

  it('logAiUsage accepts a usage row', async () => {
    const row = await insert();
    await expect(
      db.logAiUsage({ submission_id: row.id, model: 'test-model', input_tokens: 10, output_tokens: 20, ok: false }),
    ).resolves.toBeUndefined();
  });

  it('purgeRateLimits with a past cutoff keeps recent hits', async () => {
    const key = `zz-test-${token()}`;
    rateKeys.push(key);
    expect(await db.rateLimitHit('submit', key, 60)).toBe(1);
    await db.purgeRateLimits(new Date(Date.now() - 24 * 3600_000));
    expect(await db.rateLimitHit('submit', key, 60)).toBe(2);
  });
});

// anonymizeFreeText and purgeRateLimits act on every row older than a cutoff, so against a shared
// database they'd touch rows from parallel test files. Their cutoff semantics are checked on memoryDb.
describe('memoryDb: cutoff-based maintenance', () => {
  it('anonymizeFreeText nulls free_text only on submissions created before the cutoff', async () => {
    const db = memoryDb(loadSeedContent());
    const old = await db.insertSubmission(newRow());
    await db.insertSubmission(newRow({ free_text: null })); // old but nothing to anonymize
    await new Promise((r) => setTimeout(r, 5));
    const cutoff = new Date();
    await new Promise((r) => setTimeout(r, 5));
    const fresh = await db.insertSubmission(newRow());
    expect(await db.anonymizeFreeText(cutoff)).toBe(1);
    expect((await db.getSubmissionByPublicToken(old.public_token))!.free_text).toBeNull();
    expect((await db.getSubmissionByPublicToken(fresh.public_token))!.free_text).toBe('some thoughts');
    expect(await db.anonymizeFreeText(cutoff)).toBe(0);
  });

  it('purgeRateLimits with a future cutoff drops all hits', async () => {
    const db = memoryDb(loadSeedContent());
    expect(await db.rateLimitHit('submit', 'k', 60)).toBe(1);
    expect(await db.rateLimitHit('submit', 'k', 60)).toBe(2);
    await db.purgeRateLimits(new Date(Date.now() + 1000));
    expect(await db.rateLimitHit('submit', 'k', 60)).toBe(1);
  });
});
