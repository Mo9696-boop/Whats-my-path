import { searchOffers, type JobOffer } from '../adzuna';
import { safeReason } from '../ai/provider';
import { isCareerId } from '../career-sheet';
import { error, guarded, json } from '../http';
import { TtlMemo } from '../memo';
import { rateLimit } from '../ratelimit';
import type { Deps } from './deps';
import type { Params } from './content';

const JOBS_LIMIT_PER_HOUR = 30;
const TTL_MS = 3 * 3600 * 1000;
export const jobsMemo = new TtlMemo<JobOffer[]>(TTL_MS);

/** GET /api/jobs/<career id>: current offers for a career, 404 while no Adzuna key is configured. */
export function careerJobs(req: Request, deps: Deps, params: Params): Promise<Response> {
  return guarded('jobs.list', async () => {
    const { ADZUNA_APP_ID: id, ADZUNA_APP_KEY: key } = deps.env;
    const sheet = id && key && isCareerId(params.id) ? await deps.careerSheet?.(params.id) : null;
    if (!id || !key || !sheet) return error('not_found', 'no offers', 404);
    if (!(await rateLimit(deps, req, 'jobs', JOBS_LIMIT_PER_HOUR))) return error('rate_limited', 'too many requests', 429);
    try {
      const jobs = await jobsMemo.get(sheet.id, deps.now(), () => searchOffers(id, key, sheet.search));
      return json({ jobs }, 200, TTL_MS / 1000);
    } catch (e) {
      console.error('[jobs.adzuna] failed:', safeReason(e));
      return error('unavailable', 'offers unavailable', 503);
    }
  });
}
