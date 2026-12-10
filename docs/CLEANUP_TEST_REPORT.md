# DINGLECRAFT content cleanup, Phase 2: test report

2026-12-10. Phase 2 of the horror-content cleanup (`docs/CONTENT_AUDIT.md` §10, the owner's answers) is complete:
fourteen PRs, #156 to #169, all merged on green CI. `main` is at `ad14176` (6.10, not shipped). **Phase 3 has not
started.** It waits for the owner's playtest (section 8) and approval. Nothing was removed: every feature that Phase 2
switched off can be switched back on.

**Labels.** **[V]** = verified by reading the code. **[T]** = an automated test result: a Node suite, CI, or a muted
headless browser rig. **[P]** = needs the owner's playtest; nobody has played it yet.

## 1. What changed

| PR | Change | Kind |
|---|---|---|
| #156 | The Phase 1 audit, with the owner's answers, as `docs/CONTENT_AUDIT.md` | docs |
| #157 | `shadowsOn()` moved into the core, so removing a texture pack cannot take it along | prep, no behaviour |
| #158 | The core saves every dimension's entity stash, not PART 55 | prep, saves |
| #159 | Five committed save fixtures, four of them written by the shipped 6.9 (`tests/fixtures/saves/`) | prep, tests |
| #160 | Ship Wand: a lift leaves unbreakable blocks behind, such as the Stage Door and portals | bug fix |
| #161 | The horror twin frees its geometry, and a new world starts without it | bug fix (leak) |
| #162 | A Hyperreal corpse cap of 0 now means no corpses | bug fix |
| #163 | The Stage Door never carves into a player's build | bug fix |
| #164 | **The Others**: a game rule, off for new worlds | switch |
| #165 | Two Guilt Ghost lines that teased the Snail were rewritten (the owner's picks) | text |
| #166 | **Jump scares**: worlds saved before the cleanup load with the slider at 0, once | switch, saves |
| #167 | **The Snail** may not break the Helm or the Floor Magnet | rule |
| #168 | **The Stage Door**: a game rule, off for new worlds; existing doors keep working | switch |
| #169 | **Hyperreal Cast**: a setting, off by default; the Dan model and the fist are inside it | switch |

These were kept as they are, as the owner chose: BLACKOUT, Felt Dan, the body-horror names and tiles, the Snail's
instant death, and the ghost whisper.

## 2. Automated test results [T]

| Check | Result |
|---|---|
| Quick tier on `main` `ad14176` (`npm run test:quick`) | **2,158 of 2,158 checks**, 57 s. The audit baseline at `992a1e7` was 2,062 of 2,062; the new checks come from Phase 2. |
| CI (GitHub Actions) on every PR, #157 to #169 | 12 checks green and 1 skipped on each. #156, a docs-only PR, ran 4 and skipped 2. |
| CI on `main` after the last merge | green (run 48644533262, `ad14176`) |
| og_trace (OG parity against the golden recordings) | 116 of 116 on every PR; no re-bless |
| `tests/ui/u_cleanup.js` (new, the home for the switches) | 41 of 41 |
| `tests/purgatory/p0_doorsite.js` (new) | 7 of 7 |
| `tests/texpacks/tC_smoke.js` (cast checks added) | 108 of 108 on CI |
| `node tools/qa/boot_check.mjs --launch` (muted Chrome, software WebGL) | 15 of 15: OG renders, Hyperreal on and back, sound never on, zero console errors |

Every new check was first seen to fail with the feature broken on purpose (fault injection), then pass once restored.
The reviewer agent read the risky diffs (#164, #166, #169). It found two queue races in the cast switch, a crash on
corrupt saved rules, an untested gate, rigs that seeded their own settings, and an incomplete tooltip. All were fixed
before merge.

## 3. Baseline compared with the focused configuration

"Baseline" is the game before Phase 2 (`992a1e7`, which matches 6.9 on these points). "Focused" is a new world made with
Create New World's defaults, with the cast at its default.

| Feature | Baseline | Focused (new world, defaults) | Turned back on |
|---|---|---|---|
| The Others (blackouts, the underground twin, notes) | always on | **off** [V][T] | Create New World box, or the Debug Menu rule [T] |
| Jump scares | slider, new worlds at 0 | slider, new worlds at 0 (unchanged) [V] | the Debug Menu slider [T] |
| The Eternal Snail | opt-in, instant death | opt-in, instant death, **spares the Helm and Floor Magnet** [T] | Create New World box (unchanged) |
| Guilt Ghosts | opt-in, 20 lines, whisper | opt-in, 20 lines (2 rewritten), whisper [T][V] | Create New World box (unchanged) |
| The Stage Door | a door after 10 minutes of play | **no door** [T]; the compass does not offer it [T] | Create New World box, or the Debug Menu rule [T] |
| Puppet Purgatory, BLACKOUT, Felt Dan | through the door | unchanged, but no way in unless the rule is on (or the Debug Menu's summon) [V] | the Stage Door rule |
| Hyperreal cast (mob, AI player, Purgatory and Malgorath models, third-person Dan, the fist, corpses) | part of Hyperreal | **off**: Hyperreal blocks and light, OG mobs and hand [T] | Settings, "Hyperreal Cast: On", live [T] |
| OG pack | unchanged | unchanged: og_trace 116/116 [T] | n/a |

### Performance [T]

A muted CPU bench (`tools/bench/bench.mjs`, software WebGL, render distance 8, `--no-profile`) ran on the pre-Phase-2
build (`992a1e7`) and on `main` (`ad14176`). SwiftShader frame times are CPU-only and noisy, so treat small
differences as noise.

| Scenario | Frame ms (median), pre / main | Draw calls, pre / main | Heap MB, pre / main |
|---|---|---|---|
| idle (OG) | 2.2 / 2.0 | 225 / 228 | 122.8 / 123.0 |
| night, 24 torches (OG) | 2.0 / 2.1 | 228 / 230 | 129.1 / 130.3 |
| crowd of 40 mobs (OG) | n/a / 4.1 | n/a / 385 | n/a / 130.3 |
| Purgatory (OG) | n/a / 2.5 | n/a / 252 | n/a / 148.4 |
| Hyperreal tier 1, idle | 4.7 and 3.8 / 3.3 | 249 and 246 / 310 | 440.1 / 434.2 |

- With the cast off (main), Hyperreal holds **271 geometries and 15 textures, against 440 and 130 before**: the cast's
  models and textures are never loaded. The heap is about the same, because the art is embedded in the html either way.
- **The Hyperreal draw-call count is a bench measurement problem, not a code change.** Across commits it reads either
  about 249 or about 319, and one commit (`38681d1`) gave 269, 319 and 249 on three runs. The difference (about 116,000
  triangles) looks like a shadow pass that one sampled frame catches and another misses. This is not confirmed.
- The committed count baseline (`tools/bench/baseline.json`, from 2026-12-08) is out of date: OG idle has about 235
  geometries and 3 textures, against 341 and 17 recorded. The drop happened **before** Phase 2; the pre-Phase-2 build
  measures the same. It needs a re-bless in its own PR.

## 4. Existing saves

| Save | What happens on load | Source |
|---|---|---|
| A world saved by the shipped 6.9 | The Others **on**, the Stage Door **on**: a missing rule key takes the default, which is on | [T] `u_cleanup` "a world saved by the shipped 6.9 loads with The Others on"; [V] `GR_DEF` |
| The same world, with the jump-scare slider raised | the slider loads at **0, once**; the next save records `jscV`, so a slider raised later stays raised | [T] `u_cleanup` section 3 (the 6.9 fixture at 50 loads at 0) |
| A world with a Stage Door standing, rule off | the door stays, opens, and stays on the compass | [T] `u_cleanup` section 5 |
| A world saved inside Puppet Purgatory, rule off | loads inside, and the run finishes | [T] `v69_purg_inside` fixture |
| Snail and Ghosts rules | keep the saved value (unchanged) | [V] |
| Malgorath, a ship world, the Purgatory trunk | load as before | [T] `w_saves` on the five fixtures |
| Corrupt saved rules (a number or a string) | load the defaults instead of throwing | [T] |
| A fork world opened in Dan's 6.9 | 6.9 copies the extra rule keys and keeps them; nothing breaks | [V] |
| Settings saved before the cast setting | the cast is **off**: someone who played in Hyperreal sees OG mobs until they turn it on | [T] `tC_smoke` (no `tc` and `tc` 0 both load with the cast off) |

Known gap (it needs both builds in one session, and fork builds are never handed out): if a 6.9 session loads a fork
world first and then saves an old 6.9 world, that world carries `jscV` and keeps its raised slider here [V].

## 5. Toggle-back-on checks [T]

Every switch has a test with the feature **on** (the control) beside the one with it off:

- **The Others:** with the rule on, a blackout starts, the twin comes underground at night, and a note shows. Ticking the
  Create New World box turns them on, and the Debug Menu lists the rule. With it off, the dice still roll as often, so
  og_trace is unchanged. Turning it off mid-event ends a twin and a blackout on the next tick.
- **Stage Door:** with the rule on, the waiting clock stamps the door. The Create New World box and the Debug Menu rule
  both work.
- **Jump scares:** a slider raised after the cleanup stays raised across reloads, and the Load World rules editor never
  resets it.
- **Snail:** a stone wall in his way still loses blocks and bedrock still stops him; his touch is unchanged [V].
- **Ghosts:** 20 lines, the two new ones present; the whisper is untouched [V].
- **Hyperreal cast:** turning it on live brings the Hyperreal mobs, the player model and the fist back. `tp:'hr'` with
  `tc:1` boots straight into the cast. A second click during a reload wins. A muted browser rig showed OG mobs and no
  fist with the cast off, and the Hyperreal cast and fist with it on, with no console errors.
- **Bug fixes:** `e_mobfree` (twin), `tC_smoke` (corpse cap 0), `p0_doorsite` (door and builds), `w_ships`
  (wand and unbreakable blocks), `w_saves` (entity stash).

## 6. Not tested, and known limits

- **Audio was not listened to** (agents test muted). The rewritten ghost lines are text only, and the whisper is unchanged
  [V].
- **Hyperreal on the real GPU** was not checked: agents render in software. It is the owner's look [P].
- On phone-sized windows, **Create New World overflows and scrolls** now that it has two more boxes. The shipped 6.9
  fails the same check, so this is not new [T].
- The Others' events and the Snail are random; the suites force the dice. How often they happen in real play is [P].

## 7. Guardrails

No permanent removal [V]. Worldgen untouched: og_trace 116/116 [T]. Ship physics, gravity, collisions and reference
frames untouched, except that the Snail and the Ship Wand now leave certain blocks alone; `w_ships` is green [T]. Every
6.9 fixture loads [T].

## 8. Playtest checklist for the owner

Play the dev build, `dist/dinglecraft_v6.10.html`, in your own browser. Tick a box once you have seen it, and note
anything off beside it. The Debug Menu is under Settings.

### A. The original configuration (20-30 minutes)

Setup: Settings, Texture pack Hyperreal, **Hyperreal Cast: On**. Create New World with **The Eternal Snail, Guilt Ghosts,
The Others and The Stage Door ticked**. Then Settings, Debug Menu, and raise the jump-scare slider (0.2% is plenty).

- [ ] Hyperreal mobs and AI players; an empty hand shows the fist; the camera key F shows the Dan model in third person.
- [ ] Jump scares fire.
- [ ] Underground at night: torches go out (a blackout), the twin appears, a note turns up. These are random, so allow a
  night or two.
- [ ] Kill a few mobs: a Guilt Ghost returns, the whisper plays, and the two new lines read well.
- [ ] The Snail comes. A Helm or Floor Magnet in his path stays whole; stone breaks; his touch kills.
- [ ] After 10 minutes of play the Stage Door appears, and not cut into anything you built nearby.
- [ ] Enter Puppet Purgatory: BLACKOUT, Felt Dan, the Purgatory cast in Hyperreal. Finish or abandon the run.
- [ ] Settings: Hyperreal Cast Off, then On, live. The mobs switch, and nothing else changes.
- [ ] Debug Menu: The Others off during a blackout ends it; on again brings it back.
- [ ] Save, quit and reload: the rules and the slider are as you left them.

### B. The focused configuration (20-30 minutes)

Setup: Settings, Texture pack Hyperreal, Hyperreal Cast left **Off** (the default). Create New World with the
defaults: the four boxes unticked.

- [ ] Hyperreal blocks and light, with the mobs, AI players and your hand in OG pixels (no fist).
- [ ] Two in-game nights, one of them underground: no blackouts, no twin, no notes, no jump scares.
- [ ] No Snail and no ghosts.
- [ ] 15 minutes or more of play: no Stage Door, and the compass does not offer one.
- [ ] Ships behave as before: select one with the Wand, lift it, steer it with the Helm, stand aboard on the Floor Magnet.
- [ ] Save and reload: the rules stay off. The Debug Menu shows The Others and The Stage Door off, and can turn them on.
- [ ] Overall: does this feel like the game you want as the default?

### C. An existing world (5 minutes)

- [ ] Open a world made before the cleanup. The Others and the Stage Door are on, the jump-scare slider is at 0, and a
  standing door still opens.

## 9. What this needs from the owner

1. The playtest above, with notes.
2. **Approval before Phase 3.** Phase 3 (the permanent removals, if any) has not started.
