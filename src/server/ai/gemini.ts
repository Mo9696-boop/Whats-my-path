import { z } from 'zod';
import type { AnalysisSections } from '../../engine/types';
import type { AiInput, AiProvider } from './provider';
import { buildPrompt } from './prompt';

export const GEMINI_TIMEOUT_MS = 20_000;
const SECTION_MAX = 2000;

const section = z.string().trim().min(1).max(SECTION_MAX);

/** Mirrors AnalysisSections exactly; unknown keys are dropped, anything missing or runaway throws. */
const sectionsSchema = z.object({
  opening: section,
  strengths: section,
  careerFit: section,
  challenge: section,
  nextSteps: z.array(section).min(1).max(8),
}) satisfies z.ZodType<AnalysisSections>;

const envelopeSchema = z.object({
  candidates: z
    .array(z.object({ content: z.object({ parts: z.array(z.object({ text: z.string() })).min(1) }) }))
    .min(1),
  usageMetadata: z
    .object({
      promptTokenCount: z.number().int().nonnegative().optional(),
      candidatesTokenCount: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

const STRING = { type: 'STRING' } as const;

/** Gemini responseSchema (OpenAPI subset) matching AnalysisSections. */
export const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    opening: STRING,
    strengths: STRING,
    careerFit: STRING,
    challenge: STRING,
    nextSteps: { type: 'ARRAY', items: STRING },
  },
  required: ['opening', 'strengths', 'careerFit', 'challenge', 'nextSteps'],
  propertyOrdering: ['opening', 'strengths', 'careerFit', 'challenge', 'nextSteps'],
} as const;

// Error messages are fixed strings: never the API key, never the response body.
const fail = (what: string): never => {
  throw new Error(`gemini: ${what}`);
};

export function makeGeminiProvider(apiKey: string, model: string, timeoutMs = GEMINI_TIMEOUT_MS): AiProvider {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  return {
    name: 'gemini',
    model,
    async generate(input: AiInput) {
      const { system, user } = buildPrompt(input);
      const body = JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.7,
          maxOutputTokens: 2048,
        },
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let status: number;
      let raw: string;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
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

      let parsed: unknown;
      try {
        parsed = JSON.parse(env.data.candidates[0].content.parts.map((p) => p.text).join(''));
      } catch {
        return fail('model output is not JSON');
      }
      const sections = sectionsSchema.safeParse(parsed);
      if (!sections.success) return fail('model output does not match the analysis schema');

      return {
        sections: sections.data,
        inputTokens: env.data.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: env.data.usageMetadata?.candidatesTokenCount ?? 0,
      };
    },
  };
}
