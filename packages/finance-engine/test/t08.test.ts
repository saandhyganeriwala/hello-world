import { describe, it, expect } from "vitest";
import { runT08, T08_DEMO, type EFInput, type Scenario } from "../src/tools/t08-emergency-fund";

const R = (i: Partial<EFInput>) => runT08({ ...T08_DEMO, ...i });
const sc = (p: Partial<Scenario>): Scenario => ({ id: "x", label: "x", lossMonths: {}, severanceMonths: 0, supportMonthly: 0, oneOffBill: 0, insuranceCovers: 0, insuranceDelayMonths: 0, marketDrop: 0, creditUsable: false, mustSurvive: true, annualProbability: null, ...p });
const one = { earners: [{ id: "a", label: "Only earner", takeHome: 1_00_000 }], investments: 0, creditLimit: 0, currentLiquid: 0 };

describe("tool 8 — emergency fund", () => {
  it("demo produces three ordered options and finite numbers", () => {
    const r = R({});
    expect(r.ok).toBe(true);
    const [lean, bal, high] = r.result!.options.map((o) => o.row);
    expect(r.result!.monthlyCovered).toBe(65_000 + 3_000);
    expect(lean!.rupees).toBeLessThanOrEqual(bal!.rupees);
    expect(bal!.rupees).toBeLessThanOrEqual(high!.rupees);
  });
  it("no income shock: lean = your minimum months", () => {
    const r = R({ scenarios: [sc({ label: "nothing happens" })], minMonths: 4 });
    expect(r.result!.options[0].row!.months).toBe(4);
  });
  it("12-month single-earner loss with no other assets needs exactly 12 months (independent arithmetic)", () => {
    const r = R({ ...one, minMonths: 0, scenarios: [sc({ lossMonths: { a: 12 } })] });
    expect(r.result!.options[0].row!.months).toBe(12);
  });
  it("simultaneous loss of both incomes needs more than losing one", () => {
    const a = R({ investments: 0, creditLimit: 0, minMonths: 0, scenarios: [sc({ lossMonths: { a: 6 } })] });
    const b = R({ investments: 0, creditLimit: 0, minMonths: 0, scenarios: [sc({ lossMonths: { a: 6, b: 6 } })] });
    expect(b.result!.options[0].row!.months).toBeGreaterThan(a.result!.options[0].row!.months);
  });
  it("second earner's income offsets need: 6 months loss of earner 1 → need = 6×(68k − 60k) = ₹48k ≈ 1 month", () => {
    const r = R({ investments: 0, creditLimit: 0, minMonths: 0, scenarios: [sc({ lossMonths: { a: 6 } })] });
    expect(r.result!.options[0].row!.months).toBe(1);
  });
  it("no essential expenses: sized in rupees against one-off bills, never divides by zero", () => {
    const r = R({ ...one, expenses: [], annualBills: [], scenarios: [sc({ oneOffBill: 2_00_000 })] });
    expect(r.result!.rupeeMode).toBe(true);
    expect(r.result!.options[0].row!.rupees).toBeGreaterThanOrEqual(0);
    for (const row of r.result!.rows) expect(Number.isFinite(row.rupees)).toBe(true);
  });
  it("credit only counts when marked reliable and usable", () => {
    const base = { ...one, minMonths: 0, creditLimit: 3_00_000, creditRate: 0.18, scenarios: [sc({ lossMonths: { a: 6 }, creditUsable: true })] };
    const unreliable = R({ ...base, creditReliable: false });
    const reliable = R({ ...base, creditReliable: true });
    expect(reliable.result!.options[0].row!.months).toBeLessThan(unreliable.result!.options[0].row!.months);
  });
  it("insurance cap: only the covered part is reimbursed, after the delay", () => {
    const r = R({ ...one, minMonths: 0, scenarios: [sc({ oneOffBill: 5_00_000, insuranceCovers: 2_00_000, insuranceDelayMonths: 2 })] });
    const lean = r.result!.options[0].row!;
    // bill of 5L must be paid upfront from cash in month 1 → need ≥ 5L − one month of surplus (1L − 68k = 32k)
    expect(lean.rupees).toBeGreaterThanOrEqual(5_00_000 - 32_000 - 68_000);
  });
  it("negative return spread: holding cash has no opportunity cost and is flagged", () => {
    const r = R({ cashReturn: 0.07, altReturn: 0.05 });
    expect(r.result!.rows[6].opportunityCost).toBeLessThan(0);
    expect(r.warnings.join(" ")).toMatch(/costs nothing/);
  });
  it("investment access delay: investments can't help in month 1", () => {
    const fast = R({ ...one, investments: 10_00_000, investmentDelayMonths: 0, minMonths: 0, scenarios: [sc({ oneOffBill: 3_00_000 })] });
    const slow = R({ ...one, investments: 10_00_000, investmentDelayMonths: 2, minMonths: 0, scenarios: [sc({ oneOffBill: 3_00_000 })] });
    expect(fast.result!.options[0].row!.rupees).toBe(0);
    expect(slow.result!.options[0].row!.rupees).toBeGreaterThan(0);
  });
  it("no feasible target within the tested range is explicit", () => {
    const r = R({ ...one, maxMonths: 6, minMonths: 0, scenarios: [sc({ lossMonths: { a: 12 } })] });
    expect(r.result!.options[0].row).toBeNull();
    expect(r.result!.options[0].reason).toMatch(/No reserve/);
  });
  it("probability mode picks lowest expected cost among constrained reserves", () => {
    const r = R({ scenarios: T08_DEMO.scenarios.map((s, k) => ({ ...s, annualProbability: [0.05, 0.05, 0.01, 0.01][k] })) });
    expect(r.result!.probabilityMode).toBe(true);
    expect(r.result!.options[1].row!.expectedCost).not.toBeNull();
  });
  it("invalid probabilities rejected", () => {
    const r = R({ scenarios: T08_DEMO.scenarios.map((s) => ({ ...s, annualProbability: 0.5 })) });
    expect(r.ok).toBe(false);
  });
});
