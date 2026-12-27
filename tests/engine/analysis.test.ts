import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildTemplateAnalysis } from '../../src/engine/analysis';
import type { Answers } from '../../src/engine/types';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const sets: (Answers & { id: string })[] = read('tests/fixtures/answer-sets.json');
const legacy: any[] = read('tests/fixtures/legacy.json');

// recorded for a master's level, which the site no longer serves
const OTHER_LEVEL = ['set-02', 'set-03', 'set-07', 'set-09'];
const REWRITTEN_OPENINGS = ['pd_uncertain', 'pd_clear'];

describe('buildTemplateAnalysis', () => {
  it('has 12 fixtures', () => expect(sets.length).toBe(12));
  for (const set of sets) {
    const { id, ...answers } = set;
    const exp = legacy.find((l) => l.id === id);
    it(`matches legacy for ${id}, except the academic routes removed in phase 3`, () => {
      const out = buildTemplateAnalysis(answers, exp.profileId, 'en');
      // the two postdoc openings that pointed to a PI post were rewritten; the career fit and next steps
      // lost their academia, PhD and postdoc branches, and the fixture goals were updated accordingly
      if (!OTHER_LEVEL.includes(id) && !REWRITTEN_OPENINGS.includes(`${answers.edu}_${answers.satisfaction}`)) expect(out.opening).toBe(exp.opening);
      expect(out.strengths).toBe(exp.strengths);
      expect(out.challenge).toBe(exp.challenge);
      expect(out.nextSteps.length).toBe(exp.nextSteps.length);
      for (const lang of ['en', 'fr'] as const) {
        // answers stored before phase 3 may still carry the retired goals: they are ignored
        const a = buildTemplateAnalysis({ ...answers, goals: [...answers.goals, 'academia', 'postdoc', 'phd'] }, exp.profileId, lang);
        expect(a).toEqual(buildTemplateAnalysis(answers, exp.profileId, lang));
        expect(a.opening).not.toMatch(/PI position|poste de PI|PI track|parcours de PI/i);
        const advice = [a.careerFit, ...a.nextSteps].join(' ');
        expect(advice).not.toMatch(/strategic postdoc|postdoc stratégique|academic track|voie académique|pursue a PhD|faire une thèse/i);
      }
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
