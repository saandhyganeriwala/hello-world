import React, { useMemo, useState } from "react";
import { runT06, T06_DEMO, formatINRCompact, formatINR, formatPct, type TaxRegimeInput, type PersonInput } from "@fdl/finance-engine";
import { MoneyField, NumberField, PercentField, Segmented, SelectField, Check } from "../components/fields";
import { Section, Disclosure, IssuesList, Warnings, AssumptionsTable, Checklist, Steps, ToolFooter, Callout, Stat } from "../components/layout";
import { ToolShell, DataControls, MobileSummaryBar } from "../components/shell";
import { ChartFrame, LineChart, Legend, DataTable } from "../charts/charts";
import { Money } from "../components/money";
import { useToolState } from "../hooks/useToolState";
import { RelatedTools, type ToolUIProps } from "../registry-ui";

const BLANK: TaxRegimeInput = { ...T06_DEMO, persons: [{ ...T06_DEMO.persons[0], grossSalary: null as any, basicPlusDA: 0, interestPaid: 0, principalRepaid: 0, deduction80COther: 0, deduction80D: 0, otherIncome: 0 }] };
const OFFICIAL = "https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/income-and-tax-estimator-um";

function PersonFields({ p, onChange, showShare }: { p: PersonInput; onChange: (x: Partial<PersonInput>) => void; showShare: boolean }) {
  return (
    <>
      <div className="fdl-grid-2">
        <MoneyField label="Gross salary / year" hint="Incl. allowances and employer NPS" value={p.grossSalary} onChange={(v) => onChange({ grossSalary: v as number })} />
        <MoneyField label="Basic + DA / year" value={p.basicPlusDA} onChange={(v) => onChange({ basicPlusDA: v ?? 0 })} />
      </div>
      <SelectField label="Age" value={p.ageBand} onChange={(v) => onChange({ ageBand: v })} options={[{ value: "below60", label: "Below 60" }, { value: "60to79", label: "60–79" }, { value: "80plus", label: "80 or more" }]} />
      <div className="fdl-grid-2">
        <MoneyField label="Interest paid this year (your share)" hint="From the interest certificate" value={p.interestPaid} onChange={(v) => onChange({ interestPaid: v ?? 0 })} />
        <MoneyField label="Principal repaid (your share)" value={p.principalRepaid} onChange={(v) => onChange({ principalRepaid: v ?? 0 })} />
      </div>
      {showShare ? <PercentField label="Ownership share" value={p.ownershipShare} min={0} max={1} onChange={(v) => onChange({ ownershipShare: v ?? 0 })} /> : null}
      <Disclosure summary="Other income and deductions">
        <div className="fdl-grid-2">
          <MoneyField label="Other income (interest etc.)" value={p.otherIncome} onChange={(v) => onChange({ otherIncome: v ?? 0 })} />
          <MoneyField label="HRA received / year" value={p.hraReceived} onChange={(v) => onChange({ hraReceived: v ?? 0 })} />
        </div>
        <div className="fdl-grid-2">
          <MoneyField label="80C-type, excl. home-loan principal" hint="PF, PPF, ELSS, insurance, tuition" value={p.deduction80COther} onChange={(v) => onChange({ deduction80COther: v ?? 0 })} />
          <MoneyField label="Health insurance (eligible)" value={p.deduction80D} onChange={(v) => onChange({ deduction80D: v ?? 0 })} />
        </div>
        <div className="fdl-grid-2">
          <MoneyField label="Own NPS (extra ₹50k slot)" value={p.deduction80CCD1B} onChange={(v) => onChange({ deduction80CCD1B: v ?? 0 })} />
          <MoneyField label="Employer NPS contribution" value={p.employerNps} onChange={(v) => onChange({ employerNps: v ?? 0 })} />
        </div>
        <div className="fdl-grid-2">
          <MoneyField label="Professional tax" value={p.professionalTax} onChange={(v) => onChange({ professionalTax: v ?? 0 })} />
          <MoneyField label="Other eligible old-regime deductions" value={p.otherOldDeductions} onChange={(v) => onChange({ otherOldDeductions: v ?? 0 })} />
        </div>
        <MoneyField label="Rent you pay while owning" hint="e.g. home let out and you rent elsewhere" value={p.rentPaidWithHome} onChange={(v) => onChange({ rentPaidWithHome: v ?? 0 })} />
        <Check label="I've confirmed eligibility for the legacy extra interest deduction (first-home loans sanctioned 2019–22)" checked={p.eligibleAdditionalInterest} onChange={(v) => onChange({ eligibleAdditionalInterest: v })} />
      </Disclosure>
    </>
  );
}

export default function T06TaxRegime(props: ToolUIProps) {
  const api = useToolState<TaxRegimeInput>("tax-regime-home-loan", T06_DEMO, BLANK, props.initialInputs as Partial<TaxRegimeInput> | undefined);
  const s = api.state, set = api.set;
  const [toggles, setToggles] = useState<Set<string>>(new Set());
  const eff = useMemo<TaxRegimeInput>(() => {
    let x = s;
    if (toggles.has("salary")) x = { ...x, persons: x.persons.map((p) => ({ ...p, grossSalary: p.grossSalary * 1.1, basicPlusDA: p.basicPlusDA * 1.1, hraReceived: p.hraReceived * 1.1 })) };
    if (toggles.has("norent")) x = { ...x, counterfactual: "same" };
    if (toggles.has("extra")) x = { ...x, persons: x.persons.map((p, k) => (k === 0 ? { ...p, deduction80CCD1B: Math.min(50_000, p.deduction80CCD1B + 50_000) } : p)) };
    return x;
  }, [s, toggles]);
  const env = useMemo(() => runT06(eff), [eff]);
  const r = env.result;
  const tog = (k: string) => setToggles((p) => { const n = new Set(p); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const setPerson = (k: number, p: Partial<PersonInput>) => set({ persons: s.persons.map((x, j) => (j === k ? { ...x, ...p } : x)) });

  const inputs = (
    <>
      <Steps steps={["Tax year & you", "The property", "Comparison"]}>
        {(step, nav) => (<>
          {step === 0 && (<>
            <SelectField label="Tax year" value={s.ruleSetId} onChange={(v) => set({ ruleSetId: v })} options={[{ value: "IN-FY2025-26", label: "FY 2025–26 (AY 2026–27) — Income-tax Act, 1961" }, { value: "IN-TY2026-27", label: "Tax year 2026–27 — Income-tax Act, 2025" }]} />
            <div className="fdl-grid-2">
              <SelectField label="Residency" value={s.residency} onChange={(v) => set({ residency: v })} options={[{ value: "resident", label: "Resident" }, { value: "non-resident", label: "Non-resident (not supported)" }]} />
              <SelectField label="Income type" value={s.incomeType} onChange={(v) => set({ incomeType: v })} options={[{ value: "salaried", label: "Salary / pension" }, { value: "business", label: "Business / profession (not supported)" }]} />
            </div>
            <p className="fdl-field__hint">Supported: resident salaried individuals, slab-rate income. No PAN, employer or documents needed.</p>
            <PersonFields p={s.persons[0]} showShare={s.persons.length > 1} onChange={(p) => setPerson(0, p)} />
            {nav}
          </>)}
          {step === 1 && (<>
            <SelectField label="How the property is used" value={s.property.use} onChange={(v) => set({ property: { ...s.property, use: v } })} options={[{ value: "self-occupied", label: "Self-occupied" }, { value: "let-out", label: "Let out" }, { value: "deemed-let-out", label: "Deemed let out (more than two self-occupied)" }, { value: "under-construction", label: "Under construction" }]} />
            {s.property.use === "let-out" || s.property.use === "deemed-let-out" ? (
              <div className="fdl-grid-2">
                <MoneyField label={s.property.use === "let-out" ? "Rent receivable / year" : "Expected rent / year"} value={s.property.annualRent} onChange={(v) => set({ property: { ...s.property, annualRent: v ?? 0 } })} />
                <MoneyField label="Municipal tax paid / year" value={s.property.municipalTax} onChange={(v) => set({ property: { ...s.property, municipalTax: v ?? 0 } })} />
              </div>
            ) : null}
            <Disclosure summary="Pre-construction interest">
              <MoneyField label="Total interest paid before completion" value={s.property.preConstructionInterest} onChange={(v) => set({ property: { ...s.property, preConstructionInterest: v ?? 0 } })} />
              <NumberField label="This is year … after completion" hint="1 = year of completion; instalments run for years 1–5" value={s.property.yearOfCompletionIndex} min={0} max={20} onChange={(v) => set({ property: { ...s.property, yearOfCompletionIndex: Math.round(v ?? 0) } })} />
            </Disclosure>
            {s.persons.length > 1 ? (
              <div className="fdl-item"><div className="fdl-item__head"><strong>Co-borrower</strong><button type="button" className="fdl-btn fdl-btn--ghost fdl-btn--small" onClick={() => set({ persons: s.persons.slice(0, 1).map((p) => ({ ...p, ownershipShare: 1 })) })}>Remove</button></div><PersonFields p={s.persons[1]} showShare onChange={(p) => setPerson(1, p)} /></div>
            ) : <button type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ persons: [{ ...s.persons[0], ownershipShare: 0.5 }, { ...T06_DEMO.persons[0], label: "Co-borrower", ownershipShare: 0.5, interestPaid: 0, principalRepaid: 0 }] })}>+ Add co-borrower / co-owner</button>}
            {nav}
          </>)}
          {step === 2 && (<>
            <Segmented legend="Without the home loan, you would…" value={s.counterfactual} onChange={(v) => set({ counterfactual: v })} options={[{ value: "rent", label: "Rent a home" }, { value: "same", label: "Same, minus property" }]} />
            {s.counterfactual === "rent" ? (
              <>
                <MoneyField label="Rent you'd pay / year" value={s.counterfactualRent} onChange={(v) => set({ counterfactualRent: v ?? 0 })} />
                <Check label="City qualifies for 50% HRA (FY 2025–26: Delhi, Mumbai, Kolkata, Chennai)" checked={s.counterfactualHraCityFifty} onChange={(v) => set({ counterfactualHraCityFifty: v })} />
              </>
            ) : null}
            <fieldset className="fdl-fieldset"><legend>Projection</legend>
              <div className="fdl-grid-2">
                <MoneyField label="Loan balance now" value={s.projection.loanBalance} onChange={(v) => set({ projection: { ...s.projection, loanBalance: v } })} placeholder="optional" />
                <PercentField label="Loan rate" value={s.projection.loanRate} min={0} max={0.25} onChange={(v) => set({ projection: { ...s.projection, loanRate: v ?? 0 } })} />
              </div>
              <div className="fdl-grid-2">
                <NumberField label="Years left" value={s.projection.remainingYears} min={1} max={30} onChange={(v) => set({ projection: { ...s.projection, remainingYears: v ?? 1 } })} />
                <PercentField label="Salary growth" value={s.projection.salaryGrowth} min={-0.2} max={0.3} onChange={(v) => set({ projection: { ...s.projection, salaryGrowth: v ?? 0 } })} />
              </div>
            </fieldset>
            {nav}
          </>)}
        </>)}
      </Steps>
      <DataControls toolId="tax-regime-home-loan" api={api} assumptions={env.assumptions} limitations={env.limitations} ruleSet={r?.ruleSet.id} summary={summary()} />
    </>
  );

  function summary() {
    if (!r) return "Enter your salary and loan details to compare regimes.";
    if (!r.supported) return "Exact figures aren't available for this case; see the manual estimate.";
    return `Lower total tax with the home loan: ${r.totals.best} regime (${formatINRCompact(Math.min(r.totals.oldWith, r.totals.newWith))}). The loan reduces tax by ${formatINRCompact(r.totals.benefitOld)} in the old regime and ${formatINRCompact(r.totals.benefitNew)} in the new.`;
  }

  let results: React.ReactNode;
  if (!r) results = <IssuesList issues={env.issues} />;
  else {
    const rsBanner = (
      <div className="fdl-callout" role="note">
        <div className="fdl-callout__title"><span className="fdl-badge">{r.ruleSet.reviewStatus === "professionally-reviewed" ? "Reviewed" : "Draft"}</span> {r.ruleSet.label}</div>
        <div>{r.ruleSet.reviewNote} Last checked {r.ruleSet.lastVerified}. Compare with the <a href={OFFICIAL} target="_blank" rel="noopener noreferrer">official Income and Tax Estimator</a>.</div>
      </div>
    );
    if (!r.supported) {
      const m = r.manualEstimate!;
      results = (
        <>
          {rsBanner}
          <Callout title="This case isn't supported for exact calculation"><ul>{r.unsupportedReasons.map((x) => <li key={x}>{x}</li>)}</ul></Callout>
          <Section title="Manual estimate (approximate)" sub="Enter only deductions you're confident are eligible.">
            <div className="fdl-grid-2">
              <PercentField label="Marginal rate, old regime" value={s.manual.marginalOld} min={0} max={0.43} onChange={(v) => set({ manual: { ...s.manual, marginalOld: v ?? 0 } })} />
              <PercentField label="Marginal rate, new regime" value={s.manual.marginalNew} min={0} max={0.43} onChange={(v) => set({ manual: { ...s.manual, marginalNew: v ?? 0 } })} />
            </div>
            <div className="fdl-grid-2">
              <MoneyField label="Deductible interest, old" value={s.manual.deductibleInterestOld} onChange={(v) => set({ manual: { ...s.manual, deductibleInterestOld: v ?? 0 } })} />
              <MoneyField label="Deductible interest, new" value={s.manual.deductibleInterestNew} onChange={(v) => set({ manual: { ...s.manual, deductibleInterestNew: v ?? 0 } })} />
            </div>
            <MoneyField label="Principal within unused 80C room" value={s.manual.principalInRoom} onChange={(v) => set({ manual: { ...s.manual, principalInRoom: v ?? 0 } })} />
            <div className="fdl-stats"><Stat label="Approx. saving, old" value={<Money v={m.benefitOld} />} /><Stat label="Approx. saving, new" value={<Money v={m.benefitNew} />} /></div>
            <p className="fdl-field__hint">{m.note}</p>
          </Section>
          <ToolFooter limitations={env.limitations} ruleSet={r.ruleSet.id} />
        </>
      );
    } else {
      const T = r.totals;
      const p0 = r.persons[0];
      const winner = T.oldWith < T.newWith ? "Old regime" : T.newWith < T.oldWith ? "New regime" : "Either (equal)";
      const benefitBest = T.oldWith < T.newWith ? T.benefitOld : T.benefitNew;
      const cell = (v: number, best: boolean) => `${formatINR(v)}${best ? " ✓" : ""}`;
      const be = r.oldWinsAtExtraDeductions;
      results = (
        <>
          {rsBanner}
          <section className="fdl-summary" aria-label="Summary">
            <p className="fdl-eyebrow">Estimated tax, {r.ruleSet.label}</p>
            <p className="fdl-summary__lead"><strong>{winner}</strong> gives the lower total tax with your home loan: <Money v={Math.min(T.oldWith, T.newWith)} exact /> vs <Money v={Math.max(T.oldWith, T.newWith)} exact />.</p>
            <p className="fdl-summary__body">Your home loan actually reduces tax by {formatINR(T.benefitOld)} in the old regime and {formatINR(T.benefitNew)} in the new — compared with {s.counterfactual === "rent" ? `renting at ${formatINRCompact(s.counterfactualRent)} a year` : "the same situation without the property"}. Interest is still a cost even when deductible: you pay {formatINR(T.interestPaid)} of interest to save {formatINR(benefitBest)} of tax in your better regime.</p>
          </section>
          <Warnings warnings={env.warnings.filter((w) => !w.startsWith("Tax rules not yet"))} />
          <Section title="The 2 × 2 comparison">
            <div className="fdl-tablewrap">
              <table className="fdl-table">
                <caption className="fdl-sr">Total tax by regime with and without the home loan</caption>
                <thead><tr><th scope="col"></th><th scope="col">Old regime</th><th scope="col">New regime</th></tr></thead>
                <tbody>
                  <tr><th scope="row">With home loan</th><td>{cell(T.oldWith, T.oldWith <= T.newWith)}</td><td>{cell(T.newWith, T.newWith < T.oldWith)}</td></tr>
                  <tr><th scope="row">Without</th><td>{cell(T.oldWithout, T.oldWithout <= T.newWithout)}</td><td>{cell(T.newWithout, T.newWithout < T.oldWithout)}</td></tr>
                  <tr data-strong="true"><th scope="row">Saved by the loan</th><td>{formatINR(T.benefitOld)}</td><td>{formatINR(T.benefitNew)}</td></tr>
                </tbody>
              </table>
            </div>
            <div className="fdl-stats">
              <Stat label="Effective rate (with loan)" value={formatPct(Math.min(T.oldWith, T.newWith) / Math.max(1, r.persons.reduce((a, p) => a + p.matrix.oldWith.lines.find((l) => l.key === "grossSalary")!.amount, 0)), 1)} note="of gross salary" />
              <Stat label="Unused 80C room (old)" value={<Money v={p0.unusedRoom80C} />} />
              <Stat label="Unused interest room (old)" value={<Money v={p0.unusedInterestRoom} />} note="self-occupied cap" />
            </div>
            {r.persons.length > 1 ? <p className="fdl-field__hint">Each co-borrower is computed separately and may choose a different regime. Household minimum: {formatINR(T.bestTax)} ({r.persons.map((p) => `${p.label}: ${p.bestWith}`).join(", ")}).</p> : null}
          </Section>
          <Section title="Line by line" sub="Every amount, with the rule it comes from.">
            {r.persons.map((p) => (
              <Disclosure key={p.label} summary={`${p.label} — details`}>
                {(["oldWith", "newWith", "oldWithout", "newWithout"] as const).map((k) => (
                  <DataTable key={k} spec={{ caption: k, columns: [{ oldWith: "Old · with loan", newWith: "New · with loan", oldWithout: "Old · without", newWithout: "New · without" }[k], "₹"], rows: p.matrix[k].lines.map((l) => [l.label + (l.note ? ` — ${l.note}` : ""), formatINR(l.amount)]) }} />
                ))}
              </Disclosure>
            ))}
          </Section>
          <Section title="What could change the answer?">
            <p>{be?.status === "unique" ? <>The old regime wins if your other eligible old-regime deductions rise by about <strong>{formatINR(be.crossings[0])}</strong>.</> : be?.status === "always-negative" ? "The old regime already wins at any level of extra deductions tested." : be?.status === "always-positive" ? "The new regime stays lower even with up to ₹10 lakh of extra old-regime deductions." : be?.status === "multiple" ? `The winner flips more than once as deductions rise (around ${be.crossings.map((c) => formatINRCompact(c)).join(", ")}) because of rebate and slab edges.` : "No single threshold found."}</p>
            <div className="fdl-btnrow" role="group" aria-label="What-if toggles">
              <button type="button" className="fdl-btn fdl-btn--small" aria-pressed={toggles.has("salary")} onClick={() => tog("salary")}>Salary rises 10%</button>
              <button type="button" className="fdl-btn fdl-btn--small" aria-pressed={toggles.has("norent")} onClick={() => tog("norent")}>Compare without renting</button>
              <button type="button" className="fdl-btn fdl-btn--small" aria-pressed={toggles.has("extra")} onClick={() => tog("extra")}>+₹50k own NPS contribution</button>
            </div>
            <ChartFrame title="Tax with the loan, year by year (rules frozen)" desc="Interest falls as the loan amortises; salary grows. Future years apply today's rules — not a prediction of future law."
              legend={<Legend items={[{ label: "Old regime", style: "solid", k: 0 }, { label: "New regime", style: "dash", k: 1 }]} />}
              table={{ caption: "Projection", columns: ["Year", "Interest", "Old", "New", "Lower"], rows: r.projection.map((p) => [`Yr ${p.year}`, formatINRCompact(p.interest), formatINRCompact(p.oldWith), formatINRCompact(p.newWith), p.winner]) }}>
              <LineChart ariaLabel="Projected tax by regime" xFormat={(x) => `Y${x}`} series={[{ id: "o", label: "Old regime", points: r.projection.map((p) => ({ x: p.year, y: p.oldWith })) }, { id: "n", label: "New regime", points: r.projection.map((p) => ({ x: p.year, y: p.newWith })) }]} markers={r.crossoverYear ? [{ x: r.crossoverYear, label: "Winner changes" }] : []} />
            </ChartFrame>
          </Section>
          <Section title="Before you file"><Checklist items={["Use your lender's interest certificate figures.", "Confirm eligibility: possession/completion dates, ownership and who repays.", "Check whether you can switch regimes this year for your income type.", "Verify with the official estimator or a tax professional — this is not filing advice."]} /></Section>
          <Disclosure summary="Supported and unsupported cases">
            <p><strong>Supported:</strong></p><ul>{r.ruleSet.supported.map((x) => <li key={x}>{x}</li>)}</ul>
            <p><strong>Not supported:</strong></p><ul>{r.ruleSet.unsupported.map((x) => <li key={x}>{x}</li>)}</ul>
            <p>Sources: {r.ruleSet.sources.map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer" style={{ marginRight: 8 }}>{new URL(u).hostname}</a>)}</p>
          </Disclosure>
          <Disclosure summary="Assumptions and method"><AssumptionsTable items={env.assumptions} /></Disclosure>
          <RelatedTools current="tax-regime-home-loan" ids={["prepay-or-invest", "down-payment"]} onNavigate={props.onNavigate} />
          <ToolFooter limitations={env.limitations} ruleSet={r.ruleSet.id} />
          <MobileSummaryBar text={`${winner}: ${formatINRCompact(Math.min(T.oldWith, T.newWith))}`} />
        </>
      );
    }
  }
  return <ToolShell eyebrow="Tax" title="Which tax regime works with my home loan?" lede="See whether your home loan actually lowers your tax, and which regime gives the lower total — today and in coming years. Not a reason to borrow." demoBanner={api.isDemo} inputs={inputs} results={results} headless={props.headless} />;
}
