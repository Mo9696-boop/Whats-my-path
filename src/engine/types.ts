export type Lang = 'fr' | 'en';
export type I18n = { en: string; fr?: string };

export type Timeline = 'lt6' | 'm6_18' | 'gt18' | 'done';

export interface Answers {
  location: string; // ISO alpha-2, e.g. "FR"
  edu: 'ms' | 'mg' | 'ps' | 'pg' | 'pd';
  /** When the contract or thesis ends. Optional: submissions made before the question existed lack it (see timelineOf). */
  timeline?: Timeline;
  field: string;
  satisfaction: string;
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

export interface ResultSnapshot {
  lang: Lang;
  profile: { id: string; name: string; tagline: string; description: string; color: string };
  careers: {
    id: string;
    title: string;
    sector: string;
    description: string;
    score: number;
    /** Absent in snapshots saved before levels existed. */
    level?: CareerLevel;
    matchedCategories: string[];
  }[];
  analysis: AnalysisSections;
  roadmap: Roadmap;
}
