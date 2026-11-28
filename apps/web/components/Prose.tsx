import React from "react";
export default function Prose({ eyebrow, title, lede, children }: { eyebrow?: string; title: string; lede?: string; children: React.ReactNode }) {
  return (
    <div className="wrap" style={{ paddingTop: 48 }}>
      <header style={{ display: "grid", gap: 12, marginBottom: 32, maxWidth: "70ch" }}>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 className="h1" style={{ fontSize: "clamp(34px,5vw,56px)" }}>{title}</h1>
        {lede ? <p className="lede">{lede}</p> : null}
      </header>
      <article className="prose">{children}</article>
    </div>
  );
}
