## What changed (2026-12-09, release-fragments)

- `npm run release` (`scripts/release.mjs`) refuses, before any other check, while a patch-note fragment waits in
  `docs/patch-notes/`: "N patch-note fragment(s) wait in docs/patch-notes/: fold them into PATCH_LOG first (node
  scripts/patch_fold.mjs), in their own PR". A release cut before the fold would ship without those lines. The owner
  said yes on the Running Decisions page (2026-12-09, 18:35 UTC).
- `scripts/patch_fold.mjs` exports `fragments()` (the waiting files, in file-name order, README left out), which
  the release uses, and reads `DC_PATCH_NOTES` in place of `docs/patch-notes/` (for tests only).
- `scripts/release.mjs` is the orchestrator's (releases): this is the owner's yes to an idea from PR 77, and changes
  only the refusal.
- Docs: `docs/RELEASING.md` and `docs/patch-notes/README.md` say so.
- **Tests:** `tests/repo/r_patchnotes.js` grows from 16 to 19 checks. Release with only a README in the folder: no
  refusal. With two fragments: exit 1, naming them. `fragments()` order. It runs the release with `DC_PATCH_NOTES`
  and `DC_OUT_DIR` pointing at throwaway folders under `out/`. Without fragments, the release stops at its existing
  TODO or gate checks, before anything is written. `r_gate.js` lists it among the suites that write under `out/`.
  **Seen to fail** with `tools/fault.mjs`: the refusal removed (1 fails), and README counted as a fragment (4 fail).
- Closes: d1209-release-fragments
