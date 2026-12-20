import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadSeedContent } from '../helpers/content';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const content = loadSeedContent();
const sectors = new Set((read('content/seed/sectors.json') as { id: string }[]).map((s) => s.id));
const categories = new Set(content.categories.map((c) => c.id));
const goals = new Set(content.options.goals.map((g) => g.id));

const CURRENT_SECTORS = new Set((read('content/seed/sectors.json') as { id: string }[]).slice(0, 14).map((s) => s.id));

describe('careers catalogue', () => {
  it('publishes the 248 careers of the 2026-12-20 catalogue, in 14 sectors', () => {
    const pub = content.careers.filter((c) => c.published);
    expect(pub).toHaveLength(248);
    expect(new Set(pub.map((c) => c.sector)).size).toBe(14);
  });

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
      const max = c.max_stage ?? 4;
      expect(Number.isInteger(max) && max >= c.min_stage && max <= 4, 'max_stage').toBe(true);
      // published careers use the sectors of the current catalogue; retired ones keep their old sector
      if (c.published) expect(CURRENT_SECTORS.has(c.sector), `current sector ${c.sector}`).toBe(true);
      for (const field of [c.title, c.description]) {
        expect(field.en?.trim()).toBeTruthy();
        expect(field.fr?.trim()).toBeTruthy();
        // Non-breaking space before high punctuation and inside guillemets, no point médian.
        expect(field.fr).not.toMatch(/ [:;?!»]|« /);
        expect(field.fr).not.toMatch(/[^\s\u00a0][:;?!]\s/);
        expect(field.fr).not.toContain('·');
      }
      // no figures in the short descriptions, and no academic post presented as the career
      if (c.published) {
        expect(c.description.fr + c.description.en).not.toMatch(/\d/);
        expect(c.description.fr).not.toMatch(/\b(postdoc|post-doctorat|maître de conférences|CNRS|Inserm)\b/i);
      }
      expect(c.description.fr).not.toBe(c.description.en);
    });
  }
});
