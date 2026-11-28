import type { RegimeRules, TaxRuleSet, Slab } from "./types";

/*
 * SOURCES (verify before launch; see docs/sources/registry.md):
 *  - Finance Act 2025 / Budget 2025-26 new-regime slabs, ₹60,000 rebate up to ₹12 lakh, ₹75,000 standard deduction.
 *  - Income Tax Department help pages (AY 2026-27 salaried individuals).
 *  - Old-regime slabs/age exemptions, ₹12,500 rebate (≤ ₹5 lakh), ₹50,000 standard deduction — unchanged since FY 2019-20.
 *  - Surcharge 10/15/25/37% (old); new regime capped at 25%. Health & education cess 4%.
 *  - House property (1961 Act ss.22–27, 71(3A), 71B, 115BAC(2)): self-occupied interest cap ₹2,00,000 (old only),
 *    30% standard deduction on NAV, inter-head loss set-off ₹2,00,000 (old) / not allowed (new), 8-year carry forward (old).
 * Values transcribed by the engineering build on 2026-11-28 from the sources listed; NOT yet reviewed by a qualified
 * Indian tax professional. reviewStatus reflects this and the UI shows it.
 */

const NEW_SLABS: Slab[] = [
  { upTo: 4_00_000, rate: 0 },
  { upTo: 8_00_000, rate: 0.05 },
  { upTo: 12_00_000, rate: 0.10 },
  { upTo: 16_00_000, rate: 0.15 },
  { upTo: 20_00_000, rate: 0.20 },
  { upTo: 24_00_000, rate: 0.25 },
  { upTo: null, rate: 0.30 },
];

const oldSlabs = (exempt: number): Slab[] => {
  const s: Slab[] = [{ upTo: exempt, rate: 0 }];
  if (exempt < 5_00_000) s.push({ upTo: 5_00_000, rate: 0.05 });
  s.push({ upTo: 10_00_000, rate: 0.20 }, { upTo: null, rate: 0.30 });
  return s;
};

const NEW_REGIME: RegimeRules = {
  slabs: { below60: NEW_SLABS, "60to79": NEW_SLABS, "80plus": NEW_SLABS },
  standardDeductionSalary: 75_000,
  professionalTaxDeductible: false,
  rebate: { maxTaxableIncome: 12_00_000, maxRebate: 60_000, marginalRelief: true },
  surcharge: [
    { threshold: 50_00_000, rate: 0.10 },
    { threshold: 1_00_00_000, rate: 0.15 },
    { threshold: 2_00_00_000, rate: 0.25 },
  ],
  cess: 0.04,
  employerNpsCapOfSalary: 0.14,
  hraExemptionAllowed: false,
  chapterVIA: { allowed: false, cap80C: 0, cap80CCD1B: 0, cap80D: 0, cap80EEA: 0 },
  houseProperty: { selfOccupiedInterestCap: 0, letOutStandardDeduction: 0.30, lossSetOffCap: 0, lossCarryForward: false, carryForwardYears: 0 },
};

const OLD_REGIME: RegimeRules = {
  slabs: { below60: oldSlabs(2_50_000), "60to79": oldSlabs(3_00_000), "80plus": oldSlabs(5_00_000) },
  standardDeductionSalary: 50_000,
  professionalTaxDeductible: true,
  rebate: { maxTaxableIncome: 5_00_000, maxRebate: 12_500, marginalRelief: false },
  surcharge: [
    { threshold: 50_00_000, rate: 0.10 },
    { threshold: 1_00_00_000, rate: 0.15 },
    { threshold: 2_00_00_000, rate: 0.25 },
    { threshold: 5_00_00_000, rate: 0.37 },
  ],
  cess: 0.04,
  employerNpsCapOfSalary: 0.10,
  hraExemptionAllowed: true,
  chapterVIA: { allowed: true, cap80C: 1_50_000, cap80CCD1B: 50_000, cap80D: 1_00_000, cap80EEA: 1_50_000 },
  houseProperty: { selfOccupiedInterestCap: 2_00_000, letOutStandardDeduction: 0.30, lossSetOffCap: 2_00_000, lossCarryForward: true, carryForwardYears: 8 },
};

const COMMON_SUPPORTED = [
  "Resident individual, salaried (salary/pension), age below 60, 60–79 or 80+",
  "Other income taxed at normal slab rates (e.g. savings/FD interest) entered as a single amount",
  "Self-occupied, let-out and deemed let-out house property; under-construction property (no deduction until completion)",
  "Pre-construction interest in five equal instalments from the year of completion",
  "Joint ownership: each person computed separately from their own share of rent, interest and principal",
  "HRA exemption (old regime) with user-selected 50% / 40% city category",
  "Rebate, marginal relief (new regime at ₹12 lakh), surcharge with marginal relief, 4% cess",
];

const COMMON_UNSUPPORTED = [
  "Business or professional income (regime-switch restrictions apply) — use manual after-tax mode",
  "Special-rate income: capital gains, lottery, crypto/VDA — use manual mode",
  "Non-resident / RNOR status",
  "Agricultural income aggregation, clubbing of income, AMT",
  "Using brought-forward house-property losses from earlier years",
  "Detailed sub-limit validation of 80D/80G and other Chapter VI-A deductions (enter eligible amounts)",
];

export const IN_FY2025_26: TaxRuleSet = {
  id: "IN-FY2025-26",
  jurisdiction: "IN",
  taxYear: "FY 2025-26",
  label: "FY 2025–26 (AY 2026–27) · Income-tax Act, 1961",
  lawVersion: "Income-tax Act, 1961 as amended by the Finance Act, 2025",
  lastVerified: "2026-11-28",
  sourceURLs: [
    "https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1",
    "https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/objective-and-scope-new-act-faq",
  ],
  supportedCases: COMMON_SUPPORTED,
  unsupportedCases: COMMON_UNSUPPORTED,
  reviewStatus: "unreviewed-transcription",
  reviewNote: "Rates transcribed from official and widely published Finance Act 2025 figures. Not yet reviewed by a qualified tax professional. Illustrative estimate only.",
  names: {
    standardDeduction: "Standard deduction on salary (s.16(ia))",
    hra: "HRA exemption (s.10(13A), old regime)",
    selfOccupiedInterest: "Home-loan interest, self-occupied (s.24(b))",
    letOutInterest: "Home-loan interest, let-out (s.24(b))",
    principal: "Home-loan principal within ₹1.5 lakh shared limit (s.80C)",
    eea: "Additional interest for eligible first homes (s.80EEA, legacy, eligibility confirmed by you)",
    employerNps: "Employer NPS contribution (s.80CCD(2))",
    nps1b: "Own NPS contribution (s.80CCD(1B))",
    health: "Health insurance (s.80D)",
    rebate: "Rebate (s.87A)",
  },
  roundingTo: 10,
  regimes: { new: NEW_REGIME, old: OLD_REGIME },
};

/**
 * Tax year 2026-27 under the Income-tax Act, 2025 (in force from 1 April 2026). Budget 2026 reportedly left slab
 * rates unchanged; we hold the same numeric parameters. Section numbering under the 2025 Act has NOT been mapped in
 * this build, so line items use descriptive names with 1961-Act aliases marked "formerly".
 */
export const IN_TY2026_27: TaxRuleSet = {
  ...IN_FY2025_26,
  id: "IN-TY2026-27",
  taxYear: "Tax year 2026-27",
  label: "Tax year 2026–27 · Income-tax Act, 2025",
  lawVersion: "Income-tax Act, 2025 (effective 1 April 2026); Budget 2026 rate schedule",
  lastVerified: "2026-11-28",
  sourceURLs: [
    "https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/objective-and-scope-new-act-faq",
    "https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/income-and-tax-estimator-um",
  ],
  reviewStatus: "secondary-sources-only",
  reviewNote: "Rates held equal to FY 2025–26 based on reports that Budget 2026 left slabs unchanged; section mapping to the 2025 Act and HRA city notification not verified. Illustrative only — confirm with the official Income and Tax Estimator.",
  names: {
    standardDeduction: "Standard deduction on salary (formerly s.16(ia))",
    hra: "HRA exemption, old regime (formerly s.10(13A)); city list per new Rules not verified",
    selfOccupiedInterest: "Home-loan interest, self-occupied (formerly s.24(b))",
    letOutInterest: "Home-loan interest, let-out (formerly s.24(b))",
    principal: "Home-loan principal within ₹1.5 lakh shared limit (formerly s.80C)",
    eea: "Additional interest for eligible first homes (formerly s.80EEA, legacy)",
    employerNps: "Employer NPS contribution (formerly s.80CCD(2))",
    nps1b: "Own NPS contribution (formerly s.80CCD(1B))",
    health: "Health insurance (formerly s.80D)",
    rebate: "Rebate (formerly s.87A)",
  },
};

export const RULE_SETS: Record<string, TaxRuleSet> = {
  [IN_FY2025_26.id]: IN_FY2025_26,
  [IN_TY2026_27.id]: IN_TY2026_27,
};
