import { describe, expect, it } from 'vitest';
import { suppress } from '../../src/server/stats';
import { stats } from '../../src/server/handlers/stats';
import { memoryDb } from '../../src/server/memory-db';
import { newToken } from '../../src/server/tokens';
import { loadSeedContent } from '../helpers/content';
import type { Deps } from '../../src/server/handlers/deps';
import type { NewSubmission } from '../../src/server/db';

describe('suppress', () => {
  it('hides a lone small bucket and the smallest visible one so it cannot be differenced', () => {
    expect(suppress([{ bucket: 'a', n: 4 }, { bucket: 'b', n: 5 }])).toEqual({
      total: 9,
      buckets: { a: '<5', b: 'hidden' },
    });
  });

  it('suppresses a total below the minimum', () => {
    expect(suppress([{ bucket: 'a', n: 3 }])).toEqual({ total: '<5', buckets: { a: '<5' } });
  });

  it('adds no secondary hiding when the suppressed sum is already >= min', () => {
    expect(suppress([{ bucket: 'a', n: 3 }, { bucket: 'b', n: 3 }, { bucket: 'c', n: 10 }])).toEqual({
      total: 16,
      buckets: { a: '<5', b: '<5', c: 10 },
    });
  });

  it('adds no secondary hiding when nothing is suppressed', () => {
    expect(suppress([{ bucket: 'a', n: 5 }, { bucket: 'b', n: 7 }])).toEqual({ total: 12, buckets: { a: 5, b: 7 } });
  });

  it('hides the smallest visible bucket, ties broken alphabetically', () => {
    expect(suppress([{ bucket: 'z', n: 1 }, { bucket: 'y', n: 6 }, { bucket: 'x', n: 6 }, { bucket: 'w', n: 9 }])).toEqual({
      total: 22,
      buckets: { z: '<5', y: 6, x: 'hidden', w: 9 },
    });
  });

  it('handles empty input', () => {
    expect(suppress([])).toEqual({ total: '<5', buckets: {} });
  });

  it('never leaves exactly one non-numeric bucket beside a numeric total (property)', () => {
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < 3000; i++) {
      const k = 1 + Math.floor(rnd() * 6);
      const rows = Array.from({ length: k }, (_, j) => ({ bucket: `b${j}`, n: 1 + Math.floor(rnd() * 12) }));
      const out = suppress(rows);
      const hidden = Object.values(out.buckets).filter((v) => typeof v !== 'number');
      if (typeof out.total === 'number' && hidden.length > 0) {
        expect(hidden.length).toBeGreaterThanOrEqual(2);
        const visible = Object.values(out.buckets).reduce<number>((s, v) => s + (typeof v === 'number' ? v : 0), 0);
        expect(out.total - visible).toBeGreaterThanOrEqual(5);
      }
      for (const v of Object.values(out.buckets)) if (typeof v === 'number') expect(v).toBeGreaterThanOrEqual(5);
    }
  });
});

function seededDeps(): { deps: Deps } {
  const seed = loadSeedContent();
  const db = memoryDb(seed);
  return { deps: { db, ai: null, env: {} as Deps['env'], now: () => new Date() } };
}
async function addSubmissions(deps: Deps, n: number, over: { profile: string; field: string; goals: string[] }) {
  for (let i = 0; i < n; i++) {
    await deps.db.insertSubmission({
      public_token: newToken(),
      delete_token: newToken(),
      quiz_id: 'diagnostic',
      quiz_version: 1,
      answers: { field: over.field, goals: over.goals } as unknown as NewSubmission['answers'],
      free_text: null,
      profile_type: over.profile,
      career_scores: [],
      result_snapshot: {} as NewSubmission['result_snapshot'],
      lang: 'en',
    });
  }
}
const get = (q: string) => new Request(`http://x/api/stats${q}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const body = async (r: Response): Promise<any> => r.json();

function numbers(v: unknown, out: number[] = []): number[] {
  if (typeof v === 'number') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => numbers(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => numbers(x, out));
  return out;
}

describe('GET /api/stats', () => {
  it('returns thresholded counts, cached 900 s', async () => {
    const { deps } = seededDeps();
    await addSubmissions(deps, 6, { profile: 'p1', field: 'physics', goals: ['g1'] });
    await addSubmissions(deps, 2, { profile: 'p2', field: 'chem', goals: ['g1', 'g2'] });
    const res = await stats(get('?dims=profile,field,goals'), deps);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=900');
    const b = await body(res);
    expect(Object.keys(b).sort()).toEqual(['field', 'goals', 'profile']);
    expect(b.profile).toEqual({ total: 8, buckets: { p1: 'hidden', p2: '<5' } });
    expect(b.goals.total).toBe(10);
    expect(b.goals.buckets.g2).toBe('<5');
  });

  it('never exposes a number below 5 anywhere in the body', async () => {
    const { deps } = seededDeps();
    await addSubmissions(deps, 7, { profile: 'p1', field: 'physics', goals: ['g1'] });
    await addSubmissions(deps, 1, { profile: 'p2', field: 'chem', goals: ['g2'] });
    await addSubmissions(deps, 3, { profile: 'p3', field: 'bio', goals: ['g3'] });
    const b = await body(await stats(get('?dims=profile,field,goals,edu,cats'), deps));
    const nums = numbers(b);
    expect(nums.length).toBeGreaterThan(0);
    for (const n of nums) expect(n).toBeGreaterThanOrEqual(5);
  });

  it('de-duplicates dims', async () => {
    const { deps } = seededDeps();
    const b = await body(await stats(get('?dims=profile,profile'), deps));
    expect(Object.keys(b)).toEqual(['profile']);
  });

  it('rejects bad dims with an uncached 400 before touching the db', async () => {
    const { deps } = seededDeps();
    let calls = 0;
    deps.db.statsCounts = async () => {
      calls++;
      return [];
    };
    const bad = ['?dims=answers', '?dims=profile,nope', '?dims=', '', '?dims=,', '?dims=profile,,field', '?dims=__proto__',
      '?dims=profile,field,edu,satisfaction,location,goals,cats,profile,answers'];
    for (const q of bad) {
      const res = await stats(get(q), deps);
      expect(res.status, q).toBe(400);
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
    expect(calls).toBe(0);
  });

  it('accepts all seven dims', async () => {
    const { deps } = seededDeps();
    const res = await stats(get('?dims=profile,field,edu,satisfaction,location,goals,cats'), deps);
    expect(res.status).toBe(200);
    expect(Object.keys(await body(res))).toHaveLength(7);
  });

  it('turns db failures into a generic JSON 500', async () => {
    const { deps } = seededDeps();
    deps.db.statsCounts = async () => {
      throw new Error('secret detail');
    };
    const res = await stats(get('?dims=profile'), deps);
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(JSON.stringify(await body(res))).not.toContain('secret');
  });
});
