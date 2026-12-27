import roadmapEn from '../../content/text/en/roadmap.json';
import roadmapFr from '../../content/text/fr/roadmap.json';
import profileTypesSeed from '../../content/seed/profile_types.json';
import { timelineOf } from './timeline';
import { activeGoals } from './goals';
import type { CareerPlan, PlanNeeds } from './plan-data';
import type { Answers, Lang, ProfileType, Roadmap, RoadmapSection, Timeline } from './types';

// Builds the 90-day plan from content/text/{en,fr}/roadmap.json; this module only selects and
// assembles the text. Strings may carry **bold**; table rows are cells joined by "\t".
//
// The plan follows one of three rhythms, chosen from the answers' timeline (see rhythmOf):
// each rhythm has its own weeks, pillars, dashboard and rules, not the same plan with smaller numbers.

export type RhythmId = 'explore' | 'prepare' | 'active';

/**
 * A rule condition. `fr`, `rhythms` and `timeline` are gates (all given gates must pass);
 * `goals`, `cats`, `edu` and `profiles` match when any of them matches (if none is given, the gates decide).
 */
type When = {
  goals?: string[];
  cats?: string[];
  edu?: string[];
  profiles?: string[];
  /** true: only for people located in France; false: only for everyone else. */
  fr?: boolean;
  /** true: only when the result names a career and skills the person lacks. */
  gaps?: boolean;
  /** direct: the plan aims at a career to apply for; longer: the career needs a step first, and the plan aims at that step. */
  target?: 'direct' | 'longer';
  rhythms?: RhythmId[];
  timeline?: Timeline[];
};
type Chain = { rules: { when: When; text: string }[]; fallback: string };
type GoalRule = { goal: string; text: string };
/**
 * A list entry: always shown (string), shown when its condition matches, or the first text of `any` the result can
 * fill. An entry that needs something the result does not have (a third employer, say) is left out.
 */
type Item = string | { when: When; text: string } | { any: string[] };
type Week = {
  num: number;
  objective: string;
  kpi: string;
  hours: Item[][];
  micro_prompts: boolean;
  triggers: Item[];
};
type ByKey<T> = Record<string, T>;

interface RhythmText {
  name: string;
  pace: string;
  edu_notes: ByKey<string>;
  month_titles: string[];
  session_labels: string[];
  weeks: Week[];
}

interface RoadmapText {
  field_labels: ByKey<string>;
  field_name_default: string;
  field_msg_default: string;
  edu_names: ByKey<string>;
  edu_name_default: string;
  target_roles: GoalRule[];
  target_roles_default: string;
  careers_default: string;
  rhythm_why: Record<Timeline, string>;
  linkedin_items: Item[];
  resume_items: Item[];
  tracker_items: Item[];
  resources: Item[];
  templates: { cold: Item[]; followup: Item[]; referral: Item[]; thank_you: Item[] };
  sections: { eyebrow: string; title: string }[];
  headings: ByKey<string>;
  markers: { check: string };
  focus: { interview: Chain; portfolio: Chain; referral: Chain };
  needs: { years: { one: string; many: string }; credential: string; french: string; field: string };
  closed_ad: string;
  micro_prompts: { labels: string[]; a: Chain; b: string; c: string };
  template_labels: string[];
  rhythms: Record<RhythmId, RhythmText>;
  choices: ByKey<Chain>;
}

// French mirrors English key for key; section ids always come from the English eyebrows.
const TEXT: Record<Lang, RoadmapText> = {
  en: roadmapEn as unknown as RoadmapText,
  fr: roadmapFr as unknown as RoadmapText,
};
const PROFILE_TYPES = profileTypesSeed as unknown as ProfileType[];

/** The plan's rhythm: exploration far from the end of the contract, preparation in the middle, active search near it or after. */
export function rhythmOf(a: Pick<Answers, 'timeline'>): RhythmId {
  const tl = timelineOf(a);
  if (tl === 'gt18') return 'explore';
  if (tl === 'm6_18') return 'prepare';
  return 'active';
}

const slug = (s: string) =>
  s.replace(/^\d+\s*—\s*/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** What the result adds to the plan: career titles, best first, and the skills the first one asks for that the person lacks. */
export interface RoadmapContext {
  careers: string[];
  gaps: string[];
  /** The first missing technical skill of the career the messages are about: something one can ask a stranger about. */
  askGap?: string;
  /** The first career is a longer-term one: the easier career to go through first. */
  step?: string;
  /** The careers the plan works on, from their sourced pages: the one it aims at first. */
  plans?: CareerPlan[];
  needs?: PlanNeeds;
}
const NAMED_CAREERS = 3;
const LISTED = 4;
/** The result lists every missing skill; the plan names the first ones, the required ones coming first. */
const NAMED_GAPS = 3;

export function buildRoadmap(a: Answers, profileId: string, lang: Lang, ctx: RoadmapContext = { careers: [], gaps: [] }): Roadmap {
  const R = TEXT[lang];
  const rhythm = rhythmOf(a);
  const tl = timelineOf(a);
  const inFrance = a.location === 'FR';
  const RH = R.rhythms[rhythm];
  const goals = activeGoals(a.goals);

  const matches = (w: When) => {
    if (w.gaps && !(ctx.careers.length && ctx.gaps.length)) return false;
    if (w.target && (!ctx.careers.length || w.target !== (ctx.step ? 'longer' : 'direct'))) return false;
    if (w.fr !== undefined && w.fr !== inFrance) return false;
    if (w.rhythms && !w.rhythms.includes(rhythm)) return false;
    if (w.timeline && !w.timeline.includes(tl)) return false;
    if (!w.goals && !w.cats && !w.edu && !w.profiles) return true;
    return !!(
      w.goals?.some((g) => goals.includes(g)) ||
      w.cats?.some((c) => a.cats.includes(c)) ||
      w.edu?.includes(a.edu) ||
      w.profiles?.includes(profileId)
    );
  };
  const choose = (c: Chain) => c.rules.find((r) => matches(r.when))?.text ?? c.fallback;
  const byGoal = (rules: GoalRule[], fallback: string) => rules.find((r) => goals.includes(r.goal))?.text ?? fallback;
  const vars: ByKey<string> = {};
  // plan variables the result could not fill: an entry that names one is not shown
  const known = (s: string) => ![...s.matchAll(/\{(\w+)\}/g)].some((m) => vars[m[1]] === '');
  const pick = (items: Item[]) =>
    items.flatMap((i) => {
      if (typeof i === 'string') return known(i) ? [i] : [];
      if ('any' in i) return i.any.filter(known).slice(0, 1);
      return matches(i.when) && known(i.text) ? [i.text] : [];
    });

  // Translates `s` and resolves its {placeholders}: `extra`, then the answer-derived vars, then choices.
  const fill = (s: string, extra: ByKey<string | number> = {}): string =>
    s.replace(/\{(\w+)\}/g, (_, k: string) => {
      if (k in extra) return String(extra[k]);
      if (k in vars) return vars[k];
      if (k in R.choices) return fill(choose(R.choices[k]));
      throw new Error(`roadmap: unknown placeholder {${k}}`);
    });

  if (!PROFILE_TYPES.some((p) => p.id === profileId)) throw new Error(`roadmap: unknown profile ${profileId}`);
  vars.fieldName = fill(R.field_labels[a.field] ?? R.field_name_default);
  vars.eduName = fill(R.edu_names[a.edu] ?? R.edu_name_default);
  const quoted = (s: string) => (lang === 'fr' ? `«\u00a0${s}\u00a0»` : `“${s}”`);
  const aim = ctx.step ?? ctx.careers[0];
  vars.targetRoles = aim ? quoted(aim) : fill(byGoal(R.target_roles, R.target_roles_default));
  // inside a sentence sent to a real person: no « (e) » left over from the career title, no capital, no brackets of examples
  const inSentence = (s: string) => (/^\p{Lu}\p{Ll}/u.test(s) && !/^Python|^.+\p{Lu}\p{Ll}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
  vars.role = aim ? inSentence(aim.replace(/\(\p{Ll}{1,5}\)/gu, '')) : vars.targetRoles;
  vars.field_msg = R.field_labels[a.field] ? R.field_labels[a.field].toLowerCase().replace(' & ', ' and ') : R.field_msg_default;
  vars.gap_msg = ctx.askGap ? inSentence(ctx.askGap.replace(/ \([^)]*\)$/, '')) : '';
  vars.gap_end = ctx.askGap ? '.' : '';
  // the shortest task of the career page that holds in quotes
  vars.task = [...(ctx.plans?.[0]?.missions ?? [])].filter((m) => !/[«»“”"]/.test(m)).sort((x, y) => x.length - y.length)[0]?.replace(/\.$/, '') ?? '';
  vars.careers = [...new Set([...(ctx.step ? [ctx.step] : []), ...ctx.careers])].slice(0, NAMED_CAREERS).map(quoted).join(', ') || fill(R.careers_default);
  vars.career1 = ctx.careers[0] ?? '';
  vars.step = ctx.step ?? '';
  vars.gaps = ctx.gaps.slice(0, NAMED_GAPS).join(', ');
  for (let n = 1; n <= NAMED_CAREERS; n++) {
    const p = ctx.plans?.[n - 1];
    vars[`job${n}`] = p ? quoted(p.title) : '';
    vars[`titles${n}`] = p?.titles.length ? p.titles.map(quoted).join(', ') : '';
    vars[`exercise${n}`] = p ? p.exercise + (p.usesAd ? ` ${R.closed_ad}` : '') : '';
    for (let i = 0; i < LISTED; i++) {
      vars[`employer${n}${'abcd'[i]}`] = p?.employers[i] ?? '';
      vars[`mission${n}${'abcd'[i]}`] = p?.missions[i] ?? '';
    }
  }
  vars.mistake = ctx.plans?.[0]?.mistake ?? '';
  vars.paid_job = ctx.plans?.[0]?.paid ? vars.job1 : '';
  const N = ctx.needs ?? {};
  const needs = [
    ...(N.credential ? [R.needs.credential.replace('{label}', () => N.credential!)] : []),
    ...(N.years ? [(N.years === 1 ? R.needs.years.one : R.needs.years.many).replace('{years}', String(N.years))] : []),
    ...(N.french ? [R.needs.french] : []),
    ...(N.field ? [R.needs.field] : []),
  ].map((s) => s.replace('{job}', () => vars.job1));
  for (let i = 0; i < 2; i++) vars[`need${i + 1}`] = vars.job1 ? (needs[i] ?? '') : '';
  for (let i = 0; i < LISTED; i++) vars[`gap${i + 1}`] = ctx.gaps[i] ? quoted(ctx.gaps[i]) : '';
  vars.interviewFocus = fill(choose(R.focus.interview));
  vars.portfolioFocus = fill(choose(R.focus.portfolio));
  vars.referralFocus = fill(choose(R.focus.referral));
  vars.rhythmName = RH.name;
  vars.rhythmPace = RH.pace;
  RH.month_titles.forEach((m, i) => (vars[`month${i + 1}`] = fill(m)));

  const H = R.headings;
  const sections: RoadmapSection[] = [];
  const add = (id: string, title: string, paragraphs: string[] = [], items: string[] = []) =>
    sections.push({ id, title: fill(title), paragraphs: paragraphs.map((p) => fill(p)), items: items.map((i) => fill(i)) });
  // Numbered section: eyebrow as title, the h2 as a bold first paragraph.
  const part = (n: number, paragraphs: string[] = [], items: string[] = []) => {
    const s = R.sections[n];
    add(slug(TEXT.en.sections[n].eyebrow), s.eyebrow, [`**${fill(s.title)}**`, ...paragraphs], items);
  };
  const marked = (marker: string, items: string[]) => items.map((i) => `${marker} ${i}`);

  // 01 — The rhythm and why
  const eduNote = RH.edu_notes[a.edu];
  part(0, [R.rhythm_why[tl], ...(eduNote ? [eduNote] : [])]);

  // 02 — Before Week 1
  part(1);
  add('linkedin', H.linkedin, [], marked(R.markers.check, pick(R.linkedin_items)));
  add('resume', H.resume, [], marked(R.markers.check, pick(R.resume_items)));
  add('tracker', H.tracker, [], marked(R.markers.check, pick(R.tracker_items)));
  add('resources', inFrance ? H.resources_fr : H.resources_other, [], pick(R.resources));

  // 03–05 — Months 1–3, four weeks each
  for (let m = 0; m < 3; m++) {
    part(2 + m);
    for (const w of RH.weeks.slice(m * 4, m * 4 + 4)) addWeek(w);
  }

  function addWeek(w: Week) {
    const id = `week-${w.num}`;
    sections.push({
      id,
      title: fill(H.week_title, { num: w.num, obj: fill(w.objective) }),
      paragraphs: [fill(H.week_kpi, { kpi: fill(w.kpi) }), fill(H.week_toggle)],
      items: [],
    });
    w.hours.forEach((lines, h) => add(`${id}-hour-${h + 1}`, RH.session_labels[h], [], pick(lines)));
    if (w.micro_prompts) {
      const M = R.micro_prompts;
      const prompts = [choose(M.a), M.b, M.c];
      sections.push({
        id: `${id}-micro-prompts`,
        title: fill(H.micro_prompts, { num: w.num }),
        paragraphs: [],
        items: M.labels.map((l, i) =>
          lang === 'fr' ? `**${fill(l)}** «\u00a0${fill(prompts[i])}\u00a0»` : `**${fill(l)}** “${fill(prompts[i])}”`,
        ),
      });
    }
    const triggers = pick(w.triggers);
    if (triggers.length) add(`${id}-triggers`, H.triggers, [], triggers);
  }

  // 06 — Templates
  part(5);
  const T = R.templates;
  [T.cold, T.followup, T.referral, T.thank_you].forEach((msg, i) =>
    add(`template-${i + 1}`, R.template_labels[i], pick(msg)),
  );

  return { sections };
}

/** Plain visible text of a roadmap: titles, paragraphs and items in order, `**` removed, whitespace collapsed. */
export function roadmapToText(r: Roadmap): string {
  return r.sections
    .flatMap((s) => [s.title, ...s.paragraphs, ...s.items])
    .join(' ')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
