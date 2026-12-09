## The always-run "ci done" check (2026-12-09, ci-done)

- `.github/workflows/ci.yml` gains a `ci done` job: it needs every other job, always runs, and passes only when each
  passed or was skipped on purpose (the game groups and the brain self-test on a docs-only change, the docs-only repo
  run on any other). A failure, a cancel, a missing job or a skip the switch did not call for fails it. So branch
  protection can require this one check for every change, docs-only PRs included (the owner's briefing, 20:02 UTC:
  build the check only, change no GitHub settings).
- The rule is `ciDone(needs)` in `tools/ci_changes.mjs` (`--done` reads the workflow's `toJSON(needs)` from `NEEDS`).
- Test: `tests/repo/r_ci_changes.js` gains 8 checks (the rule's cases, the CLI's exit codes, and that `ci done` needs
  every job in the workflow), seen to fail with the skip rule loosened and with a job dropped from its needs.
- `HANDOFF.md` item 2 says what is left for the owner: require `ci done` on `main`, then auto-merge.

## Decisions pending (for the owner)

- (d1209-da-ci-done) The summary check's shape, decided alone: one job named `ci done`, with its rule in
  `tools/ci_changes.mjs` so the repo group tests it. Default: kept unless undone.
