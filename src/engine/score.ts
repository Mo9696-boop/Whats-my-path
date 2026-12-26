import type { Answers, Career, CareerLevel, Parts, ScoredCareer } from './types';
import { activeGoals } from './goals';
import { fieldRating } from './fields';
import { lacksDiploma, readinessOf, type Readiness } from './access';
import { matchOf, type CareerMatch } from './match';

/** Only used for posts meant for a lower level of study (max_stage). */
const EDU_RANK: Record<string, number> = { ms: 0, mg: 1, ps: 2, pg: 3, pd: 4 };
export const RISK_RANK: Record<string, number> = { stable: 1, moderate: 2, ambiguity: 3, bigswings: 4 };

/** Points when the week of the career is made of exactly what the user picked. */
const CATEGORY_POINTS = 45;
/** The field is the natural background of the career, or a credible one. */
export const FIELD_CORE = 14;
export const FIELD_POSSIBLE = 6;
/** The career names no natural background: every listed field is equally credible. */
export const FIELD_OPEN = 8;
/** The career is specific to other fields. `other` (interdisciplinary) is never penalised. */
export const FIELD_PENALTY = -30;
/** Points when the user ticked every skill the career asks for. Half of them when the question was skipped. */
export const SKILL_POINTS = 16;
const STYLE_POINTS = 10;
const RISK_POINTS = 7;
/** What being hired today is worth in the ranking. Interests decide first: these points only separate close careers. */
export const ACCESS_POINTS = { ready: 8, unknown: 4, prepare: 3, longer: -12 } as const;
/** A named speciality nobody has confirmed: the broad field is right, the degree may well not be. Confirmed, it is a strong sign. */
const SPECIALTY_POINTS = { true: 6, false: 0, null: -12 } as const;
/** In France without working French, a career spent writing or talking with people: out of reach for now, whatever else fits. */
const LANGUAGE_PENALTY = 12;
/** Extra cost of what remains to learn for someone who needs a job now, or within three months. */
const HURRY: Record<string, Record<Readiness['effort'], number>> = { now: { low: 0, medium: 6, high: 14 }, m3: { low: 0, medium: 2, high: 8 } };
/** At most this many longer-term careers among the first three, when others are worth showing. */
export const MAX_LONGER_FIRST = 1;
const FIRST = 3;
/** A longer-term career leaves its place only to one that still reaches this score. */
const WORTH_SHOWING = 45;
/** Points lost per education rank above the career's max_stage (technician roles for a PhD, for instance). */
export const OVERQUALIFIED_PENALTY = 15;
/** Two careers closer than this are shown as equivalent: the answers do not separate them. */
export const TIE_GAP = 0.5;
/** Beyond this many careers of one sector in the top 5, other sectors go first, so the first screen shows distinct paths… */
export const TOP_SECTOR_CAP = 2;
/** …as long as they are not clearly weaker: variety never costs more than this many points. */
export const VARIETY_GAP = 5;
const TOP = 5;
/** Sectors with many permanent posts in large, regulated organisations (the « stability » value). */
const STABLE_SECTORS = new Set(['quality-regulatory', 'bioproduction', 'energy-environment']);
/** Careers at or under this score are not shown at all. */
const MIN_SCORE = 15;

/**
 * Level thresholds. « Très bon choix » needs a rank in the top 3 and a strong score; the first career
 * also gets it from a lower score, so a coherent profile always has one. Typical profiles get 1 to 3.
 */
export const LEVEL_TOP_MIN = 90;
export const LEVEL_FIRST_MIN = 70;
export const LEVEL_TOP_MAX_RANK = 3;
export const LEVEL_GOOD_MIN = 70;

export function fieldTerm(field: string, fields: CareerMatch['fields']): number {
  const r = fieldRating(field, fields);
  if (r === 2) return Object.values(fields).includes(2) ? FIELD_CORE : FIELD_OPEN;
  if (r === 1) return field === 'other' && !fields.other && !fields.any ? 0 : FIELD_POSSIBLE;
  return FIELD_PENALTY;
}

/** Share of the skills the career asks for that the user has: a required one counts double. */
export function skillTerm(know: string[] | undefined, skills: CareerMatch['skills']): number {
  if (!know?.length || !skills.length) return SKILL_POINTS / 2;
  const w = (s: CareerMatch['skills'][number]) => (s.k === 'core' ? 2 : 1);
  const total = skills.reduce((n, s) => n + w(s), 0);
  return (SKILL_POINTS * skills.reduce((n, s) => n + (know.includes(s.id) ? w(s) : 0), 0)) / total;
}

function specialtyPoints(r: Readiness): number {
  const q = r.requirements.find((x) => x.kind === 'specialty');
  return q ? SPECIALTY_POINTS[`${q.ok}` as 'true' | 'false' | 'null'] : 0;
}

export interface RankedCareer extends ScoredCareer {
  parts: Parts;
  readiness: Readiness;
}

interface Scored extends RankedCareer {
  goalMatch: boolean;
  valueBonus: number;
  order: number;
}

export function scoreCareers(a: Answers, careers: Career[]): ScoredCareer[] {
  return rankCareers(a, careers).map(({ id, score, matchedCategories }) => ({ id, score, matchedCategories }));
}

/** The ranking with everything needed to explain it. */
export function rankCareers(a: Answers, careers: Career[]): RankedCareer[] {
  const cats = new Set(a.cats);
  const goals = new Set(activeGoals(a.goals));
  const values = new Set(a.values);
  const ur = EDU_RANK[a.edu] || 0;
  const hasOpen = goals.has('open');

  const sectorOf = new Map(careers.map((j) => [j.id, j.sector]));
  const sorted = careers
    .filter((j) => j.published)
    .map((j, order): Scored => {
      const m = matchOf(j);
      const mc = Object.keys(m.cats).filter((c) => cats.has(c));
      const readiness = readinessOf(a, j);
      if (!mc.length) return { id: j.id, score: 0, matchedCategories: mc, goalMatch: false, valueBonus: 0, order, readiness, parts: { cats: 0, goals: 0, way: 0, field: 0, skills: 0, access: 0 } };
      // cosine between the picks and the week: a career is not favoured for having few or many activities
      const norm = Math.sqrt(Object.values(m.cats).reduce((n, w) => n + w * w, 0) * cats.size);
      const ss = (CATEGORY_POINTS * mc.reduce((n, c) => n + m.cats[c], 0)) / norm;
      const hits = j.goals.filter((g) => goals.has(g)).length;
      const goalMatch = hits > 0;
      const gs = goalMatch ? 18 + (4 * hits) / Math.sqrt(j.goals.length * goals.size) : hasOpen ? 18 : j.goals.includes('open') && goals.size > 0 ? 4 : 0;
      const over = Math.max(0, ur - (j.max_stage ?? 4)) * OVERQUALIFIED_PENALTY;
      const st = a.workstyle === 'flexible' ? STYLE_POINTS / 2 : (STYLE_POINTS * (m.style[a.workstyle] ?? 0)) / 2;
      const rs = RISK_POINTS * (1 - Math.abs((RISK_RANK[a.risk] ?? 2) - m.risk) / 3);
      let vb = 0;
      if (values.has('intellectual') && j.goals.includes('rd')) vb += 3;
      if (values.has('financial') && (j.sector === 'innovation-ip-funding' || j.goals.includes('consulting'))) vb += 3;
      if (values.has('teaching')) vb += m.cats.communication ?? 0;
      if (values.has('building') && j.goals.includes('startup')) vb += 3;
      if (values.has('stability') && (STABLE_SECTORS.has(j.sector) || m.risk === 1)) vb += 3;
      const parts: Parts = {
        cats: ss,
        goals: gs,
        way: st + rs + vb,
        field: fieldTerm(a.field, m.fields),
        skills: skillTerm(a.know, m.skills),
        access: ACCESS_POINTS[readiness.status] + specialtyPoints(readiness) - (HURRY[a.prep ?? '']?.[readiness.effort] ?? 0) - (readiness.requirements.some((x) => x.kind === 'french') ? LANGUAGE_PENALTY : 0) - over,
      };
      const total = Object.values(parts).reduce((n, p) => n + p, 0);
      return { id: j.id, score: Math.round(total * 10) / 10, matchedCategories: mc, goalMatch, valueBonus: vb, order, readiness, parts };
    })
    .filter((j) => j.score > MIN_SCORE)
    .sort(
      (x, y) =>
        y.score - x.score ||
        Number(y.goalMatch) - Number(x.goalMatch) ||
        y.valueBonus - x.valueBonus ||
        x.order - y.order,
    );
  return reachableFirst(diversifyTop(sorted, (id) => sectorOf.get(id) ?? '')).map(({ id, score, matchedCategories, parts, readiness }) => ({ id, score, matchedCategories, parts, readiness }));
}

/** The person would first need a whole doctorate: not a career to put forward to a master's graduate. */
const needsDoctorate = (r: Readiness) => r.status === 'longer' && r.requirements.some((x) => x.kind === 'degree' && x.degree === 'phd' && !x.ok);

/**
 * The first career is one the person can get to, and never one resting on a diploma they have not said they hold;
 * at most one of the first three is a longer-term one.
 */
function reachableFirst(list: Scored[]): Scored[] {
  const out = [...list];
  let longer = 0;
  for (let i = 0; i < Math.min(FIRST, out.length); i++) {
    if (out[i].readiness.status !== 'longer') continue;
    if (i > 0 && longer < MAX_LONGER_FIRST && !needsDoctorate(out[i].readiness)) {
      longer++;
      continue;
    }
    const other = out.findIndex((c, k) => k > i && c.readiness.status !== 'longer' && c.score >= WORTH_SHOWING);
    if (other < 0) longer++;
    else out.splice(i, 0, ...out.splice(other, 1));
  }
  if (out[0] && lacksDiploma(out[0].readiness)) {
    const free = (c: Scored) => !lacksDiploma(c.readiness) && c.readiness.status !== 'longer';
    const other = out.findIndex((c) => free(c) && c.score >= WORTH_SHOWING);
    const any = other < 0 ? out.findIndex(free) : other;
    if (any > 0) out.unshift(...out.splice(any, 1));
  }
  return out;
}

/**
 * Keeps the top 5 varied: beyond TOP_SECTOR_CAP careers of one sector, the next career of another sector goes
 * first, unless it is more than VARIETY_GAP points behind. Everything after the top 5 keeps the score order.
 */
export function diversifyTop<T extends { id: string; score: number }>(sorted: T[], sectorOf: (id: string) => string): T[] {
  const top: T[] = [];
  const rest = [...sorted];
  while (top.length < TOP && rest.length) {
    const other = rest.findIndex((c) => top.filter((x) => sectorOf(x.id) === sectorOf(c.id)).length < TOP_SECTOR_CAP);
    const pick = other > 0 && rest[0].score - rest[other].score <= VARIETY_GAP ? other : 0;
    top.push(...rest.splice(pick, 1));
  }
  return [...top, ...rest];
}

/** Level shown instead of a percentage, from the score and the rank (0-based) in the sorted list. */
export function careerLevel(score: number, rank: number): CareerLevel {
  if (rank < LEVEL_TOP_MAX_RANK && (score >= LEVEL_TOP_MIN || (rank === 0 && score >= LEVEL_FIRST_MIN))) return 'top';
  if (score >= LEVEL_GOOD_MIN) return 'good';
  return 'explore';
}
