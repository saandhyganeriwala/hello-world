import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  runT01, simulateT01, T01_DEMO, STRESS_CASES, formatINRCompact, formatPct, formatMonths, toTodaysRupees, Cancelled,
  type BRWInput, type LifeEvent, type EventKind, type T01Sim, type PathId,
} from "@fdl/finance-engine";
import { MoneyField, NumberField, PercentField, Segmented, SelectField, Check } from "../components/fields";
import { Section, Callout, Disclosure, OptionCards, IssuesList, Warnings, AssumptionsTable, Checklist, Steps, ToolFooter, Stat, Toggle2 } from "../components/layout";
import { ToolShell, DataControls, MobileSummaryBar } from "../components/shell";
import { ChartFrame, LineChart, Legend, DataTable, BarList } from "../charts/charts";
import { Money } from "../components/money";
import { useToolState, setHandoff } from "../hooks/useToolState";
import { RelatedTools, type ToolUIProps } from "../registry-ui";

const BLANK: BRWInput = { ...T01_DEMO, rent: null as any, homePrice: null as any, liquidSavings: null as any, takeHome: null as any, essentialSpend: null as any, otherEmis: 0, events: [] };
const DEMO: BRWInput = { ...T01_DEMO, delayYears: 5 };

const EVENT_TEMPLATES: Record<EventKind, () => Omit<LifeEvent, "id">> = {
  relocation: () => ({ kind: "relocation", label: "Relocation", startMonth: 37, durationMonths: null, oneOffCost: 0, monthlyIncomeChange: 0, monthlyExpenseChange: 0, probability: 1, includeInBase: true, appliesTo: ["buy", "rent", "delay"], relocation: { action: "sell", newRent: 35_000, saleDelayMonths: 4, saleDiscount: 0.03, vacancyMonths: 2, managementFee: 0.08, movingCost: 75_000 } }),
  "job-loss": () => ({ kind: "job-loss", label: "Income loss", startMonth: 25, durationMonths: 6, oneOffCost: 0, monthlyIncomeChange: -1_00_000, monthlyExpenseChange: 0, probability: 1, includeInBase: false, appliesTo: ["buy", "rent", "delay"] }),
  "pay-rise": () => ({ kind: "pay-rise", label: "Pay rise", startMonth: 25, durationMonths: null, oneOffCost: 0, monthlyIncomeChange: 20_000, monthlyExpenseChange: 0, probability: 1, includeInBase: false, appliesTo: ["buy", "rent", "delay"] }),
  "parent-support": () => ({ kind: "parent-support", label: "Supporting parents", startMonth: 13, durationMonths: null, oneOffCost: 0, monthlyIncomeChange: 0, monthlyExpenseChange: 20_000, probability: 1, includeInBase: false, appliesTo: ["buy", "rent", "delay"] }),
  child: () => ({ kind: "child", label: "Child costs", startMonth: 25, durationMonths: null, oneOffCost: 1_50_000, monthlyIncomeChange: 0, monthlyExpenseChange: 20_000, probability: 1, includeInBase: false, appliesTo: ["buy", "rent", "delay"] }),
  "partner-income": () => ({ kind: "partner-income", label: "Partner's income joins", startMonth: 13, durationMonths: null, oneOffCost: 0, monthlyIncomeChange: 60_000, monthlyExpenseChange: 15_000, probability: 1, includeInBase: false, appliesTo: ["buy", "rent", "delay"] }),
  upgrade: () => ({ kind: "upgrade", label: "Bigger home needed", startMonth: 61, durationMonths: null, oneOffCost: 3_00_000, monthlyIncomeChange: 0, monthlyExpenseChange: 10_000, probability: 1, includeInBase: false, appliesTo: ["buy", "rent", "delay"] }),
  retirement: () => ({ kind: "retirement", label: "Retirement", startMonth: 121, durationMonths: null, oneOffCost: 0, monthlyIncomeChange: -1_20_000, monthlyExpenseChange: 0, probability: 1, includeInBase: false, appliesTo: ["buy", "rent", "delay"] }),
  custom: () => ({ kind: "custom", label: "Custom event", startMonth: 13, durationMonths: 12, oneOffCost: 0, monthlyIncomeChange: 0, monthlyExpenseChange: 0, probability: 1, includeInBase: false, appliesTo: ["buy", "rent", "delay"] }),
};
const KIND_LABEL: Record<EventKind, string> = { relocation: "Relocation", "job-loss": "Income loss", "pay-rise": "Pay rise", "parent-support": "Parental support", child: "Child costs", "partner-income": "Partner income", upgrade: "Home upgrade", retirement: "Retirement", custom: "Custom" };
const PATH_LABEL: Record<PathId, string> = { buy: "Buy now", rent: "Keep renting", delay: "Rent, then buy" };

function EventCard({ e, onChange, onRemove, horizon }: { e: LifeEvent; onChange: (p: Partial<LifeEvent>) => void; onRemove: () => void; horizon: number }) {
  const r = e.relocation;
  return (
    <div className="fdl-item">
      <div className="fdl-item__head">
        <strong>{KIND_LABEL[e.kind]}</strong>
        <button type="button" className="fdl-btn fdl-btn--ghost fdl-btn--small" onClick={onRemove} aria-label={`Remove ${e.label}`}>Remove</button>
      </div>
      <Segmented legend="Treat as" value={e.includeInBase ? "certain" : "whatif"} onChange={(v) => onChange({ includeInBase: v === "certain" })} options={[{ value: "certain", label: "Will happen" }, { value: "whatif", label: "What-if only" }]}
        hint={e.includeInBase ? "Included in the main comparison." : "Excluded from the main comparison; used in the simulation at the chance below."} />
      <div className="fdl-grid-2">
        <NumberField label="Starts in year" value={Math.floor((e.startMonth - 1) / 12) + 1} min={1} max={horizon} onChange={(v) => v != null && onChange({ startMonth: (Math.round(v) - 1) * 12 + 1 })} />
        <PercentField label="Chance (simulation)" value={e.probability} min={0} max={1} onChange={(v) => onChange({ probability: v ?? 0 })} />
      </div>
      {e.kind !== "relocation" ? (
        <>
          <div className="fdl-grid-2">
            <NumberField label="Lasts" suffix="months" value={e.durationMonths} min={1} max={480} placeholder="until end" onChange={(v) => onChange({ durationMonths: v == null ? null : Math.round(v) })} hint="Blank = until the horizon" />
            <MoneyField label="One-off cost" value={e.oneOffCost} onChange={(v) => onChange({ oneOffCost: v ?? 0 })} />
          </div>
          <div className="fdl-grid-2">
            <MoneyField label="Income change / month" allowNegative hint="Negative for a loss" value={e.monthlyIncomeChange} onChange={(v) => onChange({ monthlyIncomeChange: v ?? 0 })} />
            <MoneyField label="Extra spending / month" value={e.monthlyExpenseChange} onChange={(v) => onChange({ monthlyExpenseChange: v ?? 0 })} />
          </div>
        </>
      ) : r ? (
        <>
          <SelectField label="If you own a home then, you would…" value={r.action} onChange={(v) => onChange({ relocation: { ...r, action: v } })}
            options={[{ value: "sell", label: "Sell it" }, { value: "rent-out", label: "Keep it and rent it out" }, { value: "return", label: "Rent it out, then return" }]} />
          {r.action === "return" && <NumberField label="Away for" suffix="months" value={e.durationMonths} min={1} max={480} onChange={(v) => onChange({ durationMonths: v == null ? null : Math.round(v) })} />}
          <div className="fdl-grid-2">
            <MoneyField label="Rent in the new city" hint="Per month, in today's ₹" value={r.newRent} onChange={(v) => onChange({ relocation: { ...r, newRent: v ?? 0 } })} />
            <MoneyField label="Moving cost" value={r.movingCost} onChange={(v) => onChange({ relocation: { ...r, movingCost: v ?? 0 } })} />
          </div>
          {r.action === "sell" ? (
            <div className="fdl-grid-2">
              <NumberField label="Time to sell" suffix="months" value={r.saleDelayMonths} min={0} max={36} onChange={(v) => onChange({ relocation: { ...r, saleDelayMonths: Math.round(v ?? 0) } })} hint="You pay EMI and new rent meanwhile" />
              <PercentField label="Quick-sale discount" value={r.saleDiscount} min={0} max={0.5} onChange={(v) => onChange({ relocation: { ...r, saleDiscount: v ?? 0 } })} />
            </div>
          ) : (
            <div className="fdl-grid-2">
              <NumberField label="Vacancy before tenant" suffix="months" value={r.vacancyMonths} min={0} max={24} onChange={(v) => onChange({ relocation: { ...r, vacancyMonths: Math.round(v ?? 0) } })} />
              <PercentField label="Management fee" value={r.managementFee} min={0} max={0.3} onChange={(v) => onChange({ relocation: { ...r, managementFee: v ?? 0 } })} />
            </div>
          )}
        </>
      ) : null}
      <fieldset className="fdl-fieldset">
        <legend>Applies to</legend>
        <div className="fdl-btnrow">
          {(["buy", "rent", "delay"] as PathId[]).map((p) => (
            <label key={p} className="fdl-check" style={{ fontSize: 13 }}>
              <input type="checkbox" checked={e.appliesTo.includes(p)} onChange={(ev) => onChange({ appliesTo: ev.target.checked ? [...e.appliesTo, p] : e.appliesTo.filter((x) => x !== p) })} />
              <span>{PATH_LABEL[p]}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export default function T01BuyRentWait(props: ToolUIProps) {
  const api = useToolState<BRWInput>("buy-rent-wait", DEMO, BLANK, props.initialInputs as Partial<BRWInput> | undefined);
  const s = api.state, set = api.set;
  const [stress, setStress] = useState<string | null>(null);
  const [money, setMoney] = useState<"nominal" | "today">("nominal");
  const effective = useMemo(() => (stress ? STRESS_CASES.find((x) => x.id === stress)!.apply(s) : s), [s, stress]);
  const env = useMemo(() => runT01(effective), [effective]);
  const r = env.result;
  const H = Math.round((s.horizonYears || 1) * 12);
  const nw = (v: number, m = H) => (money === "today" ? toTodaysRupees(v, s.inflation ?? 0, m) : v);

  const [sim, setSim] = useState<{ status: "idle" | "running" | "done" | "stale"; progress: number; data?: T01Sim }>({ status: "idle", progress: 0 });
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => { setSim((x) => (x.status === "done" ? { ...x, status: "stale" } : x)); }, [effective]);
  useEffect(() => () => ctrl.current?.abort(), []);
  const runSim = async () => {
    ctrl.current?.abort(); const c = new AbortController(); ctrl.current = c;
    setSim((x) => ({ ...x, status: "running", progress: 0 }));
    try { const data = await simulateT01(effective, { runs: 1000, signal: c.signal, onProgress: (d, t) => setSim((x) => ({ ...x, progress: d / t })) }); setSim({ status: "done", progress: 1, data }); }
    catch (e) { if (e instanceof Cancelled) setSim((x) => ({ ...x, status: x.data ? "stale" : "idle" })); else throw e; }
  };
  const addEvent = (k: EventKind) => set({ events: [...s.events, { ...EVENT_TEMPLATES[k](), id: `${k}-${Date.now().toString(36)}` }] });
  const updEvent = (id: string, p: Partial<LifeEvent>) => set({ events: s.events.map((e) => (e.id === id ? { ...e, ...p } : e)) });

  const inputs = (
    <>
      <Steps steps={["Home & money", "Buying & renting", "Life events", "Assumptions"]}>
        {(step, nav) => (
          <>
            {step === 0 && (<>
              <MoneyField label="Price of the home you'd buy" value={s.homePrice} onChange={(v) => set({ homePrice: v as number })} />
              <MoneyField label="Rent for an equivalent home" hint="Per month — same size, area and quality" value={s.rent} onChange={(v) => set({ rent: v as number })} />
              <MoneyField label="Liquid savings available" hint="Cash and investments you could use; exclude PF/PPF and money set aside for other goals" value={s.liquidSavings} onChange={(v) => set({ liquidSavings: v as number })} />
              <MoneyField label="Household take-home income" hint="Per month, after tax" value={s.takeHome} onChange={(v) => set({ takeHome: v as number })} />
              <div className="fdl-grid-2">
                <MoneyField label="Essential spending (non-housing)" hint="Per month" value={s.essentialSpend} onChange={(v) => set({ essentialSpend: v as number })} />
                <MoneyField label="Other EMIs" hint="Per month" value={s.otherEmis} onChange={(v) => set({ otherEmis: v ?? 0 })} />
              </div>
              {nav}
            </>)}
            {step === 1 && (<>
              <Segmented legend="Down payment" value={s.downPaymentMode} onChange={(v) => set({ downPaymentMode: v })} options={[{ value: "minimum", label: "Lender minimum" }, { value: "amount", label: "Set amount" }]} hint={r ? `Lender minimum: ${formatINRCompact(r.minDownPayment)} (max loan ${formatINRCompact(r.maxLoanAllowed)}).` : undefined} />
              {s.downPaymentMode === "amount" && <MoneyField label="Down payment" value={s.downPayment} onChange={(v) => set({ downPayment: v ?? 0 })} />}
              <div className="fdl-grid-2">
                <PercentField label="Loan rate" value={s.loanRate} min={0} max={0.25} onChange={(v) => set({ loanRate: v as number })} />
                <NumberField label="Loan tenure" suffix="years" value={s.loanYears} min={1} max={30} onChange={(v) => set({ loanYears: v as number })} />
              </div>
              <div className="fdl-grid-2">
                <PercentField label="Stamp duty" hint="Varies by state" value={s.stampDutyRate} min={0} max={0.15} onChange={(v) => set({ stampDutyRate: v ?? 0 })} />
                <PercentField label="Registration" value={s.registrationRate} min={0} max={0.05} onChange={(v) => set({ registrationRate: v ?? 0 })} />
              </div>
              <div className="fdl-grid-2">
                <PercentField label="Brokerage (buying)" value={s.buyBrokerageRate} min={0} max={0.05} onChange={(v) => set({ buyBrokerageRate: v ?? 0 })} />
                <MoneyField label="Furnishing" value={s.furnishing} onChange={(v) => set({ furnishing: v ?? 0 })} />
              </div>
              <div className="fdl-grid-2">
                <MoneyField label="Maintenance / month" value={s.maintenanceMonthly} onChange={(v) => set({ maintenanceMonthly: v ?? 0 })} />
                <MoneyField label="Property tax / year" value={s.propertyTaxAnnual} onChange={(v) => set({ propertyTaxAnnual: v ?? 0 })} />
              </div>
              <Disclosure summary="Lender details and renting costs">
                <MoneyField label="Lender's valuation (if different)" hint="LTV applies to the lender-eligible value, not stamp duty" value={s.lenderValuation} onChange={(v) => set({ lenderValuation: v })} placeholder="same as price" />
                <PercentField label="Lender's own maximum LTV (optional)" value={s.lenderMaxLtv} min={0} max={0.9} onChange={(v) => set({ lenderMaxLtv: v })} />
                <div className="fdl-grid-2">
                  <NumberField label="Rent deposit" suffix="months" value={s.depositMonths} min={0} max={12} onChange={(v) => set({ depositMonths: v ?? 0 })} />
                  <PercentField label="Rent increase / year" value={s.rentEscalation} min={-0.1} max={0.25} onChange={(v) => set({ rentEscalation: v ?? 0 })} />
                </div>
                <div className="fdl-grid-2">
                  <MoneyField label="Moving cost" value={s.movingCost} onChange={(v) => set({ movingCost: v ?? 0 })} />
                  <MoneyField label="Home insurance / year" value={s.insuranceAnnual} onChange={(v) => set({ insuranceAnnual: v ?? 0 })} />
                </div>
              </Disclosure>
              {nav}
            </>)}
            {step === 2 && (<>
              <div className="fdl-grid-2">
                <NumberField label="Compare over" suffix="years" value={s.horizonYears} min={2} max={40} onChange={(v) => set({ horizonYears: v as number })} />
                <NumberField label="'Rent, then buy' after" suffix="years" value={s.delayYears} min={1} max={15} onChange={(v) => set({ delayYears: v as number })} />
              </div>
              <div className="fdl-list">
                {s.events.map((e) => <EventCard key={e.id} e={e} horizon={s.horizonYears} onChange={(p) => updEvent(e.id, p)} onRemove={() => set({ events: s.events.filter((x) => x.id !== e.id) })} />)}
                {!s.events.length && <p className="fdl-field__hint">No life events yet. Add the ones that could realistically happen.</p>}
              </div>
              <div className="fdl-btnrow" role="group" aria-label="Add a life event">
                {(Object.keys(KIND_LABEL) as EventKind[]).map((k) => <button key={k} type="button" className="fdl-btn fdl-btn--small" onClick={() => addEvent(k)}>+ {KIND_LABEL[k]}</button>)}
              </div>
              {nav}
            </>)}
            {step === 3 && (<>
              <Segmented legend="What matters most to you?" value={s.priority} onChange={(v) => set({ priority: v })}
                options={[{ value: "wealth", label: "Wealth" }, { value: "liquidity", label: "Cash access" }, { value: "resilience", label: "Resilience" }, { value: "debt-freedom", label: "No debt" }, { value: "flexibility", label: "Flexibility" }]} />
              <div className="fdl-grid-2">
                <PercentField label="House price growth" hint="Per year. Illustrative." value={s.priceGrowth} min={-0.2} max={0.25} onChange={(v) => set({ priceGrowth: v as number })} />
                <PercentField label="Investment return" hint="Per year, before fees" value={s.investReturn.annual} min={-0.5} max={0.3} onChange={(v) => set({ investReturn: { ...s.investReturn, annual: v as number } })} />
              </div>
              <div className="fdl-grid-2">
                <PercentField label="Income growth" value={s.incomeGrowth} min={-0.2} max={0.3} onChange={(v) => set({ incomeGrowth: v ?? 0 })} />
                <PercentField label="Inflation" value={s.inflation} min={0} max={0.2} onChange={(v) => set({ inflation: v ?? 0 })} />
              </div>
              <MoneyField label="Cash reserve to keep" hint="Kept in cash before anything is invested" value={s.cashReserve} onChange={(v) => set({ cashReserve: v ?? 0 })} />
              <Disclosure summary="Taxes and selling costs">
                <div className="fdl-grid-2">
                  <PercentField label="Selling costs" value={s.sellCostRate} min={0} max={0.2} onChange={(v) => set({ sellCostRate: v ?? 0 })} />
                  <PercentField label="Long-term gains tax (home)" value={s.propertyLtcgRate} min={0} max={0.4} onChange={(v) => set({ propertyLtcgRate: v ?? 0 })} />
                </div>
                <div className="fdl-grid-2">
                  <PercentField label="Your marginal tax rate" value={s.marginalTaxRate} min={0} max={0.43} onChange={(v) => set({ marginalTaxRate: v ?? 0 })} />
                  <PercentField label="Tax on investment gains" value={s.gainsTaxRate} min={0} max={0.5} onChange={(v) => set({ gainsTaxRate: v ?? 0 })} />
                </div>
                <PercentField label="Home-loan interest tax saving rate" hint="0 if you won't claim it (e.g. new regime, self-occupied)" value={s.homeLoanTaxSavingRate} min={0} max={0.43} onChange={(v) => set({ homeLoanTaxSavingRate: v ?? 0 })} />
                <MoneyField label="HRA tax saving while renting / month" hint="Only if you claim HRA (old regime)" value={s.hraTaxSavingMonthly} onChange={(v) => set({ hraTaxSavingMonthly: v ?? 0 })} />
              </Disclosure>
              <Disclosure summary="Uncertainty (simulation)">
                <div className="fdl-grid-2">
                  <PercentField label="Investment volatility" value={s.investReturn.volatility} min={0} max={0.6} onChange={(v) => set({ investReturn: { ...s.investReturn, volatility: v ?? 0 } })} />
                  <PercentField label="House price volatility" value={s.priceVolatility} min={0} max={0.4} onChange={(v) => set({ priceVolatility: v ?? 0 })} />
                </div>
                <NumberField label="Correlation, houses vs investments" value={s.correlation} min={-0.9} max={0.9} onChange={(v) => set({ correlation: v ?? 0 })} hint="−0.9 to 0.9" />
              </Disclosure>
              <MoneyField label="What owning is worth to you / month (optional)" hint="Stability, control, belonging. Shown separately — never added to wealth." value={s.stabilityValueMonthly} onChange={(v) => set({ stabilityValueMonthly: v ?? 0 })} />
              {nav}
            </>)}
          </>
        )}
      </Steps>
      <DataControls toolId="buy-rent-wait" api={api} assumptions={env.assumptions} limitations={env.limitations} summary={summary()} />
    </>
  );

  function summary(): string {
    if (!r) return "Enter your numbers to compare buying, renting and waiting.";
    const b = r.paths.find((p) => p.id === r.best.id)!;
    return `Under these assumptions and your priority (${r.best.priority}), "${b.label}" ${r.best.why}.`;
  }

  let results: React.ReactNode;
  if (!r) results = <IssuesList issues={env.issues} />;
  else {
    const [buy, rent, delay] = r.paths;
    const best = r.paths.find((p) => p.id === r.best.id)!;
    const evMarkers = effective.events.filter((e) => e.includeInBase).map((e) => ({ x: Math.ceil(e.startMonth / 12) * 12, label: e.label }));
    const be = r.breakEvenStay;
    const card = (p: typeof buy) => ({
      id: p.id, title: p.label, highlight: p.id === r.best.id,
      tags: [...(p.id === r.best.id ? ["Best for your priority"] : []), ...(!p.feasible ? ["Not feasible now"] : []), ...(p.financingFailure ? ["Purchase fails"] : []), ...(p.feasible && p.breachMonths ? ["Runs short"] : [])],
      big: p.feasible ? <Money v={nw(p.netWorth)} /> : "—", bigLabel: p.feasible ? `Net worth after ${s.horizonYears} yrs if everything were sold${money === "today" ? " (today's ₹)" : ""}` : "Cannot buy today",
      rows: p.feasible ? [
        { label: "Cash needed upfront", value: <Money v={p.upfrontCash} /> },
        { label: "Housing cost, month 1", value: <Money v={p.monthlyHousingStart} /> },
        { label: "Lowest accessible money", value: <Money v={p.minLiquid} /> },
        ...(p.purchaseMonth ? [{ label: "Buys in", value: formatMonths(p.purchaseMonth) }] : []),
        ...(p.saleMonth ? [{ label: "Sells in", value: formatMonths(p.saleMonth) }] : []),
        ...(p.breachMonths ? [{ label: "Months short of cash", value: String(p.breachMonths) }] : []),
      ] : [{ label: "Short by", value: <Money v={r.buyNowShortBy} /> }],
      note: !p.feasible ? p.infeasibleReason : p.financingFailure ?? undefined,
    });
    results = (
      <>
        <section className="fdl-summary" aria-label="Summary">
          <p className="fdl-eyebrow">Under your assumptions{stress ? ` · stress: ${STRESS_CASES.find((x) => x.id === stress)!.label}` : ""}</p>
          <p className="fdl-summary__lead">If <strong>{s.priority === "wealth" ? "wealth" : s.priority === "liquidity" ? "access to cash" : s.priority === "resilience" ? "resilience" : s.priority === "debt-freedom" ? "being debt-free" : "flexibility"}</strong> matters most, <strong>{best.label.toLowerCase()}</strong> {r.best.why}.</p>
          <p className="fdl-summary__body">
            {buy.feasible
              ? be.status === "from" ? `Buying now overtakes renting if you stay at least ${formatMonths(be.month!)} (ignoring life events), because purchase and selling costs take time to recover.` : be.status === "never" ? `Without any life events, buying now does not overtake renting within ${s.horizonYears} years under these assumptions.` : `The buy-vs-rent lead changes hands more than once; it ends with buying ahead after ${formatMonths(be.month!)}.`
              : "Buying today isn't possible with these numbers, so the comparison is between renting and buying later."}
            {" "}These are scenario results, not predictions.
          </p>
        </section>

        {!buy.feasible ? (
          <Callout title="No feasible way to buy now — the smallest changes that would make it possible">
            <ul>
              <li>Add about <strong><Money v={r.buyNowShortBy} /></strong> to your upfront cash (down payment {formatINRCompact(r.minDownPayment)} plus purchase costs).</li>
              <li>Or look at homes around <strong><Money v={r.affordablePriceNow} /></strong>, which your current savings can cover at the lender minimum.</li>
              {r.monthsToAffordAtSurplus ? <li>Or save your current surplus for about <strong>{formatMonths(r.monthsToAffordAtSurplus)}</strong> (before price changes) — see "Rent, then buy".</li> : null}
            </ul>
          </Callout>
        ) : null}
        <Warnings warnings={env.warnings.filter((w) => !w.startsWith("Buying now isn't feasible"))} />

        <Section title="Three life paths" sub="Same savings, income, spending and horizon. Only housing differs.">
          <div style={{ display: "flex", justifyContent: "flex-end" }}><Toggle2 label="Show amounts in" value={money} onChange={setMoney} options={[["nominal", "Future ₹"], ["today", "Today's ₹"]]} /></div>
          <OptionCards cards={[card(buy), card(rent), card(delay)]} />
          {s.stabilityValueMonthly > 0 ? <p className="fdl-field__hint">You value owning at {formatINRCompact(s.stabilityValueMonthly)}/month — about {formatINRCompact(s.stabilityValueMonthly * (H - (delay.purchaseMonth ?? H)))} over the years you'd own under "Rent, then buy" and {formatINRCompact(s.stabilityValueMonthly * buy.ownershipMonths)} under "Buy now". Weigh this against the wealth gap yourself; it is not added to any number above.</p> : null}
        </Section>

        <Section title="Stress test">
          <div className="fdl-btnrow" role="group" aria-label="Stress scenarios">
            {STRESS_CASES.map((c) => <button key={c.id} type="button" className="fdl-btn fdl-btn--small" aria-pressed={stress === c.id} onClick={() => setStress(stress === c.id ? null : c.id)}>{c.label}</button>)}
          </div>
        </Section>

        <Section title="Over time">
          <ChartFrame title="Net worth if everything were sold" desc="Property after selling costs and tax, investments after tax, deposit, minus loans and any unfunded gap."
            legend={<Legend items={[{ label: "Buy now", style: "solid", k: 0 }, { label: "Keep renting", style: "dash", k: 1 }, { label: "Rent, then buy", style: "dot", k: 2 }]} />}
            table={{ caption: "Net worth by year", columns: ["Year", "Buy now", "Keep renting", "Rent, then buy"], rows: rent.series.map((pt, k) => [`Yr ${pt.month / 12}`, buy.feasible ? formatINRCompact(nw(buy.series[k].netWorth, pt.month)) : "n/a", formatINRCompact(nw(pt.netWorth, pt.month)), formatINRCompact(nw(delay.series[k].netWorth, pt.month))]) }}>
            <LineChart ariaLabel="Net worth over time for each path" xFormat={(m) => `Y${Math.round(m / 12)}`} markers={evMarkers}
              series={[...(buy.feasible ? [buy] : []), rent, delay].map((p) => ({ id: p.id, label: p.label, points: p.series.map((pt) => ({ x: pt.month, y: nw(pt.netWorth, pt.month) })) }))} />
          </ChartFrame>
          {!buy.feasible ? <p className="fdl-field__hint">"Buy now" is omitted from charts because it isn't feasible.</p> : null}
          <ChartFrame title="Accessible money (cash + investments)" desc="Drops below zero mean bills you couldn't pay without new borrowing."
            legend={<Legend items={[{ label: "Buy now", style: "solid", k: 0 }, { label: "Keep renting", style: "dash", k: 1 }, { label: "Rent, then buy", style: "dot", k: 2 }]} />}
            table={{ caption: "Accessible money by year", columns: ["Year", "Buy now", "Keep renting", "Rent, then buy"], rows: rent.series.map((pt, k) => [`Yr ${pt.month / 12}`, buy.feasible ? formatINRCompact(buy.series[k].liquid) : "n/a", formatINRCompact(pt.liquid), formatINRCompact(delay.series[k].liquid)]) }}>
            <LineChart ariaLabel="Accessible money over time" height={220} xFormat={(m) => `Y${Math.round(m / 12)}`} markers={evMarkers}
              series={[...(buy.feasible ? [buy] : []), rent, delay].map((p) => ({ id: p.id, label: p.label, points: p.series.map((pt) => ({ x: pt.month, y: pt.liquid })) }))} />
          </ChartFrame>
        </Section>

        <Section title="What could flip this?" sub={`Values at which ${buy.feasible ? "buying now" : "renting then buying"} and renting end level after ${s.horizonYears} years, changing one assumption at a time.`}>
          <div className="fdl-stats">
            {r.flip.map((f) => (
              <Stat key={f.driver} label={f.driver} value={f.result.status === "unique" ? (f.unit === "rate" ? formatPct(f.result.crossings[0], 1) : formatINRCompact(f.result.crossings[0])) : f.result.status === "multiple" ? "Several" : "No crossing"}
                note={f.result.status === "unique" ? `yours: ${f.unit === "rate" ? formatPct(f.driver.startsWith("House") ? s.priceGrowth : f.driver.startsWith("Rent") ? s.rentEscalation : s.investReturn.annual, 1) : formatINRCompact(s.rent)}` : f.result.status === "always-positive" ? "buying stays ahead in tested range" : f.result.status === "always-negative" ? "renting stays ahead in tested range" : "within tested range"} />
            ))}
          </div>
          <BarList ariaLabel="Sensitivity of the buy minus rent gap" format={(v) => (v >= 0 ? "+" : "") + formatINRCompact(v, 1)}
            rows={r.sensitivity.flatMap((x) => [{ label: `${x.driver} — lower`, value: x.low }, { label: `${x.driver} — higher`, value: x.high }])} />
          <p className="fdl-field__hint">Bars: {buy.feasible ? "Buy now" : "Rent, then buy"} minus Keep renting, at the horizon. Hatched = renting ahead.</p>
        </Section>

        <Section title="Range of outcomes" sub="Optional: 1,000 paths with random investment returns, house prices (correlated) and your event chances, shared by all three paths. Model outcomes, not forecasts.">
          <div className="fdl-btnrow">
            <button type="button" className="fdl-btn fdl-btn--small fdl-btn--primary" onClick={runSim} disabled={sim.status === "running"}>{sim.status === "running" ? "Running…" : sim.data ? "Re-run simulation" : "Run simulation"}</button>
            {sim.status === "running" ? <button type="button" className="fdl-btn fdl-btn--small" onClick={() => ctrl.current?.abort()}>Cancel</button> : null}
          </div>
          {sim.status === "running" ? <div className="fdl-progressbar" role="progressbar" aria-valuenow={Math.round(sim.progress * 100)} aria-valuemin={0} aria-valuemax={100}><div className="fdl-meter"><div style={{ width: `${sim.progress * 100}%` }} /></div></div> : null}
          {sim.data ? (
            <div className={sim.status === "stale" ? "fdl-stale" : undefined}>
              {sim.status === "stale" ? <p className="fdl-field__hint"><strong>Out of date</strong> — re-run to refresh.</p> : null}
              {buy.feasible ? <p>Buying now ended ahead of renting in <strong>{sim.data.buyBeatsRent} of {sim.data.runs}</strong> simulated paths; renting then buying in <strong>{sim.data.delayBeatsRent} of {sim.data.runs}</strong>.</p> : <p>Renting then buying ended ahead of renting in <strong>{sim.data.delayBeatsRent} of {sim.data.runs}</strong> simulated paths.</p>}
              <DataTable spec={{ caption: "Simulated net worth", columns: ["Path", "P10", "P50", "P90", "Paths short of cash", "Purchase possible"], rows: (["buy", "rent", "delay"] as PathId[]).map((id) => { const b = sim.data!.byPath[id]; return [PATH_LABEL[id], id === "buy" && !buy.feasible ? "n/a" : formatINRCompact(nw(b.netWorth.p10)), id === "buy" && !buy.feasible ? "n/a" : formatINRCompact(nw(b.netWorth.p50)), id === "buy" && !buy.feasible ? "n/a" : formatINRCompact(nw(b.netWorth.p90)), `${b.breachPaths} of ${sim.data!.runs}`, id === "rent" ? "—" : `${b.feasiblePaths} of ${sim.data!.runs}`]; }) }} />
              <p className="fdl-field__hint">Seed {sim.data.seed}; {sim.data.runs} paths; log-normal monthly returns and house prices with correlation {s.correlation}. P10 = 10% of paths ended lower.</p>
            </div>
          ) : null}
        </Section>

        <Disclosure summary="Year-by-year detail">
          <DataTable spec={{ caption: "Detail by year", columns: ["Year", "Buy: property", "Buy: loan", "Rent: accessible", "Delay: property", "Delay: loan"], rows: rent.series.map((pt, k) => [`Yr ${pt.month / 12}`, buy.feasible ? formatINRCompact(buy.series[k].property) : "n/a", buy.feasible ? formatINRCompact(buy.series[k].loan) : "n/a", formatINRCompact(pt.liquid), formatINRCompact(delay.series[k].property), formatINRCompact(delay.series[k].loan)]) }} />
        </Disclosure>

        <Section title="Next steps">
          <Checklist items={[
            "Get a written loan sanction: the lender's valuation, LTV and rate decide your real minimum down payment.",
            "Confirm your state's stamp duty and registration charges — they are paid in cash, not financed.",
            "Keep an emergency reserve outside the down payment.",
            "Stress-test the paths you'd realistically face, not just the average case.",
          ]} />
          {props.onNavigate ? (
            <div className="fdl-btnrow">
              <button type="button" className="fdl-btn fdl-btn--small" onClick={() => { setHandoff("down-payment", { price: s.homePrice, liquidSavings: s.liquidSavings, takeHome: s.takeHome, essentialSpend: s.essentialSpend, otherEmis: s.otherEmis, loanRate: s.loanRate, loanYears: s.loanYears }); props.onNavigate!("down-payment"); }}>
                Size the down payment with these numbers →
              </button>
            </div>
          ) : null}
          {props.onNavigate ? <p className="fdl-field__hint">Passing your numbers is optional and happens only in this browser tab's memory.</p> : null}
        </Section>

        <Disclosure summary="Assumptions and method"><AssumptionsTable items={env.assumptions} /></Disclosure>
        <RelatedTools current="buy-rent-wait" ids={["down-payment", "mobility-premium", "prepay-or-invest"]} onNavigate={props.onNavigate} />
        <ToolFooter limitations={env.limitations} />
        <MobileSummaryBar text={`Best for you: ${best.label}`} />
      </>
    );
  }
  return <ToolShell eyebrow="Housing & property" title="Buy, rent or wait?" lede="Compare buying today with renting or buying later — including what happens if you move, lose income or your family grows." demoBanner={api.isDemo} inputs={inputs} results={results} headless={props.headless} />;
}
