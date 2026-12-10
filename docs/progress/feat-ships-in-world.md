## What changed (2026-12-10, feat-ships-in-world)

- Void Mode Phase 4, stage 2: ships in the world. New `src/ships/sh_ships.js`, after the physics in `src/ORDER.txt`.
  A ship is a block grid of its own (`shipGrid`, a block source as `WORLD_SRC` is) plus one body in its dimension's
  `SHP_WORLD` world. `shipLift(x0,y0,z0,x1,y1,z1)` takes a box's blocks out of the world (set to air from the top down,
  so nothing above falls into a cell before it goes; a block the world refuses to clear stays and is not copied) and
  makes them a ship: the grid keeps every lifted block, the body is made of the solid ones. Each grid chunk is meshed by
  the game's own `meshChunk` into one `THREE.Group` per ship, placed and turned with the body (`shipEuler`: the
  headless stub has no quaternion, so the turn goes through `rotation`). `shipTick` steps the current dimension's
  ships at 1/60 s, at most 4 steps a frame, under `GRAV` times the dimension's factor; it is registered with
  `frameTickAdd` only while a ship exists, so a world without one runs the frames it ran before (`w_ticks` and
  og_trace unchanged). `resetWorld` calls `shipClearAll`. Nothing a player can reach yet: the wand and the Helm are
  stage 4, saving stage 5 (ships are not saved yet, and no world can have one without the console).
- A hot spot: `src/ORDER.txt` gains `ships/sh_ships.js`. The owner said to go on without an orchestrator, so this PR
  makes the edit itself.
- `tests/world/w_ships.js` grows from 8 to 21 checks: a 3x3x3 stone cube in the air becomes a ship (air left behind,
  an opaque mesh of 216 vertices, the body where the blocks were, the frame tick registered), falls under the game's
  gravity, lands and sleeps with its group following; `shipEuler` against the quaternion (four turns, one at 90
  degrees); the four refusals (empty, a side over 64, more than 4,096 blocks, a block with contents) leave the world
  as it was; a new world clears the ships and the tick. Seen to fail with the tick never registered, the blocks left in
  the world, the contents check gone, `shipClearAll` out of `resetWorld`, the tick left registered after it, a sign
  flipped in `shipEuler`, and the cap doubled. Three runs, 21 of 21 each.
- Docs: `docs/SHIP_PHYSICS.md` section 14 (the world, the tick, a ship's blocks), `docs/VOID_MODE.md` Progress.

## Ideas for the owner

- (d1210-pending-cap) **Prune the pending lists before the next fold.** The notes waiting in `docs/progress/` hold about
  40 "Decisions pending" bullets, many answered since on the decisions page; `r_context` caps `PROGRESS.md` at 25, so the
  fold will need a pass that drops the answered ones first.

## Decisions pending (for the owner)

- `p4-ship-side-64` (Running Decisions page): a ship is at most 64 blocks on a side, beside the 4,096-block cap. Safest
  default: it keeps a ship inside 5 by 5 grid chunks and its meshing cheap; easy to raise.
- `p4-ship-containers`: a box holding a chest, furnace or any block with contents is refused, so nothing is lost or
  copied. Carrying contents aboard is later work.
- `p4-ship-lift-skips`: air, water, lava and bedrock are left behind; plants, torches and other non-solid blocks are
  lifted and drawn but do not collide. What stops a ship is what stops the player (`solidAt`).
- `p4-ship-no-helm`: a ship without a Helm falls under its dimension's gravity; ships in another dimension wait, hidden,
  until the player comes back.
