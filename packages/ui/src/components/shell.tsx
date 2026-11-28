import React, { useRef, useState } from "react";
import { ENGINE_VERSION, type Assumption } from "@fdl/finance-engine";
import { PrivacyNote, DISCLAIMER } from "./layout";

export interface ToolStateApi<T> {
  state: T; isDemo: boolean; saving: boolean;
  reset: () => void; loadDemo: () => void; replace: (t: T) => void; enableSave: (on: boolean) => void;
}

function download(name: string, text: string, type = "application/json") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DataControls<T>({ toolId, api, assumptions, limitations, ruleSet, summary }: { toolId: string; api: ToolStateApi<T>; assumptions: Assumption[]; limitations: string[]; ruleSet?: string; summary: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const exportJson = () => {
    if (!confirm("This file will contain the financial details you entered. Save it somewhere private. Continue?")) return;
    const payload = { format: "fdl-scenario", toolId, engineVersion: ENGINE_VERSION, taxRuleSet: ruleSet ?? null, exportedAt: new Date().toISOString(), inputs: api.state, assumptions, limitations, disclaimer: DISCLAIMER };
    download(`${toolId}-scenario.json`, JSON.stringify(payload, null, 2));
  };
  const importJson = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (data?.format !== "fdl-scenario" || data.toolId !== toolId) { setMsg("That file is not a scenario for this tool."); return; }
      api.replace({ ...api.state, ...data.inputs });
      setMsg(data.engineVersion !== ENGINE_VERSION ? `Imported. Note: saved with engine v${data.engineVersion}; now v${ENGINE_VERSION}.` : "Scenario imported.");
    } catch { setMsg("Could not read that file."); }
  };
  const copy = async () => {
    const text = `${summary}\n\nAssumptions:\n${assumptions.map((a) => `- ${a.label}: ${a.value}`).join("\n")}\n\nEngine v${ENGINE_VERSION}${ruleSet ? `, tax rules ${ruleSet}` : ""}, ${new Date().toLocaleDateString("en-IN")}.\n${DISCLAIMER}`;
    try { await navigator.clipboard.writeText(text); setMsg("Summary copied."); } catch { setMsg("Copy is blocked in this browser; use Print instead."); }
  };
  return (
    <div className="fdl-noprint" style={{ display: "grid", gap: 10 }}>
      <div className="fdl-btnrow" role="group" aria-label="Scenario controls">
        <button type="button" className="fdl-btn fdl-btn--small" onClick={api.loadDemo}>Load sample</button>
        <button type="button" className="fdl-btn fdl-btn--small" onClick={() => { if (confirm("Clear all inputs?")) api.reset(); }}>Reset</button>
        <button type="button" className="fdl-btn fdl-btn--small" onClick={copy}>Copy summary</button>
        <button type="button" className="fdl-btn fdl-btn--small" onClick={() => window.print()}>Print / PDF</button>
        <button type="button" className="fdl-btn fdl-btn--small" onClick={exportJson}>Export</button>
        <button type="button" className="fdl-btn fdl-btn--small" onClick={() => fileRef.current?.click()}>Import</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = ""; }} />
      </div>
      <label className="fdl-check" style={{ fontSize: 13 }}>
        <input type="checkbox" checked={api.saving} onChange={(e) => api.enableSave(e.target.checked)} />
        <span>Remember my inputs on this device <span style={{ color: "var(--fdl-muted)" }}>(stored only in this browser; avoid on shared devices; untick to delete)</span></span>
      </label>
      {msg ? <p className="fdl-field__hint" role="status">{msg}</p> : null}
    </div>
  );
}

export function ToolShell({ eyebrow, title, lede, demoBanner, inputs, results, headless }: { eyebrow: string; title: string; lede: string; demoBanner: boolean; inputs: React.ReactNode; results: React.ReactNode; headless?: boolean }) {
  return (
    <div className="fdl-tool">
      {!headless ? (
        <header className="fdl-tool__head">
          <span className="fdl-eyebrow">{eyebrow}</span>
          <h2 className="fdl-tool__title">{title}</h2>
          <p className="fdl-tool__lede">{lede}</p>
          <PrivacyNote />
        </header>
      ) : <PrivacyNote />}
      <div className="fdl-layout">
        <div className="fdl-inputs" aria-label="Inputs">
          {demoBanner ? (
            <div className="fdl-callout fdl-callout--quiet" role="note">
              <div className="fdl-callout__title"><span className="fdl-badge">Sample</span> These are example numbers</div>
              <div>Replace them with yours — results update instantly.</div>
            </div>
          ) : null}
          {inputs}
        </div>
        <div className="fdl-results" id="fdl-results" aria-live="polite" aria-busy="false">{results}</div>
      </div>
    </div>
  );
}

export function MobileSummaryBar({ text }: { text: string }) {
  return (
    <div className="fdl-mobilebar fdl-noprint" role="region" aria-label="Result summary">
      <span>{text}</span>
      <a href="#fdl-results">See results ↓</a>
    </div>
  );
}
