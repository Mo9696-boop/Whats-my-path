import { z } from 'zod';
import type { AnalysisSections, Lang } from '../../engine/types';
import type { AiInput, AiProvider } from './provider';
import { isIn } from './language';
import { buildPrompt } from './prompt';

const RETRY_PAUSE_MS = 1_500;
export const GEMINI_TIMEOUT_MS = 50_000; // newer flash models think longer; + Mistral 25s stays under the 90s client wait and the 2-min claim TTL
const SECTION_MAX = 2000;

// Models sometimes open a section with stray punctuation (": Vous avez…"); strip it before validating.
const section = z
  .string()
  .transform((v) => v.trim().replace(/^[:;,.\-–—…\s]+/u, ''))
  .pipe(z.string().min(1).max(SECTION_MAX));

/** Mirrors AnalysisSections exactly; unknown keys are dropped, anything missing or runaway throws. */
export const sectionsSchema = z.object({
  opening: section,
  strengths: section,
  careerFit: section,
  challenge: section,
  nextSteps: z.array(section).min(1).max(8),
}) satisfies z.ZodType<AnalysisSections>;

/** The same, refused when a section is in the other language: the next model is tried. */
export const sectionsIn = (lang: Lang) =>
  sectionsSchema.refine((o) => [o.opening, o.strengths, o.careerFit, o.challenge, ...o.nextSteps].every((s) => isIn(lang, s)));

const envelopeSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string() })).min(1) }),
        finishReason: z.string().optional(),
      }),
    )
    .min(1),
  usageMetadata: z
    .object({
      promptTokenCount: z.number().int().nonnegative().optional(),
      candidatesTokenCount: z.number().int().nonnegative().optional(),
      thoughtsTokenCount: z.number().int().nonnegative().optional(),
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

/** Known non-STOP finish reasons; anything else is reported as 'unknown' (never echo response text). */
const FINISH_REASONS = new Set([
  'FINISH_REASON_UNSPECIFIED',
  'MAX_TOKENS',
  'SAFETY',
  'RECITATION',
  'LANGUAGE',
  'OTHER',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'MALFORMED_FUNCTION_CALL',
  'IMAGE_SAFETY',
]);

// Error messages are fixed strings: never the API key, never the response body.
const fail = (what: string): never => {
  throw new Error(`gemini: ${what}`);
};

export function makeGeminiProvider(apiKey: string, model: string, timeoutMs = GEMINI_TIMEOUT_MS): AiProvider {
  // accept AI_MODEL given as 'models/gemini-…' as well as 'gemini-…'
  const modelId = model.replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`;

  return {
    name: 'gemini',
    model: modelId,
    async generate(input: AiInput) {
      const { system, user } = buildPrompt(input);
      const makeBody = (lowThinking: boolean) =>
        JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
            temperature: 0.7,
            // room for any thinking tokens, which count against this limit
            maxOutputTokens: 8192,
            // Long thinking made answers miss the deadline; a short, well-specified writing task needs little.
            ...(lowThinking ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
          },
        });
      let body = makeBody(true);
      let thinkingDropped = false;

      // One overall deadline; a transient 500/503 (model overloaded) is retried once after a short pause.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let status = 0;
      let raw = '';
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          if (attempt > 0) await new Promise((r) => setTimeout(r, RETRY_PAUSE_MS));
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
            body,
            signal: controller.signal,
          });
          status = res.status;
          raw = await res.text();
          // A model that does not accept thinkingLevel answers 400: retry once without it.
          if (status === 400 && !thinkingDropped) {
            thinkingDropped = true;
            body = makeBody(false);
            attempt--;
            continue;
          }
          if (status !== 500 && status !== 503) break;
        }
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

      const reason = env.data.candidates[0].finishReason;
      if (reason !== 'STOP') return fail(`finish ${reason !== undefined && FINISH_REASONS.has(reason) ? reason : 'unknown'}`);

      let parsed: unknown;
      try {
        parsed = JSON.parse(env.data.candidates[0].content.parts.map((p) => p.text).join(''));
      } catch {
        return fail('model output is not JSON');
      }
      const sections = sectionsIn(input.lang).safeParse(parsed);
      if (!sections.success) return fail('model output does not match the analysis schema');

      return {
        sections: sections.data,
        inputTokens: env.data.usageMetadata?.promptTokenCount ?? 0,
        // thought tokens are billed as output but excluded from candidatesTokenCount
        outputTokens: (env.data.usageMetadata?.candidatesTokenCount ?? 0) + (env.data.usageMetadata?.thoughtsTokenCount ?? 0),
      };
    },
  };
}
