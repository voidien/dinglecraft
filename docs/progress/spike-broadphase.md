## What changed (2026-12-09, spike-broadphase)

- Ship against ship, part 1 (`tools/spike/broad.mjs`): `pairs(bodies, dt, bp)`, a sweep-and-prune broadphase over
  each ship's box (centre of mass plus radius, swept by velocity and spin over `dt`). The order persists between calls,
  re-sorted by insertion; two sleeping ships never pair; no allocation a call once grown.
- Measured on skiff-sized bodies flying at random: 0.008 ms a call for 32 ships, 0.023 for 200, 0.16 for 1000.
- Tests: `tests/repo/r_spike.js`, 23 checks (2 new: brute-force equality over 200 moving ships for 60 frames; the swept
  box and sleeping pairs), each seen to fail with the sort, the sweep or the sleep rule broken (`tools/fault.mjs`).
- Next: the narrowphase (corners against the other ship's voxels, edge against face) and the solve.
