/**
 * Tool 9 — Supporting parents (or other family) while planning my own future.
 *
 * Two (or more) households, kept separate. For each supported household and month:
 *   need     = essential living cost (care inflation, care-intensity steps) + healthcare
 *   gap      = max(0, need − their reliable own income − RELIABLE sibling/third-party contributions)
 *   (optionally drawn first from their own liquid savings if they choose to use them; their house/inheritance is never
 *   assumed available.)
 *   support you pay = max(gap, your minimum commitment) + optional extra, for the support period you set.
 * Your household: income − essentials − housing for the chosen arrangement − support − caregiver/commute changes
 * + shared-expense saving (counted once) → surplus invested; deficit draws your cash, then investments, then is
 * recorded as a shortfall (and support falls below your commitment). Goals are taken from the same pool at their dates.
 * Money transferred to family is an outflow; their assets (incl. any home whose EMI you pay) are not added to your wealth
 * unless you own a share.
 */
import { Validator } from "../core/validate";
import { envelope, type Assumption, type ResultEnvelope } from "../core/meta";
import { formatINR, formatINRCompact, formatPct } from "../core/money";
import { futureCost, presentValue } from "../core/rates";

export interface Dependent {
  id: string; label: string;
  monthlyNeed: number; healthcareMonthly: number; careInflation: number;
  careSteps: { year: number; extraMonthly: number }[];
  ownIncome: number; incomeInflationLinked: boolean;
  ownSavings: number; useOwnSavingsFirst: boolean;
  sibling: { monthly: number; reliable: boolean; endsYear: number | null };
  supportYears: number;
}

export interface Arrangement {
  id: string; label: string;
  upfront: number;               // moving, retrofit, purchase costs
  monthlyHousing: number;        // YOUR household's housing cost under this arrangement (today's ₹)
  dependentHousingSaved: number; // reduction in dependents' monthly need (e.g. they stop paying rent)
  sharedSavings: number;         // shared groceries/utilities saved per month (counted once)
  caregiverMonthly: number;
  commuteMonthly: number;        // extra commuting/time cost
  incomeChange: number;          // career effect on your take-home per month (− for reduced hours)
  ownershipShareOfAsset: number; // value of any property share YOU own that this creates (rupees today), else 0
  independence: number; proximity: number; accessibility: number; privacy: number; // user ratings 1–5, shown separately
}

export interface FSInput {
  takeHome: number; incomeGrowth: number; essentials: number; inflation: number;
  liquid: number; investments: number; investReturn: number; cashReserve: number;
  yearsToRetirement: number; retirementTargetToday: number; retirementSavingsNow: number;
  educationTargetToday: number; educationYears: number; educationInflation: number;
  dependents: Dependent[];
  arrangements: Arrangement[];
  minCommitment: number; extraSupport: number;
  horizonYears: number; discountRate: number;
  stress?: { careHigher?: boolean; earlyRetireYears?: number; siblingStops?: boolean; jobLossMonths?: number } | null;
}

export interface ArrangementResult {
  id: string; label: string;
  totalSupport: number; totalSupportPV: number; incrementalHousing: number;
  retirementProjected: number; retirementTarget: number; retirementShortfall: number;
  educationShortfall: number; minCash: number; shortMonths: number; commitmentMissedMonths: number;
  supportByYear: { year: number; support: number; gap: number }[];
  firstMonth: { yourIncome: number; essentials: number; housing: number; support: number; caregiver: number; shared: number; surplus: number; dependentNeed: number; dependentIncome: number; sibling: number };
  ratings: { independence: number; proximity: number; accessibility: number; privacy: number };
  affordableExtra: number | null;
}

export interface FSResult { arrangements: ArrangementResult[]; feasibleMinimum: boolean; sensitivity: { label: string; byArrangement: Record<string, number> }[] }

export const T09_DEMO: FSInput = {
  takeHome: 1_80_000, incomeGrowth: 0.06, essentials: 70_000, inflation: 0.05, liquid: 4_00_000, investments: 10_00_000, investReturn: 0.09, cashReserve: 3_00_000,
  yearsToRetirement: 25, retirementTargetToday: 2_00_00_000, retirementSavingsNow: 15_00_000, educationTargetToday: 20_00_000, educationYears: 12, educationInflation: 0.08,
  dependents: [{ id: "p", label: "Parents", monthlyNeed: 30_000, healthcareMonthly: 5_000, careInflation: 0.08, careSteps: [{ year: 8, extraMonthly: 15_000 }], ownIncome: 5_000, incomeInflationLinked: false, ownSavings: 0, useOwnSavingsFirst: false, sibling: { monthly: 10_000, reliable: true, endsYear: 5 }, supportYears: 20 }],
  arrangements: [
    { id: "separate", label: "Live separately, send support", upfront: 0, monthlyHousing: 30_000, dependentHousingSaved: 0, sharedSavings: 0, caregiverMonthly: 0, commuteMonthly: 0, incomeChange: 0, ownershipShareOfAsset: 0, independence: 5, proximity: 2, accessibility: 2, privacy: 5 },
    { id: "near", label: "Rent near family", upfront: 60_000, monthlyHousing: 33_000, dependentHousingSaved: 0, sharedSavings: 0, caregiverMonthly: 0, commuteMonthly: 3_000, incomeChange: 0, ownershipShareOfAsset: 0, independence: 4, proximity: 4, accessibility: 3, privacy: 4 },
    { id: "shared", label: "Shared multigenerational home", upfront: 1_50_000, monthlyHousing: 45_000, dependentHousingSaved: 12_000, sharedSavings: 6_000, caregiverMonthly: 0, commuteMonthly: 2_000, incomeChange: 0, ownershipShareOfAsset: 0, independence: 2, proximity: 5, accessibility: 4, privacy: 2 },
  ],
  minCommitment: 20_000, extraSupport: 0, horizonYears: 25, discountRate: 0.07, stress: null,
};

export function validateT09(i: FSInput) {
  const v = new Validator();
  v.num("takeHome", i.takeHome, { label: "Your take-home income", min: 0 });
  v.num("essentials", i.essentials, { label: "Your essential spending", min: 0 });
  v.num("horizonYears", i.horizonYears, { label: "Horizon", min: 1, max: 50 });
  v.num("minCommitment", i.minCommitment, { label: "Minimum support", min: 0 });
  v.check(i.arrangements.length > 0, "arrangements", "Add at least one living arrangement.");
  for (const d of i.dependents) {
    v.check(d.monthlyNeed >= 0 && d.ownIncome >= 0, `dep.${d.id}`, `"${d.label}": amounts can't be negative.`);
    v.check(d.supportYears > 0, `dep.${d.id}`, `"${d.label}": support period must be positive.`);
  }
  return v;
}

function simulate(i: FSInput, a: Arrangement, extra = i.extraSupport) {
  const H = Math.round(i.horizonYears * 12);
  const mInv = Math.pow(1 + i.investReturn, 1 / 12) - 1;
  const careUp = i.stress?.careHigher ? 1.3 : 1;
  const sepHousing = i.arrangements.find((x) => x.id === "separate")?.monthlyHousing ?? i.arrangements[0].monthlyHousing;
  let cash = Math.min(i.liquid, i.cashReserve), inv = i.investments + Math.max(0, i.liquid - i.cashReserve), retire = i.retirementSavingsNow, short = 0;
  // upfront cost
  { let need = a.upfront; const c = Math.min(cash, need); cash -= c; need -= c; const d = Math.min(inv, need); inv -= d; need -= d; short += need; }
  const depSavings = i.dependents.map((d) => d.ownSavings);
  let totalSupport = 0, supportPV = 0, incHousing = 0, minCash = cash + inv - short, shortMonths = 0, missed = 0, eduShort = 0;
  const byYear: { year: number; support: number; gap: number }[] = [];
  let firstMonth: ArrangementResult["firstMonth"] | null = null;
  const retireMonth = Math.round((i.yearsToRetirement - (i.stress?.earlyRetireYears ?? 0)) * 12);
  const eduMonth = Math.round(i.educationYears * 12);
  const retireTarget = futureCost(i.retirementTargetToday, i.inflation, i.yearsToRetirement);
  let retireSnap: number | null = null;
  for (let m = 1; m <= H; m++) {
    const y = Math.floor((m - 1) / 12);
    inv *= 1 + mInv; retire *= 1 + mInv;
    if (short > 0) short *= 1 + Math.pow(1.16, 1 / 12) - 1;
    const infl = Math.pow(1 + i.inflation, y);
    let income = m <= retireMonth ? i.takeHome * Math.pow(1 + i.incomeGrowth, y) + a.incomeChange * infl : 0;
    if (i.stress?.jobLossMonths && m >= 13 && m < 13 + i.stress.jobLossMonths) income = 0;
    // dependents
    let support = 0, gapTotal = 0, depNeed = 0, depInc = 0, sib = 0;
    i.dependents.forEach((d, k) => {
      if (m > d.supportYears * 12) return;
      const ci = Math.pow(1 + d.careInflation, y);
      const steps = d.careSteps.filter((s) => y + 1 >= s.year).reduce((s, x) => s + x.extraMonthly, 0);
      const need = Math.max(0, (d.monthlyNeed + steps) * ci * careUp + d.healthcareMonthly * ci * careUp - (k === 0 ? a.dependentHousingSaved * infl : 0));
      const inc = d.ownIncome * (d.incomeInflationLinked ? infl : 1);
      const sibOk = d.sibling.reliable && !i.stress?.siblingStops && (d.sibling.endsYear == null || y < d.sibling.endsYear);
      const s = sibOk ? d.sibling.monthly : 0;
      let gap = Math.max(0, need - inc - s);
      if (d.useOwnSavingsFirst && depSavings[k] > 0) { const u = Math.min(depSavings[k], gap); depSavings[k] -= u; gap -= u; }
      gapTotal += gap; depNeed += need; depInc += inc; sib += s;
    });
    const anySupport = i.dependents.some((d) => m <= d.supportYears * 12);
    support = anySupport ? Math.max(gapTotal, i.minCommitment * (i.dependents.length ? 1 : 0)) + extra : 0;
    const housing = a.monthlyHousing * infl;
    incHousing += (a.monthlyHousing - sepHousing) * infl;
    const caregiver = a.caregiverMonthly * infl, commute = a.commuteMonthly * infl, shared = a.sharedSavings * infl;
    const essentials = i.essentials * infl;
    let flow = income - essentials - housing - caregiver - commute + shared - support;
    if (m === 1) firstMonth = { yourIncome: income, essentials, housing, support, caregiver: caregiver + commute, shared, surplus: flow, dependentNeed: depNeed, dependentIncome: depInc, sibling: sib };
    let paidSupport = support;
    if (flow >= 0) {
      const rp = Math.min(short, flow); short -= rp; flow -= rp;
      const top = Math.max(0, Math.min(flow, i.cashReserve * infl - cash)); cash += top; flow -= top;
      inv += flow;
    } else {
      let need = -flow;
      const c = Math.min(cash, need); cash -= c; need -= c;
      const d = Math.min(inv, need); inv -= d; need -= d;
      if (need > 1) { short += need; shortMonths++; paidSupport = Math.max(0, support - need); }
    }
    if (anySupport && paidSupport < Math.min(support, Math.max(gapTotal, i.minCommitment)) - 1) missed++;
    totalSupport += support; supportPV += presentValue(support, i.discountRate, m);
    if ((m - 1) % 12 === 0) byYear.push({ year: y + 1, support: 0, gap: 0 });
    byYear[byYear.length - 1].support += support; byYear[byYear.length - 1].gap += gapTotal;
    if (m === eduMonth && i.educationTargetToday > 0) {
      let need = futureCost(i.educationTargetToday, i.educationInflation, i.educationYears);
      const d = Math.min(inv, need); inv -= d; need -= d; const c = Math.min(cash, need); cash -= c; need -= c; eduShort = need;
    }
    minCash = Math.min(minCash, cash + inv - short);
    if (m === retireMonth) retireSnap = retire + Math.max(0, inv + cash - short);
  }
  // retirement pool: dedicated savings + whatever general investments remain at retirement (or horizon)
  const retirementProjected = retireSnap ?? retire + Math.max(0, inv + cash - short); // measured at retirement if within the horizon
  return { totalSupport, supportPV, incHousing, retirementProjected, retireTarget, eduShort, minCash, shortMonths, missed, byYear, firstMonth: firstMonth! };
}

export function runT09(i: FSInput): ResultEnvelope<FSResult> {
  const v = validateT09(i);
  const assumptions = describeT09(i);
  const limitations = [
    "No access to your family's home or any inheritance is assumed. No legal, estate or inheritance advice is given.",
    "Unreliable sibling contributions are excluded from the base case; switch them on only if you can count on them.",
    "Retirement readiness = your retirement savings plus your general pool at the retirement date (or the horizon end, if earlier), against your target.",
    "Ratings for independence, proximity, accessibility and privacy are yours and are shown separately from the money.",
  ];
  if (!v.ok) return envelope<FSResult>("family-support", { ok: false, issues: v.issues, result: null, assumptions, warnings: [], limitations });
  const arrangements: ArrangementResult[] = i.arrangements.map((a) => {
    const s = simulate(i, a);
    // affordable extra support: largest extra with no shortfall months and goals not worse than without extra by more than ₹1
    let lo = 0, hi = Math.max(10_000, i.takeHome), ok = (x: number) => { const r = simulate(i, a, x); return r.shortMonths === 0 && r.eduShort <= 1; };
    let affordableExtra: number | null = null;
    if (ok(0)) { if (ok(hi)) affordableExtra = hi; else { for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; } affordableExtra = Math.floor(lo / 100) * 100; } }
    return {
      id: a.id, label: a.label, totalSupport: s.totalSupport, totalSupportPV: s.supportPV, incrementalHousing: s.incHousing,
      retirementProjected: s.retirementProjected, retirementTarget: s.retireTarget, retirementShortfall: Math.max(0, s.retireTarget - s.retirementProjected),
      educationShortfall: s.eduShort, minCash: s.minCash, shortMonths: s.shortMonths, commitmentMissedMonths: s.missed, supportByYear: s.byYear, firstMonth: s.firstMonth,
      ratings: { independence: a.independence, proximity: a.proximity, accessibility: a.accessibility, privacy: a.privacy }, affordableExtra,
    };
  });
  const sensitivity = [
    { label: "Care costs 30% higher", f: { ...i, stress: { ...(i.stress ?? {}), careHigher: true } } },
    { label: "Care inflation +2 points", f: { ...i, dependents: i.dependents.map((d) => ({ ...d, careInflation: d.careInflation + 0.02 })) } },
    { label: "Sibling support stops", f: { ...i, stress: { ...(i.stress ?? {}), siblingStops: true } } },
  ].map((x) => ({ label: x.label, byArrangement: Object.fromEntries(i.arrangements.map((a) => { const s = simulate(x.f, a); return [a.id, Math.max(0, s.retireTarget - s.retirementProjected)]; })) }));
  const feasibleMinimum = arrangements.some((a) => a.commitmentMissedMonths === 0);
  const warnings = v.issues.filter((x) => x.level === "warning").map((x) => x.message);
  if (!feasibleMinimum) warnings.push("None of the arrangements lets you keep up your minimum support every month under these assumptions.");
  for (const d of i.dependents) if (d.sibling.monthly > 0 && !d.sibling.reliable) warnings.push(`${d.label}: the ${formatINRCompact(d.sibling.monthly)}/month sibling contribution is excluded because it isn't marked reliable.`);
  return envelope("family-support", { ok: true, issues: v.issues, assumptions, warnings, limitations, result: { arrangements, feasibleMinimum, sensitivity } });
}

export function describeT09(i: FSInput): Assumption[] {
  return [
    { key: "you", label: "Your household", value: `Take-home ${formatINR(i.takeHome)}/mo growing ${formatPct(i.incomeGrowth)}; essentials ${formatINR(i.essentials)}/mo; inflation ${formatPct(i.inflation)}`, source: "Your input" },
    { key: "care", label: "Care costs", value: i.dependents.map((d) => `${d.label}: ${formatINR(d.monthlyNeed + d.healthcareMonthly)}/mo rising ${formatPct(d.careInflation)} for ${d.supportYears} yrs`).join("; "), source: "Your input" },
    { key: "commit", label: "Your minimum support", value: `${formatINR(i.minCommitment)}/mo (more if their gap is larger)${i.extraSupport ? ` + ${formatINR(i.extraSupport)} optional` : ""}`, source: "Your choice" },
    { key: "goals", label: "Your goals", value: `Retirement ${formatINR(i.retirementTargetToday)} (today's ₹) in ${i.yearsToRetirement} yrs; education ${formatINR(i.educationTargetToday)} in ${i.educationYears} yrs`, source: "Your input" },
    { key: "ret", label: "Investment return", value: `${formatPct(i.investReturn)} after tax; PV at ${formatPct(i.discountRate)}`, source: "Illustrative assumption" },
  ];
}
