## What changed (2026-12-10, fix-ships-aboard-deck-height)

- `tools/qa/ships/aboard_qa.mjs` (#146) and `tests/world/w_ships.js` section 8 (#147) put the player at ship y 1.01,
  inside the deck: a ship's grid starts at layer 1, so the deck's top is at ship y 2 (section 7 already used 2). Embedded
  in the deck, every move collides, so both still passed while checking a player stuck in the planks. Both now put the
  player at 2.01 and check y 2 (the pillar view at 5.01). Found by a probe that sneaked toward the deck's edge and never
  moved; on the deck, sneaking stops at the edge as it does on the ground.
- The rig's screenshots now show the eye at the right height (the Helm at the player's feet). The Hyperreal magnet's
  "nearly black" sides, an idea in #146's note, were the camera inside the deck: that idea is withdrawn from the note
  before it was ever folded.
- `w_ships` 73 of 73, 3 runs; section 8 still seen to fail with `shipLoad` dropping the ship's turn. The rig 11 of 11.

## Decisions pending (for the owner)

- None
