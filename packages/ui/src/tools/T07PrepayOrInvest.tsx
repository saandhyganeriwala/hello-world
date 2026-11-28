import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  runT07, simulateT07, T07_DEMO, formatINRCompact, formatPct, toTodaysRupees,
  type PrepayInput, type SimSummary, Cancelled,
} from "@fdl/finance-engine";
import { MoneyField, NumberField, PercentField, Segmented, SelectField, Check } from "../components/fields";
import { Section, Callout, Disclosure, OptionCards, IssuesList, Warnings, AssumptionsTable, Checklist, Steps, ToolFooter, Stat, Toggle2 } from "../components/layout";
import { ToolShell, DataControls, MobileSummaryBar } from "../components/shell";
import { ChartFrame, LineChart, Legend, DataTable, BarList } from "../charts/charts";
import { Money, pct, months, yr } from "../components/money";
import { useToolState } from "../hooks/useToolState";
import { RelatedTools, type ToolUIProps } from "../registry-ui";

const BLANK: PrepayInput = {
  ...T07_DEMO, outstanding: null as any, annualRate: null as any, remainingMonths: null, currentEmi: null, lumpSum: 0, monthlyExtra: 0,
  liquidCash: null as any, reserveFloor: null as any,
};

type Stress = "rate" | "equity" | "expense" | "discipline";

export default function T07PrepayOrInvest(props: ToolUIProps) {
  const api = useToolState<PrepayInput>("prepay-or-invest", T07_DEMO, BLANK, props.initialInputs as Partial<PrepayInput> | undefined);
  const s = api.state;
  const set = api.set;
  const [stress, setStress] = useState<Set<Stress>>(new Set());
  const [split, setSplit] = useState<number | null>(null);
  const [money, setMoney] = useState<"nominal" | "today">("nominal");

  const effective: PrepayInput = useMemo(() => ({
    ...s,
    customSplit: split,
    rateShock: stress.has("rate") ? { fromMonth: 13, deltaRate: 0.02 } : null,
    equityShock: stress.has("equity") ? { month: 3, drop: 0.3 } : null,
    expenseShock: stress.has("expense") ? { month: 18, amount: Math.max(2_00_000, (s.monthlyExtra || 0) * 6 + 2_00_000) } : null,
    discipline: stress.has("discipline") ? "consume" : s.discipline,
  }), [s, stress, split]);
  const env = useMemo(() => runT07(effective), [effective]);
  const r = env.result;

  // ---- simulation (explicit, cancellable)
  const [sim, setSim] = useState<{ status: "idle" | "running" | "done" | "stale"; progress: number; data?: SimSummary }>({ status: "idle", progress: 0 });
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => { setSim((x) => (x.status === "done" ? { ...x, status: "stale" } : x)); }, [effective]);
  const runSim = async () => {
    ctrl.current?.abort();
    const c = new AbortController(); ctrl.current = c;
    setSim((x) => ({ ...x, status: "running", progress: 0 }));
    try {
      const data = await simulateT07(effective, { runs: 1000, seed: 20261128, signal: c.signal, onProgress: (d, t) => setSim((x) => ({ ...x, progress: d / t })) });
      setSim({ status: "done", progress: 1, data });
    } catch (e) { if (e instanceof Cancelled) setSim((x) => ({ ...x, status: x.data ? "stale" : "idle" })); else throw e; }
  };
  useEffect(() => () => ctrl.current?.abort(), []);

  const H = Math.round((s.horizonYears || 1) * 12);
  const nw = (v: number, m = H) => (money === "today" ? toTodaysRupees(v, s.inflation ?? 0, m) : v);
  const toggleStress = (k: Stress) => setStress((prev) => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n; });

  const inputs = (
    <>
      <Steps steps={["Your loan", "Your money", "Assumptions"]}>
        {(step, nav) => (
          <>
            {step === 0 && (
              <>
                <MoneyField label="Outstanding principal" hint="Today's balance from your loan statement, not the original loan." value={s.outstanding} onChange={(v) => set({ outstanding: v as number })} />
                <div className="fdl-grid-2">
                  <PercentField label="Interest rate" value={s.annualRate} min={0} max={0.36} onChange={(v) => set({ annualRate: v as number })} />
                  <NumberField label="Remaining tenure" suffix="months" value={s.remainingMonths} min={1} max={480} onChange={(v) => set({ remainingMonths: v == null ? null : Math.round(v) })} hint="Or leave blank and enter EMI" />
                </div>
                <MoneyField label="Current EMI (optional)" hint="If entered with tenure, we reconcile the two." value={s.currentEmi} onChange={(v) => set({ currentEmi: v })} placeholder="from statement" />
                <Segmented legend="Rate type" value={s.rateType} onChange={(v) => set({ rateType: v })} options={[{ value: "floating", label: "Floating" }, { value: "fixed", label: "Fixed" }, { value: "hybrid", label: "Hybrid" }]} />
                <SelectField label="When rates change, your lender…" value={s.resetMode} onChange={(v) => set({ resetMode: v })}
                  options={[{ value: "tenure", label: "keeps EMI, changes tenure" }, { value: "emi", label: "keeps tenure, changes EMI" }]} />
                <SelectField label="Prepayment charge" value={s.feeBasis} onChange={(v) => set({ feeBasis: v, prepaymentFeeRate: v === "rbi-floating-individual" ? 0 : s.prepaymentFeeRate })}
                  options={[{ value: "rbi-floating-individual", label: "None — floating-rate loan to an individual, non-business" }, { value: "confirmed", label: "I've confirmed my lender's charge" }, { value: "unknown", label: "Not sure" }]}
                  hint={s.feeBasis === "rbi-floating-individual" ? "RBI directions bar prepayment charges on such loans. Fixed/hybrid and business loans may differ — check your sanction letter." : "Enter the charge as a % of the amount prepaid."} />
                {s.feeBasis !== "rbi-floating-individual" && <PercentField label="Charge (% of amount prepaid)" value={s.prepaymentFeeRate} min={0} max={0.1} onChange={(v) => set({ prepaymentFeeRate: v ?? 0 })} />}
                {nav}
              </>
            )}
            {step === 1 && (
              <>
                <MoneyField label="Lump sum available" value={s.lumpSum} onChange={(v) => set({ lumpSum: v ?? 0 })} />
                <MoneyField label="Plus, every month" hint="A recurring amount you could prepay or invest. Enter 0 if none." value={s.monthlyExtra} onChange={(v) => set({ monthlyExtra: v ?? 0 })} />
                <div className="fdl-grid-2">
                  <MoneyField label="All liquid savings today" hint="Including the lump sum" value={s.liquidCash} onChange={(v) => set({ liquidCash: v as number })} />
                  <MoneyField label="Emergency reserve to keep" value={s.reserveFloor} onChange={(v) => set({ reserveFloor: v as number })} />
                </div>
                <Segmented legend="After a prepayment, ask the lender to…" value={s.prepayMode} onChange={(v) => set({ prepayMode: v })}
                  options={[{ value: "reduce-tenure", label: "Cut tenure" }, { value: "reduce-emi", label: "Cut EMI" }]} />
                <Segmented legend="Money freed up later (lower EMI, loan closed early)" value={s.discipline} onChange={(v) => set({ discipline: v })}
                  options={[{ value: "reinvest", label: "I'd invest it" }, { value: "consume", label: "I'd likely spend it" }]} />
                {nav}
              </>
            )}
            {step === 2 && (
              <>
                <div className="fdl-grid-2">
                  <PercentField label="Investment return" hint="Annual, compound. Illustrative, not a forecast." value={s.investReturn.annual} min={-0.5} max={0.3} onChange={(v) => set({ investReturn: { ...s.investReturn, annual: v as number } })} />
                  <NumberField label="Horizon" suffix="years" value={s.horizonYears} min={1} max={40} onChange={(v) => set({ horizonYears: v as number })} />
                </div>
                <Check label="That return is already after tax" checked={s.returnIsAfterTax} onChange={(v) => set({ returnIsAfterTax: v })} />
                <div className="fdl-grid-2">
                  {!s.returnIsAfterTax && <PercentField label="Tax on gains at exit" hint="Flat, illustrative" value={s.gainsTaxRate} min={0} max={0.5} onChange={(v) => set({ gainsTaxRate: v ?? 0 })} />}
                  <PercentField label="Annual fees" value={s.annualFee} min={0} max={0.05} onChange={(v) => set({ annualFee: v ?? 0 })} />
                </div>
                <PercentField label="Volatility (for simulation)" hint="Annual standard deviation of returns. 0 = no randomness." value={s.investReturn.volatility} min={0} max={0.6} onChange={(v) => set({ investReturn: { ...s.investReturn, volatility: v ?? 0 } })} />
                <Disclosure summary="Tax benefit on loan interest">
                  <p className="fdl-field__hint">Only if you actually claim it. No benefit for a self-occupied home under the new regime. Use the tax-regime tool for your exact figure.</p>
                  <div className="fdl-grid-2">
                    <PercentField label="Marginal tax rate" value={s.taxMarginalRate} min={0} max={0.43} onChange={(v) => set({ taxMarginalRate: v ?? 0 })} />
                    <MoneyField label="Deductible interest cap / yr" value={s.interestDeductionCap} onChange={(v) => set({ interestDeductionCap: v ?? 0 })} />
                  </div>
                </Disclosure>
                <Disclosure summary="More assumptions">
                  <PercentField label="Inflation (for today's rupees)" value={s.inflation} min={0} max={0.2} onChange={(v) => set({ inflation: v ?? 0 })} />
                  <PercentField label="Cost of emergency borrowing" hint="Applied only if an option runs out of cash." value={s.emergencyCreditRate} min={0} max={0.5} onChange={(v) => set({ emergencyCreditRate: v ?? 0 })} />
                </Disclosure>
                {nav}
              </>
            )}
          </>
        )}
      </Steps>
      <DataControls toolId="prepay-or-invest" api={api} assumptions={env.assumptions} limitations={env.limitations} summary={summaryText()} />
    </>
  );

  function summaryText(): string {
    if (!r) return "Enter your loan details to compare prepaying with investing.";
    const w = r.strategies.find((x) => x.id === r.wealthiest)!;
    const l = r.strategies.find((x) => x.id === r.mostLiquid)!;
    return `Over ${s.horizonYears} years, "${w.label}" ends with the highest net worth (${formatINRCompact(w.netWorth)}) under these assumptions. "${l.label}" keeps the most cash accessible.`;
  }

  let results: React.ReactNode;
  if (!r) {
    results = <IssuesList issues={env.issues} />;
  } else {
    const by = (id: string) => r.strategies.find((x) => x.id === id)!;
    const inv = by("invest"), pre = by("prepay"), mid = by("p50");
    const wealth = by(r.wealthiest), liquid = by(r.mostLiquid);
    const gap = Math.abs(inv.netWorth - pre.netWorth);
    const be = r.breakEvenReturn;
    const beText = be.status === "unique"
      ? `Investing has to earn more than ${formatPct(be.crossings[0], 1)} a year (before the fees${s.returnIsAfterTax ? "" : " and gains tax"} you entered) to beat prepaying all of it over ${s.horizonYears} years.`
      : be.status === "always-positive" ? "Investing came out ahead at every return we tested (−5% to 25%)."
      : be.status === "always-negative" ? "Prepaying came out ahead at every return we tested (−5% to 25%)."
      : be.status === "multiple" ? `The answer flips more than once between −5% and 25% (at ${be.crossings.map((c) => formatPct(c, 1)).join(", ")}).` : "No single break-even return within −5% to 25%.";
    const cards = [inv, mid, pre, ...(split != null ? r.strategies.filter((x) => x.id === "custom") : [])];
    const reserveTight = r.lumpExceedsReserve || r.strategies.some((x) => x.shortfall > 0);
    results = (
      <>
        <section className="fdl-summary" aria-label="Summary">
          <p className="fdl-eyebrow">Under your assumptions{stress.size ? " · stress test on" : ""}</p>
          <div className="fdl-split">
            <div>
              <h3 className="fdl-section__sub" style={{ fontWeight: 600, color: "var(--fdl-text)" }}>Which builds more wealth?</h3>
              <p className="fdl-summary__lead"><strong>{wealth.label}</strong> ends about <Money v={gap} /> {inv.netWorth >= pre.netWorth ? "ahead of prepaying" : "ahead of investing"} after {s.horizonYears} years{gap < 0.02 * Math.max(Math.abs(inv.netWorth), Math.abs(pre.netWorth), 1) ? " — close enough that small changes in assumptions could flip it" : ""}.</p>
            </div>
            <div>
              <h3 className="fdl-section__sub" style={{ fontWeight: 600, color: "var(--fdl-text)" }}>Which protects cash?</h3>
              <p className="fdl-summary__lead"><strong>{liquid.label}</strong> keeps the most accessible money; its lowest point is <Money v={liquid.minLiquid} /> (on top of your reserve).</p>
            </div>
          </div>
          <p className="fdl-summary__body">{beText} Prepaying gives a known interest saving at today's rate{s.rateType !== "fixed" ? " (which can change on reset)" : ""}; investing gives a variable outcome. Neither is guaranteed to be better.</p>
        </section>

        {reserveTight ? <Callout title="None of the all-in options is fully robust">{r.lumpExceedsReserve ? `Only ${formatINRCompact(r.deployable)} can be used while keeping your ${formatINRCompact(s.reserveFloor)} reserve.` : "At least one option runs out of liquid funds in this scenario."}</Callout> : null}
        <Warnings warnings={env.warnings.filter((w) => !w.startsWith("Only "))} />

        <Section title="Compare the options" sub={`Same ${formatINRCompact(r.deployable)} today and the same ${formatINRCompact(r.budget)} monthly budget (EMI ${formatINRCompact(r.emi)}${s.monthlyExtra ? ` + ${formatINRCompact(s.monthlyExtra)}` : ""}) in every option.`}>
          <div style={{ display: "flex", justifyContent: "flex-end" }}><Toggle2 label="Show amounts in" value={money} onChange={setMoney} options={[["nominal", "Future ₹"], ["today", "Today's ₹"]]} /></div>
          <OptionCards cards={cards.map((c) => ({
            id: c.id, title: c.label, big: <Money v={nw(c.netWorth)} />, bigLabel: `Net worth after ${s.horizonYears} yrs${money === "today" ? " (today's ₹)" : ""}`,
            highlight: c.id === r.wealthiest,
            tags: [...(c.id === r.wealthiest ? ["Most wealth"] : []), ...(c.id === r.mostLiquid ? ["Most liquid"] : []), ...(c.shortfall > 0 ? ["Runs short"] : [])],
            rows: [
              { label: "Debt-free", value: months(c.debtFreeMonth) },
              { label: "Interest paid", value: <Money v={c.interestPaid} /> },
              { label: "Lowest liquid funds", value: <Money v={c.minLiquid} /> },
              ...(c.feesPaid ? [{ label: "Prepayment charges", value: <Money v={c.feesPaid} /> }] : []),
              ...(c.taxSaved ? [{ label: "Tax saved on interest", value: <Money v={c.taxSaved} /> }] : []),
              ...(c.consumed ? [{ label: "Spent (not wealth)", value: <Money v={c.consumed} /> }] : []),
            ],
          }))} />
          <div className="fdl-field">
            <label className="fdl-field__label" htmlFor="t07-split"><span>Try your own split</span><span className="fdl-field__unit">{split == null ? "off" : `${Math.round(split * 100)}% prepay · ${100 - Math.round(split * 100)}% invest`}</span></label>
            <input id="t07-split" type="range" className="fdl-range" min={0} max={100} step={5} value={split == null ? 50 : Math.round(split * 100)}
              aria-valuetext={split == null ? "not set" : `${Math.round(split * 100)} percent prepay`} onChange={(e) => setSplit(Number(e.target.value) / 100)} />
            {split != null ? <button type="button" className="fdl-btn fdl-btn--ghost fdl-btn--small" onClick={() => setSplit(null)}>Remove my split</button> : <p className="fdl-field__hint">Move the slider to add a card for any split between 0% and 100%.</p>}
          </div>
        </Section>

        <Section title="Stress test" sub="Toggle one or more. Results above and below update.">
          <div className="fdl-btnrow" role="group" aria-label="Stress scenarios">
            {([["rate", "Rate +2 points from year 2"], ["equity", "Investments fall 30% early"], ["expense", "Large expense in year 2"], ["discipline", "Stop investing freed-up cash"]] as [Stress, string][]).map(([k, l]) => (
              <button key={k} type="button" className="fdl-btn fdl-btn--small" aria-pressed={stress.has(k)} onClick={() => toggleStress(k)}>{l}</button>
            ))}
          </div>
        </Section>

        <Section title="How it plays out">
          <ChartFrame title="Net worth over time" desc="Investments after tax at exit, minus the loan still owed. The property's value is the same in every option, so it is left out."
            legend={<Legend items={[{ label: inv.label, style: "solid", k: 0 }, { label: mid.label, style: "dash", k: 1 }, { label: pre.label, style: "dot", k: 2 }]} />}
            table={{ caption: "Net worth by year", columns: ["Year", inv.label, mid.label, pre.label], rows: inv.series.map((p, k) => [yr(p.month), formatINRCompact(nw(p.netWorth, p.month)), formatINRCompact(nw(mid.series[k].netWorth, p.month)), formatINRCompact(nw(pre.series[k].netWorth, p.month))]) }}>
            <LineChart ariaLabel="Net worth over time for three options" xFormat={(m) => `Y${Math.round(m / 12)}`}
              series={[inv, mid, pre].map((x) => ({ id: x.id, label: x.label, points: x.series.map((p) => ({ x: p.month, y: nw(p.netWorth, p.month) })) }))}
              markers={pre.debtFreeMonth && pre.debtFreeMonth < H ? [{ x: Math.ceil(pre.debtFreeMonth / 12) * 12, label: "Prepay: debt-free" }] : []} />
          </ChartFrame>
          <ChartFrame title="Loan still owed" table={{ caption: "Outstanding loan by year", columns: ["Year", inv.label, mid.label, pre.label], rows: inv.series.map((p, k) => [yr(p.month), formatINRCompact(p.outstanding), formatINRCompact(mid.series[k].outstanding), formatINRCompact(pre.series[k].outstanding)]) }}
            legend={<Legend items={[{ label: inv.label, style: "solid", k: 0 }, { label: mid.label, style: "dash", k: 1 }, { label: pre.label, style: "dot", k: 2 }]} />}>
            <LineChart ariaLabel="Outstanding loan over time" height={200} xFormat={(m) => `Y${Math.round(m / 12)}`}
              series={[inv, mid, pre].map((x) => ({ id: x.id, label: x.label, points: x.series.map((p) => ({ x: p.month, y: p.outstanding })) }))} />
          </ChartFrame>
        </Section>

        <Section title="What could flip this?">
          <div className="fdl-stats">
            <Stat label="Break-even investment return" value={be.status === "unique" ? formatPct(be.crossings[0], 1) : "—"} note={be.status === "unique" ? "per year, before your fees" : beText} />
            <Stat label="Approx. after-tax loan cost" value={formatPct(r.effectiveLoanCost, 2)} note="today's rate, capped tax benefit" />
            <Stat label="Your assumed return" value={formatPct(s.investReturn.annual, 1)} note={`${s.returnIsAfterTax ? "after tax" : "before tax"}, before fees`} />
          </div>
          <BarList ariaLabel="Net worth difference versus prepaying all" format={(v) => (v >= 0 ? "+" : "") + formatINRCompact(v, 1)}
            rows={r.strategies.filter((x) => x.id !== "prepay").map((x) => ({ label: x.label, value: nw(x.netWorth - pre.netWorth) }))} highlight={wealth.label} />
          <p className="fdl-field__hint">Bars show each option's net worth minus "Prepay it all". Hatched = behind.</p>
        </Section>

        <Section title="Range of outcomes" sub="Optional. Replays 1,000 return paths (same paths for every option) using your return and volatility. These are model outcomes, not probabilities of real-world events.">
          <div className="fdl-btnrow">
            <button type="button" className="fdl-btn fdl-btn--small fdl-btn--primary" onClick={runSim} disabled={sim.status === "running" || !(s.investReturn.volatility > 0)}>{sim.status === "running" ? "Running…" : sim.data ? "Re-run simulation" : "Run simulation"}</button>
            {sim.status === "running" ? <button type="button" className="fdl-btn fdl-btn--small" onClick={() => ctrl.current?.abort()}>Cancel</button> : null}
          </div>
          {!(s.investReturn.volatility > 0) ? <p className="fdl-field__hint">Set volatility above 0% to simulate.</p> : null}
          {sim.status === "running" ? <div className="fdl-progressbar" role="progressbar" aria-valuenow={Math.round(sim.progress * 100)} aria-valuemin={0} aria-valuemax={100}><div className="fdl-meter"><div style={{ width: `${sim.progress * 100}%` }} /></div>{Math.round(sim.progress * 100)}%</div> : null}
          {sim.data ? (
            <div className={sim.status === "stale" ? "fdl-stale" : undefined}>
              {sim.status === "stale" ? <p className="fdl-field__hint"><strong>Out of date:</strong> inputs changed since this run. Re-run to refresh.</p> : null}
              <p>Investing all of it ended ahead of prepaying all of it in <strong>{sim.data.investBeatsPrepay} of {sim.data.runs}</strong> simulated paths.</p>
              <DataTable spec={{ caption: "Simulated net worth (P10 / P50 / P90)", columns: ["Option", "P10", "P50 (median)", "P90", "Paths short of cash"], rows: r.strategies.map((x) => { const b = sim.data!.byStrategy[x.id]; return b ? [x.label, formatINRCompact(nw(b.netWorth.p10)), formatINRCompact(nw(b.netWorth.p50)), formatINRCompact(nw(b.netWorth.p90)), `${b.shortfallPaths} of ${sim.data!.runs}`] : [x.label, "—", "—", "—", "—"]; }) }} />
              <p className="fdl-field__hint">Seed {sim.data.seed}; {sim.data.runs} paths; monthly log-normal returns, median {formatPct(s.investReturn.annual)} a year, volatility {formatPct(s.investReturn.volatility, 0)}. P10/P90: 10% of paths ended below/above. {sim.data.convergence > 0.02 ? "Results still move noticeably between halves of the sample." : ""}</p>
            </div>
          ) : null}
        </Section>

        <Section title="Interest, tax and fees">
          <DataTable spec={{ caption: "Totals by option", columns: ["Option", "Interest paid", "Charges", "Tax saved", "Debt-free", "Loan left", "Invested value"], rows: r.strategies.map((x) => [x.label, formatINRCompact(x.interestPaid), formatINRCompact(x.feesPaid), formatINRCompact(x.taxSaved), months(x.debtFreeMonth), formatINRCompact(x.outstanding), formatINRCompact(nw(x.investments))]) }} />
          <Disclosure summary="Year-by-year cash flow (invest vs prepay)">
            <DataTable spec={{ caption: "Annual flows", columns: ["Year", "Invest: to loan", "Invest: invested", "Prepay: to loan", "Prepay: invested"], rows: inv.series.map((p, k) => [yr(p.month), formatINRCompact(p.cashflowToLoan), formatINRCompact(p.invested), formatINRCompact(pre.series[k].cashflowToLoan), formatINRCompact(pre.series[k].invested)]) }} />
            <p className="fdl-field__hint">Shows the final month of each year. Full calculation order: investment growth → interest and EMI → prepayment and charge → remaining budget invested.</p>
          </Disclosure>
        </Section>

        <Section title="Before you act">
          <Checklist items={[
            "Keep your emergency reserve separate before prepaying anything.",
            "Get the exact prepayment charge, if any, in writing from your lender.",
            "Ask whether a prepayment reduces tenure or EMI by default, and request the one you want.",
            "Check whether you actually claim interest deductions in your chosen tax regime.",
            "Consider whether you would really invest the freed-up EMI every month.",
          ]} />
        </Section>

        <Disclosure summary="Assumptions and method"><AssumptionsTable items={env.assumptions} /></Disclosure>
        <RelatedTools current="prepay-or-invest" ids={["tax-regime-home-loan", "emergency-fund", "down-payment"]} onNavigate={props.onNavigate} />
        <ToolFooter limitations={env.limitations} />
        <MobileSummaryBar text={`${wealth.label}: ${formatINRCompact(nw(wealth.netWorth))}`} />
      </>
    );
  }

  return <ToolShell eyebrow="Housing & property" title="Prepay my loan or invest the money?" lede="Compare paying down your home loan with investing the same money — for wealth, for cash safety, and under stress." demoBanner={api.isDemo} inputs={inputs} results={results} headless={props.headless} />;
}
