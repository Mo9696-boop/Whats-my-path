import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { pickProfileType } from '../../src/engine/profile';
import { scoreCareers } from '../../src/engine/score';
import { loadSeedContent } from '../helpers/content';
import type { Answers } from '../../src/engine/types';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const sets: Array<Answers & { id: string }> = read('tests/fixtures/answer-sets.json');
const legacy: Array<{ id: string; profileId: string; scores: { title: string; score: number }[] }> =
  read('tests/fixtures/legacy.json');
const content = loadSeedContent();
const titleOf = (id: string) => content.careers.find((c) => c.id === id)!.title.en;
// The legacy engine knows the original 50 careers (the first 50 entries of careers.json); the 30
// added later have no legacy score. Each career is scored on its own, so the full catalogue is
// scored and the comparison is restricted to the original 50, in the order the engine returns them.
const legacyIds = new Set(content.careers.slice(0, 50).map((c) => c.id));

describe('scoring parity with legacy', () => {
  for (const set of sets) {
    const { id, ...answers } = set;
    const leg = legacy.find((l) => l.id === id)!;
    it(`${id}: profile type`, () => {
      expect(pickProfileType(answers)).toBe(leg.profileId);
    });
    it(`${id}: career scores and order`, () => {
      const got = scoreCareers(answers, content.careers)
        .filter((c) => legacyIds.has(c.id))
        .map((c) => ({ title: titleOf(c.id), score: c.score }));
      expect(got).toEqual(leg.scores.map((s) => ({ title: s.title, score: s.score })));
    });
  }

  it('excludes unpublished careers', () => {
    const { id, ...answers } = sets[0];
    const first = scoreCareers(answers, content.careers)[0];
    const careers = content.careers.map((c) => (c.id === first.id ? { ...c, published: false } : c));
    expect(scoreCareers(answers, careers).some((c) => c.id === first.id)).toBe(false);
  });
});
