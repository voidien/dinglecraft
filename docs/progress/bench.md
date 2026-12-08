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

## Ideas for the owner

- (d1208-bench-gpu) **A GPU bench run in a window**: the same scenarios on the real GPU (a new `--headed` option, run
  by the owner), so Hyperreal's tiers get real numbers. Only the owner's machine can do it.
- (d1208-mesher-rebuild) **Rebuild the chunk mesher** first: a greedy mesher or a face-visibility pass over a flat
  padded copy of the chunk would cut `faceVisible`'s per-face neighbour lookups. Measure with `npm run bench -- --only
  walk` before and after.
