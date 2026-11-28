import React, { useMemo, useState } from "react";
import { runT08, T08_DEMO, formatINRCompact, formatPct, type EFInput, type Scenario, type BufferRow } from "@fdl/finance-engine";
import { MoneyField, NumberField, PercentField, Segmented, Check } from "../components/fields";
import { Section, Disclosure, OptionCards, IssuesList, Warnings, AssumptionsTable, Checklist, Steps, ToolFooter, Callout } from "../components/layout";
import { ToolShell, DataControls, MobileSummaryBar } from "../components/shell";
import { ChartFrame, LineChart, DataTable, Scatter, Waterfall } from "../charts/charts";
import { Money } from "../components/money";
import { useToolState } from "../hooks/useToolState";
import { RelatedTools, type ToolUIProps } from "../registry-ui";

const BLANK: EFInput = { ...T08_DEMO, expenses: T08_DEMO.expenses.map((e) => ({ ...e, monthly: null as any })), earners: T08_DEMO.earners.map((e) => ({ ...e, takeHome: null as any })), currentLiquid: null as any, investments: 0 };
const uid = () => Math.random().toString(36).slice(2, 8);

function ScenarioCard({ sc, earners, onChange, onRemove }: { sc: Scenario; earners: EFInput["earners"]; onChange: (p: Partial<Scenario>) => void; onRemove: () => void }) {
  return (
    <div className="fdl-item">
      <div className="fdl-item__head"><strong>{sc.label}</strong><button type="button" className="fdl-btn fdl-btn--ghost fdl-btn--small" onClick={onRemove}>Remove</button></div>
      <div className="fdl-grid-2">
        {earners.map((e) => <NumberField key={e.id} label={`${e.label}: months without income`} value={sc.lossMonths[e.id] ?? 0} min={0} max={36} onChange={(v) => onChange({ lossMonths: { ...sc.lossMonths, [e.id]: Math.round(v ?? 0) } })} />)}
      </div>
      <div className="fdl-grid-2">
        <MoneyField label="Unexpected bill" value={sc.oneOffBill} onChange={(v) => onChange({ oneOffBill: v ?? 0 })} />
        <MoneyField label="Of which insurance pays" hint="After deductible, caps, exclusions" value={sc.insuranceCovers} onChange={(v) => onChange({ insuranceCovers: v ?? 0 })} />
      </div>
      <div className="fdl-grid-2">
        <NumberField label="Insurance pays after" suffix="months" value={sc.insuranceDelayMonths} min={0} max={12} onChange={(v) => onChange({ insuranceDelayMonths: Math.round(v ?? 0) })} />
        <PercentField label="Investments fall by" value={sc.marketDrop} min={0} max={0.9} onChange={(v) => onChange({ marketDrop: v ?? 0 })} />
      </div>
      <div className="fdl-grid-2">
        <NumberField label="Severance (earner 1)" suffix="months" value={sc.severanceMonths} min={0} max={12} onChange={(v) => onChange({ severanceMonths: Math.round(v ?? 0) })} />
        <PercentField label="Chance per year (optional)" hint="Leave blank if unknown" value={sc.annualProbability} min={0} max={1} onChange={(v) => onChange({ annualProbability: v })} />
      </div>
      <Check label="Credit could be used" checked={sc.creditUsable} onChange={(v) => onChange({ creditUsable: v })} />
      <Check label="I must get through this one" checked={sc.mustSurvive} onChange={(v) => onChange({ mustSurvive: v })} />
    </div>
  );
}

export default function T08EmergencyFund(props: ToolUIProps) {
  const api = useToolState<EFInput>("emergency-fund", T08_DEMO, BLANK, props.initialInputs as Partial<EFInput> | undefined);
  const s = api.state, set = api.set;
  const env = useMemo(() => runT08(s), [s]);
  const r = env.result;
  const [focus, setFocus] = useState<"lean" | "balanced" | "high">("balanced");
  const addPreset = (p: "both" | "nine" | "bill" | "nocredit") => {
    const a = s.earners[0]?.id, b = s.earners[1]?.id;
    const base: Scenario = { id: uid(), label: "", lossMonths: {}, severanceMonths: 0, supportMonthly: 0, oneOffBill: 0, insuranceCovers: 0, insuranceDelayMonths: 0, marketDrop: 0, creditUsable: true, mustSurvive: false, annualProbability: null };
    const add = p === "both" ? { ...base, label: "Both earners lose income (4 months)", lossMonths: Object.fromEntries([a, b].filter(Boolean).map((x) => [x!, 4])) }
      : p === "nine" ? { ...base, label: "9 months to find a new job", lossMonths: a ? { [a]: 9 } : {} }
      : p === "bill" ? { ...base, label: "Large uninsured expense", oneOffBill: 5_00_000 }
      : { ...base, label: "6-month job loss, credit unavailable", lossMonths: a ? { [a]: 6 } : {}, creditUsable: false };
    set({ scenarios: [...s.scenarios, add] });
  };

  const inputs = (
    <>
      <Steps steps={["Spending", "Income & assets", "Stress scenarios", "Preferences"]}>
        {(step, nav) => (<>
          {step === 0 && (<>
            <Segmented legend="The reserve should cover" value={s.coverScope} onChange={(v) => set({ coverScope: v })} options={[{ value: "essentials", label: "Essentials only" }, { value: "essentials+commitments", label: "Essentials + commitments" }]} />
            {s.expenses.map((e) => <MoneyField key={e.id} label={`${e.label} / month`} value={e.monthly} onChange={(v) => set({ expenses: s.expenses.map((x) => (x.id === e.id ? { ...x, monthly: v as number } : x)) })} />)}
            <button type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ expenses: [...s.expenses, { id: uid(), label: "Other essential", monthly: 0 }] })}>+ Add a category</button>
            {s.coverScope === "essentials+commitments" && <MoneyField label="Commitments to keep paying / month" hint="e.g. SIPs, insurance premiums, support to family" value={s.commitmentsMonthly} onChange={(v) => set({ commitmentsMonthly: v ?? 0 })} />}
            <Disclosure summary="Annual bills (planned, not emergencies)">
              {s.annualBills.map((b) => <MoneyField key={b.id} label={`${b.label} / year`} value={b.annual} onChange={(v) => set({ annualBills: s.annualBills.map((x) => (x.id === b.id ? { ...x, annual: v ?? 0 } : x)) })} />)}
              <button type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ annualBills: [...s.annualBills, { id: uid(), label: "Annual bill", annual: 0 }] })}>+ Add an annual bill</button>
            </Disclosure>
            {nav}
          </>)}
          {step === 1 && (<>
            {s.earners.map((e, k) => <MoneyField key={e.id} label={`${e.label}: take-home / month`} value={e.takeHome} onChange={(v) => set({ earners: s.earners.map((x) => (x.id === e.id ? { ...x, takeHome: v as number } : x)) })} />)}
            {s.earners.length < 4 ? <button type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ earners: [...s.earners, { id: uid(), label: `Earner ${s.earners.length + 1}`, takeHome: 0 }] })}>+ Add an earner</button> : null}
            <MoneyField label="Cash & liquid savings for emergencies" value={s.currentLiquid} onChange={(v) => set({ currentLiquid: v as number })} />
            <div className="fdl-grid-2">
              <MoneyField label="Accessible investments" hint="Not earmarked" value={s.investments} onChange={(v) => set({ investments: v ?? 0 })} />
              <NumberField label="Takes" suffix="months to access" value={s.investmentDelayMonths} min={0} max={12} onChange={(v) => set({ investmentDelayMonths: Math.round(v ?? 0) })} />
            </div>
            <PercentField label="Lost when sold in a hurry" hint="Exit loads, tax, spreads" value={s.investmentHaircut} min={0} max={0.9} onChange={(v) => set({ investmentHaircut: v ?? 0 })} />
            <MoneyField label="Locked assets (PF, PPF, property)" hint="Shown for context; never used as emergency money" value={s.lockedAssets} onChange={(v) => set({ lockedAssets: v ?? 0 })} />
            <Disclosure summary="Credit lines">
              <div className="fdl-grid-2">
                <MoneyField label="Approved credit limit" value={s.creditLimit} onChange={(v) => set({ creditLimit: v ?? 0 })} />
                <PercentField label="Interest rate" value={s.creditRate} min={0} max={0.6} onChange={(v) => set({ creditRate: v ?? 0 })} />
              </div>
              <Check label="I'm confident it would be available in a crisis" hint="Limits can be cut when income stops." checked={s.creditReliable} onChange={(v) => set({ creditReliable: v })} />
            </Disclosure>
            {nav}
          </>)}
          {step === 2 && (<>
            <p className="fdl-field__hint">Describe what could go wrong. Probabilities are optional — leave them blank if you don't know.</p>
            <div className="fdl-list">{s.scenarios.map((sc) => <ScenarioCard key={sc.id} sc={sc} earners={s.earners} onChange={(p) => set({ scenarios: s.scenarios.map((x) => (x.id === sc.id ? { ...x, ...p } : x)) })} onRemove={() => set({ scenarios: s.scenarios.filter((x) => x.id !== sc.id) })} />)}</div>
            <div className="fdl-btnrow" role="group" aria-label="Add a scenario">
              <button type="button" className="fdl-btn fdl-btn--small" onClick={() => addPreset("both")}>+ Both earners</button>
              <button type="button" className="fdl-btn fdl-btn--small" onClick={() => addPreset("nine")}>+ 9 months to new job</button>
              <button type="button" className="fdl-btn fdl-btn--small" onClick={() => addPreset("bill")}>+ Uninsured expense</button>
              <button type="button" className="fdl-btn fdl-btn--small" onClick={() => addPreset("nocredit")}>+ Credit unavailable</button>
            </div>
            {nav}
          </>)}
          {step === 3 && (<>
            <NumberField label="Minimum reserve, whatever happens" suffix="months" value={s.minMonths} min={0} max={60} onChange={(v) => set({ minMonths: v ?? 0 })} />
            <MoneyField label="Unmet need you could tolerate" hint="e.g. by asking family; 0 = none" value={s.shortfallTolerance} onChange={(v) => set({ shortfallTolerance: v ?? 0 })} />
            <div className="fdl-grid-2">
              <PercentField label="Cash return" hint="After tax" value={s.cashReturn} min={-0.1} max={0.2} onChange={(v) => set({ cashReturn: v ?? 0 })} />
              <PercentField label="Alternative return" hint="After tax, illustrative" value={s.altReturn} min={-0.5} max={0.3} onChange={(v) => set({ altReturn: v ?? 0 })} />
            </div>
            <MoneyField label="You could save towards it / month" value={s.monthlySaving} onChange={(v) => set({ monthlySaving: v ?? 0 })} />
            <NumberField label="Test reserves up to" suffix="months" value={s.maxMonths} min={6} max={60} onChange={(v) => set({ maxMonths: Math.round(v ?? 24) })} />
            {nav}
          </>)}
        </>)}
      </Steps>
      <DataControls toolId="emergency-fund" api={api} assumptions={env.assumptions} limitations={env.limitations} summary={summary()} />
    </>
  );

  function label(row: BufferRow | null) { if (!row) return "—"; return r!.rupeeMode ? formatINRCompact(row.rupees) : `${row.months} months`; }
  function summary() {
    if (!r) return "Enter your spending and income to size an emergency reserve.";
    const b = r.options[1].row;
    return b ? `A balanced reserve here is ${label(b)} (${formatINRCompact(b.rupees)}), surviving ${b.survivedCount} of ${s.scenarios.length} scenarios.` : "No reserve in the tested range survives all must-survive scenarios.";
  }

  let results: React.ReactNode;
  if (!r) results = <IssuesList issues={env.issues} />;
  else {
    const opts = r.options;
    const sel = opts.find((o) => o.key === focus)!.row ?? opts.find((o) => o.row)?.row ?? r.rows[r.rows.length - 1];
    const worstIdx = sel.outcomes.reduce((w, o, k) => (o.unmet + o.forcedSale > sel.outcomes[w].unmet + sel.outcomes[w].forcedSale ? k : w), 0);
    const ws = s.scenarios[worstIdx], wo = sel.outcomes[worstIdx];
    const covered = r.monthlyCovered;
    results = (
      <>
        <section className="fdl-summary" aria-label="Summary">
          <p className="fdl-eyebrow">Under your scenarios</p>
          <p className="fdl-summary__lead">{opts[1].row ? <>A <strong>{label(opts[1].row)}</strong> reserve ({formatINRCompact(opts[1].row.rupees)}) gets you through every scenario you marked as must-survive.</> : <>No reserve up to {s.maxMonths} months gets you through every must-survive scenario.</>}</p>
          <p className="fdl-summary__body">{r.rupeeMode ? "Sized against your one-off bills." : `You need about ${formatINRCompact(covered)} a month to cover ${s.coverScope === "essentials" ? "essentials" : "essentials and commitments"}.`} You hold {formatINRCompact(s.currentLiquid)} today{r.gap > 0 ? `; the gap to the balanced reserve is ${formatINRCompact(r.gap)}` : ", which already covers it"}. {r.probabilityMode ? "Expected costs use your probabilities." : "No probabilities were given, so options are compared by which scenarios they survive."}</p>
        </section>
        <Warnings warnings={env.warnings} />
        <Section title="Three reserve sizes">
          <OptionCards cards={opts.map((o) => ({
            id: o.key, title: o.label, highlight: o.key === "balanced", tags: o.row ? [`Survives ${o.row.survivedCount}/${s.scenarios.length}`] : ["Not reachable"],
            big: o.row ? label(o.row) : "—", bigLabel: o.row ? formatINRCompact(o.row.rupees) : "within tested range",
            rows: o.row ? [
              { label: "Cost of holding / year", value: <Money v={o.row.opportunityCost} /> },
              { label: "Worst unmet need", value: <Money v={o.row.worstUnmet} /> },
              ...(o.row.expectedCost != null ? [{ label: "Expected yearly cost", value: <Money v={o.row.expectedCost} /> }] : []),
            ] : [],
            note: o.reason,
          }))} />
        </Section>
        <Section title="Which scenarios each size survives">
          <DataTable spec={{ caption: "Scenario survival", columns: ["Scenario", ...opts.map((o) => `${o.label} (${label(o.row)})`)], rows: s.scenarios.map((sc, k) => [sc.label + (sc.mustSurvive ? " *" : ""), ...opts.map((o) => { if (!o.row) return "—"; const oc = o.row.outcomes[k]; return oc.survived ? (oc.forcedSale > 0 ? `Yes, sells ${formatINRCompact(oc.forcedSale)}` : oc.creditUsed > 0 ? `Yes, borrows ${formatINRCompact(oc.creditUsed)}` : "Yes") : `Short ${formatINRCompact(oc.unmet)}`; })]) }} />
          <p className="fdl-field__hint">* must survive. "Sells" = investments sold under stress; "borrows" = credit used.</p>
        </Section>
        <Section title="Where the money comes from">
          <div className="fdl-btnrow" role="group" aria-label="Choose reserve size">
            {opts.map((o) => <button key={o.key} type="button" className="fdl-btn fdl-btn--small" aria-pressed={focus === o.key} disabled={!o.row} onClick={() => setFocus(o.key)}>{o.label}</button>)}
          </div>
          <ChartFrame title={`Hardest scenario for this reserve: ${ws.label}`} desc="Total need across the scenario, then what covers it. Hatched bars reduce what is left to find."
            table={{ caption: "Funding waterfall", columns: ["Step", "Amount"], rows: [["Total need", formatINRCompact(wo.totalNeed)], ["From emergency cash", formatINRCompact(wo.cashUsed)], ["From investments (net)", formatINRCompact(wo.forcedSale * (1 - s.investmentHaircut))], ["From credit", formatINRCompact(wo.creditUsed)], ["Unmet", formatINRCompact(wo.unmet)]] }}>
            <Waterfall ariaLabel="How the hardest scenario is funded" steps={[
              { label: "Total need", value: wo.totalNeed, kind: "total" },
              { label: "Emergency cash", value: -wo.cashUsed, kind: "delta" },
              { label: "Investments sold (net)", value: -wo.forcedSale * (1 - s.investmentHaircut), kind: "delta" },
              { label: "Credit", value: -wo.creditUsed, kind: "delta" },
              { label: "Left unmet", value: wo.unmet, kind: "total" },
            ]} />
          </ChartFrame>
          <p className="fdl-field__hint">In this scenario cash lasts about {wo.cashLastsMonths} month{wo.cashLastsMonths === 1 ? "" : "s"}{wo.forcedSaleLoss > 0 ? `; selling investments in a fall costs about ${formatINRCompact(wo.forcedSaleLoss)}` : ""}{wo.creditCost > 0 ? `; credit costs roughly ${formatINRCompact(wo.creditCost)}` : ""}.</p>
        </Section>
        {!r.rupeeMode ? (
          <Section title="How long could you last without any income?">
            <ChartFrame title="Reserve size vs months without income" desc="All earners at zero income; reserve + investments after haircut + reliable credit, divided by monthly need."
              table={{ caption: "Survival curve", columns: ["Reserve (months)", "Months without income survivable"], rows: r.survivalCurve.filter((_, k) => k % 2 === 0).map((p) => [String(p.months), p.survivableMonths.toFixed(1)]) }}>
              <LineChart ariaLabel="Survival curve" yZero xFormat={(x) => `${x}m`} yFormat={(y) => `${y.toFixed(0)} mo`} series={[{ id: "s", label: "Survivable months", points: r.survivalCurve.map((p) => ({ x: p.months, y: p.survivableMonths })) }]} />
            </ChartFrame>
            <ChartFrame title="Safety vs cost" desc="Each dot is a reserve size. Right = costs more to hold; up = smaller worst-case gap."
              table={{ caption: "Cost and worst gap", columns: ["Reserve", "Cost / year", "Worst unmet"], rows: r.rows.filter((_, k) => k % 3 === 0).map((row) => [label(row), formatINRCompact(row.opportunityCost), formatINRCompact(row.worstUnmet)]) }}>
              <Scatter ariaLabel="Risk and cost frontier" xTitle="Cost of holding per year" yTitle="Worst unmet need (negated)" xFormat={(v) => formatINRCompact(v, 0)} yFormat={(v) => formatINRCompact(-v, 0)} line
                points={r.rows.map((row) => ({ id: String(row.rupees), label: label(row), x: row.opportunityCost, y: -row.worstUnmet, strong: opts.some((o) => o.row === row) }))} />
            </ChartFrame>
          </Section>
        ) : null}
        <Section title="Your liquidity tiers">
          <DataTable spec={{ caption: "Liquidity tiers", columns: ["Tier", "Amount", "Available after", "Notes"], rows: [
            ["Emergency cash", formatINRCompact(s.currentLiquid), "Immediately", "Savings/sweep FD, liquid funds"],
            ["Accessible investments", formatINRCompact(s.investments), `${s.investmentDelayMonths} month(s)`, `Lose ~${formatPct(s.investmentHaircut)} plus any market fall`],
            ["Credit", formatINRCompact(s.creditLimit), s.creditReliable ? "Immediately" : "Not counted", `${formatPct(s.creditRate)} interest`],
            ["Locked assets", formatINRCompact(s.lockedAssets), "Not counted", "PF, PPF, property, retirement"],
          ] }} />
        </Section>
        <Section title="Plan">
          {r.gap > 0 ? <p>Build the remaining <strong><Money v={r.gap} /></strong> {r.monthsToBuild ? <>in about <strong>{r.monthsToBuild} months</strong> at {formatINRCompact(s.monthlySaving)}/month — longer if income varies.</> : "— set a monthly saving amount to see a timeline."}</p> : <p>Your current liquid savings already meet the balanced reserve.</p>}
          {r.sinking.length ? <Callout title="Planned bills are not emergencies" quiet><p>Set aside {r.sinking.map((x) => `${formatINRCompact(x.monthly)}/mo for ${x.label.toLowerCase()}`).join(", ")} in a separate sinking fund so these don't drain the reserve.</p></Callout> : null}
          <Checklist items={["Keep the reserve in instantly accessible, low-volatility form.", "Check your health cover's limits, deductibles and exclusions.", "Refill the reserve after you use it before resuming investing.", "Revisit when income, family or housing changes."]} />
        </Section>
        <Disclosure summary="Assumptions and method"><AssumptionsTable items={env.assumptions} /></Disclosure>
        <RelatedTools current="emergency-fund" ids={["windfall", "multi-goal", "down-payment"]} onNavigate={props.onNavigate} />
        <ToolFooter limitations={env.limitations} />
        <MobileSummaryBar text={`Balanced: ${label(opts[1].row)}`} />
      </>
    );
  }
  return <ToolShell eyebrow="Money & life goals" title="How big should my emergency fund be?" lede="Size a reserve against the shocks you could actually face — not a rule of thumb — and see what holding it costs." demoBanner={api.isDemo} inputs={inputs} results={results} headless={props.headless} />;
}
