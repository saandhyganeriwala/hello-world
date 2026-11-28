import type { AgeBand, Regime, RegimeRules, Slab, TaxRuleSet } from "./types";

export type PropertyUse = "self-occupied" | "let-out" | "deemed-let-out" | "under-construction";

export interface HousePropertyInput {
  use: PropertyUse;
  /** This person's share of annual rent actually receivable (let-out) or expected rent (deemed let-out). */
  annualRentShare: number;
  /** This person's share of municipal taxes actually paid in the year. */
  municipalTaxShare: number;
  /** Interest actually paid by this person in the year (from interest certificate × own share). */
  interestPaid: number;
  /** Principal actually repaid by this person in the year. */
  principalRepaid: number;
  /** Total pre-construction-period interest attributable to this person (claimed in 5 equal instalments). */
  preConstructionInterest: number;
  /** Years since completion, counting the completion year as 1 (pre-construction instalment applies for years 1–5). */
  yearOfCompletionIndex: number;
  /** User confirms eligibility for the legacy additional interest deduction (old regime only). */
  eligibleAdditionalInterest: boolean;
}

export interface TaxpayerInput {
  ageBand: AgeBand;
  /** Gross salary including basic, DA, HRA, allowances and employer NPS contribution. */
  grossSalary: number;
  basicPlusDA: number;
  hraReceived: number;
  annualRentPaid: number;
  hraFiftyPercentCity: boolean;
  professionalTax: number;
  employerNps: number;
  otherIncome: number;
  /** Old-regime eligible 80C investments EXCLUDING home-loan principal (PF, PPF, ELSS, insurance, tuition...). */
  deduction80COther: number;
  deduction80CCD1B: number;
  deduction80D: number;
  /** Any other eligible old-regime deductions the user has verified (e.g. 80G, 80TTA). Applied as entered. */
  otherOldDeductions: number;
  properties: HousePropertyInput[];
}

export interface TaxLine { key: string; label: string; amount: number; note?: string }

export interface TaxComputation {
  regime: Regime;
  ruleSetId: string;
  lines: TaxLine[];
  salaryIncome: number;
  housePropertyIncome: number;      // after head-level aggregation, before set-off cap
  housePropertyAllowed: number;     // amount used in GTI (loss limited)
  lossCarriedForward: number;       // old regime
  lossLapsed: number;               // new regime (cannot set off or carry forward)
  grossTotalIncome: number;
  deductions: number;
  taxableIncome: number;
  slabTax: number;
  rebate: number;
  surcharge: number;
  cess: number;
  totalTax: number;
  effectiveRateOnGross: number;
  unused: { cap80CRoom: number; selfOccupiedInterestRoom: number };
}

const round10 = (x: number) => Math.round(x / 10) * 10;
const pos = (x: number) => Math.max(0, x);

export function slabTax(income: number, slabs: Slab[]): number {
  let tax = 0, lower = 0;
  for (const s of slabs) {
    const upper = s.upTo ?? Infinity;
    if (income > lower) tax += (Math.min(income, upper) - lower) * s.rate;
    lower = upper;
    if (income <= upper) break;
  }
  return tax;
}

/** Surcharge with marginal relief at each threshold. `tax` is income-tax after rebate. */
export function surchargeWithRelief(income: number, tax: number, rules: RegimeRules, slabs: Slab[]): number {
  let rate = 0, threshold = 0, idx = -1;
  rules.surcharge.forEach((s, k) => { if (income > s.threshold) { rate = s.rate; threshold = s.threshold; idx = k; } });
  if (rate === 0) return 0;
  const sur = tax * rate;
  // Marginal relief: tax + surcharge at income must not exceed (tax + surcharge at threshold) + (income − threshold).
  const prevRate = idx > 0 ? rules.surcharge[idx - 1].rate : 0;
  const taxAtT = slabTax(threshold, slabs);
  const capTotal = taxAtT * (1 + prevRate) + (income - threshold);
  const relief = pos(tax + sur - capTotal);
  return pos(sur - relief);
}

export function hraExemption(i: TaxpayerInput): number {
  if (i.annualRentPaid <= 0 || i.hraReceived <= 0) return 0;
  const a = i.hraReceived;
  const b = pos(i.annualRentPaid - 0.1 * i.basicPlusDA);
  const c = (i.hraFiftyPercentCity ? 0.5 : 0.4) * i.basicPlusDA;
  return pos(Math.min(a, b, c));
}

export function computeTax(input: TaxpayerInput, rs: TaxRuleSet, regime: Regime): TaxComputation {
  const r = rs.regimes[regime];
  const names = rs.names;
  const lines: TaxLine[] = [];
  const L = (key: string, label: string, amount: number, note?: string) => lines.push({ key, label, amount, note });

  // ---- Salary
  const hra = r.hraExemptionAllowed ? hraExemption(input) : 0;
  const sd = Math.min(r.standardDeductionSalary, pos(input.grossSalary - hra));
  const pt = r.professionalTaxDeductible ? Math.min(input.professionalTax, 2_500) : 0;
  const salaryIncome = pos(input.grossSalary - hra - sd - pt);
  L("grossSalary", "Gross salary", input.grossSalary);
  if (hra) L("hra", names.hra, -hra);
  L("sd", names.standardDeduction, -sd);
  if (pt) L("pt", "Professional tax", -pt);

  // ---- House property (head-level)
  let soInterestClaim = 0, soInterestRequested = 0, letOutNet = 0, principalEligible = 0, eeaInterestPool = 0;
  for (const p of input.properties) {
    const preInst = p.yearOfCompletionIndex >= 1 && p.yearOfCompletionIndex <= 5 ? p.preConstructionInterest / 5 : 0;
    if (p.use === "under-construction") continue; // no deduction or income until completion
    const interest = p.interestPaid + preInst;
    if (p.use === "self-occupied") {
      soInterestRequested += interest;
      principalEligible += p.principalRepaid;
      if (p.eligibleAdditionalInterest) eeaInterestPool += p.interestPaid;
    } else {
      const gav = p.annualRentShare;
      const nav = gav - p.municipalTaxShare;
      const std = nav > 0 ? nav * r.houseProperty.letOutStandardDeduction : 0;
      letOutNet += nav - std - interest;
      principalEligible += p.principalRepaid;
    }
  }
  soInterestClaim = Math.min(soInterestRequested, r.houseProperty.selfOccupiedInterestCap);
  const hpIncome = letOutNet - soInterestClaim;
  let hpAllowed = hpIncome, carried = 0, lapsed = 0;
  if (hpIncome < 0) {
    const cap = r.houseProperty.lossSetOffCap;
    hpAllowed = cap > 0 ? -Math.min(-hpIncome, cap) : 0;
    const excess = -hpIncome - Math.min(-hpIncome, cap);
    if (r.houseProperty.lossCarryForward) carried = excess; else lapsed = excess;
  }
  if (soInterestRequested > 0) L("soInterest", names.selfOccupiedInterest, -soInterestClaim,
    r.houseProperty.selfOccupiedInterestCap === 0 ? "Not deductible for a self-occupied home in this regime." :
    soInterestRequested > soInterestClaim ? `Capped at ₹${r.houseProperty.selfOccupiedInterestCap.toLocaleString("en-IN")}.` : undefined);
  if (letOutNet !== 0) L("letOut", "Let-out property income after 30% standard deduction and interest", letOutNet);
  if (carried) L("carried", "House-property loss carried forward (not used this year)", carried, `Can be set off only against future house-property income for up to ${r.houseProperty.carryForwardYears} years. Not modelled in later years.`);
  if (lapsed) L("lapsed", "House-property loss that cannot be used in this regime", lapsed, "No set-off against other income and no carry forward in the new regime.");

  const gti = pos(salaryIncome + hpAllowed + input.otherIncome);
  if (input.otherIncome) L("other", "Other income at slab rates", input.otherIncome);
  L("gti", "Gross total income", gti);

  // ---- Deductions
  let ded = 0;
  const empNps = Math.min(input.employerNps, r.employerNpsCapOfSalary * input.basicPlusDA);
  if (empNps > 0) { ded += empNps; L("empNps", names.employerNps, -empNps); }
  let room80C = 0;
  if (r.chapterVIA.allowed) {
    const c80 = Math.min(r.chapterVIA.cap80C, input.deduction80COther + principalEligible);
    room80C = pos(r.chapterVIA.cap80C - input.deduction80COther - principalEligible);
    const d1b = Math.min(r.chapterVIA.cap80CCD1B, input.deduction80CCD1B);
    const d80d = Math.min(r.chapterVIA.cap80D, input.deduction80D);
    const excessInterest = pos(soInterestRequested - soInterestClaim);
    const eea = Math.min(r.chapterVIA.cap80EEA, eeaInterestPool > 0 ? Math.min(excessInterest, eeaInterestPool) : 0);
    ded += c80 + d1b + d80d + eea + pos(input.otherOldDeductions);
    if (c80) L("c80", principalEligible > 0 ? `80C-type deductions incl. ${names.principal}` : "80C-type deductions (s.80C)", -c80);
    if (d1b) L("d1b", names.nps1b, -d1b);
    if (d80d) L("d80d", names.health, -d80d);
    if (eea) L("eea", names.eea, -eea);
    if (input.otherOldDeductions) L("otherDed", "Other eligible deductions entered by you", -pos(input.otherOldDeductions));
  }
  ded = Math.min(ded, gti);
  const taxable = round10(pos(gti - ded));
  L("taxable", "Taxable income (rounded to ₹10)", taxable);

  // ---- Tax
  const slabs = r.slabs[input.ageBand];
  const base = slabTax(taxable, slabs);
  let rebate = 0;
  if (taxable <= r.rebate.maxTaxableIncome) rebate = Math.min(base, r.rebate.maxRebate);
  else if (r.rebate.marginalRelief) {
    const excess = taxable - r.rebate.maxTaxableIncome;
    if (base > excess) rebate = base - excess; // marginal relief: tax limited to income above threshold
  }
  const afterRebate = pos(base - rebate);
  const surcharge = surchargeWithRelief(taxable, afterRebate, r, slabs);
  const cess = (afterRebate + surcharge) * r.cess;
  const total = round10(afterRebate + surcharge + cess);
  L("slabTax", "Tax at slab rates", base);
  if (rebate) L("rebate", taxable <= r.rebate.maxTaxableIncome ? names.rebate : `${names.rebate} — marginal relief`, -rebate);
  if (surcharge) L("surcharge", "Surcharge (after marginal relief)", surcharge);
  L("cess", "Health & education cess (4%)", cess);
  L("total", "Total tax (rounded to ₹10)", total);

  const grossIncome = input.grossSalary + input.otherIncome + input.properties.reduce((s, p) => s + (p.use === "let-out" || p.use === "deemed-let-out" ? p.annualRentShare : 0), 0);
  return {
    regime, ruleSetId: rs.id, lines, salaryIncome, housePropertyIncome: hpIncome, housePropertyAllowed: hpAllowed,
    lossCarriedForward: carried, lossLapsed: lapsed, grossTotalIncome: gti, deductions: ded, taxableIncome: taxable,
    slabTax: base, rebate, surcharge, cess, totalTax: total,
    effectiveRateOnGross: grossIncome > 0 ? total / grossIncome : 0,
    unused: { cap80CRoom: r.chapterVIA.allowed ? room80C : 0, selfOccupiedInterestRoom: pos(r.houseProperty.selfOccupiedInterestCap - soInterestRequested) },
  };
}

/** Marginal tax on an extra ₹1 of slab income in a regime (numerical; includes rebate cliffs and cess). */
export function marginalRate(input: TaxpayerInput, rs: TaxRuleSet, regime: Regime, delta = 10_000): number {
  const a = computeTax(input, rs, regime).totalTax;
  const b = computeTax({ ...input, otherIncome: input.otherIncome + delta }, rs, regime).totalTax;
  return (b - a) / delta;
}

export const emptyTaxpayer = (): TaxpayerInput => ({
  ageBand: "below60", grossSalary: 0, basicPlusDA: 0, hraReceived: 0, annualRentPaid: 0, hraFiftyPercentCity: false,
  professionalTax: 0, employerNps: 0, otherIncome: 0, deduction80COther: 0, deduction80CCD1B: 0, deduction80D: 0,
  otherOldDeductions: 0, properties: [],
});
