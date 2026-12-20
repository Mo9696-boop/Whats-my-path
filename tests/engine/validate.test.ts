import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { validateAnswers } from '../../src/engine/validate';
import { loadSeedContent, loadCountries } from '../helpers/content';

const sets: Record<string, unknown>[] = JSON.parse(
  readFileSync(new URL('../fixtures/answer-sets.json', import.meta.url), 'utf8'),
);
const content = loadSeedContent();
const countries = loadCountries();
const { id: _id, ...valid } = sets[0];
const run = (o: Record<string, unknown>) => validateAnswers(o, content, countries);

describe('validateAnswers', () => {
  it('accepts a valid set', () => {
    const r = run(valid);
    expect(r.ok).toBe(true);
  });
  it('accepts every fixture set within the caps, rejects the two that pick more than 3', () => {
    for (const s of sets) {
      const { id, ...a } = s;
      expect(run(a).ok, String(id)).toBe(!['set-10', 'set-12'].includes(String(id)));
    }
  });
  it('caps goals, cats and values at 3 choices', () => {
    expect(run({ ...valid, goals: ['consulting', 'policy', 'rd'] }).ok).toBe(true);
    expect(run({ ...valid, goals: ['consulting', 'policy', 'rd', 'industry'] }).ok).toBe(false);
    expect(run({ ...valid, cats: ['bench', 'design', 'data', 'ops'] }).ok).toBe(false);
    expect(run({ ...valid, values: ['intellectual', 'impact', 'financial', 'balance'] }).ok).toBe(false);
  });
  it('timeline is optional and defaults to m6_18', () => {
    expect('timeline' in valid).toBe(false);
    const r = run(valid);
    expect(r.ok && r.answers.timeline).toBe('m6_18');
    for (const t of ['lt6', 'm6_18', 'gt18', 'done']) {
      const x = run({ ...valid, timeline: t });
      expect(x.ok && x.answers.timeline).toBe(t);
    }
    expect(run({ ...valid, timeline: 'soon' }).ok).toBe(false);
    expect(run({ ...valid, timeline: null }).ok).toBe(false);
  });
  it('rejects unknown field option', () => {
    expect(run({ ...valid, field: 'nope' }).ok).toBe(false);
  });
  it('rejects empty goals', () => {
    expect(run({ ...valid, goals: [] }).ok).toBe(false);
  });
  it('rejects duplicate goals', () => {
    expect(run({ ...valid, goals: ['rd', 'rd'] }).ok).toBe(false);
  });
  it('rejects the academic goals retired in phase 3 in new submissions', () => {
    for (const g of ['academia', 'phd', 'postdoc']) expect(run({ ...valid, goals: [g] }).ok, g).toBe(false);
  });
  it('rejects unknown country', () => {
    expect(run({ ...valid, location: 'XX' }).ok).toBe(false);
  });
  it('normalizes lowercase country', () => {
    const r = run({ ...valid, location: 'fr' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.answers.location).toBe('FR');
  });
  it('rejects extra keys', () => {
    expect(run({ ...valid, foo: 1 }).ok).toBe(false);
  });
  it('rejects missing risk', () => {
    const { risk: _r, ...rest } = valid;
    const r = run(rest);
    expect(r.ok).toBe(false);
  });
  it('rejects null', () => {
    const r = validateAnswers(null, content, countries);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.length).toBeGreaterThan(0);
  });
});
