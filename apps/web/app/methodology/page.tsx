import type { Metadata } from "next";
import Link from "next/link";
import Prose from "@/components/Prose";
import { TOOLS } from "@fdl/ui/registry";
import { IN_FY2025_26, IN_TY2026_27 } from "@fdl/tax-rules";
import { ENGINE_VERSION, RBI_LTV_SOURCE } from "@fdl/finance-engine";
export const metadata: Metadata = { title: "Methodology and sources", description: "Accounting conventions, rate conventions, tax rule versions, simulation method and sources used by every tool.", alternates: { canonical: "/methodology" } };
export default function Page() {
  return (
    <Prose eyebrow={`Engine v${ENGINE_VERSION}`} title="Methodology and sources" lede="The conventions every tool shares, so results are consistent and reproducible.">
      <h2>Monthly household ledger</h2>
      <p>One month is the basic step. Ordering: opening balances → investment growth → income and spending (including life events) → loan interest and EMI → prepayments or allocations → the month's surplus refills the cash reserve and is then invested; a deficit draws cash, then investments (with gains tax), then is recorded as an unfunded shortfall. No new borrowing is assumed unless you say credit is reliably available.</p>
      <h2>Rates</h2>
      <ul>
        <li>Investment, inflation and growth rates are annual effective: monthly = (1 + r)<sup>1/12</sup> − 1.</li>
        <li>Quoted loan rates are nominal annual: monthly = r ÷ 12 on the opening balance. EMI = P·i / (1 − (1 + i)<sup>−n</sup>); zero rate: P ÷ n. EMI rounded up to the rupee; final payment capped.</li>
        <li>Floating-rate resets keep the EMI and change the tenure (the common Indian default) unless you choose otherwise; if that would exceed the maximum tenure, the EMI is raised and flagged.</li>
        <li>Loan ledgers use integer paise so balances reconcile exactly.</li>
      </ul>
      <h2>Wealth</h2>
      <p>Net worth uses a liquidation basis: financial assets after gains tax, property after selling costs and capital-gains tax, recoverable deposits, minus loans and shortfalls. A paper value is shown separately where relevant. Principal repaid is never counted twice — it reduces debt, which raises equity. Inflation is applied once; "today's rupees" divide by the inflation factor.</p>
      <h2>Simulation</h2>
      <p>Optional. Monthly log returns are normal with mean ln(1 + r)/12 and standard deviation σ/√12, so the median path compounds at the stated rate (calibration-tested). Correlated factors use a Cholesky decomposition; life events use seeded Bernoulli draws. All options share the same paths (common random numbers) and seed for reproducibility. P10/P50/P90 are scenario outcomes, not confidence intervals.</p>
      <h2>Break-even values</h2>
      <p>We scan a stated range, find every sign change and refine each by bisection. If the answer flips more than once we say so; if there is no crossing within the range we say that too. We never extrapolate.</p>
      <h2>Lending rules</h2>
      <p>{RBI_LTV_SOURCE}. Stamp duty and registration are paid in cash. Prepayment charges are never silently assumed zero: for floating-rate loans to individuals for non-business purposes, RBI directions bar such charges; otherwise enter your lender's terms.</p>
      <h2>Tax rule versions</h2>
      <ul>
        {[IN_FY2025_26, IN_TY2026_27].map((rs) => <li key={rs.id}><strong>{rs.label}</strong> — {rs.lawVersion}. Status: {rs.reviewStatus.replace(/-/g, " ")}. Last checked {rs.lastVerified}. {rs.reviewNote}</li>)}
      </ul>
      <p>FY 2025–26 (AY 2026–27, Income-tax Act 1961) and tax year 2026–27 (Income-tax Act 2025, from 1 April 2026) are distinct. Legacy section numbers appear only as "formerly" aliases. Unsupported cases suppress exact figures.</p>
      <h2>Testing</h2>
      <p>Expected values come from independent sources — a separate Python implementation using decimal arithmetic and hand-worked examples — not from the code under test. Tests cover amortisation, rate resets, prepayments, every tax slab and rebate threshold, surcharge marginal relief, cash conservation, parity cases (e.g. renting and owning at identical economic cost), reproducibility and absence of NaN or infinity.</p>
      <h2>Tool-specific methodology</h2>
      <ul>{TOOLS.map((t) => <li key={t.id}><Link href={`/tools/${t.slug}#method`}>{t.short}</Link></li>)}</ul>
      <h2>Source registry</h2>
      <ul>
        <li><a href="https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/objective-and-scope-new-act-faq" rel="noopener noreferrer">Income Tax Department — Income-tax Act, 2025 FAQ</a></li>
        <li><a href="https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/income-and-tax-estimator-um" rel="noopener noreferrer">Income and Tax Estimator (Tax Year 2026–27)</a></li>
        <li><a href="https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1" rel="noopener noreferrer">Salaried individuals (AY 2026–27)</a></li>
        <li><a href="https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12939" rel="noopener noreferrer">RBI — housing finance directions (LTV)</a></li>
        <li><a href="https://rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=12878" rel="noopener noreferrer">RBI (Pre-payment Charges on Loans) Directions, 2025</a></li>
        <li><a href="https://investor.sebi.gov.in/investment_advisor.html" rel="noopener noreferrer">SEBI — investment advisers</a></li>
      </ul>
    </Prose>
  );
}
