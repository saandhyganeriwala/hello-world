import React, { useMemo, useState } from "react";
import { runT03, T03_DEMO, formatINRCompact, formatPct, type WindfallInput, type Goal, type Debt, type Mix, type Category, type StrategyEval } from "@fdl/finance-engine";
import { MoneyField, NumberField, PercentField, Segmented, SelectField, Check } from "../components/fields";
import { Section, Disclosure, IssuesList, Warnings, AssumptionsTable, Checklist, Steps, ToolFooter, Callout, Stat } from "../components/layout";
import { ToolShell, DataControls, MobileSummaryBar } from "../components/shell";
import { ChartFrame, DataTable, Waterfall, BarList } from "../charts/charts";
import { Money } from "../components/money";
import { useToolState } from "../hooks/useToolState";
import { RelatedTools, type ToolUIProps } from "../registry-ui";

const BLANK: WindfallInput = { ...T03_DEMO, amount: null as any, existingLiquid: null as any, monthlyEssentials: null as any, debts: [], goals: [], portfolio: { liquid: 0, debt: 0, equity: 0, gold: 0 }, lockedAssets: 0 };
const uid = () => Math.random().toString(36).slice(2, 8);
const CATS: Category[] = ["liquid", "debt", "equity", "gold"];
const CAT_LABEL: Record<Category, string> = { liquid: "Liquid/cash", debt: "Debt (fixed income)", equity: "Equity", gold: "Gold" };

function MixEditor({ label, mix, onChange }: { label: string; mix: Mix; onChange: (m: Mix) => void }) {
  const sum = CATS.reduce((s, k) => s + mix[k], 0);
  return (
    <fieldset className="fdl-fieldset">
      <legend>{label}</legend>
      <div className="fdl-grid-2">{CATS.map((k) => <PercentField key={k} label={CAT_LABEL[k]} value={mix[k]} min={0} max={1} onChange={(v) => onChange({ ...mix, [k]: v ?? 0 })} />)}</div>
      <p className={Math.abs(sum - 1) > 1e-6 ? "fdl-field__error" : "fdl-field__hint"}>Total {formatPct(sum, 0)}{Math.abs(sum - 1) > 1e-6 ? " — must be 100%" : ""}</p>
    </fieldset>
  );
}

export default function T03Windfall(props: ToolUIProps) {
  const api = useToolState<WindfallInput>("windfall", T03_DEMO, BLANK, props.initialInputs as Partial<WindfallInput> | undefined);
  const s = api.state, set = api.set;
  const env = useMemo(() => runT03(s), [s]);
  const r = env.result;
  const [sel, setSel] = useState("balanced");

  const inputs = (
    <>
      <Steps steps={["The amount", "Your situation", "Goals & commitments", "Assumptions"]}>
        {(step, nav) => (<>
          {step === 0 && (<>
            <MoneyField label="Amount received" value={s.amount} onChange={(v) => set({ amount: v as number })} />
            <SelectField label="Source" value={s.source} onChange={(v) => set({ source: v })} options={[{ value: "bonus", label: "Bonus" }, { value: "inheritance", label: "Inheritance" }, { value: "sale", label: "Sale proceeds" }, { value: "gift", label: "Gift" }, { value: "business-exit", label: "Business exit" }, { value: "other", label: "Other" }]} />
            <Segmented legend="That amount is" value={s.isGross ? "gross" : "net"} onChange={(v) => set({ isGross: v === "gross" })} options={[{ value: "net", label: "After tax" }, { value: "gross", label: "Before tax" }]} />
            {s.isGross && <MoneyField label="Tax still to pay (your estimate)" hint="We don't decide what's taxable — confirm with a professional." value={s.taxEstimate} onChange={(v) => set({ taxEstimate: v ?? 0 })} />}
            <div className="fdl-grid-2">
              <MoneyField label="Fees / costs" value={s.fees} onChange={(v) => set({ fees: v ?? 0 })} />
              <MoneyField label="Hold back for uncertain liabilities" value={s.liabilityReserve} onChange={(v) => set({ liabilityReserve: v ?? 0 })} />
            </div>
            {nav}
          </>)}
          {step === 1 && (<>
            <div className="fdl-grid-2">
              <MoneyField label="Existing liquid savings" value={s.existingLiquid} onChange={(v) => set({ existingLiquid: v as number })} />
              <MoneyField label="Essential spending / month" value={s.monthlyEssentials} onChange={(v) => set({ monthlyEssentials: v as number })} />
            </div>
            <NumberField label="Emergency reserve target" suffix="months" value={s.reserveMonths} min={0} max={36} onChange={(v) => set({ reserveMonths: v ?? 0 })} />
            <fieldset className="fdl-fieldset">
              <legend>Loans</legend>
              {s.debts.map((d) => (
                <div key={d.id} className="fdl-item">
                  <div className="fdl-item__head"><strong>{d.label}</strong><button type="button" className="fdl-btn fdl-btn--ghost fdl-btn--small" onClick={() => set({ debts: s.debts.filter((x) => x.id !== d.id) })}>Remove</button></div>
                  <div className="fdl-grid-2">
                    <MoneyField label="Outstanding" value={d.balance} onChange={(v) => set({ debts: s.debts.map((x) => (x.id === d.id ? { ...x, balance: v ?? 0 } : x)) })} />
                    <PercentField label="Interest rate" value={d.rate} min={0} max={0.6} onChange={(v) => set({ debts: s.debts.map((x) => (x.id === d.id ? { ...x, rate: v ?? 0 } : x)) })} />
                  </div>
                  <div className="fdl-grid-2">
                    <MoneyField label="EMI / month" value={d.monthlyPayment} onChange={(v) => set({ debts: s.debts.map((x) => (x.id === d.id ? { ...x, monthlyPayment: v ?? 0 } : x)) })} />
                    <PercentField label="Foreclosure fee" value={d.foreclosureFee} min={0} max={0.1} onChange={(v) => set({ debts: s.debts.map((x) => (x.id === d.id ? { ...x, foreclosureFee: v ?? 0 } : x)) })} />
                  </div>
                </div>
              ))}
              <div className="fdl-btnrow">{["Personal loan", "Car loan", "Credit card", "Home loan"].map((l) => <button key={l} type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ debts: [...s.debts, { id: uid(), label: l, balance: 2_00_000, rate: l === "Credit card" ? 0.36 : l === "Home loan" ? 0.085 : 0.12, monthlyPayment: 10_000, foreclosureFee: l === "Home loan" ? 0 : 0.02 } as Debt] })}>+ {l}</button>)}</div>
            </fieldset>
            <Disclosure summary="Existing investments (for concentration)">
              <div className="fdl-grid-2">{(["debt", "equity", "gold"] as Category[]).map((k) => <MoneyField key={k} label={CAT_LABEL[k]} value={s.portfolio[k]} onChange={(v) => set({ portfolio: { ...s.portfolio, [k]: v ?? 0 } })} />)}</div>
              <MoneyField label="Locked assets (PF, PPF, property)" hint="Not available to allocate" value={s.lockedAssets} onChange={(v) => set({ lockedAssets: v ?? 0 })} />
            </Disclosure>
            {nav}
          </>)}
          {step === 2 && (<>
            {s.goals.map((g) => (
              <div key={g.id} className="fdl-item">
                <div className="fdl-item__head"><strong>{g.label}</strong><button type="button" className="fdl-btn fdl-btn--ghost fdl-btn--small" onClick={() => set({ goals: s.goals.filter((x) => x.id !== g.id) })}>Remove</button></div>
                <div className="fdl-grid-2">
                  <MoneyField label="Cost" hint={g.inTodaysRupees ? "In today's ₹" : "Future ₹"} value={g.amount} onChange={(v) => set({ goals: s.goals.map((x) => (x.id === g.id ? { ...x, amount: v ?? 0 } : x)) })} />
                  <NumberField label="In" suffix="years" value={g.years} min={0} max={40} onChange={(v) => set({ goals: s.goals.map((x) => (x.id === g.id ? { ...x, years: v ?? 0 } : x)) })} />
                </div>
                <div className="fdl-grid-2">
                  <MoneyField label="Already set aside" value={g.earmarked} onChange={(v) => set({ goals: s.goals.map((x) => (x.id === g.id ? { ...x, earmarked: v ?? 0 } : x)) })} />
                  <MoneyField label="Minimum acceptable" value={g.minAcceptable} onChange={(v) => set({ goals: s.goals.map((x) => (x.id === g.id ? { ...x, minAcceptable: v ?? 0 } : x)) })} />
                </div>
                <div className="fdl-grid-2">
                  <SelectField label="Importance" value={g.importance} onChange={(v) => set({ goals: s.goals.map((x) => (x.id === g.id ? { ...x, importance: v } : x)) })} options={[{ value: "essential", label: "Essential" }, { value: "important", label: "Important" }, { value: "nice", label: "Nice to have" }]} />
                  <PercentField label="Cost inflation" value={g.inflation} min={0} max={0.2} onChange={(v) => set({ goals: s.goals.map((x) => (x.id === g.id ? { ...x, inflation: v ?? 0 } : x)) })} />
                </div>
                <Check label="Cost is in today's rupees" checked={g.inTodaysRupees} onChange={(v) => set({ goals: s.goals.map((x) => (x.id === g.id ? { ...x, inTodaysRupees: v } : x)) })} />
              </div>
            ))}
            <button type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ goals: [...s.goals, { id: uid(), label: `Goal ${s.goals.length + 1}`, amount: 5_00_000, inTodaysRupees: true, inflation: 0.06, years: 5, earmarked: 0, importance: "important", minAcceptable: 0 } as Goal] })}>+ Add a goal</button>
            <fieldset className="fdl-fieldset">
              <legend>Large expenses due soon</legend>
              {s.commitments.map((c) => (
                <div key={c.id} className="fdl-grid-2">
                  <MoneyField label={c.label} value={c.amount} onChange={(v) => set({ commitments: s.commitments.map((x) => (x.id === c.id ? { ...x, amount: v ?? 0 } : x)) })} />
                  <NumberField label="Due in" suffix="months" value={c.months} min={0} max={60} onChange={(v) => set({ commitments: s.commitments.map((x) => (x.id === c.id ? { ...x, months: Math.round(v ?? 0) } : x)) })} />
                </div>
              ))}
              <button type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ commitments: [...s.commitments, { id: uid(), label: "Upcoming expense", amount: 1_00_000, months: 6 }] })}>+ Add an expense</button>
            </fieldset>
            {nav}
          </>)}
          {step === 3 && (<>
            <PercentField label="Treat debt as costly above" value={s.costlyDebtThreshold} min={0} max={0.5} onChange={(v) => set({ costlyDebtThreshold: v ?? 0 })} />
            <fieldset className="fdl-fieldset"><legend>Illustrative returns after tax</legend>
              <div className="fdl-grid-2">{CATS.map((k) => <PercentField key={k} label={CAT_LABEL[k]} value={s.returns[k]} min={-0.5} max={0.3} onChange={(v) => set({ returns: { ...s.returns, [k]: v ?? 0 } })} />)}</div>
            </fieldset>
            <MixEditor label="Long-term money: illustrative mix" mix={s.longTermMix} onChange={(m) => set({ longTermMix: m })} />
            <Disclosure summary="Goal mixes"><MixEditor label="Goals within 3 years" mix={s.shortGoalMix} onChange={(m) => set({ shortGoalMix: m })} /><MixEditor label="Goals beyond 3 years" mix={s.longGoalMix} onChange={(m) => set({ longGoalMix: m })} /></Disclosure>
            <NumberField label="Stage long-term money over" suffix="months" hint="0 = all at once" value={s.stageMonths} min={0} max={36} onChange={(v) => set({ stageMonths: Math.round(v ?? 0) })} />
            <MoneyField label="Medical-bill stress test" value={s.medicalShock} onChange={(v) => set({ medicalShock: v ?? 0 })} />
            {nav}
          </>)}
        </>)}
      </Steps>
      <DataControls toolId="windfall" api={api} assumptions={env.assumptions} limitations={env.limitations} summary={summary()} />
    </>
  );

  function summary() {
    if (!r) return "Enter the amount to see your options.";
    if (r.available <= 0) return "Taxes, fees and reserves use up the whole amount.";
    return `${formatINRCompact(r.available)} is available to allocate after tax, fees and holdbacks. Compare liquidity-first, debt-first, goals-first and balanced options.`;
  }

  let results: React.ReactNode;
  if (!r) results = <IssuesList issues={env.issues} />;
  else if (r.available <= 0) results = (<><Callout title="Nothing left to allocate">Tax, fees and amounts held back ({formatINRCompact(r.tax + r.fees + r.liabilityReserve)}) are at least as large as the amount received. Check the tax estimate, or reduce the holdback.</Callout><ToolFooter limitations={env.limitations} /></>);
  else {
    const strat = r.strategies.find((x) => x.id === sel) ?? r.strategies[0];
    const custom = s.custom;
    const customSum = custom ? custom.commitments + custom.reserve + custom.debt + custom.goals + custom.longTerm : 0;
    results = (
      <>
        <section className="fdl-summary" aria-label="Summary">
          <p className="fdl-eyebrow">Under your assumptions</p>
          <p className="fdl-summary__lead"><strong><Money v={r.available} /></strong> is free to allocate. Your near-term needs come to <Money v={r.needs.commitments + r.needs.reserveGap} /> (commitments and reserve gap); costly debt is <Money v={r.needs.costlyDebt} />; goals need about <Money v={r.needs.goals} /> today.</p>
          <p className="fdl-summary__body">Each option below uses the same money in a different order. None is right for everyone — the notes say which preference each one suits.</p>
        </section>
        <Warnings warnings={env.warnings} />
        <Section title="Where the money goes">
          <div className="fdl-btnrow" role="group" aria-label="Choose option">{r.strategies.map((x) => <button key={x.id} type="button" className="fdl-btn fdl-btn--small" aria-pressed={x.id === strat.id} onClick={() => setSel(x.id)}>{x.label}</button>)}</div>
          <p className="fdl-field__hint">{strat.why}</p>
          <ChartFrame title={`${strat.label}: from amount received to allocation`} table={{ caption: "Waterfall", columns: ["Step", "Amount"], rows: [["Received", formatINRCompact(r.gross)], ["Tax", formatINRCompact(-r.tax)], ["Fees & holdback", formatINRCompact(-(r.fees + r.liabilityReserve))], ["Available", formatINRCompact(r.available)], ["Commitments", formatINRCompact(strat.totals.commitments)], ["Reserve", formatINRCompact(strat.totals.reserve)], ["Debt payoff", formatINRCompact(strat.totals.debt)], ["Goals", formatINRCompact(strat.totals.goals)], ["Long-term", formatINRCompact(strat.totals.longTerm)], ["Unassigned", formatINRCompact(strat.alloc.unassigned)]] }}>
            <Waterfall ariaLabel="Rupee waterfall" steps={[
              { label: "Received", value: r.gross, kind: "total" },
              ...(r.tax ? [{ label: "Tax", value: -r.tax, kind: "delta" as const }] : []),
              ...(r.fees + r.liabilityReserve ? [{ label: "Fees & holdback", value: -(r.fees + r.liabilityReserve), kind: "delta" as const }] : []),
              { label: "Available", value: r.available, kind: "total" },
              { label: "Commitments", value: -strat.totals.commitments, kind: "delta" },
              { label: "Reserve", value: -strat.totals.reserve, kind: "delta" },
              { label: "Debt", value: -strat.totals.debt, kind: "delta" },
              { label: "Goals", value: -strat.totals.goals, kind: "delta" },
              { label: "Long-term", value: -strat.totals.longTerm, kind: "delta" },
            ]} />
          </ChartFrame>
          <div className="fdl-stats">
            <Stat label="Reserve after" value={Number.isFinite(strat.reserveMonthsAfter) ? `${strat.reserveMonthsAfter.toFixed(1)} mo` : "—"} note={`was ${s.monthlyEssentials ? (s.existingLiquid / s.monthlyEssentials).toFixed(1) : "—"} mo`} />
            <Stat label="Interest saved (net of fees)" value={<Money v={strat.interestSaved} />} note={strat.monthlyPaymentsFreed ? `frees ${formatINRCompact(strat.monthlyPaymentsFreed)}/mo` : undefined} />
            <Stat label="Goals fully funded" value={`${strat.goalsFullyFunded} of ${strat.goalCoverage.length}`} />
            <Stat label="Largest category" value={formatPct(strat.maxConcentration.share, 0)} note={CAT_LABEL[strat.maxConcentration.category]} />
            <Stat label="Unassigned" value={<Money v={strat.alloc.unassigned} />} />
          </div>
        </Section>
        <Section title="Compare all options">
          <DataTable spec={{ caption: "Strategy comparison", columns: ["Option", "Reserve after", "Debt repaid", "Interest saved", "Goals funded", "Long-term", "Largest category"], rows: r.strategies.map((x: StrategyEval) => [x.label, Number.isFinite(x.reserveMonthsAfter) ? `${x.reserveMonthsAfter.toFixed(1)} mo` : "—", formatINRCompact(x.totals.debt), formatINRCompact(x.interestSaved), `${x.goalsFullyFunded}/${x.goalCoverage.length}`, formatINRCompact(x.totals.longTerm), `${formatPct(x.maxConcentration.share, 0)} ${x.maxConcentration.category}`]) }} />
          {strat.goalCoverage.length ? <BarList ariaLabel="Goal coverage" format={(v) => formatPct(v, 0)} rows={strat.goalCoverage.map((g) => ({ label: `${g.label}${g.essential ? " (essential)" : ""}`, value: Math.min(g.coverage, 2), note: `projected ${formatINRCompact(g.projected)} of ${formatINRCompact(g.target)}` }))} /> : null}
        </Section>
        <Section title="Stress test" sub={`For "${strat.label}".`}>
          <DataTable spec={{ caption: "Stress cases", columns: ["Case", "Reserve left", "Goal shortfall vs minimum", "Unmet"], rows: strat.stress.map((x) => [x.label, Number.isFinite(x.reserveMonths) ? `${x.reserveMonths.toFixed(1)} mo` : "—", formatINRCompact(x.goalShortfall), formatINRCompact(x.unmet)]) }} />
        </Section>
        <Section title="Make your own split" sub="Lock the amounts you want; the rest stays visible as unassigned. Constraints are still checked.">
          {custom ? (
            <>
              <div className="fdl-grid-2">
                {(["commitments", "reserve", "debt", "goals", "longTerm"] as const).map((k) => <MoneyField key={k} label={{ commitments: "Commitments", reserve: "Reserve", debt: "Debt payoff", goals: "Goals", longTerm: "Long-term" }[k]} value={custom[k]} onChange={(v) => set({ custom: { ...custom, [k]: v ?? 0 } })} />)}
              </div>
              <p className={customSum > r.available + 0.5 ? "fdl-field__error" : "fdl-field__hint"} role="status">Allocated {formatINRCompact(customSum)} of {formatINRCompact(r.available)} · {customSum > r.available ? `over by ${formatINRCompact(customSum - r.available)}` : `${formatINRCompact(r.available - customSum)} unassigned`}</p>
              <div className="fdl-btnrow">
                <button type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ custom: { ...custom, longTerm: Math.max(0, custom.longTerm + r.available - customSum) } })}>Put the remainder in long-term</button>
                <button type="button" className="fdl-btn fdl-btn--small" onClick={() => { set({ custom: null }); setSel("balanced"); }}>Remove my split</button>
              </div>
            </>
          ) : <button type="button" className="fdl-btn fdl-btn--small" onClick={() => { set({ custom: { commitments: strat.totals.commitments, reserve: strat.totals.reserve, debt: strat.totals.debt, goals: strat.totals.goals, longTerm: strat.totals.longTerm } }); setSel("custom"); }}>Start from "{strat.label}"</button>}
        </Section>
        {r.staging ? (
          <Section title="All at once vs staged" sub={`Long-term money (${formatINRCompact(strat.totals.longTerm)}) after 5 years, ${r.staging.runs} simulated paths.`}>
            <DataTable spec={{ caption: "Staging comparison", columns: ["Approach", "P10", "P50", "P90"], rows: [["All at once", formatINRCompact(r.staging.immediate.p10), formatINRCompact(r.staging.immediate.p50), formatINRCompact(r.staging.immediate.p90)], [`Staged over ${r.staging.months} months`, formatINRCompact(r.staging.staged.p10), formatINRCompact(r.staging.staged.p50), formatINRCompact(r.staging.staged.p90)]] }} />
            <p className="fdl-field__hint">Staging narrows the range (less regret if markets fall right after) but does not raise the expected outcome when cash earns less than the mix. Seed {r.staging.seed}.</p>
          </Section>
        ) : null}
        <Section title="Before you act">
          <Checklist items={["Confirm the tax on this amount with a qualified professional.", "Ring-fence money for commitments due within a year.", "Check foreclosure charges in writing before repaying any loan.", "Review any change to existing investments for exit loads, taxes and lock-ins.", "Consider discussing a large allocation with a SEBI-registered investment adviser."]} />
        </Section>
        <Disclosure summary="Assumptions and method"><AssumptionsTable items={env.assumptions} /></Disclosure>
        <RelatedTools current="windfall" ids={["multi-goal", "emergency-fund", "prepay-or-invest"]} onNavigate={props.onNavigate} />
        <ToolFooter limitations={env.limitations} />
        <MobileSummaryBar text={`${formatINRCompact(r.available)} to allocate`} />
      </>
    );
  }
  return <ToolShell eyebrow="Money & life goals" title="I received a lump sum. What are my options?" lede="Use a windfall to cover commitments, reduce risk and support several goals — and see the trade-offs of each order." demoBanner={api.isDemo} inputs={inputs} results={results} headless={props.headless} />;
}
