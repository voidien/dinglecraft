# HANDOFF: the current state

The current state only: what is next and what waits on the owner. Rules live in `CLAUDE.md`, decisions in
`docs/FORK_PLAN.md`, what each PR did in `PROGRESS.md` and `docs/progress/`. Keep this under 8,000 characters
(`tests/repo/r_context.js`); replace stale lines, do not append a diary.

## Where things stand

- `main` is on **6.10, "Void Fork 0.1"** (not shipped; 6.9 stays frozen). Feature PRs never bump.
- **Phase 3** (the workflow port) is part way. Landed: the rules and the audit, the repo file-list fix, merge-on-green,
  the guard hook, the progress fold, `tools/verify.sh`, the commit-msg hook, CI that skips docs-only PRs, the bump.
- **Performance** is under way, measured with `npm run bench` (CPU per system and function) and `npm run soak`
  (memory over repeated rounds on one page). Both are in `docs/QA.md`. The chunk mesher was rebuilt in JS (#20, #21):
  walking, `updateChunks` went from 7.2 to 1.1 ms a frame, and each chunk is meshed once. OG frames now cost 1-2 ms
  of CPU, 80-90% of it the three.js renderer.
- **Merging:** a PR merges once every CI check is green, with a merge commit, and its branch is deleted. Never push to
  `main`, never force-push, never open a PR upstream except a performance fix (CLAUDE.md section 1).
- **Every PR adds a progress note** (`docs/progress/<slug>.md`); the orchestrator folds them into `PROGRESS.md`.
- **Choices made alone** are rows on the DINGLECRAFT Running Decisions page (its link is in the local machine notes).
- **Machine notes** (the Chrome path, the software-WebGL wrapper, ports, the page link) are in `CLAUDE.local.md` at the
  repo root: gitignored, loaded automatically by Claude Code, never committed.
- Two PRs that add a line at the same spot in `tests/gate.json` conflict once the first lands: merge `main` into the
  second with `TZ=UTC0 git merge origin/main`, keep both lines, push. Never rebase and force-push.

## Next, in order

Each item is one PR from the latest `main`. The first three are bug fixes: straight to a PR.

1. **Killed mobs leak GPU memory.** The first soak: 30 mobs spawned and killed leave about 85 three.js geometries and
   10 textures behind (about 3 geometries a mob), in every kill of ordinary play. Find where a dead mob's mesh leaves
   the scene; dispose its geometries, and the textures it owns but does not share. Add a headless test that counts live
   geometries across spawn-and-kill rounds, and confirm with `npm run soak`.
2. **Each Puppet Purgatory visit leaks about 17 geometries** (enter, then exit). Same approach.
3. **`chunkEdits` gains about one entry a round.** Probably an empty edit map per chunk touched in another dimension.
   Small; check whether it reaches the save. Not leaks: entities rise about 7 a round only while drops and XP wait to
   despawn, and the JS heap is flat at about 41 MB.
4. The soak's idea, a headless leak guard in the gate (`docs/progress/soak.md`), on the owner's yes.
5. The rest of Phase 3: `tools/pr.sh` and `tools/land.sh`; `tools/worktree.sh` with a port block per worktree;
   `tools/qa/chrome.sh` (find Chrome on Linux, a software-WebGL switch); the secrets scanner's user and host rules
   (audit F4); `.claude/agents/reviewer.md`; skills (`verify`, `new-feature`, `new-block`, `browser-qa`);
   `tools/fault.mjs`; `docs/DEBUG_TOOLS.md`; a duplicate top-level name static (`tests/repo/r_names.js`); the conflict
   fixes (the per-frame tick list, the export list); patch-note fragments; 16-bit block ids.

Then **Phase 4**: the orchestrator, proposed in `docs/FORK_PLAN.md` first, built on a go.

## Setting up another machine

- Clone the fork (an older clone: `git fetch` and reset its `main` to `origin/main`, since the history was rewritten
  once), then `npm ci`, `npm run hooks`, and `gh auth login` (scope `repo`).
- Copy the untracked files across: `CLAUDE.local.md` (then correct its paths and ports) and
  `tools/private_terms.local.txt`. Claude Code's memory for this project lives outside the repo; copy it too.
- Browser QA and the bench need Chrome or Chromium. Agents use software WebGL through a small wrapper that adds
  `--use-angle=swiftshader --enable-unsafe-swiftshader`, named by `CHROME`. Check it with
  `node tools/qa/boot_check.mjs --launch`.
- Bench timings belong to one machine: run `npm run bench -- --launch --save-baseline` once there. The committed count
  baseline is the same everywhere.

## Waiting on the owner

- Fill `tools/private_terms.local.txt` (machine names, the tailnet name, private folders) so the scans check them.
- The private mirror on the owner's forge (its address only ever in a local file).
- The Running Decisions page: the open idea (protect `main` so CI must pass, and use GitHub's auto-merge), and the rows
  decided alone, each kept unless the owner marks it Undo.
- Phase 4: which machines run sessions.
