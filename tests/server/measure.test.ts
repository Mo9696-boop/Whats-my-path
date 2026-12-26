import { beforeEach, expect, it } from 'vitest';
import { event } from '../../src/server/handlers/event';
import { measure, measureMemo } from '../../src/server/handlers/measure';
import { memoryDb } from '../../src/server/memory-db';
import { loadSeedContent } from '../helpers/content';

const db = () => memoryDb(loadSeedContent());
const depsOf = (d: ReturnType<typeof db>) => ({ db: d, ai: null, env: {}, now: () => new Date('2027-04-01T10:00:00Z') }) as never;
const post = (name: unknown) => new Request('http://x/api/event', { method: 'POST', body: JSON.stringify({ name }) });
const read = async (d: ReturnType<typeof db>) => (await measure(new Request('http://x/api/measure'), depsOf(d))).json();
beforeEach(() => measureMemo.clear());

it('counts answers given together once each, and ignores what is unknown or too long', async () => {
  const d = db();
  await event(post(['bilan', 'b_job', 'b_job', 'nope', 3]), depsOf(d));
  expect(d.inspectMetrics()).toEqual({ bilan: 1, b_job: 1 });
  await event(post(Array(9).fill('start')), depsOf(d));
  expect(d.inspectMetrics()).toEqual({ bilan: 1, b_job: 1 });
});

it('gives only the number of answers under 30, then every total, bad ones included', async () => {
  const d = db();
  for (let i = 0; i < 29; i++) for (const n of ['before_two', 'after_four', 'clear_up']) await d.metricHit(n);
  expect(await read(d)).toEqual({ min: 30, clarity: { n: 29 }, discovery: { n: 0 }, ninety: { n: 0 } });
  measureMemo.clear();
  for (const n of ['before_five', 'after_one', 'clear_down']) await d.metricHit(n);
  for (let i = 0; i < 30; i++) for (const n of ['bilan', 'b_none', 'b_search', 'b_out']) await d.metricHit(n);
  const r = (await read(d)) as { clarity: object; ninety: object };
  expect(r.clarity).toEqual({ n: 30, up: 29, same: 0, down: 1, before: 2.1, after: 3.9 });
  expect(r.ninety).toMatchObject({ n: 30, none: 30, search: 30, out: 30, in: 0, job: 0 });
});
