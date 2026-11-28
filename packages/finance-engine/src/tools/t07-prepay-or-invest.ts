/**
 * Tool 7 — Prepay my loan or invest the money?
 *
 * Every strategy starts with the same cash (lump sum available above the reserve floor) and the same constant
 * monthly budget B = current EMI + recurring extra amount, over the same horizon. Each month (ordering):
 *   1. investment account grows by the month's return (on its opening value);
 *   2. loan interest accrues and the EMI in force is paid (rate resets per lender rule);
 *   3. scheduled prepayment (lump in month 1, recurring share each month) and any prepayment charge are paid;
 *   4. remaining budget  B − EMI − prepayment − charge  is invested (if negative, withdrawn from investments;
 *      if investments are insufficient the gap is recorded as an unfunded shortfall carried at the stated
 *      emergency-credit rate — never silently ignored);
 *   5. at the end of each 12-month block, the income-tax saving from deductible interest
 *      (marginal rate × min(interest in block, cap)) is received as cash and treated like freed cash.
 * "Freed" cash (budget not needed for EMI and not part of the planned investing) is invested when discipline is
 * "reinvest" and consumed (tracked, not counted as wealth) when "consume".
 * Net worth at horizon = investments after gains tax − outstanding loan − unfunded shortfall. Property value is
 * identical across strategies and excluded.
 */
import {
  amortize, emi as emiFn, monthsToRepay, type PrepayMode, type ResetMode, type LoanSchedule,
} from "../core/loan";
import { InvestmentAccount, monthlyDeterministic, monthlyFromShock, netOfFee, type ReturnAssumption } from "../core/returns";
import { findCrossings, type CrossingResult } from "../core/breakeven";
import { Validator } from "../core/validate";
import { envelope, type Assumption, type ResultEnvelope } from "../core/meta";
import { formatINR, formatPct } from "../core/money";
import { shockMatrix } from "../core/prng";
import { band, countWhere, convergence, type Band } from "../core/stats";
import { runChunked } from "../core/scheduler";
import { toTodaysRupees } from "../core/rates";

export type FeeBasis = "confirmed" | "rbi-floating-individual" | "unknown";

export interface PrepayInput {
  outstanding: number;
  annualRate: number;
  remainingMonths: number | null;   // provide this or currentEmi
  currentEmi: number | null;
  rateType: "floating" | "fixed" | "hybrid";
  resetMode: ResetMode;
  prepaymentFeeRate: number;
  feeBasis: FeeBasis;
  prepayMode: PrepayMode;
  lumpSum: number;
  monthlyExtra: number;
  liquidCash: number;               // cash/liquid savings today (including lump sum)
  reserveFloor: number;             // minimum emergency reserve to keep untouched
  horizonYears: number;
  investReturn: ReturnAssumption;   // annual geometric + volatility
  returnIsAfterTax: boolean;
  gainsTaxRate: number;             // ignored if returnIsAfterTax
  annualFee: number;
  taxMarginalRate: number;          // 0 if no deduction (e.g. new regime self-occupied)
  interestDeductionCap: number;     // e.g. 2,00,000 for self-occupied old regime; Infinity-like large for let-out
  discipline: "reinvest" | "consume";
  inflation: number;
  emergencyCreditRate: number;      // cost applied to any unfunded shortfall
  // stress knobs (all optional, default off)
  rateShock?: { fromMonth: number; deltaRate: number } | null;
  equityShock?: { month: number; drop: number } | null;
  expenseShock?: { month: number; amount: number } | null;
  customSplit?: number | null;      // 0..1 user hybrid slider
  /** How far a lender may extend tenure on a rate rise before raising EMI (default 60 months). */
  maxExtensionMonths?: number;
}

export interface StrategyResult {
  id: string;
  label: string;
  split: number;
  netWorth: number;
  netWorthToday: number;
  investments: number;
  outstanding: number;
  interestPaid: number;
  feesPaid: number;
  taxSaved: number;
  debtFreeMonth: number | null;
  minLiquid: number;
  minLiquidMonth: number;
  consumed: number;
  shortfall: number;
  shortfallMonths: number;
  series: { month: number; investments: number; outstanding: number; netWorth: number; cashflowToLoan: number; invested: number }[];
}

export interface PrepayResult {
  emi: number;
  derivedMonths: number;
  budget: number;
  deployable: number;
  lumpExceedsReserve: boolean;
  strategies: StrategyResult[];
  wealthiest: string;
  mostLiquid: string;
  breakEvenReturn: CrossingResult;
  effectiveLoanCost: number;
  reconciliationNote: string | null;
  schedules: Record<string, LoanSchedule>;
}

export const T07_DEMO: PrepayInput = {
  outstanding: 50_00_000,
  annualRate: 0.085,
  remainingMonths: 180,
  currentEmi: null,
  rateType: "floating",
  resetMode: "tenure",
  prepaymentFeeRate: 0,
  feeBasis: "rbi-floating-individual",
  prepayMode: "reduce-tenure",
  lumpSum: 5_00_000,
  monthlyExtra: 0,
  liquidCash: 11_00_000,
  reserveFloor: 6_00_000,
  horizonYears: 15,
  investReturn: { annual: 0.10, volatility: 0.16 },
  returnIsAfterTax: false,
  gainsTaxRate: 0.125,
  annualFee: 0.005,
  taxMarginalRate: 0,
  interestDeductionCap: 2_00_000,
  discipline: "reinvest",
  inflation: 0.05,
  emergencyCreditRate: 0.16,
  rateShock: null,
  equityShock: null,
  expenseShock: null,
  customSplit: null,
};

export function validateT07(i: PrepayInput) {
  const v = new Validator();
  v.num("outstanding", i.outstanding, { label: "Outstanding principal", min: 1 });
  v.num("annualRate", i.annualRate, { label: "Loan interest rate", min: 0, max: 0.36 });
  if (i.remainingMonths == null && i.currentEmi == null) v.check(false, "remainingMonths", "Enter remaining tenure or current EMI.");
  if (i.remainingMonths != null) v.num("remainingMonths", i.remainingMonths, { label: "Remaining tenure", min: 1, max: 480, integer: true });
  if (i.currentEmi != null) v.num("currentEmi", i.currentEmi, { label: "Current EMI", min: 1 });
  v.num("lumpSum", i.lumpSum, { label: "Lump sum", min: 0 });
  v.num("monthlyExtra", i.monthlyExtra, { label: "Monthly amount", min: 0 });
  v.check(i.lumpSum > 0 || i.monthlyExtra > 0, "lumpSum", "Enter a lump sum or a monthly amount to compare.");
  v.num("liquidCash", i.liquidCash, { label: "Liquid savings", min: 0 });
  v.num("reserveFloor", i.reserveFloor, { label: "Emergency reserve floor", min: 0 });
  v.num("horizonYears", i.horizonYears, { label: "Horizon", min: 1, max: 40 });
  v.num("investReturn.annual", i.investReturn.annual, { label: "Investment return", min: -0.5, max: 0.3 });
  v.num("investReturn.volatility", i.investReturn.volatility, { label: "Volatility", min: 0, max: 0.6 });
  v.num("gainsTaxRate", i.gainsTaxRate, { label: "Tax on gains", min: 0, max: 0.5 });
  v.num("annualFee", i.annualFee, { label: "Investment fee", min: 0, max: 0.05 });
  v.num("taxMarginalRate", i.taxMarginalRate, { label: "Marginal tax rate", min: 0, max: 0.43 });
  v.num("interestDeductionCap", i.interestDeductionCap, { label: "Interest deduction cap", min: 0 });
  v.num("prepaymentFeeRate", i.prepaymentFeeRate, { label: "Prepayment charge", min: 0, max: 0.1 });
  v.num("inflation", i.inflation, { label: "Inflation", min: 0, max: 0.2 });
  if (i.currentEmi != null && i.annualRate >= 0 && i.outstanding > 0) {
    const interest = i.outstanding * (i.annualRate / 12);
    v.check(i.currentEmi > interest, "currentEmi", `EMI must exceed the monthly interest (${formatINR(interest)}) or the loan never reduces.`);
  }
  if (i.feeBasis === "unknown") v.warn("prepaymentFeeRate", "Prepayment charge not confirmed. Check your sanction letter; results assume the charge you entered.");
  return v;
}

interface LoanPlan { emi: number; months: number; note: string | null }

export function resolveLoan(i: PrepayInput): LoanPlan {
  const r = i.annualRate / 12;
  if (i.currentEmi != null && i.remainingMonths != null) {
    const calc = emiFn(i.outstanding, r, i.remainingMonths);
    const diff = Math.abs(calc - i.currentEmi) / i.currentEmi;
    const months = monthsToRepay(i.outstanding, r, i.currentEmi);
    const note = diff > 0.01
      ? `Your EMI (${formatINR(i.currentEmi)}) differs from the EMI implied by the balance, rate and tenure (${formatINR(calc)}). We use your stated EMI, which repays the loan in about ${months} months. Lenders' daily-interest and reset conventions can cause small differences.`
      : null;
    return { emi: i.currentEmi, months, note };
  }
  if (i.currentEmi != null) return { emi: i.currentEmi, months: monthsToRepay(i.outstanding, r, i.currentEmi), note: null };
  const m = i.remainingMonths!;
  return { emi: Math.ceil(emiFn(i.outstanding, r, m) - 1e-9), months: m, note: null };
}

interface Prepared {
  plan: LoanPlan;
  H: number;
  budget: number;
  deployable: number;
  strategies: { id: string; label: string; split: number; schedule: LoanSchedule }[];
  investAnnual: number;
  gainsTax: number;
}

function strategySplits(i: PrepayInput): { id: string; label: string; split: number }[] {
  const base = [
    { id: "invest", label: "Invest it all", split: 0 },
    { id: "p25", label: "25% prepay · 75% invest", split: 0.25 },
    { id: "p50", label: "50 / 50 split", split: 0.5 },
    { id: "p75", label: "75% prepay · 25% invest", split: 0.75 },
    { id: "prepay", label: "Prepay it all", split: 1 },
  ];
  if (i.customSplit != null && !base.some((b) => Math.abs(b.split - i.customSplit!) < 1e-9)) {
    base.push({ id: "custom", label: `Your split: ${Math.round(i.customSplit * 100)}% prepay`, split: i.customSplit });
  }
  return base;
}

function prepare(i: PrepayInput): Prepared {
  const plan = resolveLoan(i);
  const H = Math.round(i.horizonYears * 12);
  const deployable = Math.max(0, Math.min(i.lumpSum, i.liquidCash - i.reserveFloor));
  const budget = plan.emi + i.monthlyExtra;
  const rateChanges = i.rateShock ? [{ month: i.rateShock.fromMonth, annualRate: Math.max(0, i.annualRate + i.rateShock.deltaRate) }] : [];
  const strategies = strategySplits(i).map((s) => {
    const prepayments: { month: number; amount: number }[] = [];
    const lumpPre = deployable * s.split;
    for (let m = 1; m <= H; m++) {
      // The allocated cash covers the prepayment AND its charge: prepaid principal = allocation / (1 + charge).
      const amt = ((m === 1 ? lumpPre : 0) + i.monthlyExtra * s.split) / (1 + i.prepaymentFeeRate);
      if (amt > 0) prepayments.push({ month: m, amount: amt });
    }
    const schedule = amortize({
      principal: i.outstanding, annualRate: i.annualRate, months: plan.months, emi: plan.emi,
      rateChanges, resetMode: i.resetMode, maxMonths: plan.months + (i.maxExtensionMonths ?? 60),
      prepayments, prepayMode: i.prepayMode, prepaymentFeeRate: i.prepaymentFeeRate,
      roundEmi: true,
    }, H);
    return { ...s, schedule };
  });
  const investAnnual = netOfFee(i.investReturn.annual, i.annualFee);
  const gainsTax = i.returnIsAfterTax ? 0 : i.gainsTaxRate;
  return { plan, H, budget, deployable, strategies, investAnnual, gainsTax };
}

/** Simulate one strategy along one return path. `monthlyReturns[m-1]` is the month-m return. */
function runStrategy(i: PrepayInput, p: Prepared, s: Prepared["strategies"][number], monthlyReturns: Float64Array | number[], withSeries: boolean): StrategyResult {
  const acct = new InvestmentAccount(0);
  const H = p.H;
  const rows = s.schedule.rows;
  let interestBlock = 0, taxSaved = 0, consumed = 0, shortfall = 0, shortfallMonths = 0;
  let minLiquid = Infinity, minLiquidMonth = 0;
  const series: StrategyResult["series"] = [];
  const plannedLumpInvest = p.deployable * (1 - s.split);
  const plannedMonthlyInvest = i.monthlyExtra * (1 - s.split);
  const shortfallMonthly = Math.pow(1 + i.emergencyCreditRate, 1 / 12) - 1;
  for (let m = 1; m <= H; m++) {
    acct.grow(monthlyReturns[m - 1]);
    if (shortfall > 0) shortfall *= 1 + shortfallMonthly;
    if (i.equityShock && i.equityShock.month === m) acct.value *= 1 - i.equityShock.drop;
    const row = rows[m - 1];
    const payment = row ? row.payment : 0;
    const prepay = row ? row.prepayment : 0;
    const fee = row ? row.prepaymentFee : 0;
    if (row) interestBlock += row.interest;
    const lumpIn = m === 1 ? plannedLumpInvest : 0;
    // Cash this month: budget (+ the deployable lump in month 1) minus loan outflows actually applied.
    const cash = p.budget + (m === 1 ? p.deployable : 0) - payment - prepay - fee;
    let freed = cash - plannedMonthlyInvest - lumpIn;
    let toInvest = plannedMonthlyInvest + lumpIn;
    if (m % 12 === 0) {
      const saving = i.taxMarginalRate * Math.min(interestBlock, i.interestDeductionCap);
      taxSaved += saving;
      freed += saving;
      interestBlock = 0;
    }
    if (i.expenseShock && i.expenseShock.month === m) freed -= i.expenseShock.amount;
    if (freed >= 0) {
      if (i.discipline === "reinvest") toInvest += freed; else consumed += freed;
    } else {
      toInvest += freed; // negative: reduces contributions first
    }
    if (toInvest >= 0) {
      // repay any shortfall first
      if (shortfall > 0) { const pay = Math.min(shortfall, toInvest); shortfall -= pay; toInvest -= pay; }
      acct.contribute(toInvest);
    } else {
      const need = -toInvest;
      const got = acct.withdrawNet(need, p.gainsTax).net;
      if (got < need - 1) { shortfall += need - got; shortfallMonths++; } // ₹1 tolerance for paise rounding
    }
    const liquid = acct.liquidationValue(p.gainsTax) - shortfall;
    if (liquid < minLiquid) { minLiquid = liquid; minLiquidMonth = m; }
    if (withSeries && (m % 12 === 0 || m === H)) {
      const out = row ? row.closing : 0;
      series.push({ month: m, investments: acct.liquidationValue(p.gainsTax), outstanding: out, netWorth: acct.liquidationValue(p.gainsTax) - out - shortfall, cashflowToLoan: payment + prepay + fee, invested: toInvest });
    }
  }
  const lastRow = rows[Math.min(H, rows.length) - 1];
  const outstanding = rows.length >= H ? (lastRow ? lastRow.closing : 0) : 0;
  const inv = acct.liquidationValue(p.gainsTax);
  const nw = inv - outstanding - shortfall;
  const interestPaid = rows.reduce((a, r) => a + r.interest, 0);
  const feesPaid = rows.reduce((a, r) => a + r.prepaymentFee, 0);
  return {
    id: s.id, label: s.label, split: s.split, netWorth: nw, netWorthToday: toTodaysRupees(nw, i.inflation, H),
    investments: inv, outstanding, interestPaid, feesPaid, taxSaved,
    debtFreeMonth: s.schedule.payoffMonth, minLiquid, minLiquidMonth, consumed, shortfall, shortfallMonths, series,
  };
}

function deterministicReturns(p: Prepared, annual: number): number[] {
  const m = monthlyDeterministic(annual);
  return new Array(p.H).fill(m);
}

export function runT07(i: PrepayInput): ResultEnvelope<PrepayResult> {
  const v = validateT07(i);
  const assumptions = describeT07(i);
  const limitations = [
    "Loan interest uses the contractual monthly convention (annual rate ÷ 12) on the opening balance; lenders using daily interest will differ slightly.",
    "Prepayment is shown as a contractual interest saving under these assumptions, not a guaranteed return — floating rates can change.",
    "Tax savings use a constant marginal rate and cap you supply; actual savings depend on your full return (see the tax regime tool).",
    "Investment returns are illustrative assumptions, not forecasts. No specific product is recommended.",
  ];
  if (!v.ok) return envelope<PrepayResult>("prepay-or-invest", { ok: false, issues: v.issues, result: null, assumptions, warnings: [], limitations });
  const p = prepare(i);
  const det = deterministicReturns(p, p.investAnnual);
  const strategies = p.strategies.map((s) => runStrategy(i, p, s, det, true));
  const wealthiest = [...strategies].sort((a, b) => b.netWorth - a.netWorth)[0].id;
  const mostLiquid = [...strategies].sort((a, b) => b.minLiquid - a.minLiquid)[0].id;
  const inv = p.strategies.find((s) => s.id === "invest")!;
  const pre = p.strategies.find((s) => s.id === "prepay")!;
  const breakEvenReturn = findCrossings((r) => {
    const rr = deterministicReturns(p, netOfFee(r, i.annualFee));
    return runStrategy(i, p, inv, rr, false).netWorth - runStrategy(i, p, pre, rr, false).netWorth;
  }, -0.05, 0.25, 60, 1e-6);
  const effectiveLoanCost = i.annualRate * (1 - i.taxMarginalRate * Math.min(1, i.interestDeductionCap / Math.max(1, i.outstanding * i.annualRate)));
  const warnings: string[] = v.issues.filter((x) => x.level === "warning").map((x) => x.message);
  const lumpExceedsReserve = i.lumpSum > Math.max(0, i.liquidCash - i.reserveFloor);
  if (lumpExceedsReserve) warnings.push(`Only ${formatINR(p.deployable)} of the ${formatINR(i.lumpSum)} can be used without breaking your ${formatINR(i.reserveFloor)} reserve floor. Options that deploy the full amount are not robust.`);
  if (p.plan.note) warnings.push(p.plan.note);
  if (strategies.some((s) => s.shortfall > 0)) warnings.push("At least one option runs out of liquid funds and records an unfunded shortfall. See 'Which protects cash?'.");
  if (p.strategies.some((s) => s.schedule.flags.maturityLimitHit)) warnings.push("A rate rise would extend the loan beyond its maximum tenure; the EMI was increased to keep within it. Your monthly budget may be exceeded.");
  if (i.rateType !== "fixed") warnings.push("Floating-rate loan: the interest saved by prepaying depends on future rate resets.");
  return envelope("prepay-or-invest", {
    ok: true, issues: v.issues, assumptions, warnings, limitations,
    result: {
      emi: p.plan.emi, derivedMonths: p.plan.months, budget: p.budget, deployable: p.deployable, lumpExceedsReserve,
      strategies, wealthiest, mostLiquid, breakEvenReturn, effectiveLoanCost, reconciliationNote: p.plan.note,
      schedules: Object.fromEntries(p.strategies.map((s) => [s.id, s.schedule])),
    },
  });
}

export interface SimSummary {
  runs: number;
  seed: number;
  byStrategy: Record<string, { netWorth: Band; shortfallPaths: number }>;
  investBeatsPrepay: number; // count of paths
  convergence: number;
}

export async function simulateT07(i: PrepayInput, opts: { runs?: number; seed?: number; signal?: AbortSignal; onProgress?: (d: number, t: number) => void } = {}): Promise<SimSummary> {
  const runs = opts.runs ?? 1000, seed = opts.seed ?? 20261128;
  const p = prepare(i);
  const shocks = shockMatrix(seed, runs, p.H, [[1]]);
  const out: Record<string, number[]> = {}; const sf: Record<string, number> = {};
  for (const s of p.strategies) { out[s.id] = []; sf[s.id] = 0; }
  const ret = { annual: p.investAnnual, volatility: i.investReturn.volatility };
  const path = new Float64Array(p.H);
  await runChunked(runs, (r) => {
    for (let m = 0; m < p.H; m++) path[m] = monthlyFromShock(ret, shocks.data[r * p.H + m]);
    for (const s of p.strategies) {
      const res = runStrategy(i, p, s, path, false);
      out[s.id].push(res.netWorth);
      if (res.shortfall > 0) sf[s.id]++;
    }
  }, { signal: opts.signal, onProgress: opts.onProgress, chunk: 50 });
  const byStrategy: SimSummary["byStrategy"] = {};
  for (const s of p.strategies) byStrategy[s.id] = { netWorth: band(out[s.id]), shortfallPaths: sf[s.id] };
  return {
    runs, seed, byStrategy,
    investBeatsPrepay: countWhere(runs, (k) => out.invest[k] > out.prepay[k]),
    convergence: convergence(out.invest),
  };
}

export function describeT07(i: PrepayInput): Assumption[] {
  return [
    { key: "loan", label: "Loan", value: `${formatINR(i.outstanding)} at ${formatPct(i.annualRate, 2)} (${i.rateType})`, source: "Your input" },
    { key: "conv", label: "Loan interest convention", value: "Annual rate ÷ 12, monthly reducing balance", source: "Standard contractual convention" },
    { key: "fee", label: "Prepayment charge", value: i.feeBasis === "rbi-floating-individual" ? "0% — floating-rate loan to an individual for a non-business purpose (RBI directions; confirm your loan terms)" : `${formatPct(i.prepaymentFeeRate, 2)} of amount prepaid${i.feeBasis === "unknown" ? " (not confirmed)" : ""}`, source: i.feeBasis === "rbi-floating-individual" ? "RBI (Pre-payment Charges on Loans) Directions, 2025" : "Your input" },
    { key: "ret", label: "Investment return", value: `${formatPct(i.investReturn.annual)} a year compound${i.returnIsAfterTax ? " after tax" : ", before tax"}; fee ${formatPct(i.annualFee, 2)}; volatility ${formatPct(i.investReturn.volatility, 0)}`, source: "Illustrative assumption — editable" },
    { key: "gtax", label: "Tax on investment gains at exit", value: i.returnIsAfterTax ? "Already included in return" : `${formatPct(i.gainsTaxRate, 1)} flat on gains (illustrative)`, source: "Your input" },
    { key: "itax", label: "Interest tax benefit", value: i.taxMarginalRate > 0 ? `${formatPct(i.taxMarginalRate, 1)} marginal rate on interest up to ${formatINR(i.interestDeductionCap)} a year` : "None", source: "Your input" },
    { key: "reserve", label: "Emergency reserve kept aside", value: formatINR(i.reserveFloor), source: "Your input" },
    { key: "disc", label: "Freed-up cash", value: i.discipline === "reinvest" ? "Reinvested" : "Spent (not counted as wealth)", source: "Your choice" },
    { key: "infl", label: "Inflation for today's rupees", value: formatPct(i.inflation), source: "Illustrative assumption" },
  ];
}
