# Debug tools

Every debug tool in the repository, in one place. `tests/repo/r_debugtools.js` fails when a file under `tools/qa/` or
`tools/bench/` is not named here, or when a file named here is gone. Each tool's header has its options; read it before
a run. Browser tools are muted and need your own Chrome and server (`docs/QA.md`); one heavy job per machine.

## In the game

- **The debug menu** (PART 27, `src/ui/p27_debug_gamerules_settings.js`, `openDbgm()`): the game rules (`GR`: god mode,
  keep inventory, mob spawning, day cycle, instant kill, frozen mobs and more), remembered with the settings.
- **The F3 line** (`debugOn`, toggled in `src/ui/p06b_input.js`): position, chunk and frame numbers over the HUD.
- **`__vox`** (`src/boot/export_boot.js`) and each update's export object (`TPEX`, `PGEX`, `CREX`, `MGEX`): the names
  tests and rigs drive, including `frameStep` for frames by hand.

## In the suites (`docs/TESTING.md`)

- **The probe protocol**: a temporary `if(typeof __xProbe!=='undefined')__xProbe({...});` in the code, `global.__xProbe`
  in the test, every probe removed before a commit (CLAUDE.md section 6).
- **`DC_BUILD`**: run a suite against another build, such as a broken prototype under `out/`, to see it fail.
- **`boot.detClock(V)`**: a fixed clock for long, timing-sensitive runs (the chunk mesher has an 8 ms budget per frame).
- **The jitter clock** (`tests/lib/jitter.js`, `scripts/gate.mjs --jitter N`): suites on a seeded, drifting
  `performance.now()`, to find one that leans on the real clock; `DC_JITTER=<seed>,<ms>` reruns one seed.
- **The seed preload** (`tests/lib/seed.js`): `DC_SEED=<n>` replaces `Math.random` with a seeded generator, so an
  unseeded suite draws the same numbers each run; `--jitter N` passes each seed to both preloads, and its reproduce
  line carries both.
- **The mod fake engine** (`tests/lib/mod_engine.js`): runs a Claude Code mod's real `register.ts` in node, with `on`,
  `fire()` and a `$` whose unknown members throw; `tests/repo/r_dcguard.js` drives the guard mod's hooks with it.
- **og_trace** (`tests/texpacks/og_trace.js`): the OG game against its golden recordings.
- **The leak suites**: `tests/entities/e_mobfree.js` (a dead mob frees its body), `tests/entities/e_soak.js` (rounds of
  play headless; names what grew).

## Performance (`tools/bench/`, `docs/QA.md`)

- `bench.mjs`: the CPU bench of a built html, by system, file and function (`npm run bench`). `--headed --launch` is the
  owner's run in a window on the GPU, with its own time baseline (agents have no display).
- `scenarios.mjs`: what the bench measures, as in-page code.
- `report.mjs`: a bench run as a ranked summary, compared with the baselines (`baseline.json`).
- `soak.mjs`: the memory soak, round after round on one page (`npm run soak`).
- `heavy.mjs`: what the heavy browser tools share: the one-job lock, cleanup, `--launch`.
- `tools/spike/ship.mjs`: the Void Mode physics spike, headless: ship drops, rams, flight and a 32-ship fleet on the custom body
  (`tools/spike/rigid.mjs`) and on Rapier (installed only under `out/spike/`), and the chunk loader's speed ceiling
  (`docs/VOID_MODE_SPIKE.md`).
- `tools/spike/stairs.mjs`: random cube drops onto toy staircases, the custom body against Rapier from the same starts (how many come to rest; `--frames N` for longer drops)
- `tools/spike/bench32.mjs`: the 32-ship physics bench in toy worlds (a pile in a pit, flight, head-on collisions), mean and p99 ms a frame and the frame the pile sleeps; `--base <dir>` runs another checkout's modules beside it for before and after (`docs/SHIP_PHYSICS.md` 11.1)

## Browser QA (`tools/qa/`)

- `chrome.sh`: your own headless Chrome, muted, software WebGL by default (`DC_GL`); `DC_HEADED=1` for a window.
- `boot_check.mjs`: the first check after a build: boots a built html and checks the page.
- `windows_check.mjs`: plays `DINGLECRAFT.html` from a `file://` page, for the Windows runner.
- `lib/cdp.mjs`: the shared CDP client every rig uses; `lib/paths.mjs`: the rigs' repo paths.
- `preview/`: static preview pages (`diorama.html`, `pg_hr_preview.html`), not run by any check.

### Creativity (`tools/qa/creativity/`)

- `crea_qa.mjs`: the update's main rig. `c1_paint_qa.mjs`: paintings with real input. `c2_qa.mjs`: the record player,
  the music editor and the jukebox. `cz_qa.mjs`: the end-to-end session in both packs. `cz_audio.js`: offline analysis
  of a song composed in the browser. `release_qa.mjs`: a short smoke of a built html in one pack.
  `release_sheet.py`: its contact sheet.

### Malgorath (`tools/qa/malgorath/`)

- `m1_bite_qa.mjs`: the Bite in every layout, both packs. `m3_form.mjs`: the form gate sheets. `m3_game.mjs`: the
  model and effects in the game. `m3_scenes.mjs`: the four scenes. `m3_lib.mjs`: the old name of `lib/cdp.mjs`.
  `m4_hr_qa.mjs`: Malgorath in Hyperreal. `mz_qa.mjs`: the whole fight, one pack per run. `mz_reload.mjs`: across a
  death and a real reload. `mz_audio_parity.mjs`: the offline audio parity render.
- Contact sheets: `m3_sheet.py`, `m4_sheet.py` (with luminance metrics), `mz_sheet.py`.

### Puppet Purgatory (`tools/qa/purgatory/`)

- `cdp_pg.mjs`: its own small CDP driver. `photo_pg.js`: 30 views of the stage. `entry_rig.mjs`: the door, the ritual,
  the entry cutscene and the results card. `items_rig.mjs`: every block, icon, recipe and gear piece.
  `items_world_rig.mjs`: those items on the real stage. `cast_pg.js`: the cast idle and attacking. `boss_rig.js`: the
  headliners and the Strike. `bots_rig.mjs`: the AI players' round trip. `play_session.mjs`: a brain-off play session.
- Hyperreal: `p7_boss_hr.js` (contact sheets), `p7_perf.js` (draw calls and CPU), `p7_pg_parity.js` (OG to Hyperreal and
  back). `p2_sheet.py`: contact sheets from a rig's `index.json`.

### Ships (`tools/qa/ships/`)

- `aboard_qa.mjs`: standing aboard a ship (the Helm, the Floor Magnet): a magnet ship lifted, moved and turned with the
  player on its deck, frame-by-frame checks that they stay aboard, and views in OG and Hyperreal.

### Texture packs (`tools/qa/texpacks/`)

- `og_parity.js`: OG parity round trips in the page. `photo_rig.js`: the showcase contact sheet. `tB_browser.js`: the
  light module on real three.js. `tC_browser.js`: the Hyperreal cast on real three.js.

### UI (`tools/qa/ui/`)

- `ui_qa.mjs`: the title menu and the UI scale at several window sizes. `ui_sheet.py`: its contact sheets.
