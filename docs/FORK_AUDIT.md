# Fork audit

First audit: 2026-12-08, on `main` at 24bb466 (the same commit as `upstream/main`: 0 ahead, 0 behind). Read-only: nothing
in the game, the tests or the tools was changed. Owner's decisions on these findings go in `docs/FORK_PLAN.md`.

## Context (reuse on the next audit)

- **Machine:** 16 threads, 31 GB RAM, Arch-based Linux. Node 22.23.5, which matches `.nvmrc` (22). No version manager is
  installed, and none is needed.
- **Fork:** `origin` is the GitHub fork. `upstream` (Dan's repository) was added in this audit. Upstream was last pushed on
  2026-10-09 and has 18 forks. Two outside PRs are open or closed there, and none is merged.
- **Git:** 9 commits, all on 2026-10-09, in a 59.8 MiB pack. The playable `DINGLECRAFT.html` (42.5 MB) is tracked at the
  root. The history is too short to mine for conflict counts, so the hot-spot findings below reason from the structure,
  plus one real example: the 6.9 "Replays" commit (5c4fa03) touched 36 files to add one feature file.
- **Hooks:** they were not installed. This audit ran `npm run hooks`, so `core.hooksPath` is now `tools/hooks`.
  `tools/private_terms.local.txt` does not exist yet: that is the owner's to fill.
- **CI:** none has ever run on the fork (GitHub keeps Actions off on a fork until they are enabled). Upstream has 16 push
  runs: 1 failure (the Windows play check on 8728ca7) and 3 cancelled by the next push.

### Measured runs (idle machine, one heavy job at a time)

| Command | Time | Result |
|---|---|---|
| `npm ci --prefix brain` | 0.7 s, with a warm npm cache | 0 vulnerabilities |
| `npm run build` | 0.96 s (0.61 s with `--no-check`) | `FROZEN v6.9: byte-identical to the shipped file`. html 42,523,088 B, md5 `8c1b6499…` |
| `npm run test:quick` | 29.2 s (the docs say about 45 s) | 1,134 checks, 0 failed |
| `npm run test:brain` | 7.3 s | 186 passed, 0 failed |
| `npm test` | 898 s, about 15 min (the docs say about 11) | 3,941 checks (suites 3,665, tools 276), 0 failed, 0 skipped |
| `node tools/qa/boot_check.mjs --launch` | 34.9 s | 15 of 15 with software WebGL2 (SwiftShader). With the real GPU through Vulkan and no X display: OG renders, Hyperreal fails (F2). With the rig's own flags: no WebGL at all |

## Top 3 by payoff

1. **One seam PR before any add-on (F7, F8, F14, F17).** Today every new feature edits the same single lines: the `frame()`
   tick line, the `__vox` export line, the slot before `m0_contract.js` in `src/ORDER.txt` and the guard of the update it
   lands next to. Any two features in flight conflict for certain. Make one small core change that adds a tick hook, an
   export registry and an add-on folder convention, and every later add-on touches only its own files. The change is a
   no-op when no add-on is registered, so the og_trace goldens stay valid.
2. **A fork version scheme (F19).** `GAME_VERSION` must change for every output change, so parallel PRs collide on five
   version sites and on the top `PATCH_LOG` entry. A single dev version, bumped only at a fork release or an upstream sync
   by the orchestrator, plus patch-note fragments, removes the collision and keeps the shipped-bytes check meaningful.
3. **Guardrails before anything runs unattended (F3, F21).** This checkout's git email is a personal address, not the
   noreply one, and the GitHub CLI token is invalid. Nothing yet stops an agent from starting the brain, running an art
   driver, reading `.env`, pulling a 185 KB source line into context, or opening a PR on Dan's repository (which grants Dan a
   licence, `LICENSE` §6). A deny list plus a refusing hook covers all of it in under an hour.

The biggest **design** constraint found is not in the top 3, because no tooling fixes it: **only 5 block ids are left**
(F15).

## Findings

Effort is for one session. Risk is the risk to the game, its saves and its tests.

### 1. Does it work on this machine

| # | Issue | Evidence | Cost today | Fix | Effort | Risk |
|---|---|---|---|---|---|---|
| F1 | Everything builds and passes, and the build reproduces 6.9 byte for byte | The measured runs above | None | Nothing. Record these times as the baseline | - | - |
| F2 | The browser QA rigs cannot find a browser on Linux | `tools/qa/chrome.sh:13` falls back to the macOS app path only. No Chrome or Chromium is installed system-wide; Playwright's bundled Chromium (build 1194) is in the user cache | As shipped, `boot_check` stops at its first WebGL step: the GPU process exits ("Could not open the default X display") and `renderer` is null. The agent shell has no `DISPLAY` or `WAYLAND_DISPLAY`. Through a wrapper that adds `--use-angle=swiftshader --enable-unsafe-swiftshader`, all 15 checks pass. Through `--use-angle=vulkan --ozone-platform=headless` on the real GPU, OG renders, but every Hyperreal program fails to link with an empty shader log, so its picture is black. That is probably headless ANGLE-on-Vulkan, not the game, but it is unconfirmed | Set `CHROME` in the gitignored local machine file (see F21) to a wrapper that adds the SwiftShader flags. Software WebGL is slower but deterministic: a good default for agents. Before trusting Hyperreal on this machine's GPU, the owner looks at it once in a real browser window. Optionally a small PR that makes `chrome.sh` try the usual Linux names (`google-chrome-stable`, `chromium`) before failing. That PR is upstreamable | 10 min | None |
| F3 | The git identity would be refused, and `gh` cannot open PRs | This checkout's `user.email` is a personal address. The pre-commit hook (`tools/hooks/pre-commit`) accepts only `@users.noreply.github.com` or the placeholder. `gh auth status`: "The token in default is invalid" | The first commit fails. No PR can be opened | `git config user.email` set to the GitHub noreply address Void Reclaimer uses (local config, not tracked). The owner runs `gh auth login` | 2 min | None |
| F4 | The privacy scan's comment says it checks the user and host names at run time. Only one test suite does, and not fully | `tools/lib/private_terms.cjs:2-3` says the public rules include "the current user and host read at run time". No code in `tools/scan_secrets.mjs` or `private_terms.cjs` reads them. Only `tests/repo/r_privacy.js:36-51` does: it runs in `test:quick`, not in the pre-commit or pre-push hooks. Its user rule matches only inside a path (`/name/`, `~name`), and its host rule matches only this machine's host name | A bare username, another machine's host name (such as a bot laptop's) or a tailnet name passes every hook. This machine's user name is a common word that appears in code, so a bare-word rule for it would fire all the time | Two parts. (a) The owner lists every machine name, the tailnet name and any private folder name in `tools/private_terms.local.txt`; the hooks then catch them. (b) A small PR on Dan's tooling, in its own PR with the owner's yes: move the user-in-a-path and host rules from `r_privacy.js` into `scan_secrets.mjs` so the hooks run them, and correct the comment. That is upstreamable | (a) 5 min, (b) 30 min | None |

### 2. Code health: sloppy against unusual

Ranked by what gets in the way of building on it.

| # | Issue | Evidence | Cost today | Fix | Effort | Risk |
|---|---|---|---|---|---|---|
| F5 | **A duplicate function name is silent.** The shared scope has no check against a second declaration | 3,824 column-0 declarations in `build/game.js` (3,107 functions, 665 `const`, 172 `var`, 100 `let`). A second `function X` passes `node --check` and the later one wins (checked here). Nothing in `scripts/` or `tests/repo/` looks for duplicate top-level names; `order.mjs:32` checks duplicate files only | An add-on that happens to reuse a core name replaces the core function with no error. Duplicate `let`/`const` are caught, as a SyntaxError | A repo static that lists every top-level name in `game.js` and fails on a repeat. It is new tooling, not a change to Dan's: it can ship as its own suite | 30 min | None |
| F6 | Seven rebound functions, and the wrap order follows the load order | `playS` is rewrapped 12 times (`p08`, `p10`-`p17`, `p52`, `purgatory/p1_audio.js:18`, `malgorath/m2_audio.js:130`), `musicTick` 3 (`c2_juke.js:98`, `p1_audio.js:97`, Malgorath), `damagePlayer` (`p2_gear.js:111`), `hurtMob` (`p3_mobs.js:108`), and at run time `cutCam`, `updateSky` and two purgatory door functions | Newer updates load first, so an add-on's wrapper sits *inside* purgatory's and Malgorath's. An add-on cannot choose to see a sound or damage first or last, and a wrapper that throws breaks the chain | ROADMAP step 2.2: replace the seven with hook lists (`HOOKS.sound`, `HOOKS.damage`, ...) that run in a stated order. This is the core of a stable hook API (F14) | 3-4 h, one function per PR | Medium: `playS` is on every sound path. og_trace and the audio suites cover it |
| F7 | The `frame()` tick line | `src/core/p07h_boot_loop.js:60`: 599 characters, 41 tick calls in one gated statement. The order is load-bearing (docs/ARCHITECTURE.md, "The frame") | Unusual, not sloppy: it reads fine. But every per-frame feature appends to the same line, so two features in flight conflict for certain | Append one call, `addonTick(dt)`, to the end of the line, and let add-ons register ticks with a stated order. No RNG draw, so OG behaviour and the goldens do not move | 30 min | Low |
| F8 | The `__vox` export line | `src/boot/export_boot.js:7` is one 4,798-character line. Every testable name of every feature is added there | Same as F7: a certain conflict for any two features | An `ADDON_EX` list that each add-on pushes its export object onto, spread into `__vox` once, before the core names as today's export objects are | 30 min | Low |
| F9 | Two giant source lines | `src/features/p30_weapon_models_icons.js:9` is 184,838 characters (`WPN3D`) and `p29_tool_models.js:6` is 29,458 (`TOOL3D`). `tools/grep-safe.sh` does not skip `src/` | A `grep` or `Read` that touches either line puts about 50k tokens into an agent's context | Cover them in the safety hook (F21): cut grep output with `cut -c1-300`, refuse a whole-file read of these two files. ROADMAP step 3 already plans to move both out of the code | 10 min | None |
| F10 | Untested 6.9 code | `src/features/replay.js` (16 functions, 17.8 KB, WebCodecs and an MP4 muxer) is not named by any suite. The only check is a help-row string in `tests/ui/u_title.js:92` | A change to replays, or to the frame it hooks (`recFrame`), is caught by nothing | A `tests/ui/u_replay.js` static (the muxer's byte layout and `rpPcm`'s sample maths are pure), registered in `tests/gate.json` | 1 h | None |
| F11 | Files that no test names directly | A proxy, measured: 22 source files with 3 or more functions where no test names any of their functions or the file. The largest: `malgorath/m3_f_dress.js` (41 functions), `purgatory/p2_items.js`, `malgorath/m3_d_anim.js`, `purgatory/p2_tiles.js`, `malgorath/m3_b_parts.js`, `features/replay.js`, `features/p15_rails_parks_dsel.js`, `entities/p26_nuke_kegs_eggs.js`, `features/p14_casino.js` | Many are run by the smokes and og_trace, so "not named" is not "not run". The OG core features (PARTs 8-52) are covered mostly by the frozen quartet and og_trace, which detect a change but do not say what broke | Measure real coverage once: run `npm test` with `NODE_V8_COVERAGE` and report per file. Then add statics only where a planned add-on will touch | 1 h to measure | None |
| F12 | Dead code and duplication: little, and not worth chasing | 8 top-level functions are named nowhere else (`agGatherIds`, `bjLocal`, `mwDeck`, `mwGet`, `piTStitchV`, `hnStationOfGroup`, `hnFloorY`, `hnFlash`), plus 5 variables. Identical bodies: 10 groups, all small helpers inside the model IIFEs in `src/texpacks/models/` (self-contained by design). 3 structure stamps (`stampVillages`, `stampParks`, `stampWDungeons`) share a shape | Near zero. Removing any of them changes shipped bytes for no gain | Leave it. Remove a dead function only when a PR touches its file anyway | - | - |
| F13 | Flaky suites | None in this audit: one `npm test` and one `test:quick`, all green. The gate records no time per suite (`out/gate_run.json` keeps only totals), so where the 15 minutes went cannot be read back. `tests/gate.json` marks 22 entries as real-clock: they run alone, and docs/TESTING.md says they flake under CPU load. Upstream CI has no flaky game-suite run on record | Unknown until measured across several runs | Record one line per suite and run (pass or fail, time) in `out/`, as Void Reclaimer's `run_log.py` does, and read the rate after a week of runs | 30 min | None |

**Unusual but fine:** one classic script, `typeof` guards (491 of them), marker lines and plain concatenation. These are
deliberate, documented and enforced. The roughly 3,500 shared globals cost a new contributor reading time, but they are
consistently prefixed by owner (docs/ARCHITECTURE.md §5). The real costs are F5 to F8.

### 3. Add-on seams

**How PARTs 53-57 hook in today.** Each update has a folder, a contract file that alone assigns its ids
(`p0_contract.js`, `c0_contract.js`, `m0_contract.js`, `t0_contract.js`), a registry the core dispatches through (`PREG`
at `p0_contract.js:109`, `CRREG` at `c0_contract.js:33`, `MGREG` at `m0_contract.js:84`, `tpRegister` at
`t0_contract.js:27`, `HR.MODELS`), one saved object written only when it is not the default (`MP`, `save.cr`, `save.mg`),
an export object spread into `__vox` (`PGEX`, `CREX`, `MGEX`, `TPEX`), a section guard in `scripts/guards.json`, and its
folder in `MARKER_DIRS`. The core still calls each update by name: in the core files, measured, about 38 calls to `mg*`,
33 to purgatory's prefixes, 22 to `tp*`/`hr*`, 18 to `cr*` and 15 to `ag*`. Those are direct, `typeof`-guarded calls, not
registry lookups, so each update's core footprint is a scatter of edits.

**What a new update needs today** (`CONTRIBUTING.md`, "Adding a whole new update"): a folder; `MARKER_DIRS` in
`scripts/lib/order.mjs`; a block in `src/ORDER.txt` right before `malgorath/m0_contract.js`; a guard in
`scripts/guards.json`; an export object in `src/boot/export_boot.js`; CSS in `html/css/` and `html/ORDER.txt`; DOM in a
shared `html/dom/*.html` region; a Controls row in `html/dom/help.html`; suites and entries in `tests/gate.json` (a new
group also edits `groups` there and the CI matrix in `.github/workflows/ci.yml`); ids in the ID ledger; core call sites;
a version bump and a `PATCH_LOG` entry. That is 12 or more shared files for one add-on.

| # | Missing piece | Evidence | Fix | Effort | Risk |
|---|---|---|---|---|---|
| F14 | **A stable hook API.** Add-ons have no named, ordered way in: they must edit core call sites, wrap a function (F6) or append to a line (F7, F8). `modalOpen()` and the Escape chain are hand-edited lists too (docs/LANDMINES.md, "Keys in use") | above | One `ADDONS` contract file in the core: `addonRegister({name, order, tick, onSave, onLoad, onReset, exports, modal, keys, sound, damage})`, the dispatchers the core calls once each, and a static that fails when an add-on edits a core file outside the dispatchers. Build it from F6, F7 and F8 | 1 day over several PRs | Medium: it touches the frame, saves and the Escape chain. Covered by og_trace and the smokes |
| F15 | **Block ids are almost gone.** Reserved ranges per add-on are possible for items, not for blocks | Measured from the built `DEFS`: 358 ids defined, the highest 365. Free below 256: 212, 217, 218, 219, 248, 249, and 212 stays undefined on purpose. So **5 block ids** are left. Chunks are `Uint8Array(CH*WH*CH)` (`p03b_dimkeys_genchunk.js:57`, `p37_dimensions.js:60,128`). Item ids are open: 309, 339 and 366 up | Any content add-on that adds more than a handful of blocks is blocked | Options for the owner: (a) give add-ons item ranges only (366-999 split into blocks of 100) and ration the 5 block ids; (b) variant blocks: one block id plus block-entity data, as creativity does for paintings; (c) widen chunks to `Uint16Array`. Saves already store edits as JSON numbers (`p07e_save_load.js:142-147`), so old saves still load, but 20 `Uint8Array` sites, the mesher, the atlas and texture-pack arrays move, and it is a large change to OG, with og_trace re-blessed | (a) 1 h, (b) per add-on, (c) 2-3 days | (c) high |
| F16 | A save-slot convention | Updates each save one object only when it differs from the default (`MP`, `save.cr`, `save.mg`), which is a good pattern, but each needed its own lines in `snapshot()`, `applySave` and `resetWorld` | `save.ad[name]`: the add-on dispatcher writes it when `onSave` returns something other than the default, and calls `onLoad` and `onReset`. A world that never used an add-on saves exactly as before. Unknown add-on keys are kept, not dropped, so a save opened in a build without that add-on keeps its data (Void Reclaimer's Extensibility rule 9) | 2 h | Medium: saves. Needs a round-trip suite like `p8_saves.js` |
| F17 | Including or leaving out add-ons at build time | `src/ORDER.txt` is the only source of order, and there are no build profiles | See the options below | - | - |
| F18 | Tests per add-on | `tests/gate.json` has a fixed `groups` list, and `tests/repo/r_gate.js` fails on any suite file not listed there | Let `scripts/gate.mjs` also read `addons/*/gate.json` fragments, as their own groups. That changes Dan's tool, so it goes in its own PR with the owner's yes | 1 h | Low |

**Two models, with their trade-offs.** Not chosen here: that is a Phase 2 question.

| | A. Build-time add-ons | B. Runtime add-ons |
|---|---|---|
| Shape | `addons/<name>/` with its own `ORDER.txt` fragment, `addon.json` (load order, guard, id ranges, gate fragment), CSS and DOM. A profile file (`profiles/<name>.txt`, or `--addons a,b`) picks which add-ons the build joins in, at one fixed spot | The html gets a small loader. An add-on is a `.js` file the player picks (a file input, or drag and drop), kept in `localStorage` and run as a second classic script after boot |
| `file://` | Works: still one file | Works only through a file picker or a `data:` URL, because `file://` cannot `fetch`. Top-level `let`/`const` and functions of the game *are* visible to a later classic script, so an add-on can reach everything |
| Tests | The gate builds each profile, and add-on suites boot it like today's suites. og_trace runs on the profile with no add-ons, so the goldens stay Dan's | Suites must load the add-on into the stub boot themselves. Nothing tests the combinations a player creates |
| Bytes and pinning | The empty profile reproduces upstream's behaviour, and its bytes too, apart from the seam layer. Each profile is a different html, with its own size budget | The base html stays fixed. Add-ons have no size cap, since they are not in the file |
| Saves | Normal: the add-on is in the file that loads the save | A save made with an add-on, loaded without it, must keep the unknown data (F16). An add-on missing at load time is a real risk |
| Safety | Nothing new | It runs arbitrary code from a file. That is acceptable for personal use. A loader must not reach the network |
| Strict mode, load order | Inherited, and the order is fixed at build | An add-on must say `'use strict'` itself. Boot has already run, so every registry must accept late registration, and nothing may assume it ran before `boot()` |
| Licence | Add-ons live in the fork, which `LICENSE` §1.3 allows | An add-on file that contains none of Dan's code or assets could be shared apart from the game. Anything built from his code or art could not (§2.1, §2.3) |
| Upstream sync | Core edits stay at the seam layer: few conflicts | The same, plus the loader |

**Licence limits on add-ons** (not legal advice; `LICENSE` §9 ends the permission on any breach):
- §1.2: changes are for personal, non-commercial use. §2.2: no commercial use. Add-ons cannot be sold or monetised;
  gameplay videos are the one exception (§1.4).
- §2.1: no copies anywhere but through GitHub's fork feature. No builds handed out, no mirror on another forge, no add-on
  bundle that contains Dan's code, and no hosted playable copy (for example GitHub Pages serving a built html).
- §2.3: the art, models, textures, sounds and music may not be used in other projects. A texture-pack add-on derived from
  the Hyperreal art stays inside this fork.
- §6: any PR to upstream gives Dan a perpetual, irrevocable licence to that work. An add-on sent upstream becomes his to
  use and change.
- §2.4: the licence and copyright notice stay with any copy, so every add-on folder lives under the fork's `LICENSE`.

### 4. Size budget

Measured on the 6.9 build: the html is 42,523,088 B, so **2,476,912 B (5.5%) of headroom** is left under the 45,000,000
cap. `hrassets.js` is 36,783,763 B (86.5% of the file: 429 WebP images as base64, about 85.7 KB each on average),
`head.html` is 2,590,699 B and `game.js` is 3,148,600 B.

| Add-on kind | Cost in the html | Blocked until lazy textures (ROADMAP step 3)? |
|---|---|---|
| OG blocks, items, mobs, mechanics, UI | Code only: tiles are painted in code by `buildAtlas()`, and mobs are box meshes. Malgorath's whole PART 57 is 434 KB; a mid-size add-on is 150-400 KB | No. About 6-10 such add-ons fit |
| Hyperreal textures or models for new content | About 86 KB of base64 per image | About 25 images fit in total, then blocked |
| A new texture pack, or a Hyperreal retexture | Tens of MB | Yes, entirely |
| Music and sound | Synthesised in code (`c2_synth`, `playS`) | No |

The section guards also cap each update (PART 55 is at 800,220 of 950,000, PART 57 at 433,897 of 600,000). A new
add-on gets its own cap.

### 5. Merge-conflict hot spots

| File | Why it conflicts | Proposed fix |
|---|---|---|
| `src/ORDER.txt` | Every new update goes in the same slot, "immediately before `malgorath/m0_contract.js`" | Build-time add-ons: one `#include addons` line, written once. Each add-on's files are listed in its own `addons/<name>/ORDER.txt` |
| `scripts/guards.json` | A new section is measured "to" the marker of the update after it. A second new update inserted there changes the first one's "to" | The guard lives in `addons/<name>/addon.json`. The build measures each add-on from its first file to its last. Changing the guard tool needs the owner's yes, in its own PR |
| `tests/gate.json` | Entries per group, and a new group edits `groups` and the CI matrix | `addons/<name>/gate.json` fragments (F18) |
| `src/boot/export_boot.js` | One 4,798-character line (F8) | `ADDON_EX` registry |
| The `frame()` line | One 599-character line (F7) | `addonTick(dt)` |
| `html/ORDER.txt` | CSS goes before `01_body_open.html`, the same spot every time | The add-on's CSS and DOM are joined in through its folder, at one fixed spot |
| `html/dom/help.html` | One table of Controls rows | Generate the add-on rows from `addon.json` keys at build time. Until then, the orchestrator owns this file |
| `PATCH_LOG` and `CHANGELOG.md` | Every feature edits the same top entry's `lines`. `CHANGELOG.md` is generated from it | Patch-note fragments, `docs/notes/<slug>.md`, folded into `PATCH_LOG` by the orchestrator at a fork release. As `docs/progress/` does in Void Reclaimer |
| The ID ledger | `docs/ARCHITECTURE.md` §7 plus each contract file | Ranges reserved per add-on in a fork-owned ledger (`docs/ADDON_IDS.md`) written only by the orchestrator. Within its range, each add-on's contract file assigns ids |
| `GAME_VERSION`, `tests/fixtures/shipped.json` | `npm run bump` edits 5 sites: the prologue, `title.html`, `panels_b.html`, `p28_patch_notes.js` and `package.json` | F19: owned by the orchestrator, bumped at a fork release or an upstream sync only |
| og_trace goldens | One generated line per session. Any OG change means a re-bless | Add-ons stay off in og_trace's profile, so the goldens stay Dan's. A fork change to OG is its own PR and re-blesses with a reason |
| `DINGLECRAFT.html` | 42.5 MB, tracked, rewritten by `npm run release` | The fork never writes it. It stays upstream's copy, which keeps syncs clean. The licence (§2.1) forbids handing fork builds out anyway |
| Also: `modalOpen()`, the Escape chain, `snapshot()`/`applySave`/`resetWorld`, `MARKER_DIRS` | Hand-edited lists every update extends | The add-on dispatchers (F14, F16), and an `addons/` entry in `MARKER_DIRS` written once |

### 6. Versioning in the fork

| # | Issue | Evidence | Fix | Effort | Risk |
|---|---|---|---|---|---|
| F19 | Every output change needs a bump, so parallel PRs collide | CLAUDE.md §0 rule 4 and §2 step 1. `npm run bump` (`scripts/bump.mjs`) edits 5 sites at once and refuses any version at or below a shipped one. The frozen check (`scripts/build.mjs`, docs/BUILD.md step 12) fires only when `GAME_VERSION` is in `shipped.json` | Two PRs in flight bump to the same number, or the second fails | See below | 1 h | Low |

**Proposed scheme, for the owner to pick from in Phase 2.** `GAME_VERSION` must stay two-part (the brain serves only
`dinglecraft_vX.Y.html`; docs/LANDMINES.md), must only go up, and is compared by save migrations.

1. **Shadow version (recommended):** the fork's `main` sits on one dev version just above upstream's latest (now `6.10`),
   which is not in `shipped.json`, so the frozen check stays inactive on `main` and no feature PR bumps. Only the
   orchestrator bumps: after an upstream sync, to just above upstream's new version, and at a fork release. Because the fork
   stays just above upstream, Dan's future save migrations ("anything below 7.0") still apply to fork saves. If Dan ships the
   same number, the sync bumps one higher. The frozen check keeps its meaning: any commit that sits on an upstream version
   must reproduce Dan's bytes.
2. **A disjoint range** (for example `60.x`): no collision ever, but fork saves would skip every upstream migration keyed on
   a lower version. Not recommended without a fork marker in the save.
3. **Change the check:** key the frozen check on the label as well as the version. This changes Dan's tooling, so it needs
   its own PR and the owner's yes.

Fork releases are for the owner's own play only (`LICENSE` §2.1), so a fork "release" needs no public tag and no write to
`DINGLECRAFT.html`. If the owner wants fork builds pinned, a fork-only list (for example `tests/fixtures/shipped.fork.json`)
keeps the fork's entries out of upstream's file. That also needs the build tool to read it: its own PR.

### 7. Tracking upstream

| # | Issue | Evidence | Fix | Effort | Risk |
|---|---|---|---|---|---|
| F20 | Merges of Dan's changes hit pinned and generated files | `DINGLECRAFT.html` (42.5 MB), `shipped.json`, `CHANGELOG.md`, the og_trace goldens and the 5 version sites change in every upstream release. Upstream is quiet now: no push since 2026-10-09, and no outside PR merged | Low today. It grows with every core edit the fork makes | Keep core edits to the seam layer, put add-ons in their own folders, and name fork-only files so they cannot collide. Sync once a month, or when upstream tags, in a sync PR the orchestrator owns: merge `upstream/main`, take upstream's side of `DINGLECRAFT.html`, `shipped.json`, `CHANGELOG.md` and the goldens, re-bump the shadow version, then run the full gate. Offer the seam layer upstream as a PR if the owner wants it (that grants Dan a licence to it, §6) | 1-2 h per sync | Low with a gate run |

### 8. Cost and safety for unattended agents

| # | Issue | Evidence | Fix | Effort | Risk |
|---|---|---|---|---|---|
| F21 | Nothing stops an agent from spending money or leaking | No `.claude/` folder exists. The brain reads `.env`, or else the shell's `ANTHROPIC_API_KEY` (`brain/dingle-brain.mjs:9-11`); it starts with `npm run brain`, `npm run brain:launch` or `node brain/*.mjs`. `tools/art/fal.mjs:5-6` reads `FAL_KEY` from the environment, `DINGLE_ENV_PATH` or `.env`, and every art driver under `tools/art/**` shells out to it. It refuses without a budget (`fal.mjs:69-73`), which is a good guard but not a block. Today neither key is set and only `.env.example` exists. Giant files: `dist/*.html`, `DINGLECRAFT.html`, `build/hrassets.js`, `build/*.gen.js`, `assets/packed/**`, the og_trace goldens, and the two long source lines (F9). `git push upstream` or `gh pr create` against Dan's repository publishes work and licenses it to him | One command can cost money, flood the context, or send work upstream | Two layers. (1) `.claude/settings.json` `permissions.deny`: `Read` of `.env*`, `dist/**`, `build/**`, `DINGLECRAFT.html`, `assets/packed/**` and `tests/fixtures/og_trace/**`; `Bash` of `npm run brain*`, `node brain/dingle-brain.mjs*`, `node brain/launch.mjs*`, `node tools/art/*`, `git push upstream*`. (2) A PreToolUse hook (a short Node script) that reads the whole command, so `cd tools/art && node fal.mjs`, `env $(cat .env)` or `gh pr create -R` with Dan's repository are refused however they are spelled. Prefix-only deny rules miss those. Allowed: `npm run test:brain` and the art self-test. Both layers get a test that feeds them the bad commands | 1 h | None |

Machine notes (the `CHROME` path, ports, worktree folders, host names) go in a gitignored local file, for example
`docs/machine.local.md`; `.gitignore` already ignores `*.local.txt` but not `*.local.md`.

### 9. Dan's rules against ours

Kinds: **Privacy** (kept as it is), **Tooling** (enforced by a tool: respected), **Convention**, with a verdict: *same* (keep
one copy), *better* (adopt, maybe in Void Reclaimer too), *conflicts* (which should win), *only Dan* (drop).

| Dan's rule (source) | Kind | Verdict and reason |
|---|---|---|
| Testing always muted (CLAUDE §0.1, CONTRIB 1) | Convention, safety | *Better*: no audio rule in VR. Keep word for word. The QA driver enforces part of it |
| No secrets, never read `.env` (§0.2, CONTRIB 5) | Privacy | Kept. Backed by the deny list and the hook (F21) |
| No paid API calls (§0.3, CONTRIB 6) | Convention, safety | *Same* as VR's Retro Diffusion rule. Keep, enforced by F21 |
| Shipped versions frozen; bump first (§0.4, CONTRIB 2) | Tooling | Respected. The "bump first" half *conflicts* with parallel PRs: F19 (orchestrator bumps) should win |
| Release labels never come back; `GAME_VERSION` only goes up (§0.4, CONTRIB "Versions") | Tooling | Respected. `labelProblem` enforces it |
| Core quartet frozen (§0.5, CONTRIB 3) | Tooling | Respected. `r_gate.js` pins the bytes |
| Never print giant generated text (§0.6) | Convention, safety | *Better*: VR's context rule covers it only loosely. Keep, enforced by F21 |
| Public-repo hygiene, `TZ=UTC0`, noreply (§0.7, CONTRIB 5, Commits) | Privacy | Kept. The hooks enforce it |
| Never hand-edit generated files (CONTRIB 4) | Tooling | Respected. The changelog check enforces it |
| Bytes matter: LF, no re-indent (CONTRIB 7, §3) | Tooling | Respected. The frozen check and `.editorconfig` |
| Golden workflow step 2: recon before editing (§2.2, CONTRIB step 2) | Convention | *Same* as VR rule 5 ("check, don't guess"). One copy |
| Step 3: edit with scripted unique-anchor `rep()` (§3) | Convention | *Conflicts*, mildly: the Edit tool already refuses a non-unique anchor and writes nothing. Recommend: the Edit tool for single edits, Dan's `rep()` batch for many edits that must land all or nothing. Keep "look at the landing site after every insert" |
| Step 4: everything testable in `__vox` or the export object (§2.4, CONTRIB) | Tooling | Respected. Suites can only see exports |
| Step 5: statics and smokes for every feature (§2.5, CONTRIB "Writing tests") | Convention | *Same* as VR "every feature adds tests". Add VR's mutation check (fault) |
| Step 6: `test:quick` while iterating, `npm test` before every commit, smokes 4-6 times (§2.6) | Convention | *Conflicts*: 11 minutes per commit. Recommend VR rule 8 adapted: `tools/verify.sh` picks gate groups from the diff before a merge; changed smokes repeat 3 times; the full gate runs at a fork release and after an upstream sync |
| A red test stops the line; flakes are rig bugs (§2.6, TESTING) | Convention | *Same* as VR "root-cause fix, never a rerun". One copy |
| Step 7: UI in `html/`; a Controls row for a new key (§2.7) | Tooling | Respected. `u_title.js` checks the help screen |
| Step 8: look at it in a real browser, OG and Hyperreal (§2.8, CONTRIB step 6) | Convention | *Same* as VR's client-test rule. Port as the `browser-qa` skill |
| Step 9: patch notes, gate, release, commit, tag (§2.9) | Convention | *Only Dan* for releases and tags. The fork's release flow is the orchestrator's (F19, F20) |
| Step 10: announce with playful patch notes and test counts (§2.10) | Convention | *Only Dan*: the fork does not announce, since builds cannot be handed out |
| Patch-note voice: playful, per feature; strings escaped (§9) | Convention | *Better* for text a player reads: VR has no voice rule. Keep the voice for `PATCH_LOG` fragments, and keep commit and doc text plain |
| Debugging protocol: instrument, do not theorise past two guesses; strip probes (§6) | Convention | *Better*: adopt here and in Void Reclaimer |
| Rig field manual (TESTING) | Convention | *Better*: domain knowledge. Keep, and link it from the `browser-qa` and test skills |
| Persistence triple; old saves load (§4, CONTRIB) | Convention, enforced in part by `p8_saves` | *Same* as VR Extensibility 9. One copy, in the reviewer's checklist |
| ID ledger: grep before allocating (§4, CONTRIB) | Convention | *Same* spirit as VR registries. Becomes reserved ranges (F15) |
| New update immediately before `m0_contract.js`, with a section guard (§4, CONTRIB) | Tooling | Respected. The add-on layer (F17) is the way to stop editing that slot |
| Talk to the core through registries; keep core changes few (CONTRIB step 4) | Convention | *Same* as VR Extensibility 2-3. Becomes the hook API (F14) |
| Updates save one object, only when it is not the default (§4) | Convention | *Better*: adopt as the add-on save rule (F16) |
| Commits: small, with prefixes `feat:`, `fix:` ... (CONTRIB "Commits") | Convention | *Conflicts*, mildly: VR names the phase. Recommend Dan's prefixes, with the add-on name: `feat(addon-x): ...` |
| Never commit `build/`, `dist/`, `out/`, `.env` (CONTRIB) | Tooling | Respected. `.gitignore` and the scan |
| Browser QA: own Chrome on own port, server on port+100 (§7) | Convention | *Same* as VR worktree ports. Keep. Workers get port blocks (Phase 3) |
| Keep it original: no real brands or characters (intro; `r_ipscan.js`) | Tooling | Respected |
| Match Dan's absurd energy in patch notes (intro) | Convention | Owner's call (question below) |
| "Look it up in Where to look" table (§10) | Convention | *Same* as VR's "Design docs" index. Keep Dan's |

**Void Reclaimer's rules, in reverse:**

| VR rule | Verdict |
|---|---|
| 1-4: phases, ask questions then a file list, complete code with no placeholder logic, build after a phase | Carry over. "Build" means `tools/verify.sh` |
| 5: check whether an API exists instead of guessing | Carry over. It is Dan's "recon" (same) |
| 6: one `docs/progress/<slug>.md` per PR, folded later; known issues one file each | Carry over (Phase 3). The known-issues list can wait until there are issues |
| 7: small PRs from the latest `main` | Carry over |
| 8: a local verify gates the merge; full CI runs on `main` | Carry over in changed form: the full set is Dan's gate. Where CI runs is a Phase 2 question |
| 9: reviewer agent for risky diffs only | Carry over, rewritten for persistence, byte pinning, OG parity, texture packs and the ledger |
| 10: speak up; ideas collected during unattended stretches | Carry over unchanged |
| 11: the Claude Code mods (`reclaimer-guard` and the rest) | Needs changing: the guard's role here is F21's hook. `solo` and `answers-export` only if the owner wants them |
| New features: questions, file list, go; more than 3 questions on a decisions page | Carry over. The kickoff asks for AskUserQuestion batches; whether to use decision pages here is a question |
| Decide and log, the Running Decisions page | Carry over if the owner wants a page for this project (question) |
| Away-work | Not now: it was trial terms for VR's first week |
| Stretch status command at the start of a session | Carry over as `tools/stretch-status.sh` (Phase 3 or 4) |
| Use the waits; keep context small | Carry over. It matters more here, given the giant files |
| Reports per stretch | Carry over |
| The T14 and Omen lanes | Does not apply. Machines are a Phase 2 question |
| Agent tiers (model and effort per spawn), "spend on building, not checking" | Carry over (Phase 4) |
| Other mods' code; Retro Diffusion | Do not apply. Their spirit is covered by Dan's no-paid-calls rule |
| Where text goes: `CLAUDE.md` under 27,000 characters, `HANDOFF.md` under 8,000 (`ContextSizeTest`) | Carry over. Dan's `CLAUDE.md` is 14,958 characters; a merged set must stay under the cap |
| Testing: mutation-check each new test (`fault.py`) | Carry over as a Node port |
| Debug tools all listed in one doc, enforced by a test | Carry over. Here the tools are `tools/qa/*`, the debug menu (PART 27), the F3 line, `__vox` helpers and the probe protocol |
| Extensibility (data first, registries, events, a public API, a test per extension point, saves stay loadable) | Needs changing: it becomes the add-on hook API (F14-F18). "Data first" fits only partly: the game's content is code |
| Conventions (Java namespaces, datagen) | Do not apply |

## Quick wins (under 15 minutes)

F3 (identity and `gh` login), F4a (private terms list), F2 (`CHROME` in the local file), F9 (giant lines in the hook).

## Bigger investments

F21 and F5 (under an hour each); F7, F8 and F18 (the first seam PRs); F19 (version scheme); F14 and F16 (the hook API and
saves, a day); F15c (wider block ids, days, only if the owner wants many blocks).

## Ideas for the owner

- **Real coverage once (F11):** `NODE_V8_COVERAGE` over one `npm test` gives per-file coverage of `game.js`, which says
  where an add-on would land on untested ground, better than any name search.
- **A duplicate-name static (F5)** is the cheapest guard an add-on system can have.
- **Measure the parallel gate:** `scripts/gate.mjs --jobs N` runs statics and fake-clock suites side by side. Timing
  `npm test` with `--jobs 4` on this machine would show whether the full run can drop well under its present time; real-clock
  smokes still run alone.
- **Time per suite in the gate record:** `out/gate_run.json` keeps totals only. One line per suite (name, seconds, result)
  would show where the 15 minutes go and, over a week, which suites flake (F13). That is new tooling beside Dan's gate, or
  a small change to it in its own PR.
- **A software-WebGL default for agents (F2):** SwiftShader passed every boot check here. Agents get identical pictures on
  any machine, and the owner's GPU stays free for playing.
