/**
 * Tool 4 — The career cost of owning a home (mobility premium).
 *
 * A weighted discrete opportunity tree. Offers are MUTUALLY EXCLUSIVE outcomes (probabilities sum ≤ 1; the remainder
 * is "no offer"); the SAME offers reach both households. Given an offer, the household accepts with a conditional
 * probability that depends on its housing (owner vs renter). Each leaf is a full monthly cash-flow path (career income,
 * career costs, housing costs, sale proceeds, rent received, terminal equity) discounted at your rate.
 *
 * Decomposition (exact, no double counting):
 *   total effect      = PV(rent, renter acceptance) − PV(own, owner acceptance)
 *   intrinsic housing = PV(rent, renter acceptance) − PV(own, renter acceptance)   (same flexibility for both)
 *   mobility cost     = PV(own, renter acceptance) − PV(own, owner acceptance)     (what lower acceptance costs an owner)
 *   total = intrinsic + mobility cost.
 * The career-only premium isolates the income/career-cost part of the mobility cost.
 */
import { amortize } from "../core/loan";
import { Validator, validateProbabilities } from "../core/validate";
import { envelope, type Assumption, type ResultEnvelope } from "../core/meta";
import { formatINR, formatINRCompact, formatPct } from "../core/money";
import { findCrossings, type CrossingResult } from "../core/breakeven";
import { saleProceeds } from "../core/property";

export interface Opportunity {
  id: string; label: string;
  year: number; probability: number;
  uplift: number;               // fractional rise in take-home on accepting
  persistenceYears: number | null; // null = permanent; else uplift fades back to baseline after
  newCityRent: number;          // monthly rent for an equivalent home there (today's ₹)
  costOfLivingMonthly: number;  // extra non-housing cost per month in the new city (today's ₹)
  movingCost: number; tempHousing: number; reimbursement: number;
  gapMonths: number;            // months without own salary
  partnerIncomeLoss: number;    // fraction of partner income lost during partnerGapMonths
  partnerGapMonths: number;
  oneOffUpside: number;         // e.g. joining bonus / stock you expect (user-supplied)
}

export interface MobilityInput {
  takeHomeAnnual: number; salaryGrowth: number; partnerAnnual: number;
  horizonYears: number; discountRate: number;
  opportunities: Opportunity[];
  acceptIfRenting: number; acceptIfOwning: number;
  ownerMoveMode: "sell" | "rent-out";
  // housing
  homeValue: number; costBasis: number; loanOutstanding: number; loanRate: number; loanYearsLeft: number;
  priceGrowth: number; sellCostRate: number; saleDelayMonths: number; ltcgRate: number;
  maintenanceMonthly: number; currentRent: number; rentGrowth: number;
  rentalYield: number; vacancyMonths: number; managementFee: number; rentalTaxRate: number;
  attachmentMonthly: number;    // non-financial value of staying in the owned home (shown separately)
}

interface PathPV { career: number; housing: number; total: number }
export interface MobilityResult {
  pv: { ownOwnerAccept: number; ownRenterAccept: number; rent: number };
  totalEffect: number; intrinsicHousing: number; mobilityCost: number; careerOnlyPremium: number;
  tree: { id: string; label: string; probability: number; own: { accept: PathPV; stay: PathPV }; rent: { accept: PathPV; stay: PathPV } }[];
  noOffer: { probability: number; own: PathPV; rent: PathPV };
  ownerAcceptValue: { id: string; label: string; value: number }[];
  breakEvenUplift: CrossingResult | null;
  breakEvenProbability: CrossingResult | null;
  acceptanceGrid: { owner: number[]; renter: number[]; diff: number[][] };
}

export const T04_DEMO: MobilityInput = {
  takeHomeAnnual: 18_00_000, salaryGrowth: 0.06, partnerAnnual: 0, horizonYears: 10, discountRate: 0.08,
  opportunities: [{ id: "o1", label: "Offer in another city, year 3", year: 3, probability: 0.3, uplift: 0.25, persistenceYears: null, newCityRent: 35_000, costOfLivingMonthly: 5_000, movingCost: 1_00_000, tempHousing: 60_000, reimbursement: 50_000, gapMonths: 0, partnerIncomeLoss: 0, partnerGapMonths: 0, oneOffUpside: 0 }],
  acceptIfRenting: 0.8, acceptIfOwning: 0.4, ownerMoveMode: "sell",
  homeValue: 1_00_00_000, costBasis: 90_00_000, loanOutstanding: 70_00_000, loanRate: 0.085, loanYearsLeft: 20, priceGrowth: 0.05, sellCostRate: 0.02, saleDelayMonths: 4, ltcgRate: 0.125,
  maintenanceMonthly: 5_000, currentRent: 30_000, rentGrowth: 0.05, rentalYield: 0.03, vacancyMonths: 2, managementFee: 0.08, rentalTaxRate: 0.3,
  attachmentMonthly: 0,
};

export function validateT04(i: MobilityInput) {
  const v = new Validator();
  v.num("takeHomeAnnual", i.takeHomeAnnual, { label: "Annual take-home", min: 0 });
  v.num("horizonYears", i.horizonYears, { label: "Horizon", min: 1, max: 30 });
  v.num("discountRate", i.discountRate, { label: "Discount rate", min: 0, max: 0.3 });
  v.num("acceptIfRenting", i.acceptIfRenting, { label: "Chance you'd accept while renting", min: 0, max: 1 });
  v.num("acceptIfOwning", i.acceptIfOwning, { label: "Chance you'd accept while owning", min: 0, max: 1 });
  v.num("homeValue", i.homeValue, { label: "Home value", min: 0 });
  v.num("loanOutstanding", i.loanOutstanding, { label: "Loan outstanding", min: 0 });
  const pe = validateProbabilities(i.opportunities.map((o) => o.probability), false);
  if (pe) v.check(false, "opportunities", pe.replace("Mutually exclusive probabilities", "Offer probabilities (mutually exclusive)"));
  for (const o of i.opportunities) {
    v.check(o.year > 0 && o.year < i.horizonYears, `opp.${o.id}`, `"${o.label}" must arrive within the horizon.`);
    v.check(o.uplift > -1, `opp.${o.id}`, `"${o.label}": uplift must be above −100%.`);
    v.check(o.partnerIncomeLoss >= 0 && o.partnerIncomeLoss <= 1, `opp.${o.id}`, `"${o.label}": partner income loss must be 0–100%.`);
  }
  return v;
}

function pathPV(i: MobilityInput, own: boolean, opp: Opportunity | null): PathPV {
  const H = Math.round(i.horizonYears * 12);
  const d = Math.pow(1 + i.discountRate, 1 / 12);
  const gM = Math.pow(1 + i.priceGrowth, 1 / 12);
  const yr = (m: number) => Math.floor((m - 1) / 12);
  const sched = own && i.loanOutstanding > 0 ? amortize({ principal: i.loanOutstanding, annualRate: i.loanRate, months: Math.round(i.loanYearsLeft * 12) }, H) : null;
  const T = opp ? Math.round(opp.year * 12) + 1 : Infinity;
  let career = 0, housing = 0;
  let owning = own, saleAt = own && opp && i.ownerMoveMode === "sell" ? T + i.saleDelayMonths : Infinity, letOut = false, vacancy = 0;
  let disc = 1;
  for (let m = 1; m <= H; m++) {
    disc /= d;
    const moved = m >= T;
    // ---- career
    const baseSalary = (i.takeHomeAnnual / 12) * Math.pow(1 + i.salaryGrowth, yr(m));
    let salary = baseSalary, partner = i.partnerAnnual / 12 * Math.pow(1 + i.salaryGrowth, yr(m)), careerCost = 0;
    if (opp && moved) {
      const sinceMove = m - T;
      const upliftActive = opp.persistenceYears == null || sinceMove < opp.persistenceYears * 12;
      salary = sinceMove < opp.gapMonths ? 0 : baseSalary * (1 + (upliftActive ? opp.uplift : 0));
      if (sinceMove < opp.partnerGapMonths) partner *= 1 - opp.partnerIncomeLoss;
      careerCost += opp.costOfLivingMonthly * Math.pow(1.05, yr(m));
      if (m === T) careerCost += opp.movingCost + opp.tempHousing - opp.reimbursement - opp.oneOffUpside;
    }
    career += (salary + partner - careerCost) * disc;
    // ---- housing
    let h = 0;
    const rentHere = i.currentRent * Math.pow(1 + i.rentGrowth, yr(m));
    const rentThere = opp ? opp.newCityRent * Math.pow(1 + i.rentGrowth, yr(m)) : 0;
    if (own) {
      if (owning) {
        const row = sched?.rows[m - 1];
        h -= (row?.payment ?? 0) + i.maintenanceMonthly * Math.pow(1.05, yr(m));
        if (opp && moved) {
          h -= rentThere; // living in the new city
          if (i.ownerMoveMode === "rent-out") {
            if (!letOut) { letOut = true; vacancy = i.vacancyMonths; }
            if (vacancy > 0) vacancy--; else { const gross = (i.homeValue * Math.pow(gM, m) * i.rentalYield) / 12; h += gross * (1 - i.managementFee) - gross * 0.7 * i.rentalTaxRate; }
          }
        }
        if (m === saleAt) {
          const value = i.homeValue * Math.pow(gM, m);
          const sp = saleProceeds(value, i.sellCostRate, i.costBasis, m + 24, i.ltcgRate, i.ltcgRate);
          h += sp.net - (row?.closing ?? 0);
          owning = false;
        }
      } else if (opp && moved) h -= rentThere;
    } else {
      h -= opp && moved ? rentThere : rentHere;
    }
    housing += h * disc;
  }
  if (own && owning) {
    const value = i.homeValue * Math.pow(gM, H);
    const sp = saleProceeds(value, i.sellCostRate, i.costBasis, H + 24, i.ltcgRate, i.ltcgRate);
    const loan = sched?.rows[H - 1]?.closing ?? 0;
    housing += (sp.net - loan) * disc;
  }
  return { career, housing, total: career + housing };
}

function expected(i: MobilityInput, own: boolean, accept: number) {
  const stay = pathPV(i, own, null);
  let pv = 0, careerPv = 0, pNone = 1;
  for (const o of i.opportunities) {
    const acc = pathPV(i, own, o);
    pv += o.probability * (accept * acc.total + (1 - accept) * stay.total);
    careerPv += o.probability * (accept * acc.career + (1 - accept) * stay.career);
    pNone -= o.probability;
  }
  pv += pNone * stay.total; careerPv += pNone * stay.career;
  return { pv, careerPv };
}

export function runT04(i: MobilityInput): ResultEnvelope<MobilityResult> {
  const v = validateT04(i);
  const assumptions = describeT04(i);
  const limitations = [
    "Offer probabilities, salary uplifts and acceptance chances are your judgements — no city salary premiums are assumed.",
    "Both households receive the same offers; only the chance of accepting differs.",
    "Rental income tax and capital-gains tax are simplified to flat rates.",
    "All figures are present values at your discount rate, in nominal rupees.",
  ];
  if (!v.ok) return envelope<MobilityResult>("mobility-premium", { ok: false, issues: v.issues, result: null, assumptions, warnings: [], limitations });
  const ownO = expected(i, true, i.acceptIfOwning), ownR = expected(i, true, i.acceptIfRenting), rent = expected(i, false, i.acceptIfRenting);
  const tree = i.opportunities.map((o) => ({ id: o.id, label: o.label, probability: o.probability, own: { accept: pathPV(i, true, o), stay: pathPV(i, true, null) }, rent: { accept: pathPV(i, false, o), stay: pathPV(i, false, null) } }));
  const pNone = 1 - i.opportunities.reduce((a, o) => a + o.probability, 0);
  const primary = i.opportunities[0];
  const diffWith = (ii: MobilityInput) => expected(ii, false, ii.acceptIfRenting).pv - expected(ii, true, ii.acceptIfOwning).pv;
  const breakEvenUplift = primary ? findCrossings((u) => diffWith({ ...i, opportunities: i.opportunities.map((o, k) => (k === 0 ? { ...o, uplift: u } : o)) }), 0, 1.5, 40, 1e-5) : null;
  const pMax = primary ? 1 - i.opportunities.slice(1).reduce((a, o) => a + o.probability, 0) : 0;
  const breakEvenProbability = primary && pMax > 0 ? findCrossings((p) => diffWith({ ...i, opportunities: i.opportunities.map((o, k) => (k === 0 ? { ...o, probability: p } : o)) }), 0, pMax, 30, 1e-5) : null;
  const levels = [0, 0.25, 0.5, 0.75, 1];
  const acceptanceGrid = { owner: levels, renter: levels, diff: levels.map((ao) => levels.map((ar) => expected(i, false, ar).pv - expected(i, true, ao).pv)) };
  const warnings = v.issues.filter((x) => x.level === "warning").map((x) => x.message);
  if (i.acceptIfOwning > i.acceptIfRenting) warnings.push("You expect to accept offers more readily while owning than renting — the mobility cost will be negative.");
  return envelope("mobility-premium", {
    ok: true, issues: v.issues, assumptions, warnings, limitations,
    result: {
      pv: { ownOwnerAccept: ownO.pv, ownRenterAccept: ownR.pv, rent: rent.pv },
      totalEffect: rent.pv - ownO.pv, intrinsicHousing: rent.pv - ownR.pv, mobilityCost: ownR.pv - ownO.pv, careerOnlyPremium: ownR.careerPv - ownO.careerPv,
      tree, noOffer: { probability: Math.max(0, pNone), own: pathPV(i, true, null), rent: pathPV(i, false, null) },
      ownerAcceptValue: tree.map((t) => ({ id: t.id, label: t.label, value: t.own.accept.total - t.own.stay.total })),
      breakEvenUplift, breakEvenProbability, acceptanceGrid,
    },
  });
}

export function describeT04(i: MobilityInput): Assumption[] {
  return [
    { key: "inc", label: "Income", value: `Take-home ${formatINR(i.takeHomeAnnual)}/yr growing ${formatPct(i.salaryGrowth)}; partner ${formatINR(i.partnerAnnual)}/yr`, source: "Your input" },
    { key: "acc", label: "Chance of accepting an offer", value: `${formatPct(i.acceptIfRenting, 0)} while renting, ${formatPct(i.acceptIfOwning, 0)} while owning (owner moves by ${i.ownerMoveMode === "sell" ? "selling" : "renting the home out"})`, source: "Your judgement" },
    { key: "disc", label: "Discount rate", value: formatPct(i.discountRate), source: "Your choice" },
    { key: "home", label: "Home", value: `${formatINR(i.homeValue)}, loan ${formatINR(i.loanOutstanding)} at ${formatPct(i.loanRate, 2)}; growth ${formatPct(i.priceGrowth)}; selling costs ${formatPct(i.sellCostRate)}`, source: "Your input" },
    { key: "rent", label: "Renting", value: `${formatINR(i.currentRent)}/mo rising ${formatPct(i.rentGrowth)}; letting out yields ${formatPct(i.rentalYield)} gross`, source: "Your input" },
  ];
}
