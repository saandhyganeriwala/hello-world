import React, { useState } from "react";
import { ENGINE_VERSION, type Assumption, type Issue } from "@fdl/finance-engine";

export const DISCLAIMER =
  "Illustrative scenario comparison under the assumptions shown, not financial, tax, legal or investment advice, and not a recommendation to buy or sell any security or product. Returns are not guaranteed. Consider consulting a SEBI-registered investment adviser or a qualified tax professional before acting.";

export function PrivacyNote() {
  return (
    <p className="fdl-privacy">
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
      Runs entirely in your browser. Nothing you enter is sent or stored.
    </p>
  );
}

export function Section({ title, sub, children, id }: { title: string; sub?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section className="fdl-section" aria-labelledby={id ? `${id}-t` : undefined} id={id}>
      <h3 className="fdl-section__title" id={id ? `${id}-t` : undefined}>{title}</h3>
      {sub ? <p className="fdl-section__sub">{sub}</p> : null}
      {children}
    </section>
  );
}

export function Callout({ title, children, quiet, role }: { title: string; children?: React.ReactNode; quiet?: boolean; role?: "status" | "alert" }) {
  return (
    <div className={`fdl-callout${quiet ? " fdl-callout--quiet" : ""}`} role={role}>
      <div className="fdl-callout__title">{quiet ? "ⓘ" : "⚠"} {title}</div>
      {children ? <div>{children}</div> : null}
    </div>
  );
}

export function Disclosure({ summary, children, open }: { summary: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="fdl-disclosure" open={open}>
      <summary>{summary}</summary>
      <div className="fdl-disclosure__body">{children}</div>
    </details>
  );
}

export function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="fdl-stat">
      <span className="fdl-stat__label">{label}</span>
      <span className="fdl-stat__value">{value}</span>
      {note ? <span className="fdl-stat__note">{note}</span> : null}
    </div>
  );
}

export interface OptionCardData {
  id: string;
  title: string;
  big: React.ReactNode;
  bigLabel: string;
  rows: { label: string; value: React.ReactNode }[];
  tags?: string[];
  highlight?: boolean;
  note?: React.ReactNode;
}

export function OptionCards({ cards }: { cards: OptionCardData[] }) {
  return (
    <div className="fdl-cards">
      {cards.map((c) => (
        <article key={c.id} className="fdl-card" data-highlight={c.highlight ? "true" : undefined} aria-label={c.title}>
          <div className="fdl-card__tag">{c.tags?.map((t) => <b key={t}>{t}</b>)}</div>
          <h4 className="fdl-card__title">{c.title}</h4>
          <div>
            <div className="fdl-card__big">{c.big}</div>
            <div className="fdl-stat__label">{c.bigLabel}</div>
          </div>
          <dl className="fdl-card__rows">
            {c.rows.map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}
          </dl>
          {c.note ? <div className="fdl-field__hint">{c.note}</div> : null}
        </article>
      ))}
    </div>
  );
}

export function IssuesList({ issues }: { issues: Issue[] }) {
  const errors = issues.filter((i) => i.level === "error");
  if (!errors.length) return null;
  return (
    <Callout title="We need a few more details before showing results" role="status">
      <ul>{errors.map((e) => <li key={e.field + e.message}>{e.message}</li>)}</ul>
    </Callout>
  );
}

export function Warnings({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null;
  return (
    <Callout title="Things to check">
      <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
    </Callout>
  );
}

export function AssumptionsTable({ items }: { items: Assumption[] }) {
  return (
    <div className="fdl-tablewrap">
      <table className="fdl-table">
        <caption className="fdl-sr">Assumptions used</caption>
        <thead><tr><th scope="col">Assumption</th><th scope="col" style={{ textAlign: "left" }}>Value</th><th scope="col" style={{ textAlign: "left" }}>Source</th></tr></thead>
        <tbody>
          {items.map((a) => (
            <tr key={a.key}>
              <th scope="row" style={{ fontWeight: 500, whiteSpace: "normal" }}>{a.label}</th>
              <td style={{ textAlign: "left", whiteSpace: "normal" }}>{a.value}</td>
              <td style={{ textAlign: "left", whiteSpace: "normal", color: "var(--fdl-muted)" }}>{a.source ?? ""}{a.asOf ? ` · ${a.asOf}` : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Checklist({ items }: { items: React.ReactNode[] }) {
  return <ul className="fdl-checklist">{items.map((it, k) => <li key={k}>{it}</li>)}</ul>;
}

export function Steps({ steps, children }: { steps: string[]; children: (step: number, nav: React.ReactNode) => React.ReactNode }) {
  const [step, setStep] = useState(0);
  const last = steps.length - 1;
  const nav = (
    <div className="fdl-step__nav">
      <button type="button" className="fdl-btn fdl-btn--small" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>← Back</button>
      {step < last ? <button type="button" className="fdl-btn fdl-btn--small fdl-btn--primary" onClick={() => setStep((s) => Math.min(last, s + 1))}>Next: {steps[step + 1]} →</button> : <span className="fdl-field__hint">Results update as you type.</span>}
    </div>
  );
  return (
    <div className="fdl-steps">
      <nav aria-label="Steps">
        <ol className="fdl-progress">
          {steps.map((s, k) => (
            <li key={s}>
              <button type="button" aria-current={k === step ? "step" : undefined} data-done={k < step ? "true" : undefined} onClick={() => setStep(k)}>
                <span className="fdl-sr">Step {k + 1} of {steps.length}: </span>{s}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="fdl-step" role="group" aria-label={`Step ${step + 1}: ${steps[step]}`}>
        <h3 className="fdl-step__title">{steps[step]}</h3>
        {children(step, nav)}
      </div>
    </div>
  );
}

export function ToolFooter({ ruleSet, limitations }: { ruleSet?: string; limitations: string[] }) {
  return (
    <footer className="fdl-foot">
      <p><strong>Limitations.</strong> {limitations.join(" ")}</p>
      <p>{DISCLAIMER}</p>
      <p>Engine v{ENGINE_VERSION}{ruleSet ? ` · Tax rules ${ruleSet}` : ""} · Calculated on this device.</p>
    </footer>
  );
}

export function Toggle2<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <div className="fdl-tabs" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}
