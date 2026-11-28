import React, { useEffect, useMemo, useState } from "react";
import { runT02, T02_DEMO, formatINRCompact, formatPct, type DPInput, type Candidate, type Obligation } from "@fdl/finance-engine";
import { MoneyField, NumberField, PercentField, Segmented, Check } from "../components/fields";
import { Section, Callout, Disclosure, OptionCards, IssuesList, Warnings, AssumptionsTable, Checklist, Steps, ToolFooter, Stat } from "../components/layout";
import { ToolShell, DataControls, MobileSummaryBar } from "../components/shell";
import { ChartFrame, LineChart, Legend, DataTable, Scatter, Heatmap } from "../charts/charts";
import { Money } from "../components/money";
import { useToolState, takeHandoff } from "../hooks/useToolState";
import { RelatedTools, type ToolUIProps } from "../registry-ui";

const BLANK: DPInput = { ...T02_DEMO, price: null as any, liquidSavings: null as any, takeHome: null as any, essentialSpend: null as any, closingCosts: null as any };
type Handoff = { price: number; liquidSavings: number; takeHome: number; essentialSpend: number; otherEmis: number; loanRate: number; loanYears: number };

export default function T02DownPayment(props: ToolUIProps) {
  const api = useToolState<DPInput>("down-payment", T02_DEMO, BLANK, props.initialInputs as Partial<DPInput> | undefined);
  const s = api.state, set = api.set;
  const [offer, setOffer] = useState<Handoff | null>(null);
  useEffect(() => { const h = takeHandoff<Handoff>("down-payment"); if (h) setOffer(h); }, []);
  const env = useMemo(() => runT02(s), [s]);
  const r = env.result;
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => setPick(null), [s]);

  const inputs = (
    <>
      {offer ? (
        <Callout title="Use your numbers from 'Buy, rent or wait?'" quiet>
          <p>Price {formatINRCompact(offer.price)}, savings {formatINRCompact(offer.liquidSavings)}, income {formatINRCompact(offer.takeHome)}/mo.</p>
          <div className="fdl-btnrow" style={{ marginTop: 8 }}>
            <button type="button" className="fdl-btn fdl-btn--small fdl-btn--primary" onClick={() => { set({ price: offer.price, liquidSavings: offer.liquidSavings, takeHome: offer.takeHome, essentialSpend: offer.essentialSpend, otherEmis: offer.otherEmis, loanRate: offer.loanRate, loanYears: offer.loanYears }); setOffer(null); }}>Use them</button>
            <button type="button" className="fdl-btn fdl-btn--small" onClick={() => setOffer(null)}>No thanks</button>
          </div>
        </Callout>
      ) : null}
      <Steps steps={["Property & loan", "Your money", "Safety & preference"]}>
        {(step, nav) => (<>
          {step === 0 && (<>
            <MoneyField label="Property price" value={s.price} onChange={(v) => set({ price: v as number })} />
            <MoneyField label="Lender's valuation (if different)" value={s.lenderValuation} onChange={(v) => set({ lenderValuation: v })} placeholder="same as price" hint="LTV is applied to this, not to stamp duty or registration." />
            <div className="fdl-grid-2">
              <PercentField label="Loan rate quote" value={s.loanRate} min={0} max={0.25} onChange={(v) => set({ loanRate: v as number })} />
              <NumberField label="Tenure" suffix="years" value={s.loanYears} min={1} max={30} onChange={(v) => set({ loanYears: v as number })} />
            </div>
            <div className="fdl-grid-2">
              <MoneyField label="Closing costs (cash)" hint="Stamp duty, registration, legal" value={s.closingCosts} onChange={(v) => set({ closingCosts: v as number })} />
              <PercentField label="Processing fee" hint="% of loan" value={s.processingFeeRate} min={0} max={0.03} onChange={(v) => set({ processingFeeRate: v ?? 0 })} />
            </div>
            <Disclosure summary="Rate tiers and lender limits">
              <PercentField label="Lender's maximum LTV (optional)" value={s.lenderMaxLtv} min={0} max={0.9} onChange={(v) => set({ lenderMaxLtv: v })} />
              <p className="fdl-field__hint">If your lender quotes lower rates for lower LTV, add tiers (rate applies up to that LTV).</p>
              {s.rateTiers.map((t, k) => (
                <div key={k} className="fdl-grid-2">
                  <PercentField label={`Tier ${k + 1}: LTV up to`} value={t.maxLtv} min={0} max={1} onChange={(v) => set({ rateTiers: s.rateTiers.map((x, j) => (j === k ? { ...x, maxLtv: v ?? 0 } : x)) })} />
                  <PercentField label="Rate" value={t.rate} min={0} max={0.25} onChange={(v) => set({ rateTiers: s.rateTiers.map((x, j) => (j === k ? { ...x, rate: v ?? 0 } : x)) })} />
                </div>
              ))}
              <div className="fdl-btnrow">
                <button type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ rateTiers: [...s.rateTiers, { maxLtv: 0.75, rate: s.loanRate }] })}>+ Add tier</button>
                {s.rateTiers.length ? <button type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ rateTiers: s.rateTiers.slice(0, -1) })}>Remove last</button> : null}
              </div>
            </Disclosure>
            {nav}
          </>)}
          {step === 1 && (<>
            <MoneyField label="Liquid savings" hint="Cash, FDs, funds you can access within weeks. Not PF/PPF or locked money." value={s.liquidSavings} onChange={(v) => set({ liquidSavings: v as number })} />
            <MoneyField label="Of which already set aside for other goals" value={s.earmarked} onChange={(v) => set({ earmarked: v ?? 0 })} />
            <div className="fdl-grid-2">
              <MoneyField label="Take-home income / month" value={s.takeHome} onChange={(v) => set({ takeHome: v as number })} />
              <MoneyField label="Essential spending / month" value={s.essentialSpend} onChange={(v) => set({ essentialSpend: v as number })} />
            </div>
            <MoneyField label="Other EMIs / month" value={s.otherEmis} onChange={(v) => set({ otherEmis: v ?? 0 })} />
            <Disclosure summary="Co-borrower or family gift">
              <MoneyField label="Co-borrower contribution" value={s.coBorrowerContribution} onChange={(v) => set({ coBorrowerContribution: v ?? 0 })} />
              <MoneyField label="Gift from family" value={s.gift} onChange={(v) => set({ gift: v ?? 0 })} />
              <Check label="The gift is certain (not conditional)" checked={s.giftCertain} onChange={(v) => set({ giftCertain: v })} />
            </Disclosure>
            <fieldset className="fdl-fieldset">
              <legend>Big payments due in the next few years</legend>
              {s.obligations.map((o) => (
                <div key={o.id} className="fdl-item">
                  <div className="fdl-grid-2">
                    <MoneyField label={o.label} value={o.amount} onChange={(v) => set({ obligations: s.obligations.map((x) => (x.id === o.id ? { ...x, amount: v ?? 0 } : x)) })} />
                    <NumberField label="Due in" suffix="months" value={o.month} min={1} max={120} onChange={(v) => set({ obligations: s.obligations.map((x) => (x.id === o.id ? { ...x, month: Math.max(1, Math.round(v ?? 1)) } : x)) })} />
                  </div>
                  <button type="button" className="fdl-btn fdl-btn--ghost fdl-btn--small" onClick={() => set({ obligations: s.obligations.filter((x) => x.id !== o.id) })}>Remove</button>
                </div>
              ))}
              <div className="fdl-btnrow">
                {["Wedding", "Car", "Education fee", "Other"].map((l) => <button key={l} type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ obligations: [...s.obligations, { id: `${l}-${Date.now().toString(36)}`, label: l, amount: 5_00_000, month: 18 } as Obligation] })}>+ {l}</button>)}
              </div>
            </fieldset>
            {nav}
          </>)}
          {step === 2 && (<>
            <NumberField label="Emergency reserve" suffix="months" hint="Months of essentials + EMIs to keep accessible" value={s.emergencyMonths} min={0} max={36} onChange={(v) => set({ emergencyMonths: v ?? 0 })} />
            <div className="fdl-grid-2">
              <MoneyField label="Max comfortable EMI (optional)" value={s.maxComfortableEmi} onChange={(v) => set({ maxComfortableEmi: v })} placeholder="no limit" />
              <MoneyField label="Minimum cash after closing (optional)" value={s.minCashAfterClosing} onChange={(v) => set({ minCashAfterClosing: v })} placeholder="none" />
            </div>
            <Segmented legend="Your preference" value={s.preference} onChange={(v) => set({ preference: v })} options={[{ value: "preserve-cash", label: "Preserve cash" }, { value: "balanced", label: "Balanced" }, { value: "reduce-debt", label: "Reduce debt" }]} />
            <div className="fdl-grid-2">
              <PercentField label="Return on money above reserve" hint="After tax and fees. Illustrative." value={s.investReturn} min={-0.5} max={0.3} onChange={(v) => set({ investReturn: v as number })} />
              <PercentField label="Return on reserve" hint="After tax" value={s.cashReturn} min={0} max={0.15} onChange={(v) => set({ cashReturn: v ?? 0 })} />
            </div>
            <NumberField label="Compare over" suffix="years" value={s.horizonYears} min={1} max={30} onChange={(v) => set({ horizonYears: v as number })} />
            <MoneyField label="A down payment you're considering (optional)" value={s.userProposal} onChange={(v) => set({ userProposal: v })} placeholder="e.g. 30L" />
            <Check label="Prepay surplus cash above my reserve once a year" checked={s.prepayExcess} onChange={(v) => set({ prepayExcess: v })} />
            <Disclosure summary="Tax benefit on interest">
              <PercentField label="Marginal rate on deductible interest" hint="0 if not claimed (e.g. new regime, self-occupied)" value={s.taxSavingRate} min={0} max={0.43} onChange={(v) => set({ taxSavingRate: v ?? 0 })} />
              <MoneyField label="Annual interest cap" value={s.interestCap} onChange={(v) => set({ interestCap: v ?? 0 })} />
            </Disclosure>
            {nav}
          </>)}
        </>)}
      </Steps>
      <DataControls toolId="down-payment" api={api} assumptions={env.assumptions} limitations={env.limitations} summary={summary()} />
    </>
  );

  function summary() {
    if (!r) return "Enter your property and savings to find a down-payment range.";
    if (r.shortfall > 0) return `No feasible down payment: you need at least ${formatINRCompact(r.minEquity)} and have ${formatINRCompact(r.available)}.`;
    return r.band.length ? `A robust down-payment range is ${r.band.map((b) => `${formatINRCompact(b.from)}–${formatINRCompact(b.to)}`).join(" and ")} under these assumptions.` : "No down payment is robust under the adverse case; feasible options are shown.";
  }

  let results: React.ReactNode;
  if (!r) results = <IssuesList issues={env.issues} />;
  else if (r.shortfall > 0) {
    results = (
      <>
        <section className="fdl-summary"><p className="fdl-summary__lead">No feasible down payment yet.</p><p className="fdl-summary__body">The lender can finance at most {formatINRCompact(r.candidates[0] ? s.price - r.minDownPayment : 0)}, so you need {formatINRCompact(r.minDownPayment)} down plus about {formatINRCompact(r.minEquity - r.minDownPayment)} of closing costs and fees — {formatINRCompact(r.minEquity)} in all. You have {formatINRCompact(r.available)}.</p></section>
        <Callout title="Smallest changes that would make it feasible">
          <ul>
            <li>Add <strong><Money v={r.shortfall} /></strong> (savings, a confirmed gift or a co-borrower).</li>
            {r.priceForFeasibility ? <li>Or a property around <strong><Money v={r.priceForFeasibility} /></strong> (closing costs scaled with price).</li> : null}
            {s.takeHome - s.essentialSpend - s.otherEmis > 0 ? <li>Or save for about <strong>{Math.ceil(r.shortfall / (s.takeHome - s.essentialSpend - s.otherEmis))} months</strong> at your current surplus (before price changes).</li> : null}
            <li>Ask whether you'd accept a cheaper home or a delay — the "Buy, rent or wait?" tool compares those paths.</li>
          </ul>
        </Callout>
        <ToolFooter limitations={env.limitations} />
      </>
    );
  } else {
    const feasible = r.candidates.filter((c) => c.feasible);
    const sel: Candidate = pick != null ? feasible[Math.min(pick, feasible.length - 1)] : (r.recommended ?? feasible[0]);
    const selIdx = feasible.indexOf(sel);
    const P = r.picks;
    const prefKey = s.preference === "preserve-cash" ? "p" : s.preference === "reduce-debt" ? "r" : "b";
    const card = (c: Candidate | null, title: string, id: string) => c ? ({
      id, title, highlight: id === prefKey, tags: [...(id === prefKey ? ["Your preference"] : []), ...(c.robust ? ["Robust"] : ["Not robust"])],
      big: <Money v={c.downPayment} />, bigLabel: `Down payment · ${formatPct(c.pctOfPrice, 0)} of price`,
      rows: [
        { label: "EMI", value: <Money v={c.emi} /> },
        { label: "Cash left after closing", value: <Money v={c.cashAfterClosing} /> },
        { label: "Buffer", value: `${c.bufferMonths.toFixed(1)} months` },
        { label: `Outcome after ${s.horizonYears} yrs`, value: <Money v={c.netWorth} /> },
        { label: "Worst point under stress", value: <Money v={c.stressMinAccessible} /> },
      ],
    }) : null;
    const cards = [card(P.preserve, "Preserve cash", "p"), card(P.balanced, "Balanced", "b"), card(P.reduce, "Reduce debt", "r")].filter(Boolean) as any[];
    const be = r.breakEvenReturn;
    results = (
      <>
        <section className="fdl-summary" aria-label="Summary">
          <p className="fdl-eyebrow">Under your assumptions</p>
          <p className="fdl-summary__lead">{r.band.length ? <>A down payment between <strong>{r.band.map((b) => `${formatINRCompact(b.from)} and ${formatINRCompact(b.to)}`).join(", or ")}</strong> keeps your {s.emergencyMonths}-month reserve and survives a rate rise plus six months without income.</> : <>No down payment is fully robust here — every feasible option either dips below your reserve or runs short in the adverse case.</>}</p>
          <p className="fdl-summary__body">Minimum you must put in: {formatINRCompact(r.minDownPayment)} down + closing costs and fees = {formatINRCompact(r.minEquity)}. You have {formatINRCompact(r.available)} available. {be && be.status === "unique" ? `Paying more down beats keeping cash only if your after-tax return on retained money is below ${formatPct(be.crossings[0], 1)} a year.` : ""}</p>
        </section>
        <Warnings warnings={env.warnings} />
        <Section title="Three ways to set it" sub="Picked from the robust range (or from feasible options if none are robust).">
          <OptionCards cards={cards} />
        </Section>
        <Section title="Explore any down payment">
          <div className="fdl-field">
            <label className="fdl-field__label" htmlFor="t02-dp"><span>Down payment</span><span className="fdl-field__unit">{formatINRCompact(sel.downPayment)} · {formatPct(sel.pctOfPrice, 0)}</span></label>
            <input id="t02-dp" type="range" className="fdl-range" min={0} max={feasible.length - 1} step={1} value={Math.max(0, selIdx)} onChange={(e) => setPick(Number(e.target.value))} aria-valuetext={`${formatINRCompact(sel.downPayment)}, ${sel.robust ? "robust" : "not robust"}`} />
            <p className="fdl-field__hint" aria-live="polite">{sel.robust ? "Inside the robust range." : `Outside the robust range${sel.reserveBreachMonths ? `: below your reserve for ${sel.reserveBreachMonths} months` : ""}${sel.obligationShortfall ? `; misses ${formatINRCompact(sel.obligationShortfall)} of planned payments` : ""}${sel.stressShortfall ? `; runs ${formatINRCompact(sel.stressShortfall)} short under stress` : ""}.`}</p>
          </div>
          <div className="fdl-stats">
            <Stat label="Loan / LTV" value={<Money v={sel.loan} />} note={`${formatPct(sel.ltv, 1)} of lender value at ${formatPct(sel.rate, 2)}`} />
            <Stat label="EMI" value={<Money v={sel.emi} />} note={`${formatPct(sel.emi / Math.max(1, s.takeHome), 0)} of take-home`} />
            <Stat label="Cash after closing" value={<Money v={sel.cashAfterClosing} />} note={`reserve target ${formatINRCompact(sel.reserveTarget)}`} />
            <Stat label="Monthly surplus" value={<Money v={sel.monthlySurplus} />} note="after essentials and EMIs" />
            <Stat label="Interest over horizon" value={<Money v={sel.interestPaid} />} />
            <Stat label="Outcome after horizon" value={<Money v={sel.netWorth} />} note="accessible money − loan" />
          </div>
          {r.proposal ? <p className="fdl-field__hint">Your proposal of {formatINRCompact(r.proposal.downPayment)}: {r.proposal.feasible ? `${r.proposal.robust ? "robust" : "feasible but not robust"}, outcome ${formatINRCompact(r.proposal.netWorth)} (${formatINRCompact(r.proposal.netWorth - sel.netWorth)} vs the one selected above).` : r.proposal.reasons.join(" ")}</p> : null}
        </Section>
        <Section title="The trade-off">
          <ChartFrame title="Cash left after closing vs your reserve target" table={{ caption: "Cash after closing by down payment", columns: ["Down payment", "Cash after closing", "Reserve target", "Robust"], rows: feasible.filter((_, k) => k % 3 === 0).map((c) => [formatINRCompact(c.downPayment), formatINRCompact(c.cashAfterClosing), formatINRCompact(c.reserveTarget), c.robust ? "Yes" : "No"]) }}
            legend={<Legend items={[{ label: "Cash after closing", style: "solid", k: 0 }, { label: "Reserve target", style: "dash", k: 1 }]} />}>
            <LineChart ariaLabel="Cash after closing against down payment" xFormat={(x) => formatINRCompact(x, 0)} series={[
              { id: "cash", label: "Cash after closing", points: feasible.map((c) => ({ x: c.downPayment, y: c.cashAfterClosing })) },
              { id: "res", label: "Reserve target", points: feasible.map((c) => ({ x: c.downPayment, y: c.reserveTarget })) },
            ]} markers={r.edges.filter((e) => e.downPayment >= feasible[0].downPayment && e.downPayment <= feasible[feasible.length - 1].downPayment).map((e) => ({ x: e.downPayment, label: e.label.includes("tier") ? "rate tier" : "LTV band" }))} />
          </ChartFrame>
          <ChartFrame title="EMI by down payment" table={{ caption: "EMI by down payment", columns: ["Down payment", "EMI", "Rate"], rows: feasible.filter((_, k) => k % 3 === 0).map((c) => [formatINRCompact(c.downPayment), formatINRCompact(c.emi), formatPct(c.rate, 2)]) }}>
            <LineChart ariaLabel="EMI against down payment" height={180} xFormat={(x) => formatINRCompact(x, 0)} series={[{ id: "emi", label: "EMI", points: feasible.map((c) => ({ x: c.downPayment, y: c.emi })) }]} />
          </ChartFrame>
          <ChartFrame title="Wealth vs downside" desc="Each dot is a down payment. Up = more wealth after the horizon; right = more money left at the worst point of the adverse case."
            table={{ caption: "Wealth and downside", columns: ["Down payment", "Outcome", "Worst point under stress", "Robust"], rows: feasible.filter((_, k) => k % 3 === 0).map((c) => [formatINRCompact(c.downPayment), formatINRCompact(c.netWorth), formatINRCompact(c.stressMinAccessible), c.robust ? "Yes" : "No"]) }}>
            <Scatter ariaLabel="Frontier of wealth against stress downside" xTitle="Worst point under stress" yTitle="Outcome" xFormat={(v) => formatINRCompact(v, 0)} yFormat={(v) => formatINRCompact(v, 0)} line
              points={feasible.map((c) => ({ id: String(c.downPayment), label: formatINRCompact(c.downPayment, 1), x: c.stressMinAccessible, y: c.netWorth, muted: !c.robust, strong: c === P.preserve || c === P.reduce || c === P.balanced }))} />
          </ChartFrame>
          <p className="fdl-field__hint">Filled dots are robust; hollow dots are not.</p>
        </Section>
        {r.grid ? (
          <Section title="What could flip this?" sub={`Outcome of "Preserve cash" minus "Reduce debt" after ${s.horizonYears} years. Positive (solid) = keeping cash ahead; hatched = paying more down ahead.`}>
            <Heatmap ariaLabel="Sensitivity grid" xTitle="Loan rate" yTitle="Return on cash" xLabels={r.grid.rates.map((x) => formatPct(x, 2))} yLabels={r.grid.returns.map((x) => formatPct(x, 1))} values={r.grid.diff} format={(v) => (v >= 0 ? "+" : "−") + formatINRCompact(Math.abs(v), 1).replace("−", "")} />
          </Section>
        ) : null}
        <Section title="Standard down payments">
          <DataTable spec={{ caption: "Standard percentages", columns: ["Down payment", "Amount", "EMI", "Cash after closing", "Outcome", "Status"], rows: r.standard.map(({ label, c }) => c ? [label, formatINRCompact(c.downPayment), formatINRCompact(c.emi), formatINRCompact(c.cashAfterClosing), formatINRCompact(c.netWorth), c.robust ? "Robust" : "Feasible"] : [label, "—", "—", "—", "—", "Unavailable"]) }} />
          <p className="fdl-field__hint">Unavailable = blocked by LTV limits, your cash, or your EMI/cash limits. These are not lender offers.</p>
        </Section>
        <Section title="Before you decide">
          <Checklist items={["Get the lender's valuation and sanctioned LTV in writing.", "Confirm stamp duty and registration for your state and property value.", "Keep the reserve in accessible form — not in the down payment.", "Check prepayment terms so cash kept now can reduce the loan later."]} />
        </Section>
        <Disclosure summary="Assumptions and method"><AssumptionsTable items={env.assumptions} /></Disclosure>
        <RelatedTools current="down-payment" ids={["buy-rent-wait", "emergency-fund", "prepay-or-invest"]} onNavigate={props.onNavigate} />
        <ToolFooter limitations={env.limitations} />
        <MobileSummaryBar text={r.band.length ? `Robust: ${formatINRCompact(r.band[0].from)}–${formatINRCompact(r.band[r.band.length - 1].to)}` : "No robust range"} />
      </>
    );
  }
  return <ToolShell eyebrow="Housing & property" title="How much down payment is enough?" lede="Find the range that keeps your safety net intact without taking on unnecessarily expensive debt." demoBanner={api.isDemo} inputs={inputs} results={results} headless={props.headless} />;
}
