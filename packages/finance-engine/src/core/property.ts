/**
 * Property and lending rules shared by tools 1, 2, 9 and 10.
 *
 * RBI LTV ceilings for individual housing loans (banks and HFCs), applied to the lender-eligible property value
 * (which excludes stamp duty, registration and similar charges for properties above ₹10 lakh):
 *   loan ≤ ₹30 lakh: 90%   ·   ₹30–75 lakh: 80%   ·   > ₹75 lakh: 75%
 * Source: RBI Master Circular / Master Directions on housing finance; verify lender-specific applicability.
 * Lenders may apply lower caps; the user can enter their actual lender LTV, which then binds if lower.
 */
export const RBI_LTV_BANDS = [
  { maxLoan: 30_00_000, ltv: 0.9 },
  { maxLoan: 75_00_000, ltv: 0.8 },
  { maxLoan: Infinity, ltv: 0.75 },
];
export const RBI_LTV_SOURCE = "RBI housing-finance LTV ceilings for individual housing loans (≤₹30L: 90%, ₹30–75L: 80%, >₹75L: 75%) — verify with your lender";

/** Maximum loan permitted on an eligible property value, honouring the banded RBI ceiling and an optional lender cap.
 *  A candidate from band k is valid only if it actually falls inside band k (above the previous band's limit). */
export function maxLoan(eligibleValue: number, lenderLtv?: number | null): number {
  if (!(eligibleValue > 0)) return 0;
  let best = 0;
  RBI_LTV_BANDS.forEach((b, k) => {
    const prevMax = k === 0 ? 0 : RBI_LTV_BANDS[k - 1].maxLoan;
    const cand = Math.min(b.maxLoan, b.ltv * eligibleValue, (lenderLtv ?? 1) * eligibleValue);
    if (k === 0 || cand > prevMax) best = Math.max(best, cand);
  });
  return best;
}

/** Minimum own contribution towards the price (price − max loan), never below zero. */
export function minDownPayment(price: number, eligibleValue: number, lenderLtv?: number | null): number {
  return Math.max(0, price - Math.min(price, maxLoan(eligibleValue, lenderLtv)));
}

/** Down-payment amounts at which the loan crosses an RBI LTV band edge (rate tiers often change there too). */
export function ltvBandEdges(price: number): { loan: number; downPayment: number }[] {
  return RBI_LTV_BANDS.filter((b) => Number.isFinite(b.maxLoan) && b.maxLoan < price).map((b) => ({ loan: b.maxLoan, downPayment: price - b.maxLoan }));
}

export interface PurchaseCosts {
  stampDutyRate: number;     // fraction of price
  registrationRate: number;  // fraction of price
  brokerageRate: number;     // fraction of price
  otherFixed: number;        // furnishing, legal, moving etc. (rupees)
}
export function upfrontCosts(price: number, c: PurchaseCosts): number {
  return price * (c.stampDutyRate + c.registrationRate + c.brokerageRate) + c.otherFixed;
}
/** Cost of acquisition for capital-gains purposes: price + stamp duty + registration + brokerage (furnishing/moving excluded). */
export function acquisitionCost(price: number, c: PurchaseCosts): number {
  return price * (1 + c.stampDutyRate + c.registrationRate + c.brokerageRate);
}

/**
 * Net proceeds of a property sale on a liquidation basis: sale value less selling costs less capital-gains tax.
 * Long-term (held ≥ 24 months): user-entered LTCG rate (illustratively 12.5% without indexation for transfers after
 * 23 July 2024). Short-term: user's marginal slab rate. Reinvestment exemptions are not modelled.
 */
export function saleProceeds(value: number, sellCostRate: number, basis: number, heldMonths: number, ltcgRate: number, stcgRate: number): { gross: number; costs: number; tax: number; net: number } {
  const costs = value * sellCostRate;
  const gain = value - costs - basis;
  const tax = gain > 0 ? gain * (heldMonths >= 24 ? ltcgRate : stcgRate) : 0;
  return { gross: value, costs, tax, net: value - costs - tax };
}
