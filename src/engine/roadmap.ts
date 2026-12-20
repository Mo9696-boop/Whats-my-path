import roadmapEn from '../../content/text/en/roadmap.json';
import roadmapFr from '../../content/text/fr/roadmap.json';
import profileTypesSeed from '../../content/seed/profile_types.json';
import { t } from './i18n';
import { timelineOf } from './timeline';
import { activeGoals } from './goals';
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
  rhythms?: RhythmId[];
  timeline?: Timeline[];
};
type Chain = { rules: { when: When; text: string }[]; fallback: string };
type GoalRule = { goal: string; text: string };
/** A list entry: always shown (string) or shown when its condition matches. */
type Item = string | { when: When; text: string };
type Week = {
  num: number;
  objective: string;
  kpi: string;
  hours: Item[][];
  micro_prompts: boolean;
  triggers: Item[];
  outcome: string;
};
type ByKey<T> = Record<string, T>;

interface RhythmText {
  name: string;
  pace: string;
  intro: string;
  edu_notes: ByKey<string>;
  month_titles: string[];
  month_intros: string[];
  session_labels: string[];
  non_negotiables: Item[];
  pillars: string[][];
  kpi_dashboard: string[][];
  kpi_tracker: { header: string[]; row: string[] };
  weeks: Week[];
}

interface RoadmapText {
  field_labels: ByKey<string>;
  field_name_default: string;
  edu_names: ByKey<string>;
  edu_name_default: string;
  target_roles: GoalRule[];
  target_roles_default: string;
  target_sectors: GoalRule[];
  target_sectors_default: string;
  rhythm_why: Record<Timeline, string>;
  exec_summary: ByKey<string>;
  exec_summary_default: string;
  mindset_shifts: ByKey<string[]>;
  mindset_shifts_default: string[];
  delusions: ByKey<string[]>;
  delusions_default: string[];
  review_questions: ByKey<string[]>;
  review_questions_default: string[];
  final_note: ByKey<string>;
  final_note_default: string;
  linkedin_items: Item[];
  resume_items: Item[];
  tracker_items: Item[];
  resources: Item[];
  templates: { cold: string; followup: string; referral: string; thank_you: string };
  sections: { eyebrow: string; title: string }[];
  headings: ByKey<string>;
  markers: { check: string; warn: string };
  focus: { interview: Chain; portfolio: Chain; referral: Chain };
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

export function buildRoadmap(a: Answers, profileId: string, lang: Lang): Roadmap {
  const R = TEXT[lang];
  const rhythm = rhythmOf(a);
  const tl = timelineOf(a);
  const inFrance = a.location === 'FR';
  const RH = R.rhythms[rhythm];
  const goals = activeGoals(a.goals);

  const matches = (w: When) => {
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
  const pick = (items: Item[]) =>
    items.flatMap((i) => (typeof i === 'string' ? [i] : matches(i.when) ? [i.text] : []));

  const vars: ByKey<string> = {};
  // Translates `s` and resolves its {placeholders}: `extra`, then the answer-derived vars, then choices.
  const fill = (s: string, extra: ByKey<string | number> = {}): string =>
    s.replace(/\{(\w+)\}/g, (_, k: string) => {
      if (k in extra) return String(extra[k]);
      if (k in vars) return vars[k];
      if (k in R.choices) return fill(choose(R.choices[k]));
      throw new Error(`roadmap: unknown placeholder {${k}}`);
    });

  const type = PROFILE_TYPES.find((p) => p.id === profileId);
  if (!type) throw new Error(`roadmap: unknown profile ${profileId}`);
  vars.typeName = t(type.name, lang);
  vars.fieldName = fill(R.field_labels[a.field] ?? R.field_name_default);
  vars.eduName = fill(R.edu_names[a.edu] ?? R.edu_name_default);
  vars.targetRoles = fill(byGoal(R.target_roles, R.target_roles_default));
  vars.targetSectors = fill(byGoal(R.target_sectors, R.target_sectors_default));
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
  const row = (cells: string[]) => cells.join('\t');
  // Numbered section: eyebrow as title, the h2 as a bold first paragraph.
  const part = (n: number, paragraphs: string[] = [], items: string[] = []) => {
    const s = R.sections[n];
    add(slug(TEXT.en.sections[n].eyebrow), s.eyebrow, [`**${fill(s.title)}**`, ...paragraphs], items);
  };
  const marked = (marker: string, items: string[]) => items.map((i) => `${marker} ${i}`);

  // 01 — Executive Summary: the rhythm and why, then the profile.
  const eduNote = RH.edu_notes[a.edu];
  part(0, [R.rhythm_why[tl], RH.intro, ...(eduNote ? [eduNote] : []), R.exec_summary[profileId] ?? R.exec_summary_default]);
  add('mindset-shifts', H.mindset_shifts, [], R.mindset_shifts[profileId] ?? R.mindset_shifts_default);
  add('delusions', H.delusions, [], R.delusions[a.edu] ?? R.delusions_default);

  // 02 — Before Week 1
  part(1);
  add('linkedin', H.linkedin, [], marked(R.markers.check, pick(R.linkedin_items)));
  add('resume', H.resume, [], marked(R.markers.check, pick(R.resume_items)));
  add('tracker', H.tracker, [], marked(R.markers.check, pick(R.tracker_items)));
  add('resources', inFrance ? H.resources_fr : H.resources_other, [], pick(R.resources));
  add('non-negotiables', H.non_negotiables, [], marked(R.markers.warn, pick(RH.non_negotiables)));

  // 03 — Six Pillars
  part(2, [], RH.pillars.map(row));

  // 04–06 — Months 1–3, four weeks each
  for (let m = 0; m < 3; m++) {
    part(3 + m, [RH.month_intros[m]]);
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
    add(`${id}-outcome`, H.outcome, [w.outcome]);
  }

  // 07 — Templates
  part(6);
  const T = R.templates;
  [T.cold, T.followup, T.referral, T.thank_you].forEach((msg, i) =>
    add(`template-${i + 1}`, R.template_labels[i], msg.split('\n\n')),
  );
  const tracker = Array.from({ length: 12 }, (_, i) => row(RH.kpi_tracker.row.map((c) => fill(c, { w: i + 1 }))));
  add('kpi-tracker', H.kpi_tracker, [], [row(RH.kpi_tracker.header), ...tracker]);

  // 08 — KPI Dashboard
  part(7, [], RH.kpi_dashboard.map(row));

  // 09 — Weekly Review
  const questions = R.review_questions[profileId] ?? R.review_questions_default;
  part(8, [], questions.map((q, i) => `${i + 1} ${q}`));

  // 10 — Final Coaching Note
  part(9, [R.final_note[profileId] ?? R.final_note_default]);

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
