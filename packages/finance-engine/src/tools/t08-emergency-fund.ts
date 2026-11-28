/**
 * Tool 8 — How big should my emergency fund be?
 *
 * The reserve is tested against named stress scenarios rather than a one-size "6 months". For each candidate reserve
 * (0–24 months of covered expenses, extendable), each scenario is played month by month:
 *   need = covered monthly spending (+ one-off bills when they fall due, − insurance reimbursements when they arrive)
 *          − income still received (other earners, severance, reliable support);
 *   draw order (reserve hierarchy): emergency cash → accessible investments (after market drop, exit haircut, and only
 *   once their access delay has passed) → reliable approved credit (if usable in that scenario) → unmet.
 * Locked assets (EPF/PPF, property, retirement) are never drawn. The same rupee is never spent twice.
 * Opportunity cost of holding cash = reserve × (alternative after-tax return − cash after-tax return) per year.
 * If the user gives annual probabilities for scenarios, an expected yearly cost is computed; otherwise options are
 * compared by which scenarios they survive (no invented probabilities).
 */
import { Validator, validateProbabilities } from "../core/validate";
import { envelope, type Assumption, type ResultEnvelope } from "../core/meta";
import { formatINR, formatINRCompact, formatPct } from "../core/money";

export interface Earner { id: string; label: string; takeHome: number }
export interface ExpenseLine { id: string; label: string; monthly: number }
export interface AnnualBill { id: string; label: string; annual: number }

export interface Scenario {
  id: string;
  label: string;
  /** Months without income for each earner id (0 = keeps earning). */
  lossMonths: Record<string, number>;
  severanceMonths: number;      // months of salary still paid after loss (primary earner)
  supportMonthly: number;       // reliable outside support during loss
  oneOffBill: number;           // gross unexpected bill in month 1
  insuranceCovers: number;      // amount insurer pays (after deductible, caps, exclusions)
  insuranceDelayMonths: number; // months until reimbursement
  marketDrop: number;           // fall in accessible investments at the start
  creditUsable: boolean;
  mustSurvive: boolean;
  annualProbability: number | null; // null = unknown
}

export interface EFInput {
  expenses: ExpenseLine[];
  annualBills: AnnualBill[];
  coverScope: "essentials" | "essentials+commitments";
  commitmentsMonthly: number;
  earners: Earner[];
  currentLiquid: number;        // cash/liquid funds available today for emergencies
  investments: number;          // accessible investments (not earmarked)
  investmentHaircut: number;    // exit load + tax + spread on emergency sale
  investmentDelayMonths: number;
  lockedAssets: number;         // shown, never used
  creditLimit: number;
  creditRate: number;
  creditReliable: boolean;
  cashReturn: number;           // after tax
  altReturn: number;            // after tax
  minMonths: number;
  shortfallTolerance: number;   // rupees of unmet need you could tolerate
  monthlySaving: number;        // to build any gap
  maxMonths: number;            // grid upper bound (default 24)
  scenarios: Scenario[];
}

export interface ScenarioOutcome { id: string; totalNeed: number; cashUsed: number; unmet: number; survived: boolean; cashLastsMonths: number; forcedSale: number; forcedSaleLoss: number; creditUsed: number; creditCost: number; firstUnmetMonth: number | null }
export interface BufferRow { months: number; rupees: number; opportunityCost: number; outcomes: ScenarioOutcome[]; survivedCount: number; worstUnmet: number; expectedCost: number | null; meetsConstraints: boolean }
export interface EFOption { key: "lean" | "balanced" | "high"; label: string; row: BufferRow | null; reason: string }

export interface EFResult {
  monthlyCovered: number;
  sinking: { label: string; monthly: number }[];
  rows: BufferRow[];
  options: EFOption[];
  survivalCurve: { months: number; survivableMonths: number }[];
  gap: number;
  monthsToBuild: number | null;
  probabilityMode: boolean;
  rupeeMode: boolean;
}

export const T08_DEMO: EFInput = {
  expenses: [
    { id: "rent", label: "Rent / EMI", monthly: 25_000 }, { id: "food", label: "Groceries & household", monthly: 15_000 },
    { id: "util", label: "Utilities, phone, transport", monthly: 8_000 }, { id: "school", label: "School & childcare", monthly: 10_000 },
    { id: "health", label: "Medicines & insurance premiums", monthly: 7_000 },
  ],
  annualBills: [{ id: "ins", label: "Annual insurance renewal", annual: 36_000 }],
  coverScope: "essentials", commitmentsMonthly: 0,
  earners: [{ id: "a", label: "Earner 1", takeHome: 1_10_000 }, { id: "b", label: "Earner 2", takeHome: 60_000 }],
  currentLiquid: 2_00_000, investments: 3_00_000, investmentHaircut: 0.03, investmentDelayMonths: 1, lockedAssets: 8_00_000,
  creditLimit: 2_00_000, creditRate: 0.36, creditReliable: false,
  cashReturn: 0.05, altReturn: 0.09, minMonths: 3, shortfallTolerance: 0, monthlySaving: 20_000, maxMonths: 24,
  scenarios: [
    { id: "job", label: "Earner 1 out of work for 6 months", lossMonths: { a: 6 }, severanceMonths: 1, supportMonthly: 0, oneOffBill: 0, insuranceCovers: 0, insuranceDelayMonths: 0, marketDrop: 0, creditUsable: true, mustSurvive: true, annualProbability: null },
    { id: "med", label: "Large medical bill, partly insured", lossMonths: {}, severanceMonths: 0, supportMonthly: 0, oneOffBill: 4_00_000, insuranceCovers: 2_50_000, insuranceDelayMonths: 2, marketDrop: 0, creditUsable: true, mustSurvive: true, annualProbability: null },
    { id: "both", label: "Both earners lose income for 4 months", lossMonths: { a: 4, b: 4 }, severanceMonths: 0, supportMonthly: 0, oneOffBill: 0, insuranceCovers: 0, insuranceDelayMonths: 0, marketDrop: 0.2, creditUsable: false, mustSurvive: false, annualProbability: null },
    { id: "combo", label: "9-month job loss + market fall + bill, no credit", lossMonths: { a: 9 }, severanceMonths: 0, supportMonthly: 0, oneOffBill: 1_50_000, insuranceCovers: 0, insuranceDelayMonths: 0, marketDrop: 0.25, creditUsable: false, mustSurvive: false, annualProbability: null },
  ],
};

export function validateT08(i: EFInput) {
  const v = new Validator();
  for (const e of i.expenses) v.num(`exp.${e.id}`, e.monthly, { label: e.label, min: 0 });
  for (const e of i.earners) v.num(`earn.${e.id}`, e.takeHome, { label: e.label, min: 0 });
  v.num("currentLiquid", i.currentLiquid, { label: "Current liquid savings", min: 0 });
  v.num("investments", i.investments, { label: "Accessible investments", min: 0 });
  v.num("investmentHaircut", i.investmentHaircut, { label: "Sale haircut", min: 0, max: 0.9 });
  v.num("cashReturn", i.cashReturn, { label: "Cash return", min: -0.1, max: 0.2 });
  v.num("altReturn", i.altReturn, { label: "Alternative return", min: -0.5, max: 0.3 });
  v.num("minMonths", i.minMonths, { label: "Minimum months", min: 0, max: 60 });
  v.num("maxMonths", i.maxMonths, { label: "Largest reserve to test", min: 6, max: 60 });
  v.check(i.scenarios.length > 0, "scenarios", "Add at least one stress scenario.");
  for (const s of i.scenarios) {
    v.check(s.marketDrop >= 0 && s.marketDrop < 1, `sc.${s.id}`, `"${s.label}": market fall must be 0–99%.`);
    v.check(s.insuranceCovers <= s.oneOffBill + 1e-6, `sc.${s.id}`, `"${s.label}": insurance can't pay more than the bill.`);
  }
  const probs = i.scenarios.map((s) => s.annualProbability).filter((p): p is number => p != null);
  if (probs.length) { const e = validateProbabilities(probs, false); if (e) v.check(false, "scenarios", e.replace("Mutually exclusive probabilities", "Scenario probabilities (treated as mutually exclusive per year)")); }
  return v;
}

function playScenario(i: EFInput, s: Scenario, reserve: number, covered: number): ScenarioOutcome {
  let cash = reserve;
  let inv = i.investments * (1 - s.marketDrop);
  const baseInvValue = i.investments;
  let credit = s.creditUsable && i.creditReliable ? i.creditLimit : 0;
  let totalNeed = 0, cashUsed = 0;
  let unmet = 0, forced = 0, forcedLoss = 0, creditUsed = 0, firstUnmet: number | null = null, cashLasts = -1;
  const longest = Math.max(1, ...Object.values(s.lossMonths), s.insuranceDelayMonths);
  const T = longest + 1; // play through the shock plus one month
  for (let m = 1; m <= T; m++) {
    let income = 0;
    for (const e of i.earners) {
      const lost = (s.lossMonths[e.id] ?? 0) >= m;
      if (!lost) income += e.takeHome;
      else if (e.id === i.earners[0]?.id && m <= s.severanceMonths) income += e.takeHome;
    }
    if (Object.values(s.lossMonths).some((x) => x >= m)) income += s.supportMonthly;
    let need = covered - income;
    if (m === 1) need += s.oneOffBill;
    if (s.insuranceCovers > 0 && m === Math.max(1, s.insuranceDelayMonths + (s.insuranceDelayMonths === 0 ? 0 : 1))) need -= s.insuranceCovers;
    if (need <= 0) { cash += -need; continue; } // surplus months refill cash (no double spending)
    totalNeed += need;
    const a = Math.min(cash, need); cash -= a; need -= a; cashUsed += a;
    if (cash <= 1e-6 && cashLasts < 0) cashLasts = m - (need > 0 ? 1 : 0);
    if (need > 0 && m > i.investmentDelayMonths && inv > 0) {
      const perRupee = 1 - i.investmentHaircut;
      const gross = Math.min(inv, need / perRupee);
      inv -= gross; need -= gross * perRupee; forced += gross;
      forcedLoss += gross * i.investmentHaircut + (baseInvValue > 0 ? gross * (s.marketDrop / (1 - s.marketDrop)) : 0);
    }
    if (need > 0 && credit > 0) { const c = Math.min(credit, need); credit -= c; need -= c; creditUsed += c; }
    if (need > 1) { unmet += need; if (firstUnmet == null) firstUnmet = m; }
  }
  if (cashLasts < 0) cashLasts = T;
  const creditCost = creditUsed * i.creditRate * 0.5; // illustrative: carried ~6 months on average
  return { id: s.id, totalNeed, cashUsed, unmet, survived: unmet <= i.shortfallTolerance + 1, cashLastsMonths: cashLasts, forcedSale: forced, forcedSaleLoss: forcedLoss, creditUsed, creditCost, firstUnmetMonth: firstUnmet };
}

export function runT08(i: EFInput): ResultEnvelope<EFResult> {
  const v = validateT08(i);
  const assumptions = describeT08(i);
  const limitations = [
    "Scenarios and any probabilities are yours; no unemployment odds are inferred from your job.",
    "Insurance is treated as paying only the amount you enter, after the delay you enter — not every bill is covered.",
    "Credit-card limits and loans against property are not treated as guaranteed cash unless you mark them reliable.",
    "Opportunity cost is a simple yearly approximation (reserve × return gap), not a compounding forecast.",
  ];
  if (!v.ok) return envelope<EFResult>("emergency-fund", { ok: false, issues: v.issues, result: null, assumptions, warnings: [], limitations });
  const essentials = i.expenses.reduce((a, e) => a + e.monthly, 0) + i.annualBills.reduce((a, b) => a + b.annual, 0) / 12;
  const covered = essentials + (i.coverScope === "essentials+commitments" ? i.commitmentsMonthly : 0);
  const rupeeMode = covered <= 0;
  const spread = i.altReturn - i.cashReturn;
  const probabilityMode = i.scenarios.every((s) => s.annualProbability != null);
  const grid: { months: number; rupees: number }[] = [];
  if (!rupeeMode) for (let mo = 0; mo <= i.maxMonths; mo++) grid.push({ months: mo, rupees: mo * covered });
  else { const maxBill = Math.max(1, ...i.scenarios.map((s) => s.oneOffBill - s.insuranceCovers)); for (let k = 0; k <= 20; k++) grid.push({ months: 0, rupees: (maxBill * k) / 10 }); }
  const rows: BufferRow[] = grid.map((g) => {
    const outcomes = i.scenarios.map((s) => playScenario(i, s, g.rupees, covered));
    const opportunityCost = g.rupees * spread;
    const expectedCost = probabilityMode
      ? opportunityCost + i.scenarios.reduce((acc, s, k) => acc + (s.annualProbability ?? 0) * (outcomes[k].forcedSaleLoss + outcomes[k].creditCost + outcomes[k].unmet * i.creditRate), 0)
      : null;
    const mustOk = i.scenarios.every((s, k) => !s.mustSurvive || outcomes[k].survived);
    return { months: g.months, rupees: g.rupees, opportunityCost, outcomes, survivedCount: outcomes.filter((o) => o.survived).length, worstUnmet: Math.max(0, ...outcomes.map((o) => o.unmet)), expectedCost, meetsConstraints: mustOk && (rupeeMode || g.months >= i.minMonths) };
  });
  const first = (pred: (r: BufferRow) => boolean) => rows.find(pred) ?? null;
  const primary = i.scenarios[0];
  const lean = first((r) => (rupeeMode || r.months >= i.minMonths) && r.outcomes[0].survived);
  let balanced: BufferRow | null;
  if (probabilityMode) {
    const pool = rows.filter((r) => r.meetsConstraints);
    balanced = pool.length ? [...pool].sort((a, b) => a.expectedCost! - b.expectedCost! || a.rupees - b.rupees)[0] : null;
  } else balanced = first((r) => r.meetsConstraints);
  const high = first((r) => (rupeeMode || r.months >= i.minMonths) && r.outcomes.every((o) => o.survived));
  const options: EFOption[] = [
    { key: "lean", label: "Lean reserve", row: lean, reason: lean ? `Smallest reserve (≥ your ${i.minMonths}-month minimum) that gets through "${primary?.label}".` : `No reserve up to ${i.maxMonths} months gets through "${primary?.label}".` },
    { key: "balanced", label: "Balanced", row: balanced, reason: balanced ? (probabilityMode ? "Lowest expected yearly cost among reserves that survive every scenario you marked 'must survive'." : "Smallest reserve that survives every scenario you marked 'must survive'.") : "No reserve in the tested range survives all 'must survive' scenarios." },
    { key: "high", label: "High resilience", row: high, reason: high ? "Smallest reserve that survives every scenario, including the severe ones." : `Even ${i.maxMonths} months doesn't survive every scenario — see the gaps below.` },
  ];
  // survival curve: months of zero income (all earners) survivable for each reserve, using reserve hierarchy without market drop
  const survivalCurve = rows.filter((_, k) => k % (rupeeMode ? 2 : 1) === 0).map((r) => {
    const accessible = r.rupees + i.investments * (1 - i.investmentHaircut) + (i.creditReliable ? i.creditLimit : 0);
    return { months: r.months, survivableMonths: covered > 0 ? accessible / covered : Infinity };
  });
  const target = balanced ?? high ?? lean;
  const gap = target ? Math.max(0, target.rupees - i.currentLiquid) : 0;
  const monthsToBuild = gap > 0 && i.monthlySaving > 0 ? Math.ceil(gap / i.monthlySaving) : gap > 0 ? null : 0;
  const warnings: string[] = v.issues.filter((x) => x.level === "warning").map((x) => x.message);
  if (spread < 0) warnings.push("Your cash return is higher than the alternative, so holding a larger reserve costs nothing in this comparison.");
  if (rupeeMode) warnings.push("No regular expenses were entered, so reserves are sized in rupees against your one-off bills rather than in months.");
  if (!i.creditReliable && i.creditLimit > 0) warnings.push("Your credit line is marked unreliable, so it is not counted as emergency cash.");
  return envelope("emergency-fund", {
    ok: true, issues: v.issues, assumptions, warnings, limitations,
    result: { monthlyCovered: covered, sinking: i.annualBills.map((b) => ({ label: b.label, monthly: b.annual / 12 })), rows, options, survivalCurve, gap, monthsToBuild, probabilityMode, rupeeMode },
  });
}

export function describeT08(i: EFInput): Assumption[] {
  return [
    { key: "cover", label: "Reserve covers", value: i.coverScope === "essentials" ? "Essential spending incl. rent/EMIs and annual bills spread monthly" : `Essentials plus ${formatINR(i.commitmentsMonthly)}/mo of commitments`, source: "Your choice" },
    { key: "tiers", label: "Order money is used in", value: `Emergency cash → investments (after ${formatPct(i.investmentHaircut)} haircut, ${i.investmentDelayMonths}-month delay) → ${i.creditReliable ? `credit up to ${formatINR(i.creditLimit)} at ${formatPct(i.creditRate)}` : "no credit (marked unreliable)"} → unmet`, source: "Reserve hierarchy" },
    { key: "locked", label: "Locked assets", value: `${formatINR(i.lockedAssets)} — never counted as emergency money`, source: "Your input" },
    { key: "opp", label: "Cost of holding cash", value: `${formatPct(i.altReturn)} alternative vs ${formatPct(i.cashReturn)} on cash, both after tax`, source: "Illustrative assumption" },
    { key: "min", label: "Your minimum", value: `${i.minMonths} months; tolerable unmet need ${formatINR(i.shortfallTolerance)}`, source: "Your choice" },
  ];
}
