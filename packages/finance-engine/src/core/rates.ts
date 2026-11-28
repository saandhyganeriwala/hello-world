/**
 * Rate conventions (documented in docs/methodology/conventions.md):
 *  - Market/investment/inflation rates are ANNUAL EFFECTIVE rates. Monthly = (1+r)^(1/12) - 1.
 *  - Quoted loan rates are NOMINAL ANNUAL, compounded monthly: monthly = r/12 (contractual convention in India).
 */

export function assertRateDomain(r: number, name = "rate"): void {
  if (!Number.isFinite(r) || r <= -1) throw new RangeError(`${name} must be a finite number greater than -100%`);
}

export function effectiveAnnualToMonthly(r: number): number {
  assertRateDomain(r);
  return Math.pow(1 + r, 1 / 12) - 1;
}

export function monthlyToEffectiveAnnual(m: number): number {
  assertRateDomain(m);
  return Math.pow(1 + m, 12) - 1;
}

export function nominalAnnualToMonthly(r: number): number {
  if (!Number.isFinite(r) || r < 0) throw new RangeError("loan rate must be >= 0");
  return r / 12;
}

/** Growth factor for `months` at an annual effective rate. */
export function growthFactor(annualEffective: number, months: number): number {
  assertRateDomain(annualEffective);
  return Math.pow(1 + annualEffective, months / 12);
}

/** Future cost of a goal priced in today's rupees. Inflation applied exactly once. */
export function futureCost(todayCost: number, annualInflation: number, years: number): number {
  return todayCost * growthFactor(annualInflation, years * 12);
}

/** Convert a nominal amount at month `month` into today's rupees. */
export function toTodaysRupees(nominal: number, annualInflation: number, month: number): number {
  return nominal / growthFactor(annualInflation, month);
}

/** Present value of a nominal amount at month `month` using an annual effective discount rate. */
export function presentValue(amount: number, annualDiscount: number, month: number): number {
  return amount / growthFactor(annualDiscount, month);
}

/** Real rate from nominal and inflation (Fisher, exact). */
export function realRate(nominal: number, inflation: number): number {
  return (1 + nominal) / (1 + inflation) - 1;
}
