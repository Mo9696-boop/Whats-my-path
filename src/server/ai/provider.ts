import type { AnalysisSections, Lang, ResultSnapshot } from '../../engine/types';
import type { Env } from '../env';
import { makeGeminiProvider } from './gemini';
import { makeFakeProvider } from './fake';
import { makeMistralProvider } from './mistral';
import { makeWorkersAiProvider, type AiBinding } from './workers-ai';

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
  // throws on any failure; `model` names the model that actually answered (a chain may fall back)
  generate(input: AiInput): Promise<{ sections: AnalysisSections; inputTokens: number; outputTokens: number; model?: string }>;
}

function makeOne(provider: string, key: string, model: string, binding?: AiBinding): AiProvider | null {
  if (provider === 'workers-ai') return binding && model ? makeWorkersAiProvider(binding, model) : null;
  if (!key || !model) return null;
  if (provider === 'gemini') {
    // AI_MODEL may list a second, lighter model ("gemini-flash-latest,gemini-flash-lite-latest"),
    // tried when the first is overloaded or slow, before leaving Google for the backup provider.
    const [first, second] = model.split(',').map((m) => m.trim()).filter(Boolean);
    if (!first) return null;
    if (!second) return makeGeminiProvider(key, first);
    return makeChainProvider(makeGeminiProvider(key, first, GEMINI_FIRST_TIMEOUT_MS), makeGeminiProvider(key, second, GEMINI_SECOND_TIMEOUT_MS), '[ai.gemini] first model failed, trying the second:');
  }
  if (provider === 'mistral') return makeMistralProvider(key, model);
  return null;
}

// With two Gemini models: 35 s + 25 s, then Workers AI 25 s, stays under the 90 s client wait.
const GEMINI_FIRST_TIMEOUT_MS = 35_000;
const GEMINI_SECOND_TIMEOUT_MS = 25_000;

/** Fixed-string provider errors ("workers-ai: timeout") are safe to log; anything else is logged as 'error'. */
export function safeReason(e: unknown): string {
  return e instanceof Error && /^[\w-]+: [\w .-]{1,60}$/.test(e.message) ? e.message : 'error';
}

/** Tries `primary`, and on any failure `backup`; logs only the primary's fixed failure reason. */
export function makeChainProvider(primary: AiProvider, backup: AiProvider, label = '[ai.primary] failed, using backup:'): AiProvider {
  return {
    name: `${primary.name}+${backup.name}`,
    model: primary.model,
    async generate(input) {
      try {
        const r = await primary.generate(input);
        return { ...r, model: r.model ?? primary.model };
      } catch (e) {
        console.error(label, safeReason(e));
        const r = await backup.generate(input);
        return { ...r, model: r.model ?? backup.model };
      }
    },
  };
}

/**
 * The configured provider, or null (AI off). Needs AI_ENABLED==='true' and a usable primary
 * (AI_PROVIDER gemini|mistral, AI_API_KEY, AI_MODEL) and/or backup (AI_FALLBACK_PROVIDER,
 * AI_FALLBACK_API_KEY, AI_FALLBACK_MODEL). With both, the backup answers when the primary fails.
 * Local development only: AI_PROVIDER==='fake' with DEV==='true' gives a fixed, offline provider.
 */
/** `binding` is the Pages Workers AI binding (env.AI), used when a provider is 'workers-ai'. */
export function makeAiProvider(env: Env, binding?: AiBinding): AiProvider | null {
  if (env.AI_ENABLED === 'true' && env.AI_PROVIDER === 'fake' && env.DEV === 'true') return makeFakeProvider();
  if (env.AI_ENABLED !== 'true') return null;
  const primary = makeOne(env.AI_PROVIDER, env.AI_API_KEY, env.AI_MODEL, binding);
  const backup = makeOne(env.AI_FALLBACK_PROVIDER, env.AI_FALLBACK_API_KEY, env.AI_FALLBACK_MODEL, binding);
  if (primary && backup) return makeChainProvider(primary, backup);
  return primary ?? backup;
}
