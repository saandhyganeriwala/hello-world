import React from "react";
import type { ToolUIProps } from "./registry-ui";
import T01 from "./tools/T01BuyRentWait";
import T02 from "./tools/T02DownPayment";
import T08 from "./tools/T08EmergencyFund";
import T03 from "./tools/T03Windfall";
import T05 from "./tools/T05MultiGoal";
import T04 from "./tools/T04Mobility";
import T09 from "./tools/T09FamilySupport";
import T10 from "./tools/T10PropertyVsFinancial";
import T06 from "./tools/T06TaxRegime";
import T07 from "./tools/T07PrepayOrInvest";

export const TOOL_COMPONENTS: Record<string, React.ComponentType<ToolUIProps>> = {
  "buy-rent-wait": T01,
  "down-payment": T02,
  "windfall": T03,
  "multi-goal": T05,
  "mobility-premium": T04,
  "tax-regime-home-loan": T06,
  "prepay-or-invest": T07,
  "emergency-fund": T08,
  "family-support": T09,
  "property-vs-financial": T10,
};

export function ToolRenderer({ toolId, ...rest }: ToolUIProps & { toolId: string }) {
  const C = TOOL_COMPONENTS[toolId];
  if (!C) return <p className="fdl-callout">This tool is not available in this build.</p>;
  return <C {...rest} />;
}
