## The progress fold archives old entries (2026-12-09, fold-archive)

- `PROGRESS.md` only grows: every PR adds an entry. Before the first fold, which is still waiting, the fold now keeps it
  short, as Void Reclaimer's does.
- `tools/progress_fold.mjs`: at each fold, an entry dated more than 28 days before the newest entry moves, word for
  word, to `docs/history/progress-YYYY-MM.md` (by the month of its date). A month's file keeps what it held, newest
  first, and each entry appears once.
  - The age is counted from the newest entry, not the clock, so the fold gives the same result on any day.
  - `historyText()` is pure, like `foldText()`.
  - The fold logs each file it moved entries to.
- `tests/repo/r_context.js`: `PROGRESS.md`'s two lists are capped at 40 ideas and 25 pending decisions. Past a cap the
  list needs the owner's answers or a prune, not a bigger cap. Folded today, they would hold 5 and 2.
- 28 days, 40 and 25 are tooling choices taken alone (Running Decisions rows).
- Tests:
  - `r_progress.js` gains 7 checks (31): an old entry leaves, word for word, into its month; one exactly 28 days old
    stays; the log says what moved; a recent fold moves nothing; a second fold moves nothing more; a history file merges
    newest first without repeats.
  - `r_context.js` gains 4 (25).
  - Seen to fail: with the age limit out of reach, 3 archive checks fail; with the ideas cap below the count, its check
    fails.
- Player-visible: none.
- Closes: d1208-fold-archive

## Ideas for the owner

- None new.
