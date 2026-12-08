## A pre-push check chosen by what changed (2026-12-08, verify)

- `tools/verify.sh` runs before a push: the quick tier, the secrets scan and the branch's progress notes (about 40 s).
  `--groups` adds the gate groups the changed files reach (an update's files reach its own group; shared code, the
  page, the assets, the build and the test library reach them all), and `all` runs the whole gate once. `--plan` prints
  the checks and runs nothing. One run at a time on the machine: the lock lives in git's common folder, so every
  worktree shares it.
- A port of Void Reclaimer's `verify.sh`, cut down because CI on Actions is the merge gate here and heavy suites run
  there. No `verified.sh`: nothing would ask it (logged on the Running Decisions page).
- `CLAUDE.md` step 5 points at it.
- Tests: `tests/repo/r_verify.js` (the `--plan` mode with `VERIFY_FILES` standing in for the diff: the checks, the groups
  each kind of file reaches, every gate group reachable, the modes, a bad argument). Seen to fail: with purgatory files
  mapped to the wrong group, four cases fail.

## Ideas for the owner

- None.
