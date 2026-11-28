/**
 * Seeded deterministic PRNG (mulberry32) + samplers. Same seed => same sequence on every platform.
 * Used for common-random-numbers simulation: all compared strategies consume the same shock matrix.
 */
export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Derive an independent stream seed (e.g. validation seed) deterministically. */
export function deriveSeed(seed: number, stream: number): number {
  let h = (seed ^ Math.imul(stream + 0x9e3779b9, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

export function normalSampler(rng: Rng): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u = 0, v = 0;
    while (u <= Number.EPSILON) u = rng();
    v = rng();
    const mag = Math.sqrt(-2 * Math.log(u));
    spare = mag * Math.sin(2 * Math.PI * v);
    return mag * Math.cos(2 * Math.PI * v);
  };
}

/** Triangular(low, mode, high) — documented choice when the user supplies only a range. */
export function triangular(rng: Rng, low: number, mode: number, high: number): number {
  if (!(low <= mode && mode <= high)) throw new RangeError("triangular requires low <= mode <= high");
  if (high === low) return low;
  const u = rng();
  const c = (mode - low) / (high - low);
  return u < c ? low + Math.sqrt(u * (high - low) * (mode - low)) : high - Math.sqrt((1 - u) * (high - low) * (high - mode));
}

/**
 * Shared shock matrix: runs × months × factors standard normals with a given correlation matrix
 * (Cholesky). Returned as Float64Array, index = (run*months + month)*factors + f.
 */
export interface ShockMatrix { runs: number; months: number; factors: number; data: Float64Array; seed: number }

export function cholesky(corr: number[][]): number[][] {
  const n = corr.length;
  const L = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = corr[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (s <= 1e-12) throw new RangeError("correlation matrix is not positive definite");
        L[i][j] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  }
  return L;
}

export function validateCorrelation(corr: number[][]): string | null {
  const n = corr.length;
  for (let i = 0; i < n; i++) {
    if (corr[i].length !== n) return "correlation matrix must be square";
    if (Math.abs(corr[i][i] - 1) > 1e-9) return "diagonal must be 1";
    for (let j = 0; j < n; j++) {
      if (Math.abs(corr[i][j] - corr[j][i]) > 1e-9) return "matrix must be symmetric";
      if (corr[i][j] < -1 || corr[i][j] > 1) return "correlations must be between -1 and 1";
    }
  }
  try { cholesky(corr); } catch { return "correlation matrix is not positive definite (inconsistent correlations)"; }
  return null;
}

export function shockMatrix(seed: number, runs: number, months: number, corr: number[][]): ShockMatrix {
  const factors = corr.length;
  const L = cholesky(corr);
  const norm = normalSampler(mulberry32(seed));
  const data = new Float64Array(runs * months * factors);
  const z = new Array<number>(factors);
  for (let r = 0; r < runs; r++) for (let m = 0; m < months; m++) {
    for (let f = 0; f < factors; f++) z[f] = norm();
    const base = (r * months + m) * factors;
    for (let i = 0; i < factors; i++) { let s = 0; for (let k = 0; k <= i; k++) s += L[i][k] * z[k]; data[base + i] = s; }
  }
  return { runs, months, factors, data, seed };
}
