/**
 * Loan mathematics. Internally all balances are integer PAISE so the ledger identity
 *   closing = opening + interest - scheduledPrincipalAndInterest - prepayment
 * holds exactly. Monthly interest = round(balance * r/12) on the opening balance (reducing balance).
 *
 * Conventions (see docs/methodology/conventions.md):
 *  - Quoted nominal annual rate, monthly rate r/12 unless an override is supplied.
 *  - EMI = P*i/(1-(1+i)^-n); zero-rate EMI = P/n. EMI rounded UP to the next rupee by default
 *    (lenders typically round EMI; rounding up guarantees payoff within tenure). Final payment is capped
 *    at balance + interest.
 *  - Floating-rate resets: "tenure" (keep EMI, change tenure — the most common Indian lender default)
 *    or "emi" (keep tenure, recompute EMI). If keeping EMI would breach the maximum tenure or cause negative
 *    amortisation, EMI is recomputed to finish by the maximum tenure and the event is flagged.
 *  - Prepayment: applied after the month's EMI. "reduce-tenure" keeps EMI; "reduce-emi" recomputes EMI over
 *    the remaining scheduled months. Prepayment above the outstanding balance is capped; the excess is
 *    reported as `unusedPrepayment` (stays with the borrower as cash).
 *  - Prepayment charges are a user-entered percentage of the amount prepaid; never silently assumed zero.
 */

export function emi(principal: number, monthlyRate: number, months: number): number {
  if (!(months > 0)) throw new RangeError("months must be > 0");
  if (principal <= 0) return 0;
  if (monthlyRate < 0) throw new RangeError("monthly rate must be >= 0");
  if (monthlyRate === 0) return principal / months;
  return (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months));
}

/** Months needed to repay `balance` at payment `payment` (Infinity if payment does not cover interest). */
export function monthsToRepay(balance: number, monthlyRate: number, payment: number): number {
  if (balance <= 0) return 0;
  if (payment <= 0) return Infinity;
  if (monthlyRate === 0) return Math.ceil(balance / payment - 1e-9);
  const interest = balance * monthlyRate;
  if (payment <= interest) return Infinity;
  const n = -Math.log(1 - (balance * monthlyRate) / payment) / Math.log(1 + monthlyRate);
  return Math.ceil(n - 1e-9);
}

/** Solve outstanding principal from EMI, rate and remaining months. */
export function principalFromEmi(payment: number, monthlyRate: number, months: number): number {
  if (monthlyRate === 0) return payment * months;
  return (payment * (1 - Math.pow(1 + monthlyRate, -months))) / monthlyRate;
}

/** Solve the monthly rate implied by principal, EMI and months (bisection). Returns null if inconsistent. */
export function rateFromEmi(principal: number, payment: number, months: number): number | null {
  if (principal <= 0 || payment <= 0 || months <= 0) return null;
  if (payment * months < principal - 0.5) return null; // would need a negative rate
  if (Math.abs(payment * months - principal) < 0.5) return 0;
  let lo = 0, hi = 1; // up to 100%/month
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    const p = emi(principal, mid, months);
    if (p > payment) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

export type ResetMode = "tenure" | "emi";
export type PrepayMode = "reduce-tenure" | "reduce-emi";

export interface LoanSpec {
  principal: number;           // outstanding principal, rupees
  annualRate: number;          // nominal annual, e.g. 0.085
  months: number;              // remaining tenure
  /** Optional explicit EMI (e.g. from statement). If omitted, computed. */
  emi?: number;
  /** Override monthly rate convention (lender-specific). */
  monthlyRateOverride?: number;
  rateChanges?: { month: number; annualRate: number }[]; // month index (1-based) from which new rate applies
  resetMode?: ResetMode;
  /** Absolute maximum number of months from now the loan may run (age/maturity limit). Default = months. */
  maxMonths?: number;
  prepayments?: { month: number; amount: number }[];
  prepayMode?: PrepayMode;
  /** Prepayment charge as fraction of amount prepaid (e.g. 0.02). Charged in addition to the prepayment. */
  prepaymentFeeRate?: number;
  /** Round EMI up to the next rupee (default true). */
  roundEmi?: boolean;
}

export interface LoanRow {
  month: number;
  opening: number;
  annualRate: number;
  interest: number;
  payment: number;        // scheduled payment actually made (≤ EMI on final month)
  principal: number;      // principal part of scheduled payment
  prepayment: number;     // prepaid principal
  prepaymentFee: number;
  /** Prepayment requested this month above the outstanding balance (returned to borrower as cash). */
  unusedPrepayment: number;
  closing: number;
  emi: number;            // EMI in force for this month
}

export interface LoanSchedule {
  rows: LoanRow[];
  initialEmi: number;
  totalInterest: number;
  totalPayments: number;     // scheduled payments (incl. final capped one)
  totalPrepaid: number;
  totalFees: number;
  payoffMonth: number | null; // month in which balance reached 0
  unusedPrepayment: number;   // prepayment requested above outstanding balance
  flags: { negativeAmortization: boolean; maturityLimitHit: boolean; emiRecomputedOnReset: number[] };
}

const P = (r: number) => Math.round(r * 100);
const R = (p: number) => p / 100;

function emiPaise(balancePaise: number, i: number, n: number, roundUp: boolean): number {
  const e = emi(balancePaise / 100, i, Math.max(1, n));
  return roundUp ? Math.ceil(e - 1e-9) * 100 : Math.round(e * 100);
}

/**
 * Build a month-by-month schedule. Runs until payoff or `horizonMonths` (default: maxMonths).
 */
export function amortize(spec: LoanSpec, horizonMonths?: number): LoanSchedule {
  const roundUp = spec.roundEmi !== false;
  const maxMonths = Math.max(spec.maxMonths ?? spec.months, spec.months);
  const horizon = horizonMonths ?? maxMonths;
  const rateAt = (annual: number) => (spec.monthlyRateOverride !== undefined ? spec.monthlyRateOverride : annual / 12);
  let annual = spec.annualRate;
  let i = rateAt(annual);
  let bal = P(spec.principal);
  let currentEmi = spec.emi !== undefined ? P(spec.emi) : emiPaise(bal, i, spec.months, roundUp);
  const initialEmi = currentEmi;
  let scheduledEnd = spec.months; // month by which loan is scheduled to end
  const resetMode = spec.resetMode ?? "tenure";
  const prepayMode = spec.prepayMode ?? "reduce-tenure";
  const feeRate = spec.prepaymentFeeRate ?? 0;
  const changes = [...(spec.rateChanges ?? [])].sort((a, b) => a.month - b.month);
  const prepays = new Map<number, number>();
  for (const p of spec.prepayments ?? []) if (p.amount > 0) prepays.set(p.month, (prepays.get(p.month) ?? 0) + P(p.amount));

  const rows: LoanRow[] = [];
  const flags = { negativeAmortization: false, maturityLimitHit: false, emiRecomputedOnReset: [] as number[] };
  let totalInterest = 0, totalPayments = 0, totalPrepaid = 0, totalFees = 0, unused = 0;
  let payoffMonth: number | null = bal <= 0 ? 0 : null;

  for (let m = 1; m <= horizon && bal > 0; m++) {
    // Rate reset effective from this month
    const ch = changes.filter((c) => c.month === m);
    if (ch.length) {
      annual = ch[ch.length - 1].annualRate;
      i = rateAt(annual);
      const remainingScheduled = Math.max(1, scheduledEnd - m + 1);
      const remainingMax = Math.max(1, maxMonths - m + 1);
      if (resetMode === "emi") {
        currentEmi = emiPaise(bal, i, remainingScheduled, roundUp);
      } else {
        const need = monthsToRepay(R(bal), i, R(currentEmi));
        if (!Number.isFinite(need) || need > remainingMax) {
          flags.maturityLimitHit = true;
          if (bal * i >= currentEmi) flags.negativeAmortization = true;
          currentEmi = emiPaise(bal, i, remainingMax, roundUp);
          flags.emiRecomputedOnReset.push(m);
          scheduledEnd = maxMonths;
        } else {
          scheduledEnd = m - 1 + need;
        }
      }
    }
    const opening = bal;
    const interest = Math.round(bal * i);
    let payment = Math.min(currentEmi, bal + interest);
    const principalPart = payment - interest;
    if (principalPart < 0) flags.negativeAmortization = true;
    bal = bal + interest - payment;
    // prepayment
    let pre = prepays.get(m) ?? 0;
    let fee = 0, rowUnused = 0;
    if (pre > 0) {
      if (pre > bal) { rowUnused = pre - bal; unused += rowUnused; pre = bal; }
      fee = Math.round(pre * feeRate);
      bal -= pre;
      if (bal > 0 && prepayMode === "reduce-emi") {
        currentEmi = emiPaise(bal, i, Math.max(1, scheduledEnd - m), roundUp);
      } else if (bal > 0) {
        scheduledEnd = m + monthsToRepay(R(bal), i, R(currentEmi));
      }
    }
    totalInterest += interest; totalPayments += payment; totalPrepaid += pre; totalFees += fee;
    rows.push({
      month: m, opening: R(opening), annualRate: annual, interest: R(interest), payment: R(payment),
      principal: R(principalPart), prepayment: R(pre), prepaymentFee: R(fee), unusedPrepayment: R(rowUnused), closing: R(bal), emi: R(currentEmi),
    });
    if (bal <= 0 && payoffMonth === null) payoffMonth = m;
  }
  // prepayments scheduled after payoff are entirely unused
  for (const [m, amt] of prepays) if (payoffMonth !== null && m > payoffMonth) unused += amt;

  return {
    rows, initialEmi: R(initialEmi), totalInterest: R(totalInterest), totalPayments: R(totalPayments),
    totalPrepaid: R(totalPrepaid), totalFees: R(totalFees), payoffMonth, unusedPrepayment: R(unused), flags,
  };
}

/** Outstanding balance after `k` scheduled payments, closed form (no rounding) — used for cross-checks. */
export function balanceAfter(principal: number, monthlyRate: number, months: number, k: number): number {
  if (monthlyRate === 0) return Math.max(0, principal - (principal / months) * k);
  const e = emi(principal, monthlyRate, months);
  const g = Math.pow(1 + monthlyRate, k);
  return Math.max(0, principal * g - e * (g - 1) / monthlyRate);
}
