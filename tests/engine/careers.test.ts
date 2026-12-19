import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadSeedContent } from '../helpers/content';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const content = loadSeedContent();
const sectors = new Set((read('content/seed/sectors.json') as { id: string }[]).map((s) => s.id));
const categories = new Set(content.categories.map((c) => c.id));
const goals = new Set(content.options.goals.map((g) => g.id));

describe('careers catalogue', () => {
  it('has unique slug ids', () => {
    const ids = content.careers.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  for (const c of content.careers) {
    it(`${c.id}: valid references, bilingual text, French typography`, () => {
      expect(sectors.has(c.sector), `sector ${c.sector}`).toBe(true);
      expect(c.categories.length).toBeGreaterThan(0);
      expect(new Set(c.categories).size).toBe(c.categories.length);
      for (const cat of c.categories) expect(categories.has(cat), `category ${cat}`).toBe(true);
      expect(c.goals.length).toBeGreaterThan(0);
      expect(new Set(c.goals).size).toBe(c.goals.length);
      for (const g of c.goals) expect(goals.has(g), `goal ${g}`).toBe(true);
      expect(Number.isInteger(c.min_stage) && c.min_stage >= 0 && c.min_stage <= 4).toBe(true);
      // the only unpublished entry is the merged duplicate, kept so its id stays resolvable
      expect(c.published).toBe(c.id !== 'life-sciences-strategy-consultant');
      for (const field of [c.title, c.description]) {
        expect(field.en?.trim()).toBeTruthy();
        expect(field.fr?.trim()).toBeTruthy();
        // Non-breaking space before high punctuation and inside guillemets, no point médian.
        expect(field.fr).not.toMatch(/ [:;?!»]|« /);
        expect(field.fr).not.toMatch(/[^\s\u00a0][:;?!]\s/);
        expect(field.fr).not.toContain('·');
      }
      expect(c.description.fr).not.toBe(c.description.en);
    });
  }
});
