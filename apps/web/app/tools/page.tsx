import type { Metadata } from "next";
import Catalog from "@/components/Catalog";
export const metadata: Metadata = { title: "All financial decision tools", description: "Ten free, private decision tools for Indian households — housing, goals, family and tax.", alternates: { canonical: "/tools" } };
export default function ToolsPage() {
  return (
    <div className="wrap" style={{ paddingTop: 48, display: "grid", gap: 28 }}>
      <header style={{ display: "grid", gap: 12 }}><p className="eyebrow">Free · private · no sign-up</p><h1 className="h1" style={{ fontSize: "clamp(34px,5vw,56px)" }}>All tools</h1><p className="lede">Pick the decision in front of you. Each tool starts with a few essentials and a labelled sample you can replace.</p></header>
      <Catalog />
    </div>
  );
}
