## What changed (2026-12-09, fork-plan-mirror)

`docs/FORK_PLAN.md` no longer lists the Forgejo push mirror under "Waiting on the owner": the owner set it up on
2026-12-09, and `tools/land.sh` has pushed `main` to it after every landing since PR 75 (the mirror's `main` matched
origin's after PR 78 landed). The Forgejo row of the decisions table now says so. Docs only; no tests change.
