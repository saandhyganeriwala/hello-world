import { describe, it, expect } from "vitest";
import { runT01, simulateT01, T01_DEMO, STRESS_CASES, type BRWInput } from "../src/tools/t01-buy-rent-wait";
import { maxLoan, minDownPayment } from "../src/core/property";

const P = (r: ReturnType<typeof runT01>, id: string) => r.result!.paths.find((p) => p.id === id)!;
const frictionless = (over: Partial<BRWInput> = {}): BRWInput => ({
  ...T01_DEMO, events: [], liquidSavings: 40_00_000, stampDutyRate: 0, registrationRate: 0, buyBrokerageRate: 0, furnishing: 0, movingCost: 0,
  maintenanceMonthly: 0, propertyTaxAnnual: 0, insuranceAnnual: 0, depositMonths: 0, rentBrokerageMonths: 0, rent: 0, rentEscalation: 0,
  investFee: 0, gainsTaxRate: 0, sellCostRate: 0, propertyLtcgRate: 0, marginalTaxRate: 0, cashReserve: 0, ...over,
});

describe("property rules", () => {
  it("RBI LTV bands on eligible value", () => {
    expect(maxLoan(1_00_00_000)).toBe(75_00_000);
    expect(maxLoan(95_00_000)).toBe(75_00_000);       // 80% band capped at ₹75L
    expect(maxLoan(1_20_00_000)).toBe(90_00_000);     // 75% band
    expect(maxLoan(30_00_000)).toBe(27_00_000);       // 90% band
    expect(maxLoan(36_00_000)).toBe(30_00_000); // ≤₹30L band allows up to 90% (32.4L) but is capped at ₹30L; 80% band (28.8L) would not exceed ₹30L
  });
  it("lender cap binds when lower", () => {
    expect(maxLoan(1_00_00_000, 0.7)).toBe(70_00_000);
    expect(minDownPayment(1_00_00_000, 1_00_00_000)).toBe(25_00_000);
  });
});

describe("tool 1 — buy, rent or wait", () => {
  it("demo: buy-now infeasible because of the LTV floor plus cash costs; shows the gap and corrective numbers", () => {
    const r = runT01(T01_DEMO);
    expect(r.ok).toBe(true);
    const buy = P(r, "buy");
    expect(buy.feasible).toBe(false);
    expect(r.result!.minDownPayment).toBe(25_00_000);
    expect(r.result!.buyNowShortBy).toBeCloseTo(25_00_000 + 8_00_000 + 2_50_000 - 30_00_000, 0);
    expect(r.result!.affordablePriceNow).toBeLessThan(T01_DEMO.homePrice);
    for (const p of r.result!.paths) for (const s of p.series) expect(Number.isFinite(s.netWorth)).toBe(true);
  });
  it("parity: frictionless world, loan rate = investment return = price growth, zero rent → identical wealth", () => {
    const eff = Math.pow(1 + 0.085 / 12, 12) - 1;
    const r = runT01(frictionless({ investReturn: { annual: eff, volatility: 0 }, priceGrowth: eff, cashReturn: eff }));
    const diff = Math.abs(P(r, "buy").netWorth - P(r, "rent").netWorth);
    expect(P(r, "buy").feasible).toBe(true);
    expect(diff).toBeLessThan(3_000); // EMI rupee rounding only, on a ₹1 crore home over 15 years
  });
  it("no double counting of principal: zero rates/growth, wealth = savings + cumulative net income in every path", () => {
    const r = runT01(frictionless({ loanRate: 0, investReturn: { annual: 0, volatility: 0 }, priceGrowth: 0, cashReturn: 0, incomeGrowth: 0, inflation: 0, horizonYears: 10, delayYears: 3 }));
    const expected = 40_00_000 + 120 * (T01_DEMO.takeHome - T01_DEMO.essentialSpend);
    for (const p of r.result!.paths) expect(p.netWorth).toBeCloseTo(expected, 0);
  });
  it("delayed purchase that can't be funded is reported as a financing failure", () => {
    const r = runT01({ ...T01_DEMO, events: [], liquidSavings: 2_00_000, takeHome: 1_05_000, essentialSpend: 70_000 });
    expect(P(r, "delay").financingFailure).toMatch(/not affordable/);
    expect(P(r, "delay").purchaseMonth).toBeNull();
  });
  it("early forced sale (relocation at month 6) costs the buyer vs renting", () => {
    const base = { ...T01_DEMO, liquidSavings: 50_00_000 };
    const r = runT01({ ...base, events: [{ ...T01_DEMO.events[0], startMonth: 6 }] });
    const noMove = runT01({ ...base, events: [] });
    expect(P(r, "buy").saleMonth).toBe(10);
    expect(P(r, "buy").netWorth - P(r, "rent").netWorth).toBeLessThan(P(noMove, "buy").netWorth - P(noMove, "rent").netWorth);
  });
  it("sale below loan balance: negative equity is paid from savings and flagged", () => {
    const r = runT01({ ...T01_DEMO, liquidSavings: 50_00_000, priceGrowth: -0.15, events: [{ ...T01_DEMO.events[0], startMonth: 24 }] });
    expect(P(r, "buy").negativeEquityAtSale).toBeGreaterThan(0);
    expect(r.warnings.join(" ")).toMatch(/doesn't cover the loan/);
  });
  it("zero return and zero interest produce finite numbers", () => {
    const r = runT01({ ...T01_DEMO, liquidSavings: 50_00_000, loanRate: 0, investReturn: { annual: 0, volatility: 0 }, cashReturn: 0 });
    for (const p of r.result!.paths) expect(Number.isFinite(p.netWorth)).toBe(true);
  });
  it("six months without income: savings run out for a stretched buyer even if long-run wealth is higher", () => {
    const i = { ...T01_DEMO, liquidSavings: 36_00_000, cashReserve: 0, events: [] };
    const s = STRESS_CASES.find((x) => x.id === "income6")!.apply(i);
    const r = runT01(s);
    expect(P(r, "buy").feasible).toBe(true);
    expect(P(r, "buy").minLiquid).toBeLessThan(P(r, "rent").minLiquid);
  });
  it("break-even stay duration is reported for a feasible purchase", () => {
    const r = runT01({ ...T01_DEMO, liquidSavings: 50_00_000, priceGrowth: 0.07, events: [] });
    expect(["from", "never", "multiple"]).toContain(r.result!.breakEvenStay.status);
    if (r.result!.breakEvenStay.status === "from") expect(r.result!.breakEvenStay.month!).toBeGreaterThan(12); // transaction costs take time to recover
  });
  it("simulation reproducible with seed; common paths", async () => {
    const i = { ...T01_DEMO, liquidSavings: 50_00_000 };
    const a = await simulateT01(i, { runs: 60, seed: 3 });
    const b = await simulateT01(i, { runs: 60, seed: 3 });
    expect(a).toEqual(b);
    expect(a.byPath.rent.netWorth.p10).toBeLessThanOrEqual(a.byPath.rent.netWorth.p90);
  });
  it("invalid inputs are reported", () => {
    const r = runT01({ ...T01_DEMO, homePrice: 0, delayYears: 20 });
    expect(r.ok).toBe(false);
  });
});
