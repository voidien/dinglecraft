## What changed (2026-12-09, guard-shell)

- `tools/claude/guard.mjs` matched shell commands by pattern only, so a break hidden one step away got through: `eval`,
  `bash -c`, a heredoc or text piped into a shell, a variable (`B=main; git push origin $B`), `xargs`, `node -e` running
  a command, `cd brain && npm start`, a split quote (`cat '.e'nv`). It now checks each command twice: as written, and
  as each simple command `tools/claude/shell.mjs` reads out of it, with a relative path resolved from the folder that
  command runs in. Rule 7 (`TZ=UTC0`) reads only the written form, since the reader drops a `TZ=` prefix.
- `shell.mjs` is the shell reader of the owner's other project's guard mod, ported by stripping its TypeScript types
  mechanically (Node's `stripTypeScriptTypes`), with its project-specific comments rewritten and the logic unchanged:
  on 17 probe commands the port and the original return identical results. It imports nothing and runs nothing. If it
  fails to load or throws, the guard falls back to the written form alone, as before. The owner chose "Both" for the
  guard: this reader in the repo hook, then a `dinglecraft-guard` mod with stateful rules (its own PR).
- Tests: `tests/repo/r_guard.js` gains 22 cases (123 checks): 14 disguises refused (seen to fail: 11 of them pass the
  old guard, the other 3 were already caught by its `cd` pattern), 6 everyday commands that must still pass (a heredoc
  commit message naming refused commands, a pipe into `tail`, `cd brain && npm test`, `bash -c` pushing a branch), and
  two statics (the reader is loaded inside `try`; it imports nothing). Replaying the 283 shell commands of this
  project's past sessions through the old and the new guard gave the same verdict for every one.
- Left open: the reader does not follow a command word built at run time (`$(echo git) push`), as its header says.
- Closes: d1209-guard-shell
