"use client";
import React from "react";
import { ToolRenderer, ToolEnv } from "@fdl/ui";

export default function ToolClient({ toolId }: { toolId: string }) {
  return (
    <ToolEnv.Provider value={{ hrefFor: (t) => `/tools/${t.slug}` }}>
      <div className="fdl-root" data-theme="auto">
        <ToolRenderer toolId={toolId} />
      </div>
    </ToolEnv.Provider>
  );
}
