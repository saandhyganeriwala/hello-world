/**
 * Tool 3 — I received a lump sum. What are my options?
 *
 * From gross amount → minus tax/fees you estimate → minus a reserve for any uncertain liability → AVAILABLE.
 * Strategies fill buckets in different orders from the same available amount (no double earmarking; every rupee is
 * assigned exactly once or shown as unassigned):
 *   commitments (due ≤ 12 months, ring-fenced) · emergency-reserve gap · costly-debt payoff (incl. foreclosure fee) ·
 *   goal top-ups (amount needed today at the bucket's assumed return, net of money already earmarked) · long-term.
 * Category mixes (liquid / debt / equity / gold) are user-editable illustrations, never product recommendations.
 * Each strategy is evaluated deterministically and under three stress cases (25% equity fall, a medical bill,
 * goals two years earlier).
 */
import { amortize } from "../core/loan";
import { Validator } from "../core/validate";
import { envelope, type Assumption, type ResultEnvelope } from "../core/meta";
import { formatINR, formatINRCompact, formatPct } from "../core/money";
import { futureCost } from "../core/rates";
import { shockMatrix } from "../core/prng";
import { monthlyFromShock } from "../core/returns";
import { band, type Band } from "../core/stats";

export type Category = "liquid" | "debt" | "equity" | "gold";
export type Mix = Record<Category, number>; // fractions summing to 1

export interface Debt { id: string; label: string; balance: number; rate: number; monthlyPayment: number; foreclosureFee: number }
export interface Goal { id: string; label: string; amount: number; inTodaysRupees: boolean; inflation: number; years: number; earmarked: number; importance: "essential" | "important" | "nice"; minAcceptable: number }
export interface Commitment { id: string; label: string; amount: number; months: number }

export interface WindfallInput {
  amount: number;
  isGross: boolean;
  source: "bonus" | "inheritance" | "sale" | "gift" | "business-exit" | "other";
  taxEstimate: number;
  fees: number;
  liabilityReserve: number;
  existingLiquid: number;
  monthlyEssentials: number;
  reserveMonths: number;
  portfolio: Record<Category, number>;
  lockedAssets: number;
  debts: Debt[];
  goals: Goal[];
  commitments: Commitment[];
  returns: Record<Category, number>;     // after-tax annual, illustrative
  vol: Record<Category, number>;
  costlyDebtThreshold: number;           // debts above this rate are "costly"
  longTermMix: Mix;
  shortGoalMix: Mix;                     // goals ≤ 3 years
  longGoalMix: Mix;                      // goals > 3 years
  stageMonths: number;                   // 0 = deploy immediately
  medicalShock: number;
  custom: { commitments: number; reserve: number; debt: number; goals: number; longTerm: number } | null;
}

export type BucketKey = "commitments" | "reserve" | "debt" | "goals" | "longTerm";
export interface Allocation { commitments: number; reserve: number; debts: Record<string, number>; goals: Record<string, number>; longTerm: number; unassigned: number }

export interface StrategyEval {
  id: string; label: string; why: string;
  alloc: Allocation;
  totals: Record<BucketKey, number>;
  reserveMonthsAfter: number;
  interestSaved: number;
  monthlyPaymentsFreed: number;
  goalCoverage: { id: string; label: string; target: number; projected: number; coverage: number; essential: boolean }[];
  goalsFullyFunded: number;
  exposure: Record<Category, number>;     // after allocation, incl. existing portfolio
  maxConcentration: { category: Category; share: number };
  stress: { id: string; label: string; reserveMonths: number; goalShortfall: number; unmet: number }[];
}

export interface WindfallResult {
  gross: number; tax: number; fees: number; liabilityReserve: number; available: number;
  needs: { commitments: number; reserveGap: number; costlyDebt: number; goals: number };
  strategies: StrategyEval[];
  staging: { months: number; immediate: Band; staged: Band; runs: number; seed: number } | null;
}

const z: Mix = { liquid: 0, debt: 0, equity: 0, gold: 0 };

export const T03_DEMO: WindfallInput = {
  amount: 25_00_000, isGross: false, source: "bonus", taxEstimate: 0, fees: 0, liabilityReserve: 0,
  existingLiquid: 3_00_000, monthlyEssentials: 60_000, reserveMonths: 6,
  portfolio: { liquid: 0, debt: 2_00_000, equity: 6_00_000, gold: 1_00_000 }, lockedAssets: 7_00_000,
  debts: [{ id: "pl", label: "Personal loan", balance: 5_00_000, rate: 0.14, monthlyPayment: 17_000, foreclosureFee: 0.03 }],
  goals: [{ id: "edu", label: "Child's education", amount: 10_00_000, inTodaysRupees: true, inflation: 0.08, years: 3, earmarked: 0, importance: "essential", minAcceptable: 8_00_000 }],
  commitments: [],
  returns: { liquid: 0.05, debt: 0.065, equity: 0.10, gold: 0.07 },
  vol: { liquid: 0.01, debt: 0.04, equity: 0.18, gold: 0.15 },
  costlyDebtThreshold: 0.10,
  longTermMix: { liquid: 0, debt: 0.3, equity: 0.6, gold: 0.1 },
  shortGoalMix: { liquid: 0.5, debt: 0.5, equity: 0, gold: 0 },
  longGoalMix: { liquid: 0, debt: 0.3, equity: 0.7, gold: 0 },
  stageMonths: 0, medicalShock: 3_00_000, custom: null,
};

const mixReturn = (i: WindfallInput, m: Mix) => (Object.keys(m) as Category[]).reduce((a, k) => a + m[k] * i.returns[k], 0);
const goalMix = (i: WindfallInput, g: Goal) => (g.years <= 3 ? i.shortGoalMix : i.longGoalMix);
const goalTarget = (g: Goal) => (g.inTodaysRupees ? futureCost(g.amount, g.inflation, g.years) : g.amount);
const fv = (pv: number, r: number, years: number) => pv * Math.pow(1 + r, Math.max(0, years));
const pvNeed = (i: WindfallInput, g: Goal) => {
  const r = mixReturn(i, goalMix(i, g));
  const short = goalTarget(g) - fv(g.earmarked, r, g.years);
  return Math.max(0, short / Math.pow(1 + r, Math.max(0, g.years)));
};

export function validateT03(i: WindfallInput) {
  const v = new Validator();
  v.num("amount", i.amount, { label: "Amount received", min: 0 });
  v.num("taxEstimate", i.taxEstimate, { label: "Tax estimate", min: 0 });
  v.num("fees", i.fees, { label: "Fees", min: 0 });
  v.num("existingLiquid", i.existingLiquid, { label: "Existing liquid savings", min: 0 });
  v.num("monthlyEssentials", i.monthlyEssentials, { label: "Monthly essentials", min: 0 });
  for (const m of [i.longTermMix, i.shortGoalMix, i.longGoalMix]) {
    const s = m.liquid + m.debt + m.equity + m.gold;
    v.check(Math.abs(s - 1) < 1e-6, "mix", `Category mixes must add up to 100% (one adds to ${(s * 100).toFixed(0)}%).`);
  }
  for (const g of i.goals) { v.check(g.years >= 0, `goal.${g.id}`, `"${g.label}": years must be 0 or more.`); v.check(g.amount >= 0, `goal.${g.id}`, `"${g.label}": amount must be positive.`); }
  for (const d of i.debts) v.check(d.balance >= 0 && d.rate >= 0, `debt.${d.id}`, `"${d.label}": balance and rate must be 0 or more.`);
  if (i.isGross && i.taxEstimate === 0 && (i.source === "bonus" || i.source === "sale" || i.source === "business-exit")) v.warn("taxEstimate", "You marked the amount as before tax but entered no tax. Bonuses and sale proceeds are usually taxable — enter an estimate or confirm with a tax professional.");
  if (i.source === "inheritance" || i.source === "gift") v.warn("source", "Tax treatment of inheritances and gifts depends on the relationship and the asset; income from them later is taxable. We use only the tax amount you enter.");
  return v;
}

function fill(i: WindfallInput, available: number, order: ("commitments" | "reserve" | "debt" | "costlyDebt" | "goalsEssential" | "goals" | "goalsProportional")[]): Allocation {
  let left = available;
  const a: Allocation = { commitments: 0, reserve: 0, debts: {}, goals: {}, longTerm: 0, unassigned: 0 };
  const take = (want: number) => { const x = Math.max(0, Math.min(left, want)); left -= x; return x; };
  const debtsSorted = [...i.debts].sort((x, y) => y.rate - x.rate);
  const goalsSorted = [...i.goals].sort((x, y) => ({ essential: 0, important: 1, nice: 2 }[x.importance] - { essential: 0, important: 1, nice: 2 }[y.importance]) || x.years - y.years);
  for (const step of order) {
    if (step === "commitments") a.commitments += take(i.commitments.filter((c) => c.months <= 12).reduce((s, c) => s + c.amount, 0) - a.commitments);
    if (step === "reserve") a.reserve += take(Math.max(0, i.reserveMonths * i.monthlyEssentials - i.existingLiquid) - a.reserve);
    if (step === "debt" || step === "costlyDebt") for (const d of debtsSorted) { if (step === "costlyDebt" && d.rate <= i.costlyDebtThreshold) continue; a.debts[d.id] = (a.debts[d.id] ?? 0) + take(d.balance * (1 + d.foreclosureFee) - (a.debts[d.id] ?? 0)); }
    if (step === "goalsEssential") for (const g of goalsSorted.filter((g) => g.importance === "essential")) a.goals[g.id] = (a.goals[g.id] ?? 0) + take(pvNeed(i, g) - (a.goals[g.id] ?? 0));
    if (step === "goals") for (const g of goalsSorted) a.goals[g.id] = (a.goals[g.id] ?? 0) + take(pvNeed(i, g) - (a.goals[g.id] ?? 0));
    if (step === "goalsProportional") {
      const needs = i.goals.map((g) => Math.max(0, pvNeed(i, g) - (a.goals[g.id] ?? 0)));
      const total = needs.reduce((s, x) => s + x, 0);
      const pot = Math.min(left, total);
      i.goals.forEach((g, k) => { const x = total > 0 ? (pot * needs[k]) / total : 0; a.goals[g.id] = (a.goals[g.id] ?? 0) + x; });
      left -= pot;
    }
  }
  a.longTerm = Math.max(0, left);
  a.unassigned = 0;
  return a;
}

function customAlloc(i: WindfallInput, available: number): Allocation | string {
  const c = i.custom!;
  const sum = c.commitments + c.reserve + c.debt + c.goals + c.longTerm;
  if (sum > available + 0.5) return `Your locked amounts add up to ${formatINRCompact(sum)}, more than the ${formatINRCompact(available)} available.`;
  const a: Allocation = { commitments: c.commitments, reserve: c.reserve, debts: {}, goals: {}, longTerm: c.longTerm, unassigned: available - sum };
  let d = c.debt;
  for (const x of [...i.debts].sort((p, q) => q.rate - p.rate)) { const t = Math.min(d, x.balance * (1 + x.foreclosureFee)); a.debts[x.id] = t; d -= t; }
  a.unassigned += d; // debt amount beyond what can be repaid stays unassigned
  const needs = i.goals.map((g) => pvNeed(i, g)); const tot = needs.reduce((s, x) => s + x, 0);
  let gl = c.goals;
  i.goals.forEach((g, k) => { const t = tot > 0 ? Math.min(needs[k], (c.goals * needs[k]) / tot) : 0; a.goals[g.id] = t; gl -= t; });
  a.longTerm += Math.max(0, gl); // goal money beyond needs flows to long-term
  return a;
}

function evaluate(i: WindfallInput, id: string, label: string, why: string, a: Allocation): StrategyEval {
  const totals: Record<BucketKey, number> = { commitments: a.commitments, reserve: a.reserve, debt: Object.values(a.debts).reduce((s, x) => s + x, 0), goals: Object.values(a.goals).reduce((s, x) => s + x, 0), longTerm: a.longTerm };
  // debt interest saved over remaining term
  let interestSaved = 0, freed = 0;
  for (const d of i.debts) {
    const paid = a.debts[d.id] ?? 0;
    if (paid <= 0 || d.balance <= 0) continue;
    const principalCleared = Math.min(d.balance, paid / (1 + d.foreclosureFee));
    const base = amortize({ principal: d.balance, annualRate: d.rate, months: 480, emi: d.monthlyPayment, roundEmi: false }, 480);
    const after = d.balance - principalCleared > 1 ? amortize({ principal: d.balance - principalCleared, annualRate: d.rate, months: 480, emi: d.monthlyPayment, roundEmi: false }, 480) : null;
    const fee = principalCleared * d.foreclosureFee;
    interestSaved += base.totalInterest - (after?.totalInterest ?? 0) - fee;
    if (!after) freed += d.monthlyPayment;
  }
  const goalCoverage = i.goals.map((g) => {
    const r = mixReturn(i, goalMix(i, g));
    const projected = fv(g.earmarked + (a.goals[g.id] ?? 0), r, g.years);
    const target = goalTarget(g);
    return { id: g.id, label: g.label, target, projected, coverage: target > 0 ? projected / target : 1, essential: g.importance === "essential" };
  });
  const exposure: Record<Category, number> = { ...i.portfolio };
  const add = (m: Mix, amt: number) => (Object.keys(m) as Category[]).forEach((k) => (exposure[k] += m[k] * amt));
  exposure.liquid += i.existingLiquid + a.commitments + a.reserve;
  add(i.longTermMix, a.longTerm);
  for (const g of i.goals) add(goalMix(i, g), a.goals[g.id] ?? 0);
  const totalExp = Object.values(exposure).reduce((s, x) => s + x, 0);
  const maxCat = (Object.keys(exposure) as Category[]).reduce((m, k) => (exposure[k] > exposure[m] ? k : m), "liquid" as Category);
  const reserveMonthsAfter = i.monthlyEssentials > 0 ? (i.existingLiquid + a.reserve) / i.monthlyEssentials : Infinity;
  // stress cases
  const equityFall = (() => {
    let shortfall = 0;
    for (const g of i.goals) {
      const m = goalMix(i, g); const r = mixReturn(i, m);
      const amt = g.earmarked + (a.goals[g.id] ?? 0);
      const projected = fv(amt * (1 - 0.25 * m.equity), r, g.years);
      shortfall += Math.max(0, Math.max(g.minAcceptable, 0) - projected);
    }
    return { id: "equity25", label: "Equity falls 25% right away", reserveMonths: reserveMonthsAfter, goalShortfall: shortfall, unmet: 0 };
  })();
  const medical = (() => {
    const liquid = i.existingLiquid + a.reserve;
    const fromLiquid = Math.min(liquid, i.medicalShock);
    let rest = i.medicalShock - fromLiquid;
    const fromLong = Math.min(rest, a.longTerm * 0.97); rest -= fromLong;
    return { id: "medical", label: `Medical bill of ${formatINRCompact(i.medicalShock)}`, reserveMonths: i.monthlyEssentials > 0 ? (liquid - fromLiquid) / i.monthlyEssentials : Infinity, goalShortfall: 0, unmet: rest };
  })();
  const earlier = (() => {
    let shortfall = 0;
    for (const g of i.goals) {
      const yrs = Math.max(0, g.years - 2); const r = mixReturn(i, goalMix(i, g));
      const target = g.inTodaysRupees ? futureCost(g.amount, g.inflation, yrs) : g.amount;
      const projected = fv(g.earmarked + (a.goals[g.id] ?? 0), r, yrs);
      shortfall += Math.max(0, Math.max(g.minAcceptable, 0) - projected * (g.inTodaysRupees ? 1 : 1)) * (target > 0 ? 1 : 0);
    }
    return { id: "earlier", label: "Goals arrive two years earlier", reserveMonths: reserveMonthsAfter, goalShortfall: shortfall, unmet: 0 };
  })();
  return {
    id, label, why, alloc: a, totals, reserveMonthsAfter, interestSaved, monthlyPaymentsFreed: freed, goalCoverage,
    goalsFullyFunded: goalCoverage.filter((g) => g.coverage >= 0.999).length, exposure,
    maxConcentration: { category: maxCat, share: totalExp > 0 ? exposure[maxCat] / totalExp : 0 },
    stress: [equityFall, medical, earlier],
  };
}

export function runT03(i: WindfallInput): ResultEnvelope<WindfallResult> {
  const v = validateT03(i);
  const assumptions = describeT03(i);
  const limitations = [
    "Tax on the windfall is only what you enter; this tool does not determine whether an amount is taxable.",
    "Category returns are illustrative after-tax assumptions; no fund, stock or product is recommended.",
    "Rebalancing existing holdings is not suggested here: exit loads, taxes and lock-ins would need to be checked first.",
    "Non-cash inheritance should be entered as expected net proceeds, only once it can actually be sold.",
  ];
  if (!v.ok) return envelope<WindfallResult>("windfall", { ok: false, issues: v.issues, result: null, assumptions, warnings: [], limitations });
  const tax = i.isGross ? i.taxEstimate : 0;
  const available = i.amount - tax - i.fees - i.liabilityReserve;
  const warnings = v.issues.filter((x) => x.level === "warning").map((x) => x.message);
  const needs = {
    commitments: i.commitments.filter((c) => c.months <= 12).reduce((s, c) => s + c.amount, 0),
    reserveGap: Math.max(0, i.reserveMonths * i.monthlyEssentials - i.existingLiquid),
    costlyDebt: i.debts.filter((d) => d.rate > i.costlyDebtThreshold).reduce((s, d) => s + d.balance * (1 + d.foreclosureFee), 0),
    goals: i.goals.reduce((s, g) => s + pvNeed(i, g), 0),
  };
  if (available <= 0) {
    warnings.push(`Tax, fees and reserves (${formatINRCompact(tax + i.fees + i.liabilityReserve)}) use up the whole amount — nothing is left to allocate.`);
    return envelope("windfall", { ok: true, issues: v.issues, assumptions, warnings, limitations, result: { gross: i.amount, tax, fees: i.fees, liabilityReserve: i.liabilityReserve, available: Math.min(0, available), needs, strategies: [], staging: null } });
  }
  const strategies: StrategyEval[] = [
    evaluate(i, "liquidity", "Liquidity first", "Suits you if job security is uncertain or big expenses are near: fills commitments, a fuller reserve and near goals before anything else.", fill(i, available, ["commitments", "reserve", "goals", "debt"])),
    evaluate(i, "debt", "Debt first", "Suits you if certainty matters most: clears the most expensive debt (after commitments and the reserve), a known saving.", fill(i, available, ["commitments", "reserve", "debt", "goals"])),
    evaluate(i, "goals", "Goals first", "Suits you if specific goals matter most: funds essential goals, then others by date, before extra debt repayment.", fill(i, available, ["commitments", "reserve", "goalsEssential", "goals", "debt"])),
    evaluate(i, "balanced", "Balanced", "Suits you if you want some of everything: clears only costly debt, then spreads money across goals in proportion to need.", fill(i, available, ["commitments", "reserve", "costlyDebt", "goalsProportional"])),
  ];
  if (i.custom) {
    const c = customAlloc(i, available);
    if (typeof c === "string") warnings.push(c);
    else strategies.push(evaluate(i, "custom", "Your allocation", "Your own split, checked against the same constraints.", c));
  }
  for (const s of strategies) {
    const sum = s.totals.commitments + s.totals.reserve + s.totals.debt + s.totals.goals + s.totals.longTerm + s.alloc.unassigned;
    if (Math.abs(sum - available) > 1) warnings.push(`Internal check: ${s.label} allocation does not sum to the available amount.`);
    if (s.maxConcentration.share > 0.7) warnings.push(`${s.label}: ${formatPct(s.maxConcentration.share, 0)} of your accessible assets would be in ${s.maxConcentration.category}.`);
  }
  if (needs.reserveGap > 0 && available < needs.commitments + needs.reserveGap) warnings.push("The windfall doesn't fully cover near-term commitments and your emergency-reserve gap.");
  // staging comparison for the long-term bucket of the balanced strategy
  let staging: WindfallResult["staging"] = null;
  const lt = strategies.find((s) => s.id === "balanced")!.totals.longTerm;
  if (i.stageMonths > 0 && lt > 0) {
    const runs = 500, seed = 20261128, months = 60;
    const sm = shockMatrix(seed, runs, months, [[1]]);
    const ra = mixReturn(i, i.longTermMix);
    const rv = Math.sqrt((Object.keys(i.longTermMix) as Category[]).reduce((s, k) => s + (i.longTermMix[k] * i.vol[k]) ** 2, 0)); // illustrative: assumes no cross-correlation
    const mCash = Math.pow(1 + i.returns.liquid, 1 / 12) - 1;
    const imm: number[] = [], stg: number[] = [];
    for (let r = 0; r < runs; r++) {
      let a = lt, invested = 0, cash = lt;
      for (let m = 0; m < months; m++) {
        const ret = monthlyFromShock({ annual: ra, volatility: rv }, sm.data[r * months + m]);
        a *= 1 + ret;
        invested *= 1 + ret; cash *= 1 + mCash;
        if (m < i.stageMonths) { const tranche = cash / (i.stageMonths - m); cash -= tranche; invested += tranche; }
      }
      imm.push(a); stg.push(invested + cash);
    }
    staging = { months: i.stageMonths, immediate: band(imm), staged: band(stg), runs, seed };
  }
  return envelope("windfall", { ok: true, issues: v.issues, assumptions, warnings, limitations, result: { gross: i.amount, tax, fees: i.fees, liabilityReserve: i.liabilityReserve, available, needs, strategies, staging } });
}

export function describeT03(i: WindfallInput): Assumption[] {
  const pm = (m: Mix) => (Object.keys(m) as Category[]).filter((k) => m[k] > 0).map((k) => `${k} ${formatPct(m[k], 0)}`).join(", ");
  return [
    { key: "net", label: "Amount", value: `${formatINR(i.amount)} ${i.isGross ? "before" : "after"} tax; tax ${formatINR(i.isGross ? i.taxEstimate : 0)}, fees ${formatINR(i.fees)}, held back ${formatINR(i.liabilityReserve)}`, source: "Your input" },
    { key: "reserve", label: "Emergency reserve target", value: `${i.reserveMonths} months × ${formatINR(i.monthlyEssentials)}`, source: "Your choice" },
    { key: "costly", label: "Costly debt", value: `Rate above ${formatPct(i.costlyDebtThreshold)}; payoff includes any foreclosure fee`, source: "Your choice" },
    { key: "ret", label: "Category returns (after tax)", value: (Object.keys(i.returns) as Category[]).map((k) => `${k} ${formatPct(i.returns[k])}`).join(", "), source: "Illustrative assumptions" },
    { key: "mix", label: "Illustrative mixes", value: `Long-term: ${pm(i.longTermMix)}; goals ≤3 yrs: ${pm(i.shortGoalMix)}; longer goals: ${pm(i.longGoalMix)}`, source: "Editable illustration — not advice" },
  ];
}
export { z as EMPTY_MIX };
