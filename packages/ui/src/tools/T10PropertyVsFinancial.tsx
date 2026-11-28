import React, { useEffect, useMemo, useRef, useState } from "react";
import { runT10, simulateT10, T10_DEMO, formatINRCompact, formatPct, Cancelled, type PVFInput, type T10Sim, type OptionId } from "@fdl/finance-engine";
import { MoneyField, NumberField, PercentField, Segmented } from "../components/fields";
import { Section, Disclosure, OptionCards, IssuesList, Warnings, AssumptionsTable, Checklist, Steps, ToolFooter, Callout, Stat } from "../components/layout";
import { ToolShell, DataControls, MobileSummaryBar } from "../components/shell";
import { ChartFrame, LineChart, Legend, DataTable, Waterfall, Heatmap } from "../charts/charts";
import { Money } from "../components/money";
import { useToolState } from "../hooks/useToolState";
import { RelatedTools, type ToolUIProps } from "../registry-ui";

const BLANK: PVFInput = { ...T10_DEMO, capital: null as any, price: null as any, monthlyRent: null as any };
type Stress = "zeroRent" | "noGrowth" | "vacancy12" | "rateUp" | "forcedSale";

export default function T10PropertyVsFinancial(props: ToolUIProps) {
  const api = useToolState<PVFInput>("property-vs-financial", T10_DEMO, BLANK, props.initialInputs as Partial<PVFInput> | undefined);
  const s = api.state, set = api.set;
  const [stress, setStress] = useState<Set<Stress>>(new Set());
  const eff = useMemo<PVFInput>(() => ({ ...s, stress: stress.size ? Object.fromEntries([...stress].map((k) => [k, true])) : null }), [s, stress]);
  const env = useMemo(() => runT10(eff), [eff]);
  const r = env.result;
  const [sim, setSim] = useState<{ status: "idle" | "running" | "done" | "stale"; data?: T10Sim; progress: number }>({ status: "idle", progress: 0 });
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => { setSim((x) => (x.status === "done" ? { ...x, status: "stale" } : x)); }, [eff]);
  useEffect(() => () => ctrl.current?.abort(), []);
  const runSim = async () => {
    ctrl.current?.abort(); const c = new AbortController(); ctrl.current = c; setSim((x) => ({ ...x, status: "running", progress: 0 }));
    try { const data = await simulateT10(eff, { signal: c.signal, onProgress: (d, t) => setSim((x) => ({ ...x, progress: d / t })) }); setSim({ status: "done", data, progress: 1 }); }
    catch (e) { if (e instanceof Cancelled) setSim((x) => ({ ...x, status: x.data ? "stale" : "idle" })); else throw e; }
  };
  const toggle = (k: Stress) => setStress((p) => { const n = new Set(p); n.has(k) ? n.delete(k) : n.add(k); return n; });

  const inputs = (
    <>
      <Steps steps={["Goal & budget", "The property", "Rent & running costs", "Alternative & exit"]}>
        {(step, nav) => (<>
          {step === 0 && (<>
            <MoneyField label="Capital to invest now" value={s.capital} onChange={(v) => set({ capital: v as number })} />
            <MoneyField label="Plus, every month" hint="Same amount available to every option" value={s.monthlyBudget} onChange={(v) => set({ monthlyBudget: v ?? 0 })} />
            <div className="fdl-grid-2">
              <MoneyField label="Goal amount" value={s.goalAmount} onChange={(v) => set({ goalAmount: v ?? 0 })} />
              <NumberField label="Needed in" suffix="years" value={s.goalYears} min={1} max={40} onChange={(v) => set({ goalYears: v ?? 1 })} />
            </div>
            <MoneyField label="Existing investments" hint="For concentration" value={s.existingPortfolio} onChange={(v) => set({ existingPortfolio: v ?? 0 })} />
            {nav}
          </>)}
          {step === 1 && (<>
            <Segmented legend="Property status" value={s.status} onChange={(v) => set({ status: v })} options={[{ value: "completed", label: "Completed" }, { value: "under-construction", label: "Under construction" }]} />
            <MoneyField label="Price" value={s.price} onChange={(v) => set({ price: v as number })} />
            <div className="fdl-grid-2">
              <MoneyField label="Down payment (loan option)" value={s.downPayment} onChange={(v) => set({ downPayment: v ?? 0 })} />
              <PercentField label="Loan rate" value={s.loanRate} min={0} max={0.25} onChange={(v) => set({ loanRate: v ?? 0 })} />
            </div>
            <NumberField label="Loan tenure" suffix="years" value={s.loanYears} min={1} max={30} onChange={(v) => set({ loanYears: v ?? 1 })} />
            <div className="fdl-grid-2">
              <PercentField label="Stamp duty" value={s.stampRate} min={0} max={0.15} onChange={(v) => set({ stampRate: v ?? 0 })} />
              <PercentField label="Registration" value={s.registrationRate} min={0} max={0.05} onChange={(v) => set({ registrationRate: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <PercentField label="Brokerage" value={s.brokerageRate} min={0} max={0.05} onChange={(v) => set({ brokerageRate: v ?? 0 })} />
              <MoneyField label="Furnishing" value={s.furnishing} onChange={(v) => set({ furnishing: v ?? 0 })} />
            </div>
            {nav}
          </>)}
          {step === 2 && (<>
            <MoneyField label="Monthly rent" hint={s.price ? `${formatPct(((s.monthlyRent ?? 0) * 12) / s.price, 1)} gross yield — enter your own estimate` : undefined} value={s.monthlyRent} onChange={(v) => set({ monthlyRent: v as number })} />
            <div className="fdl-grid-2">
              <NumberField label="Vacant months / year" value={s.vacancyMonthsPerYear} min={0} max={12} onChange={(v) => set({ vacancyMonthsPerYear: v ?? 0 })} />
              <PercentField label="Rent increase / year" value={s.rentEscalation} min={-0.1} max={0.2} onChange={(v) => set({ rentEscalation: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <MoneyField label="Maintenance & society / month" value={s.maintenanceMonthly} onChange={(v) => set({ maintenanceMonthly: v ?? 0 })} />
              <PercentField label="Management fee" value={s.managementFee} min={0} max={0.3} onChange={(v) => set({ managementFee: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <MoneyField label="Property tax / year" value={s.propertyTaxAnnual} onChange={(v) => set({ propertyTaxAnnual: v ?? 0 })} />
              <MoneyField label="Insurance / year" value={s.insuranceAnnual} onChange={(v) => set({ insuranceAnnual: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <MoneyField label="Major repair / renovation" value={s.renovation?.amount ?? 0} onChange={(v) => set({ renovation: v ? { year: s.renovation?.year ?? 7, amount: v } : null })} />
              <NumberField label="In year" value={s.renovation?.year ?? 7} min={1} max={40} onChange={(v) => set({ renovation: s.renovation ? { ...s.renovation, year: v ?? 7 } : null })} />
            </div>
            <PercentField label="Your marginal tax rate (rental income)" value={s.marginalRate} min={0} max={0.43} onChange={(v) => set({ marginalRate: v ?? 0 })} />
            {nav}
          </>)}
          {step === 3 && (<>
            <div className="fdl-grid-2">
              <PercentField label="Property price growth" value={s.priceGrowth} min={-0.3} max={0.3} onChange={(v) => set({ priceGrowth: v ?? 0 })} />
              <PercentField label="Financial assets return" hint="After fees; your chosen mix" value={s.finReturn} min={-0.5} max={0.3} onChange={(v) => set({ finReturn: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <PercentField label="Tax on financial gains" value={s.finGainsTax} min={0} max={0.5} onChange={(v) => set({ finGainsTax: v ?? 0 })} />
              <PercentField label="Long-term gains tax (property)" value={s.ltcgRate} min={0} max={0.4} onChange={(v) => set({ ltcgRate: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <PercentField label="Selling costs" value={s.sellCostRate} min={0} max={0.2} onChange={(v) => set({ sellCostRate: v ?? 0 })} />
              <NumberField label="Time to sell" suffix="months" value={s.saleMonths} min={0} max={24} onChange={(v) => set({ saleMonths: v ?? 0 })} />
            </div>
            <PercentField label="Discount if sold within 90 days" value={s.forcedSaleDiscount} min={0} max={0.5} onChange={(v) => set({ forcedSaleDiscount: v ?? 0 })} />
            <Disclosure summary="Uncertainty (simulation)">
              <div className="fdl-grid-2">
                <PercentField label="Property volatility" value={s.priceVol} min={0} max={0.4} onChange={(v) => set({ priceVol: v ?? 0 })} />
                <PercentField label="Financial volatility" value={s.finVol} min={0} max={0.5} onChange={(v) => set({ finVol: v ?? 0 })} />
              </div>
              <NumberField label="Correlation" value={s.correlation} min={-0.9} max={0.9} onChange={(v) => set({ correlation: v ?? 0 })} />
              <PercentField label="Discount rate (NPV)" value={s.discountRate} min={0} max={0.3} onChange={(v) => set({ discountRate: v ?? 0 })} />
            </Disclosure>
            {nav}
          </>)}
        </>)}
      </Steps>
      <DataControls toolId="property-vs-financial" api={api} assumptions={env.assumptions} limitations={env.limitations} summary={summary()} />
    </>
  );

  function summary() {
    if (!r || r.unsupported) return "Enter your capital and the property to compare.";
    const f = r.options.filter((o) => o.feasible).sort((a, b) => b.wealth - a.wealth)[0];
    return `After ${s.goalYears} years, "${f.label}" has the most liquidatable after-tax wealth (${formatINRCompact(f.wealth)}) under these assumptions.`;
  }

  let results: React.ReactNode;
  if (!r) results = <IssuesList issues={env.issues} />;
  else if (r.unsupported) results = (<><Callout title="Not supported yet">{r.unsupported}</Callout><ToolFooter limitations={env.limitations} /></>);
  else {
    const feas = r.options.filter((o) => o.feasible);
    const best = [...feas].sort((a, b) => b.wealth - a.wealth)[0];
    const goalBest = [...feas].sort((a, b) => b.goalCoverage - a.goalCoverage)[0];
    const lev = r.options[1], fin = r.options[2], cash = r.options[0];
    const prop = lev.feasible ? lev : cash.feasible ? cash : null;
    const lines = r.options.filter((o) => o.feasible);
    results = (
      <>
        <section className="fdl-summary" aria-label="Summary">
          <p className="fdl-eyebrow">Under your assumptions{stress.size ? " · stress test on" : ""}</p>
          <p className="fdl-summary__lead"><strong>{best.label}</strong> ends with the most money you could actually access after {s.goalYears} years: <Money v={best.wealth} />{goalBest.goalCoverage >= 1 ? `, enough for your ${formatINRCompact(s.goalAmount)} goal` : ` — ${formatPct(goalBest.goalCoverage, 0)} of your goal at best`}.</p>
          <p className="fdl-summary__body">{prop ? `Property is illiquid (about ${s.saleMonths} months to sell) and concentrated (${formatPct(prop.concentration, 0)} of your assets)${prop.loan ? `, and uses ${formatPct(prop.leverage, 0)} leverage` : ""}. ` : ""}{r.breakEvenGrowth?.status === "unique" ? `Property catches up with financial assets if prices grow about ${formatPct(r.breakEvenGrowth.crossings[0], 1)} a year (you assumed ${formatPct(s.priceGrowth, 1)}).` : ""}</p>
        </section>
        {!prop ? <Callout title="No feasible property option">You'd need about <Money v={r.capitalNeeded} /> upfront (minimum down payment plus costs), or a cheaper property.</Callout> : null}
        <Warnings warnings={env.warnings} />
        <Section title="Three options, same money">
          <OptionCards cards={r.options.map((o) => ({
            id: o.id, title: o.label, highlight: o === best, tags: [...(o === best ? ["Most wealth"] : []), ...(!o.feasible ? ["Not feasible"] : []), ...(o.feasible && o.goalCoverage >= 1 ? ["Meets goal"] : [])],
            big: o.feasible ? <Money v={o.wealth} /> : "—", bigLabel: o.feasible ? "Liquidatable after-tax wealth" : (o.reason ?? ""),
            rows: o.feasible ? [
              { label: "Paper value", value: <Money v={o.paperWealth} /> },
              { label: "Goal coverage", value: formatPct(o.goalCoverage, 0) },
              ...(o.id !== "financial" ? [{ label: "Year-1 net cash yield", value: formatPct(o.yearOneCashYield ?? 0, 1) }, { label: "Months short of cash", value: String(o.deficitMonths) }, { label: "Time to cash", value: `${s.saleMonths} months` }] : [{ label: "Time to cash", value: "days" }]),
              ...(o.irr?.status === "unique" ? [{ label: "IRR (money-weighted)", value: formatPct(o.irr.irr!, 1) }] : o.irr ? [{ label: "IRR", value: o.irr.status === "multiple" ? "several roots" : "none" }] : []),
            ] : [],
          }))} />
        </Section>
        <Section title="Stress test">
          <div className="fdl-btnrow" role="group" aria-label="Stress scenarios">
            {([["zeroRent", "No rent at all"], ["noGrowth", "No price growth"], ["vacancy12", "Vacant for a year"], ["rateUp", "Loan rate +2 points"], ["forcedSale", "Must sell within 90 days"]] as [Stress, string][]).map(([k, l]) => <button key={k} type="button" className="fdl-btn fdl-btn--small" aria-pressed={stress.has(k)} onClick={() => toggle(k)}>{l}</button>)}
          </div>
        </Section>
        <Section title="Over time">
          <ChartFrame title="Liquidatable wealth" table={{ caption: "Wealth by year", columns: ["Year", ...lines.map((o) => o.label)], rows: lines[0].series.map((p, k) => [`Yr ${p.year}`, ...lines.map((o) => formatINRCompact(o.series[k].wealth))]) }}
            legend={<Legend items={lines.map((o, k) => ({ label: o.label, style: (["solid", "dash", "dot"] as const)[k], k }))} />}>
            <LineChart ariaLabel="Wealth over time" xFormat={(x) => `Y${x}`} series={lines.map((o) => ({ id: o.id, label: o.label, points: o.series.map((p) => ({ x: p.year, y: p.wealth })) }))} hLines={s.goalAmount ? [{ y: s.goalAmount, label: "Goal" }] : []} />
          </ChartFrame>
          {prop ? (
            <ChartFrame title={`${prop.label}: year-1 cash flow`} desc="Rent → operating income → debt service → net cash. Negative net cash comes from your monthly budget."
              table={{ caption: "Year-1 cash flow", columns: ["Line", "Amount"], rows: [["Gross rent", formatINRCompact(prop.firstYear.rent)], ["Vacancy", formatINRCompact(-prop.firstYear.vacancyLoss)], ["Operating costs", formatINRCompact(-prop.firstYear.operating)], ["Net operating income", formatINRCompact(prop.firstYear.noi)], ["Debt service", formatINRCompact(-prop.firstYear.debtService)], ["Tax", formatINRCompact(-prop.firstYear.tax)], ["Net cash", formatINRCompact(prop.firstYear.netCash)]] }}>
              <Waterfall ariaLabel="Year one rental cash flow" steps={[
                { label: "Gross rent", value: prop.firstYear.rent, kind: "total" },
                { label: "Vacancy", value: -prop.firstYear.vacancyLoss, kind: "delta" },
                { label: "Operating costs", value: -prop.firstYear.operating, kind: "delta" },
                { label: "Debt service", value: -prop.firstYear.debtService, kind: "delta" },
                { label: "Tax", value: -prop.firstYear.tax, kind: "delta" },
                { label: "Net cash", value: prop.firstYear.netCash, kind: "total" },
              ]} />
            </ChartFrame>
          ) : null}
        </Section>
        {r.gridGrowthYield && r.gridReturnRate ? (
          <Section title="What could flip this?" sub={`${prop?.label ?? "Property"} minus financial assets, liquidatable wealth after ${s.goalYears} years. Solid = property ahead; hatched = financial ahead.`}>
            <Heatmap ariaLabel="Price growth vs rental yield" xTitle="Gross yield" yTitle="Price growth" xLabels={r.gridGrowthYield.yields.map((y) => formatPct(y, 1))} yLabels={r.gridGrowthYield.growth.map((g) => formatPct(g, 1))} values={r.gridGrowthYield.diff} format={(v) => (v >= 0 ? "+" : "−") + formatINRCompact(Math.abs(v), 1)} />
            <Heatmap ariaLabel="Financial return vs loan rate" xTitle="Loan rate" yTitle="Financial return" xLabels={r.gridReturnRate.rates.map((y) => formatPct(y, 2))} yLabels={r.gridReturnRate.returns.map((g) => formatPct(g, 1))} values={r.gridReturnRate.diff} format={(v) => (v >= 0 ? "+" : "−") + formatINRCompact(Math.abs(v), 1)} />
            <div className="fdl-stats">
              <Stat label="Break-even price growth" value={r.breakEvenGrowth?.status === "unique" ? formatPct(r.breakEvenGrowth.crossings[0], 1) : "—"} note={r.breakEvenGrowth?.status === "always-negative" ? "financial ahead across −5%…15%" : r.breakEvenGrowth?.status === "always-positive" ? "property ahead across −5%…15%" : `yours ${formatPct(s.priceGrowth, 1)}`} />
              {prop?.npv != null ? <Stat label={`NPV at ${formatPct(s.discountRate)}`} value={<Money v={prop.npv} />} note="property cash flows incl. exit" /> : null}
            </div>
          </Section>
        ) : null}
        <Section title="Range of outcomes" sub="Optional: 1,000 paths with correlated property prices and financial returns, shared by all options.">
          <div className="fdl-btnrow">
            <button type="button" className="fdl-btn fdl-btn--small fdl-btn--primary" onClick={runSim} disabled={sim.status === "running"}>{sim.status === "running" ? "Running…" : sim.data ? "Re-run" : "Run simulation"}</button>
            {sim.status === "running" ? <button type="button" className="fdl-btn fdl-btn--small" onClick={() => ctrl.current?.abort()}>Cancel</button> : null}
          </div>
          {sim.data ? (
            <div className={sim.status === "stale" ? "fdl-stale" : undefined}>
              {sim.status === "stale" ? <p className="fdl-field__hint"><strong>Out of date</strong> — re-run.</p> : null}
              <DataTable spec={{ caption: "Simulated wealth", columns: ["Option", "P10", "P50", "P90", "Goal met", "Paths short of cash"], rows: r.options.filter((o) => o.feasible).map((o) => { const b = sim.data!.byOption[o.id as OptionId]; return [o.label, formatINRCompact(b.wealth.p10), formatINRCompact(b.wealth.p50), formatINRCompact(b.wealth.p90), `${b.goalMet} of ${sim.data!.runs}`, `${b.deficitPaths} of ${sim.data!.runs}`]; }) }} />
              {lev.feasible ? <p>The loan-funded property ended ahead of financial assets in <strong>{sim.data.propertyBeatsFinancial} of {sim.data.runs}</strong> paths.</p> : null}
              <p className="fdl-field__hint">Seed {sim.data.seed}. Rents follow your assumptions; only prices and financial returns are random.</p>
            </div>
          ) : null}
        </Section>
        <Section title="Beyond the numbers">
          <p>Owning a rental is a small business: finding tenants, repairs, legal paperwork, and the risk of a long vacancy or a difficult tenant. Selling takes months and costs money. Financial assets can be sold in days but rise and fall with markets. Weigh effort and illiquidity alongside wealth.</p>
          <Checklist items={["Get actual rents for comparable units, not listing prices.", "Check society charges, property tax and any arrears.", "Confirm the lender's valuation and LTV.", "Plan what you'd do if the goal date arrives in a weak property market."]} />
        </Section>
        <Disclosure summary="Assumptions and method"><AssumptionsTable items={env.assumptions} /></Disclosure>
        <RelatedTools current="property-vs-financial" ids={["buy-rent-wait", "mobility-premium", "multi-goal"]} onNavigate={props.onNavigate} />
        <ToolFooter limitations={env.limitations} />
        <MobileSummaryBar text={`${best.label}: ${formatINRCompact(best.wealth)}`} />
      </>
    );
  }
  return <ToolShell eyebrow="Housing & property" title="Invest in a property or in financial assets?" lede="For a defined goal and the same money, compare a rental property — with leverage, running costs and exit timing — against liquid financial assets." demoBanner={api.isDemo} inputs={inputs} results={results} headless={props.headless} />;
}
