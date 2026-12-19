import { error, guarded, json } from '../http';
import { suppress } from '../stats';
import { statsMemo } from '../memo';
import type { Deps } from './deps';

// Exactly the dimensions supported by the stats_counts RPC (supabase/migrations/0001_init.sql).
const DIMS = ['profile', 'field', 'edu', 'satisfaction', 'location', 'goals', 'cats'] as const;
const ALLOWED = new Set<string>(DIMS);
const CACHE_SECONDS = 900;

const badDims = () => error('invalid_dims', 'dims must be 1 to 7 distinct allowed dimensions', 400);

type StatsBody = Record<string, ReturnType<typeof suppress>>;

export async function stats(req: Request, deps: Deps): Promise<Response> {
  const raw = new URL(req.url).searchParams.get('dims');
  if (!raw) return badDims();
  const parts = raw.split(',');
  if (parts.some((d) => !ALLOWED.has(d))) return badDims();
  const dims = [...new Set(parts)];
  return guarded('stats', async () => {
    // memo key is order-independent; the response keeps the requested order
    const key = [...dims].sort().join(',');
    const all = (await statsMemo.get(key, deps.now(), async () => {
      const out: StatsBody = {};
      for (const dim of dims) out[dim] = suppress(await deps.db.statsCounts(dim));
      return out;
    })) as StatsBody;
    const out: StatsBody = {};
    for (const dim of dims) out[dim] = all[dim];
    return json(out, 200, CACHE_SECONDS);
  });
}
