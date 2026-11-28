# Financial Decision Lab

Ten India-first financial **decision** tools — not calculators. Each compares real alternatives under the same budget and horizon, shows cash safety separately from wealth, makes every assumption visible and says what would change the answer.

- **Public site:** all ten tools free, anonymous, private (nothing leaves the browser).
- **Developer edition:** self-hosted widgets + source for ₹10,000 (draft terms; payments in sandbox).
- **Zero LLM / runtime-service dependency.** No API keys are needed to run or test anything.

| # | Tool | Route |
|---|---|---|
| 1 | Buy, rent or wait? | `/tools/buy-rent-or-wait` |
| 2 | How much down payment is enough? | `/tools/down-payment-optimizer` |
| 3 | I received a lump sum | `/tools/windfall-planner` |
| 4 | The career cost of owning a home | `/tools/career-cost-of-owning` |
| 5 | Can I afford all my goals? | `/tools/multi-goal-planner` |
| 6 | Which tax regime works with my home loan? | `/tools/tax-regime-home-loan` |
| 7 | Prepay my loan or invest? | `/tools/prepay-or-invest` |
| 8 | How big should my emergency fund be? | `/tools/emergency-fund` |
| 9 | Supporting parents while planning my future | `/tools/supporting-parents` |
| 10 | Rental property or financial assets? | `/tools/property-vs-financial-assets` |

## Run it
```bash
pnpm install
pnpm test                                   # 210 unit tests (engine, tax, commerce)
pnpm build:widgets                          # embeddable bundles
pnpm --filter @fdl/web build
COMMERCE_MODE=mock pnpm start               # http://localhost:3000
pnpm --filter @fdl/web e2e                  # 18 Playwright tests (a11y, privacy, checkout, offline widget)
pnpm release:zip                            # developer-edition ZIP
pnpm lint && pnpm typecheck
```

## Layout
```
packages/finance-engine   pure TS engine (core primitives + one module per tool)
packages/tax-rules        versioned FY 2025-26 / TY 2026-27 rule sets + calculator
packages/test-fixtures    independent Python reference + hand-worked fixtures
packages/ui               React components, monochrome design system, charts, tool UIs
packages/widgets          custom element, mountTool, per-tool bundles, iframe, React build
apps/web                  Next.js site, developer pages, checkout/entitlement API
docs/                     architecture, methodology, sources, deployment, launch checklist
```

**Status:** see [BUILD_STATUS.md](BUILD_STATUS.md). Not approved for production: tax rules, legal/SEBI review, commercial terms and live payments are open launch gates ([docs/launch-checklist.md](docs/launch-checklist.md)).

Not financial, tax, legal or investment advice.
