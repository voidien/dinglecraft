## What changed (2026-12-10, test-ships-save-aboard)

- `tests/world/w_ships.js` gains section 8 (71 to 73 checks): a save made while standing aboard a turned Helm ship with
  a Floor Magnet loads with the player standing on the same place on the loaded ship's deck (0.0045 blocks off, the
  save's rounding), at the same height and unhurt. Probed first by hand: the game already does this (the player's world
  position and the ship's pose are both saved, and the field takes the player back on the first moves after the load);
  nothing pinned it. Seen to fail (`tools/fault.mjs`) with `shipLoad` dropping the ship's turn (1.227 blocks off).
- Passed 3 runs of 3 here.

## Decisions pending (for the owner)

- None
