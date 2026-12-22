import type { Answers, Career, CareerLevel, ScoredCareer } from './types';
import { activeGoals } from './goals';

const EDU_RANK: Record<string, number> = { ms: 0, mg: 1, ps: 2, pg: 3, pd: 4 };

/** Category weight: 60 points when every category the user picked and every category of the career match. */
const CATEGORY_POINTS = 60;
/** The user's research field is listed for the career, or the career is open to every field. */
export const FIELD_BONUS = 10;
/** The career is specific to other fields. `other` (interdisciplinary) is never penalised. */
export const FIELD_PENALTY = -30;
/** Points lost per education rank above the career's max_stage (technician roles for a PhD, for instance). */
export const OVERQUALIFIED_PENALTY = 15;
/** At most this many careers of one sector in the top 5, so the first screen shows distinct paths. */
export const TOP_SECTOR_CAP = 2;
const TOP = 5;
/** Sectors with many permanent posts in large, regulated organisations (the « stability » value). */
const STABLE_SECTORS = new Set(['quality-regulatory', 'bioproduction', 'energy-environment']);
/** Careers at or under this score are not shown at all. */
const MIN_SCORE = 15;

/**
 * Level thresholds. « Très bon choix » needs a rank in the top 3 and a strong score (two of the
 * user's categories on a 3-category career, a goal, the stage and the field already give about 94);
 * the first career also gets it from a lower score, so a coherent profile always has one. Typical
 * profiles get 1 to 3 « très bons choix ».
 */
export const LEVEL_TOP_MIN = 90;
export const LEVEL_FIRST_MIN = 70;
export const LEVEL_TOP_MAX_RANK = 3;
export const LEVEL_GOOD_MIN = 70;

export function fieldTerm(field: string, careerFields: string[] | undefined): number {
  const fields = careerFields ?? ['any'];
  if (fields.includes('any') || fields.includes(field)) return FIELD_BONUS;
  if (field === 'other') return 0;
  return FIELD_PENALTY;
}

interface Scored extends ScoredCareer {
  goalMatch: boolean;
  valueBonus: number;
  /** The career is open to the user's research field (or to every field). */
  fieldMatch: boolean;
  order: number;
}

export function scoreCareers(a: Answers, careers: Career[]): ScoredCareer[] {
  const cats = new Set(a.cats);
  const goals = new Set(activeGoals(a.goals));
  const values = new Set(a.values);
  const ur = EDU_RANK[a.edu] || 0;
  const hasOpen = goals.has('open');

  const sectorOf = new Map(careers.map((j) => [j.id, j.sector]));
  const sorted = careers
    .filter((j) => j.published)
    .map((j, order): Scored => {
      const mc = j.categories.filter((c) => cats.has(c));
      if (!mc.length) return { id: j.id, score: 0, matchedCategories: mc, goalMatch: false, valueBonus: 0, fieldMatch: false, order };
      // Geometric mean of the two coverage ratios: a career with a single category no longer gets
      // the full 60 points for matching one of the user's several picks.
      const ss = (CATEGORY_POINTS * mc.length) / Math.sqrt(j.categories.length * cats.size);
      const goalMatch = j.goals.some((g) => goals.has(g));
      const gs = goalMatch || hasOpen ? 25 : j.goals.includes('open') && goals.size > 0 ? 5 : 0;
      const es = ur >= j.min_stage ? 10 : Math.max(0, 10 - (j.min_stage - ur) * 5);
      const over = Math.max(0, ur - (j.max_stage ?? 4)) * OVERQUALIFIED_PENALTY;
      let vb = 0;
      if (values.has('intellectual') && j.goals.includes('rd')) vb += 4;
      if (values.has('financial') && (j.sector === 'innovation-ip-funding' || j.goals.includes('consulting'))) vb += 4;
      if (values.has('teaching') && j.categories.includes('communication')) vb += 3;
      if (values.has('building') && j.goals.includes('startup')) vb += 4;
      if (values.has('stability') && STABLE_SECTORS.has(j.sector)) vb += 2;
      const fs = fieldTerm(a.field, j.fields);
      return {
        id: j.id,
        score: Math.round(ss + gs + es + vb + fs - over),
        matchedCategories: mc,
        goalMatch,
        valueBonus: vb,
        fieldMatch: fs === FIELD_BONUS,
        order,
      };
    })
    .filter((j) => j.score > MIN_SCORE)
    .sort(
      (x, y) =>
        y.score - x.score ||
        Number(y.fieldMatch) - Number(x.fieldMatch) ||
        Number(y.goalMatch) - Number(x.goalMatch) ||
        y.valueBonus - x.valueBonus ||
        x.order - y.order,
    );
  return diversifyTop(sorted, (id) => sectorOf.get(id) ?? '').map(({ id, score, matchedCategories }) => ({ id, score, matchedCategories }));
}

/**
 * Keeps at most TOP_SECTOR_CAP careers of one sector in the top 5: a career that would exceed the cap
 * waits just after the top 5, in its original order. Everything after the top 5 keeps the score order.
 */
export function diversifyTop<T extends { id: string }>(sorted: T[], sectorOf: (id: string) => string): T[] {
  const top: T[] = [];
  const waiting: T[] = [];
  const count = new Map<string, number>();
  let i = 0;
  for (; i < sorted.length && top.length < TOP; i++) {
    const s = sectorOf(sorted[i].id);
    const n = count.get(s) ?? 0;
    if (n < TOP_SECTOR_CAP) {
      top.push(sorted[i]);
      count.set(s, n + 1);
    } else waiting.push(sorted[i]);
  }
  return [...top, ...waiting, ...sorted.slice(i)];
}

/** Level shown instead of a percentage, from the score and the rank (0-based) in the sorted list. */
export function careerLevel(score: number, rank: number): CareerLevel {
  if (rank < LEVEL_TOP_MAX_RANK && (score >= LEVEL_TOP_MIN || (rank === 0 && score >= LEVEL_FIRST_MIN))) return 'top';
  if (score >= LEVEL_GOOD_MIN) return 'good';
  return 'explore';
}
