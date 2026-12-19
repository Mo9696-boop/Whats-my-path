import type { AiInput, AiProvider } from './provider';
import { buildPrompt } from './prompt';
import { sectionsSchema } from './gemini';
import { MISTRAL_SCHEMA } from './mistral';

export const WORKERS_AI_TIMEOUT_MS = 25_000;

/** The slice of Cloudflare's Workers AI binding this adapter uses. */
export interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

// Error messages are fixed strings: never the model output.
const fail = (what: string): never => {
  throw new Error(`workers-ai: ${what}`);
};

/** Cloudflare Workers AI through the Pages `AI` binding: free daily allowance, no API key, no new processor. */
export function makeWorkersAiProvider(binding: AiBinding, model: string, timeoutMs = WORKERS_AI_TIMEOUT_MS): AiProvider {
  return {
    name: 'workers-ai',
    model,
    async generate(input: AiInput) {
      const { system, user } = buildPrompt(input);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('workers-ai: timeout')), timeoutMs);
      });
      let out: unknown;
      try {
        out = await Promise.race([
          binding.run(model, {
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ],
            response_format: { type: 'json_schema', json_schema: MISTRAL_SCHEMA },
            temperature: 0.7,
            max_tokens: 4096,
          }),
          timeout,
        ]);
      } catch (e) {
        return fail(e instanceof Error && e.message === 'workers-ai: timeout' ? 'timeout' : 'request failed');
      } finally {
        clearTimeout(timer);
      }

      const o = (out ?? {}) as { response?: unknown; usage?: { prompt_tokens?: number; completion_tokens?: number } };
      let parsed: unknown = o.response;
      if (typeof parsed === 'string') {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          return fail('model output is not JSON');
        }
      }
      const sections = sectionsSchema.safeParse(parsed);
      if (!sections.success) return fail('model output does not match the analysis schema');
      return {
        sections: sections.data,
        inputTokens: o.usage?.prompt_tokens ?? 0,
        outputTokens: o.usage?.completion_tokens ?? 0,
        model,
      };
    },
  };
}
