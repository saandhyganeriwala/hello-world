# Shared conventions

- **Timeline:** monthly. Order: growth → income/spending (incl. events) → loan interest & EMI → prepayments/allocations → surplus to cash reserve then investments; deficit → cash → investments (gains-taxed) → unfunded shortfall (recorded; carried at a stated credit rate).
- **Rates:** market/inflation rates annual effective, monthly = (1+r)^(1/12)−1. Loan rates nominal annual, monthly r/12 (override supported). EMI = P·i/(1−(1+i)^−n); zero-rate P/n; EMI rounded up to the rupee; final payment capped at balance + interest.
- **Resets:** keep EMI / change tenure by default; if that breaches maximum tenure or amortisation, EMI is recomputed and flagged. Alternative: keep tenure / change EMI.
- **Prepayment:** after the month's EMI; reduce-tenure or reduce-EMI; excess above balance returned as cash; charges funded from the same allocation and never silently zero.
- **Wealth:** liquidation basis (after selling costs and capital-gains tax; investments after gains tax; recoverable deposits; minus loans and shortfalls). Paper wealth shown separately. Principal repaid is not double counted.
- **Inflation:** applied once; today's rupees = nominal ÷ (1+π)^(months/12).
- **Returns model (simulation):** ln(1+R_m) ~ N(ln(1+r)/12, σ/√12) so the median compounds at r; correlated factors via Cholesky; seeded mulberry32 PRNG; common random numbers across strategies.
- **Break-evens:** grid scan + bisection of every sign change; report unique/multiple/none/always-ahead within stated bounds.
- **IRR:** only when a unique root exists; NPV and terminal wealth primary.
- **Reserve hierarchy:** cash → accessible investments (haircut, delay) → reliable approved credit → unmet. Locked assets never used.
