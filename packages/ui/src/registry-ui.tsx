import React, { createContext, useContext } from "react";
import { TOOLS, type ToolMeta } from "./registry";

export interface ToolUIProps {
  initialInputs?: Record<string, unknown>;
  headless?: boolean;
  onNavigate?: (toolId: string, handoff?: unknown) => void;
}

/** Host environment: how to link to other tools (site routes) — widgets may provide none. */
export const ToolEnv = createContext<{ hrefFor?: (t: ToolMeta) => string }>({});

export function RelatedTools({ current, ids, onNavigate }: { current: string; ids: string[]; onNavigate?: ToolUIProps["onNavigate"] }) {
  const env = useContext(ToolEnv);
  if (!env.hrefFor) return null;
  const items = ids.map((id) => TOOLS.find((t) => t.id === id)).filter(Boolean) as ToolMeta[];
  return (
    <nav aria-label="Related tools" className="fdl-section">
      <h3 className="fdl-section__title">Related decisions</h3>
      <div className="fdl-related">
        {items.filter((t) => t.id !== current).map((t) => (
          <a key={t.id} href={env.hrefFor!(t)} onClick={onNavigate ? (e) => { e.preventDefault(); onNavigate(t.id); } : undefined}>
            {t.short}<small>{t.outcome}</small>
          </a>
        ))}
      </div>
    </nav>
  );
}
