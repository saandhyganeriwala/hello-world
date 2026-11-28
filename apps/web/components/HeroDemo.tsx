"use client";
import React, { useMemo, useState } from "react";
import { runT07, T07_DEMO, formatINRCompact, formatPct } from "@fdl/finance-engine";
import { LineChart, Legend } from "@fdl/ui";

/** Clearly labelled demo: prepay-vs-invest on sample numbers with one live control. */
export default function HeroDemo() {
  const [ret, setRet] = useState(0.1);
  const r = useMemo(() => runT07({ ...T07_DEMO, investReturn: { ...T07_DEMO.investReturn, annual: ret } }).result!, [ret]);
  const inv = r.strategies.find((s) => s.id === "invest")!, pre = r.strategies.find((s) => s.id === "prepay")!;
  const lead = inv.netWorth >= pre.netWorth ? `Investing ends ${formatINRCompact(inv.netWorth - pre.netWorth)} ahead` : `Prepaying ends ${formatINRCompact(pre.netWorth - inv.netWorth)} ahead`;
  return (
    <div className="demo-card fdl-root" data-theme="auto" aria-label="Sample interactive result (demo)">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
        <span className="tag">Demo · sample numbers</span>
        <span style={{ fontSize: 13, color: "var(--fdl-muted)" }}>₹50 L loan at 8.5% · ₹5 L lump sum</span>
      </div>
      <p style={{ fontFamily: "var(--fdl-font-display)", fontSize: 24, lineHeight: 1.25, margin: 0 }}>Prepay the home loan, or invest the ₹5 lakh?</p>
      <Legend items={[{ label: "Invest it all", style: "solid", k: 0 }, { label: "Prepay it all", style: "dash", k: 1 }]} />
      <p style={{ margin: 0, fontSize: 12.5, color: "var(--fdl-muted)" }}>Net worth = investments after tax minus the loan still owed (so it starts below zero).</p>
      <LineChart ariaLabel="Net worth over 15 years for investing versus prepaying, demo" height={200} xFormat={(m) => `Y${Math.round(m / 12)}`}
        series={[inv, pre].map((s) => ({ id: s.id, label: s.label, points: s.series.map((p) => ({ x: p.month, y: p.netWorth })) }))} />
      <div className="fdl-field">
        <label className="fdl-field__label" htmlFor="hero-ret"><span>If investments return</span><span className="fdl-field__unit">{formatPct(ret, 1)} a year</span></label>
        <input id="hero-ret" className="fdl-range" type="range" min={4} max={14} step={0.5} value={ret * 100} onChange={(e) => setRet(Number(e.target.value) / 100)} />
      </div>
      <p style={{ margin: 0, fontSize: 15 }} aria-live="polite"><strong>{lead}</strong> after 15 years. Break-even: {r.breakEvenReturn.status === "unique" ? formatPct(r.breakEvenReturn.crossings[0], 1) : "—"} a year.</p>
    </div>
  );
}
