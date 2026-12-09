## land.sh pushes main to the owner's mirror (2026-12-09, land-mirror)

- The owner's answer to `d1209-mirror-push` on the Running Decisions page: "Allow the mirror remote in the guard, and
  land.sh pushes after each merge". The guard half landed in #72; this is the other half.
- `tools/land.sh`: once main has moved here (the switch-and-pull path, or `git fetch origin main:main` when the checkout
  stays on another branch), it runs `git push -q mirror main` when a remote named `mirror` has a push URL that is not
  on GitHub. A failed push only warns: the PR has already landed on origin. The push never prompts (no terminal in a
  watcher): `GIT_TERMINAL_PROMPT=0`, and ssh in batch mode unless `GIT_SSH_COMMAND` is already set. When main does
  not move here (the fetch refused, or local changes on main's path), nothing is pushed. `--dry-run` names the push.
  The output never prints the mirror's address. `LAND_MIRROR` stands in for the mirror's push URL (empty: none).
- `tests/repo/r_land.js`: 21 to 29 checks; every earlier case now sets `LAND_MIRROR` empty, so they read the same on a
  machine with a mirror remote. Seen to fail three ways: no push named in the dry run (3 fail), a GitHub mirror not
  refused (2), and the stand-in ignored, reading this machine's real remote (3). The real push is not covered by a test
  (it needs a real merge); the first landing after this one is its check.
