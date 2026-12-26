import type { Deps } from './handlers/deps';

/** The only events counted: a name and a day, never who, which career or which text. Definitions: docs/metrics.md. */
export const CLIENT_EVENTS = [
  'start',
  'done_short', // result shown, by minutes since the first question
  'done_medium',
  'done_long',
  'refine',
  'fits',
  'rejected',
  'known',
  'compare',
  'action_done',
  'return',
  // « I know which jobs exist for me », 1 to 5: before and after are sent together, so both cover the same answers
  'before_one', 'before_two', 'before_three', 'before_four', 'before_five',
  'after_one', 'after_two', 'after_three', 'after_four', 'after_five',
  'clear_up', 'clear_same', 'clear_down',
  'new_yes', 'new_no', // at least one career was new to the reader
  'reminder', // calendar file for the questions at 90 days
  'bilan', // answers at 90 days (/bilan), then what they say
  'b_talk', 'b_apply', 'b_interview', 'b_none',
  'b_job', 'b_search', 'b_study', 'b_academia', 'b_other',
  'b_in', 'b_near', 'b_out', 'b_unsure',
] as const;
export type Metric = (typeof CLIENT_EVENTS)[number] | 'ai_ok' | 'ai_fallback' | 'tool_ok' | 'tool_fail' | 'ai_capped';

/** The browser asks not to be tracked: nothing is counted, on this side either (privacy.html says so). */
const optedOut = (req: Request) => req.headers.get('dnt') === '1' || req.headers.get('sec-gpc') === '1';

/** Best effort: a counter that fails never changes an answer. */
export async function count(deps: Deps, req: Request, name: Metric): Promise<void> {
  if (optedOut(req)) return;
  try {
    await deps.db.metricHit(name);
  } catch {
    /* ignored */
  }
}
