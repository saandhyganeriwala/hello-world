/**
 * Reserve hierarchy (spec §3): cash/liquid → accessible investments (with tax/haircut/delay) → approved credit
 * (limit, rate) → unpaid obligations. Locked assets (EPF/PPF, property, business, retirement) never appear here
 * unless the user explicitly marks a realistic access delay and haircut.
 */
export type SourceKind = "cash" | "investment" | "credit";

export interface LiquiditySource {
  id: string;
  label: string;
  kind: SourceKind;
  available: number;     // rupees available now (credit: approved limit)
  haircut: number;       // fraction lost when converted (forced-sale discount, exit load, tax). credit: 0
  delayMonths: number;   // months after need before cash arrives
  annualRate?: number;   // credit cost (nominal annual)
  reliable?: boolean;    // credit approval reliability; unreliable credit is excluded by default
}

export interface DrawResult {
  draws: { id: string; gross: number; net: number }[];
  covered: number;
  unmet: number;
}

/**
 * Cover `need` (net rupees) from sources in order, respecting `monthsSinceNeed` against each source's delay.
 * Mutates `available` on the supplied sources so the same rupee is never spent twice.
 */
export function drawDown(need: number, sources: LiquiditySource[], monthsSinceNeed = Infinity, includeUnreliableCredit = false): DrawResult {
  const draws: DrawResult["draws"] = [];
  let remaining = Math.max(0, need);
  for (const s of sources) {
    if (remaining <= 1e-9) break;
    if (s.available <= 0) continue;
    if (s.delayMonths > monthsSinceNeed) continue;
    if (s.kind === "credit" && s.reliable === false && !includeUnreliableCredit) continue;
    const perRupee = 1 - s.haircut;
    if (perRupee <= 0) continue;
    const grossNeeded = remaining / perRupee;
    const gross = Math.min(grossNeeded, s.available);
    const net = gross * perRupee;
    s.available -= gross;
    remaining -= net;
    draws.push({ id: s.id, gross, net });
  }
  if (remaining < 1e-9) remaining = 0;
  return { draws, covered: Math.max(0, need) - remaining, unmet: remaining };
}
