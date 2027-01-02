import { describe, expect, it } from 'vitest';
import { lacksDiploma, readinessOf, type Status } from '../../src/engine/access';
import { buildResult } from '../../src/engine/result';
import { rankCareers } from '../../src/engine/score';
import type { Answers } from '../../src/engine/types';
import { validateAnswers } from '../../src/engine/validate';
import { loadCountries, loadSeedContent } from '../helpers/content';

// What the method page promises, on made-up profiles drawn at random (always the same ones): every option can be picked,
// the optional questions are left blank half of the time, and contradictory answers are not avoided.
const content = loadSeedContent();
const countries = loadCountries();
let seed = 20270102;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const pick = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
function draw(): Answers {
  const out: Record<string, unknown> = {};
  for (const q of content.quiz.questions) {
    if (q.required === false && rnd() < 0.5) continue;
    if (q.type === 'country') { out[q.id] = rnd() < 0.7 ? 'FR' : pick(countries); continue; }
    const ref = q.optionsRef ?? q.id;
    const ids = (ref === 'cats' ? content.categories : content.options[ref]).map((o) => o.id);
    out[q.id] = q.type === 'single' ? pick(ids) : [...ids].sort(() => rnd() - 0.5).slice(0, 1 + Math.floor(rnd() * Math.min(q.max ?? ids.length, ids.length)));
  }
  const v = validateAnswers(out, content, countries);
  if (!v.ok) throw new Error(v.issues.join());
  return v.answers;
}
const profiles = Array.from({ length: 1000 }, draw);
const published = content.careers.filter((c) => c.published);
const order = (a: Answers) => rankCareers(a, content.careers).map((c) => c.id);
const RANK: Record<Status, number> = { ready: 0, unknown: 1, prepare: 2, longer: 3 };
const offenders = (bad: (a: Answers) => unknown) => profiles.map((a) => ({ a, found: bad(a) })).filter((x) => x.found).slice(0, 3);

describe('the ranking, on a thousand random profiles', () => {
  it('always gives a result, and explains every career shown', () => {
    expect(offenders((a) => {
      const { snapshot } = buildResult(a, content, 'fr');
      return !snapshot.careers.length || snapshot.careers.some((c) => !c.fit || !c.fit.limit || !c.fit.next || !Number.isFinite(c.score) || !c.fit.why.length);
    })).toEqual([]);
  });
  it('is the same for the same answers, whatever the order of the clicks or the language', () => {
    expect(offenders((a) => {
      const b = Object.fromEntries(Object.entries(a).reverse().map(([k, v]) => [k, Array.isArray(v) ? [...v].reverse() : v])) as unknown as Answers;
      const one = buildResult(a, content, 'fr').snapshot, two = buildResult(b, content, 'en').snapshot;
      return one.careers.map((c) => c.id + c.fit!.status + c.score).join() !== two.careers.map((c) => c.id + c.fit!.status + c.score).join() || one.profile.id !== two.profile.id;
    })).toEqual([]);
  });
  it('does not depend on the satisfaction question, nor on the country beyond the level of French', () => {
    expect(offenders((a) => order(a).join() !== order({ ...a, satisfaction: undefined } as Answers).join())).toEqual([]);
    expect(offenders((a) => order({ ...a, french: undefined, location: 'FR' } as Answers).join() !== order({ ...a, french: undefined, location: 'DE' } as Answers).join())).toEqual([]);
  });
  it('never puts first a career resting on a diploma the person has not said they hold, or one out of reach', () => {
    expect(offenders((a) => { const r = rankCareers(a, content.careers); return r[0] && (lacksDiploma(r[0].readiness) || r[0].readiness.status === 'longer') && r.some((c) => !lacksDiploma(c.readiness) && c.readiness.status !== 'longer' && c.score >= 45) && r[0].id; })).toEqual([]);
  });
  it('lets every published career come out in the first fifteen', () => {
    const seen = new Set(profiles.flatMap((a) => order(a).slice(0, 15)));
    expect(published.filter((c) => !seen.has(c.id)).map((c) => c.id)).toEqual([]);
  });
  it('never says « open today » when a requirement is known to be missing', () => {
    expect(offenders((a) => published.find((c) => {
      const r = readinessOf(a, c);
      return r.status === 'ready' && r.requirements.some((x) => x.ok === false && !(x.kind === 'credential' && !x.always && !x.title));
    })?.id)).toEqual([]);
  });
  it('never makes a career less accessible because the person has more experience or more skills', () => {
    const steps = ['none', 'lt2', 'y2_5', 'gt5'];
    const all = content.options.know.map((o) => o.id);
    expect(offenders((a) => published.find((c) => {
      const s = steps.map((exp) => RANK[readinessOf({ ...a, exp } as Answers, c).status]);
      const few = readinessOf({ ...a, know: ['lang-en'] } as Answers, c), many = readinessOf({ ...a, know: all } as Answers, c);
      return s.slice(0, 3).some((x, i) => i && x > s[i - 1]) || RANK[many.status] > RANK[few.status];
    })?.id)).toEqual([]);
  });
});
