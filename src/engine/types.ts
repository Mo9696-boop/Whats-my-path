export type Lang = 'fr' | 'en';
export type I18n = { en: string; fr?: string };

export interface Answers {
  location: string; // ISO alpha-2, e.g. "FR"
  edu: 'ms' | 'mg' | 'ps' | 'pg' | 'pd';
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
  min_stage: number;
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
  required: true;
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
    matchedCategories: string[];
  }[];
  analysis: AnalysisSections;
  roadmap: Roadmap;
}
