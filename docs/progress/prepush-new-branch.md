## The pre-push scan judges only what a push adds (2026-12-09, prepush-new-branch)

- The owner's private-terms list (`tools/private_terms.local.txt`, local and gitignored) was missing on this machine,
  so the privacy scans ran on the generic rules only. With the list filled in, `npm run scan` found two machine names
  in `docs/FORK_AUDIT.md` (the workflow table). They are gone from the file now ("The per-machine lanes").
- The pre-push hook then refused every new branch. For a new remote ref it scanned everything reachable from the branch,
  including commits already published, so the old line failed every first push. For a new branch it now passes
  `<local> --not --remotes=<remote>`: the commits no ref of that remote holds yet, which is what its comment always said
  it scanned. A push to a URL rather than a named remote still scans everything. `tools/scan_history.mjs --range`
  accepts several rev-list arguments for this. `npm run scan:history` (whole history) still reports the old line, as
  it should, until the history question below is answered.
- Tests: `tests/repo/r_prepush.js` (6 checks, quick tier): a stub scanner in a throwaway repository records the range
  the real hook passes for an existing branch, a new branch and a deleted ref, and the real scanner takes
  `HEAD --not HEAD` (0 commits). Seen to fail on the old hook and scanner: 2 checks.
- The owner approved this hook change (2026-12-09).
- Player-visible: none.

## Decisions pending (for the owner)

- (d1209-history-machine-names) The two machine names are still in the public history of `docs/FORK_AUDIT.md`. Default
  taken: leave the history as it is (the file is fixed, and a rewrite needs a force-push of every ref). The other way:
  rewrite the history and force-push.
