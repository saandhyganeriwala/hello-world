/**
 * Tool 2 — How much down payment is enough? (property already chosen)
 *
 * Candidates run from the lender-required minimum equity to all-cash (or the most the available cash allows after
 * closing costs). Each candidate is simulated monthly over the same horizon with the same income, spending and
 * obligations. Retained cash is held as a reserve (cash return) with any excess invested (after-tax return you supply).
 * Optional prepayment policy uses only information available at the time (no perfect foresight): once a year, any
 * accessible money above (reserve target + obligations due in the next 12 months) is prepaid.
 * Hard constraints (LTV, cash, EMI cap, minimum cash after closing) are applied BEFORE any preference.
 * Outcome = accessible money (after tax) − loan outstanding at the horizon; the property is identical in every candidate
 * and excluded. The robust band = candidates that never break the reserve or miss an obligation in the base case AND
 * never run out of money under the adverse case (rate +2 pts and 6 months without income).
 */
import { amortize, emi as emiFn } from "../core/loan";
import { monthlyDeterministic } from "../core/returns";
import { maxLoan, minDownPayment, ltvBandEdges, RBI_LTV_SOURCE } from "../core/property";
import { Validator } from "../core/validate";
import { envelope, type Assumption, type ResultEnvelope } from "../core/meta";
import { formatINR, formatINRCompact, formatPct } from "../core/money";
import { findCrossings, type CrossingResult } from "../core/breakeven";

export interface RateTier { maxLtv: number; rate: number } // rate applies when LTV ≤ maxLtv (sorted ascending)
export interface Obligation { id: string; label: string; amount: number; month: number }

export interface DPInput {
  price: number;
  lenderValuation: number | null;
  lenderMaxLtv: number | null;
  liquidSavings: number;
  earmarked: number;            // part of savings already set aside for other goals (excluded)
  coBorrowerContribution: number;
  gift: number;
  giftCertain: boolean;         // conditional gifts are excluded unless confirmed
  takeHome: number;
  essentialSpend: number;
  otherEmis: number;
  loanRate: number;
  rateTiers: RateTier[];        // optional; empty = flat rate
  loanYears: number;
  processingFeeRate: number;    // of loan amount
  closingCosts: number;         // stamp duty, registration, legal etc. (rupees, paid in cash)
  emergencyMonths: number;      // reserve target = months × (essentials + all EMIs)
  obligations: Obligation[];
  maxComfortableEmi: number | null;
  minCashAfterClosing: number | null;
  cashReturn: number;           // after tax
  investReturn: number;         // after tax and fees, on money above the reserve
  horizonYears: number;
  prepayExcess: boolean;
  taxSavingRate: number;
  interestCap: number;
  userProposal: number | null;  // a down payment the user is considering
  preference: "preserve-cash" | "balanced" | "reduce-debt";
}

export interface Candidate {
  downPayment: number;
  pctOfPrice: number;
  loan: number;
  ltv: number;
  rate: number;
  emi: number;
  cashAfterClosing: number;
  reserveTarget: number;
  bufferMonths: number;        // cash after closing ÷ monthly essentials incl. EMIs
  monthlySurplus: number;
  feasible: boolean;
  reasons: string[];
  netWorth: number;            // accessible after-tax money − loan at horizon
  minAccessible: number;
  reserveBreachMonths: number;
  obligationShortfall: number;
  stressMinAccessible: number;
  stressShortfall: number;
  interestPaid: number;
  taxSaved: number;
  robust: boolean;
}

export interface DPResult {
  minEquity: number;           // min down payment + closing costs + fees
  available: number;
  minDownPayment: number;
  maxDownPayment: number;
  candidates: Candidate[];
  standard: { label: string; c: Candidate | null }[];
  band: { from: number; to: number }[];
  picks: { preserve: Candidate | null; balanced: Candidate | null; reduce: Candidate | null };
  recommended: Candidate | null;
  proposal: Candidate | null;
  shortfall: number;
  priceForFeasibility: number | null;
  breakEvenReturn: CrossingResult | null;
  grid: { returns: number[]; rates: number[]; diff: number[][] } | null;
  edges: { label: string; downPayment: number }[];
}

export const T02_DEMO: DPInput = {
  price: 1_00_00_000, lenderValuation: null, lenderMaxLtv: null, liquidSavings: 40_00_000, earmarked: 0, coBorrowerContribution: 0, gift: 0, giftCertain: false,
  takeHome: 1_50_000, essentialSpend: 55_000, otherEmis: 0, loanRate: 0.085, rateTiers: [], loanYears: 20, processingFeeRate: 0.005,
  closingCosts: 6_00_000, emergencyMonths: 6, obligations: [], maxComfortableEmi: null, minCashAfterClosing: null,
  cashReturn: 0.05, investReturn: 0.08, horizonYears: 10, prepayExcess: false, taxSavingRate: 0, interestCap: 2_00_000, userProposal: null, preference: "balanced",
};

export function validateT02(i: DPInput) {
  const v = new Validator();
  v.num("price", i.price, { label: "Property price", min: 1 });
  v.num("liquidSavings", i.liquidSavings, { label: "Liquid savings", min: 0 });
  v.num("earmarked", i.earmarked, { label: "Earmarked savings", min: 0 });
  v.num("takeHome", i.takeHome, { label: "Take-home income", min: 0 });
  v.num("essentialSpend", i.essentialSpend, { label: "Essential spending", min: 0 });
  v.num("loanRate", i.loanRate, { label: "Loan rate", min: 0, max: 0.25 });
  v.num("loanYears", i.loanYears, { label: "Loan tenure", min: 1, max: 30 });
  v.num("closingCosts", i.closingCosts, { label: "Closing costs", min: 0 });
  v.num("emergencyMonths", i.emergencyMonths, { label: "Emergency reserve", min: 0, max: 36 });
  v.num("horizonYears", i.horizonYears, { label: "Horizon", min: 1, max: 30 });
  v.num("investReturn", i.investReturn, { label: "Investment return", min: -0.5, max: 0.3 });
  v.check(i.earmarked <= i.liquidSavings, "earmarked", "Earmarked money can't exceed your savings.");
  for (const t of i.rateTiers) v.check(t.maxLtv > 0 && t.maxLtv <= 1 && t.rate >= 0, "rateTiers", "Each rate tier needs an LTV up to 100% and a rate ≥ 0.");
  for (const o of i.obligations) v.check(o.month >= 1 && o.amount >= 0, `ob.${o.id}`, `"${o.label}" needs a positive amount and a month.`);
  if (i.gift > 0 && !i.giftCertain) v.warn("gift", "The gift is excluded because it isn't confirmed. Tick 'certain' to include it.");
  return v;
}

const rateFor = (i: DPInput, ltv: number) => {
  if (!i.rateTiers.length) return i.loanRate;
  const t = [...i.rateTiers].sort((a, b) => a.maxLtv - b.maxLtv).find((x) => ltv <= x.maxLtv + 1e-12);
  return t ? t.rate : i.rateTiers.reduce((a, b) => (b.maxLtv > a.maxLtv ? b : a)).rate;
};

function evaluate(i: DPInput, dp: number, available: number, eligible: number, opts: { rateShock?: number; incomeLossMonths?: number; investReturn?: number; loanRate?: number } = {}): Omit<Candidate, "stressMinAccessible" | "stressShortfall" | "robust"> {
  const ii = opts.loanRate !== undefined ? { ...i, loanRate: opts.loanRate, rateTiers: i.rateTiers.map((t) => ({ ...t, rate: t.rate + (opts.loanRate! - i.loanRate) })) } : i;
  const loan = Math.max(0, i.price - dp);
  const ltv = eligible > 0 ? loan / eligible : 0;
  const rate = rateFor(ii, ltv);
  const n = Math.round(i.loanYears * 12);
  const H = Math.round(i.horizonYears * 12);
  const fee = loan * i.processingFeeRate;
  const cashAfter = available - dp - i.closingCosts - fee;
  const emi0 = loan > 0 ? Math.ceil(emiFn(loan, rate / 12, n) - 1e-9) : 0;
  const reserveTarget = i.emergencyMonths * (i.essentialSpend + i.otherEmis + emi0);
  const reasons: string[] = [];
  const maxL = maxLoan(eligible, i.lenderMaxLtv);
  if (loan > maxL + 1) reasons.push(`Loan ${formatINRCompact(loan)} exceeds the maximum the lender can finance (${formatINRCompact(maxL)}).`);
  if (cashAfter < -1) reasons.push(`Needs ${formatINRCompact(-cashAfter)} more cash than you have after closing costs.`);
  if (i.maxComfortableEmi != null && emi0 > i.maxComfortableEmi + 1) reasons.push(`EMI ${formatINRCompact(emi0)} is above your comfortable maximum.`);
  if (i.minCashAfterClosing != null && cashAfter < i.minCashAfterClosing - 1) reasons.push(`Leaves less than your minimum ${formatINRCompact(i.minCashAfterClosing)} in cash.`);
  const feasible = reasons.length === 0;
  // monthly simulation with optional prepayment (decided yearly from current information only)
  const mCash = monthlyDeterministic(i.cashReturn), mInv = monthlyDeterministic(opts.investReturn ?? i.investReturn);
  let reserve = Math.min(Math.max(0, cashAfter), reserveTarget), invested = Math.max(0, cashAfter - reserve);
  let shortfall = Math.max(0, -cashAfter);
  let minAcc = reserve + invested - shortfall, breach = 0, obShort = 0, interest = 0, taxSaved = 0, block = 0;
  const rateChanges = opts.rateShock ? [{ month: 13, annualRate: rate + opts.rateShock }] : [];
  let sched = loan > 0 ? amortize({ principal: loan, annualRate: rate, months: n, emi: emi0, rateChanges, resetMode: "tenure", maxMonths: n + 60 }, H) : null;
  let schedStart = 0;
  for (let m = 1; m <= H; m++) {
    reserve *= 1 + mCash; invested *= 1 + mInv;
    const row = sched ? sched.rows[m - schedStart - 1] : undefined;
    const pay = row ? row.payment : 0;
    if (row) { interest += row.interest; block += row.interest; }
    const income = opts.incomeLossMonths && m >= 13 && m < 13 + opts.incomeLossMonths ? 0 : i.takeHome;
    let flow = income - i.essentialSpend - i.otherEmis - pay;
    for (const o of i.obligations) if (o.month === m) flow -= o.amount;
    if (m % 12 === 0) { const s = i.taxSavingRate * Math.min(block, i.interestCap); taxSaved += s; flow += s; block = 0; }
    if (flow >= 0) {
      const repay = Math.min(shortfall, flow); shortfall -= repay; flow -= repay;
      const top = Math.max(0, Math.min(flow, reserveTarget - reserve)); reserve += top; invested += flow - top;
    } else {
      let need = -flow;
      const a = Math.min(reserve, need); reserve -= a; need -= a;
      const b = Math.min(invested, need); invested -= b; need -= b;
      if (need > 1) { shortfall += need; if (i.obligations.some((o) => o.month === m)) obShort += need; }
    }
    const acc = reserve + invested - shortfall;
    if (acc < reserveTarget * 0.999 - 1) breach++;
    minAcc = Math.min(minAcc, acc);
    // prepayment policy: once a year, prepay accessible money above reserve + next-12-month obligations
    if (i.prepayExcess && m % 12 === 0 && sched && row && row.closing > 0) {
      const due = i.obligations.filter((o) => o.month > m && o.month <= m + 12).reduce((s, o) => s + o.amount, 0);
      const excess = invested + reserve - reserveTarget - due;
      if (excess > 1000) {
        const amt = Math.min(excess, row.closing);
        const fromInv = Math.min(invested, amt); invested -= fromInv; reserve -= amt - fromInv;
        const remainingMonths = Math.max(1, n - m);
        sched = amortize({ principal: row.closing - amt, annualRate: row.annualRate, months: remainingMonths, emi: row.emi, resetMode: "tenure", maxMonths: remainingMonths + 60 }, H - m);
        schedStart = m;
      }
    }
  }
  const lastRow = sched ? sched.rows[H - schedStart - 1] : undefined;
  const outstanding = sched ? (lastRow ? lastRow.closing : (sched.payoffMonth != null ? 0 : sched.rows[sched.rows.length - 1]?.closing ?? 0)) : 0;
  const monthlyEss = i.essentialSpend + i.otherEmis + emi0;
  return {
    downPayment: dp, pctOfPrice: dp / i.price, loan, ltv, rate, emi: emi0, cashAfterClosing: cashAfter, reserveTarget,
    bufferMonths: monthlyEss > 0 ? cashAfter / monthlyEss : Infinity, monthlySurplus: i.takeHome - monthlyEss,
    feasible, reasons, netWorth: reserve + invested - shortfall - outstanding, minAccessible: minAcc, reserveBreachMonths: breach,
    obligationShortfall: obShort, interestPaid: interest, taxSaved,
  };
}

export function runT02(i: DPInput): ResultEnvelope<DPResult> {
  const v = validateT02(i);
  const assumptions = describeT02(i);
  const limitations = [
    "The property's value is the same for every down payment, so it is left out of the comparison (except through cash and debt).",
    "Lenders also assess income (FOIR), credit score and property documents; feasibility here covers LTV, cash and your own limits.",
    "Investment and cash returns are after-tax assumptions you supply; they are not forecasts.",
    "Prepayment, if enabled, follows a simple yearly rule and assumes no prepayment charge (floating-rate loans to individuals).",
  ];
  if (!v.ok) return envelope<DPResult>("down-payment", { ok: false, issues: v.issues, result: null, assumptions, warnings: [], limitations });
  const eligible = i.lenderValuation ?? i.price;
  const available = i.liquidSavings - i.earmarked + i.coBorrowerContribution + (i.giftCertain ? i.gift : 0);
  const minDp = minDownPayment(i.price, eligible, i.lenderMaxLtv);
  const feeAt = (dp: number) => Math.max(0, i.price - dp) * i.processingFeeRate;
  // largest dp payable: available − closing − fee(dp) ≥ dp  →  dp ≤ (available − closing − fee_rate×price)/(1 − fee_rate)
  const maxDpCash = Math.min(i.price, (available - i.closingCosts - i.processingFeeRate * i.price) / (1 - i.processingFeeRate));
  const maxDp = Math.max(0, maxDpCash);
  const minEquity = minDp + i.closingCosts + feeAt(minDp);
  const shortfall = Math.max(0, minEquity - available);
  const set = new Set<number>();
  const lo = minDp, hi = Math.max(minDp, maxDp);
  const steps = 60;
  for (let k = 0; k <= steps; k++) set.add(Math.round(lo + ((hi - lo) * k) / steps));
  for (const p of [0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 1]) set.add(Math.round(i.price * p));
  for (const e of ltvBandEdges(i.price)) { set.add(Math.round(e.downPayment)); set.add(Math.round(e.downPayment) + 1); }
  for (const t of i.rateTiers) { const dpAt = i.price - t.maxLtv * eligible; if (dpAt > 0) { set.add(Math.ceil(dpAt)); set.add(Math.ceil(dpAt) - 1); } }
  if (i.userProposal != null) set.add(Math.round(i.userProposal));
  const dps = [...set].filter((d) => d >= 0 && d <= i.price).sort((a, b) => a - b);
  const candidates: Candidate[] = dps.map((dp) => {
    const base = evaluate(i, dp, available, eligible);
    const stress = evaluate(i, dp, available, eligible, { rateShock: 0.02, incomeLossMonths: 6 });
    const robust = base.feasible && base.reserveBreachMonths === 0 && base.obligationShortfall === 0 && stress.minAccessible >= 0;
    return { ...base, stressMinAccessible: stress.minAccessible, stressShortfall: Math.max(0, -stress.minAccessible), robust };
  });
  const feasible = candidates.filter((c) => c.feasible);
  const robust = candidates.filter((c) => c.robust);
  // contiguous robust ranges on the sorted grid
  const band: DPResult["band"] = [];
  let cur: { from: number; to: number } | null = null;
  for (const c of candidates) {
    if (c.robust) { if (!cur) cur = { from: c.downPayment, to: c.downPayment }; else cur.to = c.downPayment; }
    else if (cur) { band.push(cur); cur = null; }
  }
  if (cur) band.push(cur);
  const pool = robust.length ? robust : feasible;
  const preserve = pool.length ? pool[0] : null;
  const reduce = pool.length ? pool[pool.length - 1] : null;
  const balanced = pool.length ? [...pool].sort((a, b) => b.netWorth - a.netWorth || a.downPayment - b.downPayment)[0] : null;
  const picks = { preserve, balanced, reduce };
  const recommended = i.preference === "preserve-cash" ? preserve : i.preference === "reduce-debt" ? reduce : balanced;
  const standard = [0.1, 0.2, 0.25, 0.3, 0.4, 0.5].map((p) => ({ label: `${Math.round(p * 100)}%`, c: candidates.find((c) => c.downPayment === Math.round(i.price * p) && c.feasible) ?? null }));
  standard.push({ label: "All cash", c: candidates.find((c) => c.downPayment === i.price && c.feasible) ?? null });
  const proposal = i.userProposal != null ? candidates.find((c) => c.downPayment === Math.round(i.userProposal!)) ?? null : null;
  // price at which the minimum equity becomes affordable
  let priceForFeasibility: number | null = null;
  if (shortfall > 0) {
    let a = 0, b = i.price;
    for (let k = 0; k < 60; k++) {
      const mid = (a + b) / 2; const ratio = mid / i.price;
      const md = minDownPayment(mid, eligible * ratio, i.lenderMaxLtv);
      const need = md + i.closingCosts * ratio + Math.max(0, mid - md) * i.processingFeeRate;
      if (need <= available) a = mid; else b = mid;
    }
    priceForFeasibility = a;
  }
  let breakEvenReturn: CrossingResult | null = null;
  let grid: DPResult["grid"] = null;
  if (preserve && reduce && preserve.downPayment !== reduce.downPayment) {
    breakEvenReturn = findCrossings((r) => evaluate(i, preserve.downPayment, available, eligible, { investReturn: r }).netWorth - evaluate(i, reduce.downPayment, available, eligible, { investReturn: r }).netWorth, -0.02, 0.2, 44, 1e-5);
    const returns = [i.investReturn - 0.03, i.investReturn - 0.015, i.investReturn, i.investReturn + 0.015, i.investReturn + 0.03];
    const rates = [Math.max(0, i.loanRate - 0.01), i.loanRate, i.loanRate + 0.01, i.loanRate + 0.02].filter((x, k, a) => a.indexOf(x) === k);
    grid = { returns, rates, diff: returns.map((r) => rates.map((lr) => evaluate(i, preserve.downPayment, available, eligible, { investReturn: r, loanRate: lr }).netWorth - evaluate(i, reduce.downPayment, available, eligible, { investReturn: r, loanRate: lr }).netWorth)) };
  }
  const warnings = v.issues.filter((x) => x.level === "warning").map((x) => x.message);
  if (shortfall > 0) warnings.push(`You need at least ${formatINRCompact(minEquity)} (minimum down payment ${formatINRCompact(minDp)} + closing costs and fees) but have ${formatINRCompact(available)} available.`);
  else if (!robust.length) warnings.push("No down payment keeps your reserve intact and survives the adverse case (rate +2 points and 6 months without income). The options shown are feasible but not robust.");
  const edges = ltvBandEdges(i.price).map((e) => ({ label: `Loan crosses ₹${e.loan / 1_00_000} lakh (RBI LTV band edge)`, downPayment: e.downPayment }));
  for (const t of i.rateTiers) { const d = i.price - t.maxLtv * eligible; if (d > 0) edges.push({ label: `Rate tier: LTV ≤ ${formatPct(t.maxLtv, 0)} → ${formatPct(t.rate, 2)}`, downPayment: d }); }
  return envelope("down-payment", {
    ok: true, issues: v.issues, assumptions, warnings, limitations,
    result: { minEquity, available, minDownPayment: minDp, maxDownPayment: maxDp, candidates, standard, band, picks, recommended, proposal, shortfall, priceForFeasibility, breakEvenReturn, grid, edges },
  });
}

export function describeT02(i: DPInput): Assumption[] {
  return [
    { key: "price", label: "Property price / lender value", value: `${formatINR(i.price)} / ${formatINR(i.lenderValuation ?? i.price)}`, source: "Your input" },
    { key: "ltv", label: "Maximum loan", value: i.lenderMaxLtv ? `Lower of RBI band and lender's ${formatPct(i.lenderMaxLtv, 0)}` : "RBI band ceiling", source: RBI_LTV_SOURCE },
    { key: "costs", label: "Closing costs (cash)", value: `${formatINR(i.closingCosts)} + processing fee ${formatPct(i.processingFeeRate, 2)} of the loan`, source: "Your input" },
    { key: "rate", label: "Loan rate", value: i.rateTiers.length ? `Tiered by LTV: ${i.rateTiers.map((t) => `≤${formatPct(t.maxLtv, 0)} → ${formatPct(t.rate, 2)}`).join(", ")}` : `${formatPct(i.loanRate, 2)} for ${i.loanYears} years`, source: "Your quote" },
    { key: "reserve", label: "Emergency reserve target", value: `${i.emergencyMonths} months of essentials + EMIs`, source: "Your choice" },
    { key: "ret", label: "Returns on retained cash", value: `Reserve ${formatPct(i.cashReturn)} after tax; money above it ${formatPct(i.investReturn)} after tax and fees`, source: "Illustrative assumption" },
    { key: "stress", label: "Adverse case for robustness", value: "Rate +2 points from month 13 and no income for months 13–18", source: "Built-in stress test" },
    { key: "tax", label: "Interest tax benefit", value: i.taxSavingRate > 0 ? `${formatPct(i.taxSavingRate)} on interest up to ${formatINR(i.interestCap)} a year (incremental)` : "Not claimed", source: "Your input" },
  ];
}
