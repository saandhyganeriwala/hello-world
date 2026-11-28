// Next.js App Router. The tool is interactive, so render it on the client only.
"use client";
import dynamic from "next/dynamic";
import "fdl-widgets/fdl-widgets.css";

const FinancialTool = dynamic(() => import("fdl-widgets/react").then((m) => m.FinancialTool), { ssr: false, loading: () => <p>Loading calculator…</p> });

export default function Page() {
  return <FinancialTool toolId="emergency-fund" theme="auto" relatedHref={(slug) => `/calculators/${slug}`} />;
}
