/** Percentile with linear interpolation between order statistics (Hyndman–Fan type 7). p in [0,1]. */
export function percentile(values: ArrayLike<number>, p: number): number {
  const n = values.length;
  if (n === 0) return NaN;
  const a = Array.from(values).sort((x, y) => x - y);
  if (n === 1) return a[0];
  const h = (n - 1) * Math.min(1, Math.max(0, p));
  const lo = Math.floor(h), hi = Math.ceil(h);
  return a[lo] + (h - lo) * (a[hi] - a[lo]);
}

export function mean(values: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < values.length; i++) s += values[i];
  return values.length ? s / values.length : NaN;
}

export interface Band { p10: number; p50: number; p90: number }
export function band(values: ArrayLike<number>): Band {
  return { p10: percentile(values, 0.1), p50: percentile(values, 0.5), p90: percentile(values, 0.9) };
}

/** Count of paths satisfying predicate — reported as "X of N simulated paths", never as a probability claim. */
export function countWhere(n: number, pred: (i: number) => boolean): number {
  let c = 0;
  for (let i = 0; i < n; i++) if (pred(i)) c++;
  return c;
}

/**
 * Convergence check: compares the P50 of the first half vs full sample. Returns relative difference.
 * Used to warn when the sample is visibly unstable; not a statistical accuracy guarantee.
 */
export function convergence(values: ArrayLike<number>): number {
  const n = values.length;
  if (n < 20) return Infinity;
  const half = Array.from(values).slice(0, Math.floor(n / 2));
  const a = percentile(half, 0.5), b = percentile(values, 0.5);
  const scale = Math.max(1, Math.abs(b));
  return Math.abs(a - b) / scale;
}
