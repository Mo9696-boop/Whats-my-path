import { describe, expect, it } from 'vitest';
import matchSeed from '../../content/seed/career-match.json';
import { accessOf } from '../../src/engine/access';
import { matchOf, type CareerMatch } from '../../src/engine/match';
import { pickProfileType } from '../../src/engine/profile';
import { buildResult } from '../../src/engine/result';
import { scoreCareers } from '../../src/engine/score';
import type { Answers, Career } from '../../src/engine/types';
import { loadSeedContent } from '../helpers/content';

// The ratings behind the ranking (content/seed/career-match.json), and what the ranking must guarantee with them.
const content = loadSeedContent();
const careers = content.careers.filter((c) => c.published);
const byId = new Map(careers.map((c) => [c.id, c]));
const ids = (k: string) => new Set(content.options[k].map((o) => o.id));
const strongest = (w: Record<string, number>, n: number) => Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);

/** Someone made for this career, described with its own ratings: checks that the engine agrees with itself, not that the ratings are right (tests/eval does that). */
function idealFor(c: Career): Answers {
  const m = matchOf(c);
  const x = accessOf(c);
  return {
    location: 'FR', edu: (['ps', 'pg', 'pd'] as const)[Math.max(0, Math.min(Math.max(c.min_stage, 3), c.max_stage ?? 4) - 2)], timeline: 'lt6',
    field: strongest(m.fields, 1)[0], know: m.skills.map((s) => s.id), exp: 'gt5', lead: 'team', spec: x.specialty ?? ['none'], creds: x.credential ? [x.credential.id] : ['none'], goals: c.goals.slice(0, 3),
    cats: strongest(m.cats, 3), values: ['impact'], workstyle: strongest(m.style, 1)[0], risk: ['stable', 'moderate', 'ambiguity', 'bigswings'][m.risk - 1],
  };
}

describe('career ratings', () => {
  it('rate every published career, with known ids and values only', () => {
    const seed = matchSeed as unknown as Record<string, CareerMatch>;
    expect(Object.keys(seed).sort()).toEqual(careers.map((c) => c.id).sort());
    const cats = new Set(content.categories.map((c) => c.id));
    for (const c of careers) {
      const m = seed[c.id];
      for (const [k, w] of Object.entries(m.cats)) expect(cats.has(k) && [1, 2, 3].includes(w), `${c.id} ${k}`).toBe(true);
      for (const [k, w] of Object.entries(m.fields)) expect(ids('field').has(k) && k !== 'other' && [1, 2].includes(w), `${c.id} ${k}`).toBe(true);
      for (const [k, w] of Object.entries(m.style)) expect(ids('workstyle').has(k) && [1, 2].includes(w), `${c.id} ${k}`).toBe(true);
      for (const s of m.skills) expect(ids('know').has(s.id) && ['core', 'plus'].includes(s.k), `${c.id} ${s.id}`).toBe(true);
      expect(Object.values(m.cats), c.id).toContain(3);
      expect([1, 2, 3, 4], c.id).toContain(m.risk);
      expect(m.skills.length, c.id).toBeGreaterThanOrEqual(3);
      expect(new Set(m.skills.map((s) => s.id)).size, c.id).toBe(m.skills.length);
      // the catalogue lists shown on the site say the same thing as the ratings
      expect([...c.categories].sort(), c.id).toEqual(Object.keys(m.cats).filter((k) => m.cats[k] >= 2).sort());
      expect(new Set(c.fields!.includes('any') ? [...ids('field')].filter((f) => f !== 'other') : c.fields), c.id).toEqual(new Set(Object.keys(m.fields)));
    }
  });

  it('never give two careers the same description', () => {
    const seen = new Map<string, string>();
    for (const c of careers) {
      const m = matchOf(c);
      const key = JSON.stringify([m, [...c.goals].sort(), c.min_stage, c.max_stage]);
      expect(seen.get(key), c.id).toBeUndefined();
      seen.set(key, c.id);
    }
  });
});

describe('the ranking', () => {
  it('puts every career in the top 5 of the person made for it', () => {
    for (const c of careers) expect(scoreCareers(idealFor(c), content.careers).slice(0, 5).map((s) => s.id), c.id).toContain(c.id);
  });

  it('listens to every question meant to change it', () => {
    const a = idealFor(byId.get('biostatistician')!);
    const top = (x: Answers) => scoreCareers(x, content.careers).slice(0, 15).map((s) => s.id).join();
    const changes: Partial<Answers>[] = [
      { exp: 'none' }, { field: 'law' }, { know: ['lab-chem'] }, { goals: ['policy'] }, { cats: ['bench'] }, { values: ['teaching'] },
      { workstyle: 'leading' }, { risk: 'bigswings' },
    ];
    for (const c of changes) expect(top({ ...a, ...c }), JSON.stringify(c)).not.toBe(top(a));
    // a thesis far from finished only counts where the ads ask for a doctorate
    const chemist = idealFor(byId.get('medicinal-chemist')!);
    const first = (x: Answers) => scoreCareers(x, content.careers).find((s) => s.id === 'medicinal-chemist')!.score;
    expect(first({ ...chemist, edu: 'ps', timeline: 'gt18' })).toBeLessThan(first(chemist));
    // and says so for the ones that are not: mood, deadline and country
    const neutral: Partial<Answers>[] = [{ satisfaction: 'excited' }, { timeline: 'gt18' }, { location: 'BE' }];
    for (const c of neutral) expect(top({ ...a, ...c })).toBe(top(a));
  });

  it('takes the profile type from the answers alone, never from the careers it has just ranked', () => {
    const a = idealFor(byId.get('biostatistician')!);
    const few = { ...content, careers: content.careers.filter((c) => c.id !== 'biostatistician').slice(0, 40) };
    expect(buildResult(a, few, 'fr').snapshot.profile.id).toBe(buildResult(a, content, 'fr').snapshot.profile.id);
    expect(pickProfileType({ ...a, cats: ['data'] })).toBe('data_thinker');
  });
});

describe('skills in the result', () => {
  const a = idealFor(byId.get('biostatistician')!);
  it('splits the skills of each career between what the user has and what is missing', () => {
    const r = buildResult({ ...a, know: ['data-stats'] }, content, 'fr').snapshot.careers.find((c) => c.id === 'biostatistician')!;
    expect(r.skills!.have).toEqual(['data-stats']);
    expect(r.skills!.have.length + r.skills!.missing.length).toBe(matchOf(byId.get('biostatistician')!).skills.length);
  });
  it('says nothing when the question was skipped', () => {
    for (const c of buildResult({ ...a, know: undefined }, content, 'fr').snapshot.careers) {
      expect(c.skills).toBeUndefined();
      expect(c.asks!.length).toBeGreaterThanOrEqual(3);
    }
  });
});
