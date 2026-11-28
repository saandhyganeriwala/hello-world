"use client";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { TOOLS, CATEGORY_LABEL, type Category } from "@fdl/ui/registry";
import Glyph from "./Glyph";

export default function Catalog({ showFilters = true, group = true }: { showFilters?: boolean; group?: boolean }) {
  const [cat, setCat] = useState<Category | "all">("all");
  const [q, setQ] = useState("");
  const list = useMemo(() => TOOLS.filter((t) => (cat === "all" || t.categories.includes(cat)) && (!q || `${t.short} ${t.question} ${t.keywords.join(" ")}`.toLowerCase().includes(q.toLowerCase()))), [cat, q]);
  const groups: (Category | "all")[] = group && cat === "all" && !q ? ["housing", "life", "tax"] : ["all"];
  return (
    <div style={{ display: "grid", gap: 24 }}>
      {showFilters ? (
        <div className="filters" role="search">
          {(["all", "housing", "life", "tax"] as const).map((c) => <button key={c} type="button" className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c === "all" ? "All tools" : CATEGORY_LABEL[c]}</button>)}
          <label className="sr-only" htmlFor="tool-search">Search tools</label>
          <input id="tool-search" className="search" type="search" placeholder="Search: rent, tax, goals…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      ) : null}
      {groups.map((g) => {
        const items = g === "all" ? list : list.filter((t) => t.categories.includes(g)); // a tool may appear in two groups; it always links to one canonical route
        const seen = new Set<string>();
        const uniq = items.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
        if (!uniq.length) return <p key={g} className="muted">No tools match.</p>;
        return (
          <section key={g} aria-labelledby={`g-${g}`} style={{ display: "grid", gap: 14 }}>
            {g !== "all" ? <h3 id={`g-${g}`} className="h3">{CATEGORY_LABEL[g]}</h3> : <h3 id="g-all" className="sr-only">Tools</h3>}
            <div className="tiles">
              {uniq.map((t) => (
                <Link key={t.id} href={`/tools/${t.slug}`} className="tile">
                  <Glyph kind={t.visual} />
                  <span className="tile-n">Tool {String(t.n).padStart(2, "0")}</span>
                  <h4 className="tile-title">{t.short}</h4>
                  <p className="tile-q">{t.question}</p>
                  <p className="tile-q" style={{ color: "var(--text)" }}>{t.outcome}</p>
                  <span className="tile-cta">Start →</span>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
