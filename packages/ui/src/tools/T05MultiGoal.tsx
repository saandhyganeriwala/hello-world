import React, { useEffect, useMemo, useRef, useState } from "react";
import { runT05, simulateT05, T05_DEMO, POLICY_LABEL, formatINRCompact, formatPct, formatMonths, Cancelled, type MGInput, type MGoal, type Policy, type T05Sim } from "@fdl/finance-engine";
import { MoneyField, NumberField, PercentField, Segmented, SelectField, Check } from "../components/fields";
import { Section, Disclosure, IssuesList, Warnings, AssumptionsTable, Checklist, Steps, ToolFooter, Callout, Stat } from "../components/layout";
import { ToolShell, DataControls, MobileSummaryBar } from "../components/shell";
import { DataTable, BarList } from "../charts/charts";
import { Money } from "../components/money";
import { useToolState } from "../hooks/useToolState";
import { RelatedTools, type ToolUIProps } from "../registry-ui";

const BLANK: MGInput = { ...T05_DEMO, takeHome: null as any, mandatory: null as any, currentLiquid: null as any, goals: [] };
const uid = () => Math.random().toString(36).slice(2, 8);

function GoalCard({ g, onChange, onRemove }: { g: MGoal; onChange: (p: Partial<MGoal>) => void; onRemove: () => void }) {
  const ret = g.retirement;
  return (
    <div className="fdl-item">
      <div className="fdl-item__head"><strong>{g.label}</strong><button type="button" className="fdl-btn fdl-btn--ghost fdl-btn--small" onClick={onRemove}>Remove</button></div>
      {ret ? (
        <>
          <Segmented legend="Plan retirement as" value={ret.mode} onChange={(v) => onChange({ retirement: { ...ret, mode: v } })} options={[{ value: "income", label: "Monthly income" }, { value: "corpus", label: "Corpus target" }]} />
          {ret.mode === "income" ? (
            <>
              <div className="fdl-grid-2">
                <MoneyField label="Spending in retirement / month" hint="Today's ₹" value={ret.monthlySpendToday} onChange={(v) => onChange({ retirement: { ...ret, monthlySpendToday: v ?? 0 } })} />
                <MoneyField label="Pension / other income / month" hint="Today's ₹" value={ret.otherIncomeToday} onChange={(v) => onChange({ retirement: { ...ret, otherIncomeToday: v ?? 0 } })} />
              </div>
              <div className="fdl-grid-2">
                <NumberField label="Years in retirement" value={ret.yearsInRetirement} min={1} max={50} onChange={(v) => onChange({ retirement: { ...ret, yearsInRetirement: v ?? 25 } })} />
                <PercentField label="Return after retiring" value={ret.postReturn} min={0} max={0.15} onChange={(v) => onChange({ retirement: { ...ret, postReturn: v ?? 0 } })} />
              </div>
            </>
          ) : <MoneyField label="Corpus needed (today's ₹)" value={g.amount} onChange={(v) => onChange({ amount: v ?? 0 })} />}
        </>
      ) : (
        <div className="fdl-grid-2">
          <MoneyField label="Cost" hint={g.inTodaysRupees ? "Today's ₹" : "Future ₹"} value={g.amount} onChange={(v) => onChange({ amount: v ?? 0 })} />
          <MoneyField label="Minimum acceptable" value={g.minAcceptable} onChange={(v) => onChange({ minAcceptable: v ?? 0 })} />
        </div>
      )}
      <div className="fdl-grid-2">
        <NumberField label={ret ? "Years to retirement" : "Needed in"} suffix="years" value={g.years} min={0} max={50} onChange={(v) => onChange({ years: v ?? 0 })} />
        <MoneyField label="Already set aside" value={g.earmarked} onChange={(v) => onChange({ earmarked: v ?? 0 })} />
      </div>
      <div className="fdl-grid-2">
        <PercentField label="Cost inflation" value={g.inflation} min={0} max={0.2} onChange={(v) => onChange({ inflation: v ?? 0 })} />
        <NumberField label="Could delay by up to" suffix="years" value={g.flexYears} min={0} max={20} onChange={(v) => onChange({ flexYears: v ?? 0 })} />
      </div>
      <div className="fdl-grid-2">
        <SelectField label="Priority" value={String(g.priority)} onChange={(v) => onChange({ priority: Number(v) })} options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: ["", "1 — lowest", "2", "3", "4", "5 — highest"][n] }))} />
        <div style={{ alignSelf: "end" }}><Check label="Essential" checked={g.essential} onChange={(v) => onChange({ essential: v })} /></div>
      </div>
      {!ret ? <Check label="Cost is in today's rupees" checked={g.inTodaysRupees} onChange={(v) => onChange({ inTodaysRupees: v })} /> : null}
    </div>
  );
}

export default function T05MultiGoal(props: ToolUIProps) {
  const api = useToolState<MGInput>("multi-goal", T05_DEMO, BLANK, props.initialInputs as Partial<MGInput> | undefined);
  const s = api.state, set = api.set;
  const [wi, setWi] = useState({ extra: 0, deferId: "", deferYears: 0, reducePct: 0, retireDelta: 0 });
  const whatIfActive = wi.extra || (wi.deferId && wi.deferYears) || wi.reducePct || wi.retireDelta;
  const adjusted: MGInput = useMemo(() => !whatIfActive ? s : ({
    ...s,
    surplusMode: "enter", enteredSurplus: (s.surplusMode === "enter" ? s.enteredSurplus : Math.max(0, (s.takeHome ?? 0) - (s.mandatory ?? 0))) + wi.extra,
    goals: s.goals.map((g) => ({
      ...g,
      years: g.years + (g.id === wi.deferId ? wi.deferYears : 0) + (g.retirement ? wi.retireDelta : 0),
      amount: g.retirement ? g.amount : g.amount * (1 - wi.reducePct),
      retirement: g.retirement && wi.retireDelta ? { ...g.retirement, yearsInRetirement: Math.max(1, g.retirement.yearsInRetirement - wi.retireDelta) } : g.retirement,
    })),
  }), [s, wi, whatIfActive]);
  const base = useMemo(() => runT05(s), [s]);
  const env = useMemo(() => (whatIfActive ? runT05(adjusted) : base), [adjusted, base, whatIfActive]);
  const r = env.result;

  const [sim, setSim] = useState<{ status: "idle" | "running" | "done" | "stale"; data?: T05Sim; progress: number }>({ status: "idle", progress: 0 });
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => { setSim((x) => (x.status === "done" ? { ...x, status: "stale" } : x)); }, [adjusted]);
  useEffect(() => () => ctrl.current?.abort(), []);
  const runSim = async () => {
    ctrl.current?.abort(); const c = new AbortController(); ctrl.current = c; setSim((x) => ({ ...x, status: "running", progress: 0 }));
    try { const data = await simulateT05(adjusted, { signal: c.signal, onProgress: (d, t) => setSim((x) => ({ ...x, progress: d / t })) }); setSim({ status: "done", data, progress: 1 }); }
    catch (e) { if (e instanceof Cancelled) setSim((x) => ({ ...x, status: x.data ? "stale" : "idle" })); else throw e; }
  };
  const downloadCalendar = () => {
    if (!r) return;
    const ids = s.goals.map((g) => g.id);
    const rows = [["Month", "Emergency reserve", ...s.goals.map((g) => g.label), "Unallocated"], ...r.selected.calendar.map((c) => [String(c.month), c.emergency.toFixed(0), ...ids.map((id) => (c.goals[id] ?? 0).toFixed(0)), c.unallocated.toFixed(0)])];
    const csv = `# Illustrative contribution calendar — ${POLICY_LABEL[s.policy]} — generated on this device ${new Date().toISOString().slice(0, 10)}. Not advice.\n` + rows.map((x) => x.map((y) => `"${y.replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "contribution-calendar.csv"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const inputs = (
    <>
      <Steps steps={["Income & surplus", "Goals", "Assumptions & priorities"]}>
        {(step, nav) => (<>
          {step === 0 && (<>
            <div className="fdl-grid-2">
              <MoneyField label="Household take-home / month" value={s.takeHome} onChange={(v) => set({ takeHome: v as number })} />
              <MoneyField label="Mandatory spending & EMIs / month" value={s.mandatory} onChange={(v) => set({ mandatory: v as number })} />
            </div>
            <Segmented legend="Monthly surplus" value={s.surplusMode} onChange={(v) => set({ surplusMode: v })} options={[{ value: "derive", label: "Income − spending" }, { value: "enter", label: "I'll enter it" }]} hint={s.surplusMode === "derive" ? `= ${formatINRCompact(Math.max(0, (s.takeHome ?? 0) - (s.mandatory ?? 0)))} a month` : undefined} />
            {s.surplusMode === "enter" && <MoneyField label="Surplus you can save / month" value={s.enteredSurplus} onChange={(v) => set({ enteredSurplus: v ?? 0 })} />}
            <PercentField label="Surplus grows by" hint="Per year" value={s.contributionGrowth} min={-0.2} max={0.3} onChange={(v) => set({ contributionGrowth: v ?? 0 })} />
            <div className="fdl-grid-2">
              <MoneyField label="Emergency reserve today" value={s.currentLiquid} onChange={(v) => set({ currentLiquid: v as number })} />
              <MoneyField label="Emergency reserve target" hint="Filled before goals" value={s.emergencyTarget} onChange={(v) => set({ emergencyTarget: v ?? 0 })} />
            </div>
            {nav}
          </>)}
          {step === 1 && (<>
            <div className="fdl-list">{s.goals.map((g) => <GoalCard key={g.id} g={g} onChange={(p) => set({ goals: s.goals.map((x) => (x.id === g.id ? { ...x, ...p } : x)) })} onRemove={() => set({ goals: s.goals.filter((x) => x.id !== g.id) })} />)}</div>
            {s.goals.length < 12 ? (
              <div className="fdl-btnrow">
                {["House", "Education", "Car", "Travel", "Wedding", "Other"].map((l) => <button key={l} type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ goals: [...s.goals, { id: uid(), label: l, amount: 5_00_000, inTodaysRupees: true, inflation: 0.06, years: 5, earmarked: 0, essential: false, priority: 3, minAcceptable: 0, flexYears: 2 }] })}>+ {l}</button>)}
                {!s.goals.some((g) => g.retirement) ? <button type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ goals: [...s.goals, { id: uid(), label: "Retirement", amount: 0, inTodaysRupees: true, inflation: 0.06, years: 25, earmarked: 0, essential: true, priority: 5, minAcceptable: 0, flexYears: 3, retirement: { mode: "income", monthlySpendToday: 50_000, yearsInRetirement: 25, postReturn: 0.07, otherIncomeToday: 0 } }] })}>+ Retirement</button> : null}
              </div>
            ) : <p className="fdl-field__hint">Up to 12 goals.</p>}
            {nav}
          </>)}
          {step === 2 && (<>
            <SelectField label="How to split money when it's short" value={s.policy} onChange={(v) => set({ policy: v as Policy })} options={(Object.keys(POLICY_LABEL) as Policy[]).map((p) => ({ value: p, label: POLICY_LABEL[p] }))} />
            <fieldset className="fdl-fieldset"><legend>Illustrative returns by time to goal (after tax)</legend>
              <div className="fdl-grid-2">
                <PercentField label="More than 7 years" value={s.classReturn.growth} min={-0.2} max={0.25} onChange={(v) => set({ classReturn: { ...s.classReturn, growth: v ?? 0 } })} />
                <PercentField label="3–7 years" value={s.classReturn.balanced} min={-0.2} max={0.25} onChange={(v) => set({ classReturn: { ...s.classReturn, balanced: v ?? 0 } })} />
              </div>
              <PercentField label="Under 3 years" value={s.classReturn.conservative} min={-0.2} max={0.2} onChange={(v) => set({ classReturn: { ...s.classReturn, conservative: v ?? 0 } })} />
            </fieldset>
            <Check label="When a goal is reached, move its contribution to other goals" checked={s.rollForward} onChange={(v) => set({ rollForward: v })} />
            <Disclosure summary="Volatility (simulation)">
              <div className="fdl-grid-2">
                <PercentField label="> 7 years" value={s.classVol.growth} min={0} max={0.5} onChange={(v) => set({ classVol: { ...s.classVol, growth: v ?? 0 } })} />
                <PercentField label="3–7 years" value={s.classVol.balanced} min={0} max={0.5} onChange={(v) => set({ classVol: { ...s.classVol, balanced: v ?? 0 } })} />
              </div>
              <PercentField label="< 3 years" value={s.classVol.conservative} min={0} max={0.3} onChange={(v) => set({ classVol: { ...s.classVol, conservative: v ?? 0 } })} />
            </Disclosure>
            {nav}
          </>)}
        </>)}
      </Steps>
      <DataControls toolId="multi-goal" api={api} assumptions={env.assumptions} limitations={env.limitations} summary={summary()} />
    </>
  );

  function summary() {
    if (!r) return "Add your goals to see which you can fund.";
    return `Under these assumptions you can fully fund ${r.selected.funded} of ${s.goals.length} goals with "${r.selected.label}"${r.selected.essentialAllFunded ? ", including all essential goals" : "; not all essential goals are funded"}.`;
  }

  let results: React.ReactNode;
  if (!r) results = <IssuesList issues={env.issues} />;
  else {
    const sel = r.selected;
    const baseSel = base.result?.selected;
    results = (
      <>
        <section className="fdl-summary" aria-label="Summary">
          <p className="fdl-eyebrow">Under your assumptions{whatIfActive ? " · with your what-if changes" : ""}</p>
          <p className="fdl-summary__lead">You can fully fund <strong>{sel.funded} of {s.goals.length}</strong> goals {sel.essentialAllFunded ? "— all essential goals included." : "— but not every essential goal."}</p>
          <p className="fdl-summary__body">Monthly surplus {formatINRCompact(r.surplus)}{r.reconcileNote ? ` (${r.reconcileNote})` : ""}. {sel.emergencyFilledMonth ? `Your emergency reserve fills first, by ${formatMonths(sel.emergencyFilledMonth)}.` : sel.emergencyFilledMonth === 0 ? "Your emergency reserve is already in place." : "Your emergency reserve doesn't fill within the plan."} Helping one goal can hurt another — the comparison below shows how each rule shares money.</p>
        </section>
        <Warnings warnings={env.warnings} />
        <Section title={`Your goals under "${sel.label}"`}>
          <BarList ariaLabel="Goal coverage" format={(v) => formatPct(v, 0)} highlight={undefined}
            rows={sel.outcomes.map((o) => ({ label: `${o.label}${o.essential ? " · essential" : ""}`, value: Math.min(o.coverage, 1.5), note: `${formatINRCompact(o.projected)} of ${formatINRCompact(o.target)} by ${formatMonths(o.dueMonth)}${o.shortfall > 1 ? ` · short ${formatINRCompact(o.shortfall)}` : ""}${!o.funded && o.meetsMinimum ? " · meets your minimum" : ""}` }))} />
          <DataTable spec={{ caption: "Contributions", columns: ["Goal", "Target (future ₹)", "First-year monthly", "Total contributed", "Projected", "Status"], rows: sel.outcomes.map((o) => [o.label, formatINRCompact(o.target), formatINRCompact(o.firstYearMonthly), formatINRCompact(o.totalContributed), formatINRCompact(o.projected), o.funded ? "Funded" : o.meetsMinimum ? "Minimum met" : "Short"]) }} />
          {sel.unallocated > 1 ? <p className="fdl-field__hint">Unallocated savings at the end: {formatINRCompact(sel.unallocated)} (money beyond what goals required{!s.rollForward ? ", plus contributions held back from completed goals" : ""}).</p> : null}
          <div className="fdl-btnrow"><button type="button" className="fdl-btn fdl-btn--small" onClick={downloadCalendar}>Download contribution calendar (CSV)</button></div>
        </Section>
        {r.retirementRunway ? (
          <Section title="Retirement cash flow">
            <div className="fdl-stats">
              <Stat label="Corpus at retirement" value={<Money v={r.retirementRunway.corpusAtRetirement} />} note={`target ${formatINRCompact(r.targets.find((t) => t.id === r.retirementRunway!.id)!.target)}`} />
              <Stat label="Lasts" value={formatMonths(r.retirementRunway.lastsMonths)} note={`needed ${formatMonths(r.retirementRunway.neededMonths)}`} />
            </div>
            <p className="fdl-field__hint">Assumes spending rises with inflation and the return after retiring stays constant — not a guarantee.</p>
          </Section>
        ) : null}
        <Section title="How each rule shares the money">
          <DataTable spec={{ caption: "Coverage by policy", columns: ["Goal", ...r.policies.map((p) => p.label)], rows: [...s.goals.map((g) => [g.label + (g.essential ? " *" : ""), ...r.policies.map((p) => formatPct(p.outcomes.find((o) => o.id === g.id)!.coverage, 0))]), ["Goals funded", ...r.policies.map((p) => `${p.funded}/${s.goals.length}`)], ["All essential funded", ...r.policies.map((p) => (p.essentialAllFunded ? "Yes" : "No"))]] }} />
          {r.policies.find((p) => p.weights) ? <p className="fdl-field__hint">Priority weights (first month): {Object.entries(r.policies.find((p) => p.weights)!.weights!).map(([id, w]) => `${s.goals.find((g) => g.id === id)?.label} ${formatPct(w, 0)}`).join(", ")}.</p> : null}
        </Section>
        <Section title="What would it take?">
          {!base.result?.selected.essentialAllFunded || base.result?.selected.funded !== s.goals.length ? (
            <Callout title="Smallest changes found" quiet>
              <ul>
                {base.result?.fixes.extraMonthlyForEssential != null && !base.result.selected.essentialAllFunded ? <li>Save about <strong>{formatINRCompact(base.result.fixes.extraMonthlyForEssential)}</strong> more a month to fund every essential goal.</li> : null}
                {base.result?.fixes.extraMonthlyForAll != null ? <li>Save about <strong>{formatINRCompact(base.result.fixes.extraMonthlyForAll)}</strong> more a month to fund every goal under this rule.</li> : null}
                {base.result?.fixes.delays.map((d) => <li key={d.id}>{d.yearsNeeded != null ? <>Delay <strong>{d.label}</strong> by {d.yearsNeeded} years.</> : <>{d.label}: delaying within its flexibility isn't enough.</>}</li>)}
                {base.result?.fixes.reduceToMinimum.map((l) => <li key={l}>Reduce <strong>{l}</strong> to your minimum acceptable amount.</li>)}
              </ul>
            </Callout>
          ) : <p>All goals are funded under these assumptions.</p>}
          <fieldset className="fdl-fieldset"><legend>Try changes (doesn't alter your inputs)</legend>
            <MoneyField label="Save more each month" value={wi.extra} onChange={(v) => setWi({ ...wi, extra: v ?? 0 })} slider={{ min: 0, max: 1_00_000, step: 1_000 }} />
            <div className="fdl-grid-2">
              <SelectField label="Defer a goal" value={wi.deferId} onChange={(v) => setWi({ ...wi, deferId: v })} options={[{ value: "", label: "None" }, ...s.goals.filter((g) => !g.retirement).map((g) => ({ value: g.id, label: g.label }))]} />
              <NumberField label="By" suffix="years" value={wi.deferYears} min={0} max={10} onChange={(v) => setWi({ ...wi, deferYears: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <PercentField label="Reduce all non-retirement targets by" value={wi.reducePct} min={0} max={0.5} onChange={(v) => setWi({ ...wi, reducePct: v ?? 0 })} />
              {s.goals.some((g) => g.retirement) ? <NumberField label="Retire later by" suffix="years" value={wi.retireDelta} min={-5} max={10} onChange={(v) => setWi({ ...wi, retireDelta: v ?? 0 })} /> : null}
            </div>
            {whatIfActive && baseSel ? <p role="status"><strong>Change:</strong> {sel.funded - baseSel.funded >= 0 ? "+" : ""}{sel.funded - baseSel.funded} goals funded; {sel.outcomes.map((o) => { const b = baseSel.outcomes.find((x) => x.id === o.id)!; const d = o.coverage - b.coverage; return Math.abs(d) > 0.005 ? `${o.label} ${d > 0 ? "+" : ""}${formatPct(d, 0)}` : null; }).filter(Boolean).join(", ") || "no coverage change"}.</p> : null}
            {whatIfActive ? <button type="button" className="fdl-btn fdl-btn--small" onClick={() => setWi({ extra: 0, deferId: "", deferYears: 0, reducePct: 0, retireDelta: 0 })}>Clear changes</button> : null}
          </fieldset>
        </Section>
        <Section title="Range of outcomes" sub="Optional: replays 1,000 return paths. Success is measured at each goal's due date, not at the end.">
          <div className="fdl-btnrow">
            <button type="button" className="fdl-btn fdl-btn--small fdl-btn--primary" onClick={runSim} disabled={sim.status === "running"}>{sim.status === "running" ? "Running…" : sim.data ? "Re-run" : "Run simulation"}</button>
            {sim.status === "running" ? <button type="button" className="fdl-btn fdl-btn--small" onClick={() => ctrl.current?.abort()}>Cancel</button> : null}
          </div>
          {sim.data ? (
            <div className={sim.status === "stale" ? "fdl-stale" : undefined}>
              {sim.status === "stale" ? <p className="fdl-field__hint"><strong>Out of date</strong> — re-run.</p> : null}
              <DataTable spec={{ caption: "Simulated goal success", columns: ["Goal", "Funded on time in"], rows: [...s.goals.map((g) => [g.label, `${sim.data!.perGoal[g.id] ?? 0} of ${sim.data!.runs} paths`]), ["All essential goals together", `${sim.data.allEssential} of ${sim.data.runs} paths`]] }} />
              <p className="fdl-field__hint">Seed {sim.data.seed}. Contributions adjust each month to what's required, so outcomes cluster near targets unless returns fall short late. One market factor drives all classes (no diversification benefit assumed). Model outcomes, not probabilities.</p>
            </div>
          ) : null}
        </Section>
        <Section title="Next steps"><Checklist items={["Keep the emergency reserve separate from goal money.", "Revisit priorities if a goal is essential but unfunded.", "Review once a year and after any income change.", "Match each goal's money to its time horizon."]} /></Section>
        <Disclosure summary="Assumptions and method"><AssumptionsTable items={env.assumptions} /></Disclosure>
        <RelatedTools current="multi-goal" ids={["windfall", "emergency-fund", "family-support"]} onNavigate={props.onNavigate} />
        <ToolFooter limitations={env.limitations} />
        <MobileSummaryBar text={`${sel.funded} of ${s.goals.length} goals funded`} />
      </>
    );
  }
  return <ToolShell eyebrow="Money & life goals" title="Can I afford all my goals?" lede="When your monthly surplus is limited, see which goals you can fund — and which trade-offs matter least to you." demoBanner={api.isDemo} inputs={inputs} results={results} headless={props.headless} />;
}
