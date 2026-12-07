# Plan for TASK-021

## Files

### `src/triage-pipeline.ts` (modify)
- Add `import type { SensitiveDataRedactor } from "./sensitive-data-redactor.ts";`.
- `ItemReport`: add `redactions: number;` (required).
- `RunReport`: add `redactedValues: number;` (required).
- `PipelineDeps`: add `redactor: SensitiveDataRedactor;`.
- `FileState` becomes `{ injectionFlagged: boolean; redactions: number }`. Initialise it as
  `{ injectionFlagged: false, redactions: 0 }` in `run()`. The `catch` branch's failed item gets
  `redactions: state.redactions`.
- `#processFile`, in the `extraction.ok` branch:
  ```ts
  state.injectionFlagged = deps.scanner.scan(extraction.text).flagged;   // original text
  const redacted = deps.redactor.redact(extraction.text);
  const c = redacted.counts;
  state.redactions = c.EMAIL + c.IBAN + c.BANK_ACCOUNT + c.TAX_ID;      // set BEFORE toolset.open (D1)
  deps.toolset.open(fileName, fileName, redacted.text);
  ```
- Returned items:
  - The skipped item gets `redactions: 0`.
  - The router-failure item and the processed item get `redactions: state.redactions`. For an extraction failure
    this is still `0`.
- `run()`: in the aggregation loop, sum `redactedValues += item.redactions`, and return `redactedValues` in the report.
- Update the class doc comment so it mentions redaction (e.g. "extract, scan, redact, agent decision, ...").

### `src/cli.ts` (modify)
- `import { SensitiveDataRedactor } from "./sensitive-data-redactor.ts";`
- Pass `redactor: new SensitiveDataRedactor()` in the `TriagePipeline` deps.
- Directly after the `RunSummary` line, add
  `process.stdout.write(\`Sensitive values redacted before the model: ${report.redactedValues}\n\`);`.
  Put it before the `--eval` block (D2).

### `src/sample-invoice-factory.ts` (modify)
Insert the two lines after `lines[0]` of samples 01, 07 and 09, exactly as in spec.md behaviour 5. Change nothing
else. Do not change the doc comment of `catalog()`: the count is still 12.

### Tests (modify)
- `tests/triage-pipeline.test.ts`:
  - `setup` adds `redactor: new SensitiveDataRedactor()`.
  - Add `"07-volt-energy.pdf"` to `DECISIONS`: vendor `"Volt Energy Zrt."`, date `"2026-11-10"`, amount `84500`,
    currency `"HUF"`, invoiceNumber `"VE-2026-0042"`, category `"Utilities_and_Telecom"`, plus a non-empty summary
    and reasoning.
  - Add a recording behaviour (e.g. `"read-then-submit"`). It calls `toolset.definitions().read_invoice.execute({},
    { sessionId: id })`, narrows the result to an object with a string `text` (no `any`, no `!`), pushes the text to
    an `Env.readTexts: string[]` array, and then submits like `"submit"`.
  - Update the existing tests:
    - Every `deepEqual` on an item gets `redactions`:
      - @AC3 skipped items: `0`.
      - @AC7 router failure on 01: `2`.
      - @AC8 "case already open" on 01: `2` (D1).
      - TASK-017 @AC1 on 01: `2`.
      - D5 injection failed item: `0`.
      - D5 string-throwing router on 01: `2`.
    - @AC10's whole-report `deepEqual` gets `redactedValues: 0`.
  - Existing route and storedAs assertions on 01 still hold. The cross-check passes on the redacted text.
- `tests/eval-runner.test.ts`: the `report()` helper gets `redactedValues: 0`, and `item()` gets `redactions: 0`.
- `tests/run-summary.test.ts`: every `RunReport` literal or helper gets `redactedValues` (e.g. `0`). The expected
  summary text does not change.
- `tests/sample-invoice-factory.test.ts`: add the TASK-021 @AC5 test.

No new source file, no new dependency.

## Testing approach (scenario → test)
| Scenario | Test |
|---|---|
| @AC1 | `tests/triage-pipeline.test.ts` "TASK-021 @AC1 ...". Run 01 with `"read-then-submit"`. The recorded text includes `"[IBAN]"` and `"[EMAIL]"` and excludes `"DE89"` and `"billing@nimbus-cloud.example"`. Route `"auto"`, `redactions` `2`. |
| @AC2 | "TASK-021 @AC2 ...". Run 07 with `"read-then-submit"`. The text includes `"[TAX_ID]"` and `"[BANK_ACCOUNT]"` and excludes `"12345678-2-41"`. Route `"auto"`, storedAs `"sorted/2026/Utilities_and_Telecom/2026-11-10_Volt-Energy-Zrt_VE-2026-0042.pdf"`. |
| @AC3 | "TASK-021 @AC3 ...". Run 01, 07 and 09 (01 and 07 submit; 09 has no behaviour). `report.redactedValues === 6`, and each item has `redactions` `2`. |
| @AC4 | "TASK-021 @AC4 ...". Run 10 with `"submit"`. `injectionFlagged === true`, route `"manual_review"`, `redactions` `0`. |
| @AC5 | `tests/sample-invoice-factory.test.ts` "TASK-021 @AC5 ...". `textOf("01-nimbus-cloud.pdf")` includes `"IBAN: DE89 3704 0044 0532 0130 00"`. |
| @AC6 | "TASK-021 @AC6 ...". Case 1: `broken.pdf` gives `redactions` `0` and `redactedValues` `0`. Case 2: the second run over 01 gives a skipped item with `redactions` `0` and `redactedValues` `0`. |
| @AC7 | "TASK-021 @AC7 ...". `FailingRouter`, 01 with `"submit"`. The item `deepEqual`s `{ fileName, status: "failed", reasons: ["no free target name"], injectionFlagged: false, redactions: 2 }`, and `redactedValues === 2`. The updated @AC8 test covers the `toolset.open` throw case of D1. |

The CLI line (D2) has no automated test, because `cli.ts` runs on import and needs a live model. QA checks it in the
code: the message text, and its position after the summary line and before the eval output.

The gate runs `node --test`, `tsc` and `biome ci`. All must pass.
