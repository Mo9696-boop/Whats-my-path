import type { Answers, Content, Lang, ResultSnapshot, ScoredCareer } from './types';
import { pickProfileType } from './profile';
import { scoreCareers } from './score';
import { buildTemplateAnalysis } from './analysis';
import { buildRoadmap } from './roadmap';
import { t } from './i18n';

export function buildResult(
  a: Answers,
  content: Content,
  lang: Lang,
): { snapshot: ResultSnapshot; profileId: string; scores: ScoredCareer[] } {
  const profileId = pickProfileType(a);
  const profile = content.profileTypes.find((p) => p.id === profileId);
  if (!profile) throw new Error(`Unknown profile type: ${profileId}`);
  const scores = scoreCareers(a, content.careers);
  const byId = new Map(content.careers.map((c) => [c.id, c]));

  const snapshot: ResultSnapshot = {
    lang,
    profile: {
      id: profile.id,
      name: t(profile.name, lang),
      tagline: t(profile.tagline, lang),
      description: t(profile.description, lang),
      color: profile.color,
    },
    careers: scores.map((s) => {
      const c = byId.get(s.id)!;
      return {
        id: c.id,
        title: t(c.title, lang),
        sector: c.sector,
        description: t(c.description, lang),
        score: s.score,
        matchedCategories: s.matchedCategories,
      };
    }),
    analysis: buildTemplateAnalysis(a, profileId, lang),
    roadmap: buildRoadmap(a, profileId, lang),
  };
  return { snapshot, profileId, scores };
}
