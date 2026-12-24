import matchSeed from '../../content/seed/career-match.json';
import type { Career } from './types';

/**
 * What a career is made of, rated from its page (week, skills, typical job ad): see docs/matching.md.
 * It ships with the code, like the sectors: the ranking never depends on a second database read.
 */
export interface CareerMatch {
  /** 3 core of the week, 2 regular, 1 occasional. */
  cats: Record<string, number>;
  /** 2 natural background, 1 credible background; a field that is absent is foreign to the career. */
  fields: Record<string, number>;
  /** 2 dominant, 1 present. */
  style: Record<string, number>;
  /** 1 very stable to 4 a bet. */
  risk: number;
  /** Option ids of the « know » question: core = required, plus = appreciated. */
  skills: { id: string; k: 'core' | 'plus' }[];
}

const MATCH = matchSeed as unknown as Record<string, CareerMatch>;

/** Unrated careers (retired ones, test data) fall back to their catalogue lists, every item weighing the same. */
export function matchOf(c: Career): CareerMatch {
  return (
    (Object.hasOwn(MATCH, c.id) ? MATCH[c.id] : undefined) ?? {
      cats: Object.fromEntries(c.categories.map((k) => [k, 3])),
      fields: Object.fromEntries((c.fields ?? ['any']).map((f) => [f, 2])),
      style: {},
      risk: 2,
      skills: [],
    }
  );
}
