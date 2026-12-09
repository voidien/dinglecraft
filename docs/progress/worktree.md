## A worktree and a port pair per session (2026-12-09, worktree)

- Two sessions on one machine need two working trees, two Chromes and two game servers. Until now the second session
  picked a free pair by hand and said which in its report.
- New `tools/worktree.sh`:
  - `add <name> [--from <ref>] [--port <p>]` makes a worktree in `<repo>-wt/<name>` beside the checkout (or
    `$DC_WORKTREES`), on a new branch `<name>` from `origin/main` after a fetch, and hands it a port pair. It copies
    the gitignored local files (`CLAUDE.local.md`, `tools/private_terms.local.txt`) and adds the worktree's ports to its
    `CLAUDE.local.md`, so the session there reads them at its start.
  - `ports [--port <p>]` prints this checkout's pair, Chrome then server (+100). The first ask hands one out; `--port`
    claims a given one (the main checkout here: `--port 9341`, the pair the local notes already name).
  - `list` shows every checkout with its pair; `remove <name>` removes a clean worktree, keeps its branch and frees its pair.
- Pairs come from 9300-9399 (`DC_PORT_RANGE`), skip a port another checkout holds and a pair where either port has a
  listener now, and are recorded in git's common folder (`dc-ports`), which every worktree shares, under a lock. A
  folder deleted by hand frees its pair at the next call.
- Tests: new `tests/repo/r_worktree.js`, 28 checks on a throwaway repository under `out/`. Seen to fail: without the
  held-port refusal, 3 checks fail; with the backticks in the notes line unescaped (the first draft), 2 fail.

## Ideas for the owner

- None new.
