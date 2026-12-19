import type { Content } from '../engine/types';
import type { Deps } from './handlers/deps';

/**
 * Module-level (per Worker isolate) memo with a TTL. Pages Functions responses are not stored by the edge
 * cache, so this is what keeps repeated content and stats reads off the database. Time comes from
 * deps.now() so tests control expiry. Only successful values are kept; failures are retried next call.
 */
export class TtlMemo<T> {
  private readonly entries = new Map<string, { value: T; expires: number }>();

  constructor(private readonly ttlMs: number) {}

  async get(key: string, now: Date, load: () => Promise<T>, keep: (v: T) => boolean = () => true): Promise<T> {
    const t = now.getTime();
    const hit = this.entries.get(key);
    if (hit && hit.expires > t) return hit.value;
    const value = await load();
    if (keep(value)) this.entries.set(key, { value, expires: t + this.ttlMs });
    else this.entries.delete(key);
    return value;
  }

  clear(): void {
    this.entries.clear();
  }
}

export const CONTENT_TTL_MS = 10 * 60 * 1000;
export const STATS_TTL_MS = 900 * 1000; // matches the stats Cache-Control max-age

const contentMemo = new TtlMemo<Content | null>(CONTENT_TTL_MS);
export const statsMemo = new TtlMemo<unknown>(STATS_TTL_MS);

/**
 * deps.db.loadContent through the isolate memo, keyed by quiz id (content is language-independent: labels
 * are resolved per request). A missing quiz (null) is not memoized.
 */
export function loadContentCached(deps: Deps, quizId: string): Promise<Content | null> {
  return contentMemo.get(quizId, deps.now(), () => deps.db.loadContent(quizId), (c) => c !== null);
}

/** Test hook: forget every memoized value. */
export function resetMemos(): void {
  contentMemo.clear();
  statsMemo.clear();
}
