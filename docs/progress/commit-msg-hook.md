## No model names in commit messages, by hook (2026-12-08, commit-msg-hook)

- `tools/hooks/commit-msg` refuses a message with a `Co-Authored-By` line for Claude or Anthropic, or Claude followed by a
  model family's name (CLAUDE.md section 1). A `Claude-Session` line passes. The same check as Void Reclaimer's
  `ship.sh`, moved to the commit itself so it holds whatever tool makes the commit.
- Why now: an agent harness suggests a `Co-Authored-By` line that names the model, and nine of the fork's first
  commits (the audit through the progress fold) carried it. With the owner's yes, `main`'s history was rewritten
  without those lines and the owner force-pushed it; a clone made before then needs a reset to the new `main`. The
  two PRs in flight were closed and redone without it (#8 and #9, then #10 and #11, became #12 and #13).
- Tests: `tests/repo/r_hooks.js` (messages fed on stdin, nothing written; the hook is executable and `npm run hooks`
  points git at it). Seen to fail: with Claude taken out of the trailer rule, its case fails; with the family rule taken
  out, six fail.

## Ideas for the owner

- None.
