/**
 * Investment return conventions.
 *
 * A return assumption is { annual, volatility }:
 *   - `annual` is the ANNUALISED GEOMETRIC (compound/median) growth rate, net of fees if `fee` is applied separately.
 *   - `volatility` is the annual standard deviation of LOG returns.
 * Deterministic mode compounds at `annual` exactly. Simulation mode draws monthly log returns
 *   ln(1+R_m) ~ Normal( ln(1+annual)/12 , volatility/sqrt(12) )
 * so the MEDIAN simulated path compounds at `annual` (calibration-tested), and the arithmetic mean is higher
 * by roughly volatility^2/2 per year. This is disclosed in the UI. Returns are bounded above -100%.
 */
export interface ReturnAssumption {
  annual: number;
  volatility: number;
}

export function netOfFee(annualGross: number, annualFee: number): number {
  return (1 + annualGross) * (1 - annualFee) - 1;
}

export function monthlyDeterministic(a: ReturnAssumption | number): number {
  const annual = typeof a === "number" ? a : a.annual;
  if (annual <= -1) throw new RangeError("annual return must exceed -100%");
  return Math.pow(1 + annual, 1 / 12) - 1;
}

export function monthlyFromShock(a: ReturnAssumption, z: number): number {
  const mu = Math.log(1 + a.annual) / 12;
  const sd = a.volatility / Math.sqrt(12);
  return Math.exp(mu + sd * z) - 1;
}

/**
 * Investment account with cost basis, so gains tax at withdrawal/liquidation is computed on realised gains only.
 * `gainsTaxRate` is an illustrative flat effective rate on gains supplied by the user (or 0 for after-tax mode).
 */
export class InvestmentAccount {
  value = 0;
  basis = 0;
  taxPaid = 0;
  constructor(initial = 0, initialBasis?: number) {
    this.value = Math.max(0, initial);
    this.basis = Math.max(0, initialBasis ?? initial);
  }
  contribute(x: number): void {
    if (x <= 0) return;
    this.value += x;
    this.basis += x;
  }
  grow(monthlyReturn: number): void {
    this.value = Math.max(0, this.value * (1 + monthlyReturn));
  }
  gainFraction(): number {
    return this.value > 0 ? Math.max(0, (this.value - this.basis) / this.value) : 0;
  }
  /**
   * Withdraw enough to receive `net` after gains tax. Returns { net, gross, tax } actually achieved
   * (limited by account value). Cost basis reduced proportionally (average-cost method).
   */
  withdrawNet(net: number, gainsTaxRate: number, haircut = 0): { net: number; gross: number; tax: number } {
    if (net <= 0 || this.value <= 0) return { net: 0, gross: 0, tax: 0 };
    const gf = this.gainFraction();
    const perRupee = (1 - haircut) - (1 - haircut) * gf * gainsTaxRate; // net received per rupee of value sold
    if (perRupee <= 0) return { net: 0, gross: 0, tax: 0 };
    let gross = net / perRupee;
    if (gross > this.value) gross = this.value;
    const proceeds = gross * (1 - haircut);
    const tax = proceeds * gf * gainsTaxRate;
    this.basis -= this.basis * (gross / this.value);
    this.value -= gross;
    if (this.value < 1e-6) { this.value = 0; this.basis = 0; }
    this.taxPaid += tax;
    return { net: proceeds - tax, gross, tax };
  }
  /** After-tax value if fully liquidated now. */
  liquidationValue(gainsTaxRate: number, haircut = 0): number {
    const proceeds = this.value * (1 - haircut);
    return proceeds - proceeds * this.gainFraction() * gainsTaxRate;
  }
  clone(): InvestmentAccount {
    const c = new InvestmentAccount();
    c.value = this.value; c.basis = this.basis; c.taxPaid = this.taxPaid;
    return c;
  }
}
