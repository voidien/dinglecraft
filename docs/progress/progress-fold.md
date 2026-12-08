## PR notes fold into PROGRESS.md (2026-12-08, progress-fold)

- Each PR now adds `docs/progress/<slug>.md` instead of editing a shared file, so notes never conflict;
  `tools/progress_fold.mjs` folds them into `PROGRESS.md` (entries newest first, ideas and pending decisions into the
  two lists at the top) and deletes them. `- Closes: ID` moves a built idea out of the list into its entry, word for
  word. The fold is all or nothing; `--check` reads notes as the fold will, so a bad note stops its own PR.
- A small port of Void Reclaimer's fold: the core only (no archive, caps or page answers yet).
- Tests: `tests/repo/r_progress.js` (the fold as pure functions, every refusal, and every note waiting here folding
  cleanly). Seen to fail: with the Closes move taken out, its four cases fail; with the `###` check taken out, that
  refusal fails.

## Ideas for the owner

- (d1208-fold-archive) **Archive old entries** once `PROGRESS.md` grows: move entries older than a few weeks to
  `docs/history/`, as Void Reclaimer does, and cap the two lists in `r_context.js`.
