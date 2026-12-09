---
name: new-feature
description: Start and build a new player-visible feature in the DINGLECRAFT fork, from the design questions to the PR. Use when asked to add a feature, block, item, mob, mode or system to the game, before writing any of its code.
---

# A new feature, start to PR

The full rules are CLAUDE.md sections 1 to 8. This is the order.

## Before any code: questions, a file list, a go

1. **Ask the open design questions.** Numbers and balance, gameplay rules, saved data, new names, story text and art are
   always the owner's. Three questions or fewer go through AskUserQuestion, recommended option first with one line on
   why. More than three go on a decisions page: checkbox options, recommended first, a notes box.
2. **Give the file list**: every file the feature adds or changes, and the hot spots it needs from the orchestrator
   (the version and `PATCH_LOG`, the ID ledger, `src/ORDER.txt`, `scripts/guards.json`, `html/dom/help.html`).
3. **Wait for the owner's go.** In an unattended stretch, log the questions under "Decisions pending (for the owner)"
   and build nothing new.

Tools, tests, wording and implementation details nobody sees are decided alone, each as a row on the Running Decisions
page. Bug fixes and root-cause fixes of flaky tests skip this and go straight to a PR.

## Building it

- **Recon first**: grep (`tools/grep-safe.sh`) for the exact lines you will change and read them; read
  `docs/LANDMINES.md` for the area. Grep every new top-level name: a repeated `function` name silently replaces the
  first. Use your system's prefix.
- **Edit `src/` directly.** A new system gets its own file, listed in `src/ORDER.txt` by the orchestrator. Exports go
  in `__vox` or the update's export object. Ids come from the ledger (`docs/ARCHITECTURE.md` section 7), via the
  orchestrator.
- **Saved data** follows the persistence triple (`newPlayer`, `snapshot()`, `applySave`, and `resetWorld` for
  world state). Old saves must load, Dan's 6.9 worlds included.
- **Batches** go all or nothing, with a unique anchor for every edit (CLAUDE.md section 3). Run `npm run build` after
  each batch.
- **Tests**: statics and smokes, registered in `tests/gate.json` with an "added" reason. Each new test is seen to fail
  with the feature broken. Iterate with `npm run test:quick` and the suite you are changing; repeat a changed smoke 3
  times.
- **A new key or mouse action** adds a row to the Controls screen (`html/dom/help.html`, via the orchestrator).
- **If it is visual**, look at it muted in OG and Hyperreal (the `browser-qa` skill).
- **No version bump** in a feature PR.

## The PR

One change per PR, branched from the latest `main`. Add a progress note, `docs/progress/<slug>.md`, and check it with
`node tools/progress_fold.mjs --check <note>`. Run `tools/verify.sh` (the `verify` skill), commit with
`TZ=UTC0`, push, and open the PR. A player-visible change adds its patch-note lines as a fragment,
`docs/patch-notes/<slug>.md` (its `README.md` has the shape), never in `PATCH_LOG`. It merges on green
CI (`tools/land.sh <PR>`). A red check is fixed in the same PR.
