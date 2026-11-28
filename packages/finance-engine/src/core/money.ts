/**
 * Rupee formatting and parsing (Indian numbering: lakh = 1,00,000; crore = 1,00,00,000).
 * Pure functions, no DOM. Used by both UI and exports.
 */

export const LAKH = 1_00_000;
export const CRORE = 1_00_00_000;

const groupFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const groupFmt2 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function sign(n: number): string {
  return n < 0 ? "−" : ""; // true minus sign for legibility
}

/** Exact rupee amount with Indian grouping, e.g. ₹12,50,000. */
export function formatINR(n: number, opts: { paise?: boolean } = {}): string {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  const body = opts.paise ? groupFmt2.format(abs) : groupFmt.format(Math.round(abs));
  if (!opts.paise && Math.round(abs) === 0) return "₹0";
  return `${sign(n)}₹${body}`;
}

/** Compact lakh/crore display, e.g. ₹12.5 L, ₹1.25 Cr. Below ₹1 lakh shows exact grouping. */
export function formatINRCompact(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  const trim = (x: number) => {
    const s = x.toFixed(digits);
    return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
  };
  if (abs >= CRORE) return `${sign(n)}₹${trim(abs / CRORE)} Cr`;
  if (abs >= LAKH) return `${sign(n)}₹${trim(abs / LAKH)} L`;
  return formatINR(n);
}

/** Spoken/accessible long form, e.g. "1.25 crore rupees". */
export function formatINRWords(n: number): string {
  if (!Number.isFinite(n)) return "not available";
  const abs = Math.abs(n);
  const neg = n < 0 ? "minus " : "";
  if (abs >= CRORE) return `${neg}${+(abs / CRORE).toFixed(2)} crore rupees`;
  if (abs >= LAKH) return `${neg}${+(abs / LAKH).toFixed(2)} lakh rupees`;
  return `${neg}${groupFmt.format(Math.round(abs))} rupees`;
}

/**
 * Parse user currency input. Accepts:
 *  "1250000", "12,50,000", "₹12,50,000", "12.5L", "12.5 lakh", "12.5 lac", "1.2cr", "1.2 crore", "50k", "50 thousand".
 * Returns null for empty/unparseable input (distinguishes "unknown" from 0).
 */
export function parseINR(input: string): number | null {
  if (input == null) return null;
  let s = String(input).trim().toLowerCase();
  if (s === "") return null;
  s = s.replace(/[₹,\s]/g, "").replace(/^rs\.?/, "").replace(/−/g, "-");
  const m = s.match(/^(-?\d*\.?\d+)(k|thousand|l|lakh|lakhs|lac|lacs|cr|crore|crores)?$/);
  if (!m) return null;
  const base = parseFloat(m[1]);
  if (!Number.isFinite(base)) return null;
  const unit = m[2];
  let mult = 1;
  if (unit === "k" || unit === "thousand") mult = 1_000;
  else if (unit && unit.startsWith("l")) mult = LAKH;
  else if (unit && unit.startsWith("c")) mult = CRORE;
  return Math.round(base * mult * 100) / 100;
}

/** Percent display: 0.085 -> "8.5%". */
export function formatPct(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return "—";
  const v = x * 100;
  let s = Math.abs(v).toFixed(digits);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, ""); // strip only fractional zeros (100 stays 100)
  return `${v < 0 && s !== "0" ? "−" : ""}${s}%`;
}

export const toPaise = (rupees: number): number => Math.round(rupees * 100);
export const fromPaise = (paise: number): number => paise / 100;
/** Round to nearest paisa (half away from zero via Math.round on scaled value). */
export const roundPaise = (rupees: number): number => Math.round(rupees * 100) / 100;

export function formatMonths(m: number): string {
  if (!Number.isFinite(m)) return "—";
  const r = Math.round(m);
  const y = Math.floor(r / 12);
  const mo = r % 12;
  if (y === 0) return `${mo} mo`;
  if (mo === 0) return `${y} yr`;
  return `${y} yr ${mo} mo`;
}
