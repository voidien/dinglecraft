## What changed (2026-12-10, tools-pr-sh)

- `tools/pr.sh`: opens one fork PR the same way each time, the step before `tools/land.sh` (HANDOFF's "rest of Phase
  3"). It refuses main or a detached HEAD, uncommitted or untracked changes, a branch with no commits past
  `origin/main`, a branch with no progress note (`docs/progress/<slug>.md`), a missing or empty body file, and a title
  or body naming an absolute home folder; then `tools/verify.sh` must pass before it pushes and runs `gh pr create`
  with `--repo` set to origin's repository and `--base main`. A branch with an open PR is pushed again and its PR named.
  `--land` goes on to `tools/land.sh <PR> --watch`; `--dry-run` checks and prints the steps.
- `tests/repo/r_pr.js` (quick tier, 22 checks, dry-run only with stand-ins for git and gh; body files under
  `out/r_pr/`): each refusal and the order verify, push, open. Seen to fail with ten faults (each refusal removed in
  turn, the note pattern loosened to any file under `docs/progress/`, the open-PR branch and `--land` ignored).
  `tests/gate.json` registers it; `tests/repo/r_gate.js` lets it write under `out/r_pr/`.
- `HANDOFF.md` item 4: `tools/pr.sh` moves from the list to what is built.

## Decisions pending (for the owner)

- `tools-pr-sh-132`: what `tools/pr.sh` checks before it opens a PR (above), decided alone as a tool. It adds no rule:
  each refusal is a rule CLAUDE.md already has. Undo removes the script and its test.
