## What changed (2026-12-09, land-sh)

- New `tools/land.sh <PR> [--dry-run]`, the Phase 3 tool `docs/FORK_PLAN.md` describes: it refuses a PR unless every
  CI check passed or was skipped (a docs-only PR skips its gate groups), and refuses one with no checks yet. Then it
  merges with a merge commit, deletes the branch, and moves this checkout to `origin/main` when the checkout is clean.
  The repository comes from `origin`, never `upstream`. `--dry-run` checks and prints the commands it would run.
- Tests: `tests/repo/r_land.js` (quick tier, 9 checks), on `--dry-run` with `LAND_CHECKS` standing in for GitHub and
  `LAND_REPO` for the repository. It was seen to fail (2 checks) with the filter loosened to refuse only failed checks.
  A real `tools/land.sh 51 --dry-run` read #51's five checks and named the fork.
- Registered in `tests/gate.json` with its "added" reason; `tools/README.md` has its row; `HANDOFF.md`'s Phase 3
  list no longer names it.
