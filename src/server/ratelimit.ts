import type { Deps } from './handlers/deps';

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

type Bucket = 'submit' | 'ai' | 'email' | 'tools' | 'jobs' | 'owner';
const HOUR = 3600;
const DAY = 24 * HOUR;

/** Per isolate: a caller already over a limit is refused for a minute without writing to the database again. */
const refusedUntil = new Map<string, number>();
const REFUSAL_MS = 60_000;
const MAX_REMEMBERED = 5000;

async function hit(deps: Deps, bucket: string, key: string, windowSec: number, limit: number): Promise<boolean> {
  const id = `${bucket}:${key}`;
  const now = deps.now().getTime();
  if ((refusedUntil.get(id) ?? 0) > now) return false;
  const ok = (await deps.db.rateLimitHit(bucket, key, windowSec)) <= limit;
  if (!ok) {
    if (refusedUntil.size >= MAX_REMEMBERED) refusedUntil.clear();
    refusedUntil.set(id, now + REFUSAL_MS);
  }
  return ok;
}

/**
 * Records a hit and returns true if still within the hourly limit. The raw IP is never stored. A whole laboratory can
 * share one address, so these limits are wide; globalLimit is what protects the AI quotas.
 */
export async function rateLimit(deps: Deps, req: Request, bucket: Bucket, limitPerHour: number): Promise<boolean> {
  if (!deps.env.RATE_LIMIT_SALT) throw new Error('RATE_LIMIT_SALT is not set');
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  return hit(deps, bucket, await sha256Hex(ip + deps.env.RATE_LIMIT_SALT), HOUR, limitPerHour);
}

export const DEFAULT_DAILY = { ai: 150, tools: 300 } as const;

/** Site-wide cap over 24 hours, whoever asks. AI_DAILY_LIMIT and TOOLS_DAILY_LIMIT override it; 0 stops that use of the AI. */
export async function globalLimit(deps: Deps, kind: keyof typeof DEFAULT_DAILY): Promise<boolean> {
  const set = kind === 'ai' ? deps.env.AI_DAILY_LIMIT : deps.env.TOOLS_DAILY_LIMIT;
  const limit = set && /^\d{1,6}$/.test(set) ? Number(set) : DEFAULT_DAILY[kind];
  return limit > 0 && hit(deps, `${kind}-day`, 'all', DAY, limit);
}

/** Test hook. */
export function resetRefusals(): void {
  refusedUntil.clear();
}
