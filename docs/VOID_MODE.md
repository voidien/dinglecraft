# Void Mode: the owner's answers

Void Mode is a planned space-and-ships mode for the fork: a zero-G suit with a jetpack, ships built from blocks, and a
space dimension. It is at the design stage. No code exists for it yet, and none is written until the rest of the new
feature steps are done (CLAUDE.md section 1): the questions below are answered, a file list follows, and the owner gives
a go.

The draft plan's phases are numbered from 0: a physics spike (Phase 0), the block-source refactor (Phase 1), ships
(Phase 4), the portal to space (Phase 5) and Overworld airships (Phase 6), among others. The owner answered its open questions on
2026-12-09, on a questions page. Each answer is listed with its row id.

## The answers (owner, 2026-12-09)

| id | question | answer |
|---|---|---|
| `d1209-vm-physics-route` | Which physics route do ships use? | Decide after the spike (custom JS rigid bodies against the Rapier engine); custom JS if both work. |
| `d1209-vm-space-height` | How tall is space? | **Raise the height for space only**: "at least double, maybe triple", with soft edges. Not the recommended option (see below). |
| `d1209-vm-size-budget` | If ships need more html room, what gives? | Lazy textures first (ROADMAP step 3), if the Rapier route wins. The 45 MB cap stays. |
| `d1209-vm-suit-danger` | What is dangerous about the suit? | A suit charge, filled from dust. Running out means drifting, not dying. |
| `d1209-vm-hunger-fall` | Hunger and fall damage in space? | Both off in space. |
| `d1209-vm-gravity-aboard` | How do you get gravity aboard a ship? | A gravity plate block. Its field also switches the player into ship coordinates. |
| `d1209-vm-route-up` | How does a survival world get to space? | A portal first (it reuses the Nether and Aether portal code); a rocket launch later. |
| `d1209-vm-story-names` | Who is in the suit, what ruined the Overworld, what are the new blocks called? | **Draft options to pick from**: three options for each, on a page, for the owner to choose. |
| `d1209-vm-aboard-scope` | What can live aboard a ship at first? | **Everything works aboard from the start.** Not the recommended option: it makes Phase 4 much bigger (see below). |
| `d1209-vm-dim-table` | Turn dimensions into a table before adding space? | Yes, a dimension table first. |
| `d1209-vm-order` | What goes first? | The block-source refactor and the dimension table first, then the spike. |
| `d1209-vm-ship-speed` | How fast can a ship go? | Measure it in the spike (including whether chunk generation keeps up at top speed), then cap speed per dimension. After the spike (21:59 UTC): **60 blocks/s everywhere for now**, a cap per dimension after a browser measure. |

## The picks (owner, 2026-12-09, on the Running Decisions page)

| id | question | pick |
|---|---|---|
| `d1209-vm-height-pick` | How tall is space? | **Double: 160 blocks**, twice the 80-block slab. |
| `d1209-vm-name-suit` | Who is in the suit? | The player, as ever: the suit came out of a crashed supply pod. |
| `d1209-vm-story-ruin` | What ruined the Overworld? | Every walking Nuke Keg went off at once, and the sky caught the leftovers. |
| `d1209-vm-name-plate` | The gravity plate block | **Floor Magnet** (not the recommended Down Plate). |
| `d1209-vm-name-dust` | The dust that fills the suit charge | **Void Dust**. |
| `d1209-vm-name-portal` | The portal to space | **Void Gate**. |

## After the spike (owner, 2026-12-09, in chat)

| id | question | answer |
|---|---|---|
| `d1209-vm-physics-route` | Which physics route do ships use? | **Custom JS, grown into what Rapier would have given**: performance first, then ship against ship, then joints, then islands, as a bench under `tools/spike/` before ships (Phase 4). |
| (in chat) | How many awake ships should the body carry at 60 fps? | **32.** |
| (in chat) | Which joints first? | **Fixed and hinge** (docking and welds; doors, turrets, rotors). |
| (in chat) | A write-up? | **Yes: when the custom physics is finished, a full write-up, as detailed as it can be**: how the body works and why, the solver's maths, each step's measurements before and after, the limits, the tuning knobs, testing and debugging, and how it joins the game in Phase 4. |

## Phase 4: ships in the game (owner, 2026-12-10, before a 4-hour stretch)

| question | answer |
|---|---|
| Go? | **Yes** ("a go for everything"), without an orchestrator: Phase 4 PRs make their own `src/ORDER.txt` and other hot-spot edits and say so. |
| How does a player make a ship and fly it? | **A wand selects the region that becomes a ship; a Helm block steers it.** |
| The largest ship? | **4,096 blocks.** |
| Are ships saved? | **Yes, with the world**, from the first playable PR; written only when ships exist, so old saves load unchanged. |
| Where, and how much first? | **Every dimension, in stages:** the physics in `src/`, the ship's grid as a block source, drawing, standing aboard, the Helm and the wand, saving. Mobs and items against ships, and the rest of "everything works aboard", follow. |

## What the answers change in the plan

- **The order.** The block-source refactor and the dimension table come before the physics spike, so the spike runs on
  real code. Both are pinned by og_trace: an OG change in either is a deliberate re-bless with its reason.
- **The dimension table** holds, per dimension, the save-key prefix, floor, ceiling, gravity and sky. Today `dimPfx()`
  sends any dimension that is not the Overworld, the Nether or Puppet Purgatory to the Aether's `'a;'` keys, so a new
  `space` dimension would share the Aether's chunks and saves; about 89 `DIM==='...'` checks are spread through
  `src/`. The table keeps every existing save key exactly as it is: old saves, Dan's 6.9 worlds included, must load.
- **Space is taller than the rest.** The draft kept the 80-block slab everywhere (`WH=80`; nothing above y≈76 works
  today, as `setBlock` silently no-ops). The owner chose to raise it for space only, to two or three times that (160 to
  240 blocks), with soft edges that push the player back. So the height becomes a per-dimension value (the table's
  ceiling) rather than one constant, and the chunk store must hold a taller column in space while every other
  dimension's chunks and saves keep their 80-block shape. The 16-bit block-id work touches the same array sites, so the
  two are planned together. The owner picked double, 160 blocks (`d1209-vm-height-pick`).
- **Everything works aboard from the start.** The plan routed collision, raycasts and meshing through a ship's grid, but
  about 256 other `getBlock` calls in 60 files see only the world: liquids, fire, explosions, drops, mob pathing and the
  AI players. With this answer each of those needs to be ship-aware in Phase 4 (a Nuke Keg on a deck must break the
  ship's blocks, not the terrain under it). The block-source refactor is where that starts: one block getter that the
  world and a ship's grid both answer.
- **Story and names** (who is in the suit, what ruined the Overworld, the new blocks' names) are drafted as three options
  each, on a page, before any of them appear in code or text.

## Progress

- **Step 1 (the owner's go, 2026-12-09, "go as listed").** The dimension table landed first (#62, `tests/world/w_dims.js`).
  The block source followed (`WORLD_SRC`, `docs/ARCHITECTURE.md` section 4, `tests/world/w_blocksrc.js`). Collision,
  raycasts, the mesher and the player's own block reads take a source, and the world is the default. og_trace and
  `w_mesh` are unchanged. A ship's grid will be a second source. The about 250 other `getBlock` callers (liquids,
  fire, explosions, drops, mobs, ramps, the AI players) still read the world: they are Phase 4.
- **Phase 0, the physics spike (2026-12-09):** `docs/VOID_MODE_SPIKE.md`. Both engines work, so by the owner's rule the
  route is custom JS (`tools/spike/rigid.mjs`): under 1 ms a frame for a 4,096-voxel ship, no terrain copy, about 8 KB,
  where Rapier is 4.3 MB against 2.47 MB of headroom. The player aboard lives in ship coordinates and the existing
  `moveBody` works unchanged. The chunk loader keeps up to about 112 blocks/s at 30 fps (node, no GPU upload). The owner
  picked 60 blocks/s everywhere for now (`d1209-vm-ship-speed`). The owner confirmed the route and asked for it grown (above).
- **Growing the custom body (the owner's go, 2026-12-09):** step 1, performance: the solver works on scalars and typed
  arrays, and the bench gains a 32-skiff fleet (`docs/VOID_MODE_SPIKE.md`, "After the spike"). Step 2: warm starting
  and sleep (32 resting ships cost 0.001 ms a frame). Step 3: a corner's way out of a cell follows its motion (no more
  throws off step edges). Step 4: edge contacts and split-impulse position correction (#98); cubes dropped on stairs now
  come to rest about as often as on Rapier (`tools/spike/stairs.mjs`, #99). Step 5, ship against ship: the broadphase
  (#100) and the narrowphase (#101) with a memory per pair (#107). Step 6: the world step, every ship in one solve
  (#109), flush faces (#111) and shock propagation (#112). Step 7: fixed and hinge joints (#113). Step 8: islands
  (#114). Step 9: the solve order, from the ground up (#119). Step 10: friction in a cone (#121). Block edits wake the sleepers near them: `wakeAt` (#122). Blocks placed or broken aboard: `reshape` (#124). A ship broken in two splits: `pieces` (#126). Edges crossing between ships: ridge contacts (#128, on by default since #133). The physics is pinned by a step hash (#135) and timed by `tools/spike/bench32.mjs` (#136). The full write-up: `docs/SHIP_PHYSICS.md` (how it works, the maths, every measurement, the knobs, the limits,
  Phase 4).
- **Phase 4** (the answers above): the ship physics is game source, `src/ships/` (#139). Ships in the world (#140):
  `shipLift` turns a box of blocks into a ship with its own block grid, drawn by the game's mesher, that falls and lands
  (a ship with no Helm falls). Ships are saved with the world (#141). The Ship Wand selects the box and lifts it
  (#142, creative only for now). The Helm hovers and steers a ship: W/S, A/D, Space and Shift (#143, creative only). The Floor Magnet gives a ship a
  field the player stands in, in ship coordinates: they walk its deck and ride along as it moves and turns (this PR,
  creative only).
- **Next:** the later phases on the owner's go. The ship body goes into the game with ships (Phase 4); its gaps (ship
  against ship, joints, islands) are closed, and `docs/SHIP_PHYSICS.md` section 14 says how it joins. The height (160 in space), the story and the names are picked (above).
