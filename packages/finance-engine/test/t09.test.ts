import { describe, it, expect } from "vitest";
import { runT09, T09_DEMO, type FSInput, type Dependent } from "../src/tools/t09-family-support";

const R = (i: Partial<FSInput>) => runT09({ ...T09_DEMO, ...i });
const dep = (p: Partial<Dependent>): Dependent => ({ ...T09_DEMO.dependents[0], careSteps: [], ...p });
const A = (r: ReturnType<typeof runT09>, id: string) => r.result!.arrangements.find((a) => a.id === id)!;

describe("tool 9 — family support", () => {
  it("demo runs for every arrangement with finite numbers", () => {
    const r = R({});
    expect(r.ok).toBe(true);
    for (const a of r.result!.arrangements) { expect(Number.isFinite(a.totalSupport)).toBe(true); expect(Number.isFinite(a.retirementProjected)).toBe(true); }
  });
  it("parents fully self-funded: support equals your minimum commitment only", () => {
    const r = R({ minCommitment: 5_000, horizonYears: 2, dependents: [dep({ monthlyNeed: 20_000, healthcareMonthly: 0, ownIncome: 50_000, sibling: { monthly: 0, reliable: false, endsYear: null } })] });
    expect(A(r, "separate").totalSupport).toBeCloseTo(5_000 * 24, 6);
  });
  it("first-month gap: need 35k − own 5k − reliable sibling 10k = 20k (independent arithmetic)", () => {
    const r = R({ minCommitment: 0 });
    expect(A(r, "separate").firstMonth.support).toBeCloseTo(20_000, 6);
  });
  it("unreliable sibling is excluded and flagged", () => {
    const r = R({ minCommitment: 0, dependents: [dep({ sibling: { monthly: 10_000, reliable: false, endsYear: 5 } })] });
    expect(A(r, "separate").firstMonth.support).toBeCloseTo(30_000, 6);
    expect(r.warnings.join(" ")).toMatch(/isn't marked reliable/);
  });
  it("shared home: dependents' housing saving and shared savings counted once", () => {
    const r = R({ minCommitment: 0 });
    const sh = A(r, "shared").firstMonth;
    expect(sh.support).toBeCloseTo(20_000 - 12_000, 6);
    expect(sh.shared).toBe(6_000);
  });
  it("relatives' property is never added to your wealth (no input changes your pool)", () => {
    const a = R({}), b = R({ dependents: [dep({ ...T09_DEMO.dependents[0], ownSavings: 0 })] });
    expect(A(a, "separate").retirementProjected).toBeCloseTo(A(b, "separate").retirementProjected, 2);
  });
  it("simultaneous care and job shock increases shortfall", () => {
    const base = R({}), s = R({ stress: { careHigher: true, jobLossMonths: 9 } });
    expect(A(s, "separate").minCash).toBeLessThan(A(base, "separate").minCash);
  });
  it("longer support horizon raises total support", () => {
    expect(A(R({ dependents: [dep({ supportYears: 25 })] }), "separate").totalSupport).toBeGreaterThan(A(R({ dependents: [dep({ supportYears: 10 })] }), "separate").totalSupport);
  });
  it("no feasible way to meet the minimum commitment is explicit", () => {
    const r = R({ takeHome: 80_000, essentials: 60_000, liquid: 0, investments: 0, minCommitment: 50_000 });
    expect(r.result!.feasibleMinimum).toBe(false);
    expect(r.warnings.join(" ")).toMatch(/minimum support/);
  });
});
