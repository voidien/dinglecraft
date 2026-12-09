## The mods check counts the repository's own mods (2026-12-09, mods-check-repo)

- The owner's answer to d1209-dcguard-need: `tools/install-mods.sh --check` now fails while `dinglecraft-guard` is
  missing from `~/.claude/mods`, older there than this checkout's, or installed but not loaded by
  `CLAUDE_CODE_PLUGIN_DIRS`, as it does for the owner's mods. Each case is a `MISSING`, `BEHIND` or `OFF` line that
  says what to run. It used to print an info line and pass.
- Without `--check`, a copy just installed still fails when the settings list mods and not this one, with the hint to run
  `~/.claude/mods/enable-everywhere.sh` and restart. A newer copy in the mods folder passes and is left alone.
- So a stretch on a machine without the mod waits until the owner installs it there. The decision's bullet in
  `docs/progress/dcguard-mod.md` is gone, and the install bullet now names only the other machine.
- Tests: `tests/repo/r_mods.js` (28 checks, was 21): every case on in-memory folders and settings, and the script's
  `--check` with nothing installed now lists 5 MISSING lines. Seen to fail: on the old checker the script check fails
  and the new checks crash (`repoOk` missing).

## Ideas for the owner

- None.
