"use client";
/**
 * React / Next.js component. Client-only (uses browser APIs for charts and export). In Next.js App Router, import from a
 * file marked "use client" or use next/dynamic with ssr:false. Import "@fdl/widgets/styles.css" once in your app.
 */
import React from "react";
import { ToolRenderer, ToolEnv } from "@fdl/ui";

export interface FinancialToolProps {
  toolId: string;
  theme?: "light" | "dark" | "auto";
  layout?: "full" | "compact";
  showHeader?: boolean;
  initialAssumptions?: Record<string, unknown>;
  relatedHref?: (slug: string) => string;
  style?: React.CSSProperties;
}

export function FinancialTool({ toolId, theme = "light", layout = "full", showHeader = true, initialAssumptions, relatedHref, style }: FinancialToolProps) {
  return (
    <ToolEnv.Provider value={{ hrefFor: relatedHref ? (m) => relatedHref(m.slug) : undefined }}>
      <div className="fdl-root" data-theme={theme} data-layout={layout} style={style}>
        <ToolRenderer toolId={toolId} headless={!showHeader} initialInputs={initialAssumptions} />
      </div>
    </ToolEnv.Provider>
  );
}
export default FinancialTool;
