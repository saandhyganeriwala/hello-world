# Integration guide

The same content is published at `/developers/docs` on the site.

## Files
- `dist/fdl-widgets.iife.js` — all tools, global `FDL`, auto-registers `<fdl-tool>`.
- `dist/fdl-widgets.js` — ES module.
- `tools/<toolId>/` — one tool: `<toolId>.js`, `fdl-widgets.css`, offline demo `index.html`.
- `react/` — `FinancialTool` React component (React ≥ 18 peer) + CSS.
- `dist/iframe.html`, `iframe.js`, `fdl-iframe-host.js` — iframe option.

## Custom element
```html
<fdl-tool tool="emergency-fund" theme="light" layout="compact" header="false"></fdl-tool>
<script src="/fdl/fdl-widgets.iife.js" defer></script>
```
Attributes: `tool` (required), `theme` = light|dark|auto, `layout` = full|compact, `header` = "false" to hide the title block.

## Programmatic
```js
const h = FDL.mountTool(el, { toolId, theme, layout, showHeader, initialAssumptions, shadow: true, relatedHref });
h.update({ theme: "dark" }); h.unmount();
```
`theme` may be an object: `{ base, primary, secondary, background, surface, text, muted, accent, success, warning, border, fontFamily, displayFontFamily, radius, spacing }`. Values are sanitised. Multiple mounts are isolated; `unmount()` cancels running simulations and removes listeners.

## Data
No network requests. No events are emitted to the host. Inputs never leave the widget. Optional local save uses `localStorage` key `fdl:v1:<toolId>` only after the user opts in.

## React / Next.js
```tsx
import { FinancialTool } from "fdl-widgets-react"; import "fdl-widgets-react/fdl-widgets.css";
<FinancialTool toolId="multi-goal" theme="auto" />
```
Client-only; in Next.js App Router use `"use client"` or `next/dynamic` with `ssr: false`.

## Iframe
`iframe.html?tool=<id>&theme=light&parentOrigin=https://www.example.com` posts `{type:"fdl:height",height}` only to `parentOrigin`. Host: `FDLIframe.autoResize(frame, "https://tools.example.com")` validates origin and source.

## Engine API
Every tool exposes `runTNN(input)` → `{ ok, issues, result, assumptions, warnings, limitations, engineVersion }`, plus `simulateTNN` where available, and `TNN_DEMO` sample inputs. Types are exported from `source/packages/finance-engine/src/tools`.

## Tax versioning
Rule sets: `IN-FY2025-26`, `IN-TY2026-27`, each with `lawVersion`, `lastVerified`, `sourceURLs`, `supportedCases`, `reviewStatus`. Deploy new releases to receive updates.

## Testing your integration
Open `examples/html/index.html` offline: it mounts two widgets on a page with hostile CSS to demonstrate isolation.
