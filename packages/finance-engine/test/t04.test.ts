import { describe, it, expect } from "vitest";
import { runT04, T04_DEMO, type MobilityInput } from "../src/tools/t04-mobility";

const R = (i: Partial<MobilityInput>) => runT04({ ...T04_DEMO, ...i });
const o1 = T04_DEMO.opportunities[0];

describe("tool 4 — mobility premium", () => {
  it("decomposition is exact: total = intrinsic housing + mobility cost", () => {
    const r = R({}).result!;
    expect(r.totalEffect).toBeCloseTo(r.intrinsicHousing + r.mobilityCost, 6);
    expect(r.mobilityCost).toBeGreaterThan(0); // demo: owners accept less often, offer is valuable
  });
  it("equal acceptance ⇒ zero mobility cost", () => {
    const r = R({ acceptIfOwning: 0.8, acceptIfRenting: 0.8 }).result!;
    expect(r.mobilityCost).toBeCloseTo(0, 6);
    expect(r.careerOnlyPremium).toBeCloseTo(0, 6);
  });
  it("no offer ⇒ zero mobility cost; only intrinsic housing remains", () => {
    const r = R({ opportunities: [] }).result!;
    expect(r.mobilityCost).toBe(0);
    expect(r.totalEffect).toBeCloseTo(r.intrinsicHousing, 6);
  });
  it("career-only premium equals Δacceptance × P(offer) × (career PV if accepting − staying) (independent arithmetic)", () => {
    const r = R({}).result!;
    const t = r.tree[0];
    const expectedPremium = (0.8 - 0.4) * 0.3 * (t.own.accept.career - t.own.stay.career);
    expect(r.careerOnlyPremium).toBeCloseTo(expectedPremium, 4);
  });
  it("owner can move at no extra cost (no selling costs, no tax, no delay, rent-out excluded) and equal acceptance ⇒ zero", () => {
    const r = R({ sellCostRate: 0, ltcgRate: 0, saleDelayMonths: 0, acceptIfOwning: 0.8 }).result!;
    expect(r.mobilityCost).toBeCloseTo(0, 6);
  });
  it("partner losing income on a move lowers the value of accepting", () => {
    const a = R({}).result!, b = R({ opportunities: [{ ...o1, partnerIncomeLoss: 1, partnerGapMonths: 12 }], partnerAnnual: 8_00_000 }).result!;
    const c = R({ partnerAnnual: 8_00_000 }).result!;
    expect(b.tree[0].rent.accept.career).toBeLessThan(c.tree[0].rent.accept.career);
    void a;
  });
  it("mutually exclusive offers: probabilities summing above 100% are rejected; exactly 100% leaves no 'no offer' weight", () => {
    expect(R({ opportunities: [{ ...o1, probability: 0.6 }, { ...o1, id: "o2", probability: 0.6 }] }).ok).toBe(false);
    const r = R({ opportunities: [{ ...o1, probability: 0.5 }, { ...o1, id: "o2", year: 5, probability: 0.5 }] }).result!;
    expect(r.noOffer.probability).toBeCloseTo(0, 9);
  });
  it("break-even uplift reported with honest status", () => {
    const r = R({}).result!;
    expect(["unique", "multiple", "none", "always-positive", "always-negative"]).toContain(r.breakEvenUplift!.status);
  });
  it("no NaN in the tree", () => {
    for (const t of R({}).result!.tree) for (const p of [t.own.accept, t.own.stay, t.rent.accept, t.rent.stay]) expect(Number.isFinite(p.total)).toBe(true);
  });
});
