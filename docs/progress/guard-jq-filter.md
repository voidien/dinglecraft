## The guard reads jq's filter as a filter (2026-12-09, guard-jq-filter)

- `tools/claude/guard.mjs` refused `jq -r '.env.CLAUDE_CODE_PLUGIN_DIRS' ~/.claude/settings.json` under rule 2: the
  filter's first word looks like a `.env.*` file name. Reading a key named `env` from a settings file is everyday work.
- Now the first operand of `jq`, `gojq` or `yq` (skipping options and their values, none when the filter comes from
  `-f`) is let through the secret check once. A file of the same name given as an operand or a redirect is still
  refused (`jq .env < .env`), as are `--rawfile x .env`, `-f .env` and the same commands inside `bash -c`.
- Left as is: a grep pattern such as `'\.env'` is still refused. The check that unquotes each piece of the raw command,
  which catches `cat .e\nv`, reads it as the file name.
- Tests: `tests/repo/r_guard.js` gains 8 cases (131 checks): 2 allowed, 6 still refused. Seen to fail: on the old guard
  the 2 allowed cases fail.

## Ideas for the owner

- None.
