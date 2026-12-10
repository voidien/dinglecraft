## What changed (2026-12-10, feat-ships-wand)

- Void Mode Phase 4, stage 4 (first half): the Ship Wand, the owner's answer "a wand selects the region that becomes a
  ship". New `src/ships/sh_wand.js`, after `sh_ships.js` in `src/ORDER.txt`: item 366 (`IT.SHIP_WAND`), one to a stack,
  with its own icon painter (`ipaint`) and the stick as its held model. Its `puse`: a right-click on a block sets one
  corner, one on another block the opposite corner (a side over 64 is refused there, the first corner kept), and one on
  a block inside the box lifts it with `shipLift`, saying why when it cannot (too big, too many blocks, a block with
  contents, nothing solid, not loaded). A right-click outside the box starts a new one; sneak + right-click clears it.
  The box is drawn as faint glass, one mesh made on first use; `shipClearAll` (a new world, a load) clears it.
  Nothing runs per frame.
- Hot spots, under the owner's Phase 4 go (no orchestrator): `src/ORDER.txt` gains `ships/sh_wand.js`; the ID ledger
  (`docs/ARCHITECTURE.md` section 7) records item 366 and moves the next free item id to 367; `html/dom/help.html` gains
  a Ship Wand row. Patch-note fragment: `docs/patch-notes/feat-ships-wand.md`.
- `tests/world/w_ships.js` grows from 34 to 45 checks: the definition and no recipe; first corner, opposite corner and
  the drawn box; a click outside starting a new box; a side over 64 refused; sneak clearing; a chest refused, saying why;
  a click inside lifting 27 blocks and clearing the box; the whole path through `doUse` with the wand held; clearing the
  ships clearing the box. Seen to fail with the `puse` left out, the inside test always true, the side check gone,
  sneak ignored, the box kept after a lift, `shipSelClear` out of `shipClearAll`, and the box drawn 1 wide.
- `tests/malgorath/m_static.js` pinned 365 as the highest static id. It now names the later ledger ids (366, the Ship
  Wand) and still fails on any other new id, or if 309 or 339 is taken.
- Docs: `docs/SHIP_PHYSICS.md` section 14, `docs/VOID_MODE.md` Progress.

## Decisions pending (for the owner)

- `p4-wand-creative` (Running Decisions page): the Ship Wand has no recipe yet, so it is creative only. Lifting thousands
  of blocks in survival skips mining them, which is a balance question; a recipe is one line to add.
- `p4-wand-clicks`: corner, opposite corner, then a right-click inside the box lifts it (outside starts a new box,
  sneak + right-click clears). A third click, rather than lifting on the second, so a misplaced corner never tears up the
  ground.
- `p4-wand-name-id`: the name "Ship Wand" (from the owner's "wand"), item id 366 (the next free), and its look: a
  stick with a glowing tip, the stick as the held model.
