# Progress notes

Each PR adds one file here, `docs/progress/<slug>.md`, instead of editing `PROGRESS.md`: new files never conflict.

**The shape.** A note is one or more `## ` sections:

- **An entry**, headed `## What changed (YYYY-MM-DD, slug)`, where `slug` is the note's file name without `.md`. Say
  what changed and why, the tests (and that each was seen to fail), and anything left open. Most notes have one.
- **`## Ideas for the owner`**: ideas worth having, one bullet each, starting with a short id in brackets:
  `- (d1208-fuzz-menus) **Fuzz every menu** ...`. They are not built without the owner's yes.
- **`## Decisions pending (for the owner)`**: choices left for the owner in an unattended stretch, one bullet each,
  naming the Running Decisions page row's id where there is one.

A bare `- None.` or `- None new.` under either list is left out. Both list headings use two hashes: under `###` they would
stay inside the entry, and the fold refuses that note.

**Closing an idea.** The PR that builds an idea, or records the owner's no, adds `- Closes: ID` (several ids may share
it, with commas) to its entry. At the fold that idea leaves the list and goes word for word under the Closes line.

**Checking a note.** `node tools/progress_fold.mjs --check docs/progress/<slug>.md` reads it as the fold will and writes
nothing; run it before opening the PR.

**Folding.** The orchestrator runs `node tools/progress_fold.mjs`, in a docs-only PR of its own: it folds every note into
`PROGRESS.md` (entries newest first, under the two lists) and deletes the notes. One note it would refuse, and nothing
is written. `tests/repo/r_progress.js` checks the fold and every note waiting here.

**The archive.** At each fold, an entry dated more than 28 days before the newest entry moves, word for word, from
`PROGRESS.md` to `docs/history/progress-YYYY-MM.md` (the month of its date, newest first). The age is counted from the
newest entry, not the clock. The two lists never move: `tests/repo/r_context.js` caps them at 40 ideas and 25 pending
decisions, so a long list asks for the owner's answers or a prune.

**Write a note's text so the shell cannot run it**: with the Write tool, or a heredoc whose delimiter is quoted
(`<<'EOF'`), never inside double quotes, where a backtick runs as a command.
