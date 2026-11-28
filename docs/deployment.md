# Deployment and configuration

## Run locally
```bash
pnpm install
pnpm test                 # unit tests (engine, tax, commerce)
pnpm build:widgets        # widget bundles → packages/widgets/dist
pnpm --filter @fdl/web build && COMMERCE_MODE=mock pnpm start   # http://localhost:3000
pnpm release:zip          # → release/financial-decision-lab-developer-edition.zip
pnpm --filter @fdl/web e2e   # Playwright (expects a production build)
```
No API keys or model access are needed to run or test any tool.

## Environment variables (server only — see `.env.example`)
| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | canonical URL, sitemap, links in emails |
| `NEXT_PUBLIC_BRAND_NAME` | configurable brand name |
| `COMMERCE_MODE` | `disabled` (default), `mock`, `razorpay-test`, `razorpay-live` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | from the owner's Razorpay dashboard (test keys first) |
| `COMMERCE_LIVE_APPROVED` | must be `true` for live mode — set only after merchant approval, legal/tax review and owner sign-off |
| `DOWNLOAD_SIGNING_SECRET` | ≥ 32 random characters; signs expiring download and recovery links |
| `PRODUCT_PRICE_PAISE`, `GST_MODE`, `GST_RATE` | price configuration (server-side only) |
| `COMMERCE_DATA_DIR` | private directory for the order store and outbox (not web-served; back it up) |
| `RELEASE_ZIP_PATH` | private path to the ZIP served by `/api/download` |
| `DOWNLOAD_TTL_SECONDS` | link lifetime (default 24 h) |

## Razorpay setup (test mode)
1. Create test keys; set `COMMERCE_MODE=razorpay-test`.
2. Add a webhook to `https://<site>/api/webhooks/razorpay` for `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`; set the same secret in `RAZORPAY_WEBHOOK_SECRET`.
3. Buy with a test card; confirm the order turns `paid` via both the verify call and the webhook (idempotent), the outbox shows a receipt, and the download link works and expires.

## Production checklist
- Replace the JSON store with a database (Postgres) implementing `Store`; daily backups; retain order records per tax law; no tool inputs are ever stored.
- Configure an email provider in `lib/commerce/email.ts` (transactional; SPF/DKIM).
- Store the ZIP in private object storage and stream it through `/api/download` (or issue short-lived signed URLs from the storage provider).
- Run behind HTTPS; keep rate limits (move to a shared store if horizontally scaled).
- Monitoring: request/5xx metrics and webhook failures only — never financial inputs, never request bodies.
- Failure recovery: webhooks are idempotent; re-delivery repairs missed confirmations; buyers can self-serve links at `/account`.
