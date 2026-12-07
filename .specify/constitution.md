# Project Constitution & Coding Guidelines

## Core Principles
1. **Spec-Driven Development:** No code is written without a validated `spec.md`, `plan.md`, and `tasks.md`.
2. **Clean Code & Standards:** All TypeScript code passes `tsc` in strict mode with no `any` and no non-null assertions, uses only erasable syntax (no `enum`, `namespace` or parameter properties), documents every exported class and public method with a `/** */` comment, and follows the project's Biome rules (lint and format).
3. **Test-First Verification:** Every class or function implemented must have corresponding unit tests using `node:test`.
