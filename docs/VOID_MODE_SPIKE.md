# Void Mode: the physics spike (Phase 0)

The spike answers two questions the owner left to measurement (`docs/VOID_MODE.md`): which physics route ships use
(`d1209-vm-physics-route`: decide after the spike, custom JS if both work), and how fast a ship may fly before the chunk
loader falls behind (`d1209-vm-ship-speed`: measure, then cap per dimension). It runs outside the game: nothing here is in
`src/` or the build. The body as it stands after all eight steps below is written up in full in
`docs/SHIP_PHYSICS.md`.

## The code

- `tools/spike/rigid.mjs` (about 12 KB, no game code): a custom rigid body for a voxel ship. A ship's shape is its cells;
  collision tests the corners of its surface voxels against the world's solid cells (`pen`: the depth and normal out of a
  cell). The solver is sequential impulses with an accumulated clamp, two friction tangents and a Baumgarte bias (0.25,
  slop 0.01). Substeps keep every corner's move under 0.25 blocks a step (at most 32), so a fast ship cannot pass through a
  one-block wall. `shipSource` turns a ship into a block source, and `toWorld`/`toShip` move points between the frames.
- `tools/spike/ship.mjs`: boots the game headless (`tests/lib/c_boot.js`; world `spike`, seed `1337`, creative, no
  mobs) and runs the scenarios below on the custom body and, when installed, on Rapier, against the game's own world. It
  also times chunk generation and meshing. `npm run build`, then `node tools/spike/ship.mjs [--json]` (3-4 s); results
  go to `out/spike/results.json`.
- Rapier (`@dimforge/rapier3d-compat` 0.21.0) is installed only into the gitignored `out/spike/`:
  `npm install --prefix out/spike --no-save @dimforge/rapier3d-compat@0.21.0`. Without it the Rapier runs are skipped.
- `tests/repo/r_spike.js` (quick tier): the custom body on toy worlds, no boot. Seen to fail with the substeps removed
  (the 240 blocks/s ram passes the wall) and with the bias removed (the plate sinks).

## The scenarios

- **Drop:** a skiff (a 7 x 13 deck with a rail and a cabin, 154 voxels), a 10-cube (1,000) and a 16-cube (4,096), dropped
  from 16 blocks above the highest ground within 14 blocks, onto hilly terrain. 600 frames at 60 fps.
- **Ram:** the skiff flown along x into a stone wall 3 blocks thick at 10, 30, 60 and 120 blocks/s, then into a wall 1 block
  thick at up to 240 blocks/s. Rapier runs each with CCD on and off.
- **Free flight:** each ship in empty space, the cost of the body alone.
- **Aboard:** the game's own `moveBody` moves the player on the skiff's deck through `shipSource`, in ship coordinates,
  while the ship turns, pitches and bobs (the Floor Magnet's field, `d1209-vm-gravity-aboard`).
- **Chunk cost:** `genChunk` on 60 fresh chunks and `meshChunk` on 60 loaded ones.
- **Fleet** (added after the spike): 32 skiffs, 8 x 4 and 20 blocks apart, each dropped 16 blocks above its own ground,
  stepped together for 600 frames: the cost a frame of every ship awake at once. No two touch.

## The results (node 26, one machine; `out/spike/results.json`)

| Measure | Custom JS | Rapier |
|---|---|---|
| Drop, mean ms a frame | skiff 0.08, 10-cube 0.17, 16-cube 0.41-0.47; p99 about 1 ms or less | skiff 0.17, 10-cube 0.11, 16-cube 0.14 |
| Worst single step | 1.1 ms | 17-67 ms (the first step: warm-up) |
| Drop, deepest sink | 0.07-0.13 blocks | up to 0.28 |
| Drop, at rest | skiff by frame 323, 10-cube by 342 | skiff 276, 10-cube 258, 16-cube 417 |
| Downhill slide | 10-cube 20 blocks; 16-cube 43 blocks, still moving 2.9 blocks/s at 10 s | 10-cube 14.5, 16-cube 21 |
| Ram, 3-thick and 1-thick walls | never through, 10 to 240 blocks/s; deepest 0.2 | never through, CCD on or off; deepest 0.7 |
| Free flight, ms a frame | 0.01 / 0.03 / 0.09 | not run |
| Terrain | none: reads the world through `solidAt` | a copy: 274,263 voxels (97 x 80 x 97) built in 45-57 ms, rebuilt in 43 ms |
| Size in the html | about 8 KB | 4,340,292 B (`rapier.mjs`, base64 wasm) |

- On a flat floor the custom 16-cube settles exactly at its resting height; the slide above is on a hillside.
- **Aboard:** the player's feet stay at the deck top (1.0001) through turns, pitch and bobbing, and stop at the bow rail.
  0.002 ms a frame; the ship-to-world round trip is off by 1.5e-14.
- **Chunks:** generation 1.14 ms a chunk (p99 8.5), meshing 0.88 ms (p99 3.0). A new chunk column at `RD=8` is 17 chunks,
  about 34 ms, against the loader's 8 ms a frame (`updateChunks`, `src/world/p03d_mesher.js`). Flying straight, the
  loader keeps up to about **223 blocks/s at 60 fps** and **112 blocks/s at 30 fps**. These are node timings without the
  GPU upload, so a browser's ceiling is lower.
- **Size:** the html is 42,534,068 B against the 45,000,000 B cap, about 2.47 MB of headroom: Rapier does not fit until
  lazy textures (`docs/ROADMAP.md` step 3).

## The recommendation

Both engines work: neither let a ship through a wall, both bring ships to rest. By the owner's rule
(`d1209-vm-physics-route`), the route is **custom JS**. Rapier also costs more than the headroom, needs a terrain copy
per ship region kept in step with every block edit, and stalls its first step. The custom body is small, reads the world
directly and stays under 1 ms a frame for a 4,096-voxel ship.

**Gaps in the custom body, to close before ships (Phase 4):**

- Friction on slopes is weaker: the 16-cube slid twice as far as on Rapier and had not stopped at 10 s.
- No ship-against-ship collision and no joints yet.
- When a body counts as at rest (sleep) is not tuned.
- The speed ceiling needs a browser measure with the GPU upload before the caps are final.

**The player aboard** lives in ship coordinates, so the existing `moveBody` and block source work unchanged. This holds
whichever route wins.

**Speed caps** are numbers, so the owner's. The owner picked 60 blocks/s everywhere for now (2026-12-09, 21:59 UTC),
well under the 112 blocks/s ceiling at 30 fps, with a cap per dimension after a browser measure.

## After the spike: growing the custom body

The owner chose the custom body and asked for it grown into what Rapier would have given (2026-12-09, `docs/VOID_MODE.md`,
"After the spike"): performance first, then ship against ship (a broadphase, voxel against voxel, substeps on the
relative speed), then fixed and hinge joints as rows in the same solver, then islands that solve and sleep together. The
target is 32 awake ships at 60 fps. Each step is one PR, measured on the fleet scenario.

**Step 1, performance.** `step()` now works on scalars and one `Float64Array` of contacts per body: the rotation and
the world inverse inertia are built once a substep, and nothing is allocated a corner. `shape()` keeps its corners in a
`Float64Array` too. The physics is unchanged: every rest frame, depth and wall result above is the same. Three runs
each, node 26:

| Measure (ms a frame) | Before | After |
|---|---|---|
| Fleet, 32 skiffs, mean | 2.81-2.95 | 1.79-1.98 |
| Fleet, all at rest (the last 120 frames) | 3.06-3.19 | 1.86-2.02 |
| 16-cube drop, mean | 0.40-0.43 | 0.34-0.41 |
| 16-cube free flight | 0.10 | 0.06 |

At rest the fleet still costs about 2 ms: resting ships solve every contact each frame.

**Step 2, warm starting and sleep.**

- **Warm starting:** a corner that touches the same cell face as in the substep before starts with that substep's
  impulses (scaled when the substep length changes), so a resting contact holds the ship instead of being solved from
  nothing each time. A 2 x 10 x 2 tower standing on its end jittered at up to 0.16 blocks/s without it and is still
  with it (`r_spike`). On the terrain the skiff comes to rest at frame 230 instead of 323 and slides 6.6 blocks
  instead of 14.6.
- **Sleep:** a body whose every point moves under `SLEEP_V` (0.05 blocks/s) for `SLEEP_FRAMES` (30) steps in a row
  sleeps: `step()` returns at once and the body keeps its place, whatever the world does. `wake(b)` starts it again;
  the game will call it on a block edit near a ship, a push or a contact from another ship (Phase 4).
- The bench takes `--no-warm` and `--no-sleep` to compare. Ms a frame:

| Fleet, 32 skiffs | neither | warm | warm and sleep |
|---|---|---|---|
| mean over the run | 1.96 | 1.89 | 0.49 |
| all at rest | 2.02 | 1.93 | 0.001 |

- **Still open: slopes** (step 3 below).

**Step 3, the way out of a cell, chosen by the corner's motion.** `pen` took the nearest open face of the cell a
corner sits in. A corner on a cell's side boundary (x 18.0, as on any ship flying level on the grid) falling onto a step
top found the riser beside it at depth 0, so the contact pushed sideways while nothing held the ship up, and friction
turned the fall into a throw: a level 4-cube landing on a step edge left at 18.8 blocks/s with a spin. Now each corner
keeps the face it held the substep before (while that face is open), a new contact takes the face it came in through
(from where the corner was a substep before), and only then the nearest open face. The same landing now leaves at 5.4
blocks/s, and the cube on a toy 1:2 staircase slides 42 blocks instead of 248. Walls, the fleet, the drops and the
player aboard are unchanged on the bench (`r_spike`: three pen checks and the landing).

**Still open after step 3: friction on slopes.** On random drops onto 1:3 to 1:6 staircases the change is within noise,
and the 16-cube still slides 41 blocks on the bench's hillside. The probe found why: a 16-cube settled on a 1:4
staircase holds 41 contacts, and 17 of them take the riser's normal (straight downhill), so friction, at its limit on 34
of the 41, must hold those pushes as well as gravity. The cause is the corner-only contact: where a step's edge presses
into a ship's flat face, the ship corners near it sit inside the step close to its riser. The likely fix is to use the
ship's own face normal for such edge contacts (a corner's outward normal, from the exposed faces of its voxels). That
is the next step, before ship against ship.

**Step 4, edge contacts and split-impulse position correction.**

- **Edge contacts:** each corner now knows its outward normal in ship space (the sum of the exposed faces of its voxels;
  `shape()` keeps it in `NS` and marks a corner inside one flat face in `flat`). When such a corner sits in a cell whose
  way out points well away from the face's inward normal (dot under `EDGE_DOT`, 0.7), it is a step's edge pressing into
  the face, and the contact pushes along the face's normal instead, if open air lies within `EDGE_MAX` (0.5) that way
  (`rayDepth`). The 16-cube settled on 1:4 stairs now has 1 riser contact of 15 (was 8 of 42) and friction at its limit
  on 8 (was 31). `opts.edges`, default on.
- **Split impulse:** the push out of a corner's depth (beta 0.25 of the depth past the 0.01 slop, each substep) went
  into the ship's real velocity (Baumgarte), and stayed there as speed. A ship held by one or two corners on a step edge
  was kicked over the edge each substep and rolled on down gentle stairs: the unproven guess from step 3 holds. Now the
  push is solved on its own as a pseudo-velocity that moves the ship for that substep only. `opts.split`, default on.
- The bench takes `--no-split` and `--no-edges` to compare. Three runs each, all identical in the physics:

| Bench | Before (neither) | After (both) |
|---|---|---|
| Skiff drop, rests at frame | 241 | 179 |
| Skiff drop, travel (blocks) | 6.7 | 5.2 |
| 10-cube drop, rests at frame / travel | 344 / 20.1 | 391 / 22.8 |
| 16-cube drop on the hillside, rests at frame / travel | never / 41.4 | 512 / 19.4 |
| Fleet, mean ms a frame | 0.53-0.59 | 0.51-0.56 |
| Fleet, all at rest from frame | 308 | 300 |

  Walls are never passed and the player aboard is unchanged. Split alone gives the hillside fix (split without edges: the
  10-cube 402 / 21.4, the rest as with both); edges alone leave the hillside 16-cube sliding (41.8 blocks, never at rest).
- Toy stairs (`r_spike`, two new checks): a 4-cube set down along 1:4 stairs slid 45 blocks and was still rolling at
  10 s; now it stops after 15. Random drops from height (8 a cell, 10 s each), resting at the end:

| Stairs | Before (4, 8, 16-cubes) | After |
|---|---|---|
| 1:3 | 2, 1, 4 of 8 | 5, 3, 3 of 8 |
| 1:4 | 6, 3, 4 of 8 | 7, 4, 5 of 8 |
| 1:6 | 8, 3, 6 of 8 | 8, 5, 6 of 8 |
| flat | 8, 8, 8 of 8 | 8, 8, 8 of 8 |

- **How much of the tumbling is fair.** Two probes after step 4:
  - *Energy:* the total energy of each cube (kinetic, spin and height, per voxel) never rises by more than 0.4 blocks²/s²
    a frame, against about 800 from the drop. Those small rises are the depth pushes lifting the ship, so the
    solver does not pump energy into tumbling ships, and the Baumgarte guess from step 3 was only half right: it held
    for a ship resting on step edges (the 4-cube above), not for these drops.
  - *Rapier on the same stairs:* `tools/spike/stairs.mjs` drops the same cubes from the same starts on both engines (8 a
    cell, 10 s each; at rest at the end):

| Stairs (4, 8, 16-cubes) | Custom before step 4 | Custom now | Rapier 0.21 |
|---|---|---|---|
| 1:3 | 2, 1, 4 | 5, 3, 3 | 5, 2, 5 |
| 1:4 | 6, 3, 4 | 7, 4, 5 | 8, 3, 5 |
| 1:6 | 8, 3, 6 | 8, 5, 6 | 8, 8, 7 |
| flat | 8, 8, 8 | 8, 8, 8 | 8, 8, 8 |
| all 96 | 61 | 70 | 75 |

  Rapier tumbles down 1:3 and 1:4 stairs as often: that is the physics of a cube landing on an edge, not a fault. The
  gap left is 1:6 with the 8 and 16-cubes (11 of 16 at rest against 15). The likely cause is the corner-only contact:
  a step's edge can press into a ship face between two corners and go unseen until a corner reaches it, so a big face
  rides the step edges like a bumpy road. Ship against ship needs edge-against-face contacts too, so it is worth
  solving there.

**Step 5, ship against ship, part 1: the broadphase** (`tools/spike/broad.mjs`). `pairs(bodies, dt, bp)` returns the
pairs of ships whose world boxes overlap. A box is the centre of mass plus the ship's radius each way, grown by how far
the ship can move in `dt` (velocity, and spin times radius), so a fast ship meets what lies along its path. Sweep and
prune on x, with the order kept between calls and re-sorted by insertion (nearly linear when ships move a little a
frame). Two sleeping ships never pair; a sleeper and an awake ship do. No allocation a call once grown. Skiff-sized
bodies flying at random, 300 frames:

| Ships | ms a call | pairs a frame |
|---|---|---|
| 32 | 0.008 | 5.7 |
| 200 | 0.023 | 19.7 |
| 1000 | 0.16 | 21.5 |

The pairs match a brute-force check every frame (`r_spike`). Next: the narrowphase (each ship's corners against the
other's voxels, in its grid, plus edge against face), then the solve with substeps on the relative speed.

**Step 5, part 2: the narrowphase** (`contacts(a, b, out)` in `broad.mjs`). Each ship's corners are taken into the
other ship's own grid (its rotation's inverse, around its centre of mass) and met with `penInto`, the same way out of a
cell the terrain uses, on a dense grid of that ship's voxels built once a shape. The way out is turned back to world
space, and the other ship's corners are flipped, so every normal points from b toward a. Corners outside the other
ship's sphere or box are skipped before any lookup. Two skiffs overlapping by a cabin's width (136 contacts, 272 corners
each): 0.018 ms a pair. Known gap, as with the terrain: a corner lying exactly on the other ship's side boundary (two
ships level on the same grid) takes a sideways face at depth 0; the solve will choose the face by relative motion as
`step` does. Measured after the stretch (a scratch probe of `contacts`): this blocks the solve. A 1×1×4 beam resting
exactly aligned on another, sunk 0.05 or 0.3, gives 8 contacts, every one sideways at depth 0, and none upward, so it
would sink through. A 4-cube on an aligned 4-cube gives 24 upward and 8 sideways at depth 0, and the sideways ones,
pointing out of both ends, would hold the top cube against sliding either way. Offset off the grid (0.3, 0.4) or by
half a block, every contact points up. Two ships flush side by side on the grid get only depth-0 sideways contacts,
which is right there. So a corner's way out of the other ship must come from their relative motion (the entry face,
as `penInto` takes `prev` for the terrain), kept per pair, before the solve can rest ships on each other.

**Step 5, part 3: the pair's memory** (`pairMem()`, the fourth argument of `contacts`). The caller keeps one per pair
from frame to frame. For each corner it holds the corner's place in the other ship's grid and the face it pushed out of,
so `penInto` takes the face the corner came in by, then the face it held, as on the terrain. A beam or a 4-cube lowered
onto an aligned twin now pushes straight up at every depth (both orders of the pair; `r_spike`). Cost: two 8-cubes
overlapping by 128 contacts take about 18 µs a call against 14 µs without (every corner's place is kept, so the sphere
skip is off with a memory). Left: a corner that first meets the other ship exactly on a cell boundary (after sliding
along the grid) has no crossing to find and still takes a depth-0 side face; 1 of 32 in the probe.

**Step 6: the world step** (`tools/spike/world.mjs`: `world(bodies)`, `worldStep(w, solid, dt, opts)`). One solve for every
ship: each frame the broadphase pairs, then substeps on the fastest ship or pair, and per substep gravity, every awake
ship's terrain contacts (`terrainContacts`, shared with `step`) and every pair's contacts (`contacts` with the pair's
memory, kept in the world per pair), solved together by the same solver as `step`: split impulse for the depth, then
sequential impulses with friction on two tangents, warm started per terrain corner and face, and per ship corner and
face of the other ship (`NS` grows to 9: which ship's corner, and its index). A pair contact pushes both ships by their
own mass and inertia. A moving ship wakes a sleeper it touches; a still ship rests on a sleeper as on the terrain, so
two ships at rest on each other sleep in turn rather than waking each other forever (islands, which sleep together,
come later). Measured on toy worlds (`r_spike`, 6 new checks, and scratch probes):

| Case | Result |
|---|---|
| One ship alone | moves as `step` moves it, to the last digit (rests at the same frame) |
| 4-cube dropped 3 blocks onto a 4-cube | rests on top (gap within 0.002); both asleep at frame 121 |
| Beam onto a beam on the same grid | rests on it (sunk 0.009, the slop) |
| Tower of four 2-cubes | stands, each sunk under 0.03; all asleep at frame 151 |
| Two 3-cubes colliding in open space | momentum kept to 1e-9; they leave together (no bounce, e 0) |
| A 3-cube ramming one at 120 blocks/s | closest centres 2.82 of 3: no tunnelling (substeps on the pair's speed) |
| 32 3-cubes dropped into a 10-wide pit | a pile 16.7 high, none escaped or overlapping, all asleep at frame 635; 0.49 ms a frame mean, p99 2.7, max 4.5 (3 runs) |

The limit, as with any iterative solver: a mass ratio of 27 (a 6-cube resting on a 2-cube) sank. With 6 iterations
the heavy cube crept 1 block into the light one, and once a corner was deeper than the light cube's half-width its
shortest way out was sideways and it fell through; 48 iterations held it. A light ship on a heavy one was fine. Shock
propagation fixes it (part 3). Still missing: an edge of one ship pressing into a face of the other between corners.

**Step 6, part 2: flush faces** (`cornersIn` in `broad.mjs`, `penInto`'s `allow`). Ships on one grid whose sides lie in one
plane still fell through each other: a 5-beam dropped onto a 4-beam, both one block wide on the same z, sank a whole
block, as did 8 on 4 (half a block along) and 12 on 4. The corners on the shared side plane flicker in and out of the
other ship as it drifts by 1e-2, and each one that comes back in has crossed only that plane, so it took the side face
at depth 0 and nothing held the ship up. Rule: a face of the other ship may push a corner out only toward the corner's
own body, that is, if one of the corner's own solid cells (`octOf`, per shape: which of the 8 cells around each corner
are solid) lies on the side it pushes to. Two faces flush and facing the same way never touch, so a beam's corner on the
other beam's side plane takes the top face. Two ships flush side by side still push apart, since each one's body lies
behind its corner. Per pair per call, the faces each set of cells allows (24 dot products, then a table on the 256 sets).
The terrain is unchanged (`step` bit-identical on the seeded 6-drop hash). Measured (`r_spike`, 2 new checks, one
reworded):

| Case | Before | After |
|---|---|---|
| Beam 0.05 into an aligned beam, no memory | 8 contacts, all sideways at depth 0 | 8, all up 0.05 |
| Beams of 5, 8 (0.5 along), 12 dropped on a beam of 4 | sink 1 block | rest (gaps 0.002 to 0.010) |
| 4-cube 0.1 into the side of an aligned 4-cube, 0.5 higher | 32 sideways | 32 sideways (unchanged) |
| Two 8-cubes, 128 contacts, a `contacts` call with memory | 17.4 µs | 21 µs |
| 32 3-cubes into a pit (3 runs) | 0.50 ms a frame, asleep at 635 | 0.44 ms, asleep at 481 |

The call costs a fifth more, but the pile settles sooner and the frame is cheaper overall.

**Step 6, part 3: shock propagation** (`worldStep`'s `shock`, on by default; slot 29 of a world contact). In a pair
contact pointing up or down (|n.y| > 0.7) where the lower ship is lighter than the upper, and the ground holds the lower
ship up (it touches the terrain from above, or is asleep, or rests on a ship that is so held, found by a pass over the
vertical pair contacts each substep), the lower ship takes none of that contact's impulses: to the ship on top it is the
ground. Sequential impulses cannot carry a heavy ship's weight through a light one in a few iterations; the ground can.
Not when the stack flies free: there both ships take their share and the momentum is kept. Not when the masses are equal
or the lighter ship is on top (nothing to fix there), and not when the upper ship sleeps (no mass on either side would be
left). The cost: the lower ship's response to the upper one (friction drag included) is lost while it is held, which is
right only because the ground would take it. The pass runs only in a substep with a heavier-on-lighter contact.
Measured (`r_spike`, 3 new checks, and scratch probes; 6 iterations):

| Case | Before | After |
|---|---|---|
| 6-cube dropped 2 onto a 2-cube (27 to 1) | sinks through (2.0 deep; held only at 48 iterations) | rests, sunk 0.000 (deepest 0.094 on landing) |
| 6-cube dropped 15 onto a 2-cube | sinks through | rests (deepest 0.37 on landing) |
| 2-cube under a 4-cube under a 6-cube | both upper ones fall through | stands (gaps 0.010, 0.000), all asleep |
| Beams of 12 and 8 on beams of 4 and 2, off the grid by 0.3 | the upper beam falls and rolls over | rests |
| 6-cube striking a 2-cube from above in open space | momentum kept | momentum kept (to 1e-6) |
| 32 equal 3-cubes into a pit (3 runs) | 0.44 ms a frame | 0.45 ms (no change: nothing lighter underneath) |

**Step 7: joints** (`tools/spike/joints.mjs`; `world(bodies, joints)`). Two kinds, each holding an anchor point of ship a
on the same point of ship b, or of the world when b is null:

- `fixed(a, b, anchor)`: the two also keep the turn between them they had when joined;
- `hinge(a, b, anchor, axis, { lo, hi, motor: { speed, maxTorque }, collide })`: the two keep one axis in line and turn
  freely about it, within the limits `lo`/`hi` (radians from the angle when joined) if given, driven by a velocity
  motor if given: toward a target spin (rad/s, a's about the axis relative to b's) with at most `maxTorque` (an impulse
  of at most maxTorque × h a substep). No servo: the owner chose a velocity motor (2026-12-10).

The rows, solved in the same substeps and iterations as the contacts: the point (3 rows as one block, its 3×3 mass
matrix inverted), then for a fixed joint the turn (3 rows, (Wa + Wb) inverted; the error is 2·vec(qa·conj(qb·q0)), q0
the turn when joined), for a hinge two turn rows square to a's axis (the error is how far b's axis has turned off a's),
a limit row (one-sided, on the axis, the angle taken between a reference direction kept in each ship) and a motor row
(clamped to ±maxTorque·h). An impulse acts on a with +j and on b with -j. As for the contacts, the error in position or
angle comes out through the split-impulse pseudo-velocity (beta 0.25 a substep), never as real speed, and every row is
warm started from the substep before. Joined ships do not collide with each other unless `collide` is set, wake each
other, and sleep only as a group (joined directly or through others, a union-find each frame): the first step toward
islands. A joint whose ships both sleep is skipped.

Measured (`r_spike`, 8 new checks, each seen to fail with its row or rule broken; 6 iterations, 60 Hz):

| Case | Result |
|---|---|
| Pendulum: a 2-cube hinged to the world 3 from its centre, released level | anchor held to 0.0154; stays in its plane (z exactly 0); period 2.84 s against 2.98 s in theory at that swing (−5%); back up to 19.77 of 20 after 8 s |
| The same hung 2 along its axis (the turn rows at work) | axis in line to 6.7e-3 rad, 0.02 along it |
| Limits ±0.5 | stops at −0.544 (0.044 past), rests on the limit at −0.502, sleeps |
| Motor, speed 3, a centred 2-cube | spins at 3.0000 after 1 s, anchor still |
| Motor on the pendulum, maxTorque 200 (its weight's torque is 480) | cannot lift it: never above 0, hangs at −1.25 |
| The same, maxTorque 2000 | lifts it to 1.97 rad in 2 s |
| Fixed pair, thrown spinning onto the ground | distance held to 0.0037, turn kept (dot 1.000000), both asleep together |
| A ship at rest on the ground with a pendulum hinged to it | never sleeps while the pendulum swings |
| Chain of 8 hinged 2-cubes falling from level | worst anchor error 0.0132 (0.0195 for a chain of 4); axis 8.8e-3 rad; about 0.09 ms a frame |
| Two ships on a fixed joint, half inside each other | do not move |

The pendulum's short period and lost height are the split impulse and the iterations taking a little energy at each
substep (it falls short by 0.23 of 20 in 8 s), the price of never pumping energy in. Cost with no joints: none (32 3-cubes
into the pit, 0.451 ms a frame against 0.451 on main, 3 runs), once the world stand-in had its own object shape (built as
`{ x, q, asleep }` it shared a hidden class with the ships and made every frame 10% slower, joints or none).

**Step 8: islands** (`worldStep`; the ship's `isle`). Ships slept one by one: a still ship rested on a sleeper as on
the terrain and fell asleep on its own. Nothing tied them, so a sleeping stack whose bottom ship was woken (its ground
dug away, say) fell from under the others, which hung in the air asleep. Now an island is the ships touching each other
in some substep of the frame or joined, directly or through others, together with the ships each fell asleep with. An
island falls asleep in one frame once every ship of it has been still for `SLEEP_FRAMES`, and each of its ships keeps
the list (`isle`); waking any one wakes them all, whether a moving ship touches it or `wake()` is called from
outside. A still ship touching a sleeper still rests on it as on the terrain, and joins its island when it falls asleep:
the two never wake each other. When a ship wakes an island in the pair pass, the pairs are found again (up to 4 rounds),
since two ships asleep were never paired: the woken ships meet their contacts in that same frame. The joint groups of
step 7 are now islands. One union-find a frame (typed arrays, no allocation unless an island falls asleep).

Measured (`r_spike`, 3 new checks, each seen to fail with its rule broken; scratch probes, 3 runs):

| Case | Before (ships sleep alone) | After (islands) |
|---|---|---|
| Sleeping stack of three 2-cubes, ground removed, bottom woken | the bottom falls alone; the two above hang asleep | all three fall together (2.57 in 0.5 s, gaps within 0.003) |
| A 2-cube at 12 blocks/s striking the bottom of a sleeping stack | the bottom one wakes | all three wake in that frame, with their 4 pairs |
| A 4-cube landed on a 4-cube | they fall asleep in turn | the same frame |
| Tower of four 2-cubes, all asleep at frame (6 / 12 iterations) | 151 / 143 | 177 / 152 |
| A 33rd 3-cube dropped on the sleeping pile: back asleep at / ms a frame | 371 / 0.264 | 320 / 0.275 |
| 32 3-cubes into the pit: all asleep at / ms a frame (p99) | 481 / 0.451 (3.3) | 926 / 0.80 (3.4) |

The cost is the pile. Awake as one island, nothing pins its lower ships, and with 6 iterations a 15-high pile of cubes
keeps slumping (ships moving at 1 to 4 blocks/s as late as frame 840) until it settles a little lower (top 15.4
against 15.9). Before, each ship that came to rest was frozen and held the rest up. A middle way was measured: a ship
falls asleep once it and every ship it touches or is joined to are still, and still wakes its whole island (0.62 ms,
asleep at 652). Islands as engines build them were kept, since only they put a stack to sleep and wake it whole, and 0.8
ms for 32 ships is well inside a frame; the middle way is a row on the decisions page.

**Step 9: the solve order** (`worldStep`'s `order`, on by default). The contacts are solved from the ground up: terrain
contacts first, then each pair's by the height of its lower ship. Sequential impulses pass each row's push to the rows
after it, so the ground's support now reaches the top of a pile in one pass. The pit pile (seed 3) sleeps at frame 414
for 0.40 ms a frame (was 926 and 0.80). Over six seeds the 3-cube piles sleep at 289 to 414, against 242 to 1012
unordered. After a 33rd cube lands on a sleeping pile, 4 of 5 seeds are back asleep by frame 219 and one takes 920;
unordered, two of the five were still awake at 1,200. Top first is worse than either. The tables are in
`docs/SHIP_PHYSICS.md` (step 9 in 11.2). One new `r_spike` check: two piles asleep by frame 500.

**Step 10: friction in a cone** (`step` and `worldStep`'s `cone`, on by default). Each tangent was clamped on its
own (box friction), so a slide along a diagonal stopped 30% sooner than along an axis and a slide at 22.5° turned to
10°. The two tangents are now solved together, as one 2×2 system with the cross term, and kept within μ times the
normal impulse as one vector, as Rapier does: a 3-cube stops in the same distance in every direction and keeps its heading. Piles
settle as before or sooner (after a 33rd cube, every seed asleep again by frame 212, where one took 920), towers more
slowly (four 2-cubes: 309 against 177), stairs the same (68 and 83 at rest at 10 and 20 s, against 70 and 84). About 8%
more in the busiest frames. The tables are in `docs/SHIP_PHYSICS.md` (step 10 in 11.2). One new `r_spike` check: the
slide at 0°, 22.5° and 45°.
