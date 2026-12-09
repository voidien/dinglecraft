## Performance fixes may go upstream (2026-12-09, upstream-perf)

- The owner lifted the "no PRs to Dan's repository" rule for performance fixes only (2026-12-09, during the solo
  stretch). They want the fork's speed and leak fixes offered to Dan, with nothing of the fork in them. This accepts that a
  PR grants Dan a licence to it (`LICENSE` §6).
- CLAUDE.md section 1, `docs/FORK_PLAN.md` and `HANDOFF.md` say so. The method: a fix merged here is ported clean onto a
  branch `upstream/perf-<slug>` from `upstream/main`, the branch is pushed to the fork, and the PR to Dan's repository
  names that head. There is no fork tooling, label, progress note, private or personal detail, and the text is plain.
- `tools/claude/guard.mjs` lets `gh pr create` name the upstream repository only when `--head` is an
  `upstream/perf-*` branch. `git push upstream` stays refused, and so does any other PR to another repository.
- Tests: `tests/repo/r_guard.js` gains 7 cases (138 checks), run in a throwaway repository under `out/` with both
  remotes, so they run in CI too. Seen to fail: on the old guard the 2 allowed upstream cases fail.

## Ideas for the owner

- None new.
