## The pre-push scan skips what origin already holds, on a push elsewhere (2026-12-09, scan-public)

- The owner's answer to `d1209-mirror-history` (2026-12-09, 17:49 UTC, on the Running Decisions page): "Let the scan
  pass what origin already has". The first push to the empty private mirror was refused: the scan read all 169 commits,
  and an old public commit of `docs/FORK_AUDIT.md` still has two private terms (taken out of the file since).
- `tools/hooks/pre-push`: a push to any remote but origin also leaves out the commits origin's remote-tracking refs hold
  (`--remotes=origin`): on a new branch `<local> --not --remotes=<remote> --remotes=origin`, on a known one
  `<remote>..<local> --not --remotes=origin`. A push to origin scans exactly as before. What is new to origin too is
  still scanned in full, wherever it goes.
- `tests/repo/r_prepush.js` 6 to 10: the two ranges for another remote, and `git rev-list` on them in the throwaway
  repository (origin at the first commit: only the second is scanned; origin holding both: nothing). Seen to fail with
  the old hook (2 fail).
