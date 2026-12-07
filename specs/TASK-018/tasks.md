# TASK-018: Implementation tasks

1. [ ] Create `tests/eval-runner.test.ts` with helpers `report()` / `item()` and tests `@AC6`, `@AC8` (parse) per plan.md.
2. [ ] Create `src/eval-runner.ts`: exported types, `EvalRunner` with docblocks, `static parse` (plan.md rules and
       messages). Run the parse tests.
3. [ ] Add tests `@AC1`, `@AC2`, `@AC3`, `@AC4`, `@AC9`, `@AC10` (evaluate).
4. [ ] Implement `evaluate` (first matching item, problem order, counts). Run those tests.
5. [ ] Add tests `@AC5`, `@AC7` and the `format` assertion of `@AC1`.
6. [ ] Implement `format` (PASS/FAIL lines, one-decimal percent, `0.0` for total 0, `\n` join, no trailing newline).
7. [ ] `src/cli.ts`: import `resolve`; compute `evalIndex`/`evalPath`; pick `rootArg` skipping the eval path;
       `rootDir = resolve(rootArg ?? "./workspace")` before any use.
8. [ ] `src/cli.ts`: after the env-var check and before `Harness.start`, read and parse the eval file when given.
9. [ ] `src/cli.ts`: after the summary line, print `format(evaluate(report, expected))` and set `process.exitCode = 1`
       when `result.failed > 0`; keep the `finally` shutdown.
10. [ ] Verify: `node --test tests/**/*.test.ts`, `tsc`, `biome ci` all clean (no `any`, no `!`, `.ts` import extensions).
