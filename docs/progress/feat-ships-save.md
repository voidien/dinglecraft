## What changed (2026-12-10, feat-ships-save)

- Void Mode Phase 4, stage 5 (the owner's answer: ships are saved with the world from the first playable PR). `snapshot()`
  gains `...shipSaveFields()`, which writes `save.ships` only while ships exist, so a world without one saves exactly as
  before and every older save, Dan's 6.9 worlds included, loads with none. `applySave` calls `shipLoad(d)` after
  `resetWorld`. Each ship saves its dimension, the body's centre, turn, velocity and spin at full precision, its sleeping
  island's number (ships asleep together wake together after a load), and its blocks as 4-byte records (i, j, k, id) in
  base64 (`shipB64`, no browser API needed): a 3x3x3 ship is under 600 characters, a 4,096-block one about 22 KB. An
  entry that does not read is skipped, never thrown on. `shipLift`'s end became `shipAdd(dim, grid, body)`, shared
  with the load. `shipTick` holds a dimension's ships while an awake one is over a chunk not loaded yet (right after a
  load), so it never falls through terrain that is still to come.
- `tests/world/w_ships.js` grows from 21 to 34 checks: no field without ships, the base64 round trip, two ships (one
  asleep, one falling) saved and loaded with the same blocks, state and meshes, the holes they left still in the world,
  the falling one landing on the other after the load, one island number saved and one island rebuilt, a save without
  ships loading none, a bad entry skipped, and the hold right after a load. Seen to fail with the field left out, the
  field written when empty, the load left out, the island not rebuilt, each sleeper numbered alone, the velocity not
  restored, and the hold removed.
- Docs: `docs/SHIP_PHYSICS.md` section 14, `docs/VOID_MODE.md` Progress.

## Decisions pending (for the owner)

- `p4-ship-save-format` (Running Decisions page): ships are saved as `save.ships`, only while ships exist; each keeps its
  dimension, the body's state at full precision, its island's number and its blocks as base64 4-byte records. After a
  load a dimension's ships hold still until the chunks under them are loaded. Default kept.
