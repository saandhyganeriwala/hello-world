import { describe, it, expect } from "vitest";
import { computeTax, emptyTaxpayer, IN_FY2025_26, IN_TY2026_27, hraExemption, slabTax } from "../src";
import { refTax, handTax } from "@fdl/test-fixtures";

const salaryOnly = (gross: number) => ({ ...emptyTaxpayer(), grossSalary: gross, basicPlusDA: gross * 0.4 });
// Build an input whose taxable income equals `t` exactly in the given regime: use otherIncome with no salary.
const taxableOnly = (t: number) => ({ ...emptyTaxpayer(), otherIncome: t });

describe("slab/rebate/surcharge vs independent Python reference", () => {
  for (const c of refTax.new) it(`new regime taxable ₹${c.taxable}`, () => {
    const r = computeTax(taxableOnly(c.taxable), IN_FY2025_26, "new");
    expect(r.taxableIncome).toBe(c.taxable);
    expect(r.slabTax).toBeCloseTo(c.slab, 2);
    expect(r.rebate).toBeCloseTo(c.rebate, 2);
    expect(r.surcharge).toBeCloseTo(c.surcharge, 2);
    expect(r.totalTax).toBe(c.total);
  });
  for (const c of refTax.old) it(`old regime taxable ₹${c.taxable}`, () => {
    const r = computeTax(taxableOnly(c.taxable), IN_FY2025_26, "old");
    expect(r.slabTax).toBeCloseTo(c.slab, 2);
    expect(r.surcharge).toBeCloseTo(c.surcharge, 2);
    expect(r.totalTax).toBe(c.total);
  });
  for (const c of refTax.oldSenior) it(`old regime senior taxable ₹${c.taxable}`, () => {
    const r = computeTax({ ...taxableOnly(c.taxable), ageBand: "60to79" }, IN_FY2025_26, "old");
    expect(r.totalTax).toBe(c.total);
  });
});

describe("hand-worked salaried cases", () => {
  it("new regime ₹18L salary", () => {
    const r = computeTax(salaryOnly(handTax.new18L.grossSalary), IN_FY2025_26, "new");
    expect(r.taxableIncome).toBe(handTax.new18L.taxable);
    expect(r.totalTax).toBe(handTax.new18L.total);
  });
  const home = (regime: "old" | "new") => computeTax({
    ...salaryOnly(18_00_000), deduction80COther: 50_000,
    properties: [{ use: "self-occupied", annualRentShare: 0, municipalTaxShare: 0, interestPaid: 2_50_000, principalRepaid: 1_00_000, preConstructionInterest: 0, yearOfCompletionIndex: 0, eligibleAdditionalInterest: false }],
  }, IN_FY2025_26, regime);
  it("old regime ₹18L with home loan: interest capped at ₹2L, principal in 80C", () => {
    const r = home("old");
    expect(r.taxableIncome).toBe(handTax.old18LWithHome.taxable);
    expect(r.totalTax).toBe(handTax.old18LWithHome.total);
    expect(r.unused.cap80CRoom).toBe(0);
  });
  it("new regime: self-occupied interest not deductible", () => {
    expect(home("new").totalTax).toBe(handTax.new18LWithHome.total);
  });
  it("marginal relief at ₹12L (new)", () => {
    expect(computeTax(taxableOnly(handTax.newMarginal.taxable), IN_FY2025_26, "new").totalTax).toBe(handTax.newMarginal.total);
  });
  it("salary ₹12.75L is nil under new regime (₹75k standard deduction + rebate)", () => {
    expect(computeTax(salaryOnly(12_75_000), IN_FY2025_26, "new").totalTax).toBe(0);
  });
  it("HRA exemption formula", () => {
    const h = handTax.hra;
    expect(hraExemption({ ...emptyTaxpayer(), basicPlusDA: h.basicPlusDA, hraReceived: h.hraReceived, annualRentPaid: h.rent, hraFiftyPercentCity: h.metro })).toBe(h.exempt);
  });
  it("let-out loss: old regime set-off cap and carry forward; new regime lapses", () => {
    const h = handTax.letOutOld;
    const inp = { ...salaryOnly(20_00_000), properties: [{ use: "let-out" as const, annualRentShare: h.rent, municipalTaxShare: h.municipal, interestPaid: h.interest, principalRepaid: 0, preConstructionInterest: 0, yearOfCompletionIndex: 0, eligibleAdditionalInterest: false }] };
    const o = computeTax(inp, IN_FY2025_26, "old");
    expect(o.housePropertyIncome).toBeCloseTo(h.hp, 6);
    expect(o.housePropertyAllowed).toBeCloseTo(h.setOff, 6);
    expect(o.lossCarriedForward).toBeCloseTo(h.carried, 6);
    const n = computeTax(inp, IN_FY2025_26, "new");
    expect(n.housePropertyAllowed).toBe(0);
    expect(n.lossLapsed).toBeCloseTo(-h.hp, 6);
  });
  it("joint owners computed separately: each gets own ₹2L cap", () => {
    const person = (interest: number) => computeTax({ ...salaryOnly(15_00_000), properties: [{ use: "self-occupied", annualRentShare: 0, municipalTaxShare: 0, interestPaid: interest, principalRepaid: 0, preConstructionInterest: 0, yearOfCompletionIndex: 0, eligibleAdditionalInterest: false }] }, IN_FY2025_26, "old");
    const single = person(4_00_000);
    const a = person(2_00_000);
    expect(single.lines.find((l) => l.key === "soInterest")!.amount).toBe(-2_00_000);
    expect(a.lines.find((l) => l.key === "soInterest")!.amount).toBe(-2_00_000);
  });
  it("under-construction: no deduction until completion; pre-construction 1/5 from completion", () => {
    const uc = computeTax({ ...salaryOnly(15_00_000), properties: [{ use: "under-construction", annualRentShare: 0, municipalTaxShare: 0, interestPaid: 3_00_000, principalRepaid: 1_00_000, preConstructionInterest: 0, yearOfCompletionIndex: 0, eligibleAdditionalInterest: false }] }, IN_FY2025_26, "old");
    expect(uc.housePropertyIncome).toBe(0);
    const done = computeTax({ ...salaryOnly(15_00_000), properties: [{ use: "self-occupied", annualRentShare: 0, municipalTaxShare: 0, interestPaid: 50_000, principalRepaid: 0, preConstructionInterest: 5_00_000, yearOfCompletionIndex: 1, eligibleAdditionalInterest: false }] }, IN_FY2025_26, "old");
    expect(done.housePropertyIncome).toBe(-1_50_000);
  });
  it("tax year 2026-27 rule set is flagged as secondary-sources-only and uses same numeric schedule", () => {
    expect(IN_TY2026_27.reviewStatus).toBe("secondary-sources-only");
    expect(computeTax(salaryOnly(18_00_000), IN_TY2026_27, "new").totalTax).toBe(handTax.new18L.total);
  });
  it("monotonic: tax never decreases as income rises (both regimes, up to 3 Cr)", () => {
    for (const regime of ["new", "old"] as const) {
      let prev = -1;
      for (let t = 0; t <= 3_00_00_000; t += 37_000) {
        const v = computeTax(taxableOnly(t), IN_FY2025_26, regime).totalTax;
        expect(v).toBeGreaterThanOrEqual(prev);
        prev = v;
      }
    }
  });
  it("slabTax piecewise", () => { expect(slabTax(0, IN_FY2025_26.regimes.new.slabs.below60)).toBe(0); });
});
