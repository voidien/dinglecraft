## What changed (2026-12-09, dcguard-mod)

- The owner chose "Both" for the guard (`docs/FORK_PLAN.md`): the repo hook gained the shell reader (#26), and this adds
  the `dinglecraft-guard` Claude Code mod, kept in the repository at `tools/claude-mods/dinglecraft-guard/`, for the
  rules that need state. In a DINGLECRAFT checkout (found by its git origin) it refuses a second heavy job while one runs
  (the verify lock held by a live pid, or a heavy process in `ps`), refuses an Edit or Write of a tracked file in a
  checkout on `main`, and warns Claude after an edit of a hot spot the orchestrator owns. `/guard off [minutes]` pauses
  it. It reads commands with `tools/claude/shell.mjs`, so `bash -c 'npm test'` or `cd tools && ./verify.sh` count too.
- `tools/install-mods.sh` now installs the repo's own mods: without `--check`, a missing or older copy in
  `~/.claude/mods` is replaced by the repo's, with the shell reader copied in. `--check` (what the solo mod runs before
  a stretch) only reports them and does not fail on them.
- Tests: new `tests/repo/r_dcguard.js` (quick tier, 55 checks): the manifest and wiring, which origins count, heavy and
  light commands (hidden ones too), the process list, each refusal and its pass cases, the hot spots, `/guard`'s
  arguments, and that `register.ts` strips and parses. `tests/repo/r_mods.js` gains 8 (21): install, update, same
  version, newer, no mods folder, plan alone, on fake disk operations. Seen to fail: with the branch test removed from
  the main rule, the lock test removed from the heavy rule, the hot-spot match removed, one hook's catch removed, the
  reader copy removed and the version comparison removed, each suite failed.
- Not yet tried in Claude Code: the mod loads only after an install and a restart, which are the owner's to do. Its
  `register.ts` follows the owner's other guard mod's use of the mod API.

## Ideas for the owner

- (d1209-mod-fake-engine) **Run the mods' register.ts in CI against a fake engine**: a small stand-in for Claude Code's
  `on`/`$` (process.run, store, clock, fs.read) would let `r_dcguard.js` drive the real hooks end to end (a Bash call
  refused while a fake lock is held, an Edit on main refused, a hot-spot note added), instead of checking
  `register.ts` by its text. It would have caught an API slip before the first live load.

## Decisions pending (for the owner)

- (d1209-dcguard-install) Install and load the mod on the owner's machines: run `tools/install-mods.sh`, then
  `~/.claude/mods/enable-everywhere.sh` if needed, and restart Claude Code. Default taken: not installed by the
  session (it changes the owner's user-level setup); nothing loads it until then.
- (d1209-dcguard-need) Should `--check` fail while the repo's own mod is missing or old, so a stretch waits for it?
  Default taken: no, it only reports it, so no stretch is blocked by a mod that has not been tried live yet.
