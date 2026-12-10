## What changed (2026-12-10, stairs-frames)

- `tools/spike/stairs.mjs` takes `--frames N` (600, 10 s, by default), so a drop slow to settle can be told from one
  that keeps sliding.
- The 1:6 stairs gap in `docs/SHIP_PHYSICS.md` was time, not a fault: within 20 s every custom drop on 1:6 rests, as
  on Rapier, and over all 96 drops the custom body has 84 at rest against Rapier's 78 (87 against 78 at 30 s). The step
  4 tables and the limits section say so. Terrain points (a step edge's lattice points inside a ship) were tried and did
  worse (62 of 96 against 70 at 10 s, jittering without warm starts); they are not in the code.
