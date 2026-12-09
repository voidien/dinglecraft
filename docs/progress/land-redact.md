## land.sh keeps the mirror's address out of its output (2026-12-09, land-redact)

- The first real mirror push (landing PR 73) failed, and git's own error line named the mirror's address in the
  landing's output. That output lands in session logs and watcher results, and the address belongs in the local notes
  only. `mirror_push` in `tools/land.sh` now captures what git and the pre-push hook print, and replaces the mirror's
  host with `<the mirror>` before showing it (the host is read from the push URL: any scheme, any `user@`).
- Checked by hand with the same parameter expansions on an ssh URL, an scp-style URL and an https URL with a port (each
  host became `<the mirror>`), and `r_land.js` still passes 29. The real path has no test (it runs only after a real
  merge); this PR's own landing is its check.
- Why the push failed: the mirror is empty, so the pre-push history scan read all 169 commits, and an old version of
  `docs/FORK_AUDIT.md` (commit caf8957, 2026-12-08) has two private terms that commit 0855232 took out of the file the
  next morning. Both commits are already public on GitHub. Nothing was pushed, the hook was not skipped, and the scan
  was not changed.

## Decisions pending (for the owner)

- (d1209-mirror-history) The mirror push is built (PRs 72 and 73), but the pre-push history scan refuses the first push
  over two private terms in an old public commit. Default taken: nothing pushed, a warning at each landing. Choices: let
  the scan pass findings in commits origin already has (recommended; a small change to `tools/scan_history.mjs`, its
  own PR), rewrite the history, or push the mirror once by hand.
