import React, { useMemo, useState } from "react";
import { runT09, T09_DEMO, formatINRCompact, type FSInput, type Dependent, type Arrangement } from "@fdl/finance-engine";
import { MoneyField, NumberField, PercentField, Check, SelectField } from "../components/fields";
import { Section, Disclosure, OptionCards, IssuesList, Warnings, AssumptionsTable, Checklist, Steps, ToolFooter, Callout } from "../components/layout";
import { ToolShell, DataControls, MobileSummaryBar } from "../components/shell";
import { ChartFrame, LineChart, Legend, DataTable } from "../charts/charts";
import { Money } from "../components/money";
import { useToolState } from "../hooks/useToolState";
import { RelatedTools, type ToolUIProps } from "../registry-ui";

const BLANK: FSInput = { ...T09_DEMO, takeHome: null as any, essentials: null as any, dependents: [] };
const uid = () => Math.random().toString(36).slice(2, 8);
const PRESETS: Record<string, Omit<Arrangement, "id">> = {
  "Live separately, send support": { label: "Live separately, send support", upfront: 0, monthlyHousing: 30_000, dependentHousingSaved: 0, sharedSavings: 0, caregiverMonthly: 0, commuteMonthly: 0, incomeChange: 0, ownershipShareOfAsset: 0, independence: 5, proximity: 2, accessibility: 2, privacy: 5 },
  "Rent near family": { label: "Rent near family", upfront: 60_000, monthlyHousing: 33_000, dependentHousingSaved: 0, sharedSavings: 0, caregiverMonthly: 0, commuteMonthly: 3_000, incomeChange: 0, ownershipShareOfAsset: 0, independence: 4, proximity: 4, accessibility: 3, privacy: 4 },
  "Shared multigenerational home": { label: "Shared multigenerational home", upfront: 1_50_000, monthlyHousing: 45_000, dependentHousingSaved: 12_000, sharedSavings: 6_000, caregiverMonthly: 0, commuteMonthly: 2_000, incomeChange: 0, ownershipShareOfAsset: 0, independence: 2, proximity: 5, accessibility: 4, privacy: 2 },
  "Retrofit current home for access": { label: "Retrofit current home for access", upfront: 4_00_000, monthlyHousing: 30_000, dependentHousingSaved: 12_000, sharedSavings: 6_000, caregiverMonthly: 0, commuteMonthly: 0, incomeChange: 0, ownershipShareOfAsset: 0, independence: 3, proximity: 5, accessibility: 5, privacy: 3 },
  "Paid caregiver, live separately": { label: "Paid caregiver, live separately", upfront: 0, monthlyHousing: 30_000, dependentHousingSaved: 0, sharedSavings: 0, caregiverMonthly: 18_000, commuteMonthly: 0, incomeChange: 0, ownershipShareOfAsset: 0, independence: 5, proximity: 2, accessibility: 4, privacy: 5 },
};

function DependentCard({ d, onChange, onRemove }: { d: Dependent; onChange: (p: Partial<Dependent>) => void; onRemove: () => void }) {
  return (
    <div className="fdl-item">
      <div className="fdl-item__head"><strong>{d.label}</strong><button type="button" className="fdl-btn fdl-btn--ghost fdl-btn--small" onClick={onRemove}>Remove</button></div>
      <div className="fdl-grid-2">
        <MoneyField label="Their living costs / month" value={d.monthlyNeed} onChange={(v) => onChange({ monthlyNeed: v ?? 0 })} />
        <MoneyField label="Healthcare / month" hint="Incl. insurance and contingency" value={d.healthcareMonthly} onChange={(v) => onChange({ healthcareMonthly: v ?? 0 })} />
      </div>
      <div className="fdl-grid-2">
        <MoneyField label="Their reliable income / month" hint="Pension, rent, interest" value={d.ownIncome} onChange={(v) => onChange({ ownIncome: v ?? 0 })} />
        <PercentField label="Care cost inflation" value={d.careInflation} min={0} max={0.2} onChange={(v) => onChange({ careInflation: v ?? 0 })} />
      </div>
      <Check label="Their income rises with inflation" checked={d.incomeInflationLinked} onChange={(v) => onChange({ incomeInflationLinked: v })} />
      <NumberField label="Support needed for" suffix="years" value={d.supportYears} min={1} max={50} onChange={(v) => onChange({ supportYears: v ?? 1 })} />
      <Disclosure summary="Siblings, savings and care changes">
        <div className="fdl-grid-2">
          <MoneyField label="Sibling / other contribution / month" value={d.sibling.monthly} onChange={(v) => onChange({ sibling: { ...d.sibling, monthly: v ?? 0 } })} />
          <NumberField label="Until year" placeholder="ongoing" value={d.sibling.endsYear} min={1} max={50} onChange={(v) => onChange({ sibling: { ...d.sibling, endsYear: v } })} />
        </div>
        <Check label="That contribution is reliable" checked={d.sibling.reliable} onChange={(v) => onChange({ sibling: { ...d.sibling, reliable: v } })} />
        <MoneyField label="Their own savings" value={d.ownSavings} onChange={(v) => onChange({ ownSavings: v ?? 0 })} />
        <Check label="They'll use their savings before you help" checked={d.useOwnSavingsFirst} onChange={(v) => onChange({ useOwnSavingsFirst: v })} />
        {d.careSteps.map((c, k) => (
          <div key={k} className="fdl-grid-2">
            <NumberField label="Care needs rise from year" value={c.year} min={1} max={50} onChange={(v) => onChange({ careSteps: d.careSteps.map((x, j) => (j === k ? { ...x, year: v ?? 1 } : x)) })} />
            <MoneyField label="By / month (today's ₹)" value={c.extraMonthly} onChange={(v) => onChange({ careSteps: d.careSteps.map((x, j) => (j === k ? { ...x, extraMonthly: v ?? 0 } : x)) })} />
          </div>
        ))}
        <button type="button" className="fdl-btn fdl-btn--small" onClick={() => onChange({ careSteps: [...d.careSteps, { year: 5, extraMonthly: 10_000 }] })}>+ Care increase</button>
      </Disclosure>
    </div>
  );
}

export default function T09FamilySupport(props: ToolUIProps) {
  const api = useToolState<FSInput>("family-support", T09_DEMO, BLANK, props.initialInputs as Partial<FSInput> | undefined);
  const s = api.state, set = api.set;
  const [stress, setStress] = useState<"" | "care" | "early" | "sibling" | "job">("");
  const eff = useMemo<FSInput>(() => ({ ...s, stress: stress === "care" ? { careHigher: true } : stress === "early" ? { earlyRetireYears: 5 } : stress === "sibling" ? { siblingStops: true } : stress === "job" ? { careHigher: true, jobLossMonths: 9 } : null }), [s, stress]);
  const env = useMemo(() => runT09(eff), [eff]);
  const r = env.result;

  const inputs = (
    <>
      <Steps steps={["Your household", "Family you support", "Living arrangements", "Assumptions"]}>
        {(step, nav) => (<>
          {step === 0 && (<>
            <div className="fdl-grid-2">
              <MoneyField label="Your take-home / month" value={s.takeHome} onChange={(v) => set({ takeHome: v as number })} />
              <MoneyField label="Your essential spending / month" hint="Excluding housing" value={s.essentials} onChange={(v) => set({ essentials: v as number })} />
            </div>
            <div className="fdl-grid-2">
              <MoneyField label="Liquid savings" value={s.liquid} onChange={(v) => set({ liquid: v ?? 0 })} />
              <MoneyField label="Investments" value={s.investments} onChange={(v) => set({ investments: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <NumberField label="Years to your retirement" value={s.yearsToRetirement} min={1} max={45} onChange={(v) => set({ yearsToRetirement: v ?? 1 })} />
              <MoneyField label="Retirement target (today's ₹)" value={s.retirementTargetToday} onChange={(v) => set({ retirementTargetToday: v ?? 0 })} />
            </div>
            <MoneyField label="Already saved for retirement" value={s.retirementSavingsNow} onChange={(v) => set({ retirementSavingsNow: v ?? 0 })} />
            <div className="fdl-grid-2">
              <MoneyField label="Children's education (today's ₹)" value={s.educationTargetToday} onChange={(v) => set({ educationTargetToday: v ?? 0 })} />
              <NumberField label="Needed in" suffix="years" value={s.educationYears} min={0} max={30} onChange={(v) => set({ educationYears: v ?? 0 })} />
            </div>
            {nav}
          </>)}
          {step === 1 && (<>
            <p className="fdl-field__hint">Use any label (e.g. "Parents"). No names, health details or identifying information are needed.</p>
            <div className="fdl-list">{s.dependents.map((d) => <DependentCard key={d.id} d={d} onChange={(p) => set({ dependents: s.dependents.map((x) => (x.id === d.id ? { ...x, ...p } : x)) })} onRemove={() => set({ dependents: s.dependents.filter((x) => x.id !== d.id) })} />)}</div>
            <div className="fdl-btnrow">
              {["Parents", "Parent", "In-laws", "Adult child", "Other relative"].map((l) => <button key={l} type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ dependents: [...s.dependents, { ...T09_DEMO.dependents[0], id: uid(), label: l, careSteps: [], sibling: { monthly: 0, reliable: false, endsYear: null } }] })}>+ {l}</button>)}
            </div>
            <div className="fdl-grid-2">
              <MoneyField label="Minimum support you'll give / month" value={s.minCommitment} onChange={(v) => set({ minCommitment: v ?? 0 })} />
              <MoneyField label="Optional extra / month" value={s.extraSupport} onChange={(v) => set({ extraSupport: v ?? 0 })} />
            </div>
            {nav}
          </>)}
          {step === 2 && (<>
            {s.arrangements.map((a) => (
              <div key={a.id} className="fdl-item">
                <div className="fdl-item__head"><strong>{a.label}</strong>{s.arrangements.length > 1 ? <button type="button" className="fdl-btn fdl-btn--ghost fdl-btn--small" onClick={() => set({ arrangements: s.arrangements.filter((x) => x.id !== a.id) })}>Remove</button> : null}</div>
                <div className="fdl-grid-2">
                  <MoneyField label="Your housing cost / month" value={a.monthlyHousing} onChange={(v) => set({ arrangements: s.arrangements.map((x) => (x.id === a.id ? { ...x, monthlyHousing: v ?? 0 } : x)) })} />
                  <MoneyField label="One-off cost" hint="Moving, retrofit, deposit" value={a.upfront} onChange={(v) => set({ arrangements: s.arrangements.map((x) => (x.id === a.id ? { ...x, upfront: v ?? 0 } : x)) })} />
                </div>
                <div className="fdl-grid-2">
                  <MoneyField label="Their housing cost saved / month" value={a.dependentHousingSaved} onChange={(v) => set({ arrangements: s.arrangements.map((x) => (x.id === a.id ? { ...x, dependentHousingSaved: v ?? 0 } : x)) })} />
                  <MoneyField label="Shared costs saved / month" value={a.sharedSavings} onChange={(v) => set({ arrangements: s.arrangements.map((x) => (x.id === a.id ? { ...x, sharedSavings: v ?? 0 } : x)) })} />
                </div>
                <div className="fdl-grid-2">
                  <MoneyField label="Caregiver / month" value={a.caregiverMonthly} onChange={(v) => set({ arrangements: s.arrangements.map((x) => (x.id === a.id ? { ...x, caregiverMonthly: v ?? 0 } : x)) })} />
                  <MoneyField label="Commute / time cost / month" value={a.commuteMonthly} onChange={(v) => set({ arrangements: s.arrangements.map((x) => (x.id === a.id ? { ...x, commuteMonthly: v ?? 0 } : x)) })} />
                </div>
                <MoneyField label="Change to your take-home / month" hint="e.g. − for reduced hours" allowNegative value={a.incomeChange} onChange={(v) => set({ arrangements: s.arrangements.map((x) => (x.id === a.id ? { ...x, incomeChange: v ?? 0 } : x)) })} />
                <Disclosure summary="How you rate it (1–5, not scored)">
                  <div className="fdl-grid-2">
                    {(["independence", "proximity", "accessibility", "privacy"] as const).map((k) => <SelectField key={k} label={k[0].toUpperCase() + k.slice(1)} value={String(a[k])} onChange={(v) => set({ arrangements: s.arrangements.map((x) => (x.id === a.id ? { ...x, [k]: Number(v) } : x)) })} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }))} />)}
                  </div>
                </Disclosure>
              </div>
            ))}
            <div className="fdl-btnrow">{Object.keys(PRESETS).filter((k) => !s.arrangements.some((a) => a.label === k)).map((k) => <button key={k} type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ arrangements: [...s.arrangements, { ...PRESETS[k], id: uid() }] })}>+ {k}</button>)}</div>
            {nav}
          </>)}
          {step === 3 && (<>
            <div className="fdl-grid-2">
              <PercentField label="Your income growth" value={s.incomeGrowth} min={-0.2} max={0.3} onChange={(v) => set({ incomeGrowth: v ?? 0 })} />
              <PercentField label="General inflation" value={s.inflation} min={0} max={0.2} onChange={(v) => set({ inflation: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <PercentField label="Investment return (after tax)" value={s.investReturn} min={-0.5} max={0.3} onChange={(v) => set({ investReturn: v ?? 0 })} />
              <PercentField label="Discount rate for totals" value={s.discountRate} min={0} max={0.3} onChange={(v) => set({ discountRate: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <NumberField label="Horizon" suffix="years" value={s.horizonYears} min={1} max={50} onChange={(v) => set({ horizonYears: v ?? 1 })} />
              <MoneyField label="Cash reserve to keep" value={s.cashReserve} onChange={(v) => set({ cashReserve: v ?? 0 })} />
            </div>
            {nav}
          </>)}
        </>)}
      </Steps>
      <DataControls toolId="family-support" api={api} assumptions={env.assumptions} limitations={env.limitations} summary={summary()} />
    </>
  );

  function summary() {
    if (!r) return "Describe the support you give to compare arrangements.";
    const ok = r.arrangements.filter((a) => a.commitmentMissedMonths === 0 && a.retirementShortfall <= 1 && a.educationShortfall <= 1);
    return ok.length ? `${ok.map((a) => a.label).join(", ")} keep${ok.length === 1 ? "s" : ""} your support commitment and your own goals on track under these assumptions.` : "No arrangement fully protects both your support commitment and your own goals under these assumptions.";
  }

  let results: React.ReactNode;
  if (!r) results = <IssuesList issues={env.issues} />;
  else {
    const arr = r.arrangements;
    const showLines = arr.slice(0, 3);
    results = (
      <>
        <section className="fdl-summary" aria-label="Summary">
          <p className="fdl-eyebrow">Under your assumptions{stress ? " · stress test on" : ""}</p>
          <p className="fdl-summary__lead">{summary()}</p>
          <p className="fdl-summary__body">Financial feasibility and family preferences are shown separately. A cheaper arrangement isn't a better one — that's yours to weigh.</p>
        </section>
        <Warnings warnings={env.warnings} />
        <Section title="Arrangements compared">
          <OptionCards cards={arr.map((a) => ({
            id: a.id, title: a.label, tags: [...(a.commitmentMissedMonths ? ["Misses commitment"] : []), ...(a.retirementShortfall > 1 ? ["Retirement short"] : []), ...(a.educationShortfall > 1 ? ["Education short"] : [])],
            big: <Money v={a.totalSupportPV} />, bigLabel: `Total support, today's value (${formatINRCompact(a.totalSupport)} nominal)`,
            rows: [
              { label: "Extra housing vs separate", value: <Money v={a.incrementalHousing} /> },
              { label: "Retirement shortfall", value: <Money v={a.retirementShortfall} /> },
              { label: "Education shortfall", value: <Money v={a.educationShortfall} /> },
              { label: "Lowest accessible money", value: <Money v={a.minCash} /> },
              { label: "Could add / month", value: a.affordableExtra == null ? "None" : <Money v={a.affordableExtra} /> },
            ],
            note: `Your ratings — independence ${a.ratings.independence}, proximity ${a.ratings.proximity}, accessibility ${a.ratings.accessibility}, privacy ${a.ratings.privacy} (out of 5).`,
          }))} />
        </Section>
        <Section title="Stress test">
          <div className="fdl-btnrow" role="group" aria-label="Stress scenarios">
            {([["care", "Care costs 30% higher"], ["sibling", "Sibling support stops"], ["early", "You retire 5 years early"], ["job", "Care shock + 9 months without income"]] as const).map(([k, l]) => <button key={k} type="button" className="fdl-btn fdl-btn--small" aria-pressed={stress === k} onClick={() => setStress(stress === k ? "" : k)}>{l}</button>)}
          </div>
        </Section>
        <Section title="Two-household cash flow, month 1">
          <DataTable spec={{ caption: "Month 1 flows", columns: ["", ...arr.map((a) => a.label)], rows: [
            ["Your take-home", ...arr.map((a) => formatINRCompact(a.firstMonth.yourIncome))],
            ["Your essentials", ...arr.map((a) => formatINRCompact(-a.firstMonth.essentials))],
            ["Your housing", ...arr.map((a) => formatINRCompact(-a.firstMonth.housing))],
            ["Caregiver & commute", ...arr.map((a) => formatINRCompact(-a.firstMonth.caregiver))],
            ["Shared savings", ...arr.map((a) => formatINRCompact(a.firstMonth.shared))],
            ["Support to family", ...arr.map((a) => formatINRCompact(-a.firstMonth.support))],
            ["= Your surplus", ...arr.map((a) => formatINRCompact(a.firstMonth.surplus))],
            ["Family's need", ...arr.map((a) => formatINRCompact(a.firstMonth.dependentNeed))],
            ["Family's own income", ...arr.map((a) => formatINRCompact(a.firstMonth.dependentIncome))],
            ["Sibling contribution (reliable)", ...arr.map((a) => formatINRCompact(a.firstMonth.sibling))],
          ] }} />
        </Section>
        <Section title="Support over time">
          <ChartFrame title="Support you pay each year" table={{ caption: "Support by year", columns: ["Year", ...showLines.map((a) => a.label)], rows: showLines[0].supportByYear.map((y, k) => [`Yr ${y.year}`, ...showLines.map((a) => formatINRCompact(a.supportByYear[k]?.support ?? 0))]) }}
            legend={<Legend items={showLines.map((a, k) => ({ label: a.label, style: (["solid", "dash", "dot"] as const)[k], k }))} />}>
            <LineChart ariaLabel="Support per year" xFormat={(x) => `Y${x}`} series={showLines.map((a) => ({ id: a.id, label: a.label, points: a.supportByYear.map((y) => ({ x: y.year, y: y.support })) }))} />
          </ChartFrame>
          {arr.length > 3 ? <p className="fdl-field__hint">Chart shows the first three arrangements; the table view lists them too.</p> : null}
        </Section>
        <Section title="Care-cost sensitivity" sub="Retirement shortfall under each change.">
          <DataTable spec={{ caption: "Sensitivity", columns: ["Change", ...arr.map((a) => a.label)], rows: [["As entered", ...arr.map((a) => formatINRCompact(a.retirementShortfall))], ...r.sensitivity.map((x) => [x.label, ...arr.map((a) => formatINRCompact(x.byArrangement[a.id]))])] }} />
        </Section>
        {!r.feasibleMinimum ? <Callout title="Ways to close the gap"><ul><li>Ask siblings or other family to share a fixed, reliable amount.</li><li>Consider a shared arrangement that saves on housing for both households.</li><li>Reduce discretionary spending or delay a home purchase.</li><li>Lower the minimum temporarily and revisit after income changes.</li></ul></Callout> : null}
        <Section title="Next steps"><Checklist items={["Agree contributions with siblings in writing, with dates.", "Check health insurance cover, waiting periods and exclusions for your family.", "Keep your own emergency reserve separate from money for family.", "Revisit as care needs change."]} /></Section>
        <Disclosure summary="Assumptions and method"><AssumptionsTable items={env.assumptions} /></Disclosure>
        <RelatedTools current="family-support" ids={["multi-goal", "buy-rent-wait", "emergency-fund"]} onNavigate={props.onNavigate} />
        <ToolFooter limitations={env.limitations} />
        <MobileSummaryBar text={r.feasibleMinimum ? "Commitment feasible" : "Commitment not feasible"} />
      </>
    );
  }
  return <ToolShell eyebrow="Money & life goals" title="Supporting family while planning my own future" lede="Meet support obligations without losing sight of your own essential goals — and compare living arrangements honestly." demoBanner={api.isDemo} inputs={inputs} results={results} headless={props.headless} />;
}
