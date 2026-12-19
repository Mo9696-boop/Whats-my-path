export interface Suppressed {
  total: number | '<5';
  buckets: Record<string, number>;
}

/** Nearest multiple of `step`, ties (remainder >= ceil(step/2)) rounding up: 5-7 -> 5, 8-12 -> 10. */
const roundTo = (n: number, step: number) => (n % step >= Math.ceil(step / 2) ? n - (n % step) + step : n - (n % step));

/**
 * Re-identification-safe counts. Buckets with n < min are omitted entirely (no key, no label), and every
 * published number is rounded to a multiple of `min`, so neither differencing against the total nor
 * bounds from other dimensions can pin an omitted bucket to one value. Output numbers are all >= min.
 */
export function suppress(rows: { bucket: string; n: number }[], min = 5): Suppressed {
  const buckets: Record<string, number> = {};
  let sum = 0;
  for (const r of rows) {
    sum += r.n;
    if (r.n >= min) buckets[r.bucket] = roundTo(r.n, min);
  }
  return { total: sum < min ? (`<${min}` as '<5') : roundTo(sum, min), buckets };
}
