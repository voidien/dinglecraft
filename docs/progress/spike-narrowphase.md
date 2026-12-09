## What changed (2026-12-09, spike-narrowphase)

- Ship against ship, part 2 (`tools/spike/broad.mjs`): `contacts(a, b, out)`, each ship's corners in the other's
  voxels, taken into that ship's grid and met with `penInto` (now exported from `rigid.mjs`) on a dense voxel grid built
  once a shape. Normals point from b toward a; depth as for the terrain.
- Measured: two overlapping skiffs, 136 contacts, 0.018 ms a pair.
- Tests: `tests/repo/r_spike.js`, 27 checks (4 new: side contact with both ships' corners, apart, a turned cube's edge
  on a turned cube, a cube on a turned L), each seen to fail with the flip, b's rotation, the normal's rotation or b's
  corners broken (`tools/fault.mjs`).
- Known gap: a corner exactly on the other ship's side boundary takes a sideways face at depth 0, as on the terrain
  before the motion rule; the solve will pick by relative motion. Edge against face is not seen yet. Next: the solve.
