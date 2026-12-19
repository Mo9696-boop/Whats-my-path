import analysisEn from '../../content/text/en/analysis.json';
import analysisFr from '../../content/text/fr/analysis.json';
import type { Answers, AnalysisSections, Lang } from './types';

// The French file mirrors the English one key for key (checked in tests/engine/analysis.test.ts).
const TEXT: Record<Lang, any> = { en: analysisEn, fr: analysisFr };
const tx = (s: string | undefined, _lang: Lang): string => s ?? '';
const AND: Record<Lang, string> = { en: ' and ', fr: ' et ' };
const LAST_AND: Record<Lang, string> = { en: ', and ', fr: ' et ' };

function getOpening(a: Answers, lang: Lang): string {
  const A = TEXT[lang];
  return tx(A.opening[`${a.edu}_${a.satisfaction}`] ?? A.opening_default, lang);
}

function getStrengths(a: Answers, lang: Lang): string {
  const S = TEXT[lang].strengths;
  const topC = a.cats.slice(0, 3).map((c) => S.categories[c]).filter(Boolean) as string[];
  const topV = a.values.slice(0, 2).map((v) => S.values[v]).filter(Boolean) as string[];
  let out = tx(S.intro, lang);
  if (topC.length === 1) out += tx(topC[0], lang);
  else if (topC.length === 2) out += `${tx(topC[0], lang)}${AND[lang]}${tx(topC[1], lang)}`;
  else if (topC.length >= 3) out += `${tx(topC[0], lang)}, ${tx(topC[1], lang)}${LAST_AND[lang]}${tx(topC[2], lang)}`;
  out += '. ';
  if (topV.length >= 1) {
    out += tx(S.values_intro, lang) + tx(topV[0], lang);
    if (topV.length >= 2) out += `${LAST_AND[lang]}${tx(topV[1], lang)}`;
    out += '. ';
  }
  const c = new Set(a.cats);
  if (c.has('data') && c.has('strategy')) out += tx(S.combo_data_strategy, lang);
  else if (c.has('bench') && c.has('strategy')) out += tx(S.combo_bench_strategy, lang);
  else if (c.has('data') && c.has('communication')) out += tx(S.combo_data_communication, lang);
  else if (c.has('writing') && c.has('synthesis')) out += tx(S.combo_writing_synthesis, lang);
  else out += tx(S.combo_default, lang);
  return out;
}

function getCareerFit(a: Answers, profileId: string, lang: Lang): string {
  const C = TEXT[lang].careerFit;
  const goals = a.goals;
  const hasAcademic = goals.some((g) => ['academia', 'postdoc', 'phd'].includes(g));
  const hasIndustry = goals.some((g) => ['rd', 'industry', 'consulting', 'startup', 'policy'].includes(g));
  let out = '';
  if (goals.includes('open') || (hasAcademic && hasIndustry)) out = tx(C.goal_open_or_mixed, lang);
  else if (goals.includes('phd')) out = tx(C.goal_phd, lang);
  else if (goals.includes('postdoc')) out = tx(C.goal_postdoc, lang);
  else if (hasAcademic && !hasIndustry) out = tx(C.goal_academic_only, lang);
  else if (!hasAcademic && hasIndustry) out = tx(C.goal_industry_only, lang);
  out += tx(C.type[profileId] ?? C.type_default, lang) + ' ';
  if (a.field && C.field[a.field]) out += tx(C.field[a.field], lang) + ' ';
  out += tx(C.workstyle[a.workstyle], lang);
  return out;
}

function getChallenge(a: Answers, lang: Lang): string {
  const H = TEXT[lang].challenge;
  let out = tx(H.risk[a.risk], lang);
  const v = a.values;
  if (v.includes('intellectual') && v.includes('financial')) out += tx(H.tension_intellectual_financial, lang);
  else if (v.includes('stability') && v.includes('building')) out += tx(H.tension_stability_building, lang);
  else if (v.includes('balance') && v.includes('impact')) out += tx(H.tension_balance_impact, lang);
  else out += tx(H.tension_default, lang);
  return out;
}

function getNextSteps(a: Answers, profileId: string, lang: Lang): string[] {
  const N = TEXT[lang].nextSteps;
  const g = a.goals;
  const steps: string[] = [];
  steps.push(tx(N.edu[a.edu] ?? N.edu_default, lang));
  if (g.includes('startup')) steps.push(tx(N.goal_startup, lang));
  else if (g.includes('phd')) steps.push(tx(N.goal_phd, lang));
  else if (g.includes('postdoc')) steps.push(tx(N.goal_postdoc, lang));
  else if (g.includes('academia')) steps.push(tx(N.goal_academia, lang));
  else if (g.includes('consulting')) steps.push(tx(N.goal_consulting, lang));
  else if (g.includes('policy')) steps.push(tx(N.goal_policy, lang));
  else if (g.includes('rd')) steps.push(tx(N.goal_rd, lang));
  else steps.push(tx(N.goal_default, lang));
  steps.push(tx(N.community, lang));
  steps.push(tx(N.type[profileId] ?? N.type_default, lang));
  return steps.slice(0, 4);
}

export function buildTemplateAnalysis(a: Answers, profileId: string, lang: Lang): AnalysisSections {
  return {
    opening: getOpening(a, lang),
    strengths: getStrengths(a, lang),
    careerFit: getCareerFit(a, profileId, lang),
    challenge: getChallenge(a, lang),
    nextSteps: getNextSteps(a, profileId, lang),
  };
}
