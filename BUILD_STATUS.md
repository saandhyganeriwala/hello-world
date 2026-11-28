# Build status — 2026-11-28

## Summary
All ten tools are implemented end-to-end (engine → UI → public route → embeddable widget) on one shared engine. Public site, developer page with live sandbox, sandbox checkout/entitlements/downloads, release ZIP, documentation and automated tests are in place. **Production launch remains blocked** by owner/reviewer gates listed below.

## Milestones
| Milestone | Status |
|---|---|
| 1. Foundation (monorepo, primitives, tax rules, independent fixtures, ADRs, source registry) | ✅ done |
| 2. Vertical slice: tool 7 end-to-end incl. widget + offline test | ✅ done |
| 3. Tools 1, 2, 8, 3, 5, 4, 9, 10, 6 | ✅ done (tax module labelled *draft / unreviewed*) |
| 4. Website, unique SEO content, developer playground/docs, widget builds, ZIP, sandbox checkout, recovery | ✅ done (mock + Razorpay test mode wired; not exercised against real Razorpay — no credentials) |
| 5. Regression, offline, a11y, screenshots, bundle/secret audit, review packet, deploy guide | ✅ done (see results) |

## Commands and results (this run)
| Command | Result |
|---|---|
| `pnpm test` (Vitest) | **210 passed**, 0 failed — 15 files: core, tax (36 Python-reference thresholds + hand cases), 10 tools, commerce |
| `pnpm --filter @fdl/web e2e` (Playwright, Chromium) | **18 passed** — every tool renders without console errors or NaN; axe: 0 serious/critical violations on all tools, home, tools, developers, methodology; privacy (no input in any request, no non-same-origin request); keyboard steps; reset/sample/export; simulation; mock checkout → ZIP download (200, `application/zip`); tampered link 403; tampered amount ignored; offline widget ×2 with hostile CSS, 0 external requests |
| `pnpm lint` (architecture/privacy/secret rules) | ok |
| `pnpm typecheck` (root + web) | ok |
| `next build` | ok — 36 pages (10 tool routes SSG) |
| `pnpm build:widgets` | ok — full bundle 265 KB IIFE (min), per-tool ~255–266 KB (React bundled), React build 86 KB (React external) |
| `pnpm release:zip` | ok — 2.7 MB, 172 files, SHA-256 manifest; secret scan clean; extracted source: `pnpm install --offline` + 197 tests pass |
| Responsive sweep 320/390/1440 px, all tool pages + home + developers | no horizontal page overflow; no console errors |

### Measured performance (Chromium, 390 px viewport, 4× CPU throttle, local production server)
| Page | First contentful paint | Load event | Transferred |
|---|---|---|---|
| Home | 244 ms | 631 ms | 136 KB |
| Tool 1 (buy/rent/wait) | 240 ms | 430 ms | 100 KB |
| Tool 7 | 228 ms | 251 ms | 15 KB (cached shared chunks) |
| Tool 6 | 108 ms | 167 ms | 12 KB (cached) |
Edit → updated result, tool 1 (heaviest deterministic model incl. sensitivities): 396 ms. Simulation, 1,000 paths: tool 7 1.0 s, tool 1 1.9 s (UI responsive, cancellable). Not measured on a physical phone — do that before launch.

## Where things are
- Engine: `packages/finance-engine/src/{core,tools}` · Tax: `packages/tax-rules/src` · Fixtures: `packages/test-fixtures`
- UI: `packages/ui/src` · Widgets: `packages/widgets` (examples in `examples/`) · Site: `apps/web`
- Docs: `docs/` (architecture, methodology, sources/registry, integration, deployment, launch-checklist, finance-review-packet, known-limitations, commercial/license-draft) · Screenshots: `docs/screenshots/`
- Env template: `.env.example`

## Blocked / needs the owner (launch gates)
1. **Tax rules review** by a qualified Indian tax professional (FY 2025-26 is an engineering transcription; TY 2026-27 is secondary-sources-only with no 2025-Act section mapping). The UI shows a draft banner.
2. **Legal/SEBI review** of public and licensed flows; privacy notice, terms, licence (all drafts).
3. **Commercial terms**: licence, GST treatment and invoice format, refund policy, update entitlement.
4. **Razorpay** merchant credentials + test-mode end-to-end with real sandbox keys (code paths unit-tested with a mocked provider only), then live approval flag.
5. **Email provider** (receipts currently written to a local outbox) and a production database (JSON store is single-instance).
6. Usability-tested completion times (tiles omit them until measured); physical-device performance.

## Budget / model usage
This build ran inside a claude.ai Claude Code cloud session chosen by the owner (after a reminder that it is not billed to Console API credits). The session has no access to token or cost counters, so model usage and cost are **not recorded here**; check the account's usage page. No model calls are made by the product.

## Unresolved assumptions
- HRA 50% city list for TY 2026-27 not verified (user selects).
- Property LTCG default 12.5% without indexation; grandfathering options not modelled.
- Simulation runs on the main thread in chunks (ADR-004) instead of a Web Worker.

## Resume instructions
`pnpm install && pnpm test && pnpm build:widgets && pnpm --filter @fdl/web build && COMMERCE_MODE=mock pnpm start`. Next steps: work through docs/launch-checklist.md; add real Razorpay test keys (`.env.example`) and run the test-mode flow in docs/deployment.md.
