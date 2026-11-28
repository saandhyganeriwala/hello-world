/**
 * Tool 6 — Which tax regime works with my home loan?
 *
 * Four comparable liabilities per person — old/new regime × with/without the home loan — using the versioned rule set.
 * Actual incremental home-loan benefit = tax WITHOUT the loan effects − tax WITH them, in the same regime, under the
 * same other income and deductions. Regime difference = total liability old − new (never a sum of deductions).
 * The "without home" counterfactual is explicit: either the same household simply without the property items (rental
 * income and property deductions removed consistently), or the household renting (rent paid, HRA where eligible).
 * Co-borrowers are computed individually from their own shares, then aggregated.
 * Unsupported situations (business income, non-residents) suppress exact figures and offer a labelled manual estimate.
 */
import { computeTax, emptyTaxpayer, RULE_SETS, type TaxComputation, type TaxpayerInput, type HousePropertyInput, type PropertyUse, type AgeBand, type Regime } from "@fdl/tax-rules";
import { amortize } from "../core/loan";
import { Validator } from "../core/validate";
import { envelope, type Assumption, type ResultEnvelope } from "../core/meta";
import { formatINR, formatINRCompact, formatPct } from "../core/money";
import { findCrossings, type CrossingResult } from "../core/breakeven";

export interface PersonInput {
  label: string;
  ageBand: AgeBand;
  grossSalary: number; basicPlusDA: number; hraReceived: number; professionalTax: number; employerNps: number;
  otherIncome: number; deduction80COther: number; deduction80CCD1B: number; deduction80D: number; otherOldDeductions: number;
  rentPaidWithHome: number;     // rent paid while owning (e.g. property let out, living elsewhere)
  ownershipShare: number;       // share of property (rent and municipal tax split by this)
  interestPaid: number;         // own share actually paid this year (interest certificate)
  principalRepaid: number;
  eligibleAdditionalInterest: boolean;
}

export interface TaxRegimeInput {
  ruleSetId: string;
  residency: "resident" | "non-resident";
  incomeType: "salaried" | "business";
  persons: PersonInput[];
  property: { use: PropertyUse; annualRent: number; municipalTax: number; preConstructionInterest: number; yearOfCompletionIndex: number };
  counterfactual: "same" | "rent";
  counterfactualRent: number;    // annual rent per first person if not owning (rent mode)
  counterfactualHraCityFifty: boolean;
  projection: { years: number; salaryGrowth: number; loanBalance: number | null; loanRate: number; remainingYears: number };
  manual: { marginalOld: number; marginalNew: number; deductibleInterestOld: number; deductibleInterestNew: number; principalInRoom: number };
}

export interface Matrix { oldWith: TaxComputation; newWith: TaxComputation; oldWithout: TaxComputation; newWithout: TaxComputation }
export interface PersonResult { label: string; matrix: Matrix; benefitOld: number; benefitNew: number; bestWith: Regime; bestWithout: Regime; regimeDiffWith: number; unusedRoom80C: number; unusedInterestRoom: number }

export interface TaxRegimeResult {
  supported: boolean;
  unsupportedReasons: string[];
  ruleSet: { id: string; label: string; reviewStatus: string; reviewNote: string; lastVerified: string; sources: string[]; supported: string[]; unsupported: string[] };
  persons: PersonResult[];
  totals: { oldWith: number; newWith: number; oldWithout: number; newWithout: number; benefitOld: number; benefitNew: number; best: Regime; bestTax: number; interestPaid: number };
  oldWinsAtExtraDeductions: CrossingResult | null;
  projection: { year: number; oldWith: number; newWith: number; winner: Regime; interest: number }[];
  crossoverYear: number | null;
  manualEstimate: { benefitOld: number; benefitNew: number; note: string } | null;
}

export const T06_DEMO: TaxRegimeInput = {
  ruleSetId: "IN-FY2025-26", residency: "resident", incomeType: "salaried",
  persons: [{
    label: "You", ageBand: "below60", grossSalary: 18_00_000, basicPlusDA: 7_20_000, hraReceived: 0, professionalTax: 2_500, employerNps: 0,
    otherIncome: 20_000, deduction80COther: 1_00_000, deduction80CCD1B: 0, deduction80D: 25_000, otherOldDeductions: 0,
    rentPaidWithHome: 0, ownershipShare: 1, interestPaid: 2_50_000, principalRepaid: 1_00_000, eligibleAdditionalInterest: false,
  }],
  property: { use: "self-occupied", annualRent: 0, municipalTax: 0, preConstructionInterest: 0, yearOfCompletionIndex: 0 },
  counterfactual: "rent", counterfactualRent: 3_00_000, counterfactualHraCityFifty: true,
  projection: { years: 6, salaryGrowth: 0.08, loanBalance: 29_00_000, loanRate: 0.085, remainingYears: 18 },
  manual: { marginalOld: 0.312, marginalNew: 0.312, deductibleInterestOld: 2_00_000, deductibleInterestNew: 0, principalInRoom: 50_000 },
};

export function validateT06(i: TaxRegimeInput) {
  const v = new Validator();
  v.check(!!RULE_SETS[i.ruleSetId], "ruleSetId", "Choose a supported tax year.");
  v.check(i.persons.length >= 1 && i.persons.length <= 2, "persons", "One or two people (you and a co-borrower).");
  for (const p of i.persons) {
    v.num(`${p.label}.grossSalary`, p.grossSalary, { label: `${p.label}: gross salary`, min: 0 });
    v.num(`${p.label}.interestPaid`, p.interestPaid, { label: `${p.label}: interest paid`, min: 0 });
    v.num(`${p.label}.principalRepaid`, p.principalRepaid, { label: `${p.label}: principal repaid`, min: 0 });
    v.check(p.basicPlusDA <= p.grossSalary + 1, `${p.label}.basic`, `${p.label}: basic + DA can't exceed gross salary.`);
    v.check(p.hraReceived <= p.grossSalary + 1, `${p.label}.hra`, `${p.label}: HRA can't exceed gross salary.`);
    v.check(p.ownershipShare >= 0 && p.ownershipShare <= 1, `${p.label}.share`, `${p.label}: ownership share must be 0–100%.`);
  }
  const share = i.persons.reduce((s, p) => s + p.ownershipShare, 0);
  v.check(share <= 1 + 1e-9, "share", `Ownership shares add up to ${formatPct(share, 0)} — they can't exceed 100%.`);
  if (i.persons.some((p) => p.interestPaid > 0 && p.ownershipShare === 0)) v.warn("share", "Someone pays interest but owns no share. Generally only owners who are also borrowers can claim — check eligibility.");
  return v;
}

function toTaxpayer(i: TaxRegimeInput, p: PersonInput, withHome: boolean, isFirst: boolean): TaxpayerInput {
  const base: TaxpayerInput = {
    ...emptyTaxpayer(), ageBand: p.ageBand, grossSalary: p.grossSalary, basicPlusDA: p.basicPlusDA, hraReceived: p.hraReceived,
    professionalTax: p.professionalTax, employerNps: p.employerNps, otherIncome: p.otherIncome, deduction80COther: p.deduction80COther,
    deduction80CCD1B: p.deduction80CCD1B, deduction80D: p.deduction80D, otherOldDeductions: p.otherOldDeductions,
    annualRentPaid: 0, hraFiftyPercentCity: i.counterfactualHraCityFifty,
  };
  if (withHome) {
    const prop: HousePropertyInput = {
      use: i.property.use, annualRentShare: i.property.annualRent * p.ownershipShare, municipalTaxShare: i.property.municipalTax * p.ownershipShare,
      interestPaid: p.interestPaid, principalRepaid: p.principalRepaid, preConstructionInterest: i.property.preConstructionInterest * p.ownershipShare,
      yearOfCompletionIndex: i.property.yearOfCompletionIndex, eligibleAdditionalInterest: p.eligibleAdditionalInterest,
    };
    return { ...base, annualRentPaid: p.rentPaidWithHome, properties: p.ownershipShare > 0 || p.interestPaid > 0 ? [prop] : [] };
  }
  // without the home: property items removed consistently; optionally the household rents instead
  const rent = i.counterfactual === "rent" && isFirst ? i.counterfactualRent : 0;
  return { ...base, annualRentPaid: rent };
}

function matrixFor(i: TaxRegimeInput, p: PersonInput, isFirst: boolean, rsId = i.ruleSetId): Matrix {
  const rs = RULE_SETS[rsId];
  const w = toTaxpayer(i, p, true, isFirst), wo = toTaxpayer(i, p, false, isFirst);
  return { oldWith: computeTax(w, rs, "old"), newWith: computeTax(w, rs, "new"), oldWithout: computeTax(wo, rs, "old"), newWithout: computeTax(wo, rs, "new") };
}

export function runT06(i: TaxRegimeInput): ResultEnvelope<TaxRegimeResult> {
  const v = validateT06(i);
  const assumptions = describeT06(i);
  const limitations = [
    "Illustrative estimate for resident salaried individuals under the rule set shown; not tax filing advice.",
    "Uses the interest and principal you enter (interest certificate amounts). Eligibility — e.g. construction completed within 5 years for the ₹2 lakh cap — is assumed as you confirm.",
    "Future years apply today's rules frozen; they are not predictions of future law.",
    "Brought-forward house-property losses and special-rate income are not handled.",
  ];
  if (!v.ok) return envelope<TaxRegimeResult>("tax-regime-home-loan", { ok: false, issues: v.issues, result: null, assumptions, warnings: [], limitations });
  const rs = RULE_SETS[i.ruleSetId];
  const ruleSet = { id: rs.id, label: rs.label, reviewStatus: rs.reviewStatus, reviewNote: rs.reviewNote, lastVerified: rs.lastVerified, sources: rs.sourceURLs, supported: rs.supportedCases, unsupported: rs.unsupportedCases };
  const unsupportedReasons: string[] = [];
  if (i.incomeType === "business") unsupportedReasons.push("Business or professional income: regime choice is restricted (switching back is limited) and is not modelled.");
  if (i.residency === "non-resident") unsupportedReasons.push("Non-resident taxation is not supported.");
  const warnings = v.issues.filter((x) => x.level === "warning").map((x) => x.message);
  if (rs.reviewStatus !== "professionally-reviewed") warnings.push(`Tax rules not yet professionally reviewed: ${rs.reviewNote}`);
  if (unsupportedReasons.length) {
    const m = i.manual;
    const manualEstimate = { benefitOld: m.marginalOld * (m.deductibleInterestOld + m.principalInRoom), benefitNew: m.marginalNew * m.deductibleInterestNew, note: "Approximation: your marginal rate × deductions you are confident are eligible. Rebates, caps and surcharge thresholds can make the real figure different." };
    return envelope("tax-regime-home-loan", { ok: true, issues: v.issues, assumptions, warnings, limitations, result: { supported: false, unsupportedReasons, ruleSet, persons: [], totals: { oldWith: 0, newWith: 0, oldWithout: 0, newWithout: 0, benefitOld: 0, benefitNew: 0, best: "new", bestTax: 0, interestPaid: 0 }, oldWinsAtExtraDeductions: null, projection: [], crossoverYear: null, manualEstimate } });
  }
  const persons: PersonResult[] = i.persons.map((p, k) => {
    const m = matrixFor(i, p, k === 0);
    return {
      label: p.label, matrix: m, benefitOld: m.oldWithout.totalTax - m.oldWith.totalTax, benefitNew: m.newWithout.totalTax - m.newWith.totalTax,
      bestWith: m.oldWith.totalTax < m.newWith.totalTax ? "old" : "new", bestWithout: m.oldWithout.totalTax < m.newWithout.totalTax ? "old" : "new",
      regimeDiffWith: m.oldWith.totalTax - m.newWith.totalTax, unusedRoom80C: m.oldWith.unused.cap80CRoom, unusedInterestRoom: m.oldWith.unused.selfOccupiedInterestRoom,
    };
  });
  const sum = (f: (p: PersonResult) => number) => persons.reduce((s, p) => s + f(p), 0);
  const oldWith = sum((p) => p.matrix.oldWith.totalTax), newWith = sum((p) => p.matrix.newWith.totalTax);
  // Each person chooses their own regime; household best = sum of individual minima
  const bestTax = sum((p) => Math.min(p.matrix.oldWith.totalTax, p.matrix.newWith.totalTax));
  const totals = { oldWith, newWith, oldWithout: sum((p) => p.matrix.oldWithout.totalTax), newWithout: sum((p) => p.matrix.newWithout.totalTax), benefitOld: sum((p) => p.benefitOld), benefitNew: sum((p) => p.benefitNew), best: (oldWith < newWith ? "old" : "new") as Regime, bestTax, interestPaid: sum(() => 0) + i.persons.reduce((s, p) => s + p.interestPaid, 0) };
  // Threshold of other eligible old-regime deductions at which old beats new (first person), sampled to catch discontinuities
  const p0 = i.persons[0];
  const f = (extra: number) => { const pp = { ...p0, otherOldDeductions: p0.otherOldDeductions + extra }; const mm = matrixFor(i, pp, true); return mm.newWith.totalTax - mm.oldWith.totalTax; };
  const oldWinsAtExtraDeductions = findCrossings(f, 0, 10_00_000, 100, 1);
  // Projection: interest declines as the loan amortises; salary grows; rules frozen
  const projection: TaxRegimeResult["projection"] = [];
  let crossoverYear: number | null = null;
  const sched = i.projection.loanBalance && i.projection.loanBalance > 0 ? amortize({ principal: i.projection.loanBalance, annualRate: i.projection.loanRate, months: Math.round(i.projection.remainingYears * 12) }, Math.round(i.projection.years * 12)) : null;
  const totalInterest0 = i.persons.reduce((s, p) => s + p.interestPaid, 0) || 1, totalPrincipal0 = i.persons.reduce((s, p) => s + p.principalRepaid, 0) || 1;
  for (let y = 1; y <= i.projection.years; y++) {
    let interestY = totalInterest0, principalY = totalPrincipal0;
    if (sched) { const rows = sched.rows.slice((y - 1) * 12, y * 12); interestY = rows.reduce((s, r) => s + r.interest, 0); principalY = rows.reduce((s, r) => s + r.principal, 0); }
    const g = Math.pow(1 + i.projection.salaryGrowth, y - 1);
    const scaled: TaxRegimeInput = { ...i, persons: i.persons.map((p) => ({ ...p, grossSalary: p.grossSalary * g, basicPlusDA: p.basicPlusDA * g, hraReceived: p.hraReceived * g, employerNps: p.employerNps * g, interestPaid: (p.interestPaid / totalInterest0) * interestY, principalRepaid: (p.principalRepaid / totalPrincipal0) * principalY })) };
    const ms = scaled.persons.map((p, k) => matrixFor(scaled, p, k === 0));
    const o = ms.reduce((s, m) => s + m.oldWith.totalTax, 0), n = ms.reduce((s, m) => s + m.newWith.totalTax, 0);
    const winner: Regime = o < n ? "old" : "new";
    if (projection.length && projection[projection.length - 1].winner !== winner && crossoverYear == null) crossoverYear = y;
    projection.push({ year: y, oldWith: o, newWith: n, winner, interest: interestY });
  }
  for (const p of persons) {
    if (i.property.use === "self-occupied" && p.benefitNew === 0 && p.matrix.newWith.lines.some((l) => l.key === "soInterest")) warnings.push(`${p.label}: under the new regime, interest on a self-occupied home gives no deduction.`);
    if (p.matrix.oldWith.lossCarriedForward > 0) warnings.push(`${p.label}: ${formatINRCompact(p.matrix.oldWith.lossCarriedForward)} of house-property loss would be carried forward under the old regime; using it in later years is not modelled.`);
    if (p.matrix.newWith.lossLapsed > 0) warnings.push(`${p.label}: ${formatINRCompact(p.matrix.newWith.lossLapsed)} of let-out loss can't be used at all under the new regime.`);
  }
  if (i.property.use === "under-construction") warnings.push("Under construction: no deduction until completion; pre-construction interest is then claimed in five equal instalments.");
  return envelope("tax-regime-home-loan", { ok: true, issues: v.issues, assumptions, warnings, limitations, taxRuleSet: rs.id, result: { supported: true, unsupportedReasons, ruleSet, persons, totals, oldWinsAtExtraDeductions, projection, crossoverYear, manualEstimate: null } });
}

export function describeT06(i: TaxRegimeInput): Assumption[] {
  const rs = RULE_SETS[i.ruleSetId];
  return [
    { key: "rules", label: "Rule set", value: rs ? `${rs.label} — ${rs.reviewStatus.replace(/-/g, " ")}` : "Unsupported", source: rs ? rs.sourceURLs[0] : "", asOf: rs?.lastVerified },
    { key: "cf", label: "Without the home loan", value: i.counterfactual === "same" ? "Same income and deductions, property items removed" : `You'd rent instead (${formatINR(i.counterfactualRent)}/yr), with HRA where eligible`, source: "Your choice" },
    { key: "use", label: "Property", value: `${i.property.use.replace(/-/g, " ")}${i.property.annualRent ? `, rent ${formatINR(i.property.annualRent)}/yr` : ""}`, source: "Your input" },
    { key: "proj", label: "Projection", value: `${i.projection.years} years; salary +${formatPct(i.projection.salaryGrowth)}/yr; interest from the loan schedule; rules frozen`, source: "Illustrative" },
  ];
}
