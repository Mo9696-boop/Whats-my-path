import type { Answers, Career, CareerLevel, Content, Lang, ResultSnapshot, ScoredCareer } from './types';
import { profileTypes } from './profile';
import { TIE_GAP, careerLevel, rankCareers } from './score';
import { fitOf } from './fit';
import { matchOf } from './match';
import { buildTemplateAnalysis } from './analysis';
import { buildRoadmap, type RoadmapContext } from './roadmap';
import { t } from './i18n';

/** The result shows a top 5, then up to 10 more paths. */
export const TOP_CAREERS = 5;
export const MORE_CAREERS = 10;
const LEVEL_ORDER: Record<CareerLevel, number> = { top: 0, good: 1, explore: 2 };

function skillsOf(c: Career, know: string[] | undefined) {
  const asked = matchOf(c).skills.map((x) => x.id);
  if (!know?.length || !asked.length) return asked.length ? { asks: asked } : {};
  return { skills: { have: asked.filter((id) => know.includes(id)), missing: asked.filter((id) => !know.includes(id)) } };
}

/** Career titles and missing skills of a result, in the language asked for, for the 90-day plan. */
export function roadmapContext(careers: ResultSnapshot['careers'], content: Content, lang: Lang): RoadmapContext {
  const title = (c: ResultSnapshot['careers'][number]) => {
    const known = content.careers.find((x) => x.id === c.id);
    return known ? t(known.title, lang) : c.title;
  };
  const step = careers[0]?.fit?.status === 'longer' ? content.careers.find((x) => `career:${x.id}` === careers[0].fit!.next) : undefined;
  const skill = (id: string) => content.options.know?.find((o) => o.id === id);
  return {
    careers: careers.map(title),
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
  const roadmap = buildRoadmap(a, profileId, lang, roadmapContext(snapshot.careers, content, lang));
  return { snapshot: { ...snapshot, roadmap }, profileId, scores };
}
