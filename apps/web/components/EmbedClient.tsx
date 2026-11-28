"use client";
import React from "react";
import { ToolRenderer } from "@fdl/ui";
/** Minimal-chrome page used by the hosted iframe demo. Posts nothing to the parent. */
export default function EmbedClient({ toolId }: { toolId: string }) {
  return <div className="fdl-root" data-theme="auto" data-layout="compact" style={{ padding: 12 }}><ToolRenderer toolId={toolId} /></div>;
}
