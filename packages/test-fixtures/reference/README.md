# Independent reference implementations

These Python scripts re-implement key calculations **independently** of the TypeScript engine (different language,
`decimal` arithmetic, straightforward loops written from the textbook formulas, not ported from the engine code).
They generate `src/generated/*.json`, which the Vitest suites compare against the engine.

Regenerate: `python3 packages/test-fixtures/reference/generate.py`

Hand-worked examples (tax slabs, rebate, marginal relief) live in `src/hand.ts` with the arithmetic written out in
comments so a reviewer can check them with a calculator.

Fixture source/date is recorded in each generated file (`generatedBy`, `date`).
