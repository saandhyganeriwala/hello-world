import { findCrossings } from "./breakeven";

/** NPV of monthly cash flows (index 0 = now) at an ANNUAL effective rate. */
export function npvMonthly(flows: number[], annualRate: number): number {
  const m = Math.pow(1 + annualRate, 1 / 12);
  let s = 0, d = 1;
  for (let k = 0; k < flows.length; k++) { s += flows[k] / d; d *= m; }
  return s;
}

/**
 * Money-weighted IRR (annual effective) of monthly flows. Reports all roots found in [-0.99, 1.0];
 * returns status "multiple" or "none" honestly rather than picking one.
 */
export function irrMonthly(flows: number[]): { status: "unique" | "multiple" | "none"; irr: number | null; roots: number[] } {
  const hasPos = flows.some((f) => f > 0), hasNeg = flows.some((f) => f < 0);
  if (!hasPos || !hasNeg) return { status: "none", irr: null, roots: [] };
  const res = findCrossings((r) => npvMonthly(flows, r), -0.95, 1.0, 400, 1e-9);
  if (res.crossings.length === 0) return { status: "none", irr: null, roots: [] };
  if (res.crossings.length > 1) return { status: "multiple", irr: null, roots: res.crossings };
  return { status: "unique", irr: res.crossings[0], roots: res.crossings };
}
