export type StatValue = number | '<5' | 'hidden';
export interface Suppressed {
  total: number | '<5';
  buckets: Record<string, StatValue>;
}

/**
 * Small-cell suppression for community stats.
 * Primary: any bucket with n < min becomes '<5'.
 * Secondary: if the suppressed buckets sum to fewer than min (but > 0), a lone small bucket could be
 * recovered as total - visible, so the smallest visible bucket (ties: alphabetical) is hidden too.
 * It has n >= min, so the hidden group sums to >= min and no single value is recoverable.
 */
export function suppress(rows: { bucket: string; n: number }[], min = 5): Suppressed {
  const sum = rows.reduce((s, r) => s + r.n, 0);
  const buckets: Record<string, StatValue> = {};
  let suppressedSum = 0;
  const visible: { bucket: string; n: number }[] = [];
  for (const r of rows) {
    if (r.n < min) {
      buckets[r.bucket] = '<5';
      suppressedSum += r.n;
    } else {
      buckets[r.bucket] = r.n;
      visible.push(r);
    }
  }
  if (suppressedSum > 0 && suppressedSum < min && visible.length > 0) {
    visible.sort((a, b) => a.n - b.n || (a.bucket < b.bucket ? -1 : a.bucket > b.bucket ? 1 : 0));
    buckets[visible[0].bucket] = 'hidden';
  }
  return { total: sum < min ? '<5' : sum, buckets };
}
