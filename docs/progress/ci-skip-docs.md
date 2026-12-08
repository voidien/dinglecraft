## CI skips the game for docs-only changes (2026-12-08, ci-skip-docs)

- A change of docs only (Markdown anywhere, everything under `docs/`) now runs the `repo` group and the secrets scan,
  and skips the seven other gate groups and the brain self-test (owner, 2026-12-08). Only the `repo` group and the scan
  read docs. A first CI job asks `tools/ci_changes.mjs`; a new branch, a force push or a git error runs everything.
- Tests: `tests/repo/r_ci_changes.js` (the rule, the CLI on this checkout's own history, read only, and the workflow's
  wiring). Seen to fail: with every change called docs only, the mixed case fails; with the game jobs skipped on a
  missing answer, the wiring case fails.

## Ideas for the owner

- (d1208-ci-push-main-only) **Run CI once per PR, not twice.** `ci.yml` runs on every push and on every pull request, so
  each PR's branch runs the whole set twice (20 checks). Running on push to `main` only, plus pull requests, halves it.
