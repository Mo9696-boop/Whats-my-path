import type { Answers, Career, ScoredCareer } from './types';

const EDU_RANK: Record<string, number> = { ms: 0, mg: 1, ps: 2, pg: 3, pd: 4 };

export function scoreCareers(a: Answers, careers: Career[]): ScoredCareer[] {
  const cats = new Set(a.cats);
  const goals = new Set(a.goals);
  const values = new Set(a.values);
  const ur = EDU_RANK[a.edu] || 0;
  const hasOpen = goals.has('open');

  return careers
    .filter((j) => j.published)
    .map((j): ScoredCareer => {
      const mc = j.categories.filter((c) => cats.has(c));
      if (!mc.length) return { id: j.id, score: 0, matchedCategories: mc };
      const ss = (mc.length / j.categories.length) * 60;
      const matchGoal = j.goals.some((g) => goals.has(g));
      const gs = matchGoal || hasOpen ? 25 : j.goals.includes('open') && goals.size > 0 ? 5 : 0;
      const es = ur >= j.min_stage ? 10 : Math.max(0, 10 - (j.min_stage - ur) * 5);
      let vb = 0;
      if (values.has('intellectual') && j.sector === 'Academia') vb += 4;
      if (values.has('financial') && (j.sector === 'Finance & VC' || j.sector === 'Consulting')) vb += 4;
      if (values.has('teaching') && (j.categories.includes('communication') || j.sector === 'Academia')) vb += 3;
      if (values.has('building') && j.goals.includes('startup')) vb += 4;
      if (values.has('stability') && (j.sector === 'Academia' || j.sector === 'Operations')) vb += 2;
      return { id: j.id, score: Math.round(ss + gs + es + vb), matchedCategories: mc };
    })
    .sort((x, y) => y.score - x.score)
    .filter((j) => j.score > 15);
}
