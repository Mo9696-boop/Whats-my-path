import { describe, expect, it, vi } from 'vitest';
import { makeWorkersAiProvider, type AiBinding } from '../../src/server/ai/workers-ai';
import { makeAiProvider, type AiInput } from '../../src/server/ai/provider';
import { makeDeps } from '../../src/server/make-deps';
import type { AnalysisSections } from '../../src/engine/types';
import type { Env } from '../../src/server/env';

const sections: AnalysisSections = {
  opening: 'Vous aimez la paillasse.',
  strengths: 'Rigueur.',
  careerFit: 'La R&D vous va.',
  challenge: 'Le réseau.',
  nextSteps: ['Parler à deux chercheurs en R&D'],
};
const input: AiInput = {
  lang: 'fr',
  profile: { id: 'builder', name: 'Le Bâtisseur', tagline: 't', description: 'd', color: '#000' },
  topCareers: [],
  answersLabels: { edu: 'En doctorat' },
  freeText: 'Protéines.',
};
const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const binding = (out: unknown | (() => Promise<unknown>)): AiBinding & { run: ReturnType<typeof vi.fn> } => ({
  run: vi.fn(typeof out === 'function' ? (out as () => Promise<unknown>) : async () => out),
});

describe('makeWorkersAiProvider', () => {
  it('sends a structured-output request and accepts an object response', async () => {
    const b = binding({ response: sections, usage: { prompt_tokens: 10, completion_tokens: 20 } });
    const r = await makeWorkersAiProvider(b, MODEL).generate(input);
    expect(r).toEqual({ sections, inputTokens: 10, outputTokens: 20, model: MODEL });
    const [model, req] = b.run.mock.calls[0] as [string, { messages: { role: string }[]; response_format: { type: string } }];
    expect(model).toBe(MODEL);
    expect(req.messages.map((m) => m.role)).toEqual(['system', 'user']);
    expect(req.response_format.type).toBe('json_schema');
  });
  it('accepts a JSON string response', async () => {
    const r = await makeWorkersAiProvider(binding({ response: JSON.stringify(sections) }), MODEL).generate(input);
    expect(r.sections).toEqual(sections);
  });
  it('fails with fixed messages', async () => {
    await expect(makeWorkersAiProvider(binding({ response: 'nope' }), MODEL).generate(input)).rejects.toThrow('workers-ai: model output is not JSON');
    await expect(makeWorkersAiProvider(binding({ response: { opening: 'x' } }), MODEL).generate(input)).rejects.toThrow(
      'workers-ai: model output does not match the analysis schema',
    );
    await expect(makeWorkersAiProvider(binding(async () => { throw new Error('secret detail'); }), MODEL).generate(input)).rejects.toThrow(
      /^workers-ai: request failed$/,
    );
  });
  it('times out', async () => {
    vi.useFakeTimers();
    try {
      const p = makeWorkersAiProvider(binding(() => new Promise(() => {})), MODEL, 1000).generate(input).catch((e: Error) => e.message);
      await vi.advanceTimersByTimeAsync(1000);
      expect(await p).toBe('workers-ai: timeout');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Workers AI wiring', () => {
  const env = (o: Partial<Env>): Env => ({
    SUPABASE_URL: 'http://x', SUPABASE_SERVICE_ROLE_KEY: 'k', RATE_LIMIT_SALT: 's', DEV: '',
    AI_ENABLED: 'true', AI_PROVIDER: 'gemini', AI_API_KEY: 'k', AI_MODEL: 'g',
    AI_FALLBACK_PROVIDER: 'workers-ai', AI_FALLBACK_API_KEY: '', AI_FALLBACK_MODEL: MODEL, ...o,
  });
  it('chains gemini then workers-ai when the binding exists', () => {
    expect(makeAiProvider(env({}), binding({}))?.name).toBe('gemini+workers-ai');
  });
  it('drops workers-ai without a binding', () => expect(makeAiProvider(env({}))?.name).toBe('gemini'));
  it('makeDeps passes the AI binding through', () => {
    expect(makeDeps({ ...env({}), AI: binding({}) }).ai?.name).toBe('gemini+workers-ai');
    expect(makeDeps({ ...env({}), AI: 'not a binding' }).ai?.name).toBe('gemini');
  });
});
