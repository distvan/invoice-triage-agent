# Tasks: TASK-006

- [ ] 1. Create `tests/review-policy.test.ts` with the imports, the `decision(...)` / `clean(...)` helpers and one test per
      scenario @AC1–@AC10 as mapped in `plan.md` (exact reason strings, `assert.deepEqual`).
- [ ] 2. Create `src/review-policy.ts`: `import type { InvoiceDecision }`, the three exported types exactly as in the task,
      `DEFAULT_THRESHOLDS`.
- [ ] 3. Add `ReviewPolicy` with the private `#thresholds` field and the constructor (`thresholds ?? DEFAULT_THRESHOLDS`),
      with `/** */` comments.
- [ ] 4. Implement `decide`: rules 1–3, then rules 4–6 only for a non-null decision; threshold lookup with
      `Object.hasOwn` and an `undefined` check; reason texts exactly as specified (threshold via `String(...)`, D1).
- [ ] 5. Compute the route from the manual (1–4) and approval (5–6) reason lists; return a new `{ route, reasons }`.
- [ ] 6. Run the gate locally if possible: `node --test`, `tsc`, `biome ci`; fix any `any`, `!` or lint finding.
