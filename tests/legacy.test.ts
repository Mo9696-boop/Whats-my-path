import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeAll } from 'vitest';

type AnswerSet = {
  id: string;
  location: string;
  edu: string;
  field: string;
  satisfaction: string;
  goals: string[];
  cats: string[];
  values: string[];
  workstyle: string;
  risk: string;
};

const PROFILE_IDS = [
  'deep_scientist',
  'data_thinker',
  'storyteller',
  'strategic_mind',
  'bridge_builder',
  'knowledge_architect',
  'entrepreneur',
  'research_orchestrator',
];

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
// careers.json starts with the 50 careers of the legacy engine; later additions come after them.
const LEGACY_CAREER_COUNT = 50;
const answerSets = readJson<AnswerSet[]>('tests/fixtures/answer-sets.json');

describe('legacy harness', () => {
  let harness: typeof import('../scripts/legacy-harness.mjs');
  let legacy: ReturnType<typeof harness.loadLegacy>;

  beforeAll(async () => {
    harness = await import('../scripts/legacy-harness.mjs');
    legacy = harness.loadLegacy();
  });

  it('exposes the legacy content arrays', () => {
    // The legacy in-browser fallback keeps the original 50 careers; careers.json has grown to 81 (80 published)
    // (the 31 additions are appended after the original 50, checked in the next test).
    expect(legacy.run('null', 'JOBS.length')).toBe(50);
    expect(legacy.run('null', 'CATS.length')).toBe(9);
  });

  it('the first 50 careers keep the ids and order of the legacy JOBS list', () => {
    // Phase 1 deliberately corrected some of the original 50 (academic careers matched to the French
    // system, the duplicate strategy consultant merged), so only ids, sectors and order are pinned:
    // order matters because ties fall back to catalogue order.
    type C = { id: string; sector: string };
    const careers = readJson<C[]>('content/seed/careers.json').slice(0, LEGACY_CAREER_COUNT);
    type Job = { t: string; s: string };
    const jobs = JSON.parse(legacy.run('null', 'JSON.stringify(JOBS)') as string) as Job[];
    const slug = (s: string) =>
      s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    expect(careers.map((c) => [c.id, c.sector])).toEqual(jobs.map((j) => [slug(j.t), j.s]));
  });

  it('picks one of the 8 profile types for every answer set', () => {
    expect(answerSets).toHaveLength(12);
    for (const set of answerSets) {
      const id = legacy.run(harness.stateLiteral(set), 'getProfileType().id');
      expect(PROFILE_IDS).toContain(id);
    }
  });

  it('visibleText drops style/script blocks, strips tags, decodes entities, keeps dashes', () => {
    expect(
      harness.visibleText(
        '<style>@media(x){a{b:c}}</style><p>a &lt; b &amp;&amp; c&nbsp;&gt;\n d</p><script>x()</script>&#39;&quot;&#8212;&#x41; —',
      ),
    ).toBe('a < b && c > d \'"—A —');
  });

  it('answer sets are reachable in the real UI (single answers set, at least one of each multi)', () => {
    for (const s of answerSets) {
      for (const k of ['edu', 'field', 'satisfaction', 'workstyle', 'risk'] as const) expect(s[k]).toBeTruthy();
      expect(s.goals.length).toBeGreaterThan(0);
      expect(s.cats.length).toBeGreaterThan(0);
      expect(s.values.length).toBeGreaterThan(0);
    }
  });

  it('answer sets cover every profile type, every edu value, "open" and a near-empty score list', () => {
    const winners = new Set(
      answerSets.map((s) => legacy.run(harness.stateLiteral(s), 'getProfileType().id')),
    );
    expect([...winners].sort()).toEqual([...PROFILE_IDS].sort());
    expect(new Set(answerSets.map((s) => s.edu))).toEqual(new Set(['ms', 'mg', 'ps', 'pg', 'pd']));
    expect(answerSets.some((s) => s.goals.includes('open'))).toBe(true);
    expect(
      answerSets.some(
        // 9 is the fewest reachable matches (single 'bench' category)
        (s) => legacy.run(harness.stateLiteral(s), 'scoreJobs().length') === 9,
      ),
    ).toBe(true);
    expect(answerSets.some((s) => s.values.length === 8)).toBe(true);
  });
});

describe('extracted content', () => {
  it('careers.json has 81 careers (80 published) with unique slug ids', () => {
    const careers = readJson<{ id: string; title: { en: string } }[]>('content/seed/careers.json');
    expect(careers).toHaveLength(81);
    expect(new Set(careers.map((c) => c.id)).size).toBe(81);
    for (const c of careers) expect(c.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('countries.json has the 249 ISO 3166-1 alpha-2 codes, sorted and unique', () => {
    const codes = readJson<string[]>('content/countries.json');
    expect(codes).toHaveLength(249);
    expect(new Set(codes).size).toBe(249);
    expect([...codes].sort()).toEqual(codes);
    for (const c of codes) expect(c).toMatch(/^[A-Z]{2}$/);
  });

  it('seed files have the expected sizes', () => {
    expect(readJson<unknown[]>('content/seed/categories.json')).toHaveLength(9);
    expect(readJson<unknown[]>('content/seed/profile_types.json')).toHaveLength(8);
    expect(readJson<unknown[]>('content/seed/sectors.json')).toHaveLength(8);
    const quiz = readJson<{ questions: { id: string }[] }>('content/seed/quiz-diagnostic.json');
    expect(quiz.questions.map((q) => q.id)).toEqual([
      'location', 'edu', 'timeline', 'field', 'satisfaction', 'goals', 'cats', 'values', 'workstyle', 'risk',
    ]);
    const options = readJson<Record<string, unknown[]>>('content/seed/options.json');
    expect(Object.fromEntries(Object.entries(options).map(([k, v]) => [k, v.length]))).toEqual({
      edu: 5, timeline: 4, field: 9, satisfaction: 5, goals: 7, values: 8, workstyle: 5, risk: 4,
    });
  });

  it('legacy.json has one golden entry per answer set', () => {
    const golden = readJson<Record<string, unknown>[]>('tests/fixtures/legacy.json');
    expect(golden).toHaveLength(12);
    for (const g of golden) {
      expect(Object.keys(g).sort()).toEqual(
        ['careerFit', 'challenge', 'id', 'nextSteps', 'opening', 'profileId', 'roadmapText', 'scores', 'strengths'].sort(),
      );
    }
  });

  it('roadmapText is visible text with the field name interpolated', () => {
    const golden = readJson<{ id: string; roadmapText: string }[]>('tests/fixtures/legacy.json');
    for (const g of golden) {
      expect(g.roadmapText).not.toMatch(/<\/?[a-z]|&(lt|gt|amp|quot|nbsp|#\d+);|\$\{|@media/);
    }
    expect(golden.find((g) => g.id === 'set-07')!.roadmapText).toContain(
      'founders and early employees at Chemistry-adjacent startups',
    );
  });

  it('analysis.json opening map reproduces the golden openings', () => {
    const text = readJson<{ opening: Record<string, string>; opening_default: string }>(
      'content/text/en/analysis.json',
    );
    const golden = readJson<{ id: string; opening: string }[]>('tests/fixtures/legacy.json');
    for (const set of answerSets) {
      const g = golden.find((x) => x.id === set.id)!;
      // phase 3 rewrote the two postdoc openings that pointed to a PI post
      if (['pd_uncertain', 'pd_clear'].includes(`${set.edu}_${set.satisfaction}`)) continue;
      expect(text.opening[`${set.edu}_${set.satisfaction}`] ?? text.opening_default).toBe(g.opening);
    }
  });
});
