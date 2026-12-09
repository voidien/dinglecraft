## What changed (2026-12-09, spike-stairs)

- New bench `tools/spike/stairs.mjs`: random cube drops (4, 8, 16-cubes, 8 a cell, 10 s) onto toy 1:3, 1:4, 1:6 and flat
  staircases, on the custom ship body and on Rapier (when installed under `out/spike/`) from the same starts. No game
  boot; about 8 s. Listed in `docs/DEBUG_TOOLS.md`.
- Findings, in `docs/VOID_MODE_SPIKE.md` (step 4): at rest after 10 s, custom 61 of 96 before step 4, 70 now, Rapier 75.
  Rapier tumbles down 1:3 and 1:4 stairs as often, so most of the slope "rolling" is fair physics. The gap left is 1:6
  with big cubes (11 of 16 against 15). An energy probe found no energy put in by the solver (rises under 0.4 a frame
  per voxel, against about 800 from the drop), so the open cause is the corner-only contact, to be met again with
  ship against ship.
- No change to the body or the tests.
