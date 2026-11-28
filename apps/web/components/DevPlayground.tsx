"use client";
import React, { useState } from "react";
import { ToolRenderer, TOOLS } from "@fdl/ui";

const FONTS: Record<string, string> = { System: "", Georgia: "Georgia, serif", "Helvetica/Arial": "Helvetica, Arial, sans-serif", Mono: "ui-monospace, Menlo, monospace" };

export default function DevPlayground() {
  const [tool, setTool] = useState("emergency-fund");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [primary, setPrimary] = useState("#111111");
  const [font, setFont] = useState("System");
  const [radius, setRadius] = useState(6);
  const [layout, setLayout] = useState<"full" | "compact">("compact");
  const [header, setHeader] = useState(true);
  const style: Record<string, string> = { "--fdl-radius": `${radius}px` };
  if (primary.toLowerCase() !== "#111111" || theme === "light") { style["--fdl-primary"] = primary; style["--fdl-series-1"] = primary; style["--fdl-border-strong"] = primary; style["--fdl-focus"] = primary; }
  if (theme === "dark" && primary.toLowerCase() === "#111111") { delete style["--fdl-primary"]; delete style["--fdl-series-1"]; delete style["--fdl-border-strong"]; delete style["--fdl-focus"]; }
  if (FONTS[font]) style["--fdl-font"] = FONTS[font];
  const snippet = `FDL.mountTool(el, {
  toolId: "${tool}",
  theme: { base: "${theme}", primary: "${primary}"${FONTS[font] ? `, fontFamily: "${FONTS[font]}"` : ""}, radius: "${radius}px" },
  layout: "${layout}",
  showHeader: ${header},
});`;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="formgrid" style={{ maxWidth: "none", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
        <label>Tool<select className="search" style={{ borderRadius: 6, maxWidth: "none" }} value={tool} onChange={(e) => setTool(e.target.value)}>{TOOLS.map((t) => <option key={t.id} value={t.id}>{t.n}. {t.short}</option>)}</select></label>
        <label>Theme<select className="search" style={{ borderRadius: 6, maxWidth: "none" }} value={theme} onChange={(e) => setTheme(e.target.value as "light" | "dark")}><option value="light">Light</option><option value="dark">Dark</option></select></label>
        <label>Primary colour<input type="color" value={primary} onChange={(e) => setPrimary(e.target.value)} style={{ padding: 2, height: 44 }} /></label>
        <label>Font<select className="search" style={{ borderRadius: 6, maxWidth: "none" }} value={font} onChange={(e) => setFont(e.target.value)}>{Object.keys(FONTS).map((f) => <option key={f}>{f}</option>)}</select></label>
        <label>Corner radius: {radius}px<input type="range" min={0} max={16} value={radius} onChange={(e) => setRadius(Number(e.target.value))} /></label>
        <label>Layout<select className="search" style={{ borderRadius: 6, maxWidth: "none" }} value={layout} onChange={(e) => setLayout(e.target.value as "full" | "compact")}><option value="compact">Compact</option><option value="full">Full</option></select></label>
        <label style={{ alignSelf: "end", display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} style={{ minHeight: 0, width: 18, height: 18 }} /> Show header</label>
      </div>
      <pre className="code" aria-label="Snippet for these settings">{snippet}</pre>
      <div style={{ border: "1px dashed var(--border)", borderRadius: 8, padding: 16, maxHeight: 900, overflow: "auto" }}>
        <div className="fdl-root" data-theme={theme} data-layout={layout} style={style as React.CSSProperties}>
          <ToolRenderer key={tool} toolId={tool} headless={!header} />
        </div>
      </div>
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>Live preview of the same component that ships in the developer edition. Regulatory notes, assumptions and limitations cannot be hidden.</p>
    </div>
  );
}
