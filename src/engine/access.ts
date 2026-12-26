import accessSeed from '../../content/seed/career-access.json';
import type { Answers, Career, I18n } from './types';
import { matchOf } from './match';
import { fieldRating } from './fields';

/**
 * What it takes to be hired, read from the sourced career pages (docs/matching.md): kept apart from career-match.json,
 * which only says what the work is like. A career can suit someone who cannot be hired for it today.
 */
export interface CareerAccess {
  /** open: a first post exists; some: a first experience is normally asked; senior: a confirmed post. */
  entry: 'open' | 'some' | 'senior';
  /** Years outside academic research asked by the most accessible ads. */
  years: number;
  degree: 'bachelor' | 'master' | 'phd' | 'unstated';
  /** Years asked with a master's degree, when a doctorate shortens or replaces them. */
  masterYears?: number;
  /** The years can be spent in academic research: a postdoc counts. */
  postdoc?: true;
  /** Part of the ads require a doctorate, others take a master's degree. */
  phdSome?: boolean;
  /** The ads disagree: some ask for much more. */
  mixed?: boolean;
  /** Managing a team is part of the post from the start. */
  manages?: boolean;
  /** always: every post needs it; legal: required by law, not only by employers. */
  credential?: {
    id: string;
    legal: boolean;
    always: boolean;
    label: I18n;
    /** The job is named after it: some posts do without, but nobody holds the title without it. */
    title?: true;
    /** Other option ids (diplomas, disciplines) that satisfy it. */
    covers?: string[];
  };
  /** Training the ads name and the broad fields of the quiz do not separate: one of these option ids of « spec ». */
  specialty?: string[];
  /** Neighbouring careers that open earlier, most accessible first. */
  bridge: string[];
  /** The sentence of the page the rating rests on. */
  quote: string;
}

export type Status = 'ready' | 'prepare' | 'longer' | 'unknown';
export type Effort = 'low' | 'medium' | 'high';

/** One requirement. ok: null when the answers do not tell. */
export type Requirement =
  | { kind: 'exp'; ok: boolean | null; years: number; mixed?: true }
  | { kind: 'team'; ok: boolean | null }
  | { kind: 'degree'; ok: boolean; degree: 'master' | 'phd' }
  | { kind: 'credential'; ok: boolean | null; id: string; legal: boolean; label: I18n; always: boolean; title?: true }
  | { kind: 'specialty'; ok: boolean | null; ids: string[] }
  | { kind: 'field'; ok: boolean; core: boolean }
  | { kind: 'skills'; ok: boolean | null; missing: string[] }
  | { kind: 'french'; ok: false };

export interface Readiness {
  status: Status;
  effort: Effort;
  requirements: Requirement[];
}

const ACCESS = accessSeed as unknown as Record<string, CareerAccess>;
const DEFAULT: CareerAccess = { entry: 'some', years: 2, degree: 'unstated', bridge: [], quote: '' };
export const accessOf = (c: Pick<Career, 'id'>): CareerAccess => (Object.hasOwn(ACCESS, c.id) ? ACCESS[c.id] : DEFAULT);

/** Years counted for each answer: the middle of the range, rounded down. */
const YEARS: Record<string, number> = { none: 0, lt2: 1, y2_5: 3, gt5: 6 };
/** An ad asking for one more year than the person has is worth an application. */
const YEARS_TOLERANCE = 1;
/** Beyond this many missing years, a first step elsewhere is needed. */
const YEARS_LONGER = 3;
/** Ready means at least half of the required skills, and no more than this many missing. */
const MAX_CORE_MISSING = 1;
/** With fewer key skills than this, having none of them says little. */
const NEW_TRADE_MIN_CORE = 2;
/** Activities where nearly everything is written or said in the language of the country. */
const LANGUAGE_CATS = ['writing', 'communication', 'partnerships'];

function degreeOf(a: Answers): number {
  // 1 master, 2 doctorate; a thesis or a master ending within six months counts, since that is when people apply
  if (a.edu === 'pg' || a.edu === 'pd') return 2;
  if (a.edu === 'ps') return a.timeline === 'lt6' || a.timeline === 'done' ? 2 : 1;
  return a.edu === 'mg' || a.timeline === 'lt6' || a.timeline === 'done' ? 1 : 0;
}

/** Interest never enters here: two people with the same background get the same answer whatever they like. */
export function readinessOf(a: Answers, c: Career): Readiness {
  const x = accessOf(c);
  const m = matchOf(c);
  const req: Requirement[] = [];
  let status: Status = 'ready';
  let months = 0;
  // what could rule the career out altogether and is not known: no other gap makes the answer clearer
  let open = false;
  const RANK: Record<Status, number> = { ready: 0, unknown: 1, prepare: 2, longer: 3 };
  const worst = (s: Status) => {
    if (RANK[s] > RANK[status]) status = s;
  };

  const have = a.exp === undefined ? null : YEARS[a.exp];
  const years = degreeOf(a) < 2 ? (x.masterYears ?? x.years) : x.years;
  if (years > 0) {
    const gap = x.postdoc && a.edu === 'pd' ? 0 : have === null ? null : years - have;
    // some experience, even short, is what « one more year than you have » supposes
    // « more than 5 years » has no upper end: only the person knows whether it covers an ad asking for eight or ten
    const ok = gap === null ? null : gap <= 0 || (gap <= YEARS_TOLERANCE && have! > 0) || (a.exp === 'gt5' ? null : false);
    req.push({ kind: 'exp', ok, years, ...(x.mixed ? { mixed: true as const } : {}) });
    if (ok === null) {
      worst('unknown');
      open ||= x.entry === 'senior';
    } else if (!ok) {
      worst(x.entry === 'senior' || (gap! >= YEARS_LONGER && !x.mixed) ? 'longer' : 'prepare');
      months += 12 * gap!;
    }
  }

  if (x.manages) {
    const ok = a.lead ? a.lead === 'team' : have === null || have >= 3 ? null : false;
    req.push({ kind: 'team', ok });
    if (ok === null) worst('unknown');
    else if (!ok) {
      worst('longer');
      months += 12;
    }
  }

  const need = x.degree === 'phd' ? 2 : x.degree === 'bachelor' ? 0 : 1;
  const has = degreeOf(a);
  if (has < need || need === 2) req.push({ kind: 'degree', ok: has >= need, degree: need === 2 ? 'phd' : 'master' });
  if (has < need) {
    // someone preparing the degree will have it; a master's graduate would need a whole doctorate
    const onTheWay = need - has === 1 && (a.edu === 'ps' || a.edu === 'ms');
    worst(onTheWay ? 'prepare' : 'longer');
    months += onTheWay ? 6 : 36;
  }

  if (x.credential) {
    const k = x.credential;
    const covered = k.covers?.some((id) => id === a.field || a.creds?.includes(id));
    const ok = covered || a.creds?.includes(k.id) || (k.id === 'law-degree' && a.field === 'law') ? true : k.id === 'law-degree' || (a.creds && KNOWN_CREDS.has(k.id)) ? false : null;
    req.push({ kind: 'credential', ok, id: k.id, legal: k.legal, label: k.label, always: k.always, ...(k.title ? { title: true as const } : {}) });
    if (k.always && ok === false) {
      worst('longer');
      months += 24;
    } else if (k.always && ok === null) worst(k.id === 'patent-exam' ? 'longer' : 'prepare');
    else if (k.title && !ok) worst('prepare');
  }

  const field = fieldRating(a.field, m.fields);
  if (x.specialty && field > 0) {
    const ok = a.spec ? x.specialty.some((id) => a.spec!.includes(id)) : null;
    req.push({ kind: 'specialty', ok, ids: x.specialty });
    if (ok === null) open = true;
    else if (!ok) {
      worst('longer');
      months += 24;
    }
  }
  if (field < 2) req.push({ kind: 'field', ok: field > 0, core: false });
  if (field === 0) {
    worst('longer');
    months += 24;
  }

  const core = m.skills.filter((s) => s.k === 'core').map((s) => s.id);
  if (core.length) {
    if (!a.know?.length) {
      req.push({ kind: 'skills', ok: null, missing: core });
      worst('unknown');
    } else {
      const missing = core.filter((id) => !a.know!.includes(id));
      const ok = missing.length <= MAX_CORE_MISSING && missing.length * 2 <= core.length;
      req.push({ kind: 'skills', ok, missing });
      // none of the key skills, from another discipline: a change of trade, not a preparation of a few months
      const newTrade = core.length >= NEW_TRADE_MIN_CORE && missing.length === core.length && field < 2;
      if (!ok) worst(newTrade ? 'longer' : 'prepare');
      months += newTrade ? 12 : 2 * missing.length;
    }
  }

  if (a.location === 'FR' && a.french === 'basic' && LANGUAGE_CATS.some((k) => (m.cats[k] ?? 0) >= 3)) {
    req.push({ kind: 'french', ok: false });
    worst('prepare');
    months += 9;
  }

  const final: Status = open && (status as Status) !== 'longer' ? 'unknown' : status;
  return { status: final, effort: months <= 3 ? 'low' : months < 12 ? 'medium' : 'high', requirements: req };
}

/**
 * The specialities worth asking about in each field: those that at least one published career of the field names.
 * A field with a single one, itself marginal, is not asked (law).
 */
export function specialtiesByField(careers: Career[], fields: string[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const f of fields) {
    const ids = new Set(careers.filter((c) => c.published && fieldRating(f, matchOf(c).fields) > 0).flatMap((c) => accessOf(c).specialty ?? []));
    if (ids.size > 1) out[f] = [...ids];
  }
  return out;
}

/** Granted by an authority once hired, not studied for: it says nothing against applying. */
const NOT_A_DIPLOMA = new Set(['security-clearance']);
/** The post rests on a diploma the person has not said they hold: no adviser would name it first. */
export const lacksDiploma = (r: Pick<Readiness, 'requirements'>) =>
  r.requirements.some((x) => x.kind === 'credential' && x.ok !== true && (x.always || !!x.title) && !NOT_A_DIPLOMA.has(x.id));

/** Diplomas the question « creds » lists: only for these does leaving the box empty mean « no ». */
export const KNOWN_CREDS = new Set(['engineer', 'pharmacist', 'physician', 'vet', 'law-degree', 'psychologist']);
