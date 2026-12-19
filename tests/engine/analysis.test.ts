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
    it(`fr falls back to en for ${id}`, () => {
      expect(buildTemplateAnalysis(answers, exp.profileId, 'fr')).toEqual(
        buildTemplateAnalysis(answers, exp.profileId, 'en'),
      );
    });
  }
});
