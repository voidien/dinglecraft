# HANDOFF: the current state

The current state only: what is next and what waits on the owner. Rules live in `CLAUDE.md`, decisions in
`docs/FORK_PLAN.md`, what each PR did in `PROGRESS.md` and `docs/progress/`. Keep this under 8,000 characters
(`tests/repo/r_context.js`); replace stale lines, do not append a diary.

## Where things stand

- `main` is on **6.10, "Void Fork 0.1"** (not shipped; 6.9 stays frozen). Feature PRs never bump.
- **Merging:** a PR merges once every CI check is green, with a merge commit, and its branch is deleted. Never push to
  `main`, never force-push. Upstream PRs only for performance fixes (below).
- **Every PR adds a progress note** (`docs/progress/<slug>.md`); the orchestrator folds them into `PROGRESS.md` with
  `node tools/progress_fold.mjs`, which also moves entries older than 28 days to `docs/history/` (#39).
- **Choices made alone** are rows on the DINGLECRAFT Running Decisions page (its link is in the local machine notes).
- **Machine notes** (the Chrome path, ports, the page link) are in `CLAUDE.local.md` at the repo root: gitignored,
  loaded automatically by Claude Code, never committed. `tools/private_terms.local.txt` is filled (25 terms).
- **The private mirror** on the owner's forge (remote `mirror`, address in the local file only) gets `main` from
  `tools/land.sh` after each landing (#72 to #76); a failed push only warns, and the output hides the host (#74).
- Two PRs that add a line at the same spot in `tests/gate.json` conflict once the first lands: merge `main` into the
  second with `TZ=UTC0 git merge origin/main`, keep both lines, push. Never rebase and force-push.

## Performance and leaks

- Measured with `npm run bench` (CPU per system) and `npm run soak` (memory over rounds on one page), in `docs/QA.md`.
- The chunk mesher was rebuilt in JS (#20, #21) and writes typed arrays (#38): each chunk is meshed once, and OG frames
  cost 1-2 ms of CPU, most of it the three.js renderer.
- Leaks fixed: dead mobs' bodies (#24), each Puppet Purgatory visit (#28), one geometry per XP orb (#32), and an empty
  edit map kept for every chunk ever made (#44; `e_soak` checks it).
- `tests/entities/e_soak.js` (#37) runs the soak's rounds headless in every gate run and names what grew. It and
  `e_mobfree` leave the cached drop icons (`ICONTEX`, one per item id, kept by design) out of their counts: which item
  first drops depends on loot rolls that shift with the real clock, which made `e_mobfree` flaky (#36).
- **Upstream performance PRs** (owner, 2026-12-09): a fix merged here is ported clean to `upstream/perf-<slug>` from
  `upstream/main`, with nothing of the fork in it (CLAUDE.md section 1). The XP orb, mob body, Purgatory visit,
  chunk mesher and empty edit map fixes are dandingle/dinglecraft#4 to #8. Upstream PRs go without a version bump and say so (owner,
  2026-12-09): Dan's `CONTRIBUTING.md` asks for one, but his version, title and label are his to choose.

## Tools added lately

- `tests/repo/r_names.js`: fails on a repeated top-level function name (#33).
- `tools/worktree.sh`: a worktree and a port pair per session (#34).
- `tools/qa/chrome.sh`: finds Chrome on Linux and renders in software by default (`DC_GL=soft`; `DC_GL=gpu` for the GPU)
  (#31).
- The pre-push hook scans only what a push adds; `tests/repo/r_prepush.js` checks it (#36). A push to another remote
  skips what origin already holds (#76): the public history keeps two machine names in an old `docs/FORK_AUDIT.md`
  blob (owner, 2026-12-09: no rewrite).
- `tools/land.sh N --watch` waits for green CI and lands; from another branch it stays put and fast-forwards `main`
  (#69, #71).
- Patch-note fragments (#77): `docs/patch-notes/`, folded into `PATCH_LOG` by `scripts/patch_fold.mjs` at a release;
  `npm run release` refuses while one waits (#84).
- New per-frame ticks register with `frameTickAdd` (#68); new test exports go on `VOX_EX` (#70).
- The `dinglecraft-guard` Claude Code mod (#27), the mods check (#25, #30) and the guard's shell reader (#26, #29).
- `tools/spike/` (#89): the Void Mode physics bench and the custom ship body; `r_spike` runs in the quick tier.

## Next, in order

Each item is one PR from the latest `main`.

1. **A flake in `tests/creativity/c0_smoke.js`**, section "big dingle": the canvas vanished after `megaNuke`. Seen once
   on CI, never in about 220 local runs (2026-12-09: `docs/progress/c0-canvas-trace.md`). A miss prints `[where: …]`
   (#78) and `[canvas: …]` (#91): the canvas's life after the nuke, frame by frame. Normally the easel goes at f1, the
   sweep drops the canvas at f13 and it lands on the crater floor (y 0) by f66. Read the next CI miss rather than
   guess. Ruled out by reading: the nuke's drop sweep, despawn by age, merging, bots. `--jitter` seeds `Math.random`
   too (#104).
2. **Main's branch protection** (`d1208-idea-branch-protection`, the owner said build it): the always-run summary
   check is built: the `ci done` job passes only when every job passed or was skipped on purpose by the docs-only
   switch (`tools/ci_changes.mjs --done`). Left for the owner (no settings change while away): require `ci done`
   alone on `main`, then turn on GitHub's auto-merge.
3. **Void Mode** (`docs/VOID_MODE.md`): the owner answered its questions (height 160 blocks, story, names). Step 1
   landed: the dimension table (#62) and the block source (#65). The physics spike (Phase 0, `docs/VOID_MODE_SPIKE.md`)
   chose custom JS. Done (#95-#129): ship against ship, shock, joints, islands, contacts solved from the ground up
   (#119), friction in a cone (#121), block edits waking sleepers (`wakeAt`, #122), blocks placed or broken aboard
   (`reshape`, #124; shapes built 8 times faster, #125), a broken ship splitting (#126), ridge across ridge between
   ships (#128, off by default). 32 awake ships cost 0.2-1.4 ms a frame (#117). Limits, in `docs/SHIP_PHYSICS.md`: with
   ridges off, edges crossing between corners go unseen; 1:6 stairs settle slower than Rapier (#118); joints lose energy
   with the step (#129). Next, on the owner's go: Phase 4 (ships in the game; their cost in its frame is unmeasured).
4. The rest of Phase 3: `tools/pr.sh` (`tools/land.sh` exists); 16-bit block ids (not now). Built: `tools/fault.mjs`
   (#81), the reviewer agent (#82) and the `new-block` skill (#87, a plain cube block; its recon is in it).
   For the orchestrator: an `npm run patchnotes` script for the fold (`package.json` is theirs, #77).
5. **The GPU bench in a window** is built (#67): the owner runs `node tools/bench/bench.mjs --launch --headed`.

Then **Phase 4**: the orchestrator, proposed in `docs/FORK_PLAN.md` first, built on a go.

## Setting up another machine

- Clone the fork (an older clone: `git fetch` and reset its `main` to `origin/main`, since the history was rewritten
  once), then `npm ci --prefix brain`, `npm run hooks`, and `gh auth login` (scope `repo`).
- Copy the untracked files across: `CLAUDE.local.md` (then correct its paths and ports) and
  `tools/private_terms.local.txt`. Claude Code's memory for this project lives outside the repo; copy it too.
- Install the guard mod: `tools/install-mods.sh`, then restart Claude Code.
- Browser QA and the bench need Chrome or Chromium; `tools/qa/chrome.sh` finds it (or `CHROME`). Check with
  `node tools/qa/boot_check.mjs --launch`.
- Bench timings belong to one machine: run `npm run bench -- --launch --save-baseline` once there. The committed count
  baseline is the same everywhere.

## Waiting on the owner

Every open question and idea is on the Running Decisions page; answered rows leave it, the answers go into the repo.
A row left untouched keeps its default.

- The ship physics stretch (2026-12-10) left eleven rows, `sp-flush-faces-111` to `sp-ridges-128`, kept unless undone.
- Earlier answers: `docs/progress/owner-answers-1209-late.md` (seed `c0_smoke` once its flake is fixed).
- Later: `d1209-debug-lookup` (when the debug list passes about 30 KB).
