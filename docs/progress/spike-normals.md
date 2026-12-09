## What changed (2026-12-09, spike-normals)

- Step 3 of growing the custom ship body: the way out of a solid cell follows the corner's motion
  (`tools/spike/rigid.mjs`). A corner keeps the face it held the substep before while that face is open; a new contact
  takes the face it came in through; only then the nearest open face. `penFrom` exposes it to tests.
- Why: a corner on a cell's side boundary, as on any ship flying level on the grid, landing on a step top took the riser
  beside it (depth 0) as its way out and pushed sideways, and friction threw the ship: a level 4-cube landing on a step
  edge left at 18.8 blocks/s. Now 5.4, and on a toy 1:2 staircase it slides 42 blocks instead of 248. The bench's walls,
  fleet, drops and player aboard are unchanged.
- Tests: `tests/repo/r_spike.js`, 19 checks (4 new: the riser as nearest face, the entry face, the held face, the
  landing), seen to fail with the rule removed and with the held face removed (`tools/fault.mjs`).
- Still open: friction on slopes. A 16-cube settled on a 1:4 staircase has 17 of its 41 contacts on riser normals,
  pushing downhill, with friction at its limit on 34; random drops on 1:3 to 1:6 stairs are within noise of before.
  The cause is corner-only contact at step edges; the likely fix is the ship's own face normal for edge contacts. Next.
