# Browser QA (always muted)

The Node suites prove behaviour. Some things only show up in a real browser with real WebGL: how Hyperreal looks, frame
times, shader compiles, the title logo. This page is how to look at the game in a browser **without anyone hearing it**.

## The mute rule

Somebody might be at the computer you are testing on. Every browser session, every time:

1. Launch Chrome with `--mute-audio`.
2. Before the page's own scripts run, merge `{snd:0, mus:0, tp:'og'}` into `localStorage['vx_vox_settings']` (merge,
   never wipe: it holds the player's other settings).
3. After load, and after every evaluation that might create audio: `soundOn=false; if(AC)AC.suspend()`.
4. Never switch Sound or Music on, never click the sound settings, never "just check one sound".

Audio is verified **offline**: the audio suites (`c2_audio`, `m2_audio`) render every sound in Node and measure pitch,
timing, loudness and clicks, and the parity rigs render the build's sounds through an `OfflineAudioContext` in the muted
browser and compare them with the Node render. Debug → "Malgorath: sounds" exists for a human who wants to listen.

## Your own browser and server

- Use **your own** headless Chrome on **your own** debugging port and a profile folder of your own, never someone's
  everyday browser. `tools/worktree.sh ports` prints this checkout's pair (Chrome, then the server at +100), handed out
  once from 9300-9399 and kept; `tools/worktree.sh add <name>` makes a worktree for a second session with a pair of its
  own. Built-in editor browser panes usually have no WebGL; check `WebGL2` first.
- Serve the repo with `node scripts/serve.mjs --port <port+100>` (or `npm run serve` for the default 8643). It sends
  `Cache-Control: no-store`, so Chrome never shows you an old build. With any other static server, add `?b=<timestamp>`
  to the URL or disable the cache over the devtools protocol.
- `tools/qa/chrome.sh <port> [profile-dir]` starts headless Chrome muted with the right flags (software WebGL on Linux, no background
  throttling, 1280×720), with its profile in `out/qa/chrome_<port>` unless you give one. It prints Chrome's PID: stop it
  with `kill <pid>` when you are done. It finds the browser itself: `CHROME` if set, else the macOS app, Playwright's
  newest Chromium (`npx playwright install chromium`), then `google-chrome` or `chromium` on PATH (`chrome.sh --which`
  prints its pick). `DC_GL=soft` renders in software (SwiftShader: the same picture on any machine; the default on
  Linux, what agents use), `DC_GL=gpu` on the GPU (the default on macOS). `DC_HEADED=1` opens a window instead (still
  muted; on Linux it needs `DISPLAY` or `WAYLAND_DISPLAY`, or it exits 2): the owner's GPU runs, such as
  `node tools/bench/bench.mjs --launch --headed`. Agents have no display and stay headless.
- `tools/qa/lib/cdp.mjs` is the shared devtools-protocol driver. It does the mute injection on every new document,
  re-mutes after every evaluation, freezes `requestAnimationFrame` from the page's first line (so stepping frames with
  `__vox.frameStep` does not stack up animation loops), points `window.__DINGLE_BRAIN` at a dead port so no AI call is
  ever made, and has `restoreOG()`.

## The quick check

```
npm run build
node tools/qa/boot_check.mjs --launch --port <your port>      # starts and stops its own muted Chrome and server
node tools/qa/boot_check.mjs --port <your port>               # or use the Chrome + server you already started
node tools/qa/windows_check.mjs --browser chrome|edge         # DINGLECRAFT.html from file://, like a double-click (CI runs it
                                                              # on Windows: .github/workflows/windows.yml)
```

`boot_check.mjs` opens `dist/dinglecraft_v<VER>.html` muted, checks WebGL2, three r128, `__vox`, `GAME_VERSION` and that
sound is off, starts an OG world and checks it really renders, switches Hyperreal on and back, and requires zero console
errors throughout. Screenshots and a summary go to `out/qa/boot_check_<time>/`, and the texture pack is put back to OG.
`--build`, `--out` and `--no-hr` are in its header.

## The rigs

The feature rigs from each update live under `tools/qa/<area>/` (texture packs, purgatory, creativity, Malgorath). Each
one's header says what it does, its default port, and its options. They default to the current `dist/` html and write
to `out/qa/<rig>_<time>/`. The bigger ones:

- **texture packs:** in-page scripts for OG parity round trips (OG → Hyperreal → OG must give identical pixels), a 5×6
  photo contact sheet of showcase sites, light and cast checks;
- **purgatory:** the entry ritual, items, bots, the full play session (replays the test pilot's route in a real browser),
  boss and cast photo rigs, Hyperreal performance;
- **creativity:** the end-to-end rig (paint, hang, break, compose, jukebox, save and reload, both packs, the purgatory
  trunk), plus focused painting and music rigs;
- **Malgorath:** the whole fight end to end with per-attack shots and frame timing, a death-reload-checkpoint rig, the
  audio parity render, the Bite, the model and his Hyperreal skin.

Contact sheets are 5×6 tiles, so thirty frames can be judged at once.

- **UI (Release 1.0):** `node tools/qa/ui/ui_qa.mjs --launch --port <p>` opens the title, the HUD, every modal, chat,
  toasts, a boss bar, a creativity editor and the bot panel at 1280x720, 1920x1080 and 2560x1440 at every UI scale, measures
  that every panel sits inside the window without overlaps (a toast over every title view and menu; F3 and the player list
  in the HUD pairs), and writes 5x6 sheets (its header has the options).

Release 1.0 cleared the old known misses: `creativity/cz_qa.mjs`'s patch-notes step (it opens the retired, hidden panel
through `openPatch()` to read `PATCH_LOG`; players cannot reach it) and `release_qa.mjs` read the current
version and its public label (`RELEASE_LABEL`) instead of expecting v6.2 text, and `malgorath/m4_hr_qa.mjs`'s haze-ratio and
moving-hand thresholds were calibrated on the shipped v6.3 file and on game 6.4 (same Malgorath art; the M4-era thresholds
missed on both): it now passes 10 of 10. `texpacks/tC_browser.js` knows the alien has no Hyperreal model any more (21 of 21).
The purgatory photo rigs (`boss_rig.js`, `cast_pg.js`, `photo_pg.js`) write their sheets under `$DC_OUT_DIR/qa/sheets`
when it is set (else `out/qa/sheets`), so lanes working at once do not overwrite each other's sheets.

## The CPU bench

`npm run bench -- --launch` (`tools/bench/bench.mjs`) measures where the game spends CPU time, muted, on this machine. It
is one heavy job: it takes the same lock as `tools/verify.sh`, and it never runs in CI. Each scenario in
`tools/bench/scenarios.mjs` (idle, flying into new terrain, a mob crowd, midnight torches, Hyperreal at each tier,
Purgatory) gets a fresh page, a seeded world and a fixed 40 ms clock, waits for render distance to be built, warms up,
then runs two passes: one timing the frame loop's systems (each direct callee of `frame()`, wrapped from outside, so no
game code changes) and the chunk work per call, and one under Chrome's CPU profiler, rolled up by source file through the
build's line map. `--only a,b` picks scenarios; `--frames N` sets the pass length (300).

- **Software WebGL.** Agents render with SwiftShader, so only CPU time means anything. Frames are paced with
  `gl.finish()` between them, outside the timing. A frame over 250 ms spent mostly inside rendering is a
  software-renderer stall (it builds a GPU pipeline the first time a new render state is drawn, which takes seconds) and
  is listed and left out; a slow frame in game code stays in. In the profile, native WebGL calls are their own area, and
  the game's own share is given as a share of JavaScript.
- **Baselines.** The counts of the settled scenarios (draw calls, triangles, chunks, geometries, textures) are the same on
  any machine within a little noise, so they are committed in `tools/bench/baseline.json` (`--bless-counts` rewrites
  it) and flagged past 2%. Timings belong to one machine: `--save-baseline` writes `out/bench/baseline.local.json`, and
  the frame median is flagged past 15%.
- **Output.** `out/bench/<time>/result.json` and `summary.md`; `node tools/bench/report.mjs <result.json>` redoes the
  summary. `tests/repo/r_bench.js` checks the arithmetic and the scenario list without a browser.

## The memory soak

`npm run soak -- --launch` (`tools/bench/soak.mjs`) looks for memory the game never gives back. It uses one page and
never reloads it, so nothing is lost between rounds. On the bench's seeded world and fixed clock it plays the same round
again and again (`--rounds N`, 8 by default, 40 at most). A round flies 20 chunks out and back, visits the Nether, the
Aether and Puppet Purgatory, turns Hyperreal tier 0 on and off, spawns and kills 30 mobs, and saves and reloads the
world. A phase that throws is listed and skipped. One round takes about 45 s here. It is one heavy job (the same lock,
shared with the bench through `tools/bench/heavy.mjs`) and never runs in CI.

- **What it reads.** After every round it forces a garbage collection, then reads:
  - the JS heap;
  - three.js memory (geometries, textures, programs);
  - scene nodes, entities, chunks and DOM nodes;
  - the size of every top-level `Map`, `Set` and empty array the game declares. These are found in `src/` in ORDER
    order (`report.mjs` `collections()`), so a new system is covered without editing the tool.

  Heap figures without a forced collection count garbage too: the bench's heap column climbs from page to page for
  that reason.
- **The leak rule** (`report.mjs` `growth()`). Rounds 0 and 1 are warm-up: caches fill and shaders compile. After
  them, a value that rises in at least three steps of four, by 2 MB of heap or 3 of a count overall, is a probable
  leak. A cache that fills and stays, or a count that goes up and down with what is near, is not.
- **Output.** `out/bench/<time>/soak.json` (every reading, every round) and `soak.md` (the probable leaks, then a
  table of the main readings per round). `tests/repo/r_bench.js` checks the discovery, the rule, the summary and the
  page code without a browser.

## Rules of thumb

- **Put `tp:'og'` back** when you finish. `vx_vox_settings` is shared by every page on the same origin, so a saved
  Hyperreal setting makes every later page on that origin boot into Hyperreal.
- **All versions on one origin share one world list.** Test in your own worlds; do not open the player's worlds.
- **Never point a rig at the brain.** It spends real money ([BRAIN.md](BRAIN.md)).
- **Stepping a live page:** `__vox.frameStep` calls `frame()`, which re-arms `requestAnimationFrame`. Freeze rAF (the
  shared driver does) or you will run several game loops at once.
- **Judge Hyperreal on a full build** in a real GPU browser, at more than one quality tier.
- Some rigs need Python with Pillow for contact sheets (`tools/requirements.txt`).
