import { guarded, json } from '../http';
import { TtlMemo } from '../memo';
import type { Deps } from './deps';

/** Under this many answers, only their number is given: a percentage would mean nothing. */
export const MIN_ANSWERS = 30;
const CACHE_SECONDS = 3600;
const LEVELS = ['one', 'two', 'three', 'four', 'five'];
const NINETY = ['b_talk', 'b_apply', 'b_interview', 'b_none', 'b_job', 'b_search', 'b_study', 'b_academia', 'b_other', 'b_in', 'b_near', 'b_out', 'b_unsure'];
const NAMES = [...LEVELS.flatMap((l) => [`before_${l}`, `after_${l}`]), 'clear_up', 'clear_same', 'clear_down', 'new_yes', 'new_no', 'bilan', ...NINETY];

export const measureMemo = new TtlMemo<Record<string, number>>(CACHE_SECONDS * 1000);

/** GET /api/measure: what the anonymous answers say, good or bad, for the method page. */
export function measure(_req: Request, deps: Deps): Promise<Response> {
  return guarded('measure', async () => {
    const m = await measureMemo.get('all', deps.now(), () => deps.db.metricTotals(NAMES));
    const v = (n: string) => m[n] ?? 0;
    const mean = (when: string) => {
      const n = LEVELS.reduce((s, l) => s + v(`${when}_${l}`), 0);
      return n ? Math.round((LEVELS.reduce((s, l, i) => s + v(`${when}_${l}`) * (i + 1), 0) / n) * 10) / 10 : 0;
    };
    const part = <T extends object>(n: number, body: () => T) => (n < MIN_ANSWERS ? { n } : { n, ...body() });
    return json(
      {
        min: MIN_ANSWERS,
        clarity: part(v('clear_up') + v('clear_same') + v('clear_down'), () => ({ up: v('clear_up'), same: v('clear_same'), down: v('clear_down'), before: mean('before'), after: mean('after') })),
        discovery: part(v('new_yes') + v('new_no'), () => ({ yes: v('new_yes') })),
        ninety: part(v('bilan'), () => Object.fromEntries(NINETY.map((k) => [k.slice(2), v(k)]))),
      },
      200,
      CACHE_SECONDS,
    );
  });
}
