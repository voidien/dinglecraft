## The guard lets main reach the owner's mirror (2026-12-09, guard-mirror)

- The owner's answer to `d1209-mirror-push` (allow the `mirror` remote in the guard) and `d1209-mirror-guard`, given in
  this session (2026-12-09, evening): "Yes make the changes to guard.mjs". Earlier edits had been refused by the auto-mode
  safety check; with the owner's word in the session, this one went through.
- `tools/claude/guard.mjs`, section 1: `git push [-q|-v] mirror main` (or `main:main`, with or without
  `refs/heads/`) passes when `mirrorOk()` holds: the remote named `mirror` has a push URL, not on GitHub, and not
  origin's or upstream's push URL. Any other option, refspec or remote still meets "Never push to main", and force-pushes
  are refused before the exception is read. The mirror's address stays in the local notes file only.
- `tests/repo/r_guard.js`: 15 new cases in the throwaway repository (an example forge address). Seen to fail four
  ways: `mirrorOk` always true (3 fail), any option (1), any refspec (2), and no exception at all (4).
- Next, its own PR: `tools/land.sh` runs `git push -q mirror main` after it updates main, only where a `mirror` remote
  exists; a failed push only warns.
