import type { Metadata } from "next";
import Prose from "@/components/Prose";
import { TOOLS } from "@fdl/ui/registry";
import { ENGINE_VERSION } from "@fdl/finance-engine";
export const metadata: Metadata = { title: "Integration docs", description: "How to embed, theme and self-host the developer edition widgets.", alternates: { canonical: "/developers/docs" } };
const TOKENS = [["primary", "--fdl-primary", "Buttons, selected states, first chart series"], ["secondary", "--fdl-secondary", "Secondary lines and borders on hover"], ["background", "--fdl-background", "Widget background"], ["surface", "--fdl-surface", "Table headers, subtle panels"], ["text", "--fdl-text", "Body text"], ["muted", "--fdl-muted", "Hints and labels"], ["accent", "--fdl-accent", "Reserved accent"], ["success / warning", "--fdl-success / --fdl-warning", "Status (always paired with icon + text)"], ["border", "--fdl-border", "Hairlines and inputs"], ["fontFamily", "--fdl-font", "UI font stack"], ["displayFontFamily", "--fdl-font-display", "Headings and big numbers"], ["radius", "--fdl-radius", "Corner radius"], ["spacing", "--fdl-space", "Base spacing unit"]];
export default function Page() {
  return (
    <Prose eyebrow={`v${ENGINE_VERSION}`} title="Integration docs" lede="Everything ships in the ZIP: built files, source, demos and tests. Nothing calls our servers.">
      <h2>What's in the package</h2>
      <ul>
        <li><code>dist/fdl-widgets.iife.js</code> — all tools, classic script, global <code>FDL</code>, auto-registers <code>&lt;fdl-tool&gt;</code>.</li>
        <li><code>dist/fdl-widgets.js</code> — the same as an ES module.</li>
        <li><code>dist/tools/&lt;toolId&gt;.iife.js</code> — one tool per file (smaller).</li>
        <li><code>dist/react/index.js</code> + <code>dist/fdl-widgets.css</code> — React component (React 18+ as a peer).</li>
        <li><code>dist/iframe.html</code>, <code>iframe.js</code>, <code>fdl-iframe-host.js</code> — self-hosted iframe option.</li>
        <li><code>source/</code> — TypeScript engine, tax rules, UI and tests; <code>examples/</code>; <code>docs/</code>; <code>manifest.json</code> with SHA-256 checksums; <code>THIRD_PARTY_NOTICES.md</code>.</li>
      </ul>
      <h2>Script / custom element</h2>
      <pre className="code">{`<fdl-tool tool="emergency-fund" theme="light" layout="compact" header="false"></fdl-tool>
<script src="/fdl/fdl-widgets.iife.js" defer></script>`}</pre>
      <p>Set <code>window.FDL_NO_AUTO_DEFINE = true</code> before loading to register the element yourself with <code>FDL.defineElement("my-tag")</code>.</p>
      <h2>mountTool(element, options)</h2>
      <pre className="code">{`const handle = FDL.mountTool(el, {
  toolId: "prepay-or-invest",          // required
  theme: "light" | "dark" | "auto" | { base: "light", primary: "#0b3d2e", fontFamily: "Inter, sans-serif", radius: "4px" },
  layout: "full" | "compact",          // compact = single column
  showHeader: true,                    // hide the title block if your page already has one
  initialAssumptions: { lumpSum: 300000 }, // override sample (non-statutory) inputs
  shadow: true,                        // default: Shadow DOM isolation
  relatedHref: (slug) => "/calculators/" + slug, // optional related-tool links
});
handle.update({ theme: "dark" });
handle.unmount(); // removes listeners, cancels running simulations`}</pre>
      <p>Each mount has its own state; any number can share a page. Widgets never emit data events — inputs stay inside the widget unless you build your own integration on the source.</p>
      <h2>Theme tokens</h2>
      <table className="table"><thead><tr><th>Option</th><th>CSS variable</th><th>Used for</th></tr></thead><tbody>{TOKENS.map((t) => <tr key={t[0]}><td>{t[0]}</td><td><code>{t[1]}</code></td><td>{t[2]}</td></tr>)}</tbody></table>
      <p>Values are validated before use. In non-Shadow mode, every selector is scoped under <code>.fdl-root</code>; no global resets are applied.</p>
      <h2>React and Next.js</h2>
      <pre className="code">{`import { FinancialTool } from "fdl-widgets/react";
import "fdl-widgets/fdl-widgets.css";
<FinancialTool toolId="multi-goal" theme="auto" layout="full" showHeader />`}</pre>
      <p>The component is client-only (it uses browser APIs for charts, export and print). In the Next.js App Router, render it from a <code>"use client"</code> file or with <code>next/dynamic</code> and <code>ssr: false</code>.</p>
      <h2>Iframe</h2>
      <p>Host <code>dist/</code> on a domain you control and load <code>iframe.html?tool=…&amp;parentOrigin=https://your-site</code>. The frame posts only <code>{"{ type: 'fdl:height', height }"}</code> to that exact origin; the host helper accepts messages only from the frame's origin.</p>
      <h2>Tool IDs</h2>
      <table className="table"><thead><tr><th>toolId</th><th>Tool</th></tr></thead><tbody>{TOOLS.map((t) => <tr key={t.id}><td><code>{t.id}</code></td><td>{t.short}</td></tr>)}</tbody></table>
      <p>Input and output types for every tool are exported from <code>source/packages/finance-engine/src/tools/</code> (e.g. <code>PrepayInput</code>, <code>runT07()</code>). The engine is pure TypeScript with no DOM or network access and can be used server-side.</p>
      <h2>Tax rules and versioning</h2>
      <p>Tax rule sets are versioned by jurisdiction, tax year, law version, last-verified date, sources and review status. Self-hosted copies do not update automatically: deploy new releases to receive rule changes. Rule sets not professionally reviewed display a draft notice that cannot be hidden.</p>
      <h2>Building from source</h2>
      <pre className="code">{`pnpm install
pnpm test            # engine, tax and commerce tests
pnpm build:widgets   # → packages/widgets/dist
pnpm dev             # public site on http://localhost:3000`}</pre>
      <h2>Changelog</h2>
      <p><strong>{ENGINE_VERSION}</strong> — initial release: ten tools, shared engine, FY 2025–26 and tax year 2026–27 rule sets (draft), widgets, React component, iframe wrapper.</p>
    </Prose>
  );
}
