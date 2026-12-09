# CLAUDE.md: working on this fork of DINGLECRAFT

You are working on a fork of **DINGLECRAFT**, an original fan-made Minecraft-style voxel sandbox by Dan Dingle that
ships as **one HTML file** (three.js r128, no framework, no game dependencies). The fork diverges freely from Dan's
repository and adds features directly into the game. These rules merge Dan's engineering discipline with the owner's
agent workflow (from the owner's other project, Void Reclaimer). Where they disagreed, the owner decided; the decisions
and their dates are in `docs/FORK_PLAN.md`, and the reasoning is in `docs/FORK_AUDIT.md`.

**New session?** Read this file fully, then `HANDOFF.md` once it exists (the current state: what is next, what waits on
the owner). Then read the doc for the area you are working in (section 11). The game is silly; the engineering is not.
Keep it original: no real characters, brands or trademarks in names, art or text (`tests/repo/r_ipscan.js` enforces the
list).

---

## 0. Hard rules (never break these)

These are Dan's, kept as he wrote them (rule 4 adapted to the fork's version scheme, section 1). A hook
(`tools/claude/guard.mjs`, wired in `.claude/settings.json`) refuses their plain breaks before a tool runs; it is a net
under the rules, not a replacement for them.

1. **Testing is always muted.** The owner may be at the machine. In any browser: your own headless Chrome with
   `--mute-audio`, `vx_vox_settings` merged with `{snd:0,mus:0,tp:'og'}` before the page runs (merge, never wipe), and
   `soundOn=false; if(AC)AC.suspend()` after every load. Never turn sound on. Verify audio offline only. Put `tp:'og'`
   back when done. Details: `docs/QA.md`.
2. **Secrets.** Never read, print, copy, create or commit a `.env` file or any key. Secret scans report `path:line` and
   a rule name, never a value. `brain/data/` never goes in git.
3. **No paid API calls.** Never run `tools/art/fal.mjs` or any art driver, and never start the brain in real mode, with
   any key, real or fake. The brain self-test (`npm run test:brain`) is free and fine.
4. **Shipped versions are frozen.** If `GAME_VERSION` is in `tests/fixtures/shipped.json`, the build must reproduce it
   byte for byte. Never overwrite a `dist/` html the owner may be playing; never modify a shipped html anywhere.
   "Release 1.0" is a public LABEL (`RELEASE_LABEL`), not a game version: Release 1.0 is game versions 6.4 to 6.9. Never
   set `GAME_VERSION` or `package.json` to a label; `GAME_VERSION` only goes up (`CONTRIBUTING.md`, "Versions and
   release labels"). Who bumps, and when: section 1.
5. **The core quartet is frozen.** Never edit `tests/core/{stubs,test,smoke,botsmoke}.js`. New behaviour, new suites.
   (One owner-made exception upstream: 6.8 removed `smoke.js`'s Watcher check; `r_gate.js` pins the new bytes.)
6. **Never print big generated text**: `build/hrassets.js`, `build/*.gen.js`, `dist/*.html`, `DINGLECRAFT.html`,
   `assets/packed/**`, the og_trace goldens, and the two giant source lines (`src/features/p30_weapon_models_icons.js`
   line 9, 185 KB; `p29_tool_models.js` line 6, 29 KB). Search with `tools/grep-safe.sh <pattern> [paths]`, which skips
   build output, generated asset scripts and `.env` files, and cut long lines (`| cut -c1-300`), rather than a raw
   recursive grep over the repo.
7. **Public-repo hygiene.** No absolute paths, usernames, machine names, private folder or company names, or email
   addresses in any repo file, and no local timezone in commit metadata: commit with `TZ=UTC0` (the pre-commit hook in
   `tools/hooks/`, installed with `npm run hooks`, refuses anything else). Code that needs a path computes it from its
   own location or reads an environment variable. The owner's private words live in the untracked
   `tools/private_terms.local.txt`, never in a tracked file; `npm run scan` and `npm run scan:history` check against it.
   Machine notes (ports, the Chrome path, the private mirror's address, worktree folders) go in the gitignored local
   file, never here, in an issue or in a PR.

## 1. The owner's standing rules (2026-12-08)

- **The licence is not open source** (`LICENSE`). The GitHub fork is the canonical home. No builds handed to anyone, no
  hosted playable copy, no other public mirror. The owner keeps a private mirror on their own forge (owner's call,
  2026-12-08): its address lives only in the local file. **No PRs or pushes to Dan's repository** (`upstream` is for
  reading): a PR there grants Dan a licence to the work (`LICENSE` §6), and the owner chose to diverge. **The one
  exception is performance fixes** (owner, 2026-12-09), once merged here. Each is a clean port: a branch
  `upstream/perf-<slug>` from `upstream/main`, pushed to the fork, with a PR to Dan's repository naming that head. It
  carries none of the fork: no tooling, label, notes, private or personal details, plain text.
- **Diverge freely.** The core, these rules and the og_trace goldens may change when a change is deliberate. A re-bless
  states its reason. Merging Dan's later changes is optional and case by case.
- **Small pull requests.** One change per PR, a few files, reviewable in minutes, branched from the latest `main`, never
  stacked unless a change needs one that has not landed. Never push to `main`. Never let a branch collect unrelated
  work.
- **CI on GitHub Actions gates every merge** (`.github/workflows/ci.yml`: one job per gate group, the brain self-test
  and the secrets scan). A PR merges on green CI only, and **once every check is green it merges without asking**
  (owner, 2026-12-08): a merge commit, then the branch is deleted. A red check is fixed in the same PR, never merged. A red `main` is the next thing fixed. A flaky test gets a root-cause
  fix, never a re-run or a skip.
- **Versions.** `main` sits on one dev version (`6.10`, label `Void Fork 0.1`), which is not in `shipped.json`. Until
  the bump PR lands, `main` is still the shipped 6.9, and any change to the build output fails the frozen check.
  **Feature PRs never bump.** Only the orchestrator bumps (`npm run bump`), at a fork release; fork releases are for the
  owner's own play. The fork never writes `DINGLECRAFT.html` or tags a public release.
- **The orchestrator owns the hot spots:** the version and `PATCH_LOG`, the ID ledger and its ranges, `src/ORDER.txt`'s
  update blocks, `scripts/guards.json`, `html/dom/help.html`, releases and the progress fold. A worker that needs one of
  these says so in its PR, and the orchestrator lands it.
- **Coordination** goes through GitHub issues, labels and PR comments on the fork. Nothing important lives only in one
  session's context. The fork is public: rule 7 applies to every issue and comment.
- **New features:** ask the open design questions, then give a file list, then wait for a go. Three questions or fewer
  go through AskUserQuestion, with the recommended option first and one line on why. **More than three go on a decisions
  page** (checkbox options, recommended first, a notes box). Bug fixes and root-cause fixes of flaky tests go straight
  to a PR.
- **Decide and log.** Three kinds of open choice are not questions: tools, tests and debug aids; wording, hints and
  screen layout; implementation details with no effect a player sees or a save keeps. Decide them alone, with a one-line
  reason, as a row on the DINGLECRAFT **Running Decisions** page (boxes Keep and Undo it; a row left untouched is kept;
  an Undo is built as the next thing). **Always questions:** numbers and balance, gameplay rules, saved data, new names,
  story text and art.
- **Unattended stretches** ("x hours without interrupting"): take the safest reversible default for every open choice,
  log it as above and under "Decisions pending (for the owner)", keep going, and do not interrupt. Raise the list when
  the stretch ends, with one report carrying the open rows, ideas added and ideas pruned.
- **Speak up (applies to every session and every agent).** We build this together. Whenever you see a debug tool, test
  rig, design idea or workflow fix worth having, say so briefly, with why it helps. Do not build a new idea without the
  owner's yes. In an unattended stretch, put it under "Ideas for the owner" instead. Whoever spawns an agent passes this
  rule on, and an agent reports its ideas back in its result.
- **One heavy job per machine.** `npm test`, `npm run gate`, a browser QA run and the owner's other projects' CI each
  count as one. Run long jobs in the background. Never start a second while one runs; the owner says when theirs is
  done.
- **Agents:** the reviewer agent (`.claude/agents/reviewer.md`, once it exists) only for risky diffs: saves and
  persistence, byte pinning and OG parity, texture-pack guards, the ID ledger. Other agents only when they save real
  time. A worker starts cold: its brief names the docs to read.
- **Commits:** small and logical, with Dan's prefixes (`feat:`, `fix:`, `test:`, `build:`, `tools:`, `docs:`,
  `release:`) and a scope when useful (`feat(blocks): ...`). Say what changed and why. `TZ=UTC0`, the GitHub noreply
  identity. **No model names in commits, PRs or code.**
- **Never work around a guard.** If the build, a guard, the frozen check, the quartet or a hook gets in the way, fix the
  cause, or propose changing the tool in its own PR and wait for the owner's yes. If a permission or classifier blocks a
  command, say so and stop.

## 2. The workflow, per change

1. **Recon before editing.** Grep (safely) for the exact lines you will change and read them (`sed -n 'A,Bp' file`).
   Never assume a signature, a variable name or what a branch does. Read `docs/LANDMINES.md` for the area.
2. **Edit `src/` directly** (section 3). Core integrations are normal edits at the call site. New systems go in their
   own file, listed in `src/ORDER.txt`.
3. **Exports.** Everything testable goes into `__vox`: new code pushes it onto `VOX_EX` beside itself (the export list),
   older code has the core line in `src/boot/export_boot.js` or the update's export object (`TPEX`, `PGEX`, `CREX`, `MGEX`).
4. **Tests.** Statics and smokes for every feature, registered in `tests/gate.json` (section 6). **Every new test is
   seen to fail** while the feature is broken: break it on purpose, run the test, put it back
   (`tools/fault.mjs` does all three).
5. **Iterate** with `npm run test:quick` (about 30 s) and the one suite you are changing. Repeat a changed smoke 3
   times. Flakes are real and almost always rig bugs (`docs/TESTING.md`, the field manual). The full run is CI's job,
   not this machine's. A red test stops the line. Before a push, `tools/verify.sh` (the quick tier, the scan and the
   branch's progress notes, about 40 s; `--plan` shows what it would run, `--groups` adds the gate groups touched).
6. **HTML.** UI markup and CSS in `html/`. A new key or mouse action adds a row in the Controls screen
   (`html/dom/help.html`, controls only, no feature blurbs).
7. **Look at it**, muted, in a real browser, in OG and Hyperreal, if it is visual (section 7).
8. **PR.** Add a progress note, `docs/progress/<slug>.md` (its `README.md` has the shape; check it with
   `node tools/progress_fold.mjs --check <note>`), push the branch, open the PR, let CI run. A player-visible change
   adds its patch-note lines as a fragment, `docs/patch-notes/<slug>.md` (its `README.md` has the shape), never in
   `PATCH_LOG`; the orchestrator folds the fragments into `PATCH_LOG` at a release (`node scripts/patch_fold.mjs`), and folds
   the progress notes.

## 3. Editing discipline

Every edit names exact, unique text and changes nothing if it is not found exactly once. The Edit tool already works
this way: use it for single edits. For a batch that must land all or nothing (many anchors, several files), use a
scratch script, never left in the repo:

```js
const fs = require('fs'); const f = 'src/entities/p05d_mobs.js'; let s = fs.readFileSync(f, 'utf8');
function rep(a, b) { const n = s.split(a).length - 1; if (n !== 1) throw new Error('anchor found ' + n + 'x: ' + a.slice(0, 70)); s = s.replace(a, () => b); }
rep(`...exact unique old text...`, `...new text...`);
fs.writeFileSync(f, s);                          // reached only if every rep() succeeded
```

- **The uniqueness check is sacred.** If it fires, nothing was written: fix the anchor and rerun the whole batch. Never
  fuzzy-match. Use `() => b` so `$` in the new text is not a replacement pattern.
- **Anchors that look unique often are not**: `if(mt==='alien'){` exists three times. After inserting, grep the new text
  and read the lines around it.
- **Unicode:** most strings use `◆`-style escapes, some contain real characters (em dashes). If an anchor will not
  match, inspect the bytes. In Python never put surrogate-pair escapes in source (use the real character or
  `\U0001F3B0`).
- Never re-indent, reformat or "tidy" code you are not changing; never touch the marker lines or the blank lines between
  files. `npm run build` runs `node --check` on everything: run it after every edit batch.
- **Write text the shell cannot run.** A commit message, PR body or issue comment goes through a file or a quoted
  heredoc (`<<'EOF'`), never inside double quotes: a backtick there runs as a command.

## 4. Architecture in one screen

Full map: `docs/ARCHITECTURE.md` (PART-to-file table, systems index, how each update hooks in, ID ledger, persistence).

```
src/            the game, about 190 files, joined in src/ORDER.txt order (the only source of order)
  core/ world/ entities/ ui/ features/   PARTs 1-52 (the original sandbox, every update's core hooks folded in)
  ai_players/   PART 53      texpacks/ PART 54 (+ models/, loaders/)      purgatory/ PART 55
  creativity/   PART 56      malgorath/ PART 57 (+ hr/: the PART 57 HR block)     boot/export_boot.js
html/           head.html in 18 pieces (html/ORDER.txt) + tail.html; css/ per system, dom/ by region
assets/         logo.png, title/ (menu panorama), vendor/ (three.js r128, inlined), packed/{hr,mg}/ (429 WebP + sidecars +
                manifests), pack-inputs/
scripts/        build.mjs serve.mjs bump.mjs release.mjs gate.mjs changelog.mjs guards.json lib/
tests/          core/ (frozen quartet) lib/ (boot chain, paths.js) texpacks/ purgatory/ pilot/ creativity/ malgorath/
                ui/ repo/ fixtures/ gate.json
tools/          art/ (packers, fal client: PAID) assets/ (unpack, repack) qa/ (muted browser rigs) hooks/ (git hooks)
                scan_secrets.mjs scan_history.mjs grep-safe.sh lib/private_terms.cjs
brain/          the AI players' local server (bring your own key)
docs/           ARCHITECTURE BUILD TESTING QA ASSETS BRAIN RELEASING PARITY ROADMAP LEGACY LANDMINES FORK_AUDIT FORK_PLAN
build/ dist/ out/   gitignored outputs
```

- **One classic script.** `'use strict'` at the top of `core/p01a_prologue.js` covers all; ~3,800 shared top-level
  names. **A second `function` with an existing name silently replaces the first** (no error): grep every new top-level
  name first and use your system's prefix (`tests/repo/r_names.js` fails on a repeat). Function declarations hoist
  across files. Never split into separate script tags.
- **Load order ≠ PART order**: core 1-52, 53, then updates newest first (57, 56, 55, 54), the PART 57 HR block, the cast
  loaders, the export branch. Names from later-loading (older) updates are runtime-only and `typeof`-guarded. New
  updates go immediately before `malgorath/m0_contract.js` in `src/ORDER.txt`, with a section guard in
  `scripts/guards.json` (both orchestrator-owned).
- **Constants:** `CH=16`, `WH=80` (nothing above y≈76 works: `setBlock` silently no-ops), `SEA=30`. Blocks are a
  `Uint8Array` today (ids < 256; widening to 16-bit is planned).
- **Conventions the engine forces:** forward is `(-sin(yaw), -cos(yaw))`; **positive pitch looks up**; mob faces are on
  the +z box face (material index 4); `def()` fields are `tiles`/`toolClass`.
- **Frame:** `frame(t)` in `core/p07h_boot_loop.js` runs one long gated line of per-system ticks, whose order is
  load-bearing; a new one registers with `frameTickAdd(name, fn, order)` (the tick list at the line's end). **UI
  panels** follow the store pattern (overlay div, `xOpen`, `openX/closeX/renderX`, `modalOpen()`, the Esc chain,
  top-level button wiring). **Seven functions are rewrapped** by later code (`playS` a dozen times, `musicTick`,
  `damagePlayer`, `hurtMob`, `cutCam`, `updateSky`, two door functions): calling the bare name gets the chain.
- **Updates talk to the core through registries** (`PREG`, `CRREG`, `MGREG`, `tpRegister`, `HR.MODELS`) and keep state
  in one saved object each (`MP`, `save.cr`, `save.mg`), written only when it differs from the default. New systems
  follow the same rule.

**ID ledger** (`docs/ARCHITECTURE.md` §7): grep before allocating, and ask the orchestrator for the id. Free at 6.9
(measured from `DEFS`): block ids 217, 218, 219, 248, 249 (212 stays undefined on purpose); item ids 309, 339, then
366+. Purgatory ids are assigned only in `purgatory/p0_contract.js`, creativity's only in `c0_contract.js`, Malgorath's
only in `m0_contract.js`.

**Persistence triple:** player fields need a default in `newPlayer`, a line in `snapshot()` and a restore with a default
in `applySave`; world state also needs a reset in `resetWorld`. Stacks keep `ench`/`dur` through every copy. **Old saves
must always load**, including worlds from Dan's 6.9.

## 5. The build and its guards

`docs/BUILD.md` has the contract. `dist/dinglecraft_v<VER>.html` = `build/head.html + game.js + hrassets.js +
tail.html`, built by `npm run build` (about 1 s), by plain concatenation. The split is byte-exact: head ends with
`<script>\n`, game.js and hrassets.js end with `\n`, tail begins with `</script>`. The build fails on: an orphan,
missing or duplicate ORDER entry; a bad marker line; `\r`, `</script` or `<!--` in JS; a section over its guard;
mismatched version strings; an asset hash mismatch; a syntax error; an html over 45,000,000 bytes (2,476,912 bytes of
headroom at 6.9, so new art is blocked until lazy textures, ROADMAP step 3). Under `--strict` (the gate, CI) a shipped
version that changed bytes fails.

## 6. Testing

`docs/TESTING.md` has everything, including the rig field manual. Essentials:

- Suites are plain node scripts: one process, one boot (`tests/lib/{hr,pg,c,mg}_boot.js`), `ok(name,cond)`, last line
  `N passed, M failed`, exit 1 on failure, skips as `(k skipped: reason)`.
- Paths only from `tests/lib/paths.js` (`BUILD`, `SRC`, `FIX`, `OUT`, `readSrc`). Never read outside the repo; write
  only under `out/`.
- Smokes: `stepper(base)` with strictly increasing timestamps (40-60 ms gaps; base >= 700000 for Malgorath), ~160
  warm-up frames, settle >= 25 frames after any teleport, purge hostiles before damage-sensitive phases, assert item
  totals not entity counts, never cache `V.P`, `boot.detClock(V)` for long timing-sensitive runs, seed `Math.random`.
- A new suite needs an entry in `tests/gate.json` and, with no legacy count, a line in its `added` table giving the
  reason (`tests/repo/r_gate.js` checks both).
- Commands: `npm run test:quick` (about 30 s), one suite: `npm run build && node tests/<group>/<suite>.js`, one group:
  `node scripts/gate.mjs --once --group <g>`. `npm test` takes about 15 minutes here and `npm run gate` longer: leave
  them to CI, or run one in the background when the owner asks.
- og_trace compares the OG game with golden recordings; re-bless (`--bless <file> --reason "..."`) only for a deliberate
  OG change, in that change's own PR.

**Debugging protocol:** instrument, do not theorise past two guesses. Insert a temporary probe
(`if(typeof __xProbe!=='undefined')__xProbe({...});`), define `global.__xProbe` in the test, read the truth, then strip
every probe (grep `Probe` and `/*DBG*/`) before committing.

## 7. Browser QA

Your own Chrome on your own port (`tools/qa/chrome.sh <port> [profile]`, prints the PID to kill; `tools/worktree.sh
ports` names this checkout's pair, `add <name>` makes a worktree with its own), your own server on
port+100 (`node scripts/serve.mjs --port <p>`, which sends no-store), the shared driver `tools/qa/lib/cdp.mjs` (mutes on
every document, freezes rAF so `frameStep` does not stack loops, points the brain at a dead port). Quick check: `node
tools/qa/boot_check.mjs --launch --port <p>` (starts and stops its own Chrome and server). **Agents use software WebGL**
(SwiftShader): `chrome.sh` finds Chrome (or `CHROME`) and renders in software by default on Linux (`DC_GL=soft`;
`DC_GL=gpu` for the GPU). Identical pictures on
any machine, and the owner's GPU stays free. Hyperreal on the real GPU is the owner's look,
in a window. Verify WebGL2 first; built-in editor browser panes have none. Review frames as 5×6 contact sheets, not one
image at a time. Put `tp:'og'` back at the end.

## 8. Landmines (the top of `docs/LANDMINES.md`)

- `doUse` branch order: anything below the eat branch loses food to hunger.
- `explode(...,byMob)` must be `true` from mob sources or `mobGriefing` breaks.
- `storage.get` can reject on a missing key (the test stub does): always try/catch.
- Texture packs: every hook guarded, OG branch untouched character for character; never null `scene.fog`/`background`;
  light-count/shadow/tone-mapping changes only in enable/disable/setQuality; no THREE constructors, `Math.random`,
  `Date.now`, `performance.now` or `fetch` at update top level or on an OG per-frame path; exports in `TPEX`, never
  `TPX`.
- Purgatory: mobs never saved; all state in `MP`; timers on `MP.clock`.
- Creativity: works are 1/1, data is the item id, never a per-stack field, never duplicate a work in a rig.
- Malgorath: his entities route to `mgMobMesh`/`mgBrain`/`mgPreHurt` (always -1); spawn only via `mgSpawnBoss`; damage
  needs an attacker (`V.mgHitAs`); M1 owns every block write in the Bite; `BufferAttribute`, never
  `Float32BufferAttribute`, for geometry rewritten in place.
- Some update statics count exact lines an update added to core files: insert beside such lines rather than rewriting
  them, and run that update's statics.
- Nobody can hear the game's audio: verify offline (`c2_audio`, `m2_audio`, the parity rigs).

## 9. Voice

Patch notes (`PATCH_LOG` in `src/ui/p28_patch_notes.js`; `npm run changelog` turns them into `CHANGELOG.md`; the in-game
screen is retired) keep Dan's voice: per feature, confident, playful, a little absurd, honest (owner, 2026-12-08). The
game loves absurd features (a casino, a microtransaction-store parody, walking Nuke Kegs, a 16-metre demon in a 16 px
world, Puppet Purgatory). Lines are single-quoted JS strings rendered as HTML: no raw `'`, `<` or `>` (use `’`,
`&#x27;`, `&lt;`, `&gt;`). The game is satire-friendly (the store sells "Remove Ads"; there are no ads); commits, docs,
code and issues stay plain and straight-faced. There are no announcements: fork builds are never handed out.

## 10. Where text goes

Keep a session's start light and lose nothing. This file: rules, the owner's standing rules and the map, under 27,000
characters (`tests/repo/r_context.js`). `HANDOFF.md`: the current state only, under 8,000. Reference in `docs/`. How-to
in a skill under `.claude/skills/`. Machine facts in the gitignored local file. A move takes every fact; only true
duplicates go.

## 11. Where to look

| for | read |
|---|---|
| the owner's decisions, and why | `docs/FORK_PLAN.md`, `docs/FORK_AUDIT.md` |
| how a system works, where it lives | `docs/ARCHITECTURE.md` |
| what bit people before | `docs/LANDMINES.md` |
| build, guards, order files | `docs/BUILD.md` |
| suites, gate, writing tests, flakes | `docs/TESTING.md` |
| browser checks | `docs/QA.md` |
| every debug tool, in one list | `docs/DEBUG_TOOLS.md` |
| art and repacking | `docs/ASSETS.md` |
| the AI brain | `docs/BRAIN.md`, `brain/README.md` |
| version bumps and releases | `docs/RELEASING.md` |
| where a pre-repository file went | `docs/LEGACY.md` |
| what is planned | `docs/ROADMAP.md` |
