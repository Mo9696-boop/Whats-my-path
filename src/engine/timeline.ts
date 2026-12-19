import type { Answers, Timeline } from './types';

/** Used when an answer set has no timeline (submissions made before the question existed). */
export const DEFAULT_TIMELINE: Timeline = 'm6_18';

export function timelineOf(a: Pick<Answers, 'timeline'>): Timeline {
  return a.timeline ?? DEFAULT_TIMELINE;
}
