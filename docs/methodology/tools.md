# Tool methodology summaries

Each tool page on the site also carries its methodology, assumptions, limitations, sources and FAQs (`apps/web/lib/content*.ts`). Engine source: `packages/finance-engine/src/tools/tNN-*.ts` (each file starts with a precise description).

| # | Tool | Engine | Core method |
|---|------|--------|-------------|
| 1 | Buy, rent or wait | t01-buy-rent-wait.ts | Three monthly household paths (buy now / rent / rent-then-buy) with equal starting cash; RBI LTV and cash feasibility; relocation (sell / rent out / return) with double housing, sale delay, discount, selling costs and CGT; liquidation net worth; break-even stay; single-driver crossings; 5 stress cases; correlated simulation with Bernoulli events. |
| 2 | Down payment | t02-down-payment.ts | Grid from lender minimum to max cash incl. band and tier edges; hard constraints first; monthly simulation with reserve target, obligations, optional no-foresight prepayment; robust band (base + adverse); preserve/balanced/reduce picks; break-even return; sensitivity grid. |
| 3 | Windfall | t03-windfall.ts | Net available after tax/fees/holdback; four fill orders + custom with lock validation; PV goal top-ups; debt interest saved net of foreclosure fee; concentration; three stress cases; staging simulation. |
| 4 | Mobility premium | t04-mobility.ts | Discrete mutually exclusive offer tree; conditional acceptance by housing; full PV paths; exact decomposition total = intrinsic + mobility cost; career-only premium; break-even uplift/probability; acceptance grid. |
| 5 | Multi-goal | t05-multi-goal.ts | Emergency gap first; monthly required contributions with horizon de-risking; five policies; settlement at due dates; roll-forward option; retirement as corpus or income stream; minimal fixes via bisection; success at due dates and joint essential success in simulation. |
| 6 | Tax regime | t06-tax-regime.ts + tax-rules | 2×2 (old/new × with/without loan) per person; explicit counterfactual; line items; incremental benefit; threshold of extra deductions where old wins; frozen-rules projection with amortising interest; unsupported → manual estimate. |
| 7 | Prepay or invest | t07-prepay-or-invest.ts | Equal capital and monthly budget; splits 0/25/50/75/100% + custom; reduce-tenure/EMI; capped tax shield; discipline (reinvest/consume); unfunded shortfall; break-even return; common-path simulation. |
| 8 | Emergency fund | t08-emergency-fund.ts | Reserve grid × named scenarios; reserve hierarchy with delays, haircuts, market drop, reliable credit; lean/balanced/high; expected cost only with user probabilities; survival curve; sinking funds. |
| 9 | Family support | t09-family-support.ts | Support gap from needs − reliable income − reliable contributions; arrangements change both households; separate liquidity; goals at dates; affordable extra support; care sensitivities. |
| 10 | Property vs financial | t10-property-vs-financial.ts | Common capital and budget; rent net of vacancy/costs/tax (70% NAV − interest); deficits from side investments; liquidation wealth at goal date; NPV/IRR (unique only); grids; forced-sale stress; correlated simulation. |
