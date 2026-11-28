"use client";
import React, { useState } from "react";
const S: Record<string, string> = {
  "Plain HTML": `<!-- Copy dist/ from the ZIP to your site, e.g. /fdl/ -->
<fdl-tool tool="prepay-or-invest" theme="light"></fdl-tool>
<script src="/fdl/fdl-widgets.iife.js" defer></script>

<!-- or mount programmatically -->
<div id="calc"></div>
<script src="/fdl/tools/emergency-fund.iife.js"></script>
<script>
  const tool = FDL.mountTool(document.getElementById("calc"), {
    toolId: "emergency-fund",
    theme: { base: "light", primary: "#0b3d2e", radius: "4px" },
    layout: "compact",
  });
  // tool.update({ theme: "dark" }); tool.unmount();
</script>`,
  React: `import { FinancialTool } from "fdl-widgets/react";   // from the ZIP: packages/react
import "fdl-widgets/fdl-widgets.css";

export function Calculator() {
  return <FinancialTool toolId="multi-goal" theme="light" layout="full" />;
}`,
  "Next.js": `"use client";
import dynamic from "next/dynamic";
import "fdl-widgets/fdl-widgets.css";

// Interactive, browser-only: render on the client.
const FinancialTool = dynamic(
  () => import("fdl-widgets/react").then((m) => m.FinancialTool),
  { ssr: false, loading: () => <p>Loading…</p> }
);

export default function Page() {
  return <FinancialTool toolId="tax-regime-home-loan" theme="auto"
    relatedHref={(slug) => \`/calculators/\${slug}\`} />;
}`,
  "WordPress / iframe": `<!-- Host dist/ on a subdomain you control -->
<iframe id="fdl" title="Down payment calculator" loading="lazy"
  src="https://tools.example.com/fdl/iframe.html?tool=down-payment&parentOrigin=https://www.example.com"></iframe>
<script src="https://tools.example.com/fdl/fdl-iframe-host.js"></script>
<script>FDLIframe.autoResize(document.getElementById("fdl"), "https://tools.example.com");</script>
<!-- The iframe posts only its height, only to parentOrigin. No inputs ever leave it. -->`,
};
export default function Snippets() {
  const [tab, setTab] = useState("Plain HTML");
  return (
    <div>
      <div className="tabsbar" role="tablist" aria-label="Integration snippets">
        {Object.keys(S).map((k) => <button key={k} role="tab" aria-selected={tab === k} aria-controls="snip" id={`tab-${k}`} onClick={() => setTab(k)}>{k}</button>)}
      </div>
      <pre id="snip" role="tabpanel" aria-labelledby={`tab-${tab}`} className="code" style={{ marginTop: 12 }}>{S[tab]}</pre>
    </div>
  );
}
