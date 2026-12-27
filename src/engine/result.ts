import type { Answers, Career, CareerLevel, Content, Lang, ResultSnapshot, ScoredCareer } from './types';
import { profileTypes } from './profile';
import { TIE_GAP, careerLevel, rankCareers } from './score';
import { fitOf } from './fit';
import { matchOf } from './match';
import { lacksDiploma } from './access';
import { buildTemplateAnalysis } from './analysis';
import { buildRoadmap, type RoadmapContext } from './roadmap';
import { careerPlan, planNeeds, type CareerPlan } from './plan-data';
import { t } from './i18n';

/** The result shows a top 5, then up to 10 more paths. */
export const TOP_CAREERS = 5;
export const MORE_CAREERS = 10;
const LEVEL_ORDER: Record<CareerLevel, number> = { top: 0, good: 1, explore: 2 };

function skillsOf(c: Career, know: string[] | undefined) {
  // required skills first: the plan names the first missing ones
  const asked = [...matchOf(c).skills].sort((x, y) => Number(y.k === 'core') - Number(x.k === 'core')).map((x) => x.id);
  if (!know?.length || !asked.length) return asked.length ? { asks: asked } : {};
  return { skills: { have: asked.filter((id) => know.includes(id)), missing: asked.filter((id) => !know.includes(id)) } };
}

/** What the 90-day plan takes from a result, in the language asked for: careers, missing skills, what the ads ask for. */
export function roadmapContext(a: Answers, all: ResultSnapshot['careers'], content: Content, lang: Lang): RoadmapContext {
  // the plan has the person apply: apart from the career it is made for, none that needs a diploma they do not have
  const careers = all.filter((c, i) => i === 0 || !c.fit || !lacksDiploma(c.fit));
  const title = (c: ResultSnapshot['careers'][number]) => {
    const known = content.careers.find((x) => x.id === c.id);
    return known ? t(known.title, lang) : c.title;
  };
  const step = careers[0]?.fit?.status === 'longer' ? content.careers.find((x) => `career:${x.id}` === careers[0].fit!.next) : undefined;
  const skill = (id: string) => content.options.know?.find((o) => o.id === id);
  const aim = step ?? content.careers.find((x) => x.id === careers[0]?.id);
  const ids = [...new Set([...(step ? [step.id] : []), ...careers.map((c) => c.id)])];
  const plans = ids.flatMap((id): CareerPlan[] => {
    const known = content.careers.find((x) => x.id === id);
    const plan = known && careerPlan(id, t(known.title, lang), lang);
    return plan ? [plan] : [];
  });
  // the missing skills belong to the first career: with an easier career to go through first, the messages are not about it
  const ask = step ? undefined : (careers[0]?.skills?.missing ?? []).find((id) => /^(lab|eng|data|study|q)-/.test(id));
  const askGap = ask && skill(ask);
  return {
    ...(askGap ? { askGap: t(askGap.label, lang) } : {}),
    careers: careers.map(title),
    plans: plans.slice(0, 3),
    ...(aim ? { needs: planNeeds(a, aim, lang) } : {}),
    ...(step ? { step: t(step.title, lang) } : {}),
    gaps: (careers[0]?.skills?.missing ?? []).flatMap((id) => skill(id) ?? []).map((o) => t(o.label, lang)),
  };
}

export function buildResult(
  a: Answers,
  content: Content,
  lang: Lang,
): { snapshot: ResultSnapshot; profileId: string; scores: ScoredCareer[] } {
  const ranked = rankCareers(a, content.careers);
  const scores = ranked.map(({ id, score, matchedCategories }) => ({ id, score, matchedCategories }));
  const byId = new Map(content.careers.map((c) => [c.id, c]));
  const [profileId, alsoId] = profileTypes(a);
  const profile = content.profileTypes.find((p) => p.id === profileId);
  const also = content.profileTypes.find((p) => p.id === alsoId);
  if (!profile) throw new Error(`Unknown profile type: ${profileId}`);
  let level: CareerLevel = 'top';

  const snapshot: Omit<ResultSnapshot, 'roadmap'> = {
    lang,
    profile: {
      id: profile.id,
      name: t(profile.name, lang),
      tagline: t(profile.tagline, lang),
      description: t(profile.description, lang),
      color: profile.color,
      ...(also ? { also: { id: also.id, name: t(also.name, lang) } } : {}),
    },
    careers: ranked.slice(0, TOP_CAREERS + MORE_CAREERS).map((s, rank) => {
      const c = byId.get(s.id)!;
      // the sector cap of the top 5 can put a higher score just after a lower one: levels never go up the list
      const own = careerLevel(s.score, rank);
      level = LEVEL_ORDER[own] > LEVEL_ORDER[level] ? own : level;
      return {
        id: c.id,
        title: t(c.title, lang),
        sector: c.sector,
        description: t(c.description, lang),
        score: s.score,
        level,
        matchedCategories: s.matchedCategories,
        ...skillsOf(c, a.know),
        ...(rank > 0 && Math.abs(ranked[rank - 1].score - s.score) < TIE_GAP ? { tied: true as const } : {}),
        fit: fitOf(a, c, s, ranked, byId),
      };
    }),
    analysis: buildTemplateAnalysis(a, profileId, lang),
  };
  const roadmap = buildRoadmap(a, profileId, lang, roadmapContext(a, snapshot.careers, content, lang));
  return { snapshot: { ...snapshot, roadmap }, profileId, scores };
}
