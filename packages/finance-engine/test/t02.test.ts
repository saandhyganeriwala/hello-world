import { describe, it, expect } from "vitest";
import { runT02, T02_DEMO, type DPInput } from "../src/tools/t02-down-payment";

const R = (i: Partial<DPInput>) => runT02({ ...T02_DEMO, ...i });

describe("tool 2 — down payment optimizer", () => {
  it("demo has a robust band", () => { expect(R({}).result!.band.length).toBeGreaterThan(0); });
  it("demo: band exists, picks ordered, all feasible candidates respect LTV", () => {
    const r = R({});
    expect(r.ok).toBe(true);
    const res = r.result!;
    expect(res.minDownPayment).toBe(25_00_000);
    for (const c of res.candidates.filter((c) => c.feasible)) expect(c.loan).toBeLessThanOrEqual(75_00_000 + 1);
    const { preserve, balanced, reduce } = res.picks;
    expect(preserve!.downPayment).toBeLessThanOrEqual(balanced!.downPayment);
    expect(balanced!.downPayment).toBeLessThanOrEqual(reduce!.downPayment);
  });
  it("no feasible LTV/cash: shortfall and a price that would work", () => {
    const r = R({ liquidSavings: 20_00_000 });
    expect(r.result!.shortfall).toBeCloseTo(25_00_000 + 6_00_000 + 75_00_000 * 0.005 - 20_00_000, 0);
    expect(r.result!.candidates.some((c) => c.feasible)).toBe(false);
    expect(r.result!.priceForFeasibility!).toBeLessThan(1_00_00_000);
    expect(r.result!.picks.balanced).toBeNull();
  });
  it("all-cash option appears when affordable; zero-return identity holds", () => {
    const r = R({ liquidSavings: 1_20_00_000, cashReturn: 0, investReturn: 0, horizonYears: 5 });
    const all = r.result!.candidates.find((c) => c.downPayment === 1_00_00_000)!;
    expect(all.feasible).toBe(true);
    expect(all.loan).toBe(0);
    expect(all.netWorth).toBeCloseTo(1_20_00_000 - 1_00_00_000 - 6_00_000 + 60 * (1_50_000 - 55_000), 0);
  });
  it("user proposal below the LTV floor is infeasible with an explicit reason", () => {
    const r = R({ userProposal: 20_00_000 });
    expect(r.result!.proposal!.feasible).toBe(false);
    expect(r.result!.proposal!.reasons.join(" ")).toMatch(/exceeds the maximum/);
  });
  it("rate tiers apply by LTV and their boundaries are reported", () => {
    const r = R({ rateTiers: [{ maxLtv: 0.6, rate: 0.08 }, { maxLtv: 0.75, rate: 0.085 }, { maxLtv: 0.9, rate: 0.09 }] });
    const at60 = r.result!.candidates.find((c) => c.downPayment === 40_00_000)!;
    expect(at60.rate).toBe(0.08);
    const at25 = r.result!.candidates.find((c) => c.downPayment === 25_00_000)!;
    expect(at25.rate).toBe(0.085);
    expect(r.result!.edges.some((e) => /Rate tier/.test(e.label))).toBe(true);
  });
  it("zero interest: keeping cash wins on wealth (balanced = preserve)", () => {
    const r = R({ loanRate: 0 });
    expect(r.result!.picks.balanced!.downPayment).toBe(r.result!.picks.preserve!.downPayment);
  });
  it("earmarked/locked money is excluded from what's available", () => {
    const a = R({}), b = R({ earmarked: 10_00_000 });
    expect(b.result!.available).toBe(a.result!.available - 10_00_000);
    expect(b.result!.maxDownPayment).toBeLessThan(a.result!.maxDownPayment);
  });
  it("a large obligation in year 1 consumes the buffer and removes big down payments from the robust band", () => {
    const r = R({ liquidSavings: 60_00_000, obligations: [{ id: "o", label: "Wedding", amount: 8_00_000, month: 10 }] });
    const feas = r.result!.candidates.filter((c) => c.feasible);
    const rob = r.result!.candidates.filter((c) => c.robust);
    expect(rob.length).toBeGreaterThan(0);
    expect(feas[feas.length - 1].robust).toBe(false);
    expect(Math.max(...rob.map((c) => c.downPayment))).toBeLessThan(feas[feas.length - 1].downPayment);
    const noOb = R({ liquidSavings: 60_00_000 });
    expect(Math.max(...noOb.result!.candidates.filter((c) => c.robust).map((c) => c.downPayment))).toBeGreaterThan(Math.max(...rob.map((c) => c.downPayment)));
  });
  it("gift excluded unless confirmed", () => {
    expect(R({ gift: 5_00_000 }).result!.available).toBe(40_00_000);
    expect(R({ gift: 5_00_000, giftCertain: true }).result!.available).toBe(45_00_000);
  });
  it("no NaN anywhere", () => {
    for (const c of R({}).result!.candidates) for (const v of Object.values(c)) if (typeof v === "number") expect(Number.isNaN(v)).toBe(false);
  });
});
