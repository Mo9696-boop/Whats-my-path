import type { AnalysisSections, Lang, ResultSnapshot } from '../../engine/types';
import type { Env } from '../env';
import { makeGeminiProvider } from './gemini';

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

/** The configured provider, or null (AI off) unless AI_ENABLED==='true' && AI_PROVIDER==='gemini' && AI_API_KEY && AI_MODEL. */
export function makeAiProvider(env: Env): AiProvider | null {
  if (env.AI_ENABLED !== 'true' || env.AI_PROVIDER !== 'gemini' || !env.AI_API_KEY || !env.AI_MODEL) return null;
  return makeGeminiProvider(env.AI_API_KEY, env.AI_MODEL);
}
