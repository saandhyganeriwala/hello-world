/**
 * Tool 1 — Buy, rent or wait? Life-path housing simulator (self-use home).
 *
 * Three paths start with the SAME liquid savings, the SAME household income and non-housing spending, and the same
 * calendar/horizon. They differ only in housing:
 *   buy   — buy now (if financing and cash allow), live in it;
 *   rent  — keep renting an equivalent home, invest the difference;
 *   delay — rent for `delayYears`, then buy the same home at its then-current price (if financing and cash allow).
 *
 * Monthly ordering: (1) balances grow (investments, cash, property index, any unfunded shortfall at credit rate);
 * (2) income and non-housing spending incl. life events; (3) housing cash flows for the path (EMI from the loan schedule,
 * maintenance, property tax, insurance, or rent; rental income if let out); (4) relocation / sale / purchase events;
 * (5) the month's surplus tops up the cash reserve then goes to investments; a deficit draws cash, then investments
 * (gains-taxed), then is recorded as an unfunded shortfall (an affordability breach — never hidden).
 * Net worth uses a LIQUIDATION basis: property at value less selling costs and capital-gains tax, investments after
 * gains tax, recoverable rent deposit, minus loan and shortfall. Principal repaid is not double counted: it reduces
 * the loan, which raises equity.
 */
import { amortize, type LoanSchedule } from "../core/loan";
import { InvestmentAccount, monthlyDeterministic, monthlyFromShock, netOfFee, type ReturnAssumption } from "../core/returns";
import { maxLoan, minDownPayment, acquisitionCost, upfrontCosts, saleProceeds, RBI_LTV_SOURCE, type PurchaseCosts } from "../core/property";
import { Validator } from "../core/validate";
import { envelope, type Assumption, type ResultEnvelope } from "../core/meta";
import { formatINR, formatINRCompact, formatPct } from "../core/money";
import { mulberry32, shockMatrix, deriveSeed } from "../core/prng";
import { band, countWhere, type Band } from "../core/stats";
import { runChunked } from "../core/scheduler";
import { findCrossings, type CrossingResult } from "../core/breakeven";
import { toTodaysRupees } from "../core/rates";

export type PathId = "buy" | "rent" | "delay";
export type EventKind = "relocation" | "job-loss" | "pay-rise" | "parent-support" | "child" | "partner-income" | "upgrade" | "retirement" | "custom";
export type RelocationAction = "sell" | "rent-out" | "return";

export interface LifeEvent {
  id: string;
  kind: EventKind;
  label: string;
  startMonth: number;           // 1-based month from today
  durationMonths: number | null; // null = until horizon
  oneOffCost: number;           // rupees at start (positive = cost)
  monthlyIncomeChange: number;  // + raise / − loss (take-home)
  monthlyExpenseChange: number; // + extra spending
  probability: number;          // 1 = certain (included in base case); <1 used in simulation; base case includes if `includeInBase`
  includeInBase: boolean;
  appliesTo: PathId[];
  relocation?: {
    action: RelocationAction;
    newRent: number;            // monthly rent at the new location (today's ₹ at event time)
    saleDelayMonths: number;
    saleDiscount: number;       // fraction below market for a quick sale
    vacancyMonths: number;      // before a tenant is found when letting out
    managementFee: number;      // fraction of rent
    movingCost: number;
  };
}

export interface BRWInput {
  rent: number;
  homePrice: number;
  liquidSavings: number;
  takeHome: number;
  essentialSpend: number;
  otherEmis: number;
  downPaymentMode: "minimum" | "amount";
  downPayment: number;            // used when mode = amount
  loanRate: number;
  loanYears: number;
  lenderValuation: number | null; // null → price
  lenderMaxLtv: number | null;    // null → RBI band ceiling only
  stampDutyRate: number;
  registrationRate: number;
  buyBrokerageRate: number;
  furnishing: number;
  movingCost: number;
  maintenanceMonthly: number;
  propertyTaxAnnual: number;
  insuranceAnnual: number;
  depositMonths: number;
  rentBrokerageMonths: number;
  rentEscalation: number;
  horizonYears: number;
  delayYears: number;
  events: LifeEvent[];
  priceGrowth: number;
  priceVolatility: number;
  investReturn: ReturnAssumption;
  investFee: number;
  gainsTaxRate: number;
  cashReturn: number;
  cashReserve: number;             // rupees kept in cash before investing surplus
  incomeGrowth: number;
  inflation: number;
  sellCostRate: number;
  propertyLtcgRate: number;
  marginalTaxRate: number;         // for short-term property gains and rental income
  homeLoanTaxSavingRate: number;   // marginal rate on deductible interest (0 if not claimed)
  homeLoanInterestCap: number;
  hraTaxSavingMonthly: number;     // renter's tax saving from HRA exemption, if claimed
  creditRate: number;              // cost applied to unfunded shortfalls
  correlation: number;             // property vs investment shocks (simulation)
  stabilityValueMonthly: number;   // explicit non-financial value of owning, shown separately — never added to wealth
  priority: "wealth" | "liquidity" | "resilience" | "debt-freedom" | "flexibility";
  // stress knobs
  rateShock?: { fromMonth: number; delta: number } | null;
  flatPriceMonths?: number | null;
}

export interface PathSeriesPoint { month: number; netWorth: number; liquid: number; property: number; loan: number; paperWealth: number }

export interface PathResult {
  id: PathId;
  label: string;
  feasible: boolean;
  infeasibleReason: string | null;
  upfrontCash: number;
  monthlyHousingStart: number;
  netWorth: number;
  netWorthToday: number;
  paperWealth: number;
  minLiquid: number;
  minLiquidMonth: number;
  breachMonths: number;
  maxShortfall: number;
  endShortfall: number;
  purchaseMonth: number | null;
  financingFailure: string | null;
  saleMonth: number | null;
  negativeEquityAtSale: number;
  loanAtEnd: number;
  ownershipMonths: number;
  totalHousingPaid: number;
  series: PathSeriesPoint[];
  monthlyNW: number[];
  emi: number;
}

export interface BRWResult {
  paths: PathResult[];
  minDownPayment: number;
  maxLoanAllowed: number;
  buyNowShortBy: number;
  affordablePriceNow: number;
  monthsToAffordAtSurplus: number | null;
  breakEvenStay: { status: "never" | "from" | "multiple"; month: number | null; crossings: number[] };
  best: { priority: BRWInput["priority"]; id: PathId; why: string };
  flip: { driver: string; result: CrossingResult; unit: "rate" | "rupees" }[];
  sensitivity: { driver: string; low: number; high: number; lowLabel: string; highLabel: string }[];
  eventsInBase: string[];
}

export const T01_DEMO: BRWInput = {
  rent: 30_000, homePrice: 1_00_00_000, liquidSavings: 30_00_000, takeHome: 1_80_000, essentialSpend: 70_000, otherEmis: 0,
  downPaymentMode: "minimum", downPayment: 25_00_000, loanRate: 0.085, loanYears: 20, lenderValuation: null, lenderMaxLtv: null,
  stampDutyRate: 0.06, registrationRate: 0.01, buyBrokerageRate: 0.01, furnishing: 2_00_000, movingCost: 50_000,
  maintenanceMonthly: 5_000, propertyTaxAnnual: 12_000, insuranceAnnual: 5_000,
  depositMonths: 3, rentBrokerageMonths: 1, rentEscalation: 0.05,
  horizonYears: 15, delayYears: 3,
  events: [{
    id: "reloc", kind: "relocation", label: "Relocation in year 4", startMonth: 37, durationMonths: null, oneOffCost: 0, monthlyIncomeChange: 0, monthlyExpenseChange: 0,
    probability: 1, includeInBase: true, appliesTo: ["buy", "rent", "delay"],
    relocation: { action: "sell", newRent: 35_000, saleDelayMonths: 4, saleDiscount: 0.03, vacancyMonths: 2, managementFee: 0.08, movingCost: 75_000 },
  }],
  priceGrowth: 0.05, priceVolatility: 0.08, investReturn: { annual: 0.10, volatility: 0.16 }, investFee: 0.005, gainsTaxRate: 0.125,
  cashReturn: 0.06, cashReserve: 6_00_000, incomeGrowth: 0.06, inflation: 0.05, sellCostRate: 0.02, propertyLtcgRate: 0.125,
  marginalTaxRate: 0.3, homeLoanTaxSavingRate: 0, homeLoanInterestCap: 2_00_000, hraTaxSavingMonthly: 0, creditRate: 0.16,
  correlation: 0.3, stabilityValueMonthly: 0, priority: "wealth", rateShock: null, flatPriceMonths: null,
};

const LABEL: Record<PathId, string> = { buy: "Buy now", rent: "Keep renting", delay: "Rent, then buy" };

export function validateT01(i: BRWInput) {
  const v = new Validator();
  v.num("rent", i.rent, { label: "Comparable rent", min: 0 });
  v.num("homePrice", i.homePrice, { label: "Home price", min: 1 });
  v.num("liquidSavings", i.liquidSavings, { label: "Liquid savings", min: 0 });
  v.num("takeHome", i.takeHome, { label: "Monthly take-home income", min: 0 });
  v.num("essentialSpend", i.essentialSpend, { label: "Non-housing essential spending", min: 0 });
  v.num("otherEmis", i.otherEmis, { label: "Other EMIs", min: 0 });
  v.num("loanRate", i.loanRate, { label: "Loan rate", min: 0, max: 0.25 });
  v.num("loanYears", i.loanYears, { label: "Loan tenure", min: 1, max: 30 });
  v.num("horizonYears", i.horizonYears, { label: "Horizon", min: 1, max: 40 });
  v.num("delayYears", i.delayYears, { label: "Purchase delay", min: 1, max: 15 });
  v.check(i.delayYears < i.horizonYears, "delayYears", "The purchase delay must be shorter than the horizon.");
  v.num("priceGrowth", i.priceGrowth, { label: "House price growth", min: -0.2, max: 0.25 });
  v.num("rentEscalation", i.rentEscalation, { label: "Rent increase", min: -0.1, max: 0.25 });
  v.num("investReturn.annual", i.investReturn.annual, { label: "Investment return", min: -0.5, max: 0.3 });
  v.num("cashReserve", i.cashReserve, { label: "Cash reserve", min: 0 });
  v.num("sellCostRate", i.sellCostRate, { label: "Selling costs", min: 0, max: 0.2 });
  if (i.downPaymentMode === "amount") v.num("downPayment", i.downPayment, { label: "Down payment", min: 0 });
  if (i.lenderMaxLtv != null) v.num("lenderMaxLtv", i.lenderMaxLtv, { label: "Lender's maximum LTV", min: 0, max: 0.9 });
  v.check(Math.abs(i.correlation) <= 1, "correlation", "Correlation must be between −1 and 1.");
  for (const e of i.events) {
    v.check(e.startMonth >= 1 && e.startMonth <= i.horizonYears * 12, `event.${e.id}`, `"${e.label}" must start within the horizon.`);
    v.check(e.probability >= 0 && e.probability <= 1, `event.${e.id}`, `"${e.label}" probability must be 0–100%.`);
  }
  if (i.takeHome > 0 && i.takeHome < i.essentialSpend + i.otherEmis) v.warn("takeHome", "Income is below non-housing spending and EMIs before any housing cost. Every path will draw down savings.");
  return v;
}

interface Scenario {
  months: number;
  invRet: Float64Array;       // monthly investment returns
  propIdx: Float64Array;      // property price index at end of month m (index[0] = 1 at start)
  events: LifeEvent[];        // events that occur in this scenario
}

function buildDeterministicScenario(i: BRWInput, includeAll = false): Scenario {
  const H = Math.round(i.horizonYears * 12);
  const r = monthlyDeterministic(netOfFee(i.investReturn.annual, i.investFee));
  const g = monthlyDeterministic(i.priceGrowth);
  const invRet = new Float64Array(H).fill(r);
  const propIdx = new Float64Array(H + 1);
  propIdx[0] = 1;
  for (let m = 1; m <= H; m++) propIdx[m] = propIdx[m - 1] * (i.flatPriceMonths && m <= i.flatPriceMonths ? 1 : 1 + g);
  return { months: H, invRet, propIdx, events: i.events.filter((e) => includeAll || e.includeInBase) };
}

/** Purchase economics at a given month (price index applied). */
function purchaseAt(i: BRWInput, idx: number) {
  const price = i.homePrice * idx;
  const eligible = (i.lenderValuation ?? i.homePrice) * idx;
  const costs: PurchaseCosts = { stampDutyRate: i.stampDutyRate, registrationRate: i.registrationRate, brokerageRate: i.buyBrokerageRate, otherFixed: (i.furnishing + i.movingCost) * idx };
  const minDp = minDownPayment(price, eligible, i.lenderMaxLtv);
  const dp = i.downPaymentMode === "minimum" ? minDp : Math.max(minDp, i.downPayment * idx);
  const loan = Math.max(0, price - dp);
  const upfront = dp + upfrontCosts(price, costs);
  const basis = acquisitionCost(price, costs);
  const ltvOk = loan <= maxLoan(eligible, i.lenderMaxLtv) + 1;
  const userDpBelowMin = i.downPaymentMode === "amount" && i.downPayment * idx < minDp - 1;
  return { price, eligible, minDp, dp, loan, upfront, basis, ltvOk, userDpBelowMin };
}

function loanSchedule(i: BRWInput, principal: number, startMonth: number, H: number): LoanSchedule {
  const months = Math.round(i.loanYears * 12);
  const rateChanges = i.rateShock && i.rateShock.fromMonth > startMonth ? [{ month: i.rateShock.fromMonth - startMonth, annualRate: Math.max(0, i.loanRate + i.rateShock.delta) }] : [];
  return amortize({ principal, annualRate: i.loanRate, months, rateChanges, resetMode: "tenure", maxMonths: months + 60 }, Math.max(1, H - startMonth));
}

function simulatePath(i: BRWInput, sc: Scenario, path: PathId, withSeries: boolean): PathResult {
  const H = sc.months;
  const mCash = monthlyDeterministic(i.cashReturn);
  const mCredit = monthlyDeterministic(i.creditRate);
  const gtax = i.gainsTaxRate;
  const reserve = i.cashReserve;
  let cash = i.liquidSavings, deposit = 0, shortfall = 0;
  const inv = new InvestmentAccount(0);
  // ownership state
  let owning = false, propBasis = 0, propUnits = 0, loanSched: LoanSchedule | null = null, loanStart = 0, purchaseMonth: number | null = null, purchasedAt = 0;
  let letOut = false, vacancyLeft = 0, saleAt: number | null = null, saleDiscount = 0, saleMonthDone: number | null = null, negEq = 0;
  // renting state
  let renting = false, rentBase = i.rent, rentStart = 0;      // rentBase = rent at lease start, escalates every 12 months from rentStart
  let location: "home" | "away" = "home";
  let returnAt: number | null = null;
  let financingFailure: string | null = null, infeasibleReason: string | null = null;
  let upfrontCash = 0, monthlyHousingStart = 0, totalHousing = 0, ownershipMonths = 0;
  let minLiquid = Infinity, minLiquidMonth = 0, breach = 0, maxShort = 0, interestBlock = 0, emi = 0;
  const series: PathSeriesPoint[] = [];
  const monthlyNW: number[] = [];
  const rentAt = (m: number) => rentBase * Math.pow(1 + i.rentEscalation, Math.floor((m - rentStart) / 12)); // lease starting month s: months s..s+11 at base
  const comparableRentAt = (m: number) => i.rent * Math.pow(1 + i.rentEscalation, Math.floor((m - 1) / 12));
  const infl = (m: number) => Math.pow(1 + i.inflation, Math.floor((m - 1) / 12));

  const pay = (amount: number) => {         // pay from cash, then investments, then shortfall
    if (amount <= 0) { cash -= amount; return; }
    const fromCash = Math.min(Math.max(0, cash), amount);
    cash -= fromCash;
    let rest = amount - fromCash;
    if (rest > 0) { const got = inv.withdrawNet(rest, gtax).net; rest -= got; }
    if (rest > 1) shortfall += rest;
  };
  const startRenting = (m: number, monthlyRent: number, movingCost: number) => {
    renting = true; rentBase = monthlyRent; rentStart = Math.max(1, m);
    const dep = monthlyRent * i.depositMonths;
    pay(dep + monthlyRent * i.rentBrokerageMonths + movingCost);
    deposit += dep;
    return dep + monthlyRent * i.rentBrokerageMonths + movingCost;
  };
  const stopRenting = () => { renting = false; cash += deposit; deposit = 0; };
  const buy = (m: number, idx: number, initial: boolean): boolean => {
    const p = purchaseAt(i, idx);
    if (!p.ltvOk || p.userDpBelowMin) { const msg = `Your down payment is below the minimum the lender can finance (${formatINRCompact(p.minDp)}).`; if (initial) infeasibleReason = msg; else financingFailure = msg; return false; }
    const available = cash + deposit + inv.liquidationValue(gtax);
    if (available + 1 < p.upfront) {
      const msg = `Needs ${formatINRCompact(p.upfront)} upfront (down payment ${formatINRCompact(p.dp)} + costs); ${initial ? "available" : `expected to have`} ${formatINRCompact(available)}.`;
      if (initial) infeasibleReason = msg; else financingFailure = `Purchase in month ${m} not affordable — ${msg}`;
      return false;
    }
    if (renting) stopRenting();
    pay(p.upfront);
    upfrontCash = p.upfront;
    owning = true; propBasis = p.basis; propUnits = i.homePrice; purchaseMonth = m; purchasedAt = m;
    loanSched = p.loan > 0 ? loanSchedule(i, p.loan, m, H) : null; loanStart = m;
    emi = loanSched?.initialEmi ?? 0;
    return true;
  };
  const loanRow = (m: number) => (loanSched && m > loanStart ? loanSched.rows[m - loanStart - 1] : undefined);
  const loanOutstanding = (m: number) => {
    if (!loanSched) return 0;
    if (m <= loanStart) return loanSched.rows[0]?.opening ?? 0;
    const row = loanSched.rows[m - loanStart - 1];
    return row ? row.closing : 0;
  };

  // ---- month 0: initial setup
  if (path === "buy") {
    if (!buy(0, 1, true)) { startRenting(0, i.rent, i.movingCost); } // infeasible: path shown as infeasible, simulated as renting for reference only
  } else {
    upfrontCash = startRenting(0, i.rent, i.movingCost);
  }
  // initial allocation: keep reserve in cash, invest the rest
  if (cash > reserve) { inv.contribute(cash - reserve); cash = reserve; }

  for (let m = 1; m <= H; m++) {
    // (1) growth
    inv.grow(sc.invRet[m - 1]);
    cash *= 1 + mCash;
    if (shortfall > 0) shortfall *= 1 + mCredit;
    const idx = sc.propIdx[m];
    // (2) income & non-housing spending
    let income = i.takeHome * Math.pow(1 + i.incomeGrowth, Math.floor((m - 1) / 12));
    let spend = i.essentialSpend * infl(m) + i.otherEmis;
    for (const e of sc.events) {
      if (!e.appliesTo.includes(path)) continue;
      const end = e.durationMonths == null ? Infinity : e.startMonth + e.durationMonths - 1;
      if (m >= e.startMonth && m <= end) { income += e.monthlyIncomeChange; spend += e.monthlyExpenseChange; }
      if (m === e.startMonth) spend += e.oneOffCost;
    }
    // (4a) delayed purchase happens at the start of the purchase month
    if (path === "delay" && !owning && purchaseMonth === null && financingFailure === null && m === Math.round(i.delayYears * 12) + 1) {
      buy(m - 1, sc.propIdx[m - 1], false);
    }
    // (4b) relocation events
    for (const e of sc.events) {
      if (e.kind !== "relocation" || !e.relocation || !e.appliesTo.includes(path) || m !== e.startMonth) continue;
      const r = e.relocation;
      const newRent = r.newRent * Math.pow(1 + i.rentEscalation, Math.floor((m - 1) / 12));
      if (owning) {
        location = "away";
        startRenting(m, newRent, r.movingCost);
        if (r.action === "sell") { saleAt = m + r.saleDelayMonths; saleDiscount = r.saleDiscount; }
        else { letOut = true; vacancyLeft = r.vacancyMonths; }
        if (r.action === "return" && e.durationMonths != null) returnAt = m + e.durationMonths;
      } else if (renting) {
        stopRenting();
        startRenting(m, newRent, r.movingCost);
        location = "away";
        if (r.action === "return" && e.durationMonths != null) returnAt = m + e.durationMonths;
      }
    }
    if (returnAt !== null && m === returnAt) {
      const rel = sc.events.find((e) => e.kind === "relocation" && e.appliesTo.includes(path));
      const mc = rel?.relocation?.movingCost ?? 0;
      if (owning) { stopRenting(); letOut = false; location = "home"; pay(mc); }
      else { stopRenting(); startRenting(m, comparableRentAt(m), mc); location = "home"; }
      returnAt = null;
    }
    // (3) housing flows
    let housing = 0, rentalIncome = 0;
    if (renting) housing += rentAt(m);
    if (owning) {
      ownershipMonths++;
      const row = loanRow(m);
      if (row) { housing += row.payment; interestBlock += row.interest; }
      housing += i.maintenanceMonthly * infl(m) + (i.propertyTaxAnnual + i.insuranceAnnual) * infl(m) / 12;
      if (letOut) {
        if (vacancyLeft > 0) vacancyLeft--;
        else {
          const gross = comparableRentAt(m);
          rentalIncome = gross * (1 - (location === "away" ? (sc.events.find((e) => e.relocation)?.relocation?.managementFee ?? 0) : 0));
          rentalIncome -= gross * 0.7 * i.marginalTaxRate; // simplified: tax on 70% of rent (30% standard deduction), interest set-off ignored
        }
      }
      if (m % 12 === 0 && i.homeLoanTaxSavingRate > 0 && !letOut) { rentalIncome += i.homeLoanTaxSavingRate * Math.min(interestBlock, i.homeLoanInterestCap); interestBlock = 0; }
      else if (m % 12 === 0) interestBlock = 0;
    } else if (renting && location === "home") {
      rentalIncome += i.hraTaxSavingMonthly;
    }
    if (m === 1) monthlyHousingStart = housing;
    totalHousing += housing;
    // sale completion (end of month, after this month's EMI)
    if (owning && saleAt !== null && m === saleAt) {
      const value = propUnits * idx * (1 - saleDiscount);
      const sp = saleProceeds(value, i.sellCostRate, propBasis, m - purchasedAt, i.propertyLtcgRate, i.marginalTaxRate);
      const owed = loanOutstanding(m);
      const net = sp.net - owed;
      if (net < 0) negEq = -net;
      owning = false; letOut = false; loanSched = null; saleMonthDone = m; saleAt = null;
      cash += net; // negative equity reduces cash (may push into shortfall below)
    }
    // (5) surplus / deficit
    const surplus = income + rentalIncome - spend - housing;
    if (surplus >= 0) {
      let s = surplus;
      if (shortfall > 0) { const p = Math.min(shortfall, s); shortfall -= p; s -= p; }
      const top = Math.max(0, Math.min(s, reserve - cash));
      cash += top; s -= top;
      inv.contribute(s);
    } else {
      pay(-surplus);
    }
    if (cash < 0) { const d = -cash; cash = 0; const got = inv.withdrawNet(d, gtax).net; if (got < d - 1) shortfall += d - got; }
    if (shortfall > 1) { breach++; maxShort = Math.max(maxShort, shortfall); }
    // net worth (liquidation basis)
    const value = owning ? propUnits * idx : 0;
    const loan = owning ? loanOutstanding(m) : 0;
    const propNet = owning ? saleProceeds(value, i.sellCostRate, propBasis, m - purchasedAt, i.propertyLtcgRate, i.marginalTaxRate).net : 0;
    const liquid = cash + inv.liquidationValue(gtax) - shortfall;
    const nw = liquid + deposit + propNet - loan;
    if (liquid < minLiquid) { minLiquid = liquid; minLiquidMonth = m; }
    monthlyNW.push(nw);
    if (withSeries && (m % 12 === 0 || m === H)) series.push({ month: m, netWorth: nw, liquid, property: value, loan, paperWealth: cash + inv.value + deposit + value - loan - shortfall });
  }
  const last = monthlyNW[monthlyNW.length - 1];
  const feasible = !(path === "buy" && infeasibleReason);
  return {
    id: path, label: LABEL[path], feasible, infeasibleReason, upfrontCash, monthlyHousingStart,
    netWorth: last, netWorthToday: toTodaysRupees(last, i.inflation, H),
    paperWealth: withSeries && series.length ? series[series.length - 1].paperWealth : last,
    minLiquid, minLiquidMonth, breachMonths: breach, maxShortfall: maxShort, endShortfall: shortfall,
    purchaseMonth, financingFailure, saleMonth: saleMonthDone, negativeEquityAtSale: negEq,
    loanAtEnd: owning ? loanOutstanding(H) : 0, ownershipMonths, totalHousingPaid: totalHousing, series, monthlyNW, emi,
  };
}

function runAll(i: BRWInput, sc: Scenario, withSeries: boolean): PathResult[] {
  return (["buy", "rent", "delay"] as PathId[]).map((p) => simulatePath(i, sc, p, withSeries));
}

function pickBest(i: BRWInput, paths: PathResult[], worst: Record<PathId, number>): BRWResult["best"] {
  const feas = paths.filter((p) => p.feasible && !p.financingFailure);
  const pool = feas.length ? feas : paths.filter((p) => p.feasible);
  const by = (f: (p: PathResult) => number) => [...pool].sort((a, b) => f(b) - f(a))[0];
  switch (i.priority) {
    case "liquidity": { const p = by((x) => x.minLiquid); return { priority: i.priority, id: p.id, why: `keeps the highest lowest-point of accessible money (${formatINRCompact(p.minLiquid)})` }; }
    case "resilience": { const p = by((x) => worst[x.id]); return { priority: i.priority, id: p.id, why: `has the best worst-case net worth across the stress cases (${formatINRCompact(worst[p.id])})` }; }
    case "debt-freedom": { const p = by((x) => -x.loanAtEnd - (x.ownershipMonths > 0 ? 0 : 1e-6)); return { priority: i.priority, id: p.id, why: p.loanAtEnd === 0 ? "ends with no housing loan" : `ends with the smallest loan (${formatINRCompact(p.loanAtEnd)})` }; }
    case "flexibility": { const p = by((x) => -x.ownershipMonths); return { priority: i.priority, id: p.id, why: "keeps you free to move without selling a home" }; }
    default: { const p = by((x) => x.netWorth - x.endShortfall * 0); return { priority: i.priority, id: p.id, why: `ends with the highest net worth after selling costs and taxes (${formatINRCompact(p.netWorth)})` }; }
  }
}

export const STRESS_CASES: { id: string; label: string; apply: (i: BRWInput) => BRWInput }[] = [
  { id: "reloc3", label: "Relocation in year 3", apply: (i) => ({ ...i, events: [...i.events.filter((e) => e.kind !== "relocation"), { id: "s-reloc", kind: "relocation", label: "Relocation in year 3", startMonth: 25, durationMonths: null, oneOffCost: 0, monthlyIncomeChange: 0, monthlyExpenseChange: 0, probability: 1, includeInBase: true, appliesTo: ["buy", "rent", "delay"], relocation: { action: "sell", newRent: i.rent * 1.1, saleDelayMonths: 4, saleDiscount: 0.03, vacancyMonths: 2, managementFee: 0.08, movingCost: 75_000 } }] }) },
  { id: "income6", label: "Six months without income", apply: (i) => ({ ...i, events: [...i.events, { id: "s-job", kind: "job-loss", label: "Six months without income", startMonth: 13, durationMonths: 6, oneOffCost: 0, monthlyIncomeChange: -i.takeHome * Math.pow(1 + i.incomeGrowth, 1), monthlyExpenseChange: 0, probability: 1, includeInBase: true, appliesTo: ["buy", "rent", "delay"] }] }) },
  { id: "child", label: "Child expense shock", apply: (i) => ({ ...i, events: [...i.events, { id: "s-child", kind: "child", label: "Child expense shock", startMonth: 13, durationMonths: null, oneOffCost: 2_00_000, monthlyIncomeChange: 0, monthlyExpenseChange: 25_000, probability: 1, includeInBase: true, appliesTo: ["buy", "rent", "delay"] }] }) },
  { id: "rates", label: "Rates +2 points", apply: (i) => ({ ...i, rateShock: { fromMonth: 13, delta: 0.02 } }) },
  { id: "flat5", label: "House prices flat for 5 years", apply: (i) => ({ ...i, flatPriceMonths: 60 }) },
];

export function runT01(i: BRWInput): ResultEnvelope<BRWResult> {
  const v = validateT01(i);
  const assumptions = describeT01(i);
  const limitations = [
    "Compares equivalent homes; any lifestyle premium you value is shown separately and never added to wealth.",
    "Capital gains on the home use a flat illustrative rate; exemptions for reinvesting in another house are not modelled.",
    "Rental income when letting out is taxed simply (rate × 70% of rent); interest set-off is ignored.",
    "No new borrowing is assumed: shortfalls are recorded as unfunded at your credit-cost assumption.",
    "House prices, rents and returns are your assumptions, not forecasts.",
  ];
  if (!v.ok) return envelope<BRWResult>("buy-rent-wait", { ok: false, issues: v.issues, result: null, assumptions, warnings: [], limitations });
  const sc = buildDeterministicScenario(i);
  const paths = runAll(i, sc, true);
  const H = sc.months;
  const p0 = purchaseAt(i, 1);
  const buyPath = paths[0], rentPath = paths[1];
  const buyNowShortBy = buyPath.feasible ? 0 : Math.max(0, p0.upfront - i.liquidSavings);
  // affordable price today with current savings (bisection on price; eligible value scales with price)
  let lo = 0, hi = i.homePrice * 3;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    const ii = { ...i, homePrice: mid, lenderValuation: i.lenderValuation != null ? (i.lenderValuation * mid) / i.homePrice : null, furnishing: i.furnishing, downPaymentMode: "minimum" as const };
    const pp = purchaseAt(ii, 1);
    if (pp.upfront + (pp.upfront > 0 ? 0 : 0) <= i.liquidSavings) lo = mid; else hi = mid;
  }
  const surplusNow = i.takeHome - i.essentialSpend - i.otherEmis - i.rent;
  const monthsToAfford = buyNowShortBy > 0 && surplusNow > 0 ? Math.ceil(buyNowShortBy / surplusNow) : buyNowShortBy > 0 ? null : 0;
  // Break-even stay: months where buy liquidation NW ≥ rent NW (no-event baseline so moving events don't distort)
  const scNoEvents = { ...sc, events: [] };
  const base = runAll(i, scNoEvents, false);
  const diff = base[0].monthlyNW.map((b, k) => b - base[1].monthlyNW[k]);
  const crossings: number[] = [];
  for (let k = 1; k < diff.length; k++) if (Math.sign(diff[k]) !== Math.sign(diff[k - 1]) && diff[k] !== 0) crossings.push(k + 1);
  let breakEvenStay: BRWResult["breakEvenStay"];
  if (!base[0].feasible) breakEvenStay = { status: "never", month: null, crossings: [] };
  else if (diff[diff.length - 1] < 0) breakEvenStay = { status: "never", month: null, crossings };
  else if (crossings.length <= 1) breakEvenStay = { status: "from", month: diff[0] >= 0 ? 1 : crossings[0], crossings };
  else breakEvenStay = { status: "multiple", month: crossings[crossings.length - 1], crossings };
  // stress worst-case for resilience priority
  const worst: Record<PathId, number> = { buy: Infinity, rent: Infinity, delay: Infinity };
  for (const s of STRESS_CASES) {
    const ii = s.apply(i);
    const rs = runAll(ii, buildDeterministicScenario(ii), false);
    rs.forEach((r) => { worst[r.id] = Math.min(worst[r.id], r.netWorth - r.endShortfall); });
  }
  paths.forEach((p) => { worst[p.id] = Math.min(worst[p.id], p.netWorth); });
  const best = pickBest(i, paths, worst);
  // What could flip this? Break-even values of key drivers for buy-vs-rent at horizon
  const flip: BRWResult["flip"] = [];
  const target: PathId = buyPath.feasible ? "buy" : "delay";
  const gap = (ii: BRWInput) => { const s2 = buildDeterministicScenario(ii); return simulatePath(ii, s2, target, false).netWorth - simulatePath(ii, s2, "rent", false).netWorth; };
  flip.push({ driver: "House price growth (per year)", unit: "rate", result: findCrossings((g) => gap({ ...i, priceGrowth: g }), -0.05, 0.15, 40, 1e-5) });
  flip.push({ driver: "Rent increase (per year)", unit: "rate", result: findCrossings((g) => gap({ ...i, rentEscalation: g }), 0, 0.15, 30, 1e-5) });
  flip.push({ driver: "Investment return (per year)", unit: "rate", result: findCrossings((g) => gap({ ...i, investReturn: { ...i.investReturn, annual: g } }), 0, 0.2, 40, 1e-5) });
  if (i.rent > 0) flip.push({ driver: "Starting rent (per month)", unit: "rupees", result: findCrossings((r) => gap({ ...i, rent: r }), i.rent * 0.3, i.rent * 3, 40, 1) });
  const sensitivity = [
    { driver: "House price growth ±3 pts", f: (d: number) => gap({ ...i, priceGrowth: i.priceGrowth + d * 0.03 }) },
    { driver: "Rent increase ±3 pts", f: (d: number) => gap({ ...i, rentEscalation: Math.max(-0.05, i.rentEscalation + d * 0.03) }) },
    { driver: "Investment return ±3 pts", f: (d: number) => gap({ ...i, investReturn: { ...i.investReturn, annual: i.investReturn.annual + d * 0.03 } }) },
    { driver: "Loan rate ±1.5 pts", f: (d: number) => gap({ ...i, loanRate: Math.max(0, i.loanRate + d * 0.015) }) },
  ].map((s) => ({ driver: s.driver, low: s.f(-1), high: s.f(1), lowLabel: "lower", highLabel: "higher" }));

  const warnings: string[] = v.issues.filter((x) => x.level === "warning").map((x) => x.message);
  if (!buyPath.feasible) warnings.push(`Buying now isn't feasible: ${buyPath.infeasibleReason}`);
  const dl = paths[2];
  if (dl.financingFailure) warnings.push(dl.financingFailure);
  for (const p of paths) if (p.feasible && p.breachMonths > 0) warnings.push(`${p.label}: savings run out in ${p.breachMonths} month${p.breachMonths > 1 ? "s" : ""} (peak gap ${formatINRCompact(p.maxShortfall)}), even though ${p.netWorth > 0 ? "long-run wealth is positive" : "wealth is low"}.`);
  for (const p of paths) if (p.negativeEquityAtSale > 0) warnings.push(`${p.label}: the sale doesn't cover the loan — ${formatINRCompact(p.negativeEquityAtSale)} must be paid from savings.`);
  if (buyPath.feasible && buyPath.emi > 0 && buyPath.emi + i.otherEmis > 0.5 * i.takeHome) warnings.push(`EMIs would take ${formatPct((buyPath.emi + i.otherEmis) / i.takeHome, 0)} of take-home income. Lenders may not approve, and it leaves little room for shocks.`);
  return envelope("buy-rent-wait", {
    ok: true, issues: v.issues, assumptions, limitations, warnings,
    result: {
      paths, minDownPayment: p0.minDp, maxLoanAllowed: maxLoan(p0.eligible, i.lenderMaxLtv), buyNowShortBy, affordablePriceNow: lo,
      monthsToAffordAtSurplus: monthsToAfford, breakEvenStay, best, flip, sensitivity,
      eventsInBase: sc.events.map((e) => e.label),
    },
  });
}

export interface T01Sim { runs: number; seed: number; byPath: Record<PathId, { netWorth: Band; breachPaths: number; feasiblePaths: number }>; buyBeatsRent: number; delayBeatsRent: number }

export async function simulateT01(i: BRWInput, opts: { runs?: number; seed?: number; signal?: AbortSignal; onProgress?: (d: number, t: number) => void } = {}): Promise<T01Sim> {
  const runs = opts.runs ?? 1000, seed = opts.seed ?? 20261128;
  const H = Math.round(i.horizonYears * 12);
  const shocks = shockMatrix(seed, runs, H, [[1, i.correlation], [i.correlation, 1]]);
  const evRng = mulberry32(deriveSeed(seed, 7));
  const occur: boolean[][] = Array.from({ length: runs }, () => i.events.map((e) => evRng() < e.probability));
  const ret = { annual: netOfFee(i.investReturn.annual, i.investFee), volatility: i.investReturn.volatility };
  const prop = { annual: i.priceGrowth, volatility: i.priceVolatility };
  const out: Record<PathId, number[]> = { buy: [], rent: [], delay: [] };
  const breach: Record<PathId, number> = { buy: 0, rent: 0, delay: 0 };
  const feas: Record<PathId, number> = { buy: 0, rent: 0, delay: 0 };
  await runChunked(runs, (r) => {
    const invRet = new Float64Array(H), propIdx = new Float64Array(H + 1);
    propIdx[0] = 1;
    for (let m = 0; m < H; m++) {
      const b = (r * H + m) * 2;
      invRet[m] = monthlyFromShock(ret, shocks.data[b]);
      propIdx[m + 1] = propIdx[m] * (i.flatPriceMonths && m < i.flatPriceMonths ? 1 : 1 + monthlyFromShock(prop, shocks.data[b + 1]));
    }
    const sc: Scenario = { months: H, invRet, propIdx, events: i.events.filter((_, k) => occur[r][k]) };
    for (const p of runAll(i, sc, false)) {
      out[p.id].push(p.netWorth);
      if (p.breachMonths > 0) breach[p.id]++;
      if (p.feasible && !p.financingFailure) feas[p.id]++;
    }
  }, { signal: opts.signal, onProgress: opts.onProgress, chunk: 25 });
  const byPath = {} as T01Sim["byPath"];
  (["buy", "rent", "delay"] as PathId[]).forEach((p) => { byPath[p] = { netWorth: band(out[p]), breachPaths: breach[p], feasiblePaths: feas[p] }; });
  return { runs, seed, byPath, buyBeatsRent: countWhere(runs, (k) => out.buy[k] > out.rent[k]), delayBeatsRent: countWhere(runs, (k) => out.delay[k] > out.rent[k]) };
}

export function describeT01(i: BRWInput): Assumption[] {
  return [
    { key: "price", label: "Home price / lender valuation", value: `${formatINR(i.homePrice)}${i.lenderValuation ? ` / ${formatINR(i.lenderValuation)}` : ""}`, source: "Your input" },
    { key: "ltv", label: "Maximum loan", value: i.lenderMaxLtv ? `Lower of RBI band ceiling and your lender's ${formatPct(i.lenderMaxLtv, 0)}` : "RBI band ceiling on lender-eligible value", source: RBI_LTV_SOURCE },
    { key: "costs", label: "Purchase costs", value: `Stamp duty ${formatPct(i.stampDutyRate)}, registration ${formatPct(i.registrationRate)}, brokerage ${formatPct(i.buyBrokerageRate)}, furnishing ${formatINRCompact(i.furnishing)}, moving ${formatINRCompact(i.movingCost)} — paid in cash, not financed`, source: "Your input (stamp duty varies by state)" },
    { key: "loan", label: "Loan", value: `${formatPct(i.loanRate, 2)} for ${i.loanYears} years; rate resets keep EMI and change tenure`, source: "Your input" },
    { key: "own", label: "Ownership running costs", value: `Maintenance ${formatINR(i.maintenanceMonthly)}/mo, property tax ${formatINR(i.propertyTaxAnnual)}/yr, insurance ${formatINR(i.insuranceAnnual)}/yr, rising with inflation`, source: "Your input" },
    { key: "rent", label: "Renting", value: `${formatINR(i.rent)}/mo rising ${formatPct(i.rentEscalation)} a year; ${i.depositMonths}-month refundable deposit; ${i.rentBrokerageMonths}-month brokerage`, source: "Your input" },
    { key: "growth", label: "House price growth", value: `${formatPct(i.priceGrowth)} a year${i.flatPriceMonths ? ` (flat for first ${i.flatPriceMonths} months)` : ""}`, source: "Illustrative assumption" },
    { key: "ret", label: "Investment return", value: `${formatPct(i.investReturn.annual)} a year before ${formatPct(i.investFee, 2)} fees; ${formatPct(i.gainsTaxRate)} tax on gains at exit; cash earns ${formatPct(i.cashReturn)}`, source: "Illustrative assumption" },
    { key: "sale", label: "Selling a home", value: `${formatPct(i.sellCostRate)} costs; long-term gains taxed at ${formatPct(i.propertyLtcgRate)}, short-term at ${formatPct(i.marginalTaxRate)}`, source: "Illustrative; confirm current capital-gains rules" },
    { key: "income", label: "Income and spending", value: `Take-home ${formatINR(i.takeHome)}/mo growing ${formatPct(i.incomeGrowth)}; non-housing essentials ${formatINR(i.essentialSpend)}/mo rising with ${formatPct(i.inflation)} inflation`, source: "Your input" },
    { key: "reserve", label: "Cash reserve kept before investing", value: formatINR(i.cashReserve), source: "Your input" },
  ];
}
