import { describe, it, expect } from "vitest";
import { runT07, simulateT07, T07_DEMO, type PrepayInput } from "../src/tools/t07-prepay-or-invest";
import { refT07 } from "@fdl/test-fixtures";

const base: PrepayInput = { ...T07_DEMO };
const S = (r: ReturnType<typeof runT07>, id: string) => r.result!.strategies.find((s) => s.id === id)!;

describe("tool 7 — prepay vs invest", () => {
  it("demo runs and produces all strategies with equal budget", () => {
    const r = runT07(base);
    expect(r.ok).toBe(true);
    expect(r.result!.strategies.map((s) => s.id)).toEqual(["invest", "p25", "p50", "p75", "prepay"]);
    for (const s of r.result!.strategies) { expect(Number.isFinite(s.netWorth)).toBe(true); expect(s.netWorth).not.toBeNaN(); }
  });
  it("matches the independent Python reference (demo)", () => {
    const c = refT07.case;
    const r = runT07({ ...base, outstanding: c.P, annualRate: +c.annual, remainingMonths: c.months, lumpSum: c.lump, monthlyExtra: c.extra,
      investReturn: { annual: +c.ret, volatility: 0.16 }, annualFee: +c.fee, gainsTaxRate: +c.gtax, horizonYears: c.H / 12, liquidCash: c.lump + 600000 });
    expect(S(r, "invest").netWorth).toBeCloseTo(refT07.expected.invest, -1);
    expect(S(r, "prepay").netWorth).toBeCloseTo(refT07.expected.prepay, -1);
  });
  it("matches the independent Python reference (monthly extra, horizon before payoff)", () => {
    const c = refT07.case2;
    const r = runT07({ ...base, outstanding: c.P, annualRate: +c.annual, remainingMonths: c.months, lumpSum: c.lump, monthlyExtra: c.extra,
      investReturn: { annual: +c.ret, volatility: 0.16 }, annualFee: +c.fee, gainsTaxRate: +c.gtax, horizonYears: c.H / 12, liquidCash: 10_00_000 });
    expect(S(r, "invest").netWorth).toBeCloseTo(refT07.expected2.invest, -1);
    expect(S(r, "prepay").netWorth).toBeCloseTo(refT07.expected2.prepay, -1);
  });
  it("parity: investment return equal to the loan's effective rate, no taxes or fees → near-identical wealth", () => {
    const eff = Math.pow(1 + 0.085 / 12, 12) - 1;
    const r = runT07({ ...base, investReturn: { annual: eff, volatility: 0.1 }, annualFee: 0, returnIsAfterTax: true, taxMarginalRate: 0, horizonYears: 20 });
    const diff = Math.abs(S(r, "invest").netWorth - S(r, "prepay").netWorth);
    expect(diff).toBeLessThan(2_000); // paise/EMI rounding only, on a ₹50L loan
    expect(r.result!.breakEvenReturn.crossings[0]).toBeCloseTo(eff, 2);
  });
  it("cash conservation identity at zero return: NW = lump + H×budget − P0 − interest − fees (every strategy)", () => {
    const inp = { ...base, investReturn: { annual: 0, volatility: 0 }, annualFee: 0, gainsTaxRate: 0, monthlyExtra: 7_000, prepaymentFeeRate: 0.01, feeBasis: "confirmed" as const, horizonYears: 12 };
    const r = runT07(inp);
    const H = 144;
    for (const s of r.result!.strategies) {
      const expected = r.result!.deployable + H * r.result!.budget - inp.outstanding - s.interestPaid - s.feesPaid;
      expect(s.netWorth).toBeCloseTo(expected, 0);
    }
  });
  it("0% loan interest: investing at a positive return builds more wealth", () => {
    const r = runT07({ ...base, annualRate: 0 });
    expect(S(r, "invest").netWorth).toBeGreaterThan(S(r, "prepay").netWorth);
    expect(S(r, "prepay").interestPaid).toBe(0);
  });
  it("lump sum above outstanding principal: loan closes, excess stays as investable cash", () => {
    const r = runT07({ ...base, outstanding: 3_00_000, remainingMonths: 36, lumpSum: 5_00_000, liquidCash: 20_00_000 });
    const pre = S(r, "prepay");
    expect(pre.debtFreeMonth).toBe(1);
    expect(pre.investments).toBeGreaterThan(0);
    expect(pre.outstanding).toBe(0);
  });
  it("reduce-EMI vs reduce-tenure: tenure reduction saves more interest", () => {
    const a = runT07({ ...base, prepayMode: "reduce-tenure" });
    const b = runT07({ ...base, prepayMode: "reduce-emi" });
    expect(S(a, "prepay").interestPaid).toBeLessThan(S(b, "prepay").interestPaid);
    expect(S(a, "prepay").debtFreeMonth!).toBeLessThan(S(b, "prepay").debtFreeMonth ?? Infinity);
  });
  it("tax shield is capped: 30% marginal on ₹2L cap ⇒ ≤ ₹60k per year", () => {
    const r = runT07({ ...base, taxMarginalRate: 0.3, interestDeductionCap: 2_00_000, horizonYears: 1 });
    expect(S(r, "invest").taxSaved).toBeCloseTo(60_000, 0);
  });
  it("prepayment charge lowers the prepay outcome", () => {
    const a = runT07(base);
    const b = runT07({ ...base, prepaymentFeeRate: 0.02, feeBasis: "confirmed" });
    expect(S(b, "prepay").feesPaid).toBeCloseTo((5_00_000 / 1.02) * 0.02, 0); // charge funded from the same ₹5L
    expect(S(b, "prepay").netWorth).toBeLessThan(S(a, "prepay").netWorth);
    expect(S(b, "invest").netWorth).toBeCloseTo(S(a, "invest").netWorth, 6);
  });
  it("early equity drawdown hurts investing, not prepaying", () => {
    const a = runT07(base);
    const b = runT07({ ...base, equityShock: { month: 3, drop: 0.3 } });
    expect(S(b, "invest").netWorth).toBeLessThan(S(a, "invest").netWorth);
  });
  it("low discipline: freed EMI is consumed, not counted as wealth", () => {
    const a = runT07(base);
    const b = runT07({ ...base, discipline: "consume" });
    expect(S(b, "prepay").consumed).toBeGreaterThan(0);
    expect(S(b, "prepay").netWorth).toBeLessThan(S(a, "prepay").netWorth);
  });
  it("reserve floor limits deployable amount and warns", () => {
    const r = runT07({ ...base, liquidCash: 8_00_000, reserveFloor: 6_00_000 });
    expect(r.result!.deployable).toBe(2_00_000);
    expect(r.result!.lumpExceedsReserve).toBe(true);
    expect(r.warnings.join(" ")).toMatch(/reserve floor/);
  });
  it("expense shock with no liquidity records an unfunded shortfall instead of hiding it", () => {
    const r = runT07({ ...base, expenseShock: { month: 6, amount: 20_00_000 } });
    expect(S(r, "prepay").shortfall).toBeGreaterThan(0);
  });
  it("rate +2 points raises interest for all", () => {
    const a = runT07(base), b = runT07({ ...base, rateShock: { fromMonth: 1, deltaRate: 0.02 } });
    expect(S(b, "invest").interestPaid).toBeGreaterThan(S(a, "invest").interestPaid);
  });
  it("invalid input reports errors and no result", () => {
    const r = runT07({ ...base, outstanding: -1, lumpSum: 0, monthlyExtra: 0 });
    expect(r.ok).toBe(false);
    expect(r.result).toBeNull();
    expect(r.issues.length).toBeGreaterThan(0);
  });
  it("EMI reconciliation: stated EMI that differs from implied gets a note", () => {
    const r = runT07({ ...base, currentEmi: 55_000 });
    expect(r.result!.reconciliationNote).toMatch(/differs/);
    expect(r.result!.derivedMonths).toBeLessThan(180);
  });
  it("simulation is reproducible with the same seed and uses common paths", async () => {
    const a = await simulateT07(base, { runs: 200, seed: 9 });
    const b = await simulateT07(base, { runs: 200, seed: 9 });
    expect(a).toEqual(b);
    expect(a.investBeatsPrepay).toBeGreaterThanOrEqual(0);
    expect(a.byStrategy.invest.netWorth.p10).toBeLessThanOrEqual(a.byStrategy.invest.netWorth.p90);
    // prepay-all has no investment until payoff; its spread must be narrower than invest-all's
    const spread = (k: string) => a.byStrategy[k].netWorth.p90 - a.byStrategy[k].netWorth.p10;
    expect(spread("prepay")).toBeLessThan(spread("invest"));
  });
  it("identical strategies on identical paths give identical results (custom split = 50%)", () => {
    const r = runT07({ ...base, customSplit: 0.5 });
    expect(r.result!.strategies.find((s) => s.id === "custom")).toBeUndefined(); // de-duplicated
  });
});
