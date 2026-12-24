import type { Answers } from './types';
import { RISK_RANK } from './score';

interface Traits {
  cats: Record<string, number>;
  values: Record<string, number>;
  style: Record<string, number>;
  /** 1 to 4, as in CareerMatch. */
  risk: number;
}

/** What each profile type is made of. Order matters: ties go to the earlier entry. */
const TYPES: { id: string; cats: Record<string, number>; values: Record<string, number>; style: Record<string, number>; risk: number }[] = [
  { id: 'deep_scientist', cats: { bench: 4, design: 3 }, values: { intellectual: 3, reputation: 1 }, style: { independent: 2, small_team: 1 }, risk: 1 },
  { id: 'data_thinker', cats: { data: 5, synthesis: 1 }, values: { financial: 1, impact: 1 }, style: { independent: 1 }, risk: 2 },
  { id: 'storyteller', cats: { communication: 5, writing: 3 }, values: { teaching: 3, impact: 1 }, style: { stakeholders: 1 }, risk: 2 },
  { id: 'strategic_mind', cats: { strategy: 5, data: 1 }, values: { financial: 3, building: 1 }, style: { leading: 2 }, risk: 3 },
  { id: 'bridge_builder', cats: { partnerships: 5, communication: 2 }, values: { impact: 2 }, style: { stakeholders: 3, small_team: 1 }, risk: 3 },
  { id: 'knowledge_architect', cats: { synthesis: 5, writing: 3 }, values: { intellectual: 2, reputation: 2 }, style: { independent: 2 }, risk: 1 },
  { id: 'entrepreneur', cats: { strategy: 2, partnerships: 2 }, values: { building: 4 }, style: {}, risk: 4 },
  { id: 'research_orchestrator', cats: { ops: 4, partnerships: 1 }, values: { reputation: 1, stability: 1 }, style: { leading: 4 }, risk: 2 },
];

/** Cosine similarity of two sparse vectors, 0 when one is empty. */
function cosine(a: Record<string, number>, b: Record<string, number>): number {
  const norm = (v: Record<string, number>) => Math.sqrt(Object.values(v).reduce((n, x) => n + x * x, 0));
  const d = norm(a) * norm(b);
  return d ? Object.entries(a).reduce((n, [k, x]) => n + x * (b[k] ?? 0), 0) / d : 0;
}

function affinity(t: (typeof TYPES)[number], x: Traits): number {
  const risk = 1 - Math.abs(t.risk - x.risk) / 3;
  return 5 * cosine(t.cats, x.cats) + 2 * cosine(t.values, x.values) + 2 * cosine(t.style, x.style) + (t.risk === 4 ? 2.5 : 1) * risk;
}

const flags = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, 1]));

/** A second type closer than this to the first one is named too. */
const MIXED_GAP = 0.6;

/**
 * A summary of the stated preferences, best fit first, and a second type when the answers do not separate them. It is
 * not a psychological measure. The ranking of careers never feeds it: it could only confirm itself.
 */
export function profileTypes(a: Answers): string[] {
  const own: Traits = {
    cats: flags(a.cats),
    values: flags(a.values),
    style: a.workstyle === 'flexible' ? {} : { [a.workstyle]: 1 },
    risk: RISK_RANK[a.risk] ?? 2,
  };
  const s = TYPES.map((t) => ({ id: t.id, s: affinity(t, own) })).sort((x, y) => y.s - x.s);
  return s[0].s - s[1].s < MIXED_GAP ? [s[0].id, s[1].id] : [s[0].id];
}

export const pickProfileType = (a: Answers): string => profileTypes(a)[0];
