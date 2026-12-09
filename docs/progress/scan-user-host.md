## The scans check this machine's user and host names themselves (2026-12-09, scan-user-host)

- Audit F4(b) (`docs/FORK_AUDIT.md`): the rules for this machine's user name in a path and its host names (and on macOS
  the ComputerName and LocalHostName) lived only in `tests/repo/r_privacy.js`, so `npm run scan`, the pre-commit hook
  and the pre-push history scan never ran them. They move, unchanged, into a new `tools/lib/machine_terms.cjs`, read at
  run time and never printed. `tools/scan_secrets.mjs` applies them in `textHits` (so `scan_history.mjs` does too),
  exports `MACHINE` and `compileMachine`, and prints which machine rules ran and which were skipped (names only). The
  comment in `private_terms.cjs` that claimed this before it was true is corrected. The owner said build it (2026-12-09
  briefing).
- A user name still matches only inside a path: this machine's is a common word, and a bare-word rule would fire on
  ordinary code. Other machines' names and a tailnet name belong in the owner's local list, as before (F4(a)).
- Tests: `r_privacy.js` takes the rules from the scanner and adds a self-test of the wiring on made-up names (31 checks,
  was 30). It runs on CI too, where the runner's user and host are too generic to search for. With the rules taken out of
  `textHits`, two checks failed. A file holding this machine's user path, scanned with `--files`, came back as
  `path:1 user-name-path` and nothing else. `npm run scan` is clean. `npm run scan:history` still reports only the old
  `FORK_AUDIT.md` blob the owner chose not to rewrite.
- Docs: `docs/TESTING.md`, `tools/README.md`.
