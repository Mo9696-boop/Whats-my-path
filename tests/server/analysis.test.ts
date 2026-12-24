import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { memoryDb, type MemoryDb } from '../../src/server/memory-db';
import { submit } from '../../src/server/handlers/submissions';
import { generateAnalysis } from '../../src/server/handlers/analysis';
import { newToken } from '../../src/server/tokens';
import { DbError } from '../../src/server/db';
import type { AnalysisSections } from '../../src/engine/types';
import type { AiInput, AiProvider } from '../../src/server/ai/provider';
import type { Deps } from '../../src/server/handlers/deps';
import { loadSeedContent } from '../helpers/content';

const sets: Record<string, unknown>[] = JSON.parse(
  readFileSync(new URL('../fixtures/answer-sets.json', import.meta.url), 'utf8'),
);
const { id: _id, ...answers } = sets[0];

const aiSections: AnalysisSections = {
  opening: 'AI opening',
  strengths: 'AI strengths',
  careerFit: 'AI fit',
  challenge: 'AI challenge',
  nextSteps: ['AI step 1', 'AI step 2'],
};

type FakeProvider = AiProvider & { generate: ReturnType<typeof vi.fn> };

function fakeProvider(impl?: (input: AiInput) => Promise<{ sections: AnalysisSections; inputTokens: number; outputTokens: number }>): FakeProvider {
  return {
    name: 'fake',
    model: 'fake-model',
    generate: vi.fn(impl ?? (async () => ({ sections: aiSections, inputTokens: 11, outputTokens: 22 }))),
  };
}

function makeDeps(ai: AiProvider | null, aiEnabled = 'true'): Deps & { db: MemoryDb } {
  return {
    db: memoryDb(loadSeedContent()),
    ai,
    env: { RATE_LIMIT_SALT: 'test-salt', AI_ENABLED: aiEnabled } as Deps['env'],
    now: () => new Date(),
  };
}

let ipSeq = 0;
const freshIp = () => `10.1.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;

async function createSubmission(deps: Deps, extra: Record<string, unknown> = { free_text: 'I study protein folding in yeast.' }) {
  const res = await submit(
    new Request('http://x/api/submissions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'CF-Connecting-IP': freshIp() },
      body: JSON.stringify({ quiz: 'diagnostic', lang: 'en', answers, ...extra }),
    }),
    deps,
  );
  expect(res.status).toBe(201);
  return (await res.json()) as { public_token: string; delete_token: string; result: { analysis: AnalysisSections } };
}

const call = (deps: Deps, token: string, ip = freshIp()) =>
  generateAnalysis(
    new Request(`http://x/api/results/${token}/analysis`, { method: 'POST', headers: { 'CF-Connecting-IP': ip } }),
    deps,
    { token },
  );
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const jbody = async (r: Response | Promise<Response>): Promise<any> => (await r).json();

describe('POST /api/results/:token/analysis', () => {
  it('generates, stores and returns the AI analysis', async () => {
    const ai = fakeProvider();
    const deps = makeDeps(ai);
    const sub = await createSubmission(deps);
    const res = await call(deps, sub.public_token);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ analysis_source: 'ai', analysis: aiSections });

    const row = (await deps.db.getSubmissionByPublicToken(sub.public_token))!;
    expect(row.analysis_source).toBe('ai');
    expect(row.analysis).toEqual(aiSections);
    expect(deps.db.inspectAiUsageCount(row.id)).toBe(1);
  });

  it('sends labels, top 5 careers and the free text, and nothing secret', async () => {
    const ai = fakeProvider();
    const deps = makeDeps(ai);
    const sub = await createSubmission(deps);
    await call(deps, sub.public_token);
    const input = ai.generate.mock.calls[0][0] as AiInput;
    expect(input.lang).toBe('en');
    expect(input.freeText).toBe('I study protein folding in yeast.');
    expect(input.topCareers).toHaveLength(5);
    expect(input.profile.name).toBeTruthy();
    expect(input.answersLabels.edu).toBe('PhD student');
    expect(Array.isArray(input.answersLabels.goals)).toBe(true);
    expect(input.answersLabels.goals).not.toContain('academia'); // labels, not ids
    // the AI has no use for the country, the mood or the mobility: they stay here
    for (const k of ['location', 'satisfaction', 'mobility']) expect(input.answersLabels).not.toHaveProperty(k);
    // 'cats' resolves from content.categories, not content.options
    expect(input.answersLabels.cats).toEqual(['Hands-on at the bench', 'Designing smarter studies']);
    const serialized = JSON.stringify(input);
    expect(serialized).not.toContain(sub.public_token);
    expect(serialized).not.toContain(sub.delete_token);
  });

  it('writes in the language the reader is using now, and remembers it', async () => {
    const ai = fakeProvider();
    const deps = makeDeps(ai);
    const { public_token: token } = await createSubmission(deps); // saved in English
    const body = await jbody(
      generateAnalysis(
        new Request(`http://x/api/results/${token}/analysis?lang=fr`, { method: 'POST', headers: { 'CF-Connecting-IP': freshIp() } }),
        deps,
        { token },
      ),
    );
    const input = ai.generate.mock.calls[0][0] as AiInput;
    const content = loadSeedContent();
    expect(input.lang).toBe('fr');
    expect(input.profile.name).toBe(content.profileTypes.find((p) => p.id === input.profile.id)!.name.fr);
    expect(input.topCareers.map((c) => c.title)).toEqual(input.topCareers.map((c) => content.careers.find((x) => x.id === c.id)!.title.fr));
    expect(body.analysis).toEqual({ ...aiSections, lang: 'fr' });
    expect((await deps.db.getSubmissionByPublicToken(token))!.analysis).toEqual({ ...aiSections, lang: 'fr' });
  });

  it('a second call returns the stored analysis without calling the provider again', async () => {
    const ai = fakeProvider();
    const deps = makeDeps(ai);
    const sub = await createSubmission(deps);
    await call(deps, sub.public_token);
    const again = await jbody(call(deps, sub.public_token));
    expect(again).toEqual({ analysis_source: 'ai', analysis: aiSections });
    expect(ai.generate).toHaveBeenCalledTimes(1);
  });

  it('two concurrent calls → exactly one provider call and one ai_usage row (Review Focus 4)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const ai = fakeProvider(async () => {
      await gate;
      return { sections: aiSections, inputTokens: 1, outputTokens: 2 };
    });
    const deps = makeDeps(ai);
    const sub = await createSubmission(deps);
    const p1 = call(deps, sub.public_token);
    const p2 = call(deps, sub.public_token);
    await new Promise((r) => setTimeout(r, 10));
    release();
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    const sources = [(await jbody(r1)).analysis_source, (await jbody(r2)).analysis_source].sort();
    expect(sources).toEqual(['ai', 'template']);
    expect(ai.generate).toHaveBeenCalledTimes(1);
    const row = (await deps.db.getSubmissionByPublicToken(sub.public_token))!;
    expect(deps.db.inspectAiUsageCount(row.id)).toBe(1);
  });

  it('provider throws → 200 template, ai_usage row ok:false, submission stays template', async () => {
    const ai = fakeProvider(async () => {
      throw new Error('gemini: http 429');
    });
    const deps = makeDeps(ai);
    const log = vi.spyOn(deps.db, 'logAiUsage');
    const sub = await createSubmission(deps);
    const res = await call(deps, sub.public_token);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ analysis_source: 'template', analysis: sub.result.analysis });
    const row = (await deps.db.getSubmissionByPublicToken(sub.public_token))!;
    expect(row.analysis_source).toBe('template');
    expect(row.analysis).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toEqual({ submission_id: row.id, model: 'fake-model', input_tokens: 0, output_tokens: 0, ok: false });
  });

  it('logs ok:true with token counts on success', async () => {
    const deps = makeDeps(fakeProvider());
    const log = vi.spyOn(deps.db, 'logAiUsage');
    const sub = await createSubmission(deps);
    await call(deps, sub.public_token);
    const row = (await deps.db.getSubmissionByPublicToken(sub.public_token))!;
    expect(log.mock.calls[0][0]).toEqual({ submission_id: row.id, model: 'fake-model', input_tokens: 11, output_tokens: 22, ok: true });
  });

  it('submission without free text → template, provider not called', async () => {
    const ai = fakeProvider();
    const deps = makeDeps(ai);
    const sub = await createSubmission(deps, {});
    const res = await call(deps, sub.public_token);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ analysis_source: 'template', analysis: sub.result.analysis });
    expect(ai.generate).not.toHaveBeenCalled();
  });

  it('AI disabled (no provider) → template', async () => {
    const deps = makeDeps(null, '');
    const sub = await createSubmission(deps);
    const res = await call(deps, sub.public_token);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ analysis_source: 'template', analysis: sub.result.analysis });
  });

  it('unknown or malformed token → 404', async () => {
    const deps = makeDeps(fakeProvider());
    expect((await call(deps, newToken())).status).toBe(404);
    expect((await call(deps, 'nope')).status).toBe(404);
  });

  it('over the ai rate limit (12/hour) → template 200, provider not called', async () => {
    const ai = fakeProvider(async () => {
      throw new Error('fail');
    });
    const deps = makeDeps(ai);
    const ip = '10.9.9.9';
    const subs = [];
    for (let i = 0; i < 13; i++) subs.push(await createSubmission(deps));
    for (let i = 0; i < 12; i++) await call(deps, subs[i].public_token, ip);
    expect(ai.generate).toHaveBeenCalledTimes(12);
    const res = await call(deps, subs[12].public_token, ip);
    expect(res.status).toBe(200);
    expect((await jbody(res)).analysis_source).toBe('template');
    expect(ai.generate).toHaveBeenCalledTimes(12);
  });

  it('submission deleted mid-generation → still 200, FK error from logAiUsage swallowed', async () => {
    let deps!: Deps & { db: MemoryDb };
    let deleteToken = '';
    const ai = fakeProvider(async () => {
      await deps.db.deleteSubmissionByDeleteToken(deleteToken);
      return { sections: aiSections, inputTokens: 1, outputTokens: 1 };
    });
    deps = makeDeps(ai);
    const sub = await createSubmission(deps);
    deleteToken = sub.delete_token;
    const res = await call(deps, sub.public_token);
    expect(res.status).toBe(200);
  });

  it('after a successful save, any logAiUsage failure still returns 200 ai (best-effort logging)', async () => {
    const deps = makeDeps(fakeProvider());
    vi.spyOn(deps.db, 'logAiUsage').mockRejectedValue(new DbError('db.logAiUsage: boom', '08006'));
    const sub = await createSubmission(deps);
    const res = await call(deps, sub.public_token);
    expect(res.status).toBe(200);
    expect(await jbody(res)).toEqual({ analysis_source: 'ai', analysis: aiSections });
    expect((await deps.db.getSubmissionByPublicToken(sub.public_token))!.analysis).toEqual(aiSections);
  });

  it('on the provider-failure path, a non-FK logAiUsage failure is a JSON 500 (db error, not provider)', async () => {
    const deps = makeDeps(
      fakeProvider(async () => {
        throw new Error('fail');
      }),
    );
    vi.spyOn(deps.db, 'logAiUsage').mockRejectedValue(new DbError('db.logAiUsage: boom', '08006'));
    const sub = await createSubmission(deps);
    const res = await call(deps, sub.public_token);
    expect(res.status).toBe(500);
    expect((await jbody(res)).error.code).toBe('internal');
  });
});
