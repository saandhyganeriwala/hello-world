import React from "react";
/** Small monochrome line glyphs, one per decision visual (timeline, frontier, waterfall…). Decorative. */
export default function Glyph({ kind }: { kind: string }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const g: Record<string, React.ReactNode> = {
    timeline: <><path {...p} d="M4 30 C20 28 30 18 44 16 S64 8 72 6" /><path {...p} strokeDasharray="3 3" d="M4 30 C22 30 34 24 48 22 S66 18 72 16" /><line {...p} x1="30" y1="4" x2="30" y2="36" strokeDasharray="1 3" /></>,
    frontier: <><path {...p} d="M6 32 Q22 8 70 6" /><circle cx="22" cy="17" r="2.5" fill="currentColor" /><circle cx="40" cy="10" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><circle cx="58" cy="7" r="2.5" fill="currentColor" /></>,
    waterfall: <><rect x="6" y="6" width="9" height="28" fill="currentColor" /><rect x="20" y="6" width="9" height="8" {...p} /><rect x="34" y="14" width="9" height="8" {...p} /><rect x="48" y="22" width="9" height="6" {...p} /><rect x="62" y="28" width="9" height="6" fill="currentColor" /></>,
    tree: <><path {...p} d="M6 20 L28 20 M28 20 L48 8 M28 20 L48 32 M48 8 L70 4 M48 8 L70 12 M48 32 L70 28 M48 32 L70 36" /><circle cx="28" cy="20" r="2.5" fill="currentColor" /></>,
    bars: <><line {...p} x1="6" y1="8" x2="62" y2="8" /><line {...p} x1="6" y1="20" x2="44" y2="20" /><line {...p} x1="6" y1="32" x2="28" y2="32" strokeDasharray="3 3" /><line {...p} x1="6" y1="4" x2="6" y2="36" /></>,
    matrix: <><rect x="8" y="4" width="28" height="15" {...p} /><rect x="40" y="4" width="28" height="15" fill="currentColor" /><rect x="8" y="22" width="28" height="15" {...p} /><rect x="40" y="22" width="28" height="15" {...p} /></>,
    split: <><path {...p} d="M4 20 L36 20 M36 20 C46 20 52 6 70 6 M36 20 C46 20 52 34 70 34" /><circle cx="36" cy="20" r="2.5" fill="currentColor" /></>,
    survival: <><path {...p} d="M6 6 L6 34 L70 34" /><path {...p} d="M6 10 L20 12 L34 18 L46 26 L58 31 L70 33" /></>,
    cashmap: <><circle cx="16" cy="20" r="10" {...p} /><circle cx="60" cy="20" r="10" {...p} /><path {...p} d="M27 16 L49 16 M44 12 L49 16 L44 20" /><path {...p} strokeDasharray="3 3" d="M49 24 L27 24" /></>,
    heatmap: <>{[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((c) => <rect key={`${r}${c}`} x={6 + c * 13} y={4 + r * 8} width="11" height="6" fill="currentColor" opacity={0.15 + ((r + c) % 5) * 0.18} />))}</>,
  };
  return <svg className="glyph" viewBox="0 0 76 40" aria-hidden="true" focusable="false">{g[kind] ?? null}</svg>;
}
