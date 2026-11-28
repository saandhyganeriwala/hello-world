# Finance review packet

For a qualified reviewer. Each item lists what to check and where.

1. **Conventions** — docs/methodology/conventions.md. Monthly ordering, r/12 loan convention, EMI rounding, reset rule.
2. **Independent references** — packages/test-fixtures/reference/generate.py (Python, `decimal`) produces loan schedules, tax at 36 thresholds and a tool-7 case; Vitest compares the engine to them. Hand-worked tax examples with arithmetic in packages/test-fixtures/src/hand.ts.
3. **Tax** — packages/tax-rules/src/rules-in.ts (values), compute.ts (logic). Check: HRA formula, professional tax cap ₹2,500, 80C shared room incl. principal, self-occupied cap, let-out NAV/30%/interest, set-off/carry-forward, 80EEA interaction (only interest beyond the ₹2L cap), rebate marginal relief, surcharge marginal relief, ₹10 rounding.
4. **Parity tests** — tool 1 (frictionless buy vs rent equal), tool 7 (loan rate = return ⇒ equal), tool 10 (property growth = financial return ⇒ equal), tool 4 (equal acceptance ⇒ zero mobility cost).
5. **Conservation tests** — tool 7 zero-return identity; tool 1 no double counting of principal; tool 3 allocations sum exactly to available.
6. **Feasibility** — RBI LTV bands (core/property.ts) and closing costs in cash; infeasible states and corrective changes in tools 1, 2, 10.
7. **Things deliberately simplified** — docs/known-limitations.md.
8. **Sample outputs** — run `pnpm test` and open each tool with its labelled sample; the worked examples on each tool page describe the expected story.
Reviewer sign-off: name / qualification / date / scope — *not yet reviewed*.
