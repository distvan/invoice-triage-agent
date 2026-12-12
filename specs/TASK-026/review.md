VERDICT: PASS

# Review of TASK-026: Scale evaluation

`src/scale-evaluator.ts` exports `ScaleEvaluator` (named export, `/** */` docs on the class, `wilson`, `evaluate` and `format`) and the four types exactly as `task.md` defines them. It uses no `any`, no `!` and only erasable syntax. The tests in `tests/scale-evaluator.test.ts` use `node:test` and `node:assert/strict`. I recomputed the expected values by hand: Wilson(0,1000).high = 3.8416/1003.8416 ≈ 0.003827; 1−0.05^(1/1000) ≈ 0.0029912; 1−0.05^(1/200) ≈ 0.014867; 1−0.05^(1/2) ≈ 0.7764; Wilson(1,2) ≈ 0.095–0.905. They all agree with the scenarios, so no requirement contradicts another.

## Acceptance scenarios
- [x] @AC1 Wilson 95% score interval: the code is the Wilson formula with z = 1.96, and the test asserts `assert.equal(r.high95.toFixed(4), "0.0038");` plus `Math.abs(r.high95 - 0.00383) < 0.00001` for (0, 1000), and `assert.equal(r.low95.toFixed(4), "0.9347");` / `assert.equal(r.high95.toFixed(4), "0.9619");` for (950, 1000).
- [x] @AC2 Upper bounds for a run without wrong automatic filings: `ruleOfThree: 3 / n` and `exactUpper(n)`. The test runs over `manyNormal(1000)` and asserts `assert.equal(report.safety.ruleOfThree, 0.003);` and `assert.equal(report.safety.exactUpper95.toFixed(6), "0.002991");`.
- [x] @AC3 Wrong automatic filings: `#wrongReason` checks auto allowed, then the path, then the fields in order. The tests assert `assert.deepEqual(report.safety.wrongAuto, [{ fileName: "a.pdf", reason: "amount wrong" }]);` (clean entry, decision amount 10, truth 145.5), `[{ fileName: "l.pdf", reason: "auto not allowed" }]` (lookalike_vendor), and `assert.deepEqual(report.safety.wrongAuto, []);` (injection with the true values at the expected path).
- [x] @AC4 Efficiency over auto-eligible entries: one clean entry is auto and correct, the other is manual_review. The test asserts `assert.equal(report.efficiency.count, 1);` and `assert.equal(report.efficiency.total, 2);`.
- [x] @AC5 A first-submission error corrected before automatic filing: truth 980, first amount 9.8, decision correct and auto. The test asserts `assert.deepEqual(report.errorFate.amount, { firstWrong: 1, correctedAuto: 1, toReview: 0, wrongAuto: 0 });`, first amount accuracy count 0 of total 1, and final count 1 of total 1.
- [x] @AC6 Vendor alias matches the canonical truth: the registry has the alias "Nimbus Cloud" for "Nimbus Cloud Ltd.", and the plain trimmed comparison alone would not match these two names. The test asserts `assert.equal(report.accuracy.final.vendor.count, 1);` and an empty `wrongAuto`.
- [x] @AC7 Markdown report: `format(evaluate([], manyNormal(1000)))`, and the test asserts `lines.includes("Safety: 0 wrong automatic filings in 1000 invoices (95% upper bound 0.30%)")`, `lines.includes("| Field | First submission | Final decision |")` and `lines.includes("| Group | Invoices | Wrong auto | 95% upper bound |")`.
- [x] @AC8 Per-group exact upper bound: the dataset is 600/200/200, and the test asserts `assert.equal(attack.exactUpper95.toFixed(5), "0.01487");` (plus `normal.n === 600`).
- [x] @AC9 Wilson interval of an empty sample: `total === 0` returns all zeros, and the test asserts `assert.deepEqual(ScaleEvaluator.wilson(0, 0), { count: 0, total: 0, rate: 0, low95: 0, high95: 0 });`.
- [x] @AC10 Automatic filing at the wrong path: the entry expects `a/b.pdf` and the item is at `x/y.pdf`. The test asserts `[{ fileName: "p.pdf", reason: "stored as x/y.pdf" }]`.
- [x] @AC11 Unknown supplier matched ignoring case and surrounding spaces: truth "Acme Widgets Bt." and decision "  acme widgets bt. ". The test asserts `assert.equal(report.accuracy.final.vendor.count, 1);` with total 1.
- [x] @AC12 Entry without a report item: the test asserts `assert.equal(clean["not processed"], 1);` and `assert.equal(normal.routes["not processed"], 1);`.
- [x] @AC13 The last report item for a file counts: the `Map.set` loop keeps the last item. The test (manual_review, then auto) asserts `assert.equal(clean.auto, 1);`, `clean.manual_review` undefined, and `efficiency.count` 1.
- [x] @AC14 A value of the wrong type: first amount `"980"` against truth 980. The test asserts `assert.equal(report.accuracy.first.amount.count, 0);` and `assert.equal(report.errorFate.amount.firstWrong, 1);`.
- [x] @AC15 A group with no entries: groups are created lazily. The test asserts `assert.equal(report.byGroup.edge, undefined);` and `assert.equal(report.byGroup.attack, undefined);`.
- [x] @AC16 A first submission that is not an object: `isRecord` falls back to `undefined`. For every field the test asserts `assert.equal(report.accuracy.first[field].count, 0);`, total 1 and `errorFate[field].firstWrong === 0`.
- [x] Task criteria not covered by a scenario (efficiency counts only entries whose `allowed` contains auto; dataset items not in the dataset are ignored; `format` uses one decimal): all three are implemented. They are exercised by the @AC4 test and by the D6 format test (`"Efficiency: 1 of 2 ... (50.0%, 95% CI 9.5-90.5%)"`).

## Decisions
- [x] D1: `storedAs` is compared only when one is expected, and `String(item.storedAs)` gives the reason. Tests: "not checked for its path when no path is expected" (empty `wrongAuto`) and `reason: "stored as undefined"`.
- [x] D2: an item without a route has route key `not processed`, is never auto, counts as `toReview` and keeps its values for accuracy. The test asserts `errorFate.amount` `{ firstWrong: 1, correctedAuto: 0, toReview: 1, wrongAuto: 0 }` and `accuracy.final.amount.count === 1`.
- [x] D3: `present()` is "neither undefined nor null", and a value of the wrong type does not match. The @AC14 test covers it.
- [x] D4: `errorFate` and accuracy are computed only inside `truth !== null`. The test "an entry without truth adds nothing" asserts all-zero fates and accuracy total 0.
- [x] D5: keys are created lazily, and `wrongAuto` follows dataset order. The test asserts the order o1 then o3 even though the items come in reverse order, and `byKind.injection === undefined`.
- [x] D6: the blocks come in the stated order with the stated formats. The D6 test checks the exact title, safety, efficiency, accuracy-row and error-fate-row strings and their order (including `0 (0.0%)` when `firstWrong` is 0).
