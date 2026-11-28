import { describe, it, expect } from "vitest";
import { runT03, T03_DEMO, type WindfallInput } from "../src/tools/t03-windfall";

const R = (i: Partial<WindfallInput>) => runT03({ ...T03_DEMO, ...i });
const S = (r: ReturnType<typeof runT03>, id: string) => r.result!.strategies.find((s) => s.id === id)!;

describe("tool 3 — windfall", () => {
  it("every strategy allocates exactly the available amount (no double earmarking)", () => {
    const r = R({ commitments: [{ id: "c", label: "Car", amount: 3_00_000, months: 6 }] });
    for (const s of r.result!.strategies) {
      const sum = s.totals.commitments + s.totals.reserve + s.totals.debt + s.totals.goals + s.totals.longTerm + s.alloc.unassigned;
      expect(sum).toBeCloseTo(r.result!.available, 2);
      for (const v of [s.totals.commitments, s.totals.reserve, s.totals.debt, s.totals.goals, s.totals.longTerm]) expect(v).toBeGreaterThanOrEqual(0);
    }
  });
  it("demo: reserve gap filled first, debt-first clears the 14% loan including the 3% fee", () => {
    const r = R({});
    expect(r.result!.needs.reserveGap).toBe(60_000); // 6 × 60k − 3L existing
    const d = S(r, "debt");
    expect(d.totals.reserve).toBe(60_000);
    expect(d.totals.debt).toBeCloseTo(5_00_000 * 1.03, 2);
    expect(d.interestSaved).toBeGreaterThan(0);
    expect(d.monthlyPaymentsFreed).toBe(17_000);
  });
  it("goal top-up equals present value of inflated target at the goal mix return (independent arithmetic)", () => {
    const r = R({});
    const g = S(r, "goals");
    const target = 10_00_000 * Math.pow(1.08, 3);
    const rMix = 0.5 * 0.05 + 0.5 * 0.065;
    expect(g.alloc.goals.edu).toBeCloseTo(target / Math.pow(1 + rMix, 3), 0);
    expect(g.goalCoverage[0].coverage).toBeCloseTo(1, 6);
  });
  it("tax exceeding the amount leaves nothing to allocate and says so", () => {
    const r = R({ isGross: true, taxEstimate: 30_00_000 });
    expect(r.result!.available).toBeLessThanOrEqual(0);
    expect(r.result!.strategies.length).toBe(0);
    expect(r.warnings.join(" ")).toMatch(/use up the whole amount/);
  });
  it("no debt and no goals: everything after reserve goes long-term", () => {
    const r = R({ debts: [], goals: [] });
    for (const s of r.result!.strategies) expect(s.totals.longTerm).toBeCloseTo(25_00_000 - 60_000, 2);
  });
  it("overlapping goal funds: earmarked money already covering the goal means no new allocation", () => {
    const r = R({ goals: [{ ...T03_DEMO.goals[0], earmarked: 20_00_000 }] });
    expect(S(r, "goals").alloc.goals.edu).toBe(0);
  });
  it("locked assets never enter the available amount", () => {
    expect(R({ lockedAssets: 50_00_000 }).result!.available).toBe(R({ lockedAssets: 0 }).result!.available);
  });
  it("user locks exceeding funds are rejected with a message", () => {
    const r = R({ custom: { commitments: 0, reserve: 10_00_000, debt: 10_00_000, goals: 10_00_000, longTerm: 0 } });
    expect(r.result!.strategies.find((s) => s.id === "custom")).toBeUndefined();
    expect(r.warnings.join(" ")).toMatch(/more than the/);
  });
  it("custom allocation within funds keeps the remainder unassigned and visible", () => {
    const r = R({ custom: { commitments: 0, reserve: 60_000, debt: 0, goals: 0, longTerm: 10_00_000 } });
    expect(S(r, "custom").alloc.unassigned).toBeCloseTo(25_00_000 - 10_60_000, 2);
  });
  it("gross bonus with no tax entered warns", () => {
    expect(R({ isGross: true, taxEstimate: 0 }).warnings.join(" ")).toMatch(/usually taxable/);
  });
  it("mixes must sum to 100%", () => {
    expect(R({ longTermMix: { liquid: 0.5, debt: 0.5, equity: 0.5, gold: 0 } }).ok).toBe(false);
  });
  it("staging comparison runs and is reproducible", () => {
    const a = R({ stageMonths: 12 }).result!.staging!, b = R({ stageMonths: 12 }).result!.staging!;
    expect(a).toEqual(b);
    expect(a.staged.p90 - a.staged.p10).toBeLessThan(a.immediate.p90 - a.immediate.p10);
  });
});
