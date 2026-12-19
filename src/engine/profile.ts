import type { Answers } from './types';

// Weights ported verbatim from the legacy getProfileType. Order matters: ties go to the earlier entry.
export function pickProfileType(a: Answers): string {
  const c = new Set(a.cats);
  const v = new Set(a.values);
  const r = a.risk;
  const w = a.workstyle;
  const h = (s: Set<string>, id: string) => (s.has(id) ? 1 : 0);
  const types: { id: string; s: number }[] = [
    { id: 'deep_scientist', s: h(c, 'bench') * 4 + h(c, 'design') * 3 + h(v, 'intellectual') * 4 + h(v, 'reputation') * 2 + (r === 'stable' ? 2 : 0) + (w === 'independent' ? 3 : 0) + (w === 'small_team' ? 1 : 0) },
    { id: 'data_thinker', s: h(c, 'data') * 5 + h(c, 'synthesis') * 2 + h(v, 'impact') * 2 + h(v, 'financial') * 2 + (r === 'moderate' ? 2 : 0) },
    { id: 'storyteller', s: h(c, 'communication') * 5 + h(c, 'writing') * 4 + h(v, 'teaching') * 3 + h(v, 'impact') * 2 + (w === 'stakeholders' ? 2 : 0) },
    { id: 'strategic_mind', s: h(c, 'strategy') * 5 + h(c, 'data') * 2 + h(v, 'financial') * 3 + h(v, 'building') * 2 + (w === 'leading' ? 3 : 0) },
    { id: 'bridge_builder', s: h(c, 'partnerships') * 5 + h(c, 'communication') * 3 + h(v, 'impact') * 2 + (w === 'stakeholders' ? 3 : 0) + (w === 'small_team' ? 1 : 0) },
    { id: 'knowledge_architect', s: h(c, 'synthesis') * 5 + h(c, 'writing') * 3 + h(v, 'intellectual') * 3 + h(v, 'reputation') * 2 + (w === 'independent' ? 2 : 0) },
    { id: 'entrepreneur', s: h(v, 'building') * 4 + (r === 'bigswings' ? 4 : 0) + (r === 'ambiguity' ? 3 : 0) + h(c, 'strategy') * 2 + h(c, 'partnerships') * 2 },
    { id: 'research_orchestrator', s: (w === 'leading' ? 5 : 0) + h(c, 'ops') * 3 + h(v, 'reputation') * 2 + h(v, 'impact') * 2 + h(c, 'partnerships') * 2 },
  ];
  // Array.prototype.sort is stable: ties keep legacy order.
  return types.sort((x, y) => y.s - x.s)[0].id;
}
