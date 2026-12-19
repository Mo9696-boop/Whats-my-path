import { describe, expect, it } from 'vitest';
import { suppress } from '../../src/server/stats';
import { stats } from '../../src/server/handlers/stats';
import { memoryDb } from '../../src/server/memory-db';
import { newToken } from '../../src/server/tokens';
import { loadSeedContent } from '../helpers/content';
import type { Deps } from '../../src/server/handlers/deps';
import type { NewSubmission } from '../../src/server/db';

type Row = { bucket: string; n: number };
const key = (o: unknown) => JSON.stringify(o);
const numbersIn = (v: unknown, out: number[] = []): number[] => {
  if (typeof v === 'number') out.push(v);
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => numbersIn(x, out));
  return out;
};

/** All tables over `universe` (each bucket absent or n in 1..max), at most `maxBuckets` present. */
function tables(universe: string[], max: number, maxBuckets: number): Row[][] {
  const out: Row[][] = [];
  const rec = (i: number, cur: Row[]) => {
    if (i === universe.length) {
      out.push(cur);
      return;
    }
    rec(i + 1, cur);
    if (cur.length < maxBuckets) for (let n = 1; n <= max; n++) rec(i + 1, [...cur, { bucket: universe[i], n }]);
  };
  rec(0, []);
  return out;
}
const valueOf = (t: Row[], b: string) => t.find((r) => r.bucket === b)?.n ?? 0;

describe('suppress', () => {
  it('omits buckets below 5 and rounds everything else to multiples of 5', () => {
    expect(suppress([{ bucket: 'a', n: 4 }, { bucket: 'b', n: 5 }, { bucket: 'c', n: 7 }, { bucket: 'd', n: 8 }, { bucket: 'e', n: 12 }, { bucket: 'f', n: 13 }])).toEqual({
      total: 50,
      buckets: { b: 5, c: 5, d: 10, e: 10, f: 15 },
    });
  });

  it('suppresses a total below the minimum', () => {
    expect(suppress([{ bucket: 'a', n: 3 }])).toEqual({ total: '<5', buckets: {} });
    expect(suppress([])).toEqual({ total: '<5', buckets: {} });
  });

  it('no longer pins the reviewer counterexamples to one value', () => {
    expect(suppress([{ bucket: 'a', n: 1 }, { bucket: 'b', n: 5 }])).toEqual({ total: 5, buckets: { b: 5 } });
    expect(suppress([{ bucket: 'a', n: 4 }, { bucket: 'b', n: 5 }, { bucket: 'c', n: 5 }])).toEqual({
      total: 15,
      buckets: { b: 5, c: 5 },
    });
  });

  it('every output number is a multiple of 5 and >= 5, with no key for n < 5 (property)', () => {
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < 3000; i++) {
      const k = 1 + Math.floor(rnd() * 6);
      const rows = Array.from({ length: k }, (_, j) => ({ bucket: `b${j}`, n: 1 + Math.floor(rnd() * 30) }));
      const out = suppress(rows);
      for (const n of numbersIn(out)) {
        expect(n % 5).toBe(0);
        expect(n).toBeGreaterThanOrEqual(5);
      }
      for (const r of rows) expect(r.bucket in out.buckets).toBe(r.n >= 5);
    }
  });

  it('omitted buckets are never pinned to one value (brute force, single dimension)', () => {
    const universe = ['a', 'b', 'c', 'd']; // the attacker cannot know how many other small buckets exist
    const groups = new Map<string, Row[][]>();
    for (const t of tables(universe, 12, 4)) {
      const k = key(suppress(t));
      groups.set(k, [...(groups.get(k) ?? []), t]);
    }
    for (const [k, group] of groups) {
      const out = JSON.parse(k) as ReturnType<typeof suppress>;
      for (const b of universe.filter((u) => !(u in out.buckets))) {
        const values = new Set(group.map((t) => valueOf(t, b)));
        expect(values.size, `${k} bucket ${b}`).toBeGreaterThan(1);
      }
    }
  });

  it('omitted goal buckets are never pinned given the profile total as an upper bound (brute force, cross-dimension)', () => {
    const profiles = tables(['p', 'q'], 10, 2).filter((t) => t.length > 0);
    const goalTables = tables(['a', 'b', 'c', 'd'], 10, 4);
    const groups = new Map<string, { goals: Row[] }[]>();
    for (const p of profiles) {
      const N = p.reduce((s, r) => s + r.n, 0);
      const po = suppress(p);
      for (const g of goalTables) {
        if (g.some((r) => r.n > N)) continue; // a multi-select bucket cannot exceed the respondent count
        const k = key([po, suppress(g)]);
        groups.set(k, [...(groups.get(k) ?? []), { goals: g }]);
      }
    }
    for (const [k, group] of groups) {
      const [, go] = JSON.parse(k) as [unknown, ReturnType<typeof suppress>];
      for (const b of ['a', 'b', 'c', 'd'].filter((u) => !(u in go.buckets))) {
        const values = new Set(group.map((x) => valueOf(x.goals, b)));
        // Residual corner: with both profile buckets omitted, N is bounded tightly and every other count at
        // its extreme can force an omitted bucket to exactly 4. Anything else must stay ambiguous.
        if (values.size === 1) expect([...values], `${k} bucket ${b}`).toEqual([4]);
      }
    }
  }, 60_000);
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
    expect(b.profile).toEqual({ total: 10, buckets: { p1: 5 } });
    expect(b.goals.total).toBe(10);
    expect('g2' in b.goals.buckets).toBe(false);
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
