## What changed (2026-12-10, ship-physics-browser)

- The ship body's cost in a browser, measured: the 32-ship scenarios of `docs/SHIP_PHYSICS.md` section 11.1 run in a
  blank page in headless Chrome 159 (muted, software WebGL, scratch files under `out/`) cost the same as in node 26 to
  within 10% (pile 1.33-1.52 ms a frame against 1.36-1.37; flight 0.32-0.35 against 0.34-0.35; collisions 0.21-0.23
  against 0.22). The two are not bit-identical (the pile sleeps at frame 928 against 926). The table, the limit and the
  Phase 4 budget in `docs/SHIP_PHYSICS.md` now say so. Still not measured: the body inside the game's frame, and the
  chunk loader's ceiling with the GPU upload.
- Docs only.
