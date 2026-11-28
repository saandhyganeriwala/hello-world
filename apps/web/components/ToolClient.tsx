"use client";
import React from "react";
import { useRouter } from "next/navigation";
import { ToolRenderer, ToolEnv, TOOLS } from "@fdl/ui";

export default function ToolClient({ toolId }: { toolId: string }) {
  const router = useRouter();
  const onNavigate = (id: string) => { const t = TOOLS.find((x) => x.id === id); if (t) router.push(`/tools/${t.slug}`); };
  return (
    <ToolEnv.Provider value={{ hrefFor: (t) => `/tools/${t.slug}` }}>
      <div className="fdl-root" data-theme="auto">
        <ToolRenderer toolId={toolId} onNavigate={onNavigate} />
      </div>
    </ToolEnv.Provider>
  );
}
