# Known limitations

- **Tax rules are not professionally reviewed.** FY 2025-26 figures are an engineering transcription; tax year 2026-27 relies on secondary sources and has no section mapping to the Income-tax Act 2025. Banner shown in UI. Launch gate.
- **Tax coverage:** resident salaried individuals; slab-rate income. No business income, capital gains, non-residents, brought-forward losses, AMT, clubbing; 80D/80G sub-limits not validated (user enters eligible amounts); ₹30,000 interest cap for delayed construction not modelled (user confirms eligibility).
- **Rental income tax** in tools 1, 4 and 10 is simplified (tool 10 deducts interest; tools 1 and 4 use rate × 70% of rent).
- **Property capital gains** use a flat editable rate; indexation/grandfathering choices and reinvestment exemptions (s.54-type) are not modelled.
- **Simulation** uses log-normal returns with stated correlation; fat tails and regime changes are not modelled. Tool 5 uses one common market factor for all risk classes.
- **Tool 4** treats opportunities as mutually exclusive and acceptance as independent of the offer size beyond what the user enters.
- **Tool 9** retirement readiness compares the general pool at retirement with a single target; post-retirement drawdown for support is not optimised.
- **Tool 10** supports completed property only.
- **Simulation runs on the main thread in chunks** (ADR-004) rather than a Web Worker.
- **Completion times** on catalogue tiles are omitted until usability testing measures them (per spec).
- **Commerce:** JSON-file store (single instance); email transport writes to a local outbox until a provider is configured; production payments blocked until merchant approval, GST/invoice/refund policy and legal review.
- **Analytics:** none installed.
