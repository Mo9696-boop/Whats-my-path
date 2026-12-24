import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildResult, roadmapContext } from '../../src/engine/result';
import { buildTemplateAnalysis } from '../../src/engine/analysis';
import { buildRoadmap } from '../../src/engine/roadmap';
import { careerLevel } from '../../src/engine/score';
import { loadSeedContent } from '../helpers/content';
import type { Answers } from '../../src/engine/types';

const sets: (Answers & { id: string })[] = JSON.parse(
  readFileSync(new URL('../fixtures/answer-sets.json', import.meta.url), 'utf8'),
);
const content = loadSeedContent();
const { id: _id, ...answers } = sets[0];

describe('buildResult', () => {
  for (const lang of ['en', 'fr'] as const) {
    it(`composes the snapshot (${lang})`, () => {
      const { snapshot, profileId, scores } = buildResult(answers, content, lang);
      const profile = content.profileTypes.find((p) => p.id === profileId)!;
      expect(snapshot.lang).toBe(lang);
      expect(snapshot.profile.id).toBe(profileId);
      expect(snapshot.profile.name).toBe(profile.name[lang] ?? profile.name.en);
      expect(snapshot.profile.color).toBe(profile.color);
      // a top 5 plus up to 10 more; the full scored list is kept apart (career_scores)
      expect(snapshot.careers.map((c) => c.id)).toEqual(scores.slice(0, 15).map((s) => s.id));
      expect(scores.length).toBeGreaterThan(15);
      expect(snapshot.careers.length).toBeGreaterThan(0);
      for (const [i, c] of snapshot.careers.entries()) {
        const src = content.careers.find((x) => x.id === c.id)!;
        expect(c.title).toBe(src.title[lang] ?? src.title.en);
        expect(c.sector).toBe(src.sector);
        expect(c.description).toBe(src.description[lang] ?? src.description.en);
        expect(c.score).toBe(scores[i].score);
        expect(c.matchedCategories).toEqual(scores[i].matchedCategories);
        expect(c.level).toBe(careerLevel(c.score, i));
        if (i > 0) expect(c.score).toBeLessThanOrEqual(snapshot.careers[i - 1].score);
      }
      expect(snapshot.analysis).toEqual(buildTemplateAnalysis(answers, profileId, lang));
      expect(snapshot.roadmap).toEqual(buildRoadmap(answers, profileId, lang, roadmapContext(answers, snapshot.careers, content, lang)));
    });
  }

  it('is pure data', () => {
    const { snapshot } = buildResult(answers, content, 'en');
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });
});
