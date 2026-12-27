import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { evaluate, type Case } from './evaluate';

// Floors, not targets: the figures of docs/evaluation.md, so that a change to the engine or the ratings that makes the
// recommendations worse on the independent cases is seen. The cases are written by an AI: provisional, not a validation.
const load = (f: string) => JSON.parse(readFileSync(`tests/eval/${f}`, 'utf8')) as Case[];
// 27 December 2026: the five cases of people with a master's were taken out with that audience (2 working, 3 held-out).
// On the cases that remain, the figures before and after are the same.
describe.each([
  // 16 until 25 December 2026: c05 (biology doctor who communicates) got « digital marketing » first, rated open to beginners
  // while its ads ask for two years. Seventeen such ratings were corrected; its new first career is off the adviser's list.
  ['cases-working.json', { first: 13, three: 14, absurd: 0, ready: 4 }],
  // 13 until 24 December 2026: H14 (tempted by wine, no oenologist diploma) got « oenologist » first, which its own case
  // lists as not ready. A job resting on a missing diploma no longer comes first; its next career is off the adviser's list.
  ['cases-heldout.json', { first: 10, three: 10, absurd: 0, ready: 2 }],
])('%s', (file, min) => {
  const t = evaluate(load(file)).totals;
  it('keeps the first careers suitable', () => {
    expect(t['first career suitable']).toBeGreaterThanOrEqual(min.first);
    expect(t['at least 2 of the first 3 suitable']).toBeGreaterThanOrEqual(min.three);
    expect(t['absurd careers in the first 5 (count)']).toBeLessThanOrEqual(min.absurd);
    expect(t['cases with an absurd career in the first 3']).toBe(0);
  });
  it('does not promise what is out of reach', () => {
    expect(t['not-ready careers shown as ready (or « très bon choix »)']).toBeLessThanOrEqual(min.ready);
    expect(t['longer-term careers shown as ready']).toBeLessThanOrEqual(2);
    expect(t['confirmed posts among the first 3, for people without 2 years outside academia']).toBe(0);
  });
});
