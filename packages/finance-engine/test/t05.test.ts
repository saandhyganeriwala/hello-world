import { describe, it, expect } from "vitest";
import { runT05, simulateT05, T05_DEMO, retirementCorpus, type MGInput, type MGoal } from "../src/tools/t05-multi-goal";

const R = (i: Partial<MGInput>) => runT05({ ...T05_DEMO, ...i });
const goal = (p: Partial<MGoal>): MGoal => ({ id: "g", label: "Goal", amount: 10_00_000, inTodaysRupees: false, inflation: 0, years: 5, earmarked: 0, essential: false, priority: 3, minAcceptable: 0, flexYears: 0, ...p });
const flat = { classReturn: { growth: 0, balanced: 0, conservative: 0 }, contributionGrowth: 0, currentLiquid: 0, emergencyTarget: 0 };

describe("tool 5 — multi-goal", () => {
  it("demo runs for all five policies", () => {
    const r = R({});
    expect(r.ok).toBe(true);
    expect(r.result!.policies.length).toBe(5);
    for (const p of r.result!.policies) for (const o of p.outcomes) { expect(Number.isFinite(o.projected)).toBe(true); expect(o.projected).toBeGreaterThanOrEqual(0); }
  });
  it("zero return: required contribution = target ÷ months; funded exactly (independent arithmetic)", () => {
    const r = R({ ...flat, takeHome: 1_00_000, mandatory: 50_000, goals: [goal({ amount: 6_00_000, years: 1 })] });
    const o = r.result!.selected.outcomes[0];
    expect(o.firstYearMonthly).toBeCloseTo(50_000, 6);
    expect(o.projected).toBeCloseTo(6_00_000, 4);
  });
  it("surplus zero: only earmarked money funds goals; flagged", () => {
    const r = R({ ...flat, takeHome: 50_000, mandatory: 50_000, goals: [goal({ amount: 6_00_000, earmarked: 2_00_000, years: 2 })] });
    expect(r.result!.selected.outcomes[0].projected).toBeCloseTo(2_00_000, 4);
    expect(r.warnings.join(" ")).toMatch(/no monthly surplus/);
  });
  it("goal due today settles from existing earmark with no contribution", () => {
    const r = R({ ...flat, goals: [goal({ amount: 1_00_000, earmarked: 1_50_000, years: 0 })] });
    const o = r.result!.selected.outcomes[0];
    expect(o.funded).toBe(true);
    expect(o.totalContributed).toBe(0);
  });
  it("already-funded goal takes no new contributions", () => {
    const r = R({ ...flat, goals: [goal({ amount: 5_00_000, earmarked: 6_00_000, years: 3 })] });
    expect(r.result!.selected.outcomes[0].totalContributed).toBe(0);
  });
  it("two goals on the same date are both served without double counting", () => {
    const r = R({ ...flat, takeHome: 1_00_000, mandatory: 0, goals: [goal({ id: "a", amount: 6_00_000, years: 1 }), goal({ id: "b", amount: 6_00_000, years: 1 })] });
    const [a, b] = r.result!.selected.outcomes;
    expect(a.projected + b.projected).toBeCloseTo(12_00_000, 2);
    expect(a.funded && b.funded).toBe(true);
  });
  it("redirected contributions: once goal 1 is reached, goal 2 receives more (roll-forward on vs off)", () => {
    const base = { ...flat, takeHome: 60_000, mandatory: 0, goals: [goal({ id: "a", amount: 6_00_000, years: 1 }), goal({ id: "b", amount: 40_00_000, years: 5 })] };
    const on = R({ ...base, rollForward: true }).result!.selected.outcomes[1];
    const off = R({ ...base, rollForward: false }).result!.selected.outcomes[1];
    expect(on.projected).toBeGreaterThan(off.projected);
  });
  it("impossible essential goal is flagged with the extra monthly saving needed", () => {
    const r = R({ ...flat, takeHome: 60_000, mandatory: 50_000, goals: [goal({ amount: 12_00_000, years: 2, essential: true })] });
    expect(r.result!.selected.essentialAllFunded).toBe(false);
    expect(r.result!.fixes.extraMonthlyForEssential!).toBeCloseTo(50_000 - 10_000, -2);
  });
  it("inflation applied exactly once to today's-rupee targets", () => {
    const r = R({ ...flat, goals: [goal({ amount: 10_00_000, inTodaysRupees: true, inflation: 0.06, years: 5 })] });
    expect(r.result!.targets[0].target).toBeCloseTo(10_00_000 * Math.pow(1.06, 5), 4);
  });
  it("retirement corpus (income mode) equals PV of inflating spending at the post-retirement return", () => {
    const g = goal({ years: 0, inflation: 0, retirement: { mode: "income", monthlySpendToday: 10_000, yearsInRetirement: 1, postReturn: 0, otherIncomeToday: 0 } });
    expect(retirementCorpus(g)).toBeCloseTo(1_20_000, 6);
  });
  it("delays and reductions are offered for unfunded flexible goals", () => {
    const r = R({ ...flat, takeHome: 60_000, mandatory: 50_000, goals: [goal({ amount: 3_00_000, years: 2, flexYears: 3, minAcceptable: 2_40_000 })] });
    expect(r.result!.fixes.delays[0].yearsNeeded).not.toBeNull();
    expect(r.result!.fixes.reduceToMinimum).toContain("Goal");
  });
  it("simulation counts success at the due date and joint essential success; reproducible", async () => {
    const a = await simulateT05(T05_DEMO, { runs: 100, seed: 5 });
    const b = await simulateT05(T05_DEMO, { runs: 100, seed: 5 });
    expect(a).toEqual(b);
    expect(a.allEssential).toBeLessThanOrEqual(Math.min(a.perGoal.edu, a.perGoal.ret));
  });
});
