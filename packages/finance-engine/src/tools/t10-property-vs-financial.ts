/**
 * Tool 10 — Invest in a rental property or in financial assets?
 *
 * Same starting capital and same monthly budget for every option, same horizon (the goal date).
 *   Property path: capital pays the down payment and acquisition costs; anything left is invested in the financial
 *   alternative. Each month: rent received (after vacancy months, collection delay ignored), minus management fee,
 *   maintenance/society charges, property tax and insurance, minus the EMI; plus the monthly budget. A positive
 *   result is invested in the financial alternative; a negative one is drawn from those investments, then recorded as
 *   an unfunded deficit. Rental income tax (yearly) = marginal rate × max(0, 70% × (rent − municipal tax) − interest).
 *   Financial path: capital and the monthly budget are invested.
 * Outcome: liquidatable after-tax wealth at the deadline — investments after gains tax plus property sale value less
 * selling costs, capital-gains tax and loan payoff. A paper value is shown separately. Levered property is never
 * compared by CAGR alone; debt, cash burden, concentration and time to sell are shown alongside.
 */
import { amortize } from "../core/loan";
import { InvestmentAccount, monthlyDeterministic, monthlyFromShock } from "../core/returns";
import { maxLoan, minDownPayment, acquisitionCost, upfrontCosts, saleProceeds } from "../core/property";
import { Validator } from "../core/validate";
import { envelope, type Assumption, type ResultEnvelope } from "../core/meta";
import { formatINR, formatINRCompact, formatPct } from "../core/money";
import { irrMonthly, npvMonthly } from "../core/irr";
import { findCrossings, type CrossingResult } from "../core/breakeven";
import { shockMatrix } from "../core/prng";
import { band, countWhere, type Band } from "../core/stats";
import { runChunked } from "../core/scheduler";

export type OptionId = "cash-property" | "levered-property" | "financial";

export interface PVFInput {
  capital: number; monthlyBudget: number; goalAmount: number; goalYears: number; existingPortfolio: number;
  price: number; downPayment: number; loanRate: number; loanYears: number;
  stampRate: number; registrationRate: number; brokerageRate: number; furnishing: number;
  status: "completed" | "under-construction";
  monthlyRent: number; vacancyMonthsPerYear: number; rentEscalation: number; managementFee: number;
  maintenanceMonthly: number; propertyTaxAnnual: number; insuranceAnnual: number;
  renovation: { year: number; amount: number } | null;
  priceGrowth: number; priceVol: number; sellCostRate: number; saleMonths: number; forcedSaleDiscount: number;
  ltcgRate: number; marginalRate: number;
  finReturn: number; finVol: number; finGainsTax: number;
  correlation: number; discountRate: number;
  // stress knobs
  stress?: { zeroRent?: boolean; noGrowth?: boolean; vacancy12?: boolean; rateUp?: boolean; forcedSale?: boolean } | null;
}

export interface OptionResult {
  id: OptionId; label: string; feasible: boolean; reason: string | null;
  upfront: number; loan: number; emi: number;
  wealth: number; paperWealth: number; goalCoverage: number;
  yearOneCashYield: number | null; deficitMonths: number; maxDeficit: number; unfunded: number;
  leverage: number; concentration: number; timeToCashMonths: number;
  npv: number | null; irr: { status: "unique" | "multiple" | "none"; irr: number | null; roots: number[] } | null;
  series: { year: number; wealth: number; paper: number; netRentCash: number }[];
  firstYear: { rent: number; vacancyLoss: number; operating: number; noi: number; debtService: number; tax: number; netCash: number };
}

export interface PVFResult {
  options: OptionResult[];
  breakEvenGrowth: CrossingResult | null;
  gridGrowthYield: { growth: number[]; yields: number[]; diff: number[][] } | null;
  gridReturnRate: { returns: number[]; rates: number[]; diff: number[][] } | null;
  capitalNeeded: number;
  unsupported: string | null;
}

export const T10_DEMO: PVFInput = {
  capital: 35_00_000, monthlyBudget: 20_000, goalAmount: 1_50_00_000, goalYears: 10, existingPortfolio: 10_00_000,
  price: 80_00_000, downPayment: 20_00_000, loanRate: 0.085, loanYears: 20,
  stampRate: 0.06, registrationRate: 0.01, brokerageRate: 0.01, furnishing: 2_00_000, status: "completed",
  monthlyRent: 22_000, vacancyMonthsPerYear: 1, rentEscalation: 0.05, managementFee: 0.05,
  maintenanceMonthly: 3_500, propertyTaxAnnual: 10_000, insuranceAnnual: 4_000, renovation: { year: 7, amount: 3_00_000 },
  priceGrowth: 0.05, priceVol: 0.08, sellCostRate: 0.02, saleMonths: 4, forcedSaleDiscount: 0.1, ltcgRate: 0.125, marginalRate: 0.3,
  finReturn: 0.09, finVol: 0.14, finGainsTax: 0.125, correlation: 0.3, discountRate: 0.08, stress: null,
};

const LABEL: Record<OptionId, string> = { "cash-property": "All-cash property", "levered-property": "Property with a loan", financial: "Financial assets" };

export function validateT10(i: PVFInput) {
  const v = new Validator();
  v.num("capital", i.capital, { label: "Capital", min: 0 });
  v.num("monthlyBudget", i.monthlyBudget, { label: "Monthly budget", min: 0 });
  v.num("goalYears", i.goalYears, { label: "Goal date", min: 1, max: 40 });
  v.num("price", i.price, { label: "Property price", min: 1 });
  v.num("monthlyRent", i.monthlyRent, { label: "Monthly rent", min: 0 });
  v.num("vacancyMonthsPerYear", i.vacancyMonthsPerYear, { label: "Vacancy", min: 0, max: 12 });
  v.num("finReturn", i.finReturn, { label: "Financial return", min: -0.5, max: 0.3 });
  v.num("priceGrowth", i.priceGrowth, { label: "Price growth", min: -0.3, max: 0.3 });
  v.check(Math.abs(i.correlation) <= 0.99, "correlation", "Correlation must be between −0.99 and 0.99.");
  return v;
}

interface Paths { fin: Float64Array; prop: Float64Array } // monthly returns; prop = monthly price change

function detPaths(i: PVFInput, H: number): Paths {
  const fin = new Float64Array(H).fill(monthlyDeterministic(i.finReturn));
  const prop = new Float64Array(H).fill(i.stress?.noGrowth ? 0 : monthlyDeterministic(i.priceGrowth));
  return { fin, prop };
}

function runOption(i: PVFInput, id: OptionId, p: Paths, withSeries: boolean): OptionResult {
  const H = Math.round(i.goalYears * 12);
  const costs = { stampDutyRate: i.stampRate, registrationRate: i.registrationRate, brokerageRate: i.brokerageRate, otherFixed: i.furnishing };
  const isProp = id !== "financial";
  const minDp = minDownPayment(i.price, i.price);
  const dp = id === "cash-property" ? i.price : Math.max(minDp, Math.min(i.price, i.downPayment));
  const loan = isProp ? i.price - dp : 0;
  const upfront = isProp ? dp + upfrontCosts(i.price, costs) : 0;
  let feasible = true, reason: string | null = null;
  if (isProp && i.downPayment < minDp - 1 && id === "levered-property") { reason = `Down payment below the lender minimum (${formatINRCompact(minDp)}); minimum used.`; }
  if (isProp && upfront > i.capital + 1) { feasible = false; reason = `Needs ${formatINRCompact(upfront)} upfront; you have ${formatINRCompact(i.capital)}.`; }
  if (isProp && loan > maxLoan(i.price) + 1) { feasible = false; reason = "Loan exceeds the lender limit."; }
  const sched = loan > 0 ? amortize({ principal: loan, annualRate: i.loanRate, months: Math.round(i.loanYears * 12), rateChanges: i.stress?.rateUp ? [{ month: 13, annualRate: i.loanRate + 0.02 }] : [], resetMode: "tenure", maxMonths: Math.round(i.loanYears * 12) + 60 }, H) : null;
  const acct = new InvestmentAccount(isProp ? Math.max(0, i.capital - upfront) : i.capital);
  let value = isProp ? i.price : 0, unfunded = 0, deficitMonths = 0, maxDeficit = 0, interestYear = 0, rentYear = 0, muniYear = 0;
  const flows: number[] = [isProp ? -upfront : 0];
  const series: OptionResult["series"] = [];
  const fy = { rent: 0, vacancyLoss: 0, operating: 0, noi: 0, debtService: 0, tax: 0, netCash: 0 };
  const infl = (m: number) => Math.pow(1.05, Math.floor((m - 1) / 12));
  const vacMonths = i.stress?.vacancy12 ? 12 : i.vacancyMonthsPerYear;
  for (let m = 1; m <= H; m++) {
    acct.grow(p.fin[m - 1]);
    if (unfunded > 0) unfunded *= 1 + monthlyDeterministic(0.16);
    let net = 0;
    if (isProp) {
      value *= 1 + p.prop[m - 1];
      const gross = i.stress?.zeroRent ? 0 : i.monthlyRent * Math.pow(1 + i.rentEscalation, Math.floor((m - 1) / 12));
      const monthInYear = ((m - 1) % 12) + 1;
      const vacant = i.stress?.vacancy12 ? m <= 12 : monthInYear <= Math.round(vacMonths);
      const rent = vacant ? 0 : gross;
      const operating = gross * (vacant ? 0 : i.managementFee) + i.maintenanceMonthly * infl(m) + (i.propertyTaxAnnual + i.insuranceAnnual) * infl(m) / 12 + (i.renovation && m === Math.round(i.renovation.year * 12) ? i.renovation.amount : 0);
      const row = sched?.rows[m - 1];
      const ds = row?.payment ?? 0;
      interestYear += row?.interest ?? 0; rentYear += rent; muniYear += i.propertyTaxAnnual * infl(m) / 12;
      let tax = 0;
      if (m % 12 === 0) { tax = i.marginalRate * Math.max(0, 0.7 * (rentYear - muniYear) - interestYear); interestYear = 0; rentYear = 0; muniYear = 0; }
      net = rent - operating - ds - tax;
      if (m <= 12) { fy.rent += gross; fy.vacancyLoss += gross - rent; fy.operating += operating; fy.debtService += ds; fy.tax += tax; }
    }
    flows.push(net);
    let cash = i.monthlyBudget + net;
    if (cash >= 0) { const r = Math.min(unfunded, cash); unfunded -= r; cash -= r; acct.contribute(cash); }
    else { const got = acct.withdrawNet(-cash, i.finGainsTax).net; if (got < -cash - 1) { unfunded += -cash - got; deficitMonths++; } }
    maxDeficit = Math.max(maxDeficit, unfunded);
    if (withSeries && (m % 12 === 0 || m === H)) {
      const loanBal = sched?.rows[m - 1]?.closing ?? 0;
      const propNet = isProp ? saleProceeds(value, i.sellCostRate, acquisitionCost(i.price, costs), m, i.ltcgRate, i.marginalRate).net - loanBal : 0;
      series.push({ year: m / 12, wealth: acct.liquidationValue(i.finGainsTax) + propNet - unfunded, paper: acct.value + (isProp ? value - loanBal : 0) - unfunded, netRentCash: net });
    }
  }
  fy.noi = fy.rent - fy.vacancyLoss - fy.operating;
  fy.netCash = fy.noi - fy.debtService - fy.tax;
  const loanEnd = sched?.rows[H - 1]?.closing ?? 0;
  const saleValue = value * (i.stress?.forcedSale ? 1 - i.forcedSaleDiscount : 1);
  const propNet = isProp ? saleProceeds(saleValue, i.sellCostRate, acquisitionCost(i.price, costs), H, i.ltcgRate, i.marginalRate).net - loanEnd : 0;
  const wealth = acct.liquidationValue(i.finGainsTax) + propNet - unfunded;
  const paper = acct.value + (isProp ? value - loanEnd : 0) - unfunded;
  let npv: number | null = null, irr: OptionResult["irr"] = null;
  if (isProp) { flows[flows.length - 1] += propNet; npv = npvMonthly(flows, i.discountRate); irr = irrMonthly(flows); }
  const totalAssets = Math.max(1, (isProp ? i.price : 0) + Math.max(0, i.capital - (isProp ? upfront : 0)) + i.existingPortfolio);
  return {
    id, label: LABEL[id], feasible, reason, upfront, loan, emi: sched?.initialEmi ?? 0, wealth, paperWealth: paper,
    goalCoverage: i.goalAmount > 0 ? wealth / i.goalAmount : 1,
    yearOneCashYield: isProp && upfront > 0 ? fy.netCash / upfront : null,
    deficitMonths, maxDeficit, unfunded, leverage: isProp ? loan / i.price : 0, concentration: isProp ? i.price / totalAssets : 0,
    timeToCashMonths: isProp ? i.saleMonths : 0.1, npv, irr, series, firstYear: fy,
  };
}

function runAll(i: PVFInput, p: Paths, withSeries: boolean) {
  return (["cash-property", "levered-property", "financial"] as OptionId[]).map((id) => runOption(i, id, p, withSeries));
}

export function runT10(i: PVFInput): ResultEnvelope<PVFResult> {
  const v = validateT10(i);
  const assumptions = describeT10(i);
  const limitations = [
    "Completed, ready-to-let property only. Under-construction purchases (phased payments, delayed possession, GST) are not supported.",
    "Rental yields, vacancy, price growth and returns are your assumptions; no local market data is used.",
    "Rental income tax ignores the set-off of house-property losses against other income (conservative).",
    "IRR is shown only when a single root exists; terminal wealth and NPV are the primary measures.",
  ];
  if (!v.ok) return envelope<PVFResult>("property-vs-financial", { ok: false, issues: v.issues, result: null, assumptions, warnings: [], limitations });
  if (i.status === "under-construction") return envelope("property-vs-financial", { ok: true, issues: v.issues, assumptions, limitations, warnings: ["Under-construction property is not supported."], result: { options: [], breakEvenGrowth: null, gridGrowthYield: null, gridReturnRate: null, capitalNeeded: 0, unsupported: "Under-construction property needs phased payments, delayed possession, no rent until completion and GST treatment. This tool supports completed property only; please model a completed unit or use expected net figures elsewhere." } });
  const H = Math.round(i.goalYears * 12);
  const options = runAll(i, detPaths(i, H), true);
  const lev = options[1], fin = options[2];
  const target = lev.feasible ? "levered-property" : options[0].feasible ? "cash-property" : null;
  const gap = (ii: PVFInput) => { const ps = detPaths(ii, H); const o = runAll(ii, ps, false); return o.find((x) => x.id === target)!.wealth - o[2].wealth; };
  const breakEvenGrowth = target ? findCrossings((g) => gap({ ...i, priceGrowth: g }), -0.05, 0.15, 40, 1e-5) : null;
  let gridGrowthYield: PVFResult["gridGrowthYield"] = null, gridReturnRate: PVFResult["gridReturnRate"] = null;
  if (target) {
    const growth = [i.priceGrowth - 0.03, i.priceGrowth - 0.015, i.priceGrowth, i.priceGrowth + 0.015, i.priceGrowth + 0.03];
    const baseYield = (i.monthlyRent * 12) / i.price;
    const yields = [baseYield - 0.01, baseYield, baseYield + 0.01, baseYield + 0.02].filter((y) => y >= 0);
    gridGrowthYield = { growth, yields, diff: growth.map((g) => yields.map((y) => gap({ ...i, priceGrowth: g, monthlyRent: (y * i.price) / 12 }))) };
    const returns = [i.finReturn - 0.03, i.finReturn - 0.015, i.finReturn, i.finReturn + 0.015, i.finReturn + 0.03];
    const rates = [Math.max(0, i.loanRate - 0.01), i.loanRate, i.loanRate + 0.01, i.loanRate + 0.02];
    gridReturnRate = { returns, rates, diff: returns.map((r) => rates.map((lr) => gap({ ...i, finReturn: r, loanRate: lr }))) };
  }
  const costs = { stampDutyRate: i.stampRate, registrationRate: i.registrationRate, brokerageRate: i.brokerageRate, otherFixed: i.furnishing };
  const capitalNeeded = minDownPayment(i.price, i.price) + upfrontCosts(i.price, costs);
  const warnings = v.issues.filter((x) => x.level === "warning").map((x) => x.message);
  for (const o of options) {
    if (!o.feasible) warnings.push(`${o.label}: ${o.reason}`);
    else if (o.reason) warnings.push(`${o.label}: ${o.reason}`);
    if (o.feasible && o.deficitMonths > 0) warnings.push(`${o.label}: your budget and side investments don't cover the property's costs in ${o.deficitMonths} months (peak gap ${formatINRCompact(o.maxDeficit)}).`);
    if (o.feasible && o.id !== "financial" && o.wealth < o.paperWealth * 0.85) warnings.push(`${o.label}: selling costs and tax take ${formatINRCompact(o.paperWealth - o.wealth)} off the paper value.`);
    if (o.irr?.status === "multiple") warnings.push(`${o.label}: cash flows change sign more than once, so there are several IRRs (${o.irr.roots.map((x) => formatPct(x, 1)).join(", ")}). Use wealth and NPV instead.`);
  }
  if (i.saleMonths > 0) warnings.push(`A property typically takes ${i.saleMonths} months to sell. If the goal can't wait, see the forced-sale stress test.`);
  return envelope("property-vs-financial", { ok: true, issues: v.issues, assumptions, warnings, limitations, result: { options, breakEvenGrowth, gridGrowthYield, gridReturnRate, capitalNeeded, unsupported: null } });
}

export interface T10Sim { runs: number; seed: number; byOption: Record<OptionId, { wealth: Band; goalMet: number; deficitPaths: number }>; propertyBeatsFinancial: number }
export async function simulateT10(i: PVFInput, opts: { runs?: number; seed?: number; signal?: AbortSignal; onProgress?: (d: number, t: number) => void } = {}): Promise<T10Sim> {
  const runs = opts.runs ?? 1000, seed = opts.seed ?? 20261128;
  const H = Math.round(i.goalYears * 12);
  const sm = shockMatrix(seed, runs, H, [[1, i.correlation], [i.correlation, 1]]);
  const out: Record<OptionId, number[]> = { "cash-property": [], "levered-property": [], financial: [] };
  const goal: Record<OptionId, number> = { "cash-property": 0, "levered-property": 0, financial: 0 }, def: Record<OptionId, number> = { "cash-property": 0, "levered-property": 0, financial: 0 };
  await runChunked(runs, (r) => {
    const fin = new Float64Array(H), prop = new Float64Array(H);
    for (let m = 0; m < H; m++) { const b = (r * H + m) * 2; fin[m] = monthlyFromShock({ annual: i.finReturn, volatility: i.finVol }, sm.data[b]); prop[m] = i.stress?.noGrowth ? 0 : monthlyFromShock({ annual: i.priceGrowth, volatility: i.priceVol }, sm.data[b + 1]); }
    for (const o of runAll(i, { fin, prop }, false)) { out[o.id].push(o.wealth); if (o.wealth >= i.goalAmount) goal[o.id]++; if (o.deficitMonths > 0) def[o.id]++; }
  }, { signal: opts.signal, onProgress: opts.onProgress, chunk: 50 });
  const byOption = {} as T10Sim["byOption"];
  (Object.keys(out) as OptionId[]).forEach((k) => (byOption[k] = { wealth: band(out[k]), goalMet: goal[k], deficitPaths: def[k] }));
  return { runs, seed, byOption, propertyBeatsFinancial: countWhere(runs, (k) => out["levered-property"][k] > out.financial[k]) };
}

export function describeT10(i: PVFInput): Assumption[] {
  return [
    { key: "cap", label: "Common budget", value: `${formatINR(i.capital)} now + ${formatINR(i.monthlyBudget)}/month in every option; goal ${formatINR(i.goalAmount)} in ${i.goalYears} years`, source: "Your input" },
    { key: "prop", label: "Property", value: `${formatINR(i.price)}; costs: stamp ${formatPct(i.stampRate)}, registration ${formatPct(i.registrationRate)}, brokerage ${formatPct(i.brokerageRate)}, furnishing ${formatINR(i.furnishing)}`, source: "Your input" },
    { key: "rent", label: "Rent", value: `${formatINR(i.monthlyRent)}/mo (${formatPct((i.monthlyRent * 12) / i.price, 1)} gross yield) rising ${formatPct(i.rentEscalation)}; ${i.vacancyMonthsPerYear} vacant month(s)/yr; ${formatPct(i.managementFee)} management`, source: "Your input — not a market estimate" },
    { key: "loan", label: "Loan", value: `Down payment ${formatINR(i.downPayment)} at ${formatPct(i.loanRate, 2)} for ${i.loanYears} yrs (lender LTV limits applied)`, source: "Your input" },
    { key: "exit", label: "Exit", value: `${formatPct(i.sellCostRate)} selling costs; ${i.saleMonths} months to sell; long-term gains tax ${formatPct(i.ltcgRate)}`, source: "Illustrative" },
    { key: "fin", label: "Financial alternative", value: `${formatPct(i.finReturn)} a year after fees (volatility ${formatPct(i.finVol, 0)}); ${formatPct(i.finGainsTax)} tax on gains at exit`, source: "Illustrative assumption" },
    { key: "corr", label: "Correlation (simulation)", value: `${i.correlation} between property prices and financial returns`, source: "Your assumption" },
  ];
}
