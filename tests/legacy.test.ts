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
const answerSets = readJson<AnswerSet[]>('tests/fixtures/answer-sets.json');

describe('legacy harness', () => {
  let harness: typeof import('../scripts/legacy-harness.mjs');
  let legacy: ReturnType<typeof harness.loadLegacy>;

  beforeAll(async () => {
    harness = await import('../scripts/legacy-harness.mjs');
    legacy = harness.loadLegacy();
  });

  it('exposes the legacy content arrays', () => {
    expect(legacy.run('null', 'JOBS.length')).toBe(50);
    expect(legacy.run('null', 'CATS.length')).toBe(9);
  });

  it('picks one of the 8 profile types for every answer set', () => {
    expect(answerSets).toHaveLength(12);
    for (const set of answerSets) {
      const id = legacy.run(harness.stateLiteral(set), 'getProfileType().id');
      expect(PROFILE_IDS).toContain(id);
    }
  });

  it('answer sets cover every profile type, every edu value, "open" and an empty score list', () => {
    const winners = new Set(
      answerSets.map((s) => legacy.run(harness.stateLiteral(s), 'getProfileType().id')),
    );
    expect([...winners].sort()).toEqual([...PROFILE_IDS].sort());
    expect(new Set(answerSets.map((s) => s.edu))).toEqual(new Set(['ms', 'mg', 'ps', 'pg', 'pd']));
    expect(answerSets.some((s) => s.goals.includes('open'))).toBe(true);
    expect(
      answerSets.some(
        (s) => legacy.run(harness.stateLiteral(s), 'scoreJobs().length') === 0,
      ),
    ).toBe(true);
    expect(answerSets.some((s) => s.values.length === 8)).toBe(true);
  });
});

describe('extracted content', () => {
  it('careers.json has 50 careers with unique slug ids', () => {
    const careers = readJson<{ id: string; title: { en: string } }[]>('content/seed/careers.json');
    expect(careers).toHaveLength(50);
    expect(new Set(careers.map((c) => c.id)).size).toBe(50);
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
      'location', 'edu', 'field', 'satisfaction', 'goals', 'cats', 'values', 'workstyle', 'risk',
    ]);
    const options = readJson<Record<string, unknown[]>>('content/seed/options.json');
    expect(Object.fromEntries(Object.entries(options).map(([k, v]) => [k, v.length]))).toEqual({
      edu: 5, field: 9, satisfaction: 5, goals: 10, values: 8, workstyle: 5, risk: 4,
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

  it('analysis.json opening map reproduces the golden openings', () => {
    const text = readJson<{ opening: Record<string, string>; opening_default: string }>(
      'content/text/en/analysis.json',
    );
    const golden = readJson<{ id: string; opening: string }[]>('tests/fixtures/legacy.json');
    for (const set of answerSets) {
      const g = golden.find((x) => x.id === set.id)!;
      expect(text.opening[`${set.edu}_${set.satisfaction}`] ?? text.opening_default).toBe(g.opening);
    }
  });
});
