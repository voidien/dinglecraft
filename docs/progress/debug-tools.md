## Every debug tool in one list (2026-12-09, debug-tools)

- `docs/DEBUG_TOOLS.md` (the plan's Phase 3; audit: "debug tools all listed in one doc, enforced by a test"): the
  in-game debug menu, the F3 line and `__vox`; the suites' probe protocol, `DC_BUILD`, `detClock`, og_trace and the
  leak suites; every bench tool and every browser QA rig by folder, one line each from its header. `CLAUDE.md`'s "Where
  to look" table points to it, and it leaves HANDOFF's Phase 3 list.
- Tests: new `tests/repo/r_debugtools.js` (quick tier, 5 checks): every file under `tools/qa/` and `tools/bench/` is
  named in the doc, every tool file the doc names exists, and the matcher's own cases. Seen to fail: with one rig's line
  removed and a made-up name added, both checks failed and named the file.
- Player-visible: none.
