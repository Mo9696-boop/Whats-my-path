import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  FIELD_CORE,
  FIELD_OPEN,
  FIELD_PENALTY,
  FIELD_POSSIBLE,
  LEVEL_GOOD_MIN,
  LEVEL_TOP_MIN,
  OVERQUALIFIED_PENALTY,
  SKILL_POINTS,
  VARIETY_GAP,
  careerLevel,
  diversifyTop,
  fieldTerm,
  scoreCareers,
  skillTerm,
} from '../../src/engine/score';
import { buildResult } from '../../src/engine/result';
import { loadSeedContent } from '../helpers/content';
import type { Answers, Career } from '../../src/engine/types';

// The legacy scores are intentionally gone (phase 1): these tests pin the new behaviour instead.

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const sets: Array<Answers & { id: string }> = read('tests/fixtures/answer-sets.json');
const content = loadSeedContent();
const fieldIds = content.options.field.map((f) => f.id);

const base: Answers = {
  location: 'FR',
  edu: 'pg',
  timeline: 'm6_18',
  field: 'life_sci',
  satisfaction: 'change',
  goals: ['rd'],
  cats: ['data'],
  values: ['impact'],
  workstyle: 'small_team',
  risk: 'moderate',
};

let n = 0;
function career(over: Partial<Career> = {}): Career {
  n += 1;
  return {
    id: `c${n}`,
    sector: 'Industry',
    categories: ['data'],
    goals: ['rd'],
    fields: ['any'],
    min_stage: 0,
    title: { en: 'x', fr: 'x' },
    description: { en: 'x', fr: 'x' },
    published: true,
    ...over,
  };
}
const scoreOf = (a: Answers, c: Career) => scoreCareers(a, [c])[0]?.score;
/** Fixture answers trimmed to the new caps (3 choices per multi question). */
const capped = (s: Answers & { id: string }): Answers => {
  const { id: _id, ...a } = s;
  return { ...a, goals: a.goals.slice(0, 3), cats: a.cats.slice(0, 3), values: a.values.slice(0, 3) };
};

describe('field affinity', () => {
  it('ranks the natural background above a credible one, and an open career in between', () => {
    expect(fieldTerm('physics', { physics: 2, math: 1 })).toBe(FIELD_CORE);
    expect(fieldTerm('math', { physics: 2, math: 1 })).toBe(FIELD_POSSIBLE);
    expect(fieldTerm('math', { physics: 1, math: 1 })).toBe(FIELD_OPEN);
    expect(fieldTerm('law', { any: 2 })).toBe(FIELD_CORE);
  });

  it('still reads the broad fields of older answers', () => {
    expect(fieldTerm('social', { psy: 2 })).toBe(FIELD_CORE);
    expect(fieldTerm('psy', { social: 2 })).toBe(FIELD_CORE);
  });

  it('penalises a field-specific career for another field, never for "other"', () => {
    expect(fieldTerm('law', { life_sci: 2, chemistry: 1 })).toBe(FIELD_PENALTY);
    expect(fieldTerm('other', { life_sci: 2, chemistry: 1 })).toBe(0);
  });

  it('costs at least the field bonus and penalty to come from a foreign field', () => {
    const lab = career({ fields: ['life_sci'] });
    expect(scoreOf(base, lab)! - scoreOf({ ...base, field: 'socio' }, lab)!).toBeGreaterThanOrEqual(FIELD_CORE - FIELD_PENALTY);
  });

  it('every career lists known field ids, or exactly ["any"]', () => {
    for (const c of content.careers) {
      expect(c.fields, c.id).toBeDefined();
      expect(c.fields!.length, c.id).toBeGreaterThan(0);
      if (c.fields!.includes('any')) expect(c.fields, c.id).toEqual(['any']);
      else for (const f of c.fields!) expect(fieldIds, `${c.id}: ${f}`).toContain(f);
      expect(c.fields, c.id).not.toContain('other');
    }
  });

  it('a social sciences profile gets no lab-only career in its top 5', () => {
    const social: Answers = { ...base, edu: 'pg', field: 'socio', cats: ['bench', 'design', 'data'], goals: ['industry', 'consulting', 'open'] };
    const top = scoreCareers(social, content.careers).slice(0, 5);
    const byId = new Map(content.careers.map((c) => [c.id, c]));
    for (const s of top) {
      const f = byId.get(s.id)!.fields!;
      expect(f.includes('any') || f.includes('socio'), s.id).toBe(true);
    }
  });
});

describe('category term', () => {
  it('has no bias toward few-category careers', () => {
    const one = career({ categories: ['data'] });
    const three = career({ categories: ['data', 'synthesis', 'strategy'] });
    const a = { ...base, cats: ['data', 'synthesis', 'strategy'] };
    // same goal, stage and field terms: the difference is the category term alone
    expect(scoreOf(a, three)! - scoreOf(a, one)!).toBeCloseTo(45 - 45 / Math.sqrt(3), 0);
  });

  it('still excludes careers with no category in common', () => {
    expect(scoreCareers(base, [career({ categories: ['bench'] })])).toEqual([]);
  });
});

describe('ordering', () => {
  it('puts a career that matches a direction before one kept by « open » alone', () => {
    const noGoal = career({ goals: ['policy'] });
    const goal = career({ goals: ['rd'] });
    expect(scoreCareers({ ...base, goals: ['rd', 'open'] }, [noGoal, goal]).map((c) => c.id)).toEqual([goal.id, noGoal.id]);
  });

  it('keeps the catalogue order at equal score', () => {
    const first = career();
    const second = career();
    expect(scoreCareers(base, [first, second]).map((c) => c.id)).toEqual([first.id, second.id]);
  });

  it('excludes unpublished careers', () => {
    const answers = capped(sets[0]);
    const first = scoreCareers(answers, content.careers)[0];
    const careers = content.careers.map((c) => (c.id === first.id ? { ...c, published: false } : c));
    expect(scoreCareers(answers, careers).some((c) => c.id === first.id)).toBe(false);
  });

  it('never ranks the merged duplicate strategy consultant', () => {
    for (const s of sets) {
      expect(scoreCareers(capped(s), content.careers).some((c) => c.id === 'life-sciences-strategy-consultant')).toBe(false);
    }
  });
});

describe('levels', () => {
  it('maps score and rank to « très bon choix », « bon choix », « à explorer »', () => {
    expect(careerLevel(LEVEL_TOP_MIN, 0)).toBe('top');
    expect(careerLevel(LEVEL_TOP_MIN, 2)).toBe('top');
    expect(careerLevel(LEVEL_TOP_MIN + 20, 3)).toBe('good'); // at most 3 « très bons choix »
    expect(careerLevel(LEVEL_GOOD_MIN, 0)).toBe('top'); // the first career of a coherent profile
    expect(careerLevel(LEVEL_GOOD_MIN, 1)).toBe('good');
    expect(careerLevel(LEVEL_GOOD_MIN - 1, 0)).toBe('explore');
  });

  it('shows a top 5 plus at most 10 more, with 1 to 3 « très bons choix » for typical profiles', () => {
    let typical = 0;
    for (const s of sets) {
      const careers = buildResult(capped(s), content, 'fr').snapshot.careers;
      expect(careers.length, s.id).toBeLessThanOrEqual(15);
      const tops = careers.filter((c) => c.level === 'top').length;
      expect(tops, s.id).toBeLessThanOrEqual(3);
      // levels never go up as the list goes down
      const rank = { top: 0, good: 1, explore: 2 } as const;
      for (let i = 1; i < careers.length; i++) expect(rank[careers[i].level!]).toBeGreaterThanOrEqual(rank[careers[i - 1].level!]);
      if (tops >= 1) typical += 1;
    }
    // set-09 (a single category and the "phd" goal, which no career carries) is the only weak profile
    expect(typical).toBeGreaterThanOrEqual(sets.length - 1);
  });
});

describe('overqualification (max_stage)', () => {
  it('takes points from a technician role for each education rank above its max_stage', () => {
    const tech = career({ max_stage: 1 });
    const open = career({});
    const ms = scoreCareers({ ...base, edu: 'mg' }, [tech, open]);
    expect(ms[0].score).toBe(ms[1].score);
    const pg = scoreCareers({ ...base, edu: 'pg' }, [tech, open]);
    const by = Object.fromEntries(pg.map((c) => [c.id, c.score]));
    expect(by[open.id] - by[tech.id]).toBe(2 * OVERQUALIFIED_PENALTY);
  });

  it('keeps technician roles out of the top 5 of the sample PhD profiles', () => {
    const maxOf = new Map(content.careers.map((c) => [c.id, c.max_stage ?? 4]));
    for (const field of ['life_sci', 'chemistry', 'cs_data', 'physics']) {
      const a: Answers = { ...base, field, cats: ['bench', 'data', 'design'], goals: ['rd', 'industry'] };
      const top = scoreCareers(a, content.careers).slice(0, 5);
      for (const c of top) expect(maxOf.get(c.id), `${field} ${c.id}`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('top 5 diversity', () => {
  it('puts other sectors first beyond two careers of one sector, the rest just after', () => {
    const items = ['a1', 'a2', 'a3', 'b1', 'a4', 'c1', 'd1', 'a5'].map((id) => ({ id, score: 80 }));
    const got = diversifyTop(items, (id) => id[0]).map((x) => x.id);
    expect(got).toEqual(['a1', 'a2', 'b1', 'c1', 'd1', 'a3', 'a4', 'a5']);
  });

  it('never puts a clearly weaker career first for the sake of variety', () => {
    const items = [['a1', 90], ['a2', 88], ['a3', 86], ['a4', 85], ['b1', 85 - VARIETY_GAP], ['c1', 60]].map(([id, score]) => ({ id: String(id), score: Number(score) }));
    expect(diversifyTop(items, (id) => id[0]).map((x) => x.id)).toEqual(['a1', 'a2', 'a3', 'b1', 'a4', 'c1']);
  });
});

describe('skills', () => {
  const skills = [{ id: 'lab-bio', k: 'core' as const }, { id: 'q-gxp', k: 'plus' as const }];
  it('counts a required skill twice, and stays neutral when the question was skipped', () => {
    expect(skillTerm(['lab-bio'], skills)).toBeCloseTo((SKILL_POINTS * 2) / 3);
    expect(skillTerm(['q-gxp'], skills)).toBeCloseTo(SKILL_POINTS / 3);
    expect(skillTerm(['data-ml'], skills)).toBe(0);
    expect(skillTerm(undefined, skills)).toBe(SKILL_POINTS / 2);
    expect(skillTerm([], skills)).toBe(SKILL_POINTS / 2);
  });
});
