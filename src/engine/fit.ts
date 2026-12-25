import type { Answers, Career, CareerFit, Parts } from './types';
import type { Requirement } from './access';
import { accessOf, lacksDiploma, readinessOf } from './access';
import { activeGoals } from './goals';
import { matchOf } from './match';
import { mainTask } from './plan-data';
import { RISK_RANK, type RankedCareer } from './score';

/** Interest is judged on the wishes alone: activities, directions, values, way of working. Out of about 90 points. */
export const INTEREST_HIGH = 62;
export const INTEREST_MID = 45;

const interestOf = (p: Parts) => p.cats + p.goals + p.way;

/** Reasons that come from the answers, the most telling first: two activities at most, the skills held, then direction, background, the rest. */
function whyOf(a: Answers, c: Career): string[] {
  const m = matchOf(c);
  const out = a.cats
    .filter((k) => (m.cats[k] ?? 0) >= 2)
    .sort((x, y) => m.cats[y] - m.cats[x])
    .slice(0, 2)
    .map((k) => `cat:${k}:${m.cats[k]}`);
  // skills the ads require and the person says they have
  const held = m.skills.filter((s) => s.k === 'core' && a.know?.includes(s.id)).map((s) => s.id);
  if (held.length) out.push(`skill:${held.slice(0, 3).join('+')}`);
  const goal = activeGoals(a.goals).find((g) => g !== 'open' && c.goals.includes(g));
  if (goal) out.push(`goal:${goal}`);
  if (m.fields[a.field] === 2) out.push('field:core');
  if ((m.style[a.workstyle] ?? 0) >= 2) out.push(`style:${a.workstyle}`);
  if (RISK_RANK[a.risk] === m.risk) out.push(`risk:${a.risk}`);
  if (!out.length) out.push(...a.cats.filter((k) => m.cats[k]).slice(0, 1).map((k) => `cat:${k}`));
  return out;
}

const FIRST_LIMITS: Requirement['kind'][] = ['credential', 'field', 'specialty', 'degree', 'team', 'exp', 'french', 'skills'];

function limitOf(a: Answers, c: Career, req: Requirement[]): string {
  // what is known to be missing first, then what the answers leave open, then what the person may not like
  if (lacksDiploma({ requirements: req })) return 'credential';
  for (const ok of [false, null]) {
    const hit = FIRST_LIMITS.find((k) => req.some((r) => r.kind === k && r.ok === ok && !(r.kind === 'credential' && !r.always && !r.title)));
    if (hit) return hit;
  }
  const m = matchOf(c);
  if (a.mobility === 'remote' && ((m.cats.bench ?? 0) >= 2 || (m.cats.ops ?? 0) >= 3)) return 'remote';
  if ((RISK_RANK[a.risk] ?? 2) + 2 <= m.risk) return 'risk';
  if (a.workstyle !== 'flexible' && Object.values(m.style).includes(2) && !m.style[a.workstyle]) return 'style';
  if (req.some((r) => r.kind === 'credential')) return 'credential';
  if (req.some((r) => r.kind === 'field')) return 'field';
  if (a.mobility === 'local') return 'region';
  if (req.some((r) => r.kind === 'skills' && r.missing.length)) return 'skills';
  return accessOf(c).mixed ? 'mixed' : 'ads';
}

/** Below this many years asked, the beginner ads of the career itself are the first step. */
const OWN_ADS_YEARS = 1;
const missesExp = (req: Requirement[]) => req.some((r) => r.kind === 'exp' && r.ok === false);

/** The first post to look for when experience is missing: a neighbour the person can enter, or the beginner ads of the career itself. */
export function firstPost(a: Answers, c: Career, status: CareerFit['status'], req: Requirement[], byId: Map<string, Career>): Career | undefined {
  if (status !== 'longer' && !missesExp(req)) return undefined;
  const own = status !== 'longer' && !lacksDiploma({ requirements: req }) ? c : undefined;
  if (own && accessOf(c).years <= OWN_ADS_YEARS) return own;
  const near = accessOf(c).bridge.map((id) => byId.get(id)).filter((x): x is Career => !!x);
  const seen = new Set([c.id]);
  const steps = [...near, ...near.flatMap((x) => accessOf(x).bridge.map((id) => byId.get(id)))]
    .filter((x): x is Career => !!x && !seen.has(x.id) && !!seen.add(x.id))
    .map((x) => ({ x, r: readinessOf(a, x) }));
  return (steps.find((s) => s.r.status === 'ready') ?? steps.find((s) => s.r.status === 'prepare' && !missesExp(s.r.requirements)))?.x ?? own ?? steps.find((s) => s.r.status === 'prepare')?.x;
}

function nextOf(a: Answers, c: Career, status: CareerFit['status'], req: Requirement[], first?: Career): string {
  if (status === 'unknown') {
    const asked: Partial<Record<Requirement['kind'], unknown>> = { exp: a.exp, team: a.lead, credential: a.creds, specialty: a.spec, skills: a.know?.length };
    return req.some((r) => r.ok === null && r.kind in asked && !asked[r.kind]) ? 'answer' : 'check';
  }
  if (status === 'ready') return 'offer';
  if (status !== 'longer' && lacksDiploma({ requirements: req })) return 'check';
  if (first && first !== c) return `career:${first.id}`;
  // no skill to start with makes up for a diploma: first find out whether the post can do without
  if (lacksDiploma({ requirements: req })) return 'check';
  if (first) return 'firstjob';
  const skills = req.find((r) => r.kind === 'skills');
  if (skills && skills.kind === 'skills' && skills.ok === false) return `skill:${skills.missing[0]}`;
  return 'check';
}

const GENERIC = new Set(['Chargé', 'Consultant', 'Spécialiste', 'Ingénieur', 'Technicien']);
/** A job title as typed in a job board: no brackets, one of the names. « Chargé(e) / Responsable qualité » gives « Chargé qualité ». */
export function searchTitle(s: string): string {
  const [one, two] = s.replace(/\s*\([^)]*\)/g, '').split(/\s*\/\s*/).map((x) => x.trim());
  return !two || !GENERIC.has(one) ? one : `${one} ${two.split(' ').slice(1).join(' ')}`.trim();
}

export function fitOf(a: Answers, c: Career, s: RankedCareer, ranked: RankedCareer[], byId: Map<string, Career>): CareerFit {
  const { status, effort, requirements } = s.readiness;
  const i = interestOf(s.parts);
  const first = ranked[0];
  const task = mainTask(a, c.id);
  const step = firstPost(a, c, status, requirements, byId);
  const gaps = (Object.keys(s.parts) as (keyof Parts)[]).map((k) => ({ k, d: first.parts[k] - s.parts[k] })).sort((x, y) => y.d - x.d);
  return {
    interest: i >= INTEREST_HIGH ? 'high' : i >= INTEREST_MID ? 'mid' : 'low',
    status,
    effort,
    requirements,
    why: whyOf(a, c),
    ...(task ? { task } : {}),
    limit: limitOf(a, c, requirements),
    next: nextOf(a, c, status, requirements, step),
    ...(step ? { first: { id: step.id, q: searchTitle(step.title.fr ?? step.title.en ?? '') } } : {}),
    ...(s !== first && gaps[0].d >= 1 ? { lower: gaps[0].k } : {}),
  };
}
