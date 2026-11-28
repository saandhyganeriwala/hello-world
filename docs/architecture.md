# Architecture and decisions

```
packages/finance-engine   pure TypeScript engine: core primitives + one module per tool (no DOM, no network)
packages/tax-rules        versioned Indian tax rule sets + calculator
packages/test-fixtures    independent Python reference implementation + hand-worked fixtures
packages/ui               React components, monochrome design system (styles.css), charts, ten tool UIs
packages/widgets          distributable builds: custom element, mountTool(), per-tool bundles, iframe, React
apps/web                  Next.js public site, developer pages, checkout/entitlement/download API routes
```

All UI reads engine outputs; there are no formulas in JSX. Public and licensed versions render the same components.

## ADR-001 Monorepo with pnpm workspaces
Engine, rules, UI and widgets ship separately but share one implementation. pnpm keeps a strict lockfile (`pnpm-lock.yaml`); versions are pinned exactly (`.npmrc save-exact`).

## ADR-002 Dependency-free engine and validation
The engine has zero runtime dependencies (no zod/decimal libraries) so the widget bundle stays small and auditable. Validation is a small `Validator` class. Loan ledgers use integer paise; tax uses rupees with statutory ₹10 rounding; simulations use IEEE doubles (documented precision).

## ADR-003 Monochrome design system with secondary encoding
Following the owner's preference for a plain, minimal, no-colour presentation, the default theme is black/white/grey with an editorial serif for headings. Chart series are distinguished by line style (solid/dash/dot), grey level, direct labels and a legend; negative values use hatching. Every chart has a table view. Brand colours are theme tokens (`--fdl-primary`, …).

## ADR-004 Cooperative chunked simulation instead of a mandatory Web Worker
Spec suggests a Web Worker. Embeddable widgets would then need a separate worker file or a `blob:` URL (blocked by many host CSPs). Measured cost: 1,000 paths × 180–300 months × 3–5 strategies runs in roughly 0.2–1.5 s on a desktop. `runChunked()` yields to the event loop every 25–50 paths, reports progress and supports `AbortSignal` cancellation, so the UI remains responsive. The engine functions are worker-safe, so a host can move them into a Worker without changes.

## ADR-005 Next.js App Router; static tool pages, Node route handlers for commerce only
Tool pages are pre-rendered (SSG) with real explanatory HTML; calculators hydrate on the client. Only `/api/*` runs server code (checkout, webhook, download, recovery). CSP restricts `connect-src` to self on all public pages; the checkout page additionally allows Razorpay.

## ADR-006 JSON-file commerce store
Single-instance JSON store with atomic rename holds purchaser email, order/payment ids and status — never tool inputs. For multi-instance production, replace `lib/commerce/store.ts` with a database (same interface). See deployment.md.

## ADR-007 Liquidation-basis wealth everywhere
All tools report wealth as money actually accessible after selling costs and taxes, with paper values shown separately, to avoid flattering illiquid or leveraged options.

## ADR-008 Tax rules carry review status into the UI
`TaxRuleSet.reviewStatus` is shown as a non-removable banner. Precise tax is computed only for supported cases; others get a labelled manual estimate.
