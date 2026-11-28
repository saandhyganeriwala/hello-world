import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatINRCompact } from "@fdl/finance-engine";

/* Monochrome charts: identity is carried by line style (solid/dash/dot), grey level and direct labels plus a legend,
   never colour alone. Every chart ships a table alternative. Tooltips are optional enhancements only. */

const useIsoLayout = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function useWidth<T extends HTMLElement>(fallback = 640): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useIsoLayout(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const cw = Math.round(entries[0].contentRect.width);
      if (cw > 0) setW(cw);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref as React.RefObject<T>, w];
}

export type LineStyle = "solid" | "dash" | "dot";
const DASH: Record<LineStyle, string | undefined> = { solid: undefined, dash: "7 5", dot: "2 4" };
const SERIES_VARS = ["var(--fdl-series-1)", "var(--fdl-series-2)", "var(--fdl-series-3)"];
export const seriesStroke = (k: number) => SERIES_VARS[k % 3];
export const seriesDash = (k: number): LineStyle => (["solid", "dash", "dot"] as LineStyle[])[Math.floor(k / 1) % 3];

function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  if (min === max) { const d = Math.abs(min) || 1; min -= d / 2; max += d / 2; }
  const span = max - min;
  const step0 = Math.pow(10, Math.floor(Math.log10(span / count)));
  const err = (span / count) / step0;
  const step = step0 * (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1);
  const ticks: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 0.5; v += step) ticks.push(+v.toFixed(10));
  return ticks;
}

export function Legend({ items }: { items: { label: string; style: LineStyle; k: number; kind?: "line" | "box" }[] }) {
  return (
    <ul className="fdl-legend" aria-label="Legend">
      {items.map((it) => (
        <li key={it.label}>
          <svg viewBox="0 0 26 10" aria-hidden="true">
            {it.kind === "box"
              ? <rect x="4" y="0" width="18" height="10" rx="2" fill={seriesStroke(it.k)} />
              : <line x1="1" x2="25" y1="5" y2="5" stroke={seriesStroke(it.k)} strokeWidth="2.5" strokeDasharray={DASH[it.style]} strokeLinecap="round" />}
          </svg>
          {it.label}
        </li>
      ))}
    </ul>
  );
}

export interface TableSpec { caption: string; columns: string[]; rows: (string | number)[][] }

export function DataTable({ spec }: { spec: TableSpec }) {
  return (
    <div className="fdl-tablewrap" tabIndex={0} role="region" aria-label={spec.caption}>
      <table className="fdl-table">
        <caption className="fdl-sr">{spec.caption}</caption>
        <thead><tr>{spec.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>{spec.rows.map((r, i) => <tr key={i}>{r.map((c, j) => j === 0 ? <th key={j} scope="row" style={{ fontWeight: 500 }}>{c}</th> : <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Frame with title, description, legend and a Chart/Table toggle. */
export function ChartFrame({ title, desc, legend, table, children, defaultView = "chart" }: { title: string; desc?: React.ReactNode; legend?: React.ReactNode; table: TableSpec; children: React.ReactNode; defaultView?: "chart" | "table" }) {
  const [view, setView] = useState<"chart" | "table">(defaultView);
  return (
    <figure className="fdl-chart">
      <div className="fdl-chart__head">
        <div>
          <div className="fdl-chart__title">{title}</div>
          {desc ? <div className="fdl-chart__desc">{desc}</div> : null}
        </div>
        <div className="fdl-tabs fdl-noprint" role="group" aria-label={`${title}: view as`}>
          <button type="button" aria-pressed={view === "chart"} onClick={() => setView("chart")}>Chart</button>
          <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>Table</button>
        </div>
      </div>
      {view === "chart" ? <>{legend}{children}</> : <DataTable spec={table} />}
    </figure>
  );
}

export interface LineSeries { id: string; label: string; points: { x: number; y: number }[]; band?: { x: number; lo: number; hi: number }[] }

export function LineChart({ series, height = 260, xFormat = (x) => String(x), yFormat = (y) => formatINRCompact(y, 1), markers = [], ariaLabel, yZero = true, hLines = [] }: {
  series: LineSeries[]; height?: number; xFormat?: (x: number) => string; yFormat?: (y: number) => string;
  markers?: { x: number; label: string }[]; ariaLabel: string; yZero?: boolean; hLines?: { y: number; label: string }[];
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const m = { t: 14, r: width < 480 ? 12 : 96, b: 28, l: 58 };
  const iw = Math.max(50, width - m.l - m.r), ih = height - m.t - m.b;
  const xs = useMemo(() => Array.from(new Set(series.flatMap((s) => s.points.map((p) => p.x)))).sort((a, b) => a - b), [series]);
  const allY = series.flatMap((s) => [...s.points.map((p) => p.y), ...(s.band?.flatMap((b) => [b.lo, b.hi]) ?? [])]).concat(hLines.map((h) => h.y));
  let yMin = Math.min(...allY), yMax = Math.max(...allY);
  if (yZero) { yMin = Math.min(0, yMin); yMax = Math.max(0, yMax); }
  const ticks = niceTicks(yMin, yMax, Math.max(3, Math.min(6, Math.floor(ih / 42))));
  yMin = Math.min(yMin, ticks[0]); yMax = Math.max(yMax, ticks[ticks.length - 1]);
  const xMin = xs[0] ?? 0, xMax = xs[xs.length - 1] ?? 1;
  const X = (x: number) => m.l + (xMax === xMin ? iw / 2 : ((x - xMin) / (xMax - xMin)) * iw);
  const Y = (y: number) => m.t + ih - ((y - yMin) / (yMax - yMin || 1)) * ih;
  const xTickEvery = Math.max(1, Math.ceil(xs.length / Math.max(2, Math.floor(iw / 70))));
  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = (e.currentTarget as SVGRectElement).getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * iw;
    let best = 0, bd = Infinity;
    xs.forEach((x, k) => { const d = Math.abs(X(x) - m.l - px); if (d < bd) { bd = d; best = k; } });
    setHover(best);
  };
  // Direct end labels, nudged apart to avoid collisions
  const ends = series.map((s, k) => ({ k, label: s.label, y: s.points.length ? Y(s.points[s.points.length - 1].y) : 0 })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;
  const hx = hover != null ? xs[hover] : null;
  return (
    <div className="fdl-chartbox" ref={ref}>
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        {ticks.map((t) => (
          <g key={t}>
            <line className={t === 0 ? "fdl-zero" : "fdl-gridline"} x1={m.l} x2={m.l + iw} y1={Y(t)} y2={Y(t)} />
            <text x={m.l - 8} y={Y(t) + 4} textAnchor="end">{yFormat(t)}</text>
          </g>
        ))}
        {xs.map((x, k) => (k % xTickEvery === 0 || k === xs.length - 1) ? <text key={x} x={X(x)} y={height - 8} textAnchor="middle">{xFormat(x)}</text> : null)}
        {hLines.map((h) => (
          <g key={h.label}>
            <line x1={m.l} x2={m.l + iw} y1={Y(h.y)} y2={Y(h.y)} stroke="var(--fdl-text)" strokeDasharray="1 3" />
            <text x={m.l + 4} y={Y(h.y) - 4} className="fdl-lbl" style={{ fontWeight: 500 }}>{h.label}</text>
          </g>
        ))}
        {markers.map((mk) => (
          <g key={mk.label + mk.x}>
            <line x1={X(mk.x)} x2={X(mk.x)} y1={m.t} y2={m.t + ih} stroke="var(--fdl-text)" strokeDasharray="2 3" strokeWidth={1} />
            <text x={X(mk.x) + 4} y={m.t + 10} className="fdl-lbl" style={{ fontWeight: 500 }}>{mk.label}</text>
          </g>
        ))}
        {series.map((s, k) => s.band ? (
          <path key={s.id + "b"} d={`M${s.band.map((b) => `${X(b.x)},${Y(b.hi)}`).join("L")}L${[...s.band].reverse().map((b) => `${X(b.x)},${Y(b.lo)}`).join("L")}Z`}
            fill={seriesStroke(k)} opacity={0.12} />
        ) : null)}
        {series.map((s, k) => (
          <path key={s.id} d={s.points.map((p, i) => `${i ? "L" : "M"}${X(p.x)},${Y(p.y)}`).join("")} fill="none"
            stroke={seriesStroke(k)} strokeWidth={2} strokeDasharray={DASH[seriesDash(k)]} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {width >= 480 ? ends.map((e) => <text key={e.label} x={m.l + iw + 8} y={e.y + 4} className="fdl-lbl">{e.label.length > 15 ? e.label.slice(0, 14) + "…" : e.label}</text>) : null}
        {hx != null ? (
          <g>
            <line x1={X(hx)} x2={X(hx)} y1={m.t} y2={m.t + ih} stroke="var(--fdl-text)" strokeWidth={1} />
            {series.map((s, k) => { const p = s.points.find((q) => q.x === hx); return p ? <circle key={s.id} cx={X(hx)} cy={Y(p.y)} r={4} fill="var(--fdl-background)" stroke={seriesStroke(k)} strokeWidth={2} /> : null; })}
          </g>
        ) : null}
        <rect x={m.l} y={m.t} width={iw} height={ih} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
      </svg>
      {hx != null ? (
        <div className="fdl-tip" style={{ left: Math.min(width - 170, X(hx) + 10), top: m.t }} aria-hidden="true">
          <strong>{xFormat(hx)}</strong>
          {series.map((s) => { const p = s.points.find((q) => q.x === hx); return p ? <div key={s.id}>{s.label}: {yFormat(p.y)}</div> : null; })}
        </div>
      ) : null}
    </div>
  );
}

/** Horizontal bars, one row per category; optional second value as a hollow bar for comparison. */
export function BarList({ rows, format = (v) => formatINRCompact(v, 1), ariaLabel, highlight }: { rows: { label: string; value: number; note?: string }[]; format?: (v: number) => string; ariaLabel: string; highlight?: string }) {
  const max = Math.max(1e-9, ...rows.map((r) => Math.abs(r.value)));
  const hasNeg = rows.some((r) => r.value < 0);
  return (
    <div role="img" aria-label={ariaLabel} style={{ display: "grid", gap: 10 }}>
      {rows.map((r) => {
        const w = (Math.abs(r.value) / max) * (hasNeg ? 50 : 100);
        return (
          <div key={r.label} style={{ display: "grid", gap: 3 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, gap: 8 }}>
              <span style={{ fontWeight: r.label === highlight ? 650 : 450 }}>{r.label}</span>
              <span className="fdl-num" style={{ fontWeight: 600 }}>{format(r.value)}</span>
            </div>
            <div style={{ position: "relative", height: 10, background: "var(--fdl-grid)", borderRadius: 3 }}>
              <div style={{ position: "absolute", top: 0, bottom: 0, borderRadius: 3, left: hasNeg ? (r.value < 0 ? `${50 - w}%` : "50%") : 0, width: `${w}%`,
                background: r.label === highlight ? "var(--fdl-series-1)" : "var(--fdl-series-2)",
                backgroundImage: r.value < 0 ? "repeating-linear-gradient(45deg, transparent 0 3px, var(--fdl-background) 3px 5px)" : undefined }} />
              {hasNeg ? <div style={{ position: "absolute", left: "50%", top: -3, bottom: -3, width: 1, background: "var(--fdl-text)" }} /> : null}
            </div>
            {r.note ? <div style={{ fontSize: 12, color: "var(--fdl-muted)" }}>{r.note}</div> : null}
          </div>
        );
      })}
    </div>
  );
}

/** Waterfall: start → steps (+/−) → end. Negative steps are hatched (texture, not colour). */
export function Waterfall({ steps, ariaLabel, format = (v) => formatINRCompact(v, 1), height = 240 }: { steps: { label: string; value: number; kind: "total" | "delta" }[]; ariaLabel: string; format?: (v: number) => string; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const m = { t: 22, r: 8, b: 44, l: 8 };
  const iw = width - m.l - m.r, ih = height - m.t - m.b;
  let run = 0;
  const bars = steps.map((s) => {
    if (s.kind === "total") { run = s.value; return { ...s, from: 0, to: s.value }; }
    const from = run; run += s.value; return { ...s, from, to: run };
  });
  const lo = Math.min(0, ...bars.map((b) => Math.min(b.from, b.to))), hi = Math.max(0, ...bars.map((b) => Math.max(b.from, b.to)));
  const Y = (v: number) => m.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const bw = iw / bars.length;
  const pid = useMemo(() => "h" + Math.random().toString(36).slice(2, 8), []);
  return (
    <div ref={ref} className="fdl-chartbox">
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        <defs>
          <pattern id={pid} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="var(--fdl-background)" /><line x1="0" y1="0" x2="0" y2="6" stroke="var(--fdl-series-2)" strokeWidth="3" />
          </pattern>
        </defs>
        <line className="fdl-zero" x1={m.l} x2={m.l + iw} y1={Y(0)} y2={Y(0)} />
        {bars.map((b, k) => {
          const x = m.l + k * bw + bw * 0.15, w = bw * 0.7;
          const y0 = Y(Math.max(b.from, b.to)), y1 = Y(Math.min(b.from, b.to));
          const fill = b.kind === "total" ? "var(--fdl-series-1)" : b.value < 0 ? `url(#${pid})` : "var(--fdl-series-2)";
          return (
            <g key={b.label + k}>
              <rect x={x} y={y0} width={w} height={Math.max(1, y1 - y0)} fill={fill} stroke={b.value < 0 && b.kind !== "total" ? "var(--fdl-series-2)" : "none"} rx={2} />
              <text x={x + w / 2} y={y0 - 6} textAnchor="middle" className="fdl-lbl" style={{ fontSize: width < 420 ? 9.5 : 11 }}>{b.kind === "delta" && b.value > 0 ? "+" : ""}{format(b.value)}</text>
              <text x={x + w / 2} y={height - 26} textAnchor="middle" style={{ fontSize: width < 420 ? 9 : 11 }}>{wrap(b.label, width < 420 ? 9 : 14)[0]}</text>
              <text x={x + w / 2} y={height - 13} textAnchor="middle" style={{ fontSize: width < 420 ? 9 : 11 }}>{wrap(b.label, width < 420 ? 9 : 14)[1] ?? ""}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function wrap(s: string, n: number): string[] {
  const words = s.split(" "); const out: string[] = []; let cur = "";
  for (const w of words) { if ((cur + " " + w).trim().length > n && cur) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }
  if (cur) out.push(cur);
  if (out.length > 2) out[1] = out.slice(1).join(" ").slice(0, n - 1) + "…";
  return out;
}

/** Grid heatmap with value labels in every cell; intensity by |value|, sign by texture. */
export function Heatmap({ xLabels, yLabels, values, format, ariaLabel, xTitle, yTitle }: { xLabels: string[]; yLabels: string[]; values: number[][]; format: (v: number) => string; ariaLabel: string; xTitle: string; yTitle: string }) {
  const max = Math.max(1e-9, ...values.flat().map(Math.abs));
  return (
    <div className="fdl-tablewrap" role="img" aria-label={ariaLabel}>
      <table className="fdl-table" style={{ tableLayout: "fixed", minWidth: 120 + xLabels.length * 74 }}>
        <thead>
          <tr><th scope="col" style={{ width: 120 }}>{yTitle} ↓ · {xTitle} →</th>{xLabels.map((x) => <th key={x} scope="col">{x}</th>)}</tr>
        </thead>
        <tbody>
          {yLabels.map((y, i) => (
            <tr key={y}>
              <th scope="row" style={{ fontWeight: 500 }}>{y}</th>
              {values[i].map((v, j) => {
                const a = Math.abs(v) / max;
                // Two contrast-safe bands: light cells (≤45% ink) carry dark text; dark cells (≥65% ink) carry light text.
                const dark = v >= 0 && a >= 0.5;
                const mix = v >= 0 ? (dark ? 65 + (a - 0.5) * 50 : a * 90) : Math.round(10 + a * 25);
                return (
                  <td key={j} style={{
                    textAlign: "center", fontSize: 12,
                    background: v >= 0 ? `color-mix(in srgb, var(--fdl-text) ${Math.round(mix)}%, var(--fdl-background))` : `repeating-linear-gradient(45deg, var(--fdl-background) 0 4px, color-mix(in srgb, var(--fdl-text) ${mix}%, var(--fdl-background)) 4px 6px)`,
                    color: dark ? "var(--fdl-background)" : "var(--fdl-text)", fontWeight: 600,
                  }}>{format(v)}</td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Scatter of options on two measures (e.g. wealth vs worst reserve) with labelled points — a frontier view. */
export function Scatter({ points, xFormat, yFormat, xTitle, yTitle, ariaLabel, height = 260, line = false }: { points: { id: string; label: string; x: number; y: number; strong?: boolean; muted?: boolean }[]; xFormat: (v: number) => string; yFormat: (v: number) => string; xTitle: string; yTitle: string; ariaLabel: string; height?: number; line?: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const m = { t: 16, r: 24, b: 40, l: 64 };
  const iw = width - m.l - m.r, ih = height - m.t - m.b;
  const xsv = points.map((p) => p.x), ysv = points.map((p) => p.y);
  const xt = niceTicks(Math.min(...xsv), Math.max(...xsv), 4), yt = niceTicks(Math.min(...ysv), Math.max(...ysv), 4);
  const x0 = xt[0], x1 = xt[xt.length - 1], y0 = yt[0], y1 = yt[yt.length - 1];
  const X = (v: number) => m.l + ((v - x0) / (x1 - x0 || 1)) * iw;
  const Y = (v: number) => m.t + ih - ((v - y0) / (y1 - y0 || 1)) * ih;
  const sorted = [...points].sort((a, b) => a.x - b.x);
  return (
    <div ref={ref} className="fdl-chartbox">
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        {yt.map((t) => <g key={"y" + t}><line className="fdl-gridline" x1={m.l} x2={m.l + iw} y1={Y(t)} y2={Y(t)} /><text x={m.l - 8} y={Y(t) + 4} textAnchor="end">{yFormat(t)}</text></g>)}
        {xt.map((t) => <text key={"x" + t} x={X(t)} y={m.t + ih + 16} textAnchor="middle">{xFormat(t)}</text>)}
        <text x={m.l + iw / 2} y={height - 4} textAnchor="middle">{xTitle}</text>
        <text x={12} y={m.t + ih / 2} textAnchor="middle" transform={`rotate(-90 12 ${m.t + ih / 2})`}>{yTitle}</text>
        {line ? <path d={sorted.map((p, i) => `${i ? "L" : "M"}${X(p.x)},${Y(p.y)}`).join("")} fill="none" stroke="var(--fdl-series-2)" strokeWidth={1.5} /> : null}
        {points.map((p) => (
          <g key={p.id}>
            <circle cx={X(p.x)} cy={Y(p.y)} r={p.strong ? 6 : 4.5} fill={p.muted ? "var(--fdl-background)" : "var(--fdl-series-1)"} stroke="var(--fdl-series-1)" strokeWidth={2} />
            {!line || p.strong ? <text x={X(p.x) + 8} y={Y(p.y) - 7} className="fdl-lbl" style={{ fontWeight: p.strong ? 700 : 500 }}>{p.label}</text> : null}
          </g>
        ))}
      </svg>
    </div>
  );
}
