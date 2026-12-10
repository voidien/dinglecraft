## What changed (2026-12-10, spike-reshape)

- `tools/spike/rigid.mjs`: `reshape(b, cells)`, for a block placed or broken aboard. It rebuilds the ship's `shape` and
  keeps the ship where it is: the position moves with the centre of mass, the velocity becomes the new centre's
  (v + ω × Δ), ω is kept (a placed block is taken to move with the ship), the per-corner buffers start again and the
  ship wakes. No cells left returns null. `tools/spike/world.mjs`: `reshapeShip(w, b, cells)` also moves the ship's
  joint anchors by −Δ, drops its pairs' memory and wakes its island.
- Measured: `shape` costs 9.6 ms for a solid 16×16×16 ship (4,096 blocks), 4.3 ms for its hull, 1.8 ms for a 526-block
  hull with ribs, 0.07 ms for a 3-cube. The world step is unchanged: the same results to the last digit (the bench hash)
  and the same cost.
- `tests/repo/r_spike.js`: a new check. A spinning 3-cube losing a corner keeps every other block where it was and as
  fast (to 1e-15), a fixed joint holds across a 2-cube growing to 12 blocks (error 0.0007), and a beam asleep on a pillar
  tips off when a column goes on one end. Seen to fail without the centre's move, without ω × Δ, without the anchors'
  move, and with nothing woken (`tools/fault.mjs`). The pair memory's reset is not covered by a fault. 56 checks.
- `docs/SHIP_PHYSICS.md`: section 1's table, the limits (the rebuild's cost; a ship broken in two is not split), 13.1,
  section 14 (a ship's blocks, and a new open choice). `docs/VOID_MODE.md`: the Progress line.

## Decisions pending (for the owner)

- `sp-reshape-124`: a block placed aboard moves with the ship (ω and the blocks' speeds kept), rather than slowing it
  as a block at rest would (momentum kept). Undo keeps momentum instead. Either way it is a Phase 4 choice too, listed in
  `docs/SHIP_PHYSICS.md` section 14.
