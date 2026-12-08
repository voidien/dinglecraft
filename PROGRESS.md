# Progress

What each PR did and why, newest first, folded from the PR notes in `docs/progress/` (rules there, in `README.md`). The
two lists come first: ideas waiting on the owner's yes, and choices left for the owner. The game's player-facing patch
notes are `PATCH_LOG` (`CHANGELOG.md`), not this file.

## Ideas for the owner

- None.

## Decisions pending (for the owner)

- None.

## The fork's workflow, so far (2026-12-08, fork-workflow-start)

- The fork audit and the plan (`docs/FORK_AUDIT.md`, `docs/FORK_PLAN.md`): the owner's decisions behind every rule.
- One merged rule set in `CLAUDE.md`, kept small by `tests/repo/r_context.js`; `HANDOFF.md` for the current state.
- The whole-repo scans follow git's ignore rules (`tests/lib/repo_files.js`), so a tool's ignored notes are not repo
  content.
- PRs merge once every CI check is green (owner, 2026-12-08).
- Choices made alone are rows on the DINGLECRAFT Running Decisions page.
