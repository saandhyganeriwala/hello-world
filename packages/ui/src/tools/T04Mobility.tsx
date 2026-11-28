import React, { useMemo, useState } from "react";
import { runT04, T04_DEMO, formatINRCompact, formatPct, type MobilityInput, type Opportunity } from "@fdl/finance-engine";
import { MoneyField, NumberField, PercentField, Segmented } from "../components/fields";
import { Section, Disclosure, IssuesList, Warnings, AssumptionsTable, Checklist, Steps, ToolFooter, Callout, Stat, Toggle2 } from "../components/layout";
import { ToolShell, DataControls, MobileSummaryBar } from "../components/shell";
import { ChartFrame, DataTable, Waterfall, Heatmap } from "../charts/charts";
import { Money } from "../components/money";
import { useToolState } from "../hooks/useToolState";
import { RelatedTools, type ToolUIProps } from "../registry-ui";

const BLANK: MobilityInput = { ...T04_DEMO, takeHomeAnnual: null as any, homeValue: null as any, loanOutstanding: null as any, currentRent: null as any };
const uid = () => Math.random().toString(36).slice(2, 8);

function OppCard({ o, onChange, onRemove }: { o: Opportunity; onChange: (p: Partial<Opportunity>) => void; onRemove: () => void }) {
  return (
    <div className="fdl-item">
      <div className="fdl-item__head"><strong>{o.label}</strong><button type="button" className="fdl-btn fdl-btn--ghost fdl-btn--small" onClick={onRemove}>Remove</button></div>
      <div className="fdl-grid-2">
        <NumberField label="Arrives in year" value={o.year} min={0.5} max={30} onChange={(v) => onChange({ year: v ?? 1, label: `Offer in year ${v ?? 1}` })} />
        <PercentField label="Chance of this offer" value={o.probability} min={0} max={1} onChange={(v) => onChange({ probability: v ?? 0 })} />
      </div>
      <div className="fdl-grid-2">
        <PercentField label="Take-home rise if you accept" value={o.uplift} min={-0.5} max={3} onChange={(v) => onChange({ uplift: v ?? 0 })} />
        <NumberField label="Rise lasts" suffix="years" placeholder="permanent" value={o.persistenceYears} min={0} max={40} onChange={(v) => onChange({ persistenceYears: v })} hint="Blank = permanent" />
      </div>
      <div className="fdl-grid-2">
        <MoneyField label="Rent there (equivalent home)" value={o.newCityRent} onChange={(v) => onChange({ newCityRent: v ?? 0 })} />
        <MoneyField label="Other living costs there / month" hint="Extra vs now (can be negative)" allowNegative value={o.costOfLivingMonthly} onChange={(v) => onChange({ costOfLivingMonthly: v ?? 0 })} />
      </div>
      <div className="fdl-grid-2">
        <MoneyField label="Moving + temporary housing" value={o.movingCost + o.tempHousing} onChange={(v) => onChange({ movingCost: v ?? 0, tempHousing: 0 })} />
        <MoneyField label="Relocation reimbursement" value={o.reimbursement} onChange={(v) => onChange({ reimbursement: v ?? 0 })} />
      </div>
      <Disclosure summary="Gaps, partner and extras">
        <NumberField label="Months without salary when switching" value={o.gapMonths} min={0} max={24} onChange={(v) => onChange({ gapMonths: Math.round(v ?? 0) })} />
        <div className="fdl-grid-2">
          <PercentField label="Partner's income lost" value={o.partnerIncomeLoss} min={0} max={1} onChange={(v) => onChange({ partnerIncomeLoss: v ?? 0 })} />
          <NumberField label="For" suffix="months" value={o.partnerGapMonths} min={0} max={120} onChange={(v) => onChange({ partnerGapMonths: Math.round(v ?? 0) })} />
        </div>
        <MoneyField label="Joining bonus / stock you'd expect (only if you have a figure)" value={o.oneOffUpside} onChange={(v) => onChange({ oneOffUpside: v ?? 0 })} />
      </Disclosure>
    </div>
  );
}

export default function T04Mobility(props: ToolUIProps) {
  const api = useToolState<MobilityInput>("mobility-premium", T04_DEMO, BLANK, props.initialInputs as Partial<MobilityInput> | undefined);
  const s = api.state, set = api.set;
  const [sameFlex, setSameFlex] = useState<"actual" | "same">("actual");
  const env = useMemo(() => runT04(s), [s]);
  const r = env.result;

  const inputs = (
    <>
      <Steps steps={["Career", "Opportunities", "Your home", "Assumptions"]}>
        {(step, nav) => (<>
          {step === 0 && (<>
            <MoneyField label="Your take-home pay / year" value={s.takeHomeAnnual} onChange={(v) => set({ takeHomeAnnual: v as number })} />
            <PercentField label="Expected growth without switching" value={s.salaryGrowth} min={-0.2} max={0.3} onChange={(v) => set({ salaryGrowth: v ?? 0 })} />
            <MoneyField label="Partner's take-home / year" value={s.partnerAnnual} onChange={(v) => set({ partnerAnnual: v ?? 0 })} />
            <div className="fdl-grid-2">
              <PercentField label="Chance you'd accept, if renting" value={s.acceptIfRenting} min={0} max={1} onChange={(v) => set({ acceptIfRenting: v ?? 0 })} />
              <PercentField label="Chance you'd accept, if owning" value={s.acceptIfOwning} min={0} max={1} onChange={(v) => set({ acceptIfOwning: v ?? 0 })} />
            </div>
            <p className="fdl-field__hint">Be honest about why these differ (attachment, hassle of selling, family). Don't assume renters always move more.</p>
            {nav}
          </>)}
          {step === 1 && (<>
            <p className="fdl-field__hint">Offers are alternatives — at most one happens. Their chances must add up to 100% or less.</p>
            <div className="fdl-list">{s.opportunities.map((o) => <OppCard key={o.id} o={o} onChange={(p) => set({ opportunities: s.opportunities.map((x) => (x.id === o.id ? { ...x, ...p } : x)) })} onRemove={() => set({ opportunities: s.opportunities.filter((x) => x.id !== o.id) })} />)}</div>
            <button type="button" className="fdl-btn fdl-btn--small" onClick={() => set({ opportunities: [...s.opportunities, { ...T04_DEMO.opportunities[0], id: uid(), label: "Offer in year 5", year: 5, probability: 0.1 }] })}>+ Add an opportunity</button>
            {nav}
          </>)}
          {step === 2 && (<>
            <div className="fdl-grid-2">
              <MoneyField label="Home value today" value={s.homeValue} onChange={(v) => set({ homeValue: v as number })} />
              <MoneyField label="What you paid (cost basis)" value={s.costBasis} onChange={(v) => set({ costBasis: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <MoneyField label="Loan outstanding" value={s.loanOutstanding} onChange={(v) => set({ loanOutstanding: v as number })} />
              <PercentField label="Loan rate" value={s.loanRate} min={0} max={0.25} onChange={(v) => set({ loanRate: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <NumberField label="Years left on loan" value={s.loanYearsLeft} min={1} max={30} onChange={(v) => set({ loanYearsLeft: v ?? 1 })} />
              <MoneyField label="Maintenance / month" value={s.maintenanceMonthly} onChange={(v) => set({ maintenanceMonthly: v ?? 0 })} />
            </div>
            <MoneyField label="Rent for an equivalent home here / month" value={s.currentRent} onChange={(v) => set({ currentRent: v as number })} />
            <Segmented legend="If you own and accept, you'd…" value={s.ownerMoveMode} onChange={(v) => set({ ownerMoveMode: v })} options={[{ value: "sell", label: "Sell" }, { value: "rent-out", label: "Rent it out" }]} />
            {s.ownerMoveMode === "sell" ? <NumberField label="Time to sell" suffix="months" value={s.saleDelayMonths} min={0} max={24} onChange={(v) => set({ saleDelayMonths: Math.round(v ?? 0) })} /> : (
              <div className="fdl-grid-2">
                <PercentField label="Rental yield (gross)" value={s.rentalYield} min={0} max={0.15} onChange={(v) => set({ rentalYield: v ?? 0 })} />
                <NumberField label="Vacancy before tenant" suffix="months" value={s.vacancyMonths} min={0} max={24} onChange={(v) => set({ vacancyMonths: Math.round(v ?? 0) })} />
              </div>
            )}
            {nav}
          </>)}
          {step === 3 && (<>
            <div className="fdl-grid-2">
              <NumberField label="Horizon" suffix="years" value={s.horizonYears} min={1} max={30} onChange={(v) => set({ horizonYears: v ?? 10 })} />
              <PercentField label="Discount rate" hint="To value future rupees today" value={s.discountRate} min={0} max={0.3} onChange={(v) => set({ discountRate: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <PercentField label="House price growth" value={s.priceGrowth} min={-0.2} max={0.25} onChange={(v) => set({ priceGrowth: v ?? 0 })} />
              <PercentField label="Rent growth" value={s.rentGrowth} min={-0.1} max={0.25} onChange={(v) => set({ rentGrowth: v ?? 0 })} />
            </div>
            <div className="fdl-grid-2">
              <PercentField label="Selling costs" value={s.sellCostRate} min={0} max={0.2} onChange={(v) => set({ sellCostRate: v ?? 0 })} />
              <PercentField label="Capital-gains tax rate" value={s.ltcgRate} min={0} max={0.4} onChange={(v) => set({ ltcgRate: v ?? 0 })} />
            </div>
            <MoneyField label="What staying in your own home is worth to you / month (optional)" hint="Shown separately, never added" value={s.attachmentMonthly} onChange={(v) => set({ attachmentMonthly: v ?? 0 })} />
            {nav}
          </>)}
        </>)}
      </Steps>
      <DataControls toolId="mobility-premium" api={api} assumptions={env.assumptions} limitations={env.limitations} summary={summary()} />
    </>
  );

  function summary() {
    if (!r) return "Describe your career opportunities to value mobility.";
    return `Mobility cost of owning: ${formatINRCompact(r.mobilityCost)} in today's money (present value). Total financial difference renting vs owning: ${formatINRCompact(r.totalEffect)}.`;
  }

  let results: React.ReactNode;
  if (!r) results = <IssuesList issues={env.issues} />;
  else {
    const t0 = r.tree[0];
    const shown = sameFlex === "same" ? r.intrinsicHousing : r.totalEffect;
    results = (
      <>
        <section className="fdl-summary" aria-label="Summary">
          <p className="fdl-eyebrow">Present value at {formatPct(s.discountRate)}, under your assumptions</p>
          <p className="fdl-summary__lead">Being less likely to move costs an owner about <strong><Money v={r.mobilityCost} /></strong> in today's money{r.mobilityCost < 0 ? " (negative: owning doesn't hold you back here)" : ""}.</p>
          <p className="fdl-summary__body">Of that, {formatINRCompact(r.careerOnlyPremium)} is career income and costs; the rest is the housing side of moving (selling, double rent, letting out). Separately, renting vs owning differs by {formatINRCompact(r.intrinsicHousing)} even with equal flexibility. Positive numbers favour renting.</p>
        </section>
        <Warnings warnings={env.warnings} />
        <Section title="From housing economics to the full picture">
          <div style={{ display: "flex", justifyContent: "flex-end" }}><Toggle2 label="Compare" value={sameFlex} onChange={setSameFlex} options={[["actual", "Your acceptance chances"], ["same", "Same flexibility"]]} /></div>
          <ChartFrame title="Rent minus own, present value" table={{ caption: "Decomposition", columns: ["Part", "Present value"], rows: [["Intrinsic housing difference", formatINRCompact(r.intrinsicHousing)], ["Mobility cost of owning", formatINRCompact(r.mobilityCost)], ["…of which career", formatINRCompact(r.careerOnlyPremium)], ["Total", formatINRCompact(r.totalEffect)]] }}>
            <Waterfall ariaLabel="Decomposition waterfall" steps={sameFlex === "same" ? [{ label: "Intrinsic housing", value: r.intrinsicHousing, kind: "total" }] : [
              { label: "Intrinsic housing", value: r.intrinsicHousing, kind: "delta" },
              { label: "Career part of mobility", value: r.careerOnlyPremium, kind: "delta" },
              { label: "Housing part of mobility", value: r.mobilityCost - r.careerOnlyPremium, kind: "delta" },
              { label: "Total", value: r.totalEffect, kind: "total" },
            ]} />
          </ChartFrame>
          <div className="fdl-stats">
            <Stat label={sameFlex === "same" ? "Intrinsic difference" : "Total difference"} value={<Money v={shown} />} note={shown >= 0 ? "renting ahead" : "owning ahead"} />
            <Stat label="Break-even salary rise" value={r.breakEvenUplift?.status === "unique" ? formatPct(r.breakEvenUplift.crossings[0], 0) : "—"} note={r.breakEvenUplift?.status === "unique" ? `yours ${formatPct(s.opportunities[0]?.uplift ?? 0, 0)}` : r.breakEvenUplift?.status === "always-positive" ? "renting ahead at any rise tested" : r.breakEvenUplift?.status === "always-negative" ? "owning ahead at any rise tested" : "no single crossing"} />
            <Stat label="Break-even chance of offer" value={r.breakEvenProbability?.status === "unique" ? formatPct(r.breakEvenProbability.crossings[0], 0) : "—"} note={r.breakEvenProbability?.status === "unique" ? `yours ${formatPct(s.opportunities[0]?.probability ?? 0, 0)}` : "no single crossing in range"} />
          </div>
          {s.attachmentMonthly > 0 ? <p className="fdl-field__hint">You value staying put at {formatINRCompact(s.attachmentMonthly)}/month — weigh this yourself against the figures; it is not included.</p> : null}
        </Section>
        {r.ownerAcceptValue.some((x) => x.value > 0) ? (
          <Callout title="Owning need not mean staying" quiet>
            <p>{r.ownerAcceptValue.map((x) => `If "${x.label}" comes, accepting while owning (by ${s.ownerMoveMode === "sell" ? "selling" : "renting out"}) is worth about ${formatINRCompact(x.value)} more than staying.`).join(" ")} The mobility cost comes from the lower chance you'd actually accept.</p>
          </Callout>
        ) : null}
        <Section title="The opportunity tree" sub="Present value of each branch. The same offers reach both households; only the chance of accepting differs.">
          <DataTable spec={{ caption: "Branches", columns: ["Branch", "Chance", "Own: accept", "Own: stay", "Rent: accept", "Rent: stay"], rows: [
            ...r.tree.map((t) => [t.label, formatPct(t.probability, 0), formatINRCompact(t.own.accept.total), formatINRCompact(t.own.stay.total), formatINRCompact(t.rent.accept.total), formatINRCompact(t.rent.stay.total)]),
            ["No offer", formatPct(r.noOffer.probability, 0), "—", formatINRCompact(r.noOffer.own.total), "—", formatINRCompact(r.noOffer.rent.total)],
          ] }} />
          {t0 ? <p className="fdl-field__hint">Accepting "{t0.label}": owner {formatPct(s.acceptIfOwning, 0)} of the time, renter {formatPct(s.acceptIfRenting, 0)}. Expected value = Σ chance × (accept × accept-PV + (1 − accept) × stay-PV).</p> : null}
        </Section>
        <Section title="How much do acceptance chances matter?" sub="Rent minus own (present value) for different acceptance chances. Solid = renting ahead, hatched = owning ahead.">
          <Heatmap ariaLabel="Acceptance sensitivity" xTitle="Renter accepts" yTitle="Owner accepts" xLabels={r.acceptanceGrid.renter.map((x) => formatPct(x, 0))} yLabels={r.acceptanceGrid.owner.map((x) => formatPct(x, 0))} values={r.acceptanceGrid.diff} format={(v) => (v >= 0 ? "+" : "−") + formatINRCompact(Math.abs(v), 1)} />
        </Section>
        <Section title="Before you decide"><Checklist items={["Write down why you'd turn down an offer as an owner — is it money, hassle or attachment?", "Check how long homes like yours take to sell, and the realistic rent if let out.", "Ask employers about relocation support before assuming costs.", "Remember a partner's career moves too."]} /></Section>
        <Disclosure summary="Assumptions and method"><AssumptionsTable items={env.assumptions} /></Disclosure>
        <RelatedTools current="mobility-premium" ids={["buy-rent-wait", "property-vs-financial"]} onNavigate={props.onNavigate} />
        <ToolFooter limitations={env.limitations} />
        <MobileSummaryBar text={`Mobility cost: ${formatINRCompact(r.mobilityCost)}`} />
      </>
    );
  }
  return <ToolShell eyebrow="Housing & property" title="The career cost of owning a home" lede="What is being free to move for a better job worth — and would owning actually stop you?" demoBanner={api.isDemo} inputs={inputs} results={results} headless={props.headless} />;
}
