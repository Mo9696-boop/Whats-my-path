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
  if (provider === 'gemini') return makeGeminiProvider(key, model);
  if (provider === 'mistral') return makeMistralProvider(key, model);
  return null;
}

/** Tries `primary`, and on any failure `backup`; logs only the primary's fixed failure reason. */
export function makeChainProvider(primary: AiProvider, backup: AiProvider): AiProvider {
  return {
    name: `${primary.name}+${backup.name}`,
    model: primary.model,
    async generate(input) {
      try {
        const r = await primary.generate(input);
        return { ...r, model: r.model ?? primary.model };
      } catch (e) {
        console.error('[ai.primary] failed, using backup:', e instanceof Error && /^\w+: [\w .-]{1,60}$/.test(e.message) ? e.message : 'error');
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
