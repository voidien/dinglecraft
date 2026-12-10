## What changed (2026-12-10, spike-split)

- `tools/spike/rigid.mjs`: `pieces(cells)`, a ship's cells in the pieces that touch face to face, the largest first
  (ties in the order of each piece's first cell), each piece in the cells' order. A flood fill over a dense grid of the
  cells' box.
- `tools/spike/world.mjs`: `reshapeShip` splits a ship whose cells no longer touch. The largest piece stays the ship
  (through `reshape`, so its index and pairs are kept); every other piece becomes a new body at the end of `w.bodies`,
  turned as the ship is, with its blocks' own velocities (v + ω × r) and the same ω, so momentum and angular momentum
  are kept. A joint end on the ship goes to the piece holding the cell centre nearest its anchor.
- `tests/repo/r_spike.js`: a new check. A spinning dumbbell losing its bar becomes two ships of 8 blocks whose blocks
  move 1.8e-15 and change speed 3.5e-15, 8.3 apart after 1 s; a dumbbell held at one end by a fixed joint loses its bar,
  the free half falls 10.1 and the held half stays, the joint on the held piece; and `pieces`' order. Seen to fail with
  no split, the new piece given the ship's velocity, no ω, the joint left on the ship, and the +z neighbour broken in
  `pieces` (`tools/fault.mjs`). 58 checks, about 2.7 s. The world bench's hash matches `main`.
- `docs/SHIP_PHYSICS.md`: section 1's table, the limits, 13.1 and section 14; `docs/VOID_MODE.md`'s Progress line.

## Decisions pending (for the owner)

- `sp-split-126`: a ship broken in two splits; its pieces keep their blocks' speeds and spin, the largest stays the ship,
  and a joint goes with the piece it anchors to. Undo keeps a broken ship as one body (as before #126).
