import { supabaseDb, type Db } from '../../src/server/db';
import type { Env } from '../../src/server/env';

// Daily cron: keeps the free Supabase project from pausing and applies the retention periods of public/privacy.html.

interface KeepaliveEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}

const DAY_MS = 24 * 3600 * 1000;
/** Calendar months. Change public/privacy.html at the same time. */
export const FREE_TEXT_MONTHS = 12;
export const RESULT_MONTHS = 24; // results, AI analyses, usage logs and e-mail addresses

export interface MaintenanceReport {
  anonymized: number;
  results: number;
  emails: number;
}

function monthsBefore(now: Date, months: number): Date {
  const d = new Date(now.getTime());
  d.setUTCMonth(d.getUTCMonth() - months);
  return d;
}

/**
 * A failing ping means the DB is unreachable, so it throws and the later steps are skipped. The last step counts
 * what should be gone: anything left also throws, and the cron run shows as failed in Cloudflare.
 */
export async function runMaintenance(db: Db, now: Date): Promise<MaintenanceReport> {
  await db.ping();
  await db.purgeRateLimits(new Date(now.getTime() - DAY_MS));
  const textBefore = monthsBefore(now, FREE_TEXT_MONTHS);
  const rowsBefore = monthsBefore(now, RESULT_MONTHS);
  const report = {
    results: await db.deleteOldSubmissions(rowsBefore),
    emails: await db.deleteOldEmails(rowsBefore),
    anonymized: await db.anonymizeFreeText(textBefore),
  };
  const left = await db.countOverdue(textBefore, rowsBefore);
  if (left) throw new Error(`keepalive: ${left} rows past their retention period remain`);
  return report;
}

export default {
  async scheduled(_controller: ScheduledController, env: KeepaliveEnv, _ctx: ExecutionContext): Promise<void> {
    const missing = (['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'] as const).filter(
      (k) => typeof env[k] !== 'string' || env[k] === '',
    );
    if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);
    // supabaseDb only reads these two fields; the rest of Env is not needed here
    const db = supabaseDb(env as unknown as Env);
    const r = await runMaintenance(db, new Date());
    console.log(`keepalive ok: ${r.results} results, ${r.emails} e-mails, ${r.anonymized} free texts removed`);
  },
};
