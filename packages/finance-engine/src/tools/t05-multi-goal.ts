/**
 * Tool 5 — Can I afford all my goals?
 *
 * Monthly simulation over the latest goal date. Each month the surplus (growing at the stated rate) is allocated:
 *   1) emergency-reserve gap (mandatory first), then 2) goals according to the chosen policy, using each goal's
 *   REQUIRED level contribution recomputed from its current balance, months remaining and bucket return.
 * Bucket returns de-risk by horizon using your three risk-class returns (growth > 7 yrs, balanced 3–7 yrs,
 * conservative < 3 yrs) — broad classes, not products. At a goal's due month its balance is withdrawn and the goal is
 * scored (never reused afterwards); its contribution is then freed for other goals.
 * Inflation is applied once: targets in today's rupees are converted to future rupees at the goal's own inflation.
 * Retirement can be a corpus target or an income stream (corpus derived as the PV at retirement of inflation-linked
 * spending net of other income, over the stated years, at the post-retirement return).
 */
import { Validator } from "../core/validate";
import { envelope, type Assumption, type ResultEnvelope } from "../core/meta";
import { formatINR, formatINRCompact, formatPct } from "../core/money";
import { futureCost } from "../core/rates";
import { shockMatrix } from "../core/prng";
import { monthlyFromShock } from "../core/returns";
import { runChunked } from "../core/scheduler";

export type Policy = "protect-essential" | "earliest-deadline" | "proportional" | "equal-shortfall" | "weighted";
export type RiskClass = "growth" | "balanced" | "conservative";

export interface MGoal {
  id: string; label: string;
  amount: number; inTodaysRupees: boolean; inflation: number;
  years: number; earmarked: number; essential: boolean; priority: number; // 1 (low) … 5 (high)
  minAcceptable: number;   // future/today's rupees same basis as amount
  flexYears: number;       // can be delayed up to
  retirement?: { mode: "corpus" | "income"; monthlySpendToday: number; yearsInRetirement: number; postReturn: number; otherIncomeToday: number } | null;
}

export interface MGInput {
  takeHome: number;
  mandatory: number;
  surplusMode: "derive" | "enter";
  enteredSurplus: number;
  contributionGrowth: number;
  currentLiquid: number;
  emergencyTarget: number;
  goals: MGoal[];
  classReturn: Record<RiskClass, number>;
  classVol: Record<RiskClass, number>;
  policy: Policy;
  rollForward: boolean;
}

export interface GoalOutcome { id: string; label: string; essential: boolean; dueMonth: number; target: number; projected: number; coverage: number; shortfall: number; funded: boolean; meetsMinimum: boolean; totalContributed: number; firstYearMonthly: number }
export interface PolicyResult { policy: Policy; label: string; outcomes: GoalOutcome[]; funded: number; essentialAllFunded: boolean; unallocated: number; emergencyFilledMonth: number | null; calendar: { month: number; emergency: number; goals: Record<string, number>; unallocated: number }[]; weights?: Record<string, number> }

export interface MGResult {
  surplus: number;
  derivedSurplus: number;
  reconcileNote: string | null;
  targets: { id: string; target: number; retirementCorpus?: number }[];
  policies: PolicyResult[];
  selected: PolicyResult;
  fixes: { extraMonthlyForEssential: number | null; extraMonthlyForAll: number | null; delays: { id: string; label: string; yearsNeeded: number | null }[]; reduceToMinimum: string[] };
  retirementRunway: { id: string; corpusAtRetirement: number; lastsMonths: number; neededMonths: number } | null;
}

export const POLICY_LABEL: Record<Policy, string> = {
  "protect-essential": "Protect essential goals first",
  "earliest-deadline": "Earliest deadline first",
  proportional: "Proportional to goal size",
  "equal-shortfall": "Equal shortfall",
  weighted: "Your priority weights",
};

export const T05_DEMO: MGInput = {
  takeHome: 1_40_000, mandatory: 1_00_000, surplusMode: "derive", enteredSurplus: 40_000, contributionGrowth: 0.05,
  currentLiquid: 1_00_000, emergencyTarget: 3_00_000,
  goals: [
    { id: "house", label: "House down payment", amount: 15_00_000, inTodaysRupees: true, inflation: 0.06, years: 5, earmarked: 2_00_000, essential: false, priority: 4, minAcceptable: 12_00_000, flexYears: 3 },
    { id: "edu", label: "Child's education", amount: 25_00_000, inTodaysRupees: true, inflation: 0.08, years: 12, earmarked: 1_00_000, essential: true, priority: 5, minAcceptable: 20_00_000, flexYears: 0 },
    { id: "ret", label: "Retirement at 60", amount: 0, inTodaysRupees: true, inflation: 0.06, years: 25, earmarked: 5_00_000, essential: true, priority: 5, minAcceptable: 0, flexYears: 3, retirement: { mode: "income", monthlySpendToday: 50_000, yearsInRetirement: 25, postReturn: 0.07, otherIncomeToday: 0 } },
  ],
  classReturn: { growth: 0.10, balanced: 0.08, conservative: 0.06 },
  classVol: { growth: 0.16, balanced: 0.09, conservative: 0.03 },
  policy: "protect-essential", rollForward: true,
};

/** Corpus needed at retirement: PV of monthly inflation-linked spending minus other income over N years. */
export function retirementCorpus(g: MGoal): number {
  const r = g.retirement!;
  if (r.mode === "corpus") return g.inTodaysRupees ? futureCost(g.amount, g.inflation, g.years) : g.amount;
  const mInf = Math.pow(1 + g.inflation, 1 / 12) - 1, mRet = Math.pow(1 + r.postReturn, 1 / 12) - 1;
  const spend0 = r.monthlySpendToday * Math.pow(1 + g.inflation, g.years);
  const other0 = r.otherIncomeToday * Math.pow(1 + g.inflation, g.years);
  let pv = 0;
  for (let k = 0; k < r.yearsInRetirement * 12; k++) pv += Math.max(0, (spend0 - other0) * Math.pow(1 + mInf, k)) / Math.pow(1 + mRet, k);
  return pv;
}

export const goalTarget = (g: MGoal) => (g.retirement ? retirementCorpus(g) : g.inTodaysRupees ? futureCost(g.amount, g.inflation, g.years) : g.amount);
const goalMin = (g: MGoal) => (g.retirement ? 0 : g.inTodaysRupees ? futureCost(g.minAcceptable, g.inflation, g.years) : g.minAcceptable);

const classFor = (monthsLeft: number): RiskClass => (monthsLeft > 84 ? "growth" : monthsLeft >= 36 ? "balanced" : "conservative");

export function validateT05(i: MGInput) {
  const v = new Validator();
  v.num("takeHome", i.takeHome, { label: "Take-home income", min: 0 });
  v.num("mandatory", i.mandatory, { label: "Mandatory spending and EMIs", min: 0 });
  v.num("currentLiquid", i.currentLiquid, { label: "Current liquid reserves", min: 0 });
  v.num("emergencyTarget", i.emergencyTarget, { label: "Emergency target", min: 0 });
  v.check(i.goals.length > 0, "goals", "Add at least one goal.");
  v.check(i.goals.length <= 12, "goals", "Up to 12 goals are supported.");
  for (const g of i.goals) {
    v.check(g.years >= 0 && g.years <= 50, `goal.${g.id}`, `"${g.label}": due date must be within 50 years.`);
    v.check(g.amount >= 0 && g.earmarked >= 0, `goal.${g.id}`, `"${g.label}": amounts can't be negative.`);
    v.check(g.priority >= 1 && g.priority <= 5, `goal.${g.id}`, `"${g.label}": priority must be 1–5.`);
    if (g.retirement) v.check(g.retirement.yearsInRetirement > 0, `goal.${g.id}`, `"${g.label}": years in retirement must be positive.`);
  }
  if (i.surplusMode === "enter" && i.enteredSurplus > Math.max(0, i.takeHome - i.mandatory) + 1) v.warn("enteredSurplus", "The surplus you entered is higher than income minus mandatory spending. Check for missing expenses.");
  return v;
}

interface SimCfg { extraMonthly?: number; delay?: Record<string, number>; reduce?: Set<string>; returnsPath?: Float64Array | null; withCalendar?: boolean }

function simulate(i: MGInput, policy: Policy, cfg: SimCfg = {}): PolicyResult {
  const derived = Math.max(0, i.takeHome - i.mandatory);
  const base = (i.surplusMode === "enter" ? Math.max(0, i.enteredSurplus) : derived) + (cfg.extraMonthly ?? 0);
  const goals = i.goals.map((g) => {
    const years = g.years + (cfg.delay?.[g.id] ?? 0);
    const gg = { ...g, years };
    const target = cfg.reduce?.has(g.id) ? goalMin(gg) : goalTarget(gg);
    return { g: gg, target, due: Math.round(years * 12), bal: g.earmarked, contributed: 0, done: false, projected: 0, firstYear: 0, lastContribution: 0 };
  });
  const H = Math.max(1, ...goals.map((x) => x.due));
  let emergency = i.currentLiquid, emergencyFilled: number | null = i.currentLiquid >= i.emergencyTarget ? 0 : null, unallocated = 0;
  const calendar: PolicyResult["calendar"] = [];
  const rate = (cls: RiskClass, m: number) => cfg.returnsPath ? monthlyFromShock({ annual: i.classReturn[cls], volatility: i.classVol[cls] }, cfg.returnsPath[m - 1]) : Math.pow(1 + i.classReturn[cls], 1 / 12) - 1;
  const weights: Record<string, number> = {};
  // goals due today (month 0) settle immediately from existing earmarks
  for (const x of goals) if (x.due === 0) { x.projected = x.bal; x.done = true; }
  for (let m = 1; m <= H; m++) {
    // growth
    for (const x of goals) if (!x.done) x.bal *= 1 + rate(classFor(x.due - m + 1), m);
    unallocated *= 1 + rate("conservative", m);
    let S = base * Math.pow(1 + i.contributionGrowth, Math.floor((m - 1) / 12));
    const cal = { month: m, emergency: 0, goals: {} as Record<string, number>, unallocated: 0 };
    // 1) emergency gap first
    if (emergency < i.emergencyTarget) { const e = Math.min(S, i.emergencyTarget - emergency); emergency += e; S -= e; cal.emergency = e; if (emergency >= i.emergencyTarget - 1e-6 && emergencyFilled === null) emergencyFilled = m; }
    // if freed contributions may NOT roll forward, the amount completed goals were receiving is set aside
    if (!i.rollForward) { const held = Math.min(S, goals.filter((x) => x.done).reduce((a, x) => a + x.lastContribution, 0)); unallocated += held; S -= held; cal.unallocated += held; }
    // 2) required contributions
    const active = goals.filter((x) => !x.done && x.due >= m);
    const req = new Map<string, number>();
    for (const x of active) {
      const n = x.due - m + 1;
      const r = Math.pow(1 + i.classReturn[classFor(n)], 1 / 12) - 1;
      const fvBal = x.bal * Math.pow(1 + r, n - 1);
      const gap = x.target - fvBal;
      // contributions at months m..due grow for (n−1)…0 months: FV factor Σ(1+r)^k = ((1+r)^n − 1)/r
      req.set(x.g.id, gap > 0 ? gap / (r === 0 ? n : (Math.pow(1 + r, n) - 1) / r) : 0);
    }
    const give = (id: string, amt: number) => { const x = goals.find((y) => y.g.id === id)!; const a = Math.max(0, Math.min(amt, S)); x.bal += a; x.contributed += a; S -= a; cal.goals[id] = (cal.goals[id] ?? 0) + a; if (m <= 12) x.firstYear += a / 12; };
    const totalReq = [...req.values()].reduce((s, x) => s + x, 0);
    if (policy === "protect-essential") {
      const order = [...active].sort((a, b) => Number(b.g.essential) - Number(a.g.essential) || b.g.priority - a.g.priority || a.due - b.due);
      for (const x of order) give(x.g.id, req.get(x.g.id)!);
    } else if (policy === "earliest-deadline") {
      for (const x of [...active].sort((a, b) => a.due - b.due || b.g.priority - a.g.priority)) give(x.g.id, req.get(x.g.id)!);
    } else {
      let w: Map<string, number>;
      if (policy === "proportional") w = new Map(active.map((x) => [x.g.id, req.get(x.g.id)! > 0 ? x.target : 0]));
      else if (policy === "equal-shortfall") w = new Map(active.map((x) => [x.g.id, req.get(x.g.id)!]));
      else w = new Map(active.map((x) => [x.g.id, req.get(x.g.id)! * x.g.priority]));
      const wSum = [...w.values()].reduce((s, x) => s + x, 0);
      if (policy === "weighted" && m === 1) for (const [k, v] of w) weights[k] = wSum > 0 ? v / wSum : 0;
      const pot = Math.min(S, totalReq);
      if (wSum > 0) {
        // water-fill: allocate pot by weight, but never above a goal's requirement; redistribute leftovers
        let left = pot; const cap = new Map(req); let guard = 0;
        while (left > 1e-6 && guard++ < 20) {
          const open = [...w.entries()].filter(([k, v]) => v > 0 && (cap.get(k) ?? 0) > 1e-9);
          const ws = open.reduce((s, [, v]) => s + v, 0);
          if (!open.length || ws <= 0) break;
          let used = 0;
          for (const [k, v] of open) { const a = Math.min(cap.get(k)!, (left * v) / ws); cap.set(k, cap.get(k)! - a); give(k, a); used += a; }
          left -= used;
          if (used < 1e-9) break;
        }
      }
    }
    // excess beyond requirements
    if (S > 0) { unallocated += S; cal.unallocated += S; S = 0; }
    // 3) goals due this month settle
    for (const x of goals) if (!x.done && x.due === m) { x.projected = x.bal; x.done = true; x.bal = 0; x.lastContribution = cal.goals[x.g.id] ?? 0; }
    if (cfg.withCalendar) calendar.push(cal);
  }
  const outcomes: GoalOutcome[] = goals.map((x) => ({
    id: x.g.id, label: x.g.label, essential: x.g.essential, dueMonth: x.due, target: x.target, projected: x.projected,
    coverage: x.target > 0 ? x.projected / x.target : 1, shortfall: Math.max(0, x.target - x.projected), funded: x.projected >= x.target - 1, // ₹1 tolerance
    meetsMinimum: x.projected >= (x.g.retirement ? x.target : goalMin(x.g)) - 1, totalContributed: x.contributed, firstYearMonthly: x.firstYear,
  }));
  return {
    policy, label: POLICY_LABEL[policy], outcomes, funded: outcomes.filter((o) => o.funded).length, essentialAllFunded: outcomes.filter((o) => o.essential).every((o) => o.funded),
    unallocated, emergencyFilledMonth: emergencyFilled, calendar, weights: policy === "weighted" ? weights : undefined,
  };
}

function bisect(f: (x: number) => boolean, lo: number, hi: number, iters = 40): number | null {
  if (!f(hi)) return null;
  if (f(lo)) return lo;
  for (let k = 0; k < iters; k++) { const mid = (lo + hi) / 2; if (f(mid)) hi = mid; else lo = mid; }
  return hi;
}

export function runT05(i: MGInput): ResultEnvelope<MGResult> {
  const v = validateT05(i);
  const assumptions = describeT05(i);
  const limitations = [
    "Returns by risk class are your illustrative assumptions; no specific investments are recommended.",
    "Contributions are recomputed monthly to the level needed; real plans usually change annually.",
    "Retirement is simplified: constant real spending, no taxes in retirement, fixed years in retirement.",
    "Taxes on investment gains are assumed to be reflected in the returns you enter.",
  ];
  if (!v.ok) return envelope<MGResult>("multi-goal", { ok: false, issues: v.issues, result: null, assumptions, warnings: [], limitations });
  const derived = Math.max(0, i.takeHome - i.mandatory);
  const surplus = i.surplusMode === "enter" ? i.enteredSurplus : derived;
  const policies = (["protect-essential", "earliest-deadline", "proportional", "equal-shortfall", "weighted"] as Policy[]).map((p) => simulate(i, p, { withCalendar: p === i.policy }));
  const selected = policies.find((p) => p.policy === i.policy)!;
  const hi = Math.max(10_000, i.takeHome * 2, 5_00_000);
  const extraEss = bisect((x) => simulate(i, "protect-essential", { extraMonthly: x }).essentialAllFunded, 0, hi);
  const extraAll = bisect((x) => simulate(i, i.policy, { extraMonthly: x }).funded === i.goals.length, 0, hi);
  const delays = i.goals.filter((g) => !selected.outcomes.find((o) => o.id === g.id)!.funded).map((g) => {
    const yrs = bisect((d) => simulate(i, i.policy, { delay: { [g.id]: d } }).outcomes.find((o) => o.id === g.id)!.funded, 0, Math.max(0.5, g.flexYears), 30);
    return { id: g.id, label: g.label, yearsNeeded: yrs == null ? null : Math.ceil(yrs * 4) / 4 };
  });
  const reduceToMinimum = i.goals.filter((g) => !g.retirement && g.minAcceptable > 0 && !selected.outcomes.find((o) => o.id === g.id)!.funded && simulate(i, i.policy, { reduce: new Set([g.id]) }).outcomes.find((o) => o.id === g.id)!.funded).map((g) => g.label);
  let retirementRunway: MGResult["retirementRunway"] = null;
  const rg = i.goals.find((g) => g.retirement);
  if (rg) {
    const o = selected.outcomes.find((x) => x.id === rg.id)!;
    const r = rg.retirement!;
    const mInf = Math.pow(1 + rg.inflation, 1 / 12) - 1, mRet = Math.pow(1 + r.postReturn, 1 / 12) - 1;
    let bal = o.projected, k = 0;
    const spend0 = r.mode === "income" ? (r.monthlySpendToday - r.otherIncomeToday) * Math.pow(1 + rg.inflation, rg.years) : o.target / Math.max(1, r.yearsInRetirement * 12);
    while (bal > 0 && k < 1200) { bal = bal * (1 + mRet) - spend0 * Math.pow(1 + mInf, k); if (bal >= 0) k++; else break; }
    retirementRunway = { id: rg.id, corpusAtRetirement: o.projected, lastsMonths: k, neededMonths: r.yearsInRetirement * 12 };
  }
  const warnings = v.issues.filter((x) => x.level === "warning").map((x) => x.message);
  if (surplus <= 0) warnings.push("There is no monthly surplus to allocate; only money already set aside can fund goals.");
  if (!selected.essentialAllFunded) warnings.push(extraEss != null ? `Essential goals are not fully funded. About ${formatINRCompact(extraEss)} more a month would fund them all (protect-essential policy).` : "Essential goals cannot be funded within the tested range of extra saving — change targets or dates.");
  return envelope("multi-goal", {
    ok: true, issues: v.issues, assumptions, warnings, limitations,
    result: {
      surplus, derivedSurplus: derived,
      reconcileNote: i.surplusMode === "enter" && Math.abs(i.enteredSurplus - derived) > 1 ? `Income minus mandatory spending is ${formatINRCompact(derived)}; you entered ${formatINRCompact(i.enteredSurplus)}. We use your entry.` : null,
      targets: i.goals.map((g) => ({ id: g.id, target: goalTarget(g), retirementCorpus: g.retirement ? retirementCorpus(g) : undefined })),
      policies, selected, fixes: { extraMonthlyForEssential: extraEss, extraMonthlyForAll: extraAll, delays, reduceToMinimum }, retirementRunway,
    },
  });
}

export interface T05Sim { runs: number; seed: number; perGoal: Record<string, number>; allEssential: number }
export async function simulateT05(i: MGInput, opts: { runs?: number; seed?: number; signal?: AbortSignal; onProgress?: (d: number, t: number) => void } = {}): Promise<T05Sim> {
  const runs = opts.runs ?? 1000, seed = opts.seed ?? 20261128;
  const H = Math.max(1, ...i.goals.map((g) => Math.round(g.years * 12)));
  const sm = shockMatrix(seed, runs, H, [[1]]);
  const per: Record<string, number> = Object.fromEntries(i.goals.map((g) => [g.id, 0]));
  let allEss = 0;
  await runChunked(runs, (r) => {
    const res = simulate(i, i.policy, { returnsPath: sm.data.subarray(r * H, (r + 1) * H) });
    for (const o of res.outcomes) if (o.funded) per[o.id]++;
    if (res.essentialAllFunded) allEss++;
  }, { signal: opts.signal, onProgress: opts.onProgress, chunk: 50 });
  return { runs, seed, perGoal: per, allEssential: allEss };
}

export function describeT05(i: MGInput): Assumption[] {
  return [
    { key: "surplus", label: "Monthly surplus", value: `${i.surplusMode === "derive" ? `Income ${formatINR(i.takeHome)} − mandatory ${formatINR(i.mandatory)}` : `Entered ${formatINR(i.enteredSurplus)}`}, growing ${formatPct(i.contributionGrowth)} a year`, source: "Your input" },
    { key: "emerg", label: "Emergency reserve", value: `Filled first up to ${formatINR(i.emergencyTarget)} (have ${formatINR(i.currentLiquid)})`, source: "Mandatory preference" },
    { key: "classes", label: "Returns by horizon", value: `> 7 yrs ${formatPct(i.classReturn.growth)}, 3–7 yrs ${formatPct(i.classReturn.balanced)}, < 3 yrs ${formatPct(i.classReturn.conservative)} (after tax)`, source: "Illustrative assumptions" },
    { key: "infl", label: "Inflation", value: "Each goal's own rate, applied once to today's-rupee targets", source: "Your input" },
    { key: "roll", label: "After a goal is reached", value: i.rollForward ? "Its contribution is redirected to remaining goals" : "Its contribution is set aside as unallocated savings", source: "Policy" },
  ];
}
