# HANDOFF: the current state

The current state only: what is next and what waits on the owner. Rules live in `CLAUDE.md`, decisions in
`docs/FORK_PLAN.md`, what each PR did in `PROGRESS.md`. Keep this under 8,000 characters (`tests/repo/r_context.js`);
replace stale lines, do not append a diary.

## Where things stand

- **Phase 3** (the workflow port, one small PR each) is under way. Landed: the audit and plan, the merged rules, the
  repo file list fix, merge-on-green, the Claude Code guard hook (`tools/claude/guard.mjs`), the progress fold
  (`PROGRESS.md`, `docs/progress/`). In flight: `tools/verify.sh`, the pre-push check.
- **Merging:** a PR merges once every CI check is green (owner, 2026-12-08), with a merge commit, and its branch is
  deleted. Never push to `main`, never force-push, never open a PR upstream.
- **Every PR adds a progress note** (`docs/progress/<slug>.md`); the orchestrator folds them into `PROGRESS.md`.
- `main` is still the shipped 6.9 until the bump PR lands, so any change to the build output fails the frozen check
  until then. Tooling and docs PRs are unaffected.
- **Choices made alone** are rows on the DINGLECRAFT Running Decisions page (its link is in the local machine notes).
- **Machine notes** (the Chrome path, the software-WebGL wrapper, ports, the page link) are in `CLAUDE.local.md` at the
  repo root: gitignored (`*.local.md`), loaded automatically by Claude Code, never committed.
- Two PRs that add a line at the same spot in `tests/gate.json` conflict once the first lands: merge `main` into the
  second with `TZ=UTC0 git merge origin/main`, keep both lines, push. Never rebase and force-push.

## Next, in order

Each item is one PR from the latest `main`.

1. `tools/pr.sh` and `tools/land.sh`: open a PR; land it only on green CI.
2. `tools/worktree.sh` with a port block per worktree.
3. `tools/qa/chrome.sh`: find Chrome on Linux, and a software-WebGL switch.
4. The secrets scanner: user and host rules (audit F4), and its corrected comment.
5. `.claude/agents/reviewer.md`, for risky diffs only.
6. Skills: `verify`, `new-feature`, `new-block`, `browser-qa`.
7. `tools/fault.mjs`: break, test, restore.
8. `docs/DEBUG_TOOLS.md` and a test that keeps it in step.
9. A duplicate top-level name static (`tests/repo/r_names.js`).
10. The bump to 6.10, label `Void Fork 0.1` (orchestrator).
11. The conflict fixes: the per-frame tick list and the export list.
12. Patch-note fragments.
13. 16-bit block ids: a save round-trip suite, an og_trace re-bless and a reviewer pass.

Then **Phase 4**: the orchestrator, proposed in `docs/FORK_PLAN.md` first, built on a go, starting with a dry run of two
workers on two small fixes.

## Waiting on the owner

- Fill `tools/private_terms.local.txt` (machine names, the tailnet name, private folders) so the scans check them.
- The private mirror on the owner's forge (its address only ever in a local file).
- The Running Decisions page: the open idea (protect `main` so CI must pass, and use GitHub's auto-merge), and the rows
  decided alone, each kept unless the owner marks it Undo.
- Phase 4: which machines run sessions.
