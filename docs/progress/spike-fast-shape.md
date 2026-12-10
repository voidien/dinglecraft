## What changed (2026-12-10, spike-fast-shape)

- `tools/spike/rigid.mjs`: `shape` looks cells and corners up in dense arrays over the cells' box (the cells with a
  border of air, the corners on its lattice, numbered as first met) instead of by string. A solid 16-cube builds in
  1.1 ms against 9.6, its hull in 0.6 against 4.3, a 526-block hull with ribs in 0.26 against 1.8, so `reshape` (#124)
  on a big ship costs a fifteenth of a frame. The shape's string set and `key` give way to `solid(i, j, k)`, which
  `shipSource` now asks.
- Same results: on 305 shapes (cubes, a hull, 300 random ships) every corner, normal, flat mark, the inertia, centre
  and radius match the old build bit for bit, and the world bench's hash matches `main` to the last digit.
- `tests/repo/r_spike.js`: a new check, 300 random ships against a plain build keyed by strings (corners, normals and
  flat marks, in order) and `solid` within 3 cells of the box. Seen to fail with a wrong lattice index, a wrong buried
  test, a wrong exposed face and `solid` unbounded (`tools/fault.mjs`). 57 checks, about 2.7 s.
- `docs/SHIP_PHYSICS.md`: section 3 (the box, `solid`, the build), the limits' rebuild cost, section 14, 13.1 and
  section 1's table.

## Decisions pending (for the owner)

- `sp-fast-shape-125`: `shape` built with dense arrays, `has`/`key` replaced by `solid`. Undo restores the string
  build (the old code is in git).
