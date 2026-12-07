# Tasks: TASK-002 Vendor registry

- [ ] 1. Create `tests/vendor-registry.test.ts` with the imports from plan.md and tests for @AC1–@AC4, @AC7, @AC8
      (lookups on `VendorRegistry.defaults()`).
- [ ] 2. Add tests for @AC5, @AC9, @AC10 (constructor duplicate rules, exact error messages).
- [ ] 3. Add the @AC6 table test (all seven vendors, deep-equal entries, aliases resolve to the same entry).
- [ ] 4. Add the @AC11 immutability tests (frozen entry and aliases, input mutation after construction has no effect)
      and the optional extras (empty input, empty registry, distinct `defaults()` instances).
- [ ] 5. Create `src/vendor-registry.ts`: `VendorEntry` type, `normalize` helper, `DEFAULT_VENDORS` seed data (exact
      table values).
- [ ] 6. Implement the `VendorRegistry` constructor (frozen copies, name-before-aliases order, duplicate check with the
      raw value in the message, same-entry repeats skipped).
- [ ] 7. Implement `find`, `expectedCategory` and `static defaults()`, with `/** */` comments on the class and every
      public member.
- [ ] 8. Verify: `node --test` passes, `tsc` reports nothing, `biome ci` is clean (no `any`, no `!`, no `enum`, no
      default export, `.ts` import extensions).
