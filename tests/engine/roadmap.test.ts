import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildRoadmap, roadmapToText } from '../../src/engine/roadmap';
import type { Answers, Roadmap } from '../../src/engine/types';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const sets: (Answers & { id: string })[] = read('tests/fixtures/answer-sets.json');
const legacy: { id: string; profileId: string; roadmapText: string }[] = read('tests/fixtures/legacy.json');

const strings = (r: Roadmap) => r.sections.flatMap((s) => [s.id, s.title, ...s.paragraphs, ...s.items]);
// Legacy visible text legitimately contains "<" (e.g. "Cold reply rate < 10%"), so "no HTML" means
// no tags and no entities, the same rule the legacy fixtures are held to.
const HTML = /<\/?[a-z!]|&(lt|gt|amp|quot|nbsp|#\d+|#x[0-9a-f]+);/i;

describe('buildRoadmap', () => {
  it('has 12 fixtures', () => expect(sets.length).toBe(12));
  for (const set of sets) {
    const { id, ...answers } = set;
    const exp = legacy.find((l) => l.id === id)!;
    const r = buildRoadmap(answers, exp.profileId, 'en');
    it(`visible text matches legacy for ${id}`, () => {
      expect(roadmapToText(r)).toBe(exp.roadmapText);
    });
    it(`contains no HTML or unresolved placeholders for ${id}`, () => {
      for (const s of strings(r)) {
        expect(s).not.toMatch(HTML);
        expect(s).not.toMatch(/\{\w+\}|\$\{/);
      }
    });
    it(`fr has the same sections, in French, for ${id}`, () => {
      const fr = buildRoadmap(answers, exp.profileId, 'fr');
      expect(fr.sections.map((x) => x.id)).toEqual(r.sections.map((x) => x.id));
      for (const s of strings(fr)) {
        expect(s).not.toMatch(HTML);
        expect(s).not.toMatch(/\{\w+\}|\$\{/);
      }
      expect(roadmapToText(fr)).not.toBe(roadmapToText(r));
      expect(roadmapToText(fr)).toMatch(/Semaine/);
    });
  }

  it('splits legacy <br> lines into separate items', () => {
    const { id, ...answers } = sets[0];
    const r = buildRoadmap(answers, legacy.find((l) => l.id === id)!.profileId, 'en');
    const hour1 = r.sections.find((s) => s.id === 'week-1-hour-1')!;
    expect(hour1.title).toBe('Outreach & Relationships');
    expect(hour1.items).toHaveLength(4);
    expect(hour1.items[0]).toBe('**00:00–00:10** Open target list. Identify 10 people to contact this week.');
    expect(r.sections.find((s) => s.id === 'week-1-triggers')!.items).toHaveLength(2);
  });
});

describe('roadmapToText', () => {
  it('joins titles, paragraphs and items, drops ** and collapses whitespace', () => {
    const r: Roadmap = {
      sections: [
        { id: 'a', title: 'T1', paragraphs: ['**Bold** text', 'line\n\nbreak'], items: ['x\ty'] },
        { id: 'b', title: 'T2', paragraphs: [], items: ['  z  '] },
      ],
    };
    expect(roadmapToText(r)).toBe('T1 Bold text line break x y T2 z');
  });
});
