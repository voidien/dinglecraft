## What changed (2026-12-10, fix-ships-aboard-world-ground)

- Bug in the Floor Magnet (#144): inside a ship's field the world collided only through the ship's grid, each empty cell
  reading the world's block at the cell's centre. Beside a ship that had landed turned, the grid's cells do not line up
  with the world's, and a player standing on the ground in the field sank into it (up to 0.475 blocks in
  `w_ships`; found by a probe after the stretch's browser look).
- `src/ships/sh_magnet.js`: `shipMoveAboard` now runs the game's `moveBody` twice: in ship space against the ship's own
  blocks (`shipAboardSrc` gives only those now), then that move, turned into world space, against the world's blocks.
  The velocity each pass stops is stopped; on the ground means on either. Sneaking holds the player on whichever they
  stand on: the ship's pass sneaks unless the world holds them, the world's pass unless the ship does. The kept place
  aboard is the world result taken back into ship space.
- `tests/world/w_ships.js` section 9 (73 to 75 checks): on the ground at five spots in a landed, turned magnet ship's
  field, the player stands on the ground (within 0.01, never below); sneaking to the edge of a hovering ship's deck
  stops them there. Seen to fail (`tools/fault.mjs`): the first on the old code (-0.475) and with the world pass
  removed, the second with the ship's pass not sneaking. 3 runs of 3; `tools/qa/ships/aboard_qa.mjs` 11 of 11.
- `docs/SHIP_PHYSICS.md` section 14 says how the move works now. Left as it is: on a ship without a Helm that came to
  rest tilted, gravity stays the world's, so its deck is a slope (ship-down gravity is already on the list for the
  owner).

## Decisions pending (for the owner)

- `p4-magnet-two-pass` (Running Decisions page): the world collides in world space aboard, in a second pass, instead of
  through the ship's cells; it replaces the last sentence of `p4-magnet-gravity` (the cells sampled at their centres).
