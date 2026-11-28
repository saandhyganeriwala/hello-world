# Review and launch checklist

Production launch is **blocked** until every item marked ⛔ is done by the owner or a qualified reviewer.

- ⛔ Qualified Indian tax professional reviews `packages/tax-rules` (both rule sets), the source registry and tool 6 outputs against the official estimator at every slab/rebate/surcharge threshold; update `reviewStatus`.
- ⛔ Legal review of public and licensed flows for SEBI investment-adviser boundaries (tools 3, 5, 10 especially), disclaimers, privacy notice, terms and licence.
- ⛔ Owner approves licence terms, price, GST treatment, invoice format, refund policy and update entitlement.
- ⛔ Razorpay merchant onboarding complete; test-mode end-to-end verified; live keys configured; `COMMERCE_LIVE_APPROVED=true`.
- ⛔ Transactional email provider configured and verified.
- ⛔ Production datastore with backups replaces the JSON store.
- Financial review packet (docs/finance-review-packet.md) walked through by a reviewer; sign-off recorded.
- Usability testing to measure completion times before showing them on tiles.
- Performance measured on a real mid-range phone (report numbers, don't estimate).
- Brand name, domain, contact details and operator identity filled in (privacy/terms).
