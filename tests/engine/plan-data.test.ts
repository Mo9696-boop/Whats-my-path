import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildResult } from '../../src/engine/result';
import type { Answers, Lang } from '../../src/engine/types';
import { loadSeedContent } from '../helpers/content';
// @ts-expect-error build script without types
import { planData } from '../../scripts/build-plan-data.mjs';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const content = loadSeedContent();
const cases: { id: string; answers: Answers }[] = [...read('tests/eval/cases-working.json'), ...read('tests/eval/cases-heldout.json')];
const actions = (a: Answers, lang: Lang) =>
  buildResult(a, content, lang).snapshot.roadmap.sections.filter((s) => /^week-\d+-hour-/.test(s.id));

describe('the plan built from the career pages', () => {
  it('uses the current text of the career pages (run scripts/build-plan-data.mjs after editing one)', () => {
    expect(read('content/seed/career-plan.json')).toEqual(planData());
  });

  it('leaves no empty block, no hole and no more than four actions, for every case, rhythm and language', () => {
    for (const { id, answers } of cases)
      for (const timeline of ['gt18', 'm6_18', 'lt6'] as const)
        for (const lang of ['fr', 'en'] as const)
          for (const s of actions({ ...answers, timeline }, lang)) {
            expect(s.items.length, `${id} ${timeline} ${s.id}`).toBeGreaterThan(0);
            expect(s.items.length, `${id} ${timeline} ${s.id}`).toBeLessThanOrEqual(4);
            for (const i of s.items) expect(i, `${id} ${s.id}`).not.toMatch(/\{|\}|undefined|«\u00a0\u00a0»|“”|: \.|\s\s/);
          }
  });

  it('gives two people at the same stage mostly different actions', () => {
    for (const timeline of ['gt18', 'm6_18', 'lt6'] as const) {
      const lists = cases.map((c) => actions({ ...c.answers, timeline }, 'fr').flatMap((s) => s.items));
      let sum = 0;
      let n = 0;
      lists.forEach((x, i) => lists.forEach((y, j) => { if (i !== j) { sum += x.filter((s) => y.includes(s)).length / x.length; n++; } }));
      expect(sum / n, timeline).toBeLessThan(0.65);
    }
  });

  it('never speaks of a thesis to someone with a master\'s, whatever the careers', () => {
    for (const { answers } of cases)
      for (const [lang, phd] of [['fr', /(?<!\p{L})thèse|doctorat\b/iu], ['en', /\bthesis\b|your PhD/i]] as const)
        for (const s of actions({ ...answers, edu: 'mg', timeline: 'done' }, lang)) for (const i of s.items) expect(i).not.toMatch(phd);
  });
});
