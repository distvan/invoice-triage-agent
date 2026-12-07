# Tasks: TASK-010

- [ ] 1. Create `tests/file-router.test.ts` with the helpers `withRoot`, `put`, `exists` (plan.md, Testing approach).
- [ ] 2. Write the tests for @AC1–@AC5, @AC7–@AC14 (one test per scenario, `@ACn` in the name, every quoted feature
      value literally in the source).
- [ ] 3. Write the symbolic-link tests @AC6, @AC15 (and the link case of @AC10), skipping with a message when
      `symlink` fails.
- [ ] 4. Create `src/file-router.ts`: `RouteResult` type, `FileRouter` with the `rootDir` field and constructor, the
      helpers `errorCode`, `candidate`, `toAbsolute`, `/** */` comments.
- [ ] 5. Implement `route` steps 1–3 (name, original, target syntax) in the stated order; run @AC3, @AC4, @AC5,
      @AC8–@AC12.
- [ ] 6. Implement step 4 (link walk before `mkdir`, then `realpath` check); run @AC6, @AC15.
- [ ] 7. Implement step 5 (copy with `COPYFILE_EXCL`, `_2`…`_99`); run @AC1, @AC2, @AC13.
- [ ] 8. Implement step 6 (archive with existence check before `rename`); run @AC7, @AC14.
- [ ] 9. Confirm the source has no delete/truncate/overwrite call and no `child_process`; run `node --test`, `tsc`,
      `biome ci` until all pass.
