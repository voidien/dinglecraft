---
name: verify
description: Run DINGLECRAFT's pre-push check (tools/verify.sh) and read its result. Use before pushing any branch of this fork, when a push or PR is about to be made, or when asked to verify, check or test a change locally before CI.
---

# Verify a branch before a push

`tools/verify.sh` is the fork's local check before a push. CI on GitHub Actions is the merge gate (CLAUDE.md section 1);
this catches the cheap failures first. It picks its checks from the files the branch changed against `origin/main`,
including files git does not know yet.

## Which mode

| run | what it does | time here |
|---|---|---|
| `tools/verify.sh` | the quick tier, the secrets scan, and the branch's progress notes | about 40 s |
| `tools/verify.sh --groups` | also every gate group the changed files reach (all of them for `src/`, `html/`, `assets/`, `scripts/`, `tests/lib/`, `tests/fixtures/`, `tests/gate.json`, `package.json`) | about 6 min |
| `tools/verify.sh all` | the whole gate, once (`npm test`) | about 15 min |
| `tools/verify.sh --plan [--groups\|all]` | prints the checks and the files it chose them by; runs and writes nothing | instant |

Use the plain run before every push. Run `--groups` or `all` only when the owner wants the heavy runs here: each is one
heavy job, and only one runs per machine at a time.

## Reading the result

- One line per check: `ok    <check> <secs>s`, or `FAIL  <check> <secs>s, see out/verify-<check>.log`, followed by up to
  five `FAIL`, `refused` or `Error` lines from that log.
- The last line says `done in Ns: push`, or `done in Ns: fix the FAIL lines first`. Exit 0 means push.
- A failure's whole log is in `out/verify-<check>.log`. Read the failing suite there, then rerun that one suite alone
  (`npm run build && node tests/<group>/<suite>.js`) while fixing it, and the whole verify once more before pushing.

## When it refuses to start

- `another run is going (pid N)`: a second verify on this machine. The lock lives in git's common folder, so every
  worktree shares it. Wait for the first one to finish; do not delete the lock while its pid is alive. A lock left by a
  run that died is taken over by itself.
- `a tools/fault.mjs fault may still be in this checkout`: a deliberate fault is still applied. Restore it first.

## Rules that go with it

- A red check stops the line: fix the cause in the same branch. Never push over a FAIL and never skip a suite.
- A flaky suite gets a root-cause fix, never a rerun until green (`docs/TESTING.md`, the field manual).
- Testing stays muted, and the check never needs a key or a paid call (CLAUDE.md section 0).
- In tests, `VERIFY_FILES` and `VERIFY_DELETED` (one path a line) stand in for the branch's changed and deleted files
  (`tests/repo/r_verify.js`). Do not set them for a real run.
