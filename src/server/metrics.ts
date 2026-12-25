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
  'useful_yes',
  'useful_no',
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
