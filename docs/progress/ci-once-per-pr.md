## CI runs once per change, not twice (2026-12-08, ci-once-per-pr)

- `ci.yml` ran on every push and on every pull request, so each PR's branch ran the whole set twice. It now runs on pull
  requests and on pushes to `main` only (owner, 2026-12-08). A branch push with no PR runs nothing; `tools/verify.sh` is
  the check before a push.
- Tests: `tests/repo/r_ci_changes.js` checks the triggers. Seen to fail with branch pushes allowed back in.
- Closes: d1208-ci-push-main-only

## Ideas for the owner

- None.
