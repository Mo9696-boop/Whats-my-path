import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import accessSeed from '../../content/seed/career-access.json';
import { accessOf, lacksDiploma, readinessOf, specialtiesByField, type CareerAccess } from '../../src/engine/access';
import { buildResult } from '../../src/engine/result';
import type { Answers } from '../../src/engine/types';
import { loadSeedContent } from '../helpers/content';

const content = loadSeedContent();
const careers = content.careers.filter((c) => c.published);
const seed = accessSeed as unknown as Record<string, CareerAccess>;
const flat = (s: string) => s.replace(/[’]/g, "'").replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ');
const strings = (x: unknown): string => (typeof x === 'string' ? x : Array.isArray(x) ? x.map(strings).join('\n') : x && typeof x === 'object' ? Object.values(x).map(strings).join('\n') : '');

const base: Answers = {
  location: 'FR', edu: 'pd', timeline: 'lt6', field: 'life_sci', know: ['lab-bio', 'data-stats'], exp: 'none', goals: ['rd', 'consulting'], cats: ['bench', 'data', 'design'],
  values: ['impact'], workstyle: 'flexible', risk: 'moderate',
};
const run = (a: Partial<Answers>) => buildResult({ ...base, ...a }, content, 'fr').snapshot.careers;

describe('career-access.json', () => {
  it('covers every published career and nothing else', () => {
    expect(Object.keys(seed).sort()).toEqual(careers.map((c) => c.id).sort());
  });
  it('rests each rating on a sentence of the career page', () => {
    for (const [id, x] of Object.entries(seed)) {
      const f = `content/careers/${id}.json`;
      expect(existsSync(f), f).toBe(true);
      expect(x.quote.length, id).toBeGreaterThan(10);
      expect(flat(strings(JSON.parse(readFileSync(f, 'utf8')))), id).toContain(flat(x.quote));
    }
  });
  it('rests « open to beginners » on ads, not on a general job sheet', () => {
    for (const [id, x] of Object.entries(seed)) if (x.entry === 'open') expect(x.quote, id).not.toMatch(/Leem|Snitem|CIDJ|ONISEP|fiche métier|l.Apec (indique|précise)/i);
  });
  it('uses known specialities, and bridges that are easier to enter', () => {
    const spec = new Set(content.options.spec.map((o) => o.id));
    for (const [id, x] of Object.entries(seed)) {
      for (const s of x.specialty ?? []) expect(spec.has(s) && s !== 'none', `${id} ${s}`).toBe(true);
      expect(x.bridge.length, id).toBeGreaterThan(0);
      for (const b of x.bridge) {
        expect(b).not.toBe(id);
        expect(seed[b]?.entry, `${id} -> ${b}`).toMatch(/open|some/);
      }
      expect({ open: x.years === 0, some: x.years >= 1 && x.years <= 3, senior: x.years >= 5 }[x.entry], `${id} ${x.entry} ${x.years}`).toBe(true);
    }
  });
});

describe('readiness', () => {
  const senior = careers.filter((c) => accessOf(c).entry === 'senior');
  it('never calls a confirmed post ready, or merely to prepare, because of a doctorate or a postdoc', () => {
    expect(senior.length).toBeGreaterThan(0);
    for (const c of senior) for (const edu of ['pg', 'pd'] as const) expect(readinessOf({ ...base, edu, exp: 'none' }, c).status, c.id).toBe('longer');
  });
  it('says what is unknown instead of guessing', () => {
    for (const c of senior) expect(['unknown', 'longer']).toContain(readinessOf({ ...base, exp: undefined }, c).status);
    const skipped = careers.map((c) => readinessOf({ ...base, know: undefined }, c));
    for (const r of skipped) expect(r.status).not.toBe('ready');
  });
  it('does not ask a master\'s student for a degree when a bachelor\'s is enough', () => {
    const missing = (id: string) => readinessOf({ ...base, edu: 'ms' }, careers.find((c) => c.id === id)!).requirements.filter((r) => r.kind === 'degree' && !r.ok);
    for (const [id, x] of Object.entries(seed)) if (x.degree === 'bachelor') expect(missing(id), id).toEqual([]);
  });
  it('asks a master for the years that a doctorate replaces', () => {
    const c = careers.find((x) => x.id === 'study-director-glp')!;
    const years = (edu: 'mg' | 'pg') => readinessOf({ ...base, edu, exp: 'none' }, c).requirements.filter((r) => r.kind === 'exp');
    expect(years('pg')).toEqual([]);
    expect(years('mg')).toMatchObject([{ ok: false, years: 3 }]);
  });
  it('never calls ready, for a master\'s graduate, a career whose ads all ask for a doctorate', () => {
    for (const c of careers) if (accessOf(c).degree === 'phd') expect(readinessOf({ ...base, edu: 'mg', exp: 'none' }, c).status, c.id).toBe('longer');
  });
  it('does not depend on what the person likes', () => {
    for (const c of careers) expect(readinessOf({ ...base, goals: ['policy'], cats: ['writing'], values: ['teaching'], risk: 'bigswings', workstyle: 'leading' }, c)).toEqual(readinessOf(base, c));
  });
  it('asks for the title the law requires', () => {
    const legal = careers.filter((c) => accessOf(c).credential?.always && accessOf(c).credential?.legal);
    for (const c of legal) expect(readinessOf({ ...base, creds: ['none'], exp: 'gt5' }, c).status, c.id).not.toBe('ready');
  });
});

describe('the first three careers', () => {
  it('never put a career that requires a doctorate in front of a master\'s graduate', () => {
    for (const field of content.options.field.map((o) => o.id))
      for (const cats of [['bench'], ['data'], ['writing']])
        for (const c of run({ field, edu: 'mg', timeline: 'done', cats }).slice(0, 3)) expect(accessOf(c).degree, `${field} ${cats} ${c.id}`).not.toBe('phd');
  });
  it('start with one that is not a longer-term one, and hold at most one of those', () => {
    for (const field of ['life_sci', 'physics', 'math', 'law', 'psy'])
      for (const edu of ['mg', 'pg', 'pd'] as const) {
        const first = run({ field, edu }).slice(0, 3).map((c) => c.fit!.status);
        expect(first[0], `${field} ${edu}`).not.toBe('longer');
        expect(first.filter((s) => s === 'longer').length, `${field} ${edu}`).toBeLessThanOrEqual(1);
      }
  });
  it('stay the same when an answer that changes nothing changes', () => {
    const ids = (a: Partial<Answers>) => run(a).map((c) => c.id);
    for (const a of [{ satisfaction: 'excited' }, { timeline: 'done' as const }, { location: 'BE' }]) expect(ids(a)).toEqual(ids({}));
  });
  it('move little when one more skill is ticked', () => {
    const before = run({}).slice(0, 5).map((c) => c.id);
    for (const k of ['data-python', 'human-writing', 'project-lead'].filter((k) => content.options.know.some((o) => o.id === k))) {
      const after = run({ know: [...base.know!, k] }).slice(0, 5).map((c) => c.id);
      expect(after.filter((x) => before.includes(x)).length, k).toBeGreaterThanOrEqual(3);
    }
  });
  it('are explained: reasons, one limit, one next step, and why the others rank lower', () => {
    const all = run({});
    for (const [i, c] of all.entries()) {
      expect(c.fit!.why.length, c.id).toBeGreaterThan(0);
      expect(c.fit!.limit, c.id).toBeTruthy();
      expect(c.fit!.next, c.id).toMatch(/^(offer|answer|firstjob|check|skill:.+|career:.+)$/);
      if (i === 0) expect(c.fit!.lower).toBeUndefined();
    }
  });
});

describe('a change of trade', () => {
  // seen on screen: one biology skill ticked, and « biomaterials engineer » (none of its key skills) announced in a few months
  const a: Partial<Answers> = { edu: 'mg', timeline: 'm6_18', field: 'medicine', know: ['lab-bio'], exp: 'lt2', goals: ['industry'], cats: ['bench'], workstyle: 'small_team' };
  it('is a longer-term path when none of the key skills are held outside one’s discipline', () => {
    const c = careers.find((x) => x.id === 'biomaterials-implants-engineer')!;
    expect(readinessOf({ ...base, ...a }, c)).toMatchObject({ status: 'longer', effort: 'high' });
    // one key skill held, or the core discipline, keeps it a matter of preparation
    const core = (readinessOf({ ...base, ...a }, c).requirements.find((r) => r.kind === 'skills') as { missing: string[] }).missing;
    expect(readinessOf({ ...base, ...a, know: ['lab-bio', core[0]] }, c).status).not.toBe('longer');
  });
  it('never comes first', () => {
    expect(run(a)[0].fit!.status).not.toBe('longer');
  });
});

describe('a job resting on a diploma', () => {
  // seen on the live site: a biology doctor sent first to oenologist, which needs a national diploma of its own
  const bio: Partial<Answers> = { edu: 'pg', timeline: 'done', field: 'life_sci', exp: 'none', know: ['lab-bio', 'data-stats'], goals: ['industry'], cats: ['bench'], workstyle: 'flexible', creds: undefined };
  it('is never the first career of someone who has not said they hold it', () => {
    for (const field of content.options.field.map((o) => o.id))
      for (const cats of content.categories.map((c) => [c.id]))
        for (const edu of ['ms', 'mg', 'pg'] as const) {
          const first = run({ ...bio, field, cats, edu })[0];
          if (first) expect(lacksDiploma(first.fit!), `${field} ${cats} ${edu} ${first.id}`).toBe(false);
        }
  });
  it('says so on its card, and does not suggest a skill to make up for it', () => {
    const c = run(bio).find((x) => x.id === 'fermentation-oenology-technologist')!;
    expect(c.fit).toMatchObject({ limit: 'credential', next: 'check' });
  });
  it('is not a job the plan has them apply for', () => {
    const plan = JSON.stringify(buildResult({ ...base, ...bio }, content, 'fr').snapshot.roadmap);
    expect(plan).not.toContain('nologue');
  });
  it('can come first again once the diploma is stated', () => {
    const c = careers.find((x) => x.id === 'agri-food-process-engineer')!;
    expect(lacksDiploma(readinessOf({ ...base, creds: ['engineer'] }, c))).toBe(false);
    expect(lacksDiploma(readinessOf({ ...base, creds: ['none'] }, c))).toBe(true);
  });
});

describe('missing experience', () => {
  const profiles: Partial<Answers>[] = [{}, { edu: 'mg', field: 'physics', know: ['data-python'], cats: ['data'] }, { edu: 'ms', field: 'psy', cats: ['writing'], goals: ['policy'] }, { edu: 'pg', field: 'chemistry', goals: ['industry'] }, { edu: 'pg', field: 'law', cats: ['writing'], goals: ['consulting'] }];
  it('names a first job to look for whenever experience is what separates the person from the career', () => {
    let seen = 0;
    for (const a of profiles)
      for (const c of run(a)) {
        const f = c.fit!, gap = f.requirements.some((r) => r.kind === 'exp' && r.ok === false);
        if (!gap || f.status !== 'prepare' || lacksDiploma(f)) continue; // a longer-term path may lack skills or a field too
        seen++;
        expect(f.first, `${JSON.stringify(a)} ${c.id}`).toBeDefined();
        expect(f.first!.q, c.id).toMatch(/^[^/()]{3,}$/);
      }
    expect(seen).toBeGreaterThan(5);
  });
  it('counts a postdoc as experience only where an ad says so', () => {
    const chem = careers.find((c) => c.id === 'medicinal-chemist')!;
    const exp = (edu: 'pg' | 'pd') => readinessOf({ ...base, edu, exp: 'none' }, chem).requirements.find((r) => r.kind === 'exp' && r.ok === false);
    expect(exp('pd')).toBeUndefined();
    expect(exp('pg')).toBeDefined();
  });
});

describe('answers that decide access', () => {
  const chemist: Partial<Answers> = { edu: 'pg', timeline: 'done', field: 'chemistry', know: ['lab-chem', 'lab-analytic'], goals: ['rd'], cats: ['bench'], workstyle: 'small_team', risk: 'stable' };
  it('puts medicinal chemistry first for an organic chemist, and not without the speciality', () => {
    expect(run({ ...chemist, spec: ['orgchem'] })[0].id).toBe('medicinal-chemist');
    expect(run(chemist).slice(0, 3).map((c) => c.id)).not.toContain('medicinal-chemist');
  });
  it('offers each field only the specialities one of its careers names', () => {
    const by = specialtiesByField(content.careers, content.options.field.map((o) => o.id));
    expect(by.chemistry).toContain('orgchem');
    expect(by.life_sci).not.toContain('orgchem');
    expect(by.law).toBeUndefined();
    const known = new Set(content.options.spec.map((o) => o.id));
    for (const ids of Object.values(by)) for (const id of ids) expect(known.has(id), id).toBe(true);
  });
  it('lowers careers held in French for someone in France who does not work in French, and only there', () => {
    const talker: Partial<Answers> = { cats: ['writing', 'communication'], goals: ['scicomm'] };
    const inFrench = (a: Partial<Answers>) => run({ ...talker, ...a }).slice(0, 3).filter((c) => c.fit!.requirements.some((r) => r.kind === 'french')).length;
    const ids = (a: Partial<Answers>) => run({ ...talker, ...a }).slice(0, 3).map((c) => c.id);
    expect(ids({ french: 'basic' })).not.toEqual(ids({ french: 'pro' }));
    expect(inFrench({ french: 'basic' })).toBeLessThan(3);
    expect(ids({ french: 'basic', location: 'DE' })).toEqual(ids({ location: 'DE' }));
  });
});
