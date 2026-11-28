import { describe, it, expect } from "vitest";
import { runT06, T06_DEMO, type TaxRegimeInput, type PersonInput } from "../src/tools/t06-tax-regime";
import { computeTax, emptyTaxpayer, IN_FY2025_26 } from "@fdl/tax-rules";
import { handTax } from "@fdl/test-fixtures";

const R = (i: Partial<TaxRegimeInput>) => runT06({ ...T06_DEMO, ...i });
const P = (p: Partial<PersonInput>): PersonInput => ({ ...T06_DEMO.persons[0], ...p });

describe("tool 6 — tax regime with a home loan", () => {
  it("hand-worked: ₹18L salary, ₹2.5L interest, ₹1L principal, ₹50k other 80C (same counterfactual)", () => {
    const r = R({ counterfactual: "same", persons: [P({ otherIncome: 0, deduction80COther: 50_000, deduction80D: 0, professionalTax: 0, basicPlusDA: 7_20_000 })] });
    const m = r.result!.persons[0].matrix;
    expect(m.oldWith.totalTax).toBe(handTax.old18LWithHome.total);
    expect(m.newWith.totalTax).toBe(handTax.new18LWithHome.total);
    expect(r.result!.persons[0].benefitNew).toBe(0); // self-occupied: no deduction in new regime
  });
  it("incremental benefit = tax without − tax with, same regime (not marginal rate × interest)", () => {
    const r = R({ counterfactual: "same" });
    const p = r.result!.persons[0];
    expect(p.benefitOld).toBe(p.matrix.oldWithout.totalTax - p.matrix.oldWith.totalTax);
    expect(p.benefitOld).toBeLessThan(0.312 * (2_50_000 + 1_00_000)); // cap on interest and shared 80C room
  });
  it("old cap reached: interest beyond ₹2L adds nothing", () => {
    const a = R({ counterfactual: "same", persons: [P({ interestPaid: 2_00_000 })] }), b = R({ counterfactual: "same", persons: [P({ interestPaid: 3_50_000 })] });
    expect(a.result!.persons[0].benefitOld).toBe(b.result!.persons[0].benefitOld);
  });
  it("existing 80C room exhausted: principal adds no benefit", () => {
    const a = R({ counterfactual: "same", persons: [P({ deduction80COther: 1_50_000, principalRepaid: 0 })] });
    const b = R({ counterfactual: "same", persons: [P({ deduction80COther: 1_50_000, principalRepaid: 1_00_000 })] });
    expect(a.result!.persons[0].matrix.oldWith.totalTax).toBe(b.result!.persons[0].matrix.oldWith.totalTax);
  });
  it("let-out loss: old regime sets off up to ₹2L, new regime loss lapses", () => {
    const r = R({ counterfactual: "same", property: { use: "let-out", annualRent: 2_40_000, municipalTax: 10_000, preConstructionInterest: 0, yearOfCompletionIndex: 0 }, persons: [P({ interestPaid: 6_00_000 })] });
    const m = r.result!.persons[0].matrix;
    expect(m.oldWith.housePropertyAllowed).toBe(-2_00_000);
    expect(m.newWith.lossLapsed).toBeGreaterThan(0);
  });
  it("joint owners computed separately: each gets their own ₹2L interest cap", () => {
    const r = R({ counterfactual: "same", persons: [P({ label: "A", interestPaid: 2_00_000, principalRepaid: 50_000, ownershipShare: 0.5 }), P({ label: "B", interestPaid: 2_00_000, principalRepaid: 50_000, ownershipShare: 0.5 })] });
    expect(r.result!.persons.length).toBe(2);
    for (const p of r.result!.persons) expect(p.matrix.oldWith.lines.find((l) => l.key === "soInterest")!.amount).toBe(-2_00_000);
  });
  it("ownership shares above 100% rejected", () => {
    expect(R({ persons: [P({ ownershipShare: 0.7 }), P({ label: "B", ownershipShare: 0.6 })] }).ok).toBe(false);
  });
  it("under-construction: no benefit until completion", () => {
    const r = R({ counterfactual: "same", property: { use: "under-construction", annualRent: 0, municipalTax: 0, preConstructionInterest: 0, yearOfCompletionIndex: 0 } });
    expect(r.result!.persons[0].benefitOld).toBe(0);
  });
  it("business income: exact figures suppressed, manual estimate offered", () => {
    const r = R({ incomeType: "business" });
    expect(r.result!.supported).toBe(false);
    expect(r.result!.manualEstimate).not.toBeNull();
    expect(r.result!.persons.length).toBe(0);
  });
  it("threshold of other deductions at which old wins is a real crossing of the two tax functions", () => {
    const r = R({ counterfactual: "same", persons: [P({ interestPaid: 0, principalRepaid: 0, deduction80COther: 0, deduction80D: 0 })] });
    const c = r.result!.oldWinsAtExtraDeductions!;
    if (c.status === "unique") {
      const x = c.crossings[0];
      const tp = (d: number) => ({ ...emptyTaxpayer(), grossSalary: 18_00_000, basicPlusDA: 7_20_000, professionalTax: 2_500, otherIncome: 20_000, otherOldDeductions: d });
      expect(computeTax(tp(x + 2_000), IN_FY2025_26, "old").totalTax).toBeLessThanOrEqual(computeTax(tp(x + 2_000), IN_FY2025_26, "new").totalTax);
      expect(computeTax(tp(Math.max(0, x - 2_000)), IN_FY2025_26, "old").totalTax).toBeGreaterThanOrEqual(computeTax(tp(Math.max(0, x - 2_000)), IN_FY2025_26, "new").totalTax);
    } else expect(["always-positive", "always-negative", "multiple", "none"]).toContain(c.status);
  });
  it("projection: interest falls as the loan amortises", () => {
    const pr = R({}).result!.projection;
    expect(pr.length).toBe(6);
    expect(pr[5].interest).toBeLessThan(pr[0].interest);
  });
  it("review status is surfaced as a warning", () => {
    expect(R({}).warnings.join(" ")).toMatch(/not yet professionally reviewed/);
  });
});
