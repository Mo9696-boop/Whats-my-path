import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryDb } from '../../src/server/memory-db';
import { newToken } from '../../src/server/tokens';
import type { NewSubmission } from '../../src/server/db';
import { loadSeedContent } from '../helpers/content';
import worker, { runMaintenance } from '../../workers/keepalive/index';

const NOW = new Date('2026-12-18T06:00:00.000Z');
const HOUR = 3600_000;

afterEach(() => vi.useRealTimers());

async function addSubmission(db: ReturnType<typeof memoryDb>, at: Date, freeText: string | null) {
  vi.setSystemTime(at);
  return db.insertSubmission({
    public_token: newToken(),
    delete_token: newToken(),
    quiz_id: 'diagnostic',
    quiz_version: 1,
    answers: {} as NewSubmission['answers'],
    free_text: freeText,
    profile_type: 'x',
    career_scores: [],
    result_snapshot: {} as NewSubmission['result_snapshot'],
    lang: 'en',
  });
}

describe('runMaintenance', () => {
  it('pings once, purges rate limits older than 24h, keeps newer ones', async () => {
    vi.useFakeTimers();
    const db = memoryDb(loadSeedContent());
    const ping = vi.spyOn(db, 'ping');
    vi.setSystemTime(new Date(NOW.getTime() - 25 * HOUR));
    await db.rateLimitHit('b', 'k', 10 * 24 * 3600);
    vi.setSystemTime(new Date(NOW.getTime() - 23 * HOUR));
    await db.rateLimitHit('b', 'k', 10 * 24 * 3600);

    const res = await runMaintenance(db, NOW);
    expect(ping).toHaveBeenCalledTimes(1);
    expect(res.anonymized).toBe(0);

    vi.setSystemTime(NOW);
    // 23h-old row kept + this new hit = 2; the 25h-old row is gone
    expect(await db.rateLimitHit('b', 'k', 10 * 24 * 3600)).toBe(2);
  });

  it('anonymises free text older than 12 calendar months, keeps 11-month-old text', async () => {
    vi.useFakeTimers();
    const db = memoryDb(loadSeedContent());
    const old = await addSubmission(db, new Date('2025-11-18T06:00:00.000Z'), 'old words'); // 13 months
    const recent = await addSubmission(db, new Date('2026-01-18T06:00:00.000Z'), 'recent words'); // 11 months

    const res = await runMaintenance(db, NOW);
    expect(res.anonymized).toBe(1);
    expect((await db.getSubmissionByPublicToken(old.public_token))!.free_text).toBeNull();
    expect((await db.getSubmissionByPublicToken(recent.public_token))!.free_text).toBe('recent words');
  });

  it('deletes results older than 24 calendar months, keeps 23-month-old ones', async () => {
    vi.useFakeTimers();
    const db = memoryDb(loadSeedContent());
    const old = await addSubmission(db, new Date('2024-11-18T06:00:00.000Z'), null); // 25 months
    const recent = await addSubmission(db, new Date('2025-01-18T06:00:00.000Z'), null); // 23 months
    expect((await runMaintenance(db, NOW)).results).toBe(1);
    expect(await db.getSubmissionByPublicToken(old.public_token)).toBeNull();
    expect(await db.getSubmissionByPublicToken(recent.public_token)).not.toBeNull();
  });

  it('propagates a failing ping and skips the remaining steps', async () => {
    const db = memoryDb(loadSeedContent());
    const purge = vi.spyOn(db, 'purgeRateLimits');
    db.ping = async () => {
      throw new Error('unreachable');
    };
    await expect(runMaintenance(db, NOW)).rejects.toThrow('unreachable');
    expect(purge).not.toHaveBeenCalled();
  });
});

describe('scheduled handler', () => {
  it('fails clearly, naming only the missing secrets', async () => {
    const run = worker.scheduled({} as ScheduledController, { SUPABASE_URL: 'https://x.supabase.co' } as never, {} as ExecutionContext);
    await expect(run).rejects.toThrow('Missing environment variables: SUPABASE_SERVICE_ROLE_KEY');
  });
});
