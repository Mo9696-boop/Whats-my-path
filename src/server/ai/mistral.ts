import { z } from 'zod';
import type { AnalysisSections } from '../../engine/types';
import type { AiInput, AiProvider } from './provider';
import { buildPrompt } from './prompt';
import { sectionsIn } from './gemini';
import type { AiTask, AiTaskResult, TaskRunner } from './task';

export const MISTRAL_TIMEOUT_MS = 25_000;
const URL = 'https://api.mistral.ai/v1/chat/completions';

/** Standard JSON Schema for AnalysisSections (Mistral structured output). */
const SECTION = { type: 'string' } as const;
export const MISTRAL_SCHEMA = {
  type: 'object',
  properties: {
    opening: SECTION,
    strengths: SECTION,
    careerFit: SECTION,
    challenge: SECTION,
    nextSteps: { type: 'array', items: SECTION },
  },
  required: ['opening', 'strengths', 'careerFit', 'challenge', 'nextSteps'],
  additionalProperties: false,
} as const;

/** The personal analysis as a generic structured task. */
export function analysisTask(input: AiInput): AiTask<AnalysisSections> {
  const { system, user } = buildPrompt(input);
  return { name: 'analysis', system, user, schema: MISTRAL_SCHEMA, parse: sectionsIn(input.lang), temperature: 0.7, maxTokens: 4096 };
}

const envelopeSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string() }),
        finish_reason: z.string().nullable().optional(),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative().optional(),
      completion_tokens: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

const FINISH_REASONS = new Set(['length', 'model_length', 'error', 'tool_calls']);

export const GROQ_TIMEOUT_MS = 15_000;
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

export function makeMistralProvider(apiKey: string, model: string, timeoutMs = MISTRAL_TIMEOUT_MS): AiProvider {
  return makeChatCompletionsProvider('mistral', URL, apiKey, model, timeoutMs, {});
}

/** Groq (OpenAI-compatible). gpt-oss models reason; 'low' keeps the answer fast. */
export function makeGroqProvider(apiKey: string, model: string, timeoutMs = GROQ_TIMEOUT_MS): AiProvider & TaskRunner {
  return makeChatCompletionsProvider('groq', GROQ_URL, apiKey, model, timeoutMs, model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {});
}

/** Any OpenAI-style /chat/completions API with json_schema structured output. */
function makeChatCompletionsProvider(
  name: string,
  url: string,
  apiKey: string,
  model: string,
  timeoutMs: number,
  extra: Record<string, unknown>,
): AiProvider & TaskRunner {
  // Error messages are fixed strings: never the API key, never the response body.
  const fail = (what: string): never => {
    throw new Error(`${name}: ${what}`);
  };
  async function run<T>(task: AiTask<T>): Promise<AiTaskResult<T>> {
    const body = JSON.stringify({
      model,
      messages: [
        { role: 'system', content: task.system },
        { role: 'user', content: task.user },
      ],
      response_format: { type: 'json_schema', json_schema: { name: task.name, schema: task.schema, strict: true } },
      temperature: task.temperature,
      max_tokens: task.maxTokens,
      ...extra,
      ...(task.effort && 'reasoning_effort' in extra ? { reasoning_effort: task.effort } : {}),
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let status: number;
    let raw: string;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body,
        signal: controller.signal,
      });
      status = res.status;
      raw = await res.text();
    } catch {
      return fail(controller.signal.aborted ? 'timeout' : 'request failed');
    } finally {
      clearTimeout(timer);
    }
    if (status < 200 || status >= 300) return fail(`http ${status}`);

    let envelope: unknown;
    try {
      envelope = JSON.parse(raw);
    } catch {
      return fail('response is not JSON');
    }
    const env = envelopeSchema.safeParse(envelope);
    if (!env.success) return fail('unexpected response shape');

    const reason = env.data.choices[0].finish_reason;
    if (reason !== 'stop') return fail(`finish ${reason && FINISH_REASONS.has(reason) ? reason : 'unknown'}`);

    let parsed: unknown;
    try {
      parsed = JSON.parse(env.data.choices[0].message.content);
    } catch {
      return fail('model output is not JSON');
    }
    const value = task.parse.safeParse(parsed);
    if (!value.success) return fail(`model output does not match the ${task.name} schema`);

    return {
      value: value.data,
      inputTokens: env.data.usage?.prompt_tokens ?? 0,
      outputTokens: env.data.usage?.completion_tokens ?? 0,
      model,
    };
  }
  return {
    name,
    model,
    run,
    async generate(input: AiInput) {
      const { value, ...rest } = await run(analysisTask(input));
      return { sections: value, ...rest };
    },
  };
}
