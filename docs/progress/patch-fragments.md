## Patch-note fragments, folded at a release (2026-12-09, patch-fragments)

- The third conflict fix of `docs/FORK_PLAN.md` (owner, 2026-12-08: "Yes, early in Phase 3"), after the tick list
  (#68) and the export list (#70). Every player-visible PR would edit the same top `PATCH_LOG` entry; now it adds a
  fragment, `docs/patch-notes/<slug>.md`, one `- <text>` line per patch-note line, written as it goes between the
  quotes of a `PATCH_LOG` string. The folder's `README.md` has the shape.
- `scripts/patch_fold.mjs`: `--check [FRAGMENT]` reads fragments as the fold will and writes nothing; with no flag (the
  orchestrator, at a release, after the bump) it appends every fragment's lines, in file-name order, to the top entry,
  drops its `TODO patch notes` placeholder and deletes the fragments, all or nothing. A raw `'`, `<` or `>`, a stray
  backslash, a `TODO`, or any line that is not `- ` is refused, so no line is lost or breaks the string.
- `tests/repo/r_patchnotes.js` (new, 16 checks, the repo group's quick tier): every waiting fragment reads cleanly, the
  parser's refusals, and the fold on the real p28 source in memory (lines in order, the placeholder gone, other entries
  and the rest of the file untouched, a second fold appends, a top entry not on `GAME_VERSION` refused). It writes
  nothing. Seen to fail three ways: the placeholder kept (2 fail), a loose line dropped (1), a raw quote allowed (1).
- Docs: `CLAUDE.md` section 2 step 8, `docs/RELEASING.md`, `CONTRIBUTING.md` and the `new-feature` skill now say
  fragment, not PR body. The game and `PATCH_LOG` are unchanged.
- For the orchestrator: an npm script (`"patchnotes": "node scripts/patch_fold.mjs"`) would be handy, but
  `package.json` is its hot spot, so it is not in this PR.

## Ideas for the owner

- (d1209-release-fragments) **`npm run release` refuses while fragments wait**: a release cut with fragments still in
  `docs/patch-notes/` would ship without their lines. One check in `scripts/release.mjs` (an orchestrator file) closes
  that gap.
