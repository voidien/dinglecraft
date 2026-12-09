## The owner's Claude Code mods, checked and kept out of git (2026-12-09, claude-mods)

- The owner runs user-level Claude Code mods on both machines (`~/.claude/mods/`), shared by every project. Two of them
  write into whatever checkout a session works in: `handoff` (`.claude/handoffs/`) and `solo`
  (`.claude/solo-questions.md`). Neither path was ignored here, so a session's handoff could have been committed to the
  public fork. `.gitignore` now keeps both out.
- `tools/install-mods.sh` (`tools/claude/mods_check.mjs`) checks that the mods this workflow leans on are installed, at
  least at a known version, and loaded (named in `CLAUDE_CODE_PLUGIN_DIRS` in `~/.claude/settings.json`): `solo`
  0.3.0 (unattended stretches), `handoff` 0.3.0, `decisions` 0.1.0 (the decision pages), `jobs` 0.1.0 (background
  heavy jobs). The solo mod runs `tools/install-mods.sh --check` before a stretch and refuses one while it exits 1, as in
  the owner's other project. That project's script also installs mods kept in its repository. This repository carries
  none (they are the owner's, user-level, and one names private hosts), so here the script only checks and says where
  the mods come from. How the mods were adapted is in the PR body. `tools/README.md` has a section on it.
- Tests: `tests/repo/r_mods.js` (quick tier, 13 checks): fake mod folders and settings held in memory (the checker takes
  a reader, as suites write no files) for ok, BEHIND, MISSING, OFF, a settings file with no list or none, numeric
  version order; the script itself with nothing installed, without `--check` and with a bad argument; and that git
  ignores both mod paths while `.claude/settings.json` stays tracked. Seen to fail: before the
  `.gitignore` lines, the ignore check failed; with the version comparison always true, the BEHIND check failed; with
  the loaded check removed, the OFF check failed.

## Ideas for the owner

- (d1209-guard-shell) **Read shell commands the way the shell does in `guard.mjs`**: the owner's other project's guard
  mod parses quoting, substitutions, heredocs, `eval` and runners before it matches a rule, so a forbidden command
  hidden inside one is still refused. Today `guard.mjs` matches patterns and says it misses a determined disguise.
  Porting that reader, with `r_guard.js` cases for each disguise, keeps the in-repo guard (which every session and
  machine runs) and gains the stronger check.
