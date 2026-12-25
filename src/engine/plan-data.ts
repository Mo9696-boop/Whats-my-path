import planSeed from '../../content/seed/career-plan.json';
import type { Answers, Career, I18n, Lang } from './types';
import { readinessOf } from './access';

/** What the plan takes from a career page (scripts/build-plan-data.mjs): t titles, e employers, m tasks, x exercise, p mistakes, s: gives salaries. */
type Texts = { e: string[]; m: string[]; x: string; p: string[] };
const PLAN = planSeed as unknown as Record<string, { t: string[]; s?: 1 } & Record<Lang, Texts>>;

export interface CareerPlan {
  title: string;
  /** Other names the job ads use. */
  titles: string[];
  employers: string[];
  missions: string[];
  exercise: string;
  /** The exercise starts from a dated job ad, which may be closed by now. */
  usesAd: boolean;
  mistake?: string;
  /** The page gives sourced salaries. */
  paid: boolean;
}

/** What the ads of the career ask for and the person does not have yet. */
export interface PlanNeeds {
  years?: number;
  credential?: string;
  french?: true;
  field?: true;
}

const TITLES = 3;
const FROM_PHD = /\bth[èe]se|doctora|\bdocteur|\bPhD|\bthes[ei]s/i;

/** The pages speak of a thesis; someone with a master's has research work of their own to draw on. */
function neutral(s: string, lang: Lang): string {
  return lang === 'fr'
    ? s.replace(/(?<![\p{L}])thèse/gu, 'recherche')
    : s.replace(/your PhD(?= thesis)/g, 'your').replace(/\b(PhD|thesis)\b(?! holder)/g, 'research').replace(/research research/g, 'research');
}

export function careerPlan(a: Pick<Answers, 'edu'>, id: string, title: string, lang: Lang): CareerPlan | undefined {
  if (!Object.hasOwn(PLAN, id)) return undefined;
  const c = PLAN[id];
  const x = c[lang];
  const master = a.edu === 'ms' || a.edu === 'mg';
  const say = (s: string) => (master ? neutral(s, lang) : s);
  // « Ingénieur(e) en X » and « Ingénieur X » are one search
  const key = (s: string) => s.toLowerCase().replace(/\([^)]*\)|\b(en|de|des|du|d'|la|le)(?=[\s\p{L}])/gu, '').replace(/[^\p{L}]+/gu, ' ').trim();
  const seen = new Set([key(title)]);
  return {
    title,
    titles: c.t.filter((s) => !seen.has(key(s)) && seen.add(key(s))).slice(0, TITLES),
    employers: x.e,
    missions: x.m.map(say),
    exercise: say(x.x),
    paid: c.s === 1,
    usesAd: /\b(offres?|annonces?|ads?)\b/i.test(x.x),
    mistake: master ? x.p.find((s) => !FROM_PHD.test(s)) : x.p[0],
  };
}

/** What the job consists of, in one line of its page. */
export function mainTask(a: Pick<Answers, 'edu'>, id: string): I18n | undefined {
  const [fr, en] = (['fr', 'en'] as const).map((l) => careerPlan(a, id, '', l)?.missions[0]);
  return fr && en ? { fr, en } : undefined;
}

export function planNeeds(a: Answers, c: Career, lang: Lang): PlanNeeds {
  const out: PlanNeeds = {};
  for (const r of readinessOf(a, c).requirements) {
    if (r.kind === 'exp' && r.ok === false) out.years = r.years;
    if (r.kind === 'credential' && r.always && r.ok !== true) out.credential = r.label[lang] ?? r.label.en;
    if (r.kind === 'french') out.french = true;
    if (r.kind === 'field') out.field = true;
  }
  return out;
}
