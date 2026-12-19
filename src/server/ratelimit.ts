import type { Deps } from './handlers/deps';

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Records a hit and returns true if still within the hourly limit. The raw IP is never stored. */
export async function rateLimit(
  deps: Deps,
  req: Request,
  bucket: 'submit' | 'ai' | 'email',
  limitPerHour: number,
): Promise<boolean> {
  if (!deps.env.RATE_LIMIT_SALT) throw new Error('RATE_LIMIT_SALT is not set');
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  const keyHash = await sha256Hex(ip + deps.env.RATE_LIMIT_SALT);
  const hits = await deps.db.rateLimitHit(bucket, keyHash, 3600);
  return hits <= limitPerHour;
}
