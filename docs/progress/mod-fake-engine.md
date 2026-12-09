## The guard mod's hooks run end to end in CI (2026-12-09, mod-fake-engine)

- New `tests/lib/mod_engine.js`, a small stand-in for Claude Code's mod engine. `loadRegister()` strips a mod's
  `register.ts` with node's `module.stripTypeScriptTypes`, points its relative imports at real files and imports it from a
  `data:` URL, writing nothing. `makeEngine()` gives `on` (with `.catch`) and `fire()`, and a `$` with `process.run`,
  store, clock, `fs.read`, `session.cwd`, `env.get`, `ui.log` and `command.register`. Any other member of `$` throws, so
  a mod that starts using a new engine call fails here instead of passing by accident. The owner said build it (2026-12-09
  briefing).
- `tests/repo/r_dcguard.js` now runs the real `register.ts` against a fake git, `kill` and `ps` (22 new checks, 77 in
  all): a heavy job refused while a live pid holds the lock, or a heavy process runs, including one hidden behind `cd`,
  `bash -c` and a pipe; a stale lock and other repositories let it through; an Edit of a tracked file on main refused, an
  ignored file and a file outside the checkout allowed; the hot-spot note added only to a successful edit; `/guard off`,
  the pause running out, `/guard on`; a hook that throws lets the call through. Seen to fail three ways: with the Bash
  refusal turned into `next(e)` (5 checks fail), the hot-spot note dropped (1) and the pause ignored (1).
- On a Node without `stripTypeScriptTypes` the end-to-end part is skipped, as the syntax check already was.
- Docs: `tools/README.md` (the mod section), `docs/DEBUG_TOOLS.md`.
- Closes: d1209-mod-fake-engine
