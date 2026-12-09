## The bench on the GPU, in a window (2026-12-09, bench-headed)

- `tools/qa/chrome.sh`: `DC_HEADED=1` drops `--headless=new` (still `--mute-audio`, always). On Linux with neither
  `DISPLAY` nor `WAYLAND_DISPLAY` it exits 2 and starts nothing; any value but 0 or 1 exits 2. The empty flag list is
  expanded so that bash 3.2 (macOS) under `set -u` accepts it.
- `tools/bench/heavy.mjs`: `launch(port, server, profile, env)` hands extra env to `chrome.sh`.
- `tools/bench/bench.mjs --headed` (the owner's run; agents have no display):
  - it needs `--launch`, and launches with `DC_GL=gpu DC_HEADED=1`;
  - its frame medians are saved to and compared with `out/bench/baseline.gpu.local.json` (`timeBaselineFile()` in
    `report.mjs`), never the headless baseline;
  - it refuses `--bless-counts`: the committed counts stay those of the usual headless run;
  - `result.mode` is `headed-gpu` (else `headless`). The summary says "Headed, on the GPU" instead of "CPU time only",
    and gives each scenario's GPU wait per frame (the `gl.finish()` drain, which stays outside the frame time).
- Tests: `tests/repo/r_bench.js` 50 → 57 (`--headed` without `--launch` and with `--bless-counts` exit 2 before the lock;
  the GPU baseline file; the headed and headless summaries; the launch env, the mode and the baseline wiring; `heavy.mjs`
  passing env). `tests/repo/r_chrome.js` 15 → 19, with its fake Chrome (a window with a display, still muted;
  `DC_HEADED=0` headless; no display: exit 2 and nothing started; an unknown value refused). Seen to fail: each of
  the eight pieces broken in turn fails its check.
- Not run: a real headed GPU run, as this machine's agent shells have no display. The owner's first
  `node tools/bench/bench.mjs --launch --headed --save-baseline` sets the GPU baseline.
- Docs: `docs/DEBUG_TOOLS.md` (bench and chrome.sh lines), `docs/QA.md` (the `chrome.sh` bullet).
- Closes: d1208-bench-gpu
