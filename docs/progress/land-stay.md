## land.sh leaves another branch where it is (2026-12-09, land-stay)

- Landing #65 from a background watcher switched this checkout from `feat/tick-list` to `main` in the middle of a
  `tools/verify.sh` run (the branch was committed, so the checkout was clean), and the verify then failed on a progress
  note that `main` did not have. `land.sh` switched to `main` whenever the checkout was clean.
- `tools/land.sh` now switches to `main` and pulls only when the checkout is on `main` or on the PR's own branch
  (`gh pr view --json headRefName`). On any other branch, or a detached HEAD, it moves the `main` ref with
  `git fetch origin main:main` and stays put; if the PR's branch cannot be read, it stays too. The dry run says which.
  `LAND_HEAD` and `LAND_CUR` stand in for the two branches in tests.
- `tests/repo/r_land.js`: 9 to 15 checks. Seen to fail two ways: always switching (3 fail), and switching from any
  named branch (2 fail).

## Ideas for the owner

- (d1209-land-watch) **`tools/land.sh --watch`**: wait for the PR's checks (with a time limit), then land or refuse as
  today, in one command. Every PR this stretch was landed by the same hand-written line (sleep, `gh pr checks --watch`,
  then `land.sh`), and a slip in it lands nothing or lands without waiting. Tested with the `LAND_CHECKS` stand-in.

## Decisions pending (for the owner)

- (d1209-mirror-guard) **The mirror push is blocked.** You chose to allow the `mirror` remote in the guard, with
  `land.sh` pushing after each merge. My edit to `tools/claude/guard.mjs` was refused again by the auto-mode safety
  check, so per the rules I stopped: nothing is pushed, and `land.sh` has no push (adding it alone would go around the
  guard). Default: wait. The planned change for you to make or approve is on the Running Decisions page.
