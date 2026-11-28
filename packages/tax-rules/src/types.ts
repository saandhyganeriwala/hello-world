export type Regime = "new" | "old";
export type AgeBand = "below60" | "60to79" | "80plus";

export interface Slab { upTo: number | null; rate: number }

export interface RegimeRules {
  slabs: Record<AgeBand, Slab[]>;
  standardDeductionSalary: number;
  professionalTaxDeductible: boolean;
  rebate: { maxTaxableIncome: number; maxRebate: number; marginalRelief: boolean };
  surcharge: { threshold: number; rate: number }[]; // ascending thresholds; rate applies above threshold
  cess: number;
  employerNpsCapOfSalary: number; // fraction of basic + DA
  hraExemptionAllowed: boolean;
  chapterVIA: {
    allowed: boolean;
    cap80C: number;          // shared room: provident fund, insurance, ELSS, home-loan principal, stamp duty etc.
    cap80CCD1B: number;
    cap80D: number;          // overall ceiling we accept for user-entered eligible 80D amount
    cap80EEA: number;        // legacy additional interest deduction (eligibility confirmed by user)
  };
  houseProperty: {
    selfOccupiedInterestCap: number;   // aggregate cap across self-occupied properties (0 = not deductible)
    letOutStandardDeduction: number;   // fraction of net annual value
    lossSetOffCap: number;             // against other heads; 0 = not allowed
    lossCarryForward: boolean;
    carryForwardYears: number;
  };
}

export interface TaxRuleSet {
  id: string;
  jurisdiction: "IN";
  taxYear: string;
  label: string;
  lawVersion: string;
  lastVerified: string;
  sourceURLs: string[];
  /** Plain-English list of situations this rule set computes. */
  supportedCases: string[];
  /** Situations that must fall back to manual after-tax mode. */
  unsupportedCases: string[];
  reviewStatus: "unreviewed-transcription" | "secondary-sources-only" | "professionally-reviewed";
  reviewNote: string;
  /** Display names. Legacy 1961-Act section numbers appear only as explanatory aliases. */
  names: Record<string, string>;
  roundingTo: number; // total income and tax rounded to nearest ₹10
  regimes: Record<Regime, RegimeRules>;
}
