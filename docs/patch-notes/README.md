# Patch-note fragments

A PR with a change a player can see adds one file here, `docs/patch-notes/<slug>.md` (the slug of its progress note),
instead of editing `PATCH_LOG` in `src/ui/p28_patch_notes.js`: new files never conflict, and `PATCH_LOG` is the
orchestrator's.

**The shape.** One or more lines `- <text>`, each one patch-note line, written exactly as it goes between the single
quotes of a `PATCH_LOG` string. Blank lines are fine; any other line is refused. The voice is Dan's (`CLAUDE.md`
section 9): per feature, confident, playful, a little absurd, honest, with the controls a player needs. No raw `'`, `<`
or `>` (use `’`, `&#x27;`, `&lt;`, `&gt;`); a backslash only as a `\uXXXX` escape.

For example (not a real feature):

```
- ECHO STONES: whisper to one and it answers back, a little late and a lot smug. Right-click to listen.
```

**Checking.** `node scripts/patch_fold.mjs --check docs/patch-notes/<slug>.md` reads it as the fold will and writes
nothing; `tests/repo/r_patchnotes.js` checks every fragment here in the quick tier.

**Folding.** At a fork release, after `npm run bump`, the orchestrator runs `node scripts/patch_fold.mjs`: every fragment's lines
go, in file-name order, into the top `PATCH_LOG` entry (its `TODO patch notes` placeholder goes), and the fragments are
deleted. Then it edits the lines into one announcement as usual (`docs/RELEASING.md`). `npm run release` refuses while
any fragment waits here, so none is left out of a release.
