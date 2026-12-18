import { error, json } from '../http';
import { suppress } from '../stats';
import type { Deps } from './deps';

// Exactly the dimensions supported by the stats_counts RPC (supabase/migrations/0001_init.sql).
const DIMS = ['profile', 'field', 'edu', 'satisfaction', 'location', 'goals', 'cats'] as const;
const ALLOWED = new Set<string>(DIMS);

const badDims = () => error('invalid_dims', 'dims must be 1 to 7 distinct allowed dimensions', 400);

export async function stats(req: Request, deps: Deps): Promise<Response> {
  const raw = new URL(req.url).searchParams.get('dims');
  if (!raw) return badDims();
  const parts = raw.split(',');
  if (parts.some((d) => !ALLOWED.has(d))) return badDims();
  const dims = [...new Set(parts)];
  try {
    const out: Record<string, ReturnType<typeof suppress>> = {};
    for (const dim of dims) out[dim] = suppress(await deps.db.statsCounts(dim));
    return json(out, 200, 900);
  } catch {
    return error('internal', 'Something went wrong', 500);
  }
}
