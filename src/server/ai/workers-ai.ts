import type { AiInput, AiProvider } from './provider';
import { analysisTask } from './mistral';
import type { AiTask, AiTaskResult, TaskRunner } from './task';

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
export function makeWorkersAiProvider(binding: AiBinding, model: string, timeoutMs = WORKERS_AI_TIMEOUT_MS): AiProvider & TaskRunner {
  // gpt-oss models take and return the OpenAI chat shape; the others Cloudflare's own ({ response })
  const openAiShape = model.includes('gpt-oss');
  async function run<T>(task: AiTask<T>): Promise<AiTaskResult<T>> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('workers-ai: timeout')), timeoutMs);
    });
    let out: unknown;
    try {
      out = await Promise.race([
        binding.run(model, {
          messages: [
            { role: 'system', content: task.system },
            { role: 'user', content: task.user },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: openAiShape ? { name: task.name, schema: task.schema, strict: true } : task.schema,
          },
          ...(openAiShape ? { reasoning_effort: task.effort ?? 'low' } : {}),
          temperature: task.temperature,
          max_tokens: task.maxTokens,
        }),
        timeout,
      ]);
    } catch (e) {
      return fail(e instanceof Error && e.message === 'workers-ai: timeout' ? 'timeout' : 'request failed');
    } finally {
      clearTimeout(timer);
    }

    const o = (out ?? {}) as { response?: unknown; choices?: { message?: { content?: unknown } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    let parsed: unknown = o.response ?? o.choices?.[0]?.message?.content;
    if (typeof parsed === 'string') {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        return fail('model output is not JSON');
      }
    }
    const value = task.parse.safeParse(parsed);
    if (!value.success) return fail(`model output does not match the ${task.name} schema`);
    return {
      value: value.data,
      inputTokens: o.usage?.prompt_tokens ?? 0,
      outputTokens: o.usage?.completion_tokens ?? 0,
      model,
    };
  }
  return {
    name: 'workers-ai',
    model,
    run,
    async generate(input: AiInput) {
      const { value, ...rest } = await run(analysisTask(input));
      return { sections: value, ...rest };
    },
  };
}
