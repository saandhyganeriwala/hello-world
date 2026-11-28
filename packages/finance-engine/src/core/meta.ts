export const ENGINE_VERSION = "0.1.0";

export type ToolId =
  | "buy-rent-wait" | "down-payment" | "windfall" | "mobility-premium" | "multi-goal"
  | "tax-regime-home-loan" | "prepay-or-invest" | "emergency-fund" | "family-support" | "property-vs-financial";

export interface Assumption {
  key: string;
  label: string;
  value: string;          // human-readable value incl. unit
  source?: string;        // "User input", "Illustrative default", or a citation
  asOf?: string;
}

export interface ResultEnvelope<R> {
  toolId: ToolId;
  engineVersion: string;
  ok: boolean;
  issues: import("./validate").Issue[];
  result: R | null;
  assumptions: Assumption[];
  warnings: string[];
  limitations: string[];
  taxRuleSet?: string;
}

export function envelope<R>(toolId: ToolId, partial: Omit<ResultEnvelope<R>, "toolId" | "engineVersion">): ResultEnvelope<R> {
  return { toolId, engineVersion: ENGINE_VERSION, ...partial };
}
