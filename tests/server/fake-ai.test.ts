import { describe, expect, it } from 'vitest';
import { makeAiProvider, type AiInput } from '../../src/server/ai/provider';
import { readEnv, type Env } from '../../src/server/env';

const env = (o: Partial<Env>): Env =>
  ({ AI_ENABLED: 'true', AI_PROVIDER: 'fake', AI_API_KEY: '', AI_MODEL: '', DEV: 'true', ...o }) as Env;

const input: AiInput = {
  lang: 'en',
  profile: { id: 'p', name: 'P', tagline: 't', description: 'd', color: '#000' },
  topCareers: [],
  answersLabels: {},
  freeText: 'I study proteins.',
};

describe('fake AI provider (local development only)', () => {
  it('is returned only when DEV is exactly "true" and AI is enabled', () => {
    expect(makeAiProvider(env({}))?.name).toBe('fake');
    expect(makeAiProvider(env({ DEV: '' }))).toBeNull();
    expect(makeAiProvider(env({ DEV: 'false' }))).toBeNull();
    expect(makeAiProvider(env({ DEV: 'TRUE' }))).toBeNull();
    expect(makeAiProvider(env({ DEV: undefined }))).toBeNull();
    expect(makeAiProvider(env({ AI_ENABLED: 'false' }))).toBeNull();
  });

  it('returns fixed, complete analysis sections', async () => {
    const out = await makeAiProvider(env({}))!.generate(input);
    expect(Object.keys(out.sections).sort()).toEqual(['careerFit', 'challenge', 'nextSteps', 'opening', 'strengths']);
    expect(out.sections.nextSteps.length).toBeGreaterThan(0);
    expect(out).toEqual(await makeAiProvider(env({}))!.generate(input));
  });

  it('readEnv carries DEV through and defaults it to empty', () => {
    const base = { SUPABASE_URL: 'u', SUPABASE_SERVICE_ROLE_KEY: 'k', RATE_LIMIT_SALT: 's' };
    expect(readEnv({ ...base, DEV: 'true' }).DEV).toBe('true');
    expect(readEnv(base).DEV).toBe('');
  });
});
