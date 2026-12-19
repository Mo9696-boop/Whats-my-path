import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeMistralProvider } from '../../src/server/ai/mistral';
import { makeAiProvider, makeChainProvider, type AiInput, type AiProvider } from '../../src/server/ai/provider';
import type { AnalysisSections } from '../../src/engine/types';
import type { Env } from '../../src/server/env';

const KEY = 'mistral-key-SECRET-456';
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
  freeText: 'Je travaille sur le repliement des protéines.',
};
const body = (content: string, finish: string | null = 'stop') =>
  JSON.stringify({ choices: [{ message: { content }, finish_reason: finish }], usage: { prompt_tokens: 100, completion_tokens: 200 } });

afterEach(() => vi.unstubAllGlobals());

async function failure(p: Promise<unknown>) {
  const e = await p.then(() => null, (x: unknown) => x as Error);
  expect(e).toBeInstanceOf(Error);
  expect(e!.message).not.toContain(KEY);
  return e!.message;
}

describe('makeMistralProvider', () => {
  it('sends a bearer-authenticated structured-output request and parses the sections', async () => {
    const f = vi.fn(async () => new Response(body(JSON.stringify(sections))));
    vi.stubGlobal('fetch', f);
    const r = await makeMistralProvider(KEY, 'mistral-small-latest').generate(input);
    expect(r).toEqual({ sections, inputTokens: 100, outputTokens: 200, model: 'mistral-small-latest' });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.mistral.ai/v1/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${KEY}`);
    const sent = JSON.parse(init.body as string);
    expect(sent.model).toBe('mistral-small-latest');
    expect(sent.response_format.type).toBe('json_schema');
    expect(sent.messages.map((m: { role: string }) => m.role)).toEqual(['system', 'user']);
    expect(url).not.toContain(KEY);
  });

  it('fails with fixed messages, never leaking the key or the body', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(`bad ${KEY}`, { status: 401 })));
    expect(await failure(makeMistralProvider(KEY, 'm').generate(input))).toBe('mistral: http 401');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body('{}', 'length'))));
    expect(await failure(makeMistralProvider(KEY, 'm').generate(input))).toBe('mistral: finish length');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body('not json'))));
    expect(await failure(makeMistralProvider(KEY, 'm').generate(input))).toBe('mistral: model output is not JSON');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body(JSON.stringify({ opening: 'x' })))));
    expect(await failure(makeMistralProvider(KEY, 'm').generate(input))).toBe('mistral: model output does not match the analysis schema');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network'); }));
    expect(await failure(makeMistralProvider(KEY, 'm').generate(input))).toBe('mistral: request failed');
  });
});

describe('makeChainProvider', () => {
  const ok = (model: string): AiProvider => ({ name: model, model, generate: async () => ({ sections, inputTokens: 1, outputTokens: 2 }) });
  const broken: AiProvider = { name: 'gemini', model: 'g', generate: async () => { throw new Error('gemini: http 429'); } };

  it('uses the primary when it works', async () => {
    expect((await makeChainProvider(ok('g'), ok('m')).generate(input)).model).toBe('g');
  });
  it('falls back to the backup when the primary fails, and reports the backup model', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await makeChainProvider(broken, ok('m')).generate(input)).model).toBe('m');
  });
  it('throws when both fail', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(makeChainProvider(broken, broken).generate(input)).rejects.toThrow('gemini: http 429');
  });
});

describe('makeAiProvider with a backup', () => {
  const env = (o: Partial<Env>): Env => ({
    SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', RATE_LIMIT_SALT: 's', DEV: '',
    AI_ENABLED: 'true', AI_PROVIDER: 'gemini', AI_API_KEY: 'k', AI_MODEL: 'gemini-2.5-flash',
    AI_FALLBACK_PROVIDER: 'mistral', AI_FALLBACK_API_KEY: 'k2', AI_FALLBACK_MODEL: 'mistral-small-latest', ...o,
  });
  it('chains gemini then mistral', () => expect(makeAiProvider(env({}))?.name).toBe('gemini+mistral'));
  it('uses the primary alone without a backup key', () => expect(makeAiProvider(env({ AI_FALLBACK_API_KEY: '' }))?.name).toBe('gemini'));
  it('uses the backup alone without a primary key', () => expect(makeAiProvider(env({ AI_API_KEY: '' }))?.name).toBe('mistral'));
  it('is off unless AI_ENABLED is true', () => expect(makeAiProvider(env({ AI_ENABLED: 'false' }))).toBeNull());
  it('ignores unknown providers', () => expect(makeAiProvider(env({ AI_PROVIDER: 'x', AI_FALLBACK_PROVIDER: 'y' }))).toBeNull());
});
