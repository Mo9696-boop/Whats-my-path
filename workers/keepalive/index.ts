import { supabaseDb, type Db } from '../../src/server/db';
import type { Env } from '../../src/server/env';

// Daily cron: keeps the free Supabase project from pausing, purges old rate-limit rows,
// and anonymises free text past its retention period.

interface KeepaliveEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}

const DAY_MS = 24 * 3600 * 1000;
const RETENTION_MONTHS = 24; // calendar months, not 730 days

/**
 * Order: ping, purge, anonymise. A failing ping means the DB is unreachable, so it throws
 * and the later steps are skipped: the cron run shows as failed in Cloudflare.
 */
export async function runMaintenance(db: Db, now: Date): Promise<{ anonymized: number }> {
  await db.ping();
  await db.purgeRateLimits(new Date(now.getTime() - DAY_MS));
  const cutoff = new Date(now.getTime());
  cutoff.setUTCMonth(cutoff.getUTCMonth() - RETENTION_MONTHS);
  const anonymized = await db.anonymizeFreeText(cutoff);
  return { anonymized };
}

export default {
  async scheduled(_controller: ScheduledController, env: KeepaliveEnv, _ctx: ExecutionContext): Promise<void> {
    const missing = (['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'] as const).filter(
      (k) => typeof env[k] !== 'string' || env[k] === '',
    );
    if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);
    // supabaseDb only reads these two fields; the rest of Env is not needed here
    const db = supabaseDb(env as unknown as Env);
    const { anonymized } = await runMaintenance(db, new Date());
    console.log(`keepalive ok: anonymized ${anonymized} free-text rows`);
  },
};
