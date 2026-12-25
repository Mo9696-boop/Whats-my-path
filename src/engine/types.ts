import type { Effort, Requirement, Status } from './access';

export type Lang = 'fr' | 'en';
export type I18n = { en: string; fr?: string };

export type Timeline = 'lt6' | 'm6_18' | 'gt18' | 'done';

export interface Answers {
  location: string; // ISO alpha-2, e.g. "FR"
  edu: 'ms' | 'mg' | 'ps' | 'pg' | 'pd';
  /** When the contract or thesis ends. Optional: submissions made before the question existed lack it (see timelineOf). */
  timeline?: Timeline;
  field: string;
  /** Skills the user already has (option set « know »). Optional: added in quiz version 3. */
  know?: string[];
  /** No longer asked (quiz version 4): it changed nothing in the ranking. Saved answers may hold it. */
  satisfaction?: string;
  /** Work experience outside academic research. Asked since quiz version 4. */
  exp?: 'none' | 'lt2' | 'y2_5' | 'gt5';
  /** Optional details, asked after a first result: they change readiness, not interests. */
  /** Has managed a team (students do not count). */
  lead?: 'team' | 'none';
  creds?: string[];
  spec?: string[];
  prep?: 'now' | 'm3' | 'm12';
  french?: 'pro' | 'basic';
  mobility?: 'local' | 'country' | 'abroad' | 'remote';
  goals: string[];
  cats: string[];
  values: string[];
  workstyle: string;
  risk: string;
}

export interface Career {
  id: string;
  sector: string;
  categories: string[];
  goals: string[];
  /** Research fields (field option ids) the career is open to, or ["any"]. Missing means ["any"]. */
  fields?: string[];
  min_stage: number;
  /** Highest education rank (0-4) for which the career is a sensible target; above it the profile is overqualified. Missing means 4. */
  max_stage?: number;
  title: I18n;
  description: I18n;
  published: boolean;
}

export interface ProfileType {
  id: string;
  name: I18n;
  tagline: I18n;
  description: I18n;
  color: string;
}

export interface QuizQuestion {
  id: keyof Answers;
  type: 'single' | 'multi' | 'country';
  optionsRef?: string;
  /** false only for questions added after launch: older submissions must stay valid without them. */
  required: boolean;
  /** multi only: the most choices allowed. */
  max?: number;
  step: number; // 1-based screen the question appears on; workstyle and risk share the last screen
  prompt: I18n;
  sub?: I18n; // screen subtitle
  title?: I18n; // screen title, only where the prompt is a sub-label (shared screen)
}

export interface Quiz {
  id: string;
  version: number;
  title: I18n;
  questions: QuizQuestion[];
}

export interface Content {
  quiz: Quiz;
  options: Record<string, { id: string; label: I18n; desc?: I18n }[]>;
  categories: {
    id: string;
    label: I18n;
    sub: I18n;
    icon_svg: string;
    colors: { bg: string; light: string; text: string; mid: string };
  }[];
  profileTypes: ProfileType[];
  careers: Career[];
}

export type CareerLevel = 'top' | 'good' | 'explore';

/** Points by theme, kept so that a rank can be explained. */
export interface Parts {
  cats: number;
  goals: number;
  way: number;
  field: number;
  skills: number;
  access: number;
}

export interface ScoredCareer {
  id: string;
  score: number;
  matchedCategories: string[];
}

export interface AnalysisSections {
  opening: string;
  strengths: string;
  careerFit: string;
  challenge: string;
  nextSteps: string[];
  /** Set when the AI wrote it in another language than the saved result. */
  lang?: Lang;
}

export interface RoadmapSection {
  id: string;
  title: string;
  paragraphs: string[];
  items: string[];
}

export interface Roadmap {
  sections: RoadmapSection[];
}

/** Three separate judgments, as codes the page turns into sentences: wishes, readiness today, effort to get there. */
export interface CareerFit {
  /** How close the work is to the stated wishes. Says nothing about being hired. */
  interest: 'high' | 'mid' | 'low';
  status: Status;
  effort: Effort;
  requirements: Requirement[];
  /** Every reason, strongest first (the page says once those its cards share): « cat:data:3 » (3: core of the week), « goal:rd », « field:core », « skill:data-stats+data-python », « style:leading », « risk », « value:stability ». */
  why: string[];
  /** The main task of the job, from its page. */
  task?: I18n;
  /** The most important thing to know against it: a requirement kind, or « style », « risk », « remote », « region », « overqualified », « mixed ». */
  limit: string;
  /** « offer », « answer », « skill:<id> », « firstjob », « career:<id> » or « check ». */
  next: string;
  /** The first post to look for when experience is missing: career id and what to type in a job board. */
  first?: { id: string; q: string };
  /** What most separates it from the first career of the list. */
  lower?: 'cats' | 'goals' | 'way' | 'field' | 'skills' | 'access';
}

export interface ResultSnapshot {
  lang: Lang;
  profile: {
    id: string;
    name: string;
    tagline: string;
    description: string;
    color: string;
    /** A second type the answers fit nearly as well. */
    also?: { id: string; name: string };
  };
  careers: {
    id: string;
    title: string;
    sector: string;
    description: string;
    score: number;
    /** Absent in snapshots saved before levels existed. */
    level?: CareerLevel;
    matchedCategories: string[];
    /** Option ids of the skills the career asks for, split by what the user ticked. Absent when the question was skipped. */
    skills?: { have: string[]; missing: string[] };
    /** The same skills, not split, when the question was skipped: the reader can tick them on the career map. */
    asks?: string[];
    /** The answers do not separate this career from the one above it. */
    tied?: true;
    /** Why this career, and what stands in the way. Absent in snapshots saved before quiz version 4. */
    fit?: CareerFit;
  }[];
  analysis: AnalysisSections;
  roadmap: Roadmap;
}
