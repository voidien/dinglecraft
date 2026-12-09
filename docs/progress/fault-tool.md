## What changed (2026-12-09, fault-tool)

- New `tools/fault.mjs`, the Phase 3 tool the audit asked for ("mutation-check each new test, carry over as a Node
  port"). It puts one fault into a file (`--find` text that occurs exactly once, `--replace` the fault), runs a
  command with it in place, and puts the file back byte for byte, also on an error or Ctrl-C. Exit 0: the command
  failed (seen to fail); 1: it passed, or the build refused the fault; 2: a refusal. `--build` rebuilds before the
  command and after restoring, since the suites read the build. `--find-file`/`--replace-file` take anchors over
  several lines.
- The original waits in `.fault-backup.json` (now gitignored) while the fault is in place. `tools/verify.sh` already
  refused to run while that file exists; a second fault refuses to start, and `--restore` recovers after a crash.
- Docs: `tools/README.md` (tree row and a section), `docs/TESTING.md` (writing a suite), `CLAUDE.md` section 2 step 4.
- **Tests:** new `tests/repo/r_fault.js` (repo group, quick tier, 18 checks), on a throwaway file under `out/` with
  `FAULT_BACKUP` pointing there: nothing in the repository is touched. `r_gate.js` lists it among the suites that
  write under `out/`. **Seen to fail** with the tool on itself, three ways: no restore in `finally` (8 fail), the
  uniqueness check loosened to "at least once" (1), and a waiting backup not refused (5).

## Decisions pending (for the owner)

- (d1209-da-fault-tool) Decided alone: `tools/fault.mjs` takes one exact-text fault per run (no fault catalogue, no
  random mutations), keeps its backup at the repo root as `.fault-backup.json` (the name `tools/verify.sh` already
  checks), and treats an interrupted command as no verdict. A row on the Running Decisions page.
