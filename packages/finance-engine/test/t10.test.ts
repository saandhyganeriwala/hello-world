import { describe, it, expect } from "vitest";
import { runT10, simulateT10, T10_DEMO, type PVFInput } from "../src/tools/t10-property-vs-financial";

const R = (i: Partial<PVFInput>) => runT10({ ...T10_DEMO, ...i });
const O = (r: ReturnType<typeof runT10>, id: string) => r.result!.options.find((o) => o.id === id)!;
const frictionless: Partial<PVFInput> = { stampRate: 0, registrationRate: 0, brokerageRate: 0, furnishing: 0, monthlyRent: 0, managementFee: 0, maintenanceMonthly: 0, propertyTaxAnnual: 0, insuranceAnnual: 0, renovation: null, sellCostRate: 0, ltcgRate: 0, marginalRate: 0, finGainsTax: 0, capital: 1_00_00_000, price: 80_00_000 };

describe("tool 10 — property vs financial assets", () => {
  it("demo: all-cash infeasible with ₹35L, levered feasible, financial always feasible", () => {
    const r = R({});
    expect(O(r, "cash-property").feasible).toBe(false);
    expect(O(r, "levered-property").feasible).toBe(true);
    expect(O(r, "financial").feasible).toBe(true);
  });
  it("parity: frictionless all-cash property with price growth = financial return and zero rent matches financial assets", () => {
    const r = R({ ...frictionless, priceGrowth: 0.08, finReturn: 0.08 });
    expect(O(r, "cash-property").wealth).toBeCloseTo(O(r, "financial").wealth, 0);
  });
  it("conservation at zero growth/returns (no double counting of rent or loan repayment)", () => {
    const i = { ...frictionless, monthlyRent: 20_000, priceGrowth: 0, finReturn: 0, rentEscalation: 0, vacancyMonthsPerYear: 0, goalYears: 5 } as Partial<PVFInput>;
    const r = R(i);
    const H = 60;
    // all-cash: wealth = capital + H×budget + rent received (property value unchanged and fully counted once)
    const fin = O(r, "financial");
    expect(fin.wealth).toBeCloseTo(1_00_00_000 + H * 20_000, 0);
    const cash = O(r, "cash-property");
    expect(cash.wealth).toBeCloseTo(1_00_00_000 + H * 20_000 + H * 20_000, 0);
  });
  it("zero rent and no appreciation make property clearly worse", () => {
    const r = R({ stress: { zeroRent: true, noGrowth: true } });
    expect(O(r, "levered-property").wealth).toBeLessThan(O(r, "financial").wealth);
  });
  it("negative equity possible when prices fall: liquidatable wealth below paper and loan", () => {
    const r = R({ priceGrowth: -0.1 });
    const lev = O(r, "levered-property");
    expect(lev.wealth).toBeLessThan(O(r, "financial").wealth);
    expect(lev.wealth).toBeLessThan(lev.paperWealth);
  });
  it("prolonged vacancy creates cash-flow deficits that are recorded", () => {
    const r = R({ monthlyBudget: 0, capital: 30_00_000, downPayment: 20_00_000, stress: { vacancy12: true } });
    const lev = O(r, "levered-property");
    expect(lev.deficitMonths).toBeGreaterThan(0);
  });
  it("forced quick sale at the deadline lowers property wealth", () => {
    expect(O(R({ stress: { forcedSale: true } }), "levered-property").wealth).toBeLessThan(O(R({}), "levered-property").wealth);
  });
  it("no feasible loan when capital is below minimum equity; shows capital needed", () => {
    const r = R({ capital: 10_00_000 });
    expect(O(r, "levered-property").feasible).toBe(false);
    expect(r.result!.capitalNeeded).toBeCloseTo(16_00_000 + 0.08 * 80_00_000 + 2_00_000, 0);
  });
  it("IRR reported honestly (status present) and NPV finite", () => {
    const lev = O(R({}), "levered-property");
    expect(["unique", "multiple", "none"]).toContain(lev.irr!.status);
    expect(Number.isFinite(lev.npv!)).toBe(true);
  });
  it("under-construction is explicitly unsupported", () => {
    expect(R({ status: "under-construction" }).result!.unsupported).toMatch(/completed property only/);
  });
  it("simulation reproducible", async () => {
    const a = await simulateT10(T10_DEMO, { runs: 80, seed: 2 }), b = await simulateT10(T10_DEMO, { runs: 80, seed: 2 });
    expect(a).toEqual(b);
  });
});
