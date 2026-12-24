import type { AnalysisSections, Lang, ResultSnapshot } from '../../engine/types';
import type { Env } from '../env';
import { makeGeminiProvider } from './gemini';
import { makeFakeProvider, makeFakeRunner } from './fake';
import { chainRunners, type TaskRunner } from './task';
import { makeGroqProvider, makeMistralProvider } from './mistral';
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
  if (provider === 'groq') return makeGroqProvider(key, model);
  return null;
}

// Gemini 30 s + Gemini Lite 20 s + Groq 15 s + Workers AI 20 s stays under the 90 s client wait.
const GEMINI_FIRST_TIMEOUT_MS = 30_000;
const GEMINI_SECOND_TIMEOUT_MS = 20_000;
const LAST_RESORT_TIMEOUT_MS = 20_000;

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
  let backup = makeOne(env.AI_FALLBACK_PROVIDER, env.AI_FALLBACK_API_KEY, env.AI_FALLBACK_MODEL, binding);
  // Optional third step: Cloudflare Workers AI (no key, no external account) after the backup.
  if (env.AI_LAST_RESORT_MODEL && binding && env.AI_FALLBACK_PROVIDER !== 'workers-ai') {
    const last = makeWorkersAiProvider(binding, env.AI_LAST_RESORT_MODEL, LAST_RESORT_TIMEOUT_MS);
    backup = backup ? makeChainProvider(backup, last, '[ai.backup] failed, using last resort:') : last;
  }
  if (primary && backup) return makeChainProvider(primary, backup);
  return primary ?? backup;
}

const TOOLS_GROQ_TIMEOUT_MS = 30_000;
const TOOLS_WORKERS_TIMEOUT_MS = 40_000;
/** The model Groq serves too. The llama used as last resort for the analysis returns empty lists on these tasks. */
const TOOLS_WORKERS_MODEL = '@cf/openai/gpt-oss-120b';

/**
 * The AI behind the application tools (job ad, CV line, interview): Groq, then Workers AI. Never Google, which may
 * reuse what it receives: people paste CV lines here. Reads the same settings as the backup steps of the analysis.
 */
export function makeToolsRunner(env: Env, binding?: AiBinding): TaskRunner | null {
  if (env.AI_ENABLED !== 'true') return null;
  if (env.AI_PROVIDER === 'fake') return env.DEV === 'true' ? makeFakeRunner() : null;
  const groq =
    env.AI_FALLBACK_PROVIDER === 'groq' && env.AI_FALLBACK_API_KEY && env.AI_FALLBACK_MODEL
      ? makeGroqProvider(env.AI_FALLBACK_API_KEY, env.AI_FALLBACK_MODEL, TOOLS_GROQ_TIMEOUT_MS)
      : null;
  const workers = binding ? makeWorkersAiProvider(binding, TOOLS_WORKERS_MODEL, TOOLS_WORKERS_TIMEOUT_MS) : null;
  if (groq && workers) return chainRunners(groq, workers, (e) => console.error('[ai.tools] groq failed, using workers-ai:', safeReason(e)));
  return groq ?? workers;
}
