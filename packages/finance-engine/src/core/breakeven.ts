/**
 * Break-even search. Samples f on a grid over [lo, hi], finds every sign change, refines each by bisection.
 * Handles non-monotonic functions honestly: returns all crossings found within the tested bounds,
 * or none. Never extrapolates outside bounds.
 */
export interface CrossingResult {
  status: "none" | "unique" | "multiple" | "always-positive" | "always-negative";
  crossings: number[];
  lo: number;
  hi: number;
  /** Sign of f at lo (useful for wording: "below X option A wins"). */
  signAtLo: number;
}

export function findCrossings(f: (x: number) => number, lo: number, hi: number, steps = 60, tol = 1e-7): CrossingResult {
  if (!(hi > lo)) throw new RangeError("hi must exceed lo");
  const xs: number[] = [], ys: number[] = [];
  for (let k = 0; k <= steps; k++) {
    const x = lo + ((hi - lo) * k) / steps;
    xs.push(x); ys.push(f(x));
  }
  const crossings: number[] = [];
  for (let k = 0; k < steps; k++) {
    const y0 = ys[k], y1 = ys[k + 1];
    if (!Number.isFinite(y0) || !Number.isFinite(y1)) continue;
    if (y0 === 0) { if (!crossings.length || Math.abs(crossings[crossings.length - 1] - xs[k]) > tol) crossings.push(xs[k]); continue; }
    if (y0 * y1 < 0) {
      let a = xs[k], b = xs[k + 1], fa = y0;
      for (let it = 0; it < 80 && b - a > tol; it++) {
        const mid = (a + b) / 2;
        const fm = f(mid);
        if (fm === 0) { a = b = mid; break; }
        if (fa * fm < 0) b = mid; else { a = mid; fa = fm; }
      }
      crossings.push((a + b) / 2);
    }
  }
  if (ys[steps] === 0 && (!crossings.length || Math.abs(crossings[crossings.length - 1] - xs[steps]) > tol)) crossings.push(xs[steps]);
  const finite = ys.filter(Number.isFinite);
  let status: CrossingResult["status"];
  if (crossings.length === 0) status = finite.every((y) => y > 0) ? "always-positive" : finite.every((y) => y < 0) ? "always-negative" : "none";
  else status = crossings.length === 1 ? "unique" : "multiple";
  return { status, crossings, lo, hi, signAtLo: Math.sign(ys[0]) };
}
