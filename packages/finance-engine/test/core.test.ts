import { describe, it, expect } from "vitest";
import {
  emi, amortize, monthsToRepay, balanceAfter, rateFromEmi, principalFromEmi,
  effectiveAnnualToMonthly, monthlyToEffectiveAnnual, futureCost, toTodaysRupees, presentValue,
  parseINR, formatINR, formatINRCompact, formatPct, mulberry32, shockMatrix, percentile, findCrossings, irrMonthly, npvMonthly,
  InvestmentAccount, monthlyFromShock, drawDown, validateProbabilities, validateCorrelation, triangular,
} from "../src/core";
import { refLoans, handLoans } from "@fdl/test-fixtures";

describe("money", () => {
  it("parses Indian formats and shorthand", () => {
    expect(parseINR("12,50,000")).toBe(1250000);
    expect(parseINR("₹ 12,50,000")).toBe(1250000);
    expect(parseINR("12.5L")).toBe(1250000);
    expect(parseINR("12.5 lakh")).toBe(1250000);
    expect(parseINR("1.2cr")).toBe(12000000);
    expect(parseINR("50k")).toBe(50000);
    expect(parseINR("")).toBeNull();
    expect(parseINR("abc")).toBeNull();
    expect(parseINR("0")).toBe(0);
  });
  it("formats with Indian grouping and compact units", () => {
    expect(formatINR(1250000)).toBe("₹12,50,000");
    expect(formatINR(-5000)).toBe("−₹5,000");
    expect(formatINRCompact(12500000)).toBe("₹1.25 Cr");
    expect(formatINRCompact(1250000)).toBe("₹12.5 L");
    expect(formatINRCompact(45000)).toBe("₹45,000");
    expect(formatINR(NaN)).toBe("—");
  });
  it("percent formatting keeps integer zeros (regression: 100% must not become 1%)", () => {
    expect(formatPct(1, 0)).toBe("100%");
    expect(formatPct(0.3, 0)).toBe("30%");
    expect(formatPct(0.2, 1)).toBe("20%");
    expect(formatPct(0.085, 2)).toBe("8.5%");
    expect(formatPct(0.105, 1)).toBe("10.5%");
    expect(formatPct(-0.159, 1)).toBe("\u221215.9%");
    expect(formatPct(0, 0)).toBe("0%");
  });
});

describe("rates", () => {
  it("annual effective <-> monthly round trip", () => {
    const m = effectiveAnnualToMonthly(0.12);
    expect(m).toBeCloseTo(0.009488793, 8);
    expect(monthlyToEffectiveAnnual(m)).toBeCloseTo(0.12, 12);
    expect(() => effectiveAnnualToMonthly(-1)).toThrow();
  });
  it("inflation applied once; real/nominal consistent", () => {
    const f = futureCost(100000, 0.06, 10);
    expect(f).toBeCloseTo(100000 * Math.pow(1.06, 10), 6);
    expect(toTodaysRupees(f, 0.06, 120)).toBeCloseTo(100000, 6);
    expect(presentValue(110, 0.1, 12)).toBeCloseTo(100, 9);
  });
});

describe("loan maths", () => {
  it("EMI matches hand fixture and zero-rate", () => {
    expect(emi(1000000, 0.01, 12)).toBeCloseTo(handLoans.emi10L12pct12m, 2);
    expect(emi(1200000, 0, 24)).toBe(handLoans.zeroRate);
    expect(emi(0, 0.01, 12)).toBe(0);
  });
  it("closed-form helpers are mutually consistent", () => {
    const i = 0.085 / 12;
    const e = emi(5000000, i, 180);
    expect(principalFromEmi(e, i, 180)).toBeCloseTo(5000000, 4);
    expect(rateFromEmi(5000000, e, 180)!).toBeCloseTo(i, 9);
    expect(monthsToRepay(5000000, i, e)).toBe(180);
    expect(balanceAfter(5000000, i, 180, 180)).toBeCloseTo(0, 3);
    expect(monthsToRepay(100000, 0.01, 500)).toBe(Infinity);
  });
  for (const c of refLoans.loans) {
    it(`matches independent Python reference: ${c.name}`, () => {
      const s = amortize(c.spec as any);
      expect(s.initialEmi).toBe(c.expected.initialEmi);
      expect(s.totalInterest).toBeCloseTo(c.expected.totalInterest, 2);
      expect(s.totalPayments).toBeCloseTo(c.expected.totalPayments, 2);
      expect(s.totalPrepaid).toBeCloseTo(c.expected.totalPrepaid, 2);
      expect(s.totalFees).toBeCloseTo(c.expected.totalFees, 2);
      expect(s.payoffMonth).toBe(c.expected.payoffMonth);
    });
  }
  it("ledger identity holds every month and no negative balance", () => {
    const s = amortize({ principal: 3000000, annualRate: 0.09, months: 120, prepayments: [{ month: 12, amount: 200000 }, { month: 40, amount: 5000000 }], rateChanges: [{ month: 20, annualRate: 0.11 }] });
    let prevClose = 3000000;
    for (const r of s.rows) {
      expect(r.opening).toBeCloseTo(prevClose, 2);
      expect(r.closing).toBeCloseTo(r.opening + r.interest - r.payment - r.prepayment, 2);
      expect(r.closing).toBeGreaterThanOrEqual(0);
      prevClose = r.closing;
    }
    expect(s.payoffMonth).toBe(40);
    expect(s.unusedPrepayment).toBeGreaterThan(0); // excess above principal stays as cash
    // principal identity: original principal = sum principal + prepaid
    const repaid = s.rows.reduce((a, r) => a + r.principal + r.prepayment, 0);
    expect(repaid).toBeCloseTo(3000000, 1);
  });
  it("final payment is capped at balance + interest", () => {
    const s = amortize({ principal: 1000000, annualRate: 0.12, months: 12 });
    const last = s.rows[s.rows.length - 1];
    expect(last.payment).toBeLessThanOrEqual(s.initialEmi);
    expect(last.closing).toBe(0);
  });
  it("rate rise with keep-EMI beyond maximum tenure recomputes EMI and flags it", () => {
    const s = amortize({ principal: 5000000, annualRate: 0.08, months: 240, maxMonths: 240, rateChanges: [{ month: 13, annualRate: 0.14 }], resetMode: "tenure" });
    expect(s.flags.maturityLimitHit).toBe(true);
    expect(s.payoffMonth).toBeLessThanOrEqual(240);
    expect(s.rows[12].emi).toBeGreaterThan(s.initialEmi);
  });
  it("reduce-EMI lowers EMI and keeps tenure; reduce-tenure keeps EMI", () => {
    const base = { principal: 5000000, annualRate: 0.085, months: 180, prepayments: [{ month: 1, amount: 500000 }] };
    const a = amortize({ ...base, prepayMode: "reduce-emi" });
    const b = amortize({ ...base, prepayMode: "reduce-tenure" });
    expect(a.rows[5].emi).toBeLessThan(a.initialEmi);
    expect(a.payoffMonth).toBe(180);
    expect(b.rows[5].emi).toBe(b.initialEmi);
    expect(b.payoffMonth!).toBeLessThan(180);
    expect(b.totalInterest).toBeLessThan(a.totalInterest);
  });
});

describe("prng & simulation primitives", () => {
  it("same seed, same results", () => {
    const a = mulberry32(42), b = mulberry32(42);
    for (let k = 0; k < 100; k++) expect(a()).toBe(b());
    const s1 = shockMatrix(7, 10, 12, [[1, 0.5], [0.5, 1]]);
    const s2 = shockMatrix(7, 10, 12, [[1, 0.5], [0.5, 1]]);
    expect(Array.from(s1.data)).toEqual(Array.from(s2.data));
  });
  it("correlated shocks have approximately the requested correlation", () => {
    const s = shockMatrix(3, 400, 60, [[1, 0.6], [0.6, 1]]);
    let sxy = 0, sxx = 0, syy = 0;
    for (let k = 0; k < s.data.length; k += 2) { sxy += s.data[k] * s.data[k + 1]; sxx += s.data[k] ** 2; syy += s.data[k + 1] ** 2; }
    expect(sxy / Math.sqrt(sxx * syy)).toBeGreaterThan(0.55);
    expect(sxy / Math.sqrt(sxx * syy)).toBeLessThan(0.65);
  });
  it("median simulated path compounds at the stated annual (geometric) return — calibration", () => {
    const s = shockMatrix(11, 3000, 120, [[1]]);
    const terminal: number[] = [];
    for (let r = 0; r < 3000; r++) { let v = 1; for (let m = 0; m < 120; m++) v *= 1 + monthlyFromShock({ annual: 0.1, volatility: 0.18 }, s.data[r * 120 + m]); terminal.push(v); }
    const med = percentile(terminal, 0.5);
    expect(med / Math.pow(1.1, 10)).toBeGreaterThan(0.93);
    expect(med / Math.pow(1.1, 10)).toBeLessThan(1.07);
  });
  it("triangular sampler stays within bounds", () => {
    const rng = mulberry32(1);
    for (let k = 0; k < 1000; k++) { const x = triangular(rng, -0.1, 0.05, 0.2); expect(x).toBeGreaterThanOrEqual(-0.1); expect(x).toBeLessThanOrEqual(0.2); }
  });
  it("validates probabilities and correlations", () => {
    expect(validateProbabilities([0.3, 0.7], true)).toBeNull();
    expect(validateProbabilities([0.3, 0.6], true)).toMatch(/100%/);
    expect(validateProbabilities([0.6, 0.6], false)).toMatch(/exceed/);
    expect(validateCorrelation([[1, 0.9, 0.9], [0.9, 1, -0.9], [0.9, -0.9, 1]])).toMatch(/positive definite/);
  });
});

describe("break-even, IRR", () => {
  it("finds unique, multiple and no crossings honestly", () => {
    expect(findCrossings((x) => x - 0.3, 0, 1).crossings[0]).toBeCloseTo(0.3, 6);
    expect(findCrossings((x) => (x - 0.2) * (x - 0.7), 0, 1).status).toBe("multiple");
    expect(findCrossings((x) => x + 1, 0, 1).status).toBe("always-positive");
  });
  it("IRR unique / multiple / none", () => {
    const flows = [-100, ...new Array(11).fill(0), 110];
    expect(irrMonthly(flows).irr!).toBeCloseTo(0.1, 6);
    expect(npvMonthly(flows, 0.1)).toBeCloseTo(0, 6);
    expect(irrMonthly([100, 50]).status).toBe("none");
    // classic multiple-root pattern (-, +, -)
    const multi = [-100, ...new Array(11).fill(0), 230, ...new Array(11).fill(0), -132];
    expect(irrMonthly(multi).status).toBe("multiple");
  });
});

describe("investment account & reserves", () => {
  it("withdrawals tax only realised gains, basis proportional", () => {
    const a = new InvestmentAccount(100000);
    a.value = 150000; // 50k gain => gain fraction 1/3
    const w = a.withdrawNet(30000, 0.15);
    expect(w.net).toBeCloseTo(30000, 6);
    expect(w.tax).toBeCloseTo(w.gross * (1 / 3) * 0.15, 6);
    expect(a.basis / a.value).toBeCloseTo(100000 / 150000, 9);
  });
  it("draw-down never spends the same rupee twice and records unmet", () => {
    const sources = [
      { id: "cash", label: "Cash", kind: "cash" as const, available: 50000, haircut: 0, delayMonths: 0 },
      { id: "mf", label: "Funds", kind: "investment" as const, available: 100000, haircut: 0.1, delayMonths: 0 },
      { id: "cc", label: "Card", kind: "credit" as const, available: 50000, haircut: 0, delayMonths: 0, reliable: false },
    ];
    const r = drawDown(200000, sources);
    expect(r.covered).toBeCloseTo(50000 + 90000, 6);
    expect(r.unmet).toBeCloseTo(60000, 6);
    expect(sources[0].available).toBe(0);
    expect(sources[1].available).toBeCloseTo(0, 6);
    expect(sources[2].available).toBe(50000); // unreliable credit excluded
  });
});
