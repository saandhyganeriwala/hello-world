import React from "react";
import { formatINR, formatINRCompact, formatMonths, formatPct } from "@fdl/finance-engine";

/** Compact ₹ lakh/crore display with the exact figure available on hover/long-press and to screen readers. */
export function Money({ v, exact = false }: { v: number | null | undefined; exact?: boolean }) {
  if (v == null || !Number.isFinite(v)) return <span>—</span>;
  if (exact) return <span className="fdl-num">{formatINR(v)}</span>;
  return <span className="fdl-num" title={formatINR(v)}>{formatINRCompact(v)}</span>;
}
export const pct = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? "—" : formatPct(x, d));
export const months = (m: number | null | undefined) => (m == null ? "Not within horizon" : formatMonths(m));
export const yr = (m: number) => `Yr ${Math.round(m / 12)}`;
