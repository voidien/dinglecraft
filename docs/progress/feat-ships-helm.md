## What changed (2026-12-10, feat-ships-helm)

- Void Mode Phase 4, stage 4 (second half): the Helm, the owner's answer "a Helm block steers it". New
  `src/ships/sh_helm.js`, after `sh_wand.js` in `src/ORDER.txt`: block 217 (`B.SHIP_HELM`, "Helm", hardness 1.5, axe,
  no recipe), with three tiles (`sh_helm_t`, `sh_helm_s`, `sh_helm_b`: a brass compass on top, a ship's wheel on the
  sides) registered at boot by `shipTiles()`, called in `buildAtlas` right after `crTiles()` and seeded by tile name, so
  no older slot or pixel moves.
- A ship with a Helm aboard (`s.helms`, counted in `shipAdd`) hovers: before each step (`shipHelmDrive`, in
  `shipTick`'s loop) its velocity eases toward the pilot's wish, the step's gravity is cancelled and its spin eases
  toward upright; with nobody at the Helm it stops, rights itself and sleeps where it is. A sleeping one wakes on input.
- Right-clicking a Helm on a ship takes it (`shipHelmUse`, from `doUse` right after its raycast; `shipPick` casts the
  ray through each ship's grid in ship space). The pilot rides as `P.ride` (`t:'helm'`), kept at its place in ship
  space and turned with the ship (`shipHelmSeat`, after the ships move, then `updateCamera` again). W and S move the ship
  along the way the pilot looks, A and D turn it, Space rises and Shift sinks (`updateRide` no longer dismounts on Shift
  for a helm ride). A right-click lets go, refused with "Land first" while no ground lies within 3 blocks under the
  pilot. `shipClearAll` drops the pilot.
- Hot spots, under the owner's Phase 4 go (no orchestrator): `src/ORDER.txt` gains `ships/sh_helm.js`; the ID ledger
  (`docs/ARCHITECTURE.md` section 7) records block 217 and its three boot tiles; `html/dom/help.html` gains a Helm row.
  Core call sites: `buildAtlas` (`shipTiles()`), `doUse` (one line), `updateRide` (the Shift guard). Patch-note
  fragment: `docs/patch-notes/feat-ships-helm.md`.
- Pins moved with the ledger, each still strict: `tests/creativity/c_static.js` (217 was a creativity spare; the boot
  tiles after the creativity ones), `tests/purgatory/p2_static.js` and `tests/malgorath/m_static.js` (the tile count and
  the free block ids).
- `tests/fixtures/mesh_golden.json` re-recorded (`node tests/world/w_mesh.js --print`): the all-ids chunk holds every
  block id, so a new block changes it, and only it (157 ids then, 158 now; the eight terrain patches are unchanged).
- `tests/world/w_ships.js` grows from 45 to 58 checks: the block and its tiles; no recipe; a Helm ship hovering 120
  frames; taking the Helm by aiming down at it; W at yaw 0 and at 90 degrees, Space, Shift (no dismount) and A (the
  pilot's yaw turning with the ship); stopping and righting after a 0.4 rad tip; letting go refused in the air and working
  near the ground; clearing the ships dropping the pilot. Seen to fail (`tools/fault.mjs`) with: a sleeping ship never
  woken, no gravity cancel, the yaw not turned, the forward sign flipped, letting go anywhere, the Helm never taken, helms
  not counted, `shipClearAll` keeping the pilot, Shift dismounting, the tiles not registered, no righting about z.

## Decisions pending (for the owner)

- `p4-helm-keys` (Running Decisions page): W/S move the ship along the pilot's look, A/D turn the ship, Space up, Shift
  down (not dismount); right-click the Helm to take it, right-click again to let go.
- `p4-helm-speeds`: 10 blocks/s ahead, 5 up and down, 0.8 rad/s turn, easing in over about 0.4 s; a Helm ship always
  hovers, even with nobody at it.
- `p4-helm-land-first`: letting go is refused unless ground lies within 3 blocks under the pilot, since there is no deck
  to stand on until stage 5.
- `p4-helm-name-id`: the name "Helm", block id 217 (the first free; it was a creativity spare), no recipe (creative
  only, as the Ship Wand), and its look: a brass compass on top, a ship's wheel on each side.
