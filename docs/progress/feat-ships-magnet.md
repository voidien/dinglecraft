## What changed (2026-12-10, feat-ships-magnet)

- Void Mode Phase 4, stage 5: standing aboard, the owner's answers "a gravity plate block; its field also switches the
  player into ship coordinates" (`d1209-vm-gravity-aboard`) and its name, the Floor Magnet (`d1209-vm-name-plate`). New
  `src/ships/sh_magnet.js`, after `sh_helm.js` in `src/ORDER.txt`: block 218 (`B.SHIP_MAGNET`, "Floor Magnet",
  hardness 3, pick, no recipe), with two tiles (`sh_mag_t`, `sh_mag_s`: a steel plate with a red horseshoe magnet on
  top, a red band on the sides) registered at boot by `shipTiles()` right after the Helm's, seeded by tile name.
- A ship holding a Floor Magnet has a field (`shipMagField`, worked out once per ship): its blocks' box, 2 blocks wider
  on each side, 3 taller and 1 below. While the player stands in it, `updatePlayer`'s move (one call,
  `shipMoveAboard`) is the game's own `moveBody` in ship space against `shipAboardSrc`: the ship's block in a cell, the
  world's block at the cell's centre elsewhere. After the ships step, `shipAboardSeat` (in `shipTick`, after the
  Helm's seat) puts the player back at their place in ship space, turns their yaw with the ship's heading and updates
  the camera. Their velocity in the field is relative to the ship: the ship's is taken off on the way in and given back
  on the way out. Anything else that moves the player (a teleport, a dimension change, a ride) ends it, as does
  `shipClearAll`.
- The Helm: letting go is now allowed anywhere over a ship with a Floor Magnet (still "Land first" without one), and the
  pilot keeps the ship's velocity on letting go.
- Hot spots, under the owner's Phase 4 go (no orchestrator): `src/ORDER.txt` gains `ships/sh_magnet.js`; the ID ledger
  (`docs/ARCHITECTURE.md` section 7) records block 218 and its two boot tiles; `html/dom/help.html`'s Helm row names
  the Floor Magnet. Core call site: `updatePlayer` (the move and `rampSnap` run only outside a field). Patch-note
  fragment: `docs/patch-notes/feat-ships-magnet.md`.
- Pins moved with the ledger, each still strict: `tests/creativity/c_static.js` (218 was a creativity spare; the boot
  tiles after the creativity ones), `tests/purgatory/p2_static.js` and `tests/malgorath/m_static.js` (the tile count and
  the free block ids). `tests/fixtures/mesh_golden.json` re-recorded for its all-ids chunk only (158 ids then, 159 now).
- `tests/world/w_ships.js` grows from 58 to 71 checks: the block and its tiles; the field's box; standing on the deck;
  stopped by the Helm on the deck; carried by a move and by a turn (yaw too); taking the Helm from aboard; letting go in
  the air with a magnet; the velocity taken off and given back; walking off the edge and out of the field; no field
  without a magnet; a magnet ship with no Helm falling and landing with the player on it, unhurt; `shipClearAll`.
  Seen to fail (`tools/fault.mjs`) with: the `updatePlayer` call removed, the seat removed, the field's magnet check
  removed, the ship's velocity not taken off, not given back, the yaw step zeroed, the ship's own blocks ignored, letting
  go refused anyway, `shipClearAll` keeping it, the field 1 block narrower, the kept place ignored, the tiles not
  registered.

## Decisions pending (for the owner)

- `p4-magnet-name-id` (Running Decisions page): block id 218 (the next free; a creativity spare), no recipe (creative
  only, as the Helm and the wand), its look (a red horseshoe magnet on a steel plate), hardness 3 with a pick.
- `p4-magnet-field`: one Floor Magnet anywhere aboard gives the whole ship a field (its box, 2 wider each side, 3 taller,
  1 below), rather than a radius around each magnet.
- `p4-magnet-gravity`: gravity aboard stays the world's (down), not the ship's floor; the same for an upright ship, which
  a Helm keeps upright. Inside the field the world collides only through the ship's grid cells sampled at their centres.
- `p4-magnet-momentum`: in the field the player's velocity is their own against the ship; stepping or falling out gives
  them the ship's velocity back.
- `p4-helm-let-go-magnet`: with a Floor Magnet aboard the pilot can let go of the Helm anywhere (it changes
  `p4-helm-land-first`, which still holds for a ship with none).
