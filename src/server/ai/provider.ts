import type { AnalysisSections, Lang, ResultSnapshot } from '../../engine/types';

export interface AiInput {
  lang: Lang;
  profile: ResultSnapshot['profile'];
  topCareers: ResultSnapshot['careers'];
  answersLabels: Record<string, string | string[]>;
  freeText: string;
}

export interface AiProvider {
  name: string;
  model: string;
  generate(input: AiInput): Promise<{ sections: AnalysisSections; inputTokens: number; outputTokens: number }>; // throws on any failure
}
