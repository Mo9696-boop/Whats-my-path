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
  it('accepts every fixture set', () => {
    for (const s of sets) {
      const { id: _i, ...a } = s;
      expect(run(a).ok).toBe(true);
    }
  });
  it('rejects unknown field option', () => {
    expect(run({ ...valid, field: 'nope' }).ok).toBe(false);
  });
  it('rejects empty goals', () => {
    expect(run({ ...valid, goals: [] }).ok).toBe(false);
  });
  it('rejects duplicate goals', () => {
    expect(run({ ...valid, goals: ['academia', 'academia'] }).ok).toBe(false);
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
