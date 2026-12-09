## verify.sh skips the notes a branch deleted (2026-12-09, verify-deleted-notes)

- The fold PR deletes every note it folds, and `tools/verify.sh` handed those deleted paths to
  `progress_fold.mjs --check`, which failed on the first missing file. The notes check now leaves out what the branch
  deleted (`git diff --diff-filter=D` from the merge base; `VERIFY_DELETED` stands in for it in tests, as
  `VERIFY_FILES` does for the diff). A deleted note still counts as a changed file for everything else.
- Tests: `tests/repo/r_verify.js` gains 2 (23): every note deleted adds no notes check; a kept note beside a deleted
  one still adds it. Seen to fail: with the old `verify.sh`, the first one failed.
- Player-visible: none.
