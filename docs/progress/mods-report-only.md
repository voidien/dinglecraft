## The mods check reports the repository's own mod and does not fail on it (2026-12-09, mods-report-only)

- The owner answered `d1209-dcguard-need-check` on the Running Decisions page: report only. #30 had made
  `tools/install-mods.sh --check` fail while `dinglecraft-guard` was missing, older than this checkout's or not loaded,
  so a stretch on a machine without it could not start. Now the check still prints the `MISSING`, `BEHIND` or `OFF`
  line saying what to run, adds "Reported only: this repository's own mods do not fail the check", and its exit code
  depends on the owner's mods alone (the new `exitCode(rows)` in `tools/claude/mods_check.mjs`).
- Tests: `tests/repo/r_mods.js` (30 checks, was 28): the report-only line and `exitCode` in memory, and the script's
  `--check` against real folders under `out/` where the owner's four mods are installed and loaded and the repository's
  own is missing: it exits 0 and reports it. Seen to fail: both new checks fail on the old checker. The script check
  writes its fake folders under `out/r_mods/` (`P.outDir`), so `tests/repo/r_gate.js` adds `r_mods` to the suites
  allowed to write there.
- Player-visible: none.
