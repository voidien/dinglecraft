# Progress

What each PR did and why, newest first, folded from the PR notes in `docs/progress/` (rules there, in `README.md`). The
two lists come first: ideas waiting on the owner's yes, and choices left for the owner. The game's player-facing patch
notes are `PATCH_LOG` (`CHANGELOG.md`), not this file.

## Ideas for the owner

- (d1208-bench-gpu) **A GPU bench run in a window**: the same scenarios on the real GPU (a new `--headed` option, run
  by the owner), so Hyperreal's tiers get real numbers. Only the owner's machine can do it.
- (d1209-mod-fake-engine) **Run the mods' register.ts in CI against a fake engine**: a small stand-in for Claude Code's
  `on`/`$` (process.run, store, clock, fs.read) would let `r_dcguard.js` drive the real hooks end to end (a Bash call
  refused while a fake lock is held, an Edit on main refused, a hot-spot note added), instead of checking
  `register.ts` by its text. It would have caught an API slip before the first live load.

## Decisions pending (for the owner)

- (d1209-dcguard-install) Install and load the mod on the owner's other machine: run `tools/install-mods.sh`, then
  `~/.claude/mods/enable-everywhere.sh` if needed, and restart Claude Code. The owner did this on the first machine
  (2026-12-09), where the mod now loads; since mods-report-only, the mods check only reports it missing there.
- (d1209-vm-height-pick) The space height: 2× (160 blocks) or 3× (240). Asked when the dimension table lands.

## Empty chunk edit maps go with their chunk (2026-12-09, empty-chunk-edits)

- `createChunk` gives every chunk an edit map in `chunkEdits`, which outlives the chunk so its edits come back. A chunk
  with no edits kept its empty map forever too: about 1,070 of them after one Nether and Aether round trip, and one more
  for every new chunk a walk reaches (the soak's "`chunkEdits` gains about one entry a round"). Saves never held them
  (`snapshot` skips empty maps).
- `dropEmptyEdits(k)` (`src/world/p03c_chunk_store.js`) deletes a chunk's entry when it is empty. It runs where a chunk
  goes: the unload in `updateChunks` and the dimension switch in `setDim`. A chunk made again gets a fresh map, as
  before.
- Tests: `tests/entities/e_soak.js` gains a check (12): after each round's Nether and Aether trip, no empty entry is left
  for a chunk that is not loaded. Seen to fail before the fix (1,085, 1,068, 1,069, 1,071, 1,070); passes 3 runs after.
- Player-visible: none.

## verify.sh skips the notes a branch deleted (2026-12-09, verify-deleted-notes)

- The fold PR deletes every note it folds, and `tools/verify.sh` handed those deleted paths to
  `progress_fold.mjs --check`, which failed on the first missing file. The notes check now leaves out what the branch
  deleted (`git diff --diff-filter=D` from the merge base; `VERIFY_DELETED` stands in for it in tests, as
  `VERIFY_FILES` does for the diff). A deleted note still counts as a changed file for everything else.
- Tests: `tests/repo/r_verify.js` gains 2 (23): every note deleted adds no notes check; a kept note beside a deleted
  one still adds it. Seen to fail: with the old `verify.sh`, the first one failed.
- Player-visible: none.

## The owner's Claude Code mods, checked and kept out of git (2026-12-09, claude-mods)

- The owner runs user-level Claude Code mods on both machines (`~/.claude/mods/`), shared by every project. Two of them
  write into whatever checkout a session works in: `handoff` (`.claude/handoffs/`) and `solo`
  (`.claude/solo-questions.md`). Neither path was ignored here, so a session's handoff could have been committed to the
  public fork. `.gitignore` now keeps both out.
- `tools/install-mods.sh` (`tools/claude/mods_check.mjs`) checks that the mods this workflow leans on are installed, at
  least at a known version, and loaded (named in `CLAUDE_CODE_PLUGIN_DIRS` in `~/.claude/settings.json`): `solo`
  0.3.0 (unattended stretches), `handoff` 0.3.0, `decisions` 0.1.0 (the decision pages), `jobs` 0.1.0 (background
  heavy jobs). The solo mod runs `tools/install-mods.sh --check` before a stretch and refuses one while it exits 1, as in
  the owner's other project. That project's script also installs mods kept in its repository. This repository carries
  none (they are the owner's, user-level, and one names private hosts), so here the script only checks and says where
  the mods come from. How the mods were adapted is in the PR body. `tools/README.md` has a section on it.
- Tests: `tests/repo/r_mods.js` (quick tier, 13 checks): fake mod folders and settings held in memory (the checker takes
  a reader, as suites write no files) for ok, BEHIND, MISSING, OFF, a settings file with no list or none, numeric
  version order; the script itself with nothing installed, without `--check` and with a bad argument; and that git
  ignores both mod paths while `.claude/settings.json` stays tracked. Seen to fail: before the
  `.gitignore` lines, the ignore check failed; with the version comparison always true, the BEHIND check failed; with
  the loaded check removed, the OFF check failed.

## What changed (2026-12-09, dcguard-mod)

- The owner chose "Both" for the guard (`docs/FORK_PLAN.md`): the repo hook gained the shell reader (#26), and this adds
  the `dinglecraft-guard` Claude Code mod, kept in the repository at `tools/claude-mods/dinglecraft-guard/`, for the
  rules that need state. In a DINGLECRAFT checkout (found by its git origin) it refuses a second heavy job while one runs
  (the verify lock held by a live pid, or a heavy process in `ps`), refuses an Edit or Write of a tracked file in a
  checkout on `main`, and warns Claude after an edit of a hot spot the orchestrator owns. `/guard off [minutes]` pauses
  it. It reads commands with `tools/claude/shell.mjs`, so `bash -c 'npm test'` or `cd tools && ./verify.sh` count too.
- `tools/install-mods.sh` now installs the repo's own mods: without `--check`, a missing or older copy in
  `~/.claude/mods` is replaced by the repo's, with the shell reader copied in. `--check` (what the solo mod runs before
  a stretch) only reports them and does not fail on them.
- Tests: new `tests/repo/r_dcguard.js` (quick tier, 55 checks): the manifest and wiring, which origins count, heavy and
  light commands (hidden ones too), the process list, each refusal and its pass cases, the hot spots, `/guard`'s
  arguments, and that `register.ts` strips and parses. `tests/repo/r_mods.js` gains 8 (21): install, update, same
  version, newer, no mods folder, plan alone, on fake disk operations. Seen to fail: with the branch test removed from
  the main rule, the lock test removed from the heavy rule, the hot-spot match removed, one hook's catch removed, the
  reader copy removed and the version comparison removed, each suite failed.
- Not yet tried in Claude Code: the mod loads only after an install and a restart, which are the owner's to do. Its
  `register.ts` follows the owner's other guard mod's use of the mod API.

## The progress fold, and the owner's answers of 2026-12-09 (2026-12-09, fold-answers)

- The orchestrator's fold: every note in `docs/progress/` folds into `PROGRESS.md` and is deleted; nothing is old enough
  for `docs/history/` yet.
- The chunk mesher idea was built by the padded-copy mesher and the ring (mesher-fast, mesher-ring), so it closes here.
- The owner's answers on the Running Decisions page (2026-12-09): the ten rows decided alone in the stretch are kept; the
  public history stays as it is (`d1209-history-machine-names`, so it leaves the pending list); the mods check reports
  the repository's own mod and never fails on it (`d1209-dcguard-need-check`, mods-report-only); upstream performance
  PRs go without a version bump and say so (`d1209-upstream-bump`): Dan's repository has the XP orb, mob body,
  Purgatory visit and chunk mesher fixes as its PRs 4 to 7.
- Player-visible: none.
- Closes: d1208-mesher-rebuild
  - (d1208-mesher-rebuild) **Rebuild the chunk mesher** first: a greedy mesher or a face-visibility pass over a flat
    padded copy of the chunk would cut `faceVisible`'s per-face neighbour lookups. Measure with `npm run bench -- --only
    walk` before and after.

## The progress fold archives old entries (2026-12-09, fold-archive)

- `PROGRESS.md` only grows: every PR adds an entry. Before the first fold, which is still waiting, the fold now keeps it
  short, as Void Reclaimer's does.
- `tools/progress_fold.mjs`: at each fold, an entry dated more than 28 days before the newest entry moves, word for
  word, to `docs/history/progress-YYYY-MM.md` (by the month of its date). A month's file keeps what it held, newest
  first, and each entry appears once.
  - The age is counted from the newest entry, not the clock, so the fold gives the same result on any day.
  - `historyText()` is pure, like `foldText()`.
  - The fold logs each file it moved entries to.
- `tests/repo/r_context.js`: `PROGRESS.md`'s two lists are capped at 40 ideas and 25 pending decisions. Past a cap the
  list needs the owner's answers or a prune, not a bigger cap. Folded today, they would hold 5 and 2.
- 28 days, 40 and 25 are tooling choices taken alone (Running Decisions rows).
- Tests:
  - `r_progress.js` gains 7 checks (31): an old entry leaves, word for word, into its month; one exactly 28 days old
    stays; the log says what moved; a recent fold moves nothing; a second fold moves nothing more; a history file merges
    newest first without repeats.
  - `r_context.js` gains 4 (25).
  - Seen to fail: with the age limit out of reach, 3 archive checks fail; with the ideas cap below the count, its check
    fails.
- Player-visible: none.
- Closes: d1208-fold-archive
  - (d1208-fold-archive) **Archive old entries** once `PROGRESS.md` grows: move entries older than a few weeks to
    `docs/history/`, as Void Reclaimer does, and cap the two lists in `r_context.js`.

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
  - (d1209-guard-shell) **Read shell commands the way the shell does in `guard.mjs`**: the owner's other project's guard
    mod parses quoting, substitutions, heredocs, `eval` and runners before it matches a rule, so a forbidden command
    hidden inside one is still refused. Today `guard.mjs` matches patterns and says it misses a determined disguise.
    Porting that reader, with `r_guard.js` cases for each disguise, keeps the in-repo guard (which every session and
    machine runs) and gains the stronger check.

## HANDOFF brought up to date (2026-12-09, handoff-perf)

- `HANDOFF.md` still described `main` as 6.9 and `tools/verify.sh` as in flight. It now gives:
  - `main` on 6.10, and what landed in Phase 3;
  - the performance work so far: the bench, the soak, the mesher rebuild;
  - the soak's three leaks as the next items, in order, measured phase by phase: mob death leaves about 3 geometries a
    mob, each Purgatory visit about 17, and `chunkEdits` gains about one entry a round;
  - a short section on setting up another machine.

## HANDOFF says where things stand after the stretch (2026-12-09, handoff-stretch)

- `HANDOFF.md` still listed the mob, Purgatory and XP orb leaks as next, and the software-WebGL wrapper as the way to run
  Chrome. Rewritten for the current state: the leaks fixed (#24, #28, #32), the headless soak guard (#37) and the icon
  cache flake fix (#36), the typed mesher (#38) and the fold archive (#39), the tools added lately, the upstream
  performance policy and its first PR, the `c0_smoke` "big dingle" flake, Void Mode's state, and the open decisions.
- The owner's answers of 2026-12-09 are in: the public history stays as it is, upstream PRs go without a version bump
  and say so.
- `tests/repo/r_context.js` passes (under 8,000 characters).
- Player-visible: none.

## The mesher writes typed arrays (2026-12-09, mesh-typed)

- `meshChunk` (`src/world/p03d_mesher.js`) built every chunk's vertices by pushing into plain arrays, which three.js then
  copied into Float32Arrays. Its positions, normals, uvs and colours are now growable Float32Arrays (`MeshArr`).
  `addQuad`, the cube faces that are most of a chunk, writes them in place, and `meshDone` hands `applyMesh`
  exact-length arrays.
- `MeshArr.push` takes the same arguments as an array's `push`, so every custom mesher that adds to a chunk (beds, rails,
  ramps, doors, wall torches, crosses, creativity blocks, Purgatory cords) is unchanged. `newBuf` keeps plain arrays
  for its other users (Purgatory's collapse mesh), and `addQuad` still pushes into those.
- The index stays a plain array, and `applyMesh` still builds `Float32BufferAttribute`s. So three.js picks the same
  16- or 32-bit index type, and og_trace's constructor counts are unchanged: all three goldens pass with no re-bless.
- Headless, `meshChunk` alone went from 0.84 to 0.535 ms a chunk (36 chunks on seed 1337, median of 7 passes, 3 runs
  each). Not measured: the browser, where `applyMesh`'s copy from a Float32Array is also cheaper.
- `tests/world/w_mesh.js` hashes vertex values as float32, the precision three.js uploads. Hashed as doubles, the same
  numbers rounded on storage looked different. The golden was re-recorded with the new hash from the mesher before this
  change; the new mesher matches it exactly.
- Seen to fail: with two of the fast path's uvs swapped, both golden checks fail.
- The cube loop's shape is unchanged, so a block-getter parameter (the Void Mode plan's block-source refactor) still
  fits.
- Player-visible: none (faster chunk loading).
- Closes: d1208-mesh-addquad
  - (d1208-mesh-addquad) **Typed-array mesh buffers**: `addQuad` (19% of the mesher's time now) pushes into plain arrays
    that `applyMesh` copies again. Growable typed arrays would save both, but every custom mesher pushes into the same
    arrays, so it touches creativity, Purgatory and the rails; worth it only if the bench still shows meshing on top
    after the neighbour-wait change.

## Killed mobs give back their GPU memory (2026-12-09, mob-gpu-leak)

- Every OG mob body is boxes: new geometries, materials and face textures per mob. `removeEnt` only took the body out of
  the scene, so every kill, despawn, critter jar and world reload left them in three.js's memory (the soak's first
  finding, `docs/progress/soak.md`). Headless, 30 mobs of the OG kinds left 233 geometries, 247 materials and 30
  textures each round.
- Now `spawnMob` lists what the new body owns (`entOwn`: its geometries, materials and their textures) in `e.own`, and
  `removeEnt` disposes exactly that (`entFree`). It is listed when the body is built, not found at death, so what other
  systems hang on a mob later (Puppet Purgatory's props) is left alone. Textures every body shares are kept in
  `ENT_SHARED` and never disposed: today that is the kegs' camo texture.
- Also covered: a snake's grown segments join its list, a mob's ghost frees its body when it fades, and the OG body a mob
  born in Hyperreal gets when the pack goes back to OG is listed too. Purgatory bodies (shared rigs, `mpDispose`),
  Malgorath's and Hyperreal bodies (`hrFree`) already free their own; `entOwn` returns null for them.
- `removeEnt` joins `__vox` for tests.
- Tests: `tests/entities/e_mobfree.js` (core group, 16 checks) counts every geometry, material and texture made while
  mobs spawn until its `dispose()`: three rounds of 30 mobs (killed, removed, reloaded) leave none alive, the camo
  texture is never disposed, and the snake, ghost, hung-on object, Purgatory and Hyperreal cases. Seen to fail: without
  the free in `removeEnt`, 8 checks fail (233, 466, 699 geometries alive after the rounds); without the camo texture
  in `ENT_SHARED`, the 2 camo checks fail.
- The soak (`npm run soak -- --launch`, 8 rounds): textures are flat (127, and 129 in the last round), where they rose
  about 12 a round; geometries rise about 14 a round, down from about 97. What is left is about the Puppet Purgatory
  visit's leak (HANDOFF's next item, about 17 a round). `chunkEdits` still gains about one entry a round (the item
  after it). The JS heap stays near 40 MB.

## e_mobfree's reload check no longer flakes on drop icons (2026-12-09, mobfree-icon-cache)

- `tests/entities/e_mobfree.js` failed once in CI (PR #36, a branch with no game change): "a world reload frees the
  bodies it drops". It passed locally every time.
- The cause: the suite counts every geometry, material and texture made inside a counted kill until it is disposed. A
  drop's icon (`iconTex`: a `SpriteMaterial` and its `CanvasTexture`) is made once per item id and kept in `ICONTEX`
  for every later drop of that item, so it is never disposed, by design. Whether an item drops for the first time inside a
  counted kill depends on the loot rolls. The rolls shift with the real clock: `updateChunks` stops after 8 ms of
  `performance.now()`, so a slower machine generates chunks in a different order and draws a different random stream.
  The XP section's kills check only geometry, so a new icon material slipped through to the reload check.
- Found by giving the suite a jittered `performance.now()` in a scratch copy: 2 of 10 clocks failed, both on exactly a
  `CanvasTexture` and a `SpriteMaterial` from `iconTex < spawnDrop < killMob < hurtMob`, besides the kegs' shared camo.
- The fix is in the test only: `live()` leaves out the materials in `ICONTEX` and their textures, as it already allows
  for the camo texture. The reload check's name now carries its counts, so a future failure says what stayed.
- Tests: 20 passed on the real clock and on 12 jittered clocks, including the 2 that failed. Still seen to fail: on the
  broken build without `entFree` (`out/proto/bm`), 9 checks fail, the reload check among them (geo 739, mat 787, tex 97).

## The mods check counts the repository's own mods (2026-12-09, mods-check-repo)

- The owner's answer to d1209-dcguard-need: `tools/install-mods.sh --check` now fails while `dinglecraft-guard` is
  missing from `~/.claude/mods`, older there than this checkout's, or installed but not loaded by
  `CLAUDE_CODE_PLUGIN_DIRS`, as it does for the owner's mods. Each case is a `MISSING`, `BEHIND` or `OFF` line that
  says what to run. It used to print an info line and pass.
- Without `--check`, a copy just installed still fails when the settings list mods and not this one, with the hint to run
  `~/.claude/mods/enable-everywhere.sh` and restart. A newer copy in the mods folder passes and is left alone.
- So a stretch on a machine without the mod waits until the owner installs it there. The decision's bullet in
  `docs/progress/dcguard-mod.md` is gone, and the install bullet now names only the other machine.
- Tests: `tests/repo/r_mods.js` (28 checks, was 21): every case on in-memory folders and settings, and the script's
  `--check` with nothing installed now lists 5 MISSING lines. Seen to fail: on the old checker the script check fails
  and the new checks crash (`repoOk` missing).

## The mods check reports the repository's own mod and does not fail on it (2026-12-09, mods-report-only)

- The owner answered `d1209-dcguard-need-check` on the Running Decisions page: report only. #30 had made
  `tools/install-mods.sh --check` fail while `dinglecraft-guard` was missing, older than this checkout's or not loaded,
  so a stretch on a machine without it could not start. Now the check still prints the `MISSING`, `BEHIND` or `OFF`
  line saying what to run, adds "Reported only: this repository's own mods do not fail the check", and its exit code
  depends on the owner's mods alone (the new `exitCode(rows)` in `tools/claude/mods_check.mjs`).
- Tests: `tests/repo/r_mods.js` (30 checks, was 28): the report-only line and `exitCode` in memory, and the script's
  `--check` against real folders under `out/` where the owner's four mods are installed and loaded and the repository's
  own is missing: it exits 0 and reports it. Seen to fail: both new checks fail on the old checker. The script check
  writes its fake folders under `out/r_mods/` (`P.outDir`), so `tests/repo/r_gate.js` adds `r_mods` to the suites
  allowed to write there.
- Player-visible: none.

## The pre-push scan judges only what a push adds (2026-12-09, prepush-new-branch)

- The owner's private-terms list (`tools/private_terms.local.txt`, local and gitignored) was missing on this machine,
  so the privacy scans ran on the generic rules only. With the list filled in, `npm run scan` found two machine names
  in `docs/FORK_AUDIT.md` (the workflow table). They are gone from the file now ("The per-machine lanes").
- The pre-push hook then refused every new branch. For a new remote ref it scanned everything reachable from the branch,
  including commits already published, so the old line failed every first push. For a new branch it now passes
  `<local> --not --remotes=<remote>`: the commits no ref of that remote holds yet, which is what its comment always said
  it scanned. A push to a URL rather than a named remote still scans everything. `tools/scan_history.mjs --range`
  accepts several rev-list arguments for this. `npm run scan:history` (whole history) still reports the old line, as
  it should, until the history question below is answered.
- Tests: `tests/repo/r_prepush.js` (6 checks, quick tier): a stub scanner in a throwaway repository records the range
  the real hook passes for an existing branch, a new branch and a deleted ref, and the real scanner takes
  `HEAD --not HEAD` (0 commits). Seen to fail on the old hook and scanner: 2 checks.
- The owner approved this hook change (2026-12-09).
- Player-visible: none.

## A Puppet Purgatory visit gives back what it built (2026-12-09, purgatory-leak)

- Two things were rebuilt on every visit and never disposed. The bomber arena's deco (`hnDeco`) has two canvas-faced
  signs (`hnFaceMat`: a texture and a material each); `hnTr` took the deco out of the scene on enter and exit and
  dropped it. The Felt Dan hanging on the guest hook (`PMS.hang`, three rig materials) was dropped by
  `pmResetTransient`; only the path where he stops showing freed them. Headless, each visit left 5 materials and 2
  textures alive.
- Now `hnTr` frees each deco's own canvas faces (`hnDecoFree`: a material whose map is marked `pown`, and the map);
  the shared deco materials (`hnMat`, `hnBasic`) stay. `pmResetTransient` disposes the hang's materials.
- Tests: `tests/purgatory/p_free.js` (purgatory group, 15 checks) counts every geometry, material and texture made
  across four visits on the stub THREE (chunk meshes left out: how many are loaded depends on the real clock). The
  counts are the same after every visit; the deco's faces and the hang's materials are disposed, the shared materials
  are not. Seen to fail: without the deco free, 4 checks fail (materials 154 to 160, textures 13 to 19); without the
  hang free, 3 fail (materials 155 to 164).
- The soak (`npm run soak -- --launch --rounds 6`, software WebGL): textures flat at 127 to 129. Geometries still rise
  about 14 a round, and the headless visit no longer adds any, so that rise comes from another phase of the round; the
  next step finds which. `chunkEdits` still gains about two entries a round (HANDOFF's next item).

## chrome.sh finds Chrome on Linux and renders in software there (2026-12-09, qa-chrome)

- `tools/qa/chrome.sh` only knew the macOS app path, so on Linux every rig needed `CHROME` set (audit F2), and agents
  needed a wrapper outside the repo to add the software-WebGL flags (CLAUDE.md section 7).
- It now finds the browser: `CHROME`, else the macOS app, Playwright's newest Chromium (`npx playwright install
  chromium`; its headless shell is skipped), then `google-chrome`, `google-chrome-stable`, `chromium` or
  `chromium-browser` on PATH. `chrome.sh --which` prints the pick and the WebGL mode, and starts nothing.
- `DC_GL=soft` adds `--use-angle=swiftshader --enable-unsafe-swiftshader`; `DC_GL=gpu` keeps the GPU flags. The
  default is soft on Linux (headless ANGLE on the GPU fails every Hyperreal shader here) and gpu on macOS. The rigs that
  start Chrome (the bench, the soak, boot_check, ui_qa) go through chrome.sh, so they all get it. Still always muted.
- CLAUDE.md section 7 and `docs/QA.md` say so; the machine notes' wrapper is no longer needed.
- Tests: new `tests/repo/r_chrome.js` (repo group, quick tier, 15 checks): a fake Chrome (a node script that records its
  arguments and answers `/json/version`) and fake Playwright and PATH folders under `out/r_chrome/`. It checks the
  pick order, the default and both modes, refusals, the launch flags and that the rigs use chrome.sh. Seen to fail: on
  the old chrome.sh, 7 checks fail. `tests/repo/r_gate.js` lets it write, under `out/` only.

## A static for repeated top-level names (2026-12-09, r-names)

- The game is one classic script, so a second top-level `function` with a name already in use replaces the first,
  wherever it sits in `src/ORDER.txt`, with no error. The rule in `CLAUDE.md` section 4 (grep first, use a prefix) had
  nothing behind it.
- New `tests/repo/r_names.js` (static, quick tier) joins `src/` in ORDER.txt order, as the build does, and finds every
  function declared at the top level with a small tokenizer that skips strings, templates (nested too), comments and
  regex literals. It fails on a name declared twice, or declared both as a function and with `var`, `let`, `const` or
  `class`, and prints each place. Functions inside the cast loaders' wrappers are local and do not count.
- Today: 2,955 top-level functions across 193 files, no repeats. The suite cross-checks the tokenizer against a plain
  line match (every `function` at the start of a line in a file that starts at the top level is found) and checks that
  the joined source ends at depth 0, so a tokenizer slip shows up as a failure rather than a silent miss.
- Only the first name of a `var a=1,b=2` list is read; a repeated function name, the case that bites, is always read.
- Tests: 22 checks, 16 of them the tokenizer on small inputs. Seen to fail: with `function frame(){}` and
  `var snapshot=1` appended to a source file, the two repeat checks fail and name both places.

## A memory soak: npm run soak (2026-12-09, soak)

- The owner chose long-session memory as the next performance target. The bench's heap column had climbed from 176 MB
  to 1.5 GB across its pages, but that figure was taken without a garbage collection.
- `npm run soak -- --launch` (`tools/bench/soak.mjs`) plays the same seeded round again and again on one page that is
  never reloaded. A round flies 20 chunks out and back, visits the Nether, the Aether and Puppet Purgatory, turns
  Hyperreal tier 0 on and off, spawns and kills 30 mobs, and saves and reloads the world. After each round it forces a
  garbage collection and reads:
  - the JS heap;
  - three.js geometries, textures and programs;
  - scene nodes, entities, chunks and DOM nodes;
  - the size of all 70 top-level `Map`, `Set` and empty-array collections the game declares. These are found in
    `src/`, so new systems are covered without editing the tool.
- After two warm-up rounds, a value that rises in three steps of four is reported as a probable leak. The output is
  `out/bench/<time>/soak.md` and `soak.json`.
- The bench's lock and Chrome launch moved into `tools/bench/heavy.mjs`, which both tools share. The bench itself
  behaves as before.
- First run, 8 rounds (about 45 s a round here):
  - **No JS heap leak.** It is 41.5 MB after a collection, flat from round 3. The bench's climbing figure was
    uncollected garbage from the earlier pages.
  - **three.js geometries rise about 97 a round, and textures about 12** (761 to 1433 geometries over 8 rounds). Objects
    are created and never disposed, which is GPU memory the heap does not show.
  - **Entities rise about 7 a round, and scene nodes with them.**
  - **`chunkEdits` gains about one entry a round.**

  Each is a separate fix, one PR each, starting with finding the phase that leaks.
- Tests: `tests/repo/r_bench.js` gains 15 checks: the collection discovery, the leak rule (a steady rise, a cache that
  fills and stays, up and down, a single jump, the minimum rise, too few rounds), the summary, that the page code
  parses, that every phase runs and Hyperreal goes back to OG, and the tool's wiring (muted, the lock, capped rounds,
  output under `out/`, a forced collection). Seen to fail: without the three-steps-of-four rule, the single-jump check
  fails; with indented declarations allowed, the discovery check fails.

## The soak's leak check runs headless in the gate (2026-12-09, soak-headless)

- The browser soak (`tools/bench/soak.mjs`) found three leaks (mob bodies, Purgatory visits, XP orbs), but only when
  someone ran it. `tests/entities/e_soak.js` (core group, about 20 s) runs the same kinds of rounds on the stub THREE in
  every gate run: 30 mobs of six kinds killed (XP orbs, drops, Guilt Ghosts), a Puppet Purgatory visit, a Nether and an
  Aether round trip, a save and reload, then every drop, orb and ghost aged out as their lifetimes would.
- Every geometry, material and texture made during the rounds is tracked until its `dispose()`, with the three stack
  frames that made it. After two warm-up rounds (what is built once: the shared orb geometry, a Purgatory door tag), the
  live counts and the entity count must be the same after every round, and the scene's nodes stay within 2. A failure
  names what grew, for example `+84 BoxGeometry from spawnXP < killMob < hurtMob`.
- Chunk geometry and chunk meshes are left out: how many chunks are loaded depends on the real clock. The tracker holds
  objects weakly except the live set, so a long run does not keep every chunk's buffers alive (a first draft ran out of
  memory that way).
- Drop icons are left out too: a drop's icon material and texture are cached once per item id (`ICONTEX`), and which
  item first drops in a round depends on loot rolls that shift with the real clock (the flake `e_mobfree` had,
  `docs/progress/mobfree-icon-cache.md`). Passes on the real clock and on 4 jittered `performance.now()` clocks.
- Seen to fail on both leaks it was built after, each put back in a copy of the build: one geometry per XP orb (the
  geometry check fails, naming `spawnXP`), and mob bodies never freed (geometry, material and texture checks fail, naming
  `makeMobMesh`). Clean: 11 passed, three runs in a row.
- Player-visible: none.
- Closes: d1209-soak-headless
  - (d1209-soak-headless) **A headless leak guard in the gate**: after the browser soak's leaks are fixed, a node suite
    runs a few rounds of the same phases and asserts that scene nodes, entities and the stub THREE's live geometry count
    stay flat. Then a leak fails CI instead of waiting for someone to run the soak.

## Performance fixes may go upstream (2026-12-09, upstream-perf)

- The owner lifted the "no PRs to Dan's repository" rule for performance fixes only (2026-12-09, during the solo
  stretch). They want the fork's speed and leak fixes offered to Dan, with nothing of the fork in them. This accepts that a
  PR grants Dan a licence to it (`LICENSE` §6).
- CLAUDE.md section 1, `docs/FORK_PLAN.md` and `HANDOFF.md` say so. The method: a fix merged here is ported clean onto a
  branch `upstream/perf-<slug>` from `upstream/main`, the branch is pushed to the fork, and the PR to Dan's repository
  names that head. There is no fork tooling, label, progress note, private or personal detail, and the text is plain.
- `tools/claude/guard.mjs` lets `gh pr create` name the upstream repository only when `--head` is an
  `upstream/perf-*` branch. `git push upstream` stays refused, and so does any other PR to another repository.
- Tests: `tests/repo/r_guard.js` gains 7 cases (138 checks), run in a throwaway repository under `out/` with both
  remotes, so they run in CI too. Seen to fail: on the old guard the 2 allowed upstream cases fail.

## The owner's Void Mode answers are written down (2026-12-09, void-mode-answers)

- The owner answered the twelve open questions of the Void Mode draft plan on a questions page. `docs/VOID_MODE.md`
  records each answer with its row id, and what the answers change in the plan; `docs/ROADMAP.md` points to it.
- Two answers differ from the recommendation and grow the plan: space is raised to two or three times the 80-block slab,
  for space only (the height becomes a per-dimension value in the dimension table), and everything works aboard a ship
  from the start (the world's other `getBlock` callers become ship-aware in Phase 4).
- Docs only. No code: the file list and the owner's go come first.
- Player-visible: none.

## A worktree and a port pair per session (2026-12-09, worktree)

- Two sessions on one machine need two working trees, two Chromes and two game servers. Until now the second session
  picked a free pair by hand and said which in its report.
- New `tools/worktree.sh`:
  - `add <name> [--from <ref>] [--port <p>]` makes a worktree in `<repo>-wt/<name>` beside the checkout (or
    `$DC_WORKTREES`), on a new branch `<name>` from `origin/main` after a fetch, and hands it a port pair. It copies
    the gitignored local files (`CLAUDE.local.md`, `tools/private_terms.local.txt`) and adds the worktree's ports to its
    `CLAUDE.local.md`, so the session there reads them at its start.
  - `ports [--port <p>]` prints this checkout's pair, Chrome then server (+100). The first ask hands one out; `--port`
    claims a given one (the main checkout here: `--port 9341`, the pair the local notes already name).
  - `list` shows every checkout with its pair; `remove <name>` removes a clean worktree, keeps its branch and frees its pair.
- Pairs come from 9300-9399 (`DC_PORT_RANGE`), skip a port another checkout holds and a pair where either port has a
  listener now, and are recorded in git's common folder (`dc-ports`), which every worktree shares, under a lock. A
  folder deleted by hand frees its pair at the next call.
- Tests: new `tests/repo/r_worktree.js`, 28 checks on a throwaway repository under `out/`. Seen to fail: without the
  held-port refusal, 3 checks fail; with the backticks in the notes line unescaped (the first draft), 2 fail.

## XP orbs no longer leak GPU memory (2026-12-09, xp-orb-leak)

- The soak's last steady rise: three.js geometries climbed about 14 a round even with every drop, orb and ghost aged out
  and the entity count back to 2. Each phase run alone pinned it on the mobs phase (save, Purgatory, Nether and Aether,
  flying and Hyperreal were flat), and a probe that stamps each geometry with its creation stack named `spawnXP`.
- Every XP orb built its own `BoxGeometry` and `MeshLambertMaterial`; `removeEnt` only takes an orb out of the scene,
  so both stayed in three.js's memory: about 15 geometries per 30 kills, for the whole session.
- `spawnXP` (`src/features/p16_xp_enchanting_dungeon.js`) now builds one geometry and one material on the first orb and
  every orb shares them, so a kill allocates nothing for its orbs. Orbs look and behave the same.
- The rest of the soak's rises were not leaks: entities (and the geometries of mob ghosts) wait out their lifetimes (drops
  300 s, orbs 120 s, Guilt Ghosts 60 s) and a world load frees them all.
- Tests: `tests/entities/e_mobfree.js` gains 4 checks (20): 30 kills drop orbs, the orbs share one geometry, no orb
  geometry stays alive, and the shared one is never disposed. Seen to fail: on the old `spawnXP`, 54 orb geometries stay
  alive and 3 checks fail.
- In the browser (mobs phase alone, 6 rounds, after expiry): 237 geometries every round, where it was 249, 264, 279, 294,
  308 before.
- Player-visible: none (a long session holds less GPU memory).

## A CPU bench, to see what needs rebuilding (2026-12-08, bench)

- `npm run bench` (`tools/bench/bench.mjs`) times the game in a muted headless Chrome through the shared driver
  (`tools/qa/lib/cdp.mjs`), on software WebGL, on a seeded world with a fixed 40 ms game clock. Nine scenarios
  (`tools/bench/scenarios.mjs`): idle, flying into new terrain, 40 mobs, midnight with torches, Hyperreal at each
  quality tier, and Puppet Purgatory. Each gets a timed pass (every system `frame()` calls, the renderer, and each
  chunk created, meshed and applied, timed per call) and a sampling-profile pass (CPU time by file and function,
  through a map from the html's lines back to `src/`). Results go to `out/bench/<time>/` as `result.json` (written
  after each scenario) and `summary.md`; `docs/QA.md` has the how-to.
- Software rendering stalls for seconds while it builds a pipeline. A frame over 250 ms that is mostly rendering is
  listed and left out; a slow frame in game code stays in. When most frames stall (Hyperreal tiers 1 to 3 here, 330
  to 520 ms a frame), the scenario is marked renderer-bound: its times are the software rasterizer's, kept whole,
  never compared. Every pass also stops after 60 s of wall time and says how many frames it managed.
- Baselines: the counts of the stable scenarios (draw calls, triangles, chunks, geometries, textures) are the same on
  any machine and live in `tools/bench/baseline.json` (`--bless-counts`); a later run flags a count that moved more
  than 2%. Frame times belong to one machine, so their baseline is local (`out/bench/baseline.local.json`,
  `--save-baseline`), flagged past 15%. The bench takes the `verify.sh` lock: it is one heavy job.
- First findings (OG, CPU, this machine): idle 1.1 ms a frame, night 1.2, Purgatory 1.4, 40 mobs 2.0, flying into new
  terrain 11.7 (p95 16.5). In flight, `updateChunks` is 79% of the frame: one `meshChunk` takes about 5 ms, and
  `faceVisible` and `meshChunk` are 44% of all JavaScript. The chunk mesher is the one clear rebuild candidate; the rest
  of the game's own code is cheap next to three.js's per-object work. Hyperreal's cost is the GPU's, which this machine
  cannot measure.
- Tests: `tests/repo/r_bench.js` (36 checks: the statistics, the line map, the profile attribution on a made-up
  profile, the comparisons, the renderer-bound rule, the scenarios' syntax, the baseline covering exactly the stable
  scenarios, and the bench using the shared driver, the lock and the OG restore). Seen to fail: with the renderer-bound
  rule taken out, two fail; with no baseline, one fails.

## main moves to 6.10, Void Fork 0.1 (2026-12-08, bump-6.10)

- `npm run bump -- 6.10 "Void Fork 0.1" --label "Void Fork 0.1"`: `GAME_VERSION` 6.10, `RELEASE_LABEL` and the title
  screen and win screen say Void Fork 0.1, `package.json` 6.10.0, and `PATCH_LOG` gains a 6.10 entry (its title is
  the label, the owner's call) whose notes stay `TODO` until a release writes them.
- Why now: the chunk mesher change is the first that alters the build's output, and 6.9 is shipped and frozen; the
  owner's version rule (`docs/FORK_PLAN.md`) has the first such PR move `main` to 6.10. 6.10 is not in
  `tests/fixtures/shipped.json`, so later output changes build freely, and `dist/dinglecraft_v6.9.html` is untouched.
- Tests: no new suite. `tests/repo/r_build.js` checks that every version site agrees; the quick tier and the scan pass.

## CI runs once per change, not twice (2026-12-08, ci-once-per-pr)

- `ci.yml` ran on every push and on every pull request, so each PR's branch ran the whole set twice. It now runs on pull
  requests and on pushes to `main` only (owner, 2026-12-08). A branch push with no PR runs nothing; `tools/verify.sh` is
  the check before a push.
- Tests: `tests/repo/r_ci_changes.js` checks the triggers. Seen to fail with branch pushes allowed back in.
- Closes: d1208-ci-push-main-only
  - (d1208-ci-push-main-only) **Run CI once per PR, not twice.** `ci.yml` runs on every push and on every pull request, so
    each PR's branch runs the whole set twice (20 checks). Running on push to `main` only, plus pull requests, halves it.

## CI skips the game for docs-only changes (2026-12-08, ci-skip-docs)

- A change of docs only (Markdown anywhere, everything under `docs/`) now runs the `repo` group and the secrets scan,
  and skips the seven other gate groups and the brain self-test (owner, 2026-12-08). Only the `repo` group and the scan
  read docs. A first CI job asks `tools/ci_changes.mjs`; a new branch, a force push or a git error runs everything.
- Tests: `tests/repo/r_ci_changes.js` (the rule, the CLI on this checkout's own history, read only, and the workflow's
  wiring). Seen to fail: with every change called docs only, the mixed case fails; with the game jobs skipped on a
  missing answer, the wiring case fails.

## No model names in commit messages, by hook (2026-12-08, commit-msg-hook)

- `tools/hooks/commit-msg` refuses a message with a `Co-Authored-By` line for Claude or Anthropic, or Claude followed by a
  model family's name (CLAUDE.md section 1). A `Claude-Session` line passes. The same check as Void Reclaimer's
  `ship.sh`, moved to the commit itself so it holds whatever tool makes the commit.
- Why now: an agent harness suggests a `Co-Authored-By` line that names the model, and nine of the fork's first
  commits (the audit through the progress fold) carried it. With the owner's yes, `main`'s history was rewritten
  without those lines and the owner force-pushed it; a clone made before then needs a reset to the new `main`. The
  two PRs in flight were closed and redone without it (#8 and #9, then #10 and #11, became #12 and #13).
- Tests: `tests/repo/r_hooks.js` (messages fed on stdin, nothing written; the hook is executable and `npm run hooks`
  points git at it). Seen to fail: with Claude taken out of the trailer rule, its case fails; with the family rule taken
  out, six fail.

## HANDOFF catches up (2026-12-08, handoff-refresh)

- `HANDOFF.md` lists what has landed and what is next. The choices made alone moved to the Running Decisions page, so the
  file no longer keeps its own copy. It also records how to fix two PRs that collide in `tests/gate.json`.

## The chunk mesher reads a padded copy of the chunk, same output (2026-12-08, mesher-fast)

- The bench (`npm run bench`) ranked the chunk mesher first: flying into new terrain spent 79% of each frame in
  `updateChunks`, and `faceVisible` and `meshChunk` were 44% of all JavaScript. Every face neighbour, and three more
  blocks per vertex for corner shading, went through the `gb` closure, `getBlock` past the chunk's edge, and a `DEFS`
  object per block.
- `meshChunk` now copies the chunk and a one-block border of its eight neighbours into one padded array (bedrock below
  the world, air above it and where no chunk is loaded, exactly as `gb` returns) and reads the opaque, cull-same and
  water flags from typed arrays filled from `DEFS` at each call. The special mesh branches (beds, creativity, pipes,
  rails, ramps, doors, wall torches, crosses) are untouched and still get `gb`; plain cubes skip their checks.
- Same output, number for number, and faster: in the bench (`walk`, software WebGL) one `meshChunk` takes 1.3 ms
  instead of 5.0, `updateChunks` averages 2.6 ms a frame instead of 7.2, and the frame's p95 is 12.8 ms instead of
  16.5. The median frame fell from 11.7 ms to 1.4 because meshing now keeps up and most frames have none to do. Each new
  chunk is still meshed about three times (392 meshes for 136 chunks): the next change.
- Tests: `tests/world/w_mesh.js` (core group, quick tier) pins the mesh of 81 chunks to hashes recorded from the mesher
  before this change: eight 3x3 patches of fresh seed-1337 terrain (centres with every neighbour, edges and corners
  without) and one patch whose centre holds every block id twice, so every branch meets every neighbour kind.
  `--print` prints the golden and writes nothing. Seen to fail: with one face's shade nudged from 0.55 to 0.56, both
  parity checks fail.

## Chunks are meshed once their neighbours exist (2026-12-08, mesher-ring)

- After the mesher speedup (mesher-fast) the bench still showed each new chunk meshed about three times: `updateChunks`
  meshed a chunk the moment it existed, and `createChunk` marked it dirty again as each neighbour arrived, because its
  edge faces and corner shading read those neighbours.
- `updateChunks` now creates a chunk's eight surrounding chunks before it meshes it. Block data is therefore generated
  one ring beyond the render distance (361 chunks at render distance 8 instead of 289), and that ring has blocks but no
  mesh until the player comes closer. Every mesh is final the first time. `createChunk` still marks its four neighbours
  dirty, so a chunk whose neighbour was evicted and comes back is remeshed. Eight rather than four: corner shading on a
  chunk's corner column reads the diagonal chunk, and the ring is square either way, so eight costs no extra chunks
  (Running Decisions row `d1208-da-mesh-eight`).
- The bench (`walk`, software WebGL, against `main` after mesher-fast): `meshChunk` runs 136 times for 136 chunks
  instead of 392, `updateChunks` averages 1.1 ms a frame instead of 2.6, and the frame's mean is 2.5 ms instead of 4.5
  (p95 11.1 instead of 12.8, worst 13.3 instead of 56.8). Creating chunks costs a little more (152 instead of 136, for
  the ring). Idle draws 9.8% fewer triangles: edge chunks no longer build walls facing the empty space beyond the render
  distance, faces that point away from the player anyway. `tools/bench/baseline.json` is re-blessed (chunks 289 to
  361).
- Tests: `tests/world/w_mesh.js` gains the frame loop, on a clock of 2 ms per `performance.now` call so every frame
  gets the same budget. Flying into fresh land at render distance 8 meshes each of the 289 chunks about once (at most
  5% more: world generation places structures with `setBlock` after a chunk exists, which remeshes it), and the ring
  beyond holds blocks and no mesh. Walking four chunks meshes the 68 new chunks about once each. At render distances 2,
  3, 5 and 8 every chunk inside is meshed, matches its blocks as they are now, and has all eight neighbours. A neighbour
  that comes back after an eviction still remeshes the chunk beside it. Seen to fail: with the old `updateChunks`, 7 of
  the 18 checks fail (2.80 meshes a chunk flying in, 3.00 walking, edge chunks meshed without their neighbours); the
  late-neighbour check guards `createChunk`'s `markDirty` and passes on both.
- The four og_trace goldens are re-blessed with that reason: chunks load in a different order and faster, so each
  digest holds more meshed chunks (289 at frame 40 instead of 251), and the entities that spawn on loaded land differ.
- The Purgatory speed-run pilot (`tests/pilot/route.js`, the hotplate leg) depended on luck. A Burner Coil that missed
  the 2 m pickup magnet and came to rest in the mined Burner's pit, inside the Cook's cleaver arc, was never collected:
  every 1.5 s collect attempt ended before the pilot got back between his swings (1.8 s apart). The new loading order
  shifted the random sequence onto that throw. A resting coil now gets a 5 s walk, so the pilot replans after a
  knockback. On `main` the magnet takes the coil first, and that path is unchanged.
- `docs/LANDMINES.md` notes the ring: code that counts loaded chunks sees `(2RD+3)²`.

## PR notes fold into PROGRESS.md (2026-12-08, progress-fold)

- Each PR now adds `docs/progress/<slug>.md` instead of editing a shared file, so notes never conflict;
  `tools/progress_fold.mjs` folds them into `PROGRESS.md` (entries newest first, ideas and pending decisions into the
  two lists at the top) and deletes them. `- Closes: ID` moves a built idea out of the list into its entry, word for
  word. The fold is all or nothing; `--check` reads notes as the fold will, so a bad note stops its own PR.
- A small port of Void Reclaimer's fold: the core only (no archive, caps or page answers yet).
- Tests: `tests/repo/r_progress.js` (the fold as pure functions, every refusal, and every note waiting here folding
  cleanly). Seen to fail: with the Closes move taken out, its four cases fail; with the `###` check taken out, that
  refusal fails.

## A pre-push check chosen by what changed (2026-12-08, verify)

- `tools/verify.sh` runs before a push: the quick tier, the secrets scan and the branch's progress notes (about 40 s).
  `--groups` adds the gate groups the changed files reach (an update's files reach its own group; shared code, the
  page, the assets, the build and the test library reach them all), and `all` runs the whole gate once. `--plan` prints
  the checks and runs nothing. One run at a time on the machine: the lock lives in git's common folder, so every
  worktree shares it.
- A port of Void Reclaimer's `verify.sh`, cut down because CI on Actions is the merge gate here and heavy suites run
  there. No `verified.sh`: nothing would ask it (logged on the Running Decisions page).
- `CLAUDE.md` step 5 points at it.
- Tests: `tests/repo/r_verify.js` (the `--plan` mode with `VERIFY_FILES` standing in for the diff: the checks, the groups
  each kind of file reaches, every gate group reachable, the modes, a bad argument). Seen to fail: with purgatory files
  mapped to the wrong group, four cases fail.

## The fork's workflow, so far (2026-12-08, fork-workflow-start)

- The fork audit and the plan (`docs/FORK_AUDIT.md`, `docs/FORK_PLAN.md`): the owner's decisions behind every rule.
- One merged rule set in `CLAUDE.md`, kept small by `tests/repo/r_context.js`; `HANDOFF.md` for the current state.
- The whole-repo scans follow git's ignore rules (`tests/lib/repo_files.js`), so a tool's ignored notes are not repo
  content.
- PRs merge once every CI check is green (owner, 2026-12-08).
- Choices made alone are rows on the DINGLECRAFT Running Decisions page.
