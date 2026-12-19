import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildTemplateAnalysis } from '../../src/engine/analysis';
import type { Answers } from '../../src/engine/types';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const sets: (Answers & { id: string })[] = read('tests/fixtures/answer-sets.json');
const legacy: any[] = read('tests/fixtures/legacy.json');

describe('buildTemplateAnalysis', () => {
  it('has 12 fixtures', () => expect(sets.length).toBe(12));
  for (const set of sets) {
    const { id, ...answers } = set;
    const exp = legacy.find((l) => l.id === id);
    it(`matches legacy for ${id}`, () => {
      const out = buildTemplateAnalysis(answers, exp.profileId, 'en');
      expect(out.opening).toBe(exp.opening);
      expect(out.strengths).toBe(exp.strengths);
      expect(out.careerFit).toBe(exp.careerFit);
      expect(out.challenge).toBe(exp.challenge);
      expect(out.nextSteps).toEqual(exp.nextSteps);
    });
    it(`fr is fully French for ${id}`, () => {
      const fr = buildTemplateAnalysis(answers, exp.profileId, 'fr');
      const en = buildTemplateAnalysis(answers, exp.profileId, 'en');
      for (const k of ['opening', 'strengths', 'careerFit', 'challenge'] as const) {
        expect(fr[k].length).toBeGreaterThan(0);
        expect(fr[k]).not.toBe(en[k]);
        expect(fr[k]).not.toMatch(/ and |, and /);
      }
      expect(fr.nextSteps.length).toBe(en.nextSteps.length);
    });
  }
});

describe('French analysis text', () => {
  const en = read('content/text/en/analysis.json');
  const fr = read('content/text/fr/analysis.json');
  const paths = (o: unknown, p = ''): string[] =>
    o && typeof o === 'object'
      ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => paths(v, `${p}/${k}`))
      : [p];
  it('mirrors the English keys exactly', () => expect(paths(fr).sort()).toEqual(paths(en).sort()));
  it('never speaks as "nous" for the author', () => {
    expect(JSON.stringify(fr)).not.toMatch(/\b(nous|notre|nos)\b/i);
  });
});
