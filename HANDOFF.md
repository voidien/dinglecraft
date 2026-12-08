# HANDOFF: the current state

The current state only: what is next and what waits on the owner. Rules live in `CLAUDE.md`, decisions in
`docs/FORK_PLAN.md`. Keep this under 8,000 characters (`tests/repo/r_context.js`); replace stale lines, do not append a
diary.

## Where things stand

- **Phase 3** (the workflow port, one small PR each) is under way. Landed: the fork audit and plan. In flight: the merged
  rule set (`CLAUDE.md`, `r_context.js`) and the repo file list fix (scans follow git's ignore rules).
- **Merging:** a PR merges once every CI check is green (owner, 2026-12-08), with a merge commit, and its branch is
  deleted. Never push to `main`, never force-push, never open a PR upstream.
- `main` is still the shipped 6.9 until the bump PR lands, so any change to the build output fails the frozen check
  until then. Tooling and docs PRs are unaffected.
- **Machine notes** (the Chrome path, the software-WebGL wrapper, ports) go in `CLAUDE.local.md` at the repo root:
  gitignored (`*.local.md`), loaded automatically by Claude Code, never committed.

## Next, in order

Each item is one PR from the latest `main`.

1. Write the merge-on-green rule into `CLAUDE.md` section 1 and `docs/FORK_PLAN.md` (after the merged rules land).
2. `.claude/settings.json` (shared allow and deny lists) and a guard hook, with a test.
3. Progress fragments: `PROGRESS.md`, `docs/progress/`, a fold tool and its test.
4. `tools/verify.sh` and `tools/verified.sh`: a fast pre-push check, one at a time per machine.
5. `tools/pr.sh` and `tools/land.sh`: open a PR; land it only on green CI.
6. `tools/worktree.sh` with a port block per worktree.
7. `tools/qa/chrome.sh`: find Chrome on Linux, and a software-WebGL switch.
8. The secrets scanner: user and host rules (audit F4), and its corrected comment.
9. `.claude/agents/reviewer.md`, for risky diffs only.
10. Skills: `verify`, `new-feature`, `new-block`, `browser-qa`.
11. `tools/fault.mjs`: break, test, restore.
12. `docs/DEBUG_TOOLS.md` and a test that keeps it in step.
13. A duplicate top-level name static (`tests/repo/r_names.js`).
14. The bump to 6.10, label `Void Fork 0.1` (orchestrator).
15. The conflict fixes: the per-frame tick list and the export list.
16. Patch-note fragments.
17. 16-bit block ids: a save round-trip suite, an og_trace re-bless and a reviewer pass.

Then **Phase 4**: the orchestrator, proposed in `docs/FORK_PLAN.md` first, built on a go, starting with a dry run of two
workers on two small fixes.

## Waiting on the owner

- Fill `tools/private_terms.local.txt` (machine names, the tailnet name, private folders) so the scans check them.
- The private mirror on the owner's forge (its address only ever in a local file).
- Phase 4: which machines run sessions.

## Decided alone (log them on the Running Decisions page once it exists)

- The fork's machine-notes file is `CLAUDE.local.md`: Claude Code loads it at every session start, so the notes are never
  missed, and `*.local.md` keeps it out of git.
- `r_context.js` also checks every doc in the rules' "Where to look" table exists and every cited section number has a
  heading: a moved doc or renumbered section would otherwise send a fresh session nowhere.
- PRs merge with a merge commit, not a squash: a stacked PR then shows only its own commit once its base lands.
- The repo file list fix checks against the real checkout rather than a probe repository, because `r_gate` lets only
  named suites write files.
