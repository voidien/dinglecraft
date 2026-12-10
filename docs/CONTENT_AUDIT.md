# DINGLECRAFT Content Audit (Phase 1: Inventory and Dependency Audit)

**Date:** 2026-12-10
**Assignment:** IDEA-003, Phase 1 only, from the Ideas & Orchestrator Handoff of 2026-12-10.
**Status:** complete; reviewed and approved by the owner on 2026-12-10, with Phase 2 started. The answers are in section 10. Nothing in this audit changed the game: no toggles, no deletions, no edits to `src/`. This is the repository copy. The working copy, `out/audit/DINGLECRAFT_CONTENT_AUDIT.md`, is gitignored.
**Scope:** Puppet Purgatory, the horror features, jump scares and Hyperreal. Malgorath is covered too, because it sits next to them, and so are the dependencies on saves and on the fork's ship physics.

---

## 0. How to read this

Every claim carries one of four tags:

- **[V] verified code behaviour.** Someone read the code; a `file:line` reference is given.
- **[T] automated test result.** A suite or CI run reported it.
- **[I] inference.** It comes from names, comments or docs, and was not traced through the code.
- **[U] unknown.** It could not be settled read-only.

**Nothing here is a playtest result.** Nobody has played any of this in the fork for this audit. Wherever the text talks about tone ("horror", "comedy"), it is a reading of the code, the text strings and the model descriptions, not of how the game feels to play.

The inventory came from four parallel read-only code reviews: horror, Puppet Purgatory, Hyperreal, and saves with cross-cutting dependencies. I checked the claims the recommendations rest on against the source myself (section 9 lists them).

---

## 1. Executive summary

1. **Most of the horror is already switchable or off.**
   - **Jump scares** have been off by default since v5.1 (`GR.jsc=0`). [V]
   - **The Eternal Snail** and **Guilt Ghosts** have game rules. Both start *unticked* on Create New World. [V]
   - **Hyperreal** is a texture pack that only players who choose it see. OG is the default. [V]
2. **Two things have no off switch:**
   - **"The Others"** (`src/features/part50.js`): a night torch blackout that ends with a knock, an underground doppelganger, and rare creepy toasts. It is undocumented, has no rule, and no test covers it. [V]
   - **Puppet Purgatory's Stage Door**, which appears by itself after 10 minutes of survival play in the Overworld. [V]
3. **Puppet Purgatory is mostly satire, slapstick and danger, with a horror core.** The horror core is:
   - the BLACKOUT cue: every 7 minutes, 90 s of darkness, a heartbeat drone, and the hostiles hunting whoever is lit;
   - Felt Dan: a hanging double of the player that later walks;
   - body-horror names and art: "The Puppeteer" skin floor, forearm trees, finger ore, flesh cross-sections. [V]

   The headliners, the Programme, the souvenirs and the bots are comedy. Removing PART 55 is **not** safe today (section 5). Putting it behind a switch is.
4. **Hyperreal's horror lives only in the cast models**, which are body horror by design (the spider with human eyes and fingertips, the breathing fleece, honeybee's skin honeycomb). Its blocks, light and sky are a plain visual upgrade. The cast is already a separate module, and a "blocks and light only" mode already exists in the code. Nothing in the UI reaches it yet. [V]
5. **Ship physics, the Helm, the Floor Magnet, gravity and reference frames depend on none of these systems.** Two shared pieces must survive any removal: `shadowsOn()`, defined in PART 54 and used by the mesher and by ships, and the `d.puse` hook that the Ship Wand uses. [V]
6. **Saves are the main risk.** Three facts drive it:
   - Removing any block or item definition makes worlds that contain it crash when loading or meshing.
   - Removing it also makes any ship that carries the block vanish on load.
   - PART 55 alone saves the entity stash for *every* dimension. [V]

   **Disabling is safe. Deleting is not**, until two prerequisite fixes land (section 7).
7. **The frozen core tests pin the snail, the jump scares and the ghosts** (`tests/core/smoke.js`, which may not be edited). Deleting them, or flipping their `GR_DEF` defaults, needs an owner exception to the frozen-test rule. Gating with the "two defaults" pattern needs no exception (section 7). [V]

### Recommended dispositions (proposed defaults, subject to the owner's decision)

| Item | Category | Switch today | Save impact | Recommended |
|---|---|---|---|---|
| Jump scares (PART 48) | Horror | `GR.jsc` slider, 0 by default, Debug Menu only | `gr.jsc` per world | **Disable**: keep the code dormant, hide the slider |
| "The Others" (PART 50) | Horror and mystery | **none** | none | **Optional**: a new rule, off for new worlds (Remove is possible in Phase 3) |
| The Eternal Snail (PART 47) | Danger and absurd comedy | `GR.snail` (unticked on new worlds) | `snl`, `gr.snail` | **Keep as Optional** (it already is) |
| Guilt Ghosts (PART 49) | Comedy, mildly spooky | `GR.ghosts` (unticked on new worlds) | `gr.ghosts` | **Keep / Repurpose**: trim the two snail-teasing lines |
| Watcher and Reaper | Horror | already removed in v6.8 | none left | **Done**. Only patch-note text remains |
| Puppet Purgatory, as a whole | Satire, danger, horror core | none (Debug buttons only) | large (section 3.2) | **Optional**: a "Stage Door" rule, off for new worlds |
| Purgatory BLACKOUT cue | Horror and danger | none | `MP.cue` | **Investigate** after the owner plays it |
| Purgatory Felt Dan | Horror | none | `MP.feltDan` | **Investigate / Repurpose** |
| Purgatory body-horror names and tiles | Unsettling | none | block ids (must stay) | **Investigate**: a wording and art question |
| Purgatory headliners, Strike, souvenirs, bots | Comedy and danger | none | `MP`, items 362-364 | **Keep** |
| Stage Trunks (stashed inventories) | Safety net | none | block 247 + block entities | **Keep, always**: they hold players' real items |
| Hyperreal blocks, light and sky | Visual upgrade | the pack switch (OG default) | settings only | **Keep** |
| Hyperreal cast (7 mobs, corpses, bots, purgatory puppets) | Body horror and uncanny comedy | the pack switch only | none | **Optional**: a separate "Hyperreal cast" setting |
| Hyperreal Dan model and the swollen Fist | Comedy, mild body humour | the pack switch only | none | **Keep** with the pack (the owner to confirm) |
| Malgorath (PART 57) | Boss danger and comedy | none (opt-in by place) | `mg`, `demon`, item 365 | **Keep** |

---

## 2. Baseline (Phase 1, actions 1-3)

### 2.1 Commit, branch, rollback point

- **Baseline commit:** `992a1e73d741f4f7515581515854aefd0ecfe683` on `main` (Merge PR #155, 2026-12-10). The working tree is clean. [V]
- **Rollback point:** the local branch `cleanup/baseline-992a1e7` points at that commit. It has not been pushed.
  - Phase 2 work would branch from it, or from a later `main`, as small PRs, under the fork's normal rules: one change per PR, merge on green CI.
  - Rollback is `git revert` of the merge commit for any one PR, or checking out the baseline commit to compare.
- **Game version:** 6.10, labelled "Void Fork 0.1". It is not a shipped version, so builds of `main` are not frozen. Shipped 6.9 (Dan's last release) still rebuilds byte for byte. [V]

### 2.2 Build health and size

- `npm run build` succeeded in 0.74 s. [T]
- `dist/dinglecraft_v6.10.html` is **42,652,220 bytes**. The cap is 45,000,000, so the headroom is about 2.35 MB. [T]
- **Where the size goes** [V/I]:
  - The Hyperreal art (`hrassets.js`) is 36,783,763 bytes, about 86% of the file.
  - The game code (`game.js`) is about 3.28 MB.
- Build-guard section sizes: PART 55 (Purgatory) 800,625 B, PART 56 152,276 B, PART 57 433,897 B, PART 57 HR block 68,211 B. [T]

### 2.3 Automated test baseline

- **The quick tier, run locally at the baseline** (`npm run test:quick`, 48 s): **2,062 of 2,062 checks passed** (1,972 in suites, 90 in tools). [T] It includes:
  - the frozen `test.js` (69);
  - `e_snail` (7);
  - `w_ships` (79);
  - every static suite for texpacks, purgatory, creativity and Malgorath;
  - `og_trace` (31).
- **The full CI gate** last ran on code-identical `main` at `b4c11be` (PR #153; the two later merges change only docs). Every group passed [T]:
  - repo, core, texpacks, purgatory, pilot, creativity, malgorath and og_trace;
  - the brain self-test and the secrets scan.

  The run is GitHub Actions `48497568006`, 2026-12-10 07:39 UTC. The docs-only run on `992a1e7` itself also passed.
- **Not measured for this audit:**
  - **Startup behaviour in a browser.** The muted boot check (`tools/qa/boot_check.mjs`) passed 15 of 15 on 2026-12-08 [T, earlier]. It was not re-run now, because only one heavy job may run at a time and the code paths this audit covers were not touched.
  - **Representative performance.** The repo has a bench (`tools/bench`, `r_bench.js`), but it was not run for this audit.

  Both are proposed as part of the Phase 2 comparison.

### 2.4 Backing up worlds and restoring them

- **Where worlds live** [V]:
  - in the browser's `localStorage`, under the keys `vx_vxw:<world name>` and `vx_vxwlast` (`src/core/p07e_save_load.js:4-20`);
  - settings under `vox_settings`, replays under `vox_replay`.
  - **Clearing browser data deletes every world.**
- **Export** [V]: Pause menu → **Export World** downloads the full save as `<name>.vxw.json` (`p07e_save_load.js:281-290`).
- **Restore** [V]: Title screen → **Import World** loads that file through the normal loader (`applySave`) and saves it back to storage (`p07e_save_load.js:291-303`).
- **Procedure before any Phase 2 build** (the owner's machine; an agent cannot reach the owner's browser profile):
  1. Open each world you care about on the current build and use **Export World**.
  2. Keep the `.vxw.json` files outside the browser, for example in a dated folder.
  3. To roll back, open a build that still has the code and **Import World**.
  4. Never let a build that lacks a system autosave a world that uses it. Autosave runs every 60 s (`p07h_boot_loop.js:67-68`) and drops the fields that build does not know. [V]
- **Gap: there are no representative save files in the repository.** `tests/fixtures/` holds no exported worlds. Old-save tests build their saves inside the test process (`p8_saves.js` reshapes a live save into the 6.1-6.3 format; `w_ships.js` checks a ship-less save). [V] Section 7 proposes committed fixtures as a Phase 2 prerequisite. They must pass the privacy scan, because a save carries AI-player chat, which may contain the player's name. [I]

---

## 3. Feature inventory

### 3.1 The horror features (PARTs 47-50, `src/features/part47.js` to `part50.js`)

All four tick every playing frame from one line in the main loop: `...tickSnail(dt);tickScare(dt);tickHorror(dt);...` (`src/core/p07h_boot_loop.js:75`). [V]

Game rules (`GR`) are saved per world as `gr:{...GR}` (`p07e_save_load.js:89`) and restored with `Object.assign(GR,GR_DEF(),d.gr||{})` (`:191`). An old save therefore gets the default for any missing rule. [V]

**There are two different defaults, on purpose.** `GR_DEF()` says `snail:true, jsc:0, ghosts:true` (`src/ui/p27_debug_gamerules_settings.js:4-5`). But the Create New World checkboxes `tr_snail` and `tr_ghosts` start **unticked** (`html/dom/title.html:40-41`). [V] The result:

- A world made from the menu has **no snail and no ghosts** unless the player ticks them.
- Old saves with no rule key, and test worlds, have them **on**.

That split is what keeps the frozen `smoke.js` (`:1097`, "the snail rule still defaults on") green while new players get the milder game. It is also the pattern this audit recommends for every new switch.

#### THE ETERNAL SNAIL (PART 47): Danger + absurd comedy → **Keep (Optional)**

**What it does [V]:**
- One unkillable snail (`t:'esnail'`) walks toward the player at 0.62 m/s. If it falls more than 60 m behind, it warps back to 50 m away (`part47.js:39-44`).
- It breaks any breakable block in its way, pillars up with dirt and digs down (`:54-138`).
- Touching it is instant death, `damagePlayer(9999)`, unless god mode is on (`:139-148`).
- It follows the player into every dimension (`p37_dimensions.js:182`).

**Switches [V]:**
- `GR.snail` is set on Create New World, in the per-world rules editor and in the Debug Menu.
- Turning it off removes the live snail (`p27:38`).
- The `snl` flag remembers that the snail has arrived, so it comes back when the rule is turned on again.

**Saved data [V]:** `snl:1|0` and `gr.snail`. The snail entity itself is never saved (`p07e_save_load.js:30-60`).

**Assets [V]:**
- One mesh in the weapon-model table (`p30_weapon_models_icons.js` line 9, about 3.7 KB [I]).
- The synthesised `whisper` sound.

**Tests [V]:**
- frozen `smoke.js:954-1008` and `:1094-1115`;
- `tests/entities/e_snail.js` (quick tier);
- `r_other_ip.js:97-112`.

**Risks:**
- Deleting it fails about ten frozen checks.
- Flipping `GR_DEF.snail` fails `smoke.js:1097`.
- **Ships [I]:** the snail can dig through parked ship blocks, the Helm and the Floor Magnet, because they are all breakable. Its touch still kills a player standing aboard a lifted ship.

**Questions:** instant death or something sillier? Should it spare ships? (Q3, Q4.)

#### Jump scares (PART 48): Horror → **Disable** (dormant, slider hidden)

**What it does [V]:**
- `tickScare` rolls `Math.random()<GR.jsc/100` every playing frame (`part48.js:62`).
- A hit shows one of three things, and only if sound is on:
  - a "gnome" card with a honk;
  - a bass hit (`boomx`);
  - "THE MASCOT REMEMBERS YOU" with a scream.

  Each lasts about 1 s, full screen (`:3-51`; overlay at `html/dom/menus.html:24-25`).

**Switch [V]:**
- `GR.jsc`, the chance per frame in percent. It has been 0 by default since v5.1.
- The slider is in the Debug Menu only, which exists only while Cheats is on (`p27:46`).

**Saved data [V]:** `gr.jsc` per world. **Old pre-v5.1 worlds can still carry a value above 0**, and the v5.1 note promised to keep it.

**Assets [V]:**
- None packed: canvas drawing plus the synthesised `honk`, `boomx` and `scream`.
- `honk` is shared with the vehicle horn and must stay. `boomx` and `scream` are used only here.

**Tests [V]:** frozen `smoke.js:939-946` (fires at 100%) and `:1096` (defaults to 0).

**Risks [V]:** removing the per-frame `Math.random()` call changes the random stream that the og_trace goldens count. That needs a deliberate re-bless, as the v6.8 Watcher removal did (`docs/PARITY.md:209-216`), *unless* the roll is kept and its result ignored.

**Content note [I]:** the gnome caption reads as an internet-meme reference. It is worth an originality look if the code stays.

#### Guilt Ghosts (PART 49): Comedy → **Keep / Repurpose**

**What it does [V]:**
- When `GR.ghosts` is on and the player is not in Purgatory, 10% of kills return as a translucent OG ghost of the mob (`p05d_mobs.js:212`).
- The ghost orbits the player for 60 s and toasts one of 20 guilt-trip lines ("I was two days from retirement."), then fades out (`part49.js:3-50`).
- It is harmless and nothing about it is saved.

**Tone:** comedy. The spooky edge is the `whisper` sound and two lines that tease the snail.

**Switch and tests [V]:** `GR.ghosts`; frozen `smoke.js:947-953, 1228-1241`; `e_mobfree`, `e_soak`, `p0_smoke`, `p_static:93`.

**Suggestion:** a wording pass on the two snail lines, which is mine to decide under the fork's rules, plus the owner's call on the whisper sound.

#### "The Others" (PART 50): Horror + mystery → **Optional (new rule, off for new worlds)**, or **Remove** in Phase 3

**What it does [V]:**
- **Event one** (`part50.js:5-12`): at night in the Overworld, rarely (chance `dt*0.0006`, about once per 28 minutes of night [I]), every OG torch light goes dark for 8 s, then there is a knock.
  - [I] In Hyperreal the OG torch lights are already hidden, so only the knock is noticeable there.
- **Event two** (`:13-32`): deep underground, rarely (about once per 15 minutes [I]), a three-box twin in the player's own outfit colours appears 14 blocks away facing the player. It vanishes after 3.5 s, or when the player comes within 6 blocks.
- **Event three** (`:33-37`): very rarely (about once per 11 hours [I]), a creepy toast appears: "don't turn around.", "it is behind the chest.", "you placed that torch. didn't you?", "the snail is not the worst one."
- These are the v4.0 patch note's "things we are not going to tell you about": the code labels them "undocumented event one/two/three". [V]

**Switch:** **none**. There is no rule, setting or Debug toggle. It is the only horror in the overworld game that a player cannot turn off. [V]

**Saved data:** none. `HRR` is transient. [V]

**Assets [V]:** inline box geometry and the synthesised `knock`, which is used only here.

**Tests [V]:** none reference it.
- Static suites assert that PARTs 47-50 are in the build "verbatim, in order" (`m_static.js:115-117`, `c_static.js:91`, `p_static.js:80`). Those suites are editable.
- The per-frame roll in event three feeds og_trace's random-call count (same note as the jump scares).

**Defects found [V]:**
- The twin's geometries and materials are never disposed: three of each leak per appearance (`:18`).
- `HRR` is never reset by `resetWorld`.

These are bug fixes, independent of the disposition (section 8).

#### The v6.8 removals (the Watcher and the Reaper): already gone

- v6.8 removed "two of the things that stalk the night" (`p28_patch_notes.js:17`). The `smoke.js` count was re-pinned under an owner exception (`tests/repo/r_gate.js:70`), and three og_trace goldens were re-blessed. [V]
- **No save fields, ids, mob types or settings remain.** [V, grep] Only text remains:
  - the v4.0 patch line, which still advertises them and appears in `CHANGELOG.md`;
  - a comment header in `part50.js`.
- [U] Which name was "the tall pale thing" and which was "the fast thing in the caves".

### 3.2 Puppet Purgatory (PART 55, `src/purgatory/`, 21 files, 800 KB of source)

**What it is [V]:**
- A whole second dimension (`DIMS.puppet`, chunk prefix `m;`).
- It has its own 46 blocks, 77 items, crafting (`PRECIPES`), 16 mob types, 6 NPCs, three headliner bosses, a finale (the Strike) and an EXIT.
- All of its state is one saved object, `MP`, written only when it differs from the default (`p0_contract.js:57-58`).
- Its mobs are never saved.

#### How it reaches a player [V]

- **Automatically:** `mpDoorTimer` counts pointer-locked *survival* play in the Overworld. At 600 s it stamps a Stage Door 60-90 m ahead, once per world (`p0_entry.js:10-13, 41`).
  - The door is a 7×7 wall of unbreakable Masking Black (151) and Stage Door (119) blocks.
  - Making room clears an 11×6×4 footprint. It avoids AI-player builds only, and only when the bots are on (`p0_entry.js:53-56`; `OWNC` is filled only when `AG_ACTIVE`).
  - [I] A player's own build near the site can therefore be cut into.
- **On demand:** the structure compass always lists "Stage Door" (`p0_contract.js:230`). Tuning to it stamps the door at once, in any game mode (`p0_contract.js:228`).
- **Debug Menu:** "summon Stage Door here" and "Abandon Purgatory" (`panels_b.html:26`, `p0_entry.js:405-408`).
- **There is no game rule or setting that turns it off.** `GR.botPurg` only controls whether the AI players follow you in. [V]

#### Inside: what is horror, mystery, danger and comedy

| Element | What it is [V] | Reading |
|---|---|---|
| Entry ritual and cutscene | Right-click the door twice with an empty hand. The frog on the stool bites, a felt mouth closes over the screen, a lid slams, a slide whistle plays, the curtain rises and two goats heckle (`p0_entry.js:274-304`) | Scripted startle with a comedy payoff. Player-started; skippable after 0.8 s [I] |
| The strip and the Stage Trunk | Everything the player carries goes into a 54-slot trunk (block 247 + a block entity) by the door; the mode is forced to survival (`p0_entry.js:184-232`) | Safety net: **players' real items live here** |
| The Programme | A cheerful printed guide with grim handwritten margins ("Don't think about whose arm", `p0_guide.js:10`) | Satire and mystery |
| BLACKOUT cue | Every 7 minutes: three clicks, then 90 s of darkness. A Followspot marks the most exposed player, and hostiles within 48 m target that player. The hostile cap goes from 8 to 12, the Hands climb out of drains, and the music becomes "a bowed drone, the board ticking, a 60 bpm heartbeat" (`p1_rules.js:37`, `p3_mobs.js:56-58`, `p3_spawn.js:30-41`, `p1_audio.js:135`) | **Horror + danger**: the clearest horror in PART 55 |
| Felt Dan | A limp felt double of the player hangs from a "guest hook". Once armed, a Felt Dan (30 HP) walks out at every BLACKOUT until killed (`p3_spawn.js:139-160`, `p3_mobs.js:13`) | **Horror** (doppelganger and hanging imagery) |
| Materials | Floor block "The Puppeteer" with a flesh twitch when hit; "Puppeteer Forearm" trees; Knuckle Ore; flesh-and-bone cross-section tiles (`p2_items.js:20-27`, `p1_rules.js:324-332`, `p2_tiles.js` header) | Body horror / unsettling (names and art only) |
| Regular mobs | Blank, Hollow, the Hands, Possessed Hollow, the Comic, Rubber Hen, the Pelican, the Drummer, Lab Rat Clones, the Yeti, the Daredevil, Thieving Frog, Chorus Pig (`p3_mobs.js:8-25`) | Mix of comedy, danger and unsettling; `GR.mobSpawn` gates ambient spawns [I] |
| NPCs | The Cook, the Professor, the Lab Rat, two goats, the Weatherman (invulnerable) | Comedy |
| Headliners | The Demolitionist (200 HP), the Pig (300 HP), the Frog "The Management" (360 HP; "SWALLOWED: Inside the Frog, 12 s") | Slapstick danger; the swallow is a mild horror beat |
| The Strike and the EXIT | A push broom sweeps the set while a giant Hand picks up the leader. The EXIT dissolves every purgatory item and restores the kept mode and spawn (`p0_entry.js:337-361`) | Comedy and danger |
| Souvenirs | Detonator Plunger 362, Pig-Hurling Glove 363, Frog Puppet 364 (a grapple). They work in the Overworld only (`p2_gear.js:421-450`) | Comedy; useful survival tools |
| AI players inside | The bots get their own trunks, a crafting ladder and an exit epilogue (`p5_bots.js`, 92 KB) | Comedy |
| Audio | 42 synthesised SFX and 7 music cues; no files (`p1_audio.js:10-14`) | Mixed: the BLACKOUT drone is the horror piece |

#### Saved data a world can hold [V]

- `save.mp`, the whole `MP` object.
  - [I] Because `MP.playT` grows during any survival play, almost every world played since 6.1 carries an `mp` field, whether or not the player ever went in.
- `save.stash` (`ENT_STASH`): **this holds the stashed entities of every dimension, including the Nether and the Aether.** `ENT_STASH` is a core object (`p37_dimensions.js:165`), but only Purgatory's `mpSaveFields`/`mpLoad` save and restore it (`p0_contract.js:58, 80`; grep confirms there is no other writer).
- `save.dim='puppet'` for a save made inside.
- `m;` chunk edits.
- Overworld edits that contain blocks 119, 151 and 247.
- Block entities for the trunks, inventories holding purgatory items or souvenirs, `P.cmpT='pdoor'`, and the bots' `dim`.

#### Ids that must stay reserved for good, even after a removal [V] (`p0_contract.js:14-29`)

- **Blocks:** 149-189, 99 (`PG_LAMP`), 117-119 (lily, cattail, Stage Door), 247 (Stage Trunk).
- **Items:** 285-308, 310-338, 340-364.
- **Atlas tile slots:** 222-284.
- **Keys:** the chunk prefix `m;`, the nuke dimension code 3, and the `mp`/`stash` save keys.

#### What a switch would do to existing worlds (analysis [V/I])

| Approach | Effect |
|---|---|
| **Gate the door's two triggers (the timer and the compass) behind a rule; keep all the code** | Worlds with no door are unaffected. A world with a door keeps a working door and its trunks. A save made inside loads inside and can finish the run. **Lowest risk.** [I] |
| Also refuse the entry ritual when the rule is off | An existing door becomes scenery. Its blocks are unbreakable, so it stays standing. Trunks still open. |
| Skip Purgatory's per-frame tick when off | **Unsafe:** a save made inside would be stuck with no cues, bosses or EXIT. [I] The clean eviction path already exists: `mpExit({abandon:true})`. It returns the player to the door with the trunk intact and loses only purgatory-only loot. [V] |
| **Remove the code** | **Crashes** any world containing purgatory blocks (the mesher reads `DEFS[id].bed` with no guard, `p03d_mesher.js:139-141`; `solidAt` likewise, `p04a_physics.js:9`). A trunk becomes unreachable, **with the player's real Overworld items inside**. Nether and Aether entity stashes are silently lost. Ships carrying a purgatory block vanish on load (`sh_ships.js:134-136`). Several core calls are unguarded and throw a ReferenceError (`p07e_save_load.js:81, 102, 185`, `p04d_player_update.js:278, 300, 311`, `p07h_boot_loop.js:75`). [V] |

#### Code other systems now rely on (must survive any removal) [V]

- **`d.puse`**, the use-item hook in core (`p04d_player_update.js:376`): the **Ship Wand** uses it (`sh_wand.js:46`).
- **`d.ipaint`**, code-painted item icons (`p02_atlas_icons.js:280`): used by the Ship Wand, Malgorath's Jaw and creativity's Lost Work.
- **`PREG.interact` / `mobUse` / `sneakUse`**, called from core on every right-click.
- **`ENT_STASH` saving** (above).
- **Malgorath** wraps two door functions (`m0_contract.js:246-250`) and keeps its Debug rows inside Purgatory's Debug panel (`m2_audio.js:168-174`).
- **Tests:** creativity and Malgorath boot through `pg_boot.js`.

#### Tests [V]

- **Purgatory group** (13 suites): `p_static`, `p2_static`, `p8_recast` (quick tier); `p0`-`p4` smokes, `p4_boss`, `p5_bots`, `p7_hr`, `p8_saves`, `p_free`.
- **Pilot:** `speedrun_fast` plays the whole thing.
- **og_trace:** `og_trace_purg`.
- **Outside the group:** `e_soak` calls `mpEnterNow` unguarded; `r_bench` requires a purgatory phase.
- **The frozen quartet does not reference Purgatory**, so a switch does not touch it.

### 3.3 Hyperreal (PART 54, `src/texpacks/`; Malgorath's `src/malgorath/hr/`; 429 WebP images)

**How a player meets it [V]:**
- Settings → Texture pack: "OG (16px classic)" or "Hyperreal (cursed PBR)", plus a quality setting (`html/dom/menus.html:61-62`).
- It is saved as `tp`/`tq` in `vox_settings`. **The default is OG** (asserted by `t0_static.js:13`).
- Choosing it shows "Welcome to the uncanny valley".
- **It is never per-world and never in a save.**
- There is no game rule and no Debug toggle. [V]
- In the code, "Hyperreal" means only this pack. There is no horror mode or environment of that name. (`HRR` in `part50.js` is the horror state, a name collision only.) [V]

**Its three modules [V]:**
- **world** (PBR blocks): required.
- **light** (sun and moon shadows, torch, lava and glowstone lights, sky, per-dimension grading, bloom, SSAO, haze, vignette, film grain on High/Ultra).
- **ents** (the cast): `required:false`.

A code-only subset mode already exists: `setPack('hr',{only:['world','light']})` gives photoreal blocks and light with OG mobs (`t0_contract.js`, `tpEnable`). A cast error falls back to it automatically (`tC_adapter.js:161-162`). **No UI reaches it and it is not saved.** [V]

**Where the horror is: the cast model headers [V, from each model file's header comment]**

| Model | Header says | Reading |
|---|---|---|
| spider | "The Pallbearer": eight mismatched human eyes, legs ending in fingertips, a cocooned victim whose face shifts | **Horror**: the clearest item |
| sheep | "The Fleece": a breathing fleece with something crawling under it over a starved sheep | **Horror / uncanny** |
| honeybee_mc (AI player) | A honeycomb grown out of her back with skin creeping after it; a bee walks across her open eye | **Body horror** (a likely trypophobia trigger [I]) |
| zombie | "Dan, Three Weeks Later": clubs you with his own torn-off arm, which crawls on after death | Body horror played for laughs |
| skeleton | "Rib Archer": snaps off its own ribs as arrows, wedding ring | Body horror and comedy |
| BunkerBrad, xx_lilcreepah_xx | Skin grown over a gas mask; a flayed moss-beast pelt | Body horror and comedy |
| boomer (Nuke Keg) | Powder keg on long legs with human feet; the fuse telegraph is a gameplay cue | Uncanny comedy and a danger cue |
| pig, cow | Human teeth and a fifth leg; a periscope neck that unfolds two blocks | Uncanny comedy |
| Dan (player) and THE FIST | The swollen fist grows with every bare-hand hit; knuckle blood on the sleeve | Comedy, mild body humour |
| Purgatory cast (15 `pg_*` models) | "The performers are real": human forearms inside puppets, a Hand that walks on its fingertips, a Blank whose face was torn off | Uncanny horror-comedy; follows the Purgatory decision |

**Corpses [V]:** in Hyperreal, mobs play a death animation for up to 3 s, lie still, sink and then poof (`tC_corpse.js:2-7`). They are purely cosmetic and never saved. They are what stages each model's death set-piece. There is **no clean off switch**: the quality-tier cap reads `tpQ().corpses||8`, so 0 becomes 8 (`tC_corpse.js:15`).

**Sound:** none. Hyperreal plays no audio of its own. [V]

**Size [V]:**
- The cast's entity art is about 12.2 MB of the html, from the manifest's embedded sizes [I on units].
- Block tiles are about 22.3 MB, of which purgatory's are about 2.9 MB.

**OG parity guarantees [V/T]:**
- The og_trace suite replays four 600-frame OG sessions (`over`, `purg`, `crea`, `malg`) against golden recordings.
- Static suites pin that every core hook is guarded and its OG branch identical: 7 light hooks in `tB_static`, 25 cast hooks in `tC_static`.

**Dependencies [V]:**
- **`shadowsOn()` is defined in PART 54's `t0_contract.js`, but the core mesher (`p03d_mesher.js:191-192`) and ships (`sh_ships.js:75`) call it.** Removing PART 54 would break world and ship meshing unless that function moves to core first.
- Ships have one `typeof`-guarded Hyperreal line (`sh_ships.js:76`), and their meshes pick up the Hyperreal block materials automatically.
- Malgorath's Hyperreal block needs the cast (its Husk and Bloater adds reuse the zombie and boomer models).

**Risks:**
- **Leaving it as is:** no save risk.
- **A "cast" setting:** low risk; the module split and fallback exist. It is new saved settings data, so it needs the owner's yes.
- **Removing the cast art:** frees about 12 MB, but breaks the `tC_static`, `p7_hr` and `m4_hr` pins.
- **Removing Hyperreal entirely:**
  - edits 25+ core call sites;
  - forces `shadowsOn`/`TP` to move;
  - rewrites og_trace;
  - strips the Hyperreal halves of Purgatory and Malgorath.

  High churn and no player-facing gain over the OG default.

### 3.4 Malgorath (PART 57, `src/malgorath/`): adjacent, **Keep**

**What it is [V]:**
- A 16-metre demon boss at a fixed site (X 1000, Z 1000): "the Bite", three rounds, scripted cutscenes, loot (the Jaw, item 365).
- It does nothing beyond 220 m (`m0_contract.js:226-228`). The fight starts only when the player provokes it.
- Its lines are grandiose comedy ("I have eaten ten thousand w—"). Audio is synthesised.

**Reading:** boss danger and spectacle, not jump-scare horror.

**Coupling [V]:** the frozen `test.js:20-23` and `smoke.js:122, 1138-1144` pin it. Removal is off the table without an owner exception, and nothing in the handoff asks for it.

---

## 4. Dependency map

```
                       ┌────────────── core save (snapshot / applySave / resetWorld, p07e_save_load.js) ──────────────┐
                       │ gr{snail,jsc,ghosts}  snl   mp  stash(ALL dims!)  mg  demon  ships  edits(block ids)  inv(items)│
                       └───┬─────────┬────────────┬──────┬───────────────────────────┬───────────────┬────────────────┘
                           │         │            │      │                           │               │
   PARTs 47-50 (horror) ───┘   GR rules (p27)     │      └── ships (src/ships/) ─────┘               │
     tick line p07h:75              │             │            uses: shadowsOn (PART 54!), d.puse,   │
     frozen smoke.js pins ◄─────────┘             │            d.ipaint (core), crHash (PART 56)     │
                                                  │            no calls into horror/PG/HR code [V]   │
   PART 55 Purgatory ─────────────────────────────┘                                                  │
     owns ENT_STASH save, PREG.interact dispatch, door rewraps (Malgorath wraps them)                │
     ids 149-189, 99, 117-119, 247 / 285-364 ───────────────────────────────────────────────────────┘
     hooks into core: piSpeed/piVertical/piLand (DIM-guarded), damagePlayer/hurtMob/playS/musicTick (inert outside)

   PART 54 Hyperreal ── settings only (tp/tq); defines shadowsOn(), TP; cast ← Purgatory pg_* cast, Malgorath HR adds
   og_trace goldens ── count Math.random calls: tickScare and tickHorror roll every frame
```

**What must stay intact through any cleanup** (Phase 1, action 7):

1. **Ship physics, the Helm, the Floor Magnet, gravity and reference frames: no dependency on horror, Purgatory or Hyperreal.**
   - Grep of `src/ships/` for every `mp`/`pi`/`pg`/`PG_`/`mg`/`hr`/`SNL`/`HRR`/`SCARE`/`GR.` reference: only `DIM` comparisons, one guarded Hyperreal depth line, and `crHash` from Creativity. [V]
   - The purgatory physics hooks that sit beside `shipFootGet` in the player update all check `DIM==='puppet'` first (`p04d_player_update.js:102, 133, 149`). [V]
2. **`shadowsOn()`** must move to core before PART 54 could ever be removed. [V]
3. **`d.puse` and `d.ipaint`** live in core files. Keep them. [V]
4. **`ENT_STASH` saving** must move to core before PART 55 could ever be removed. [V]
5. **Block and item definitions** for every id a save might hold must stay defined (or be remapped by a migration) forever. [V]
6. **Collision:** `solidAt` and the mesher read `DEFS[id]` with no guard. [V]

---

## 5. Risks to save compatibility

| Risk | Where [V] | Severity | Mitigation |
|---|---|---|---|
| A removed block id crashes loading and meshing | `p03d_mesher.js:139-141`, `p04a_physics.js:9`, `p03c_chunk_store.js:13-16` | **High** | Never remove defs; or first land an orphan-id safety net that maps unknown ids to a placeholder |
| A removed item id crashes the inventory or a drop icon | `p02_atlas_icons.js:279-280`, `p05a_entities_drops.js:73` | **High** | Same |
| A ship carrying a removed block disappears whole on load | `sh_ships.js:134-136` | Medium | Same safety net; or keep the defs |
| Removing PART 55 drops Nether and Aether entity stashes | `p0_contract.js:58, 80` | **High (silent)** | Move `ENT_STASH` saving into core first |
| A Stage Trunk becomes unreachable (real items inside) | block 247 + block entity | **High** | Trunks always stay usable, whatever the switch |
| A save made inside Purgatory is stuck if the tick is gated | `processPuppet`, `p07h:75` | High | Gate only the door triggers; or evict on load with `mpExit({abandon:true})` |
| An older or slimmer build autosaves away unknown fields | autosave every 60 s, `p07h:67-68` | Medium | Export first; never downgrade a world |
| Old worlds keep `gr.jsc>0` | `applySave` merges `d.gr` (`p07e:191`) | Low | Optional clamp to 0 on load (saved data, so the owner's call) |
| There is no central save-migration mechanism | only per-system fixes (`mpLegacyKeys`, `mgMigrate`, `stoxMigrate`) | Structural | Keep every change additive; a migration framework is a separate proposal |

## 6. Risks to the Void Fork physics

- **No functional dependency.** Every gate proposed here is outside `src/ships/`. [V]
- **The Ship Wand can lift the Stage Door [V].** `shipLiftable` refuses only air, water, lava and bedrock (`sh_ships.js:24`). The door's blocks (119, 151) are `hard:-1` but are not refused. Boxing the door with the Wand would carry it off while `MP.door` still points at the old spot.
  - [I] The ritual and the door set would then break or float.
  - The same applies inside Purgatory to protected arena blocks, though a Wand cannot normally be taken in [I].

  This is a ship bug, not a cleanup item (section 8).
- **The Snail digs ships [I]:** parked hulls, the Helm and the Floor Magnet are breakable.
- **Ships can exist in any dimension, `puppet` included [V].** Re-entering Purgatory wipes its `m;` edits but not ships saved with `dim:'puppet'` [I]. That only matters if ships ever get in there.
- **Void Mode needs its own dimension prefix; `m;` is taken [V]** (`docs/VOID_MODE.md:63-66`).

---

## 7. What Phase 2 would look like (proposal only; not authorized)

This is here so the approval decision is informed. **None of it has been started.**

### Prerequisites: small, separate PRs that change no gameplay

1. **Committed save fixtures:**
   - an exported 6.9 world;
   - one after a Purgatory visit (with a trunk);
   - one saved inside Purgatory;
   - one after Malgorath;
   - one with ships.

   Plus a suite that loads each. They need the owner's exports or rig-made equivalents, and must be privacy-scanned.
2. **Move `ENT_STASH` saving into core** (same save format, so old saves load unchanged).
3. **Move `shadowsOn()` (and `var TP`) into core.**

### The switches (each its own PR)

**The pattern for each new rule** is the snail's: default **on** in `GR_DEF`, so old saves, the frozen tests and og_trace see no change; **unticked** on Create New World, so new worlds start without it; a row in the per-world rules editor, so old worlds can turn it off.

**Each gated feature keeps its per-frame `Math.random()` call** and ignores the result when off. og_trace then needs no re-bless. A deliberate re-bless in the same PR is the alternative.

| Switch | What it gates | Old worlds |
|---|---|---|
| "The Others" rule | `tickHorror`'s three events | Unchanged until the rule is unticked in the rules editor |
| "Stage Door" rule | the door timer and the compass entry; existing doors, trunks and in-progress runs keep working | Unchanged until unticked; a save inside can always finish or Abandon |
| Jump-scare slider | hidden from the Debug Menu; the code stays dormant | Optional clamp of `gr.jsc` to 0 (the owner's call) |
| "Hyperreal cast" setting | drives the existing `only:['world','light']` subset | Settings only; nothing in saves |
| BLACKOUT and Felt Dan | **after the owner plays Purgatory**: tone down (the drone), make optional, or rework | Must keep `MP.cue` and `MP.feltDan` loading |

### Phase 2 tests

The handoff's list, plus:
- toggling each switch back on restores the original behaviour;
- an "evict on load" test for a save made inside Purgatory;
- a baseline against focused comparison of the quick tier, the full CI gate, the bench and the muted browser boot check.

The 20-30 minute playtests in each configuration are the owner's and cannot be replaced by any of the above.

---

## 8. Bugs found along the way (outside the cleanup; each would be its own small PR)

Bug fixes normally go straight to a PR under the fork's rules. **I have not made any, because Phase 1 says no gameplay changes.** The owner can approve them separately.

1. **The Ship Wand lifts unbreakable blocks** (the Stage Door, Masking Black, any `hard:-1` block) [V, `sh_ships.js:24`]. Fix: `shipLiftable` also refuses `DEFS[id].hard<0`. This changes what a player can lift, so it is a gameplay rule. Recommended: yes.
2. **The doppelganger leaks** 3 geometries and 3 materials each time it appears, and `HRR` survives into a new world [V, `part50.js:18`].
3. **The corpse cap cannot be 0**: `tpQ().corpses||8` turns 0 into 8 [V, `tC_corpse.js:15`]. It is a trap for any future "no corpses" option.
4. **The Stage Door can cut into a player's own build** when the AI players are off: the footprint check only knows about bot builds [I from `p0_entry.js:53-56` and `OWNC` filling only when `AG_ACTIVE`; worth a test before calling it confirmed].

---

## 9. What I re-checked in the source myself (beyond the four inventories)

- `tickScare` rolls `Math.random()` every playing frame, even when `GR.jsc` is 0 (`part48.js:62`).
- `smoke.js:1097` asserts "the snail rule still defaults on".
- The `tr_snail`/`tr_ghosts` checkboxes have no `checked` attribute (`title.html:40-41`), and `GR_DEF` has `snail:true, jsc:0, ghosts:true`.
- `ENT_STASH` is written to and read from saves only in `p0_contract.js:58, 80`.
- The door timer is 600 s, survival mode, pointer-locked, Overworld (`p0_entry.js:10-13`).
- Purgatory's id assignments (`p0_contract.js:14-29`).
- `shipLiftable` and its refusal list (`sh_ships.js:24`).
- The mesher's unguarded `DEFS[id].bed` and `solidAt`'s unguarded `DEFS[...]` (`p03d_mesher.js:139-141`, `p04a_physics.js:9`).
- `part50.js` event three's per-frame roll and its toast lines.

## 10. Questions, and the owner's answers (2026-12-10)

The owner answered these on the DINGLECRAFT Content Cleanup Decisions page, which also asked where this audit should live and about the bug fixes. The answers:

- **Phase 2:** approved. Start with the prep changes: this copy in `docs/`, the `ENT_STASH` saving and `shadowsOn()` moved into core, and committed save fixtures.
- **Bug fixes (section 8):** all four, each in its own PR.
- **"The Others":** a new game rule, off for new worlds. **One rule per feature**, not a master "Spooky" rule.
- **Jump scares:** keep the slider as an opt-in, and reset old worlds to 0 on load.
- **The Snail:** keep instant death (he is opt-in), but he spares ship blocks.
- **Guilt Ghosts:** keep them, keep the whisper, and rewrite the two snail-teasing lines.
- **Stage Door:** a rule, off for new worlds; existing doors keep working; a run in progress finishes.
- **Keep as they are:** BLACKOUT, Felt Dan, and the body-horror names and tiles.
- **Hyperreal:** a "Hyperreal cast" setting, off by default, and the Dan model and the Fist go inside it. Lazy textures come before any art removal.

The original questions follow.

**Approval**
1. **Is this audit approved, and may Phase 2 start?** Recommended: approve, starting with the three no-gameplay prerequisites (fixtures, `ENT_STASH` to core, `shadowsOn` to core), then the switches one PR at a time.

**Horror (PARTs 47-50)**

2. **"The Others":** (a) a new rule, off for new worlds; (b) remove it in Phase 3; (c) keep only the toasts as mystery.
3. **The Snail's touch:** (a) keep instant death, since the snail is already opt-in; (b) a non-lethal comic penalty (steal a hotbar item, send you home).
4. **Should the Snail spare ship blocks, the Helm and the Floor Magnet?** (a) Yes; (b) no.
5. **Jump scares:** (a) hide the slider and keep the code dormant; (b) keep the slider as an opt-in. Also: clamp old worlds' `jsc` to 0 on load, yes or no?
6. **Guilt Ghosts:** (a) keep, with the two snail-teasing lines rewritten; (b) keep as is; and should the whisper sound stay?

**Puppet Purgatory**

7. **Stage Door rule:** (a) off for new worlds, with existing doors still working; (b) off everywhere, with existing doors inert; (c) on.
8. **A save made inside Purgatory when the switch is off:** (a) let it finish its run; (b) evict on load through Abandon.
9. **BLACKOUT:** decide after your playtest. Options: keep, tone down the drone and heartbeat, make optional, or rework.
10. **Felt Dan** (the hanging double and the walker): keep, rework or cut?
11. **The body-horror names and tiles** ("The Puppeteer", forearm trees, flesh cross-sections): keep, or rename and repaint?

**Hyperreal**

12. **Cast:** (a) a separate "Hyperreal cast" setting, default off; (b) default on; (c) per-mob, for example dropping the spider, sheep and honeybee and keeping the periscope cow and veneers pig.
13. **The Dan model and the swollen Fist:** (a) comedy, so they stay with the pack; (b) part of the cast toggle.
14. **HTML budget:** (a) lazy textures first (ROADMAP step 1), with no art removed; (b) drop the cast art (about 12 MB) if the cast is retired.

**Separate fixes**

15. **The bug fixes in section 8**, each its own PR: (a) go now, independent of the cleanup; (b) wait for Phase 2.

## 11. Unknowns

- **How any of it plays.** No playtest was done. Tone readings come from code, strings and model descriptions.
- Whether the Stage Door's footprint actually cuts a player build with the bots off (inferred, untested).
- Whether ships could be brought into Purgatory by any legitimate path (inferred: no).
- Whether a new `vox_settings` key (a cast setting) would show up in og_trace's digest.
- Which v6.8-removed horror was "the tall pale thing" and which was "the fast thing in the caves". The squashed history starts at Release 1.0.
- Exact per-file sizes of the packed art. The repo's guard refused listing `assets/packed/hr` per file; totals come from the manifest and the build.
- Startup time and performance were not measured for this audit.

## 12. Ideas (not authorized; for the owner's yes or no)

- **One "Spooky" master rule** instead of several: "The Others", the jump-scare slider and, later, BLACKOUT's drone, behind one checkbox on Create New World.
- **An orphan-id safety net** in the loader: unknown block ids become a placeholder block, and unknown items are dropped. It is the prerequisite for any Phase 3 removal, and it also guards against future id slips.
- **Repurpose rather than remove:** the Snail as a comic nuisance; the ghosts as pure comedy; Purgatory's headliners and souvenirs as a "theatre" encounter type for IDEA-001's Void (a touring company on a derelict). This is just a note for the IDEA-001 design, which is not started.
- **The Ship Wand guard** (section 8 #1) protects Malgorath-adjacent and other unbreakable structures too.
