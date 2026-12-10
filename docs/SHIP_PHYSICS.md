# Ship physics: the custom rigid body for Void Mode ships

This is the full write-up the owner asked for once the custom body was finished (`docs/VOID_MODE.md`, "After the spike":
how it works and why, the solver's maths, each step's measurements before and after, the limits, the tuning knobs,
testing and debugging, and how it joins the game in Phase 4). It describes the code on `main` after #136.

**Status.** A headless bench under `tools/spike/`, tested by `tests/repo/r_spike.js` (61 checks, quick tier). Nothing
here is in `src/` or the build yet: ships, and this body with them, come into the game in Phase 4 (section 14).

**The owner's calls that shaped it** (all 2026-12-09 to 2026-12-10, recorded in `docs/VOID_MODE.md` and the project
memory of the ship physics stretch):

- The route is **custom JS, grown into what Rapier would have given** (`d1209-vm-physics-route`), in this order:
  performance, ship against ship, then shock propagation (the mass-ratio fix had to hold first), fixed and hinge joints,
  islands.
- **32 awake ships at 60 fps** is the target.
- The hinge motor is a **velocity motor** only (no servo to an angle).
- Ships fly at **60 blocks/s at most, everywhere, for now** (`d1209-vm-ship-speed`); a cap per dimension follows a
  browser measure.

Where this document says "a frame" it means one call of the step with dt = 1/60 s. Distances are in blocks, speeds in
blocks a second, masses in voxels (each voxel weighs 1), gravity is -20 blocks/s² unless stated.

## Contents

1. The code at a glance
2. Why a custom body
3. Shapes
4. Terrain contacts
5. The solver's maths
6. Ship against ship
7. Shock propagation
8. Joints
9. Sleep and islands
10. The tuning knobs
11. Measurements
12. Limits and known gaps
13. Testing and debugging
14. Phase 4: into the game

## 1. The code at a glance

| File | What it holds | Source size |
|---|---|---|
| `src/ships/sh_rigid.js` | vectors and quaternions; `shape` (a ship's cells to mass, inertia, surface corners); `body`; `penInto` (the way out of a solid cell); `terrainContacts`; `step` (one ship against the terrain); sleep (`SLEEP_V`, `SLEEP_FRAMES`, `wake`, `wakeAt`); `reshape` (a block placed or broken aboard); `pieces` (a ship's cells in the pieces that touch); `shipSource`, `toWorld`, `toShip` | 31 KB |
| `src/ships/sh_broad.js` | `pairs` (the broadphase, sweep and prune); `contacts` (the narrowphase, corners in the other ship's grid); `pairMem`; `octOf` and the flush-face allow masks; `ridgesOf` and the ridge-across-ridge test (`opts.ridges`, on by default) | 18 KB |
| `src/ships/sh_world.js` | `world(bodies, joints)` and `worldStep(w, solid, dt, opts)`: every ship against the terrain and each other in one solve, the solve order, shock propagation, joints, islands; `reshapeShip` (reshapes, and splits a ship broken in two) | 25 KB |
| `src/ships/sh_joints.js` | `fixed`, `hinge` (limits, velocity motor); `jointsPrep`, `jointsSplit`, `jointsSolve`, called by the world step | 15 KB |
| `tools/spike/ship.mjs` | the game-booted bench: drops, rams, free flight, the player aboard, a 32-skiff fleet, chunk cost; on the custom body and, if installed, Rapier | 16 KB |
| `tools/spike/stairs.mjs` | random cube drops onto toy staircases, custom against Rapier from the same starts | 5 KB |
| `tools/spike/bench32.mjs` | the 32-ship bench in toy worlds (pile, flight, collisions; section 11.1), a tool like the two above, not one of the four modules; `--base <dir>` runs another checkout beside it | 6 KB |
| `tests/repo/r_spike.js` | 61 checks on toy worlds, no boot | 49 KB |

The sizes are of the commented source; the four modules the game carries come to about 88 KB before any
minification, against Rapier's 4.3 MB. Since #139 they are game source, `src/ships/` (Phase 4, section 14): each file is
one frozen object, `SHP_RIGID`, `SHP_BROAD`, `SHP_JOINTS` and `SHP_WORLD`, exported for tests. `tools/spike/rigid.mjs`,
`broad.mjs`, `joints.mjs` and `world.mjs` are now shims over `tools/spike/load.mjs`, which runs those four files, so the
benches, `r_spike` and its step hash run the code the game ships.

The two entry points:

- `step(b, solid, dt, opts)` moves one ship against the terrain. It is the original single-body solver, kept because it
  is the reference: one ship alone in a world moves under `worldStep` exactly as under `step` (an `r_spike` check).
- `worldStep(w, solid, dt, opts)` moves every ship of a world. This is the one the game will call.

`solid(x, y, z)` answers whether the integer cell is solid. The bench passes the game's `solidAt`; tests pass toy
functions (`y < 0` is a floor).

One frame of `worldStep`, in order:

1. Prepare each ship's buffers; a ship woken from outside wakes its island; joined ships wake together.
2. The broadphase pairs, then the sleepers an awake moving ship touches are woken with their islands, and the pairs are
   found again (up to 4 rounds) so the woken ships meet their contacts this frame.
3. The substep count, from the fastest ship and the fastest pair.
4. For each substep: gravity; each awake ship's terrain contacts; each pair's contacts; the shock pass; the effective
   masses and the warm-start impulses; the joints' prep; the split-impulse iterations (joints, then contacts); the
   velocity iterations (joints, then contacts); keep the impulses; move every awake ship.
5. Count still frames; build the islands; put to sleep each island whose ships are all still.

## 2. Why a custom body

The spike (`docs/VOID_MODE_SPIKE.md`) ran the same scenarios on a first custom body and on Rapier 0.21 against the
game's own world. Both worked: neither let a ship through a wall, both brought ships to rest. The custom body won on the
owner's rule (custom if both work) and on these:

| | Custom JS | Rapier 0.21 |
|---|---|---|
| Size in the html | tens of KB | 4,340,292 B, against 2.47 MB of headroom under the 45 MB cap |
| The terrain | read in place through `solid(x, y, z)` | a copy: 274,263 voxels built in 45-57 ms, rebuilt on every block edit near a ship |
| The first step | like any other | 17-67 ms (warm-up) |
| A 4,096-voxel ship dropped on hills | 0.41-0.47 ms a frame (since then 0.39) | 0.14 ms |
| Ram into a wall, 10 to 240 blocks/s | never through, deepest 0.2 | never through, CCD on or off, deepest 0.7 |

The custom body's gaps at the end of the spike were friction on slopes, ship against ship, joints and sleep. Sections
3 to 9 are how each was closed.

**What it is not.** It is not a general engine: every shape is a set of unit voxels on the ship's own grid, the world is
a grid of unit cells, and every contact is a voxel corner inside a solid cell. There is no swept (continuous) collision:
substeps keep every corner's move under a quarter block instead. Restitution is supported but off (e 0); ships do not
bounce.

## 3. Shapes

`shape(cells)` takes a ship's cells as `[[i, j, k], ...]` in its own grid and returns everything the solver needs,
built once per shape and shared by every body of that shape.

- **Mass:** one per voxel, so `mass = cells.length`.
- **Centre of mass:** the mean of the cell centres `(i + 0.5, j + 0.5, k + 0.5)`. A body's position `x` is its centre
  of mass in the world, and `q` (a unit quaternion) turns the ship's grid into the world. `toWorld` and `toShip`
  convert points between ship-grid and world coordinates (round trip within 1.5e-14).
- **Inertia:** the sum over voxels of the point-mass term plus each voxel's own:

  ```
  I = Σ ( |r|² 1 - r rᵀ ) + (1/6) 1      r = cell centre - centre of mass
  ```

  1/6 is a unit cube's inertia about its own centre (m (a² + a²) / 12 with m = a = 1). The inverse `Iinv` is kept.
- **Surface corners** `P`: the lattice points of every voxel that is not buried (a voxel with all six neighbours solid
  adds none), as a `Float64Array` relative to the centre of mass. These are the only points that ever touch anything.
  A 4-cube has 124 of its 125 lattice points (only the centre one, shared by its 8 inner voxels, is left out); a 16-cube
  has 2,716 corners for 4,096 voxels, so the cost grows with the surface, not the volume.
- **Corner normals** `NS` and `flat`: each corner's outward normal in ship space, the normalised sum of the exposed
  voxel faces it lies on. `flat` marks a corner inside one flat face (a single axis), whose normal the edge contacts use
  (section 4).
- **Radius:** the farthest corner from the centre of mass. It bounds the broadphase box and turns spin into speed for
  the substep count.
- **The box and `solid`:** `lo` and `hi`, the cells' box in ship space (`wakeAt` grows it), and `solid(i, j, k)`, whether
  a cell is the ship's (`shipSource` asks it).
- **The build** (#125) looks cells and corners up in dense arrays over the box (cells with a border of air, corners on
  its lattice, numbered as first met), not by string: 1.1 ms for a solid 16-cube, 0.6 ms for its hull, 0.26 ms for a
  526-block hull with ribs, against 9.6, 4.3 and 1.8 ms keyed by strings. The corners come in the same order, so the
  results are the same to the last digit.
- Built lazily for ship against ship: `gridOf` (the voxels as a dense `Uint8Array` over their bounding box) and
  `octOf` (for each corner, which of the 8 cells around it are solid, one bit each).

`body(sh, pos, q)` makes a body: `{ sh, x, q, v, w, contacts, still, asleep }`, `v` the velocity of the centre of
mass, `w` the spin (world frame, rad/s). The solvers add their own buffers to it on first use.

## 4. Terrain contacts

A contact is a ship corner inside a solid world cell. For each surface corner, each substep, `terrainContacts` turns
it into the world (`x + R p`), asks `penInto` for the way out of the cell it sits in, and writes a row of 9 numbers
(`GS`): the corner's index, its offset r from the centre of mass, the normal, the depth and a face code (1-6 for
+x, -x, +y, -y, +z, -z; 7 for an edge contact; 0 buried).

### The way out of a cell: `penInto`

`penInto(solid, px, py, pz, o, prev, pc, allow)` returns 0 when the cell is open, 1 with a way out, 2 when buried (no
open face beside the cell). It chooses a face of the cell whose neighbour is open, in this order of preference:

1. **The face held:** `pc`, the face this corner pushed out of the substep before, while it is still open. A resting
   contact keeps its normal.
2. **The face it came in through:** from `prev`, where the corner was the substep before, the face whose plane the
   segment from `prev` crossed last (the largest crossing time along x, y and z).
3. **The nearest open face.**

The depth is the distance from the point to the chosen face's plane. `allow` is a bit mask of the faces that may be
chosen (126, all six, for the terrain; section 6 for ships).

**Why the order** (step 3, #97). With the nearest face alone, a corner exactly on a cell's side boundary (x 18.0, as on
any ship flying level on the grid) falling onto a step top found the riser beside it at depth 0. The contact pushed
sideways while nothing held the ship up, and friction turned the fall into a throw: a level 4-cube landing on a step
edge left at 18.8 blocks/s with a spin. With the entry face it leaves at 5.4, and a cube on a toy 1:2 staircase slides
42 blocks instead of 248.

A **buried** corner (all six neighbours solid, only possible after a deep overlap) gets depth 1 and a normal against
its own velocity, so it backs out the way it came.

### Edge contacts

The corner-only contact has a blind spot: where a step's edge presses into the middle of a flat ship face, nothing of
the ship is inside the step except the corners near it, and those sit close to the riser, so their nearest way out is
straight downhill. A 16-cube settled on a 1:4 staircase held 41 contacts, 17 of them riser normals, with friction at its
limit on 34.

The fix (step 4, #98): a `flat` corner whose cell's way out points well away from the inward normal of its own face
(dot under `EDGE_DOT`, 0.7) is taken to be a step edge pressing into that face. If open air lies within `EDGE_MAX`
(0.5) along the face's inward normal (`rayDepth`, a short grid walk), the contact pushes along the face's normal with
that depth instead (code 7). The same 16-cube now holds 15 contacts, 1 of them a riser, friction at its limit on 8.
`opts.edges`, default on.

## 5. The solver's maths

The solver is **sequential impulses** with an accumulated clamp, the scheme of Box2D and Bullet's sequential-impulse
solver: each contact is a constraint on the relative velocity at its point, solved one after another, several times a
substep, each time correcting what the others disturbed.

### 5.1 State and integration

Each body has position x, orientation q, velocity v and spin ω. Each substep of length h:

```
v ← v + g h                                   gravity
R ← rot(q);  W ← R Iinv Rᵀ                     the world inverse inertia, once a substep
(contacts and joints solved: v, ω change; the split impulse gives v', ω')
x ← x + (v + v') h
q ← normalise( q + (h/2) (0, ω + ω') ⊗ q )
```

This is semi-implicit (symplectic) Euler: the velocity is updated first and the new velocity moves the body. The
pseudo-velocities v', ω' of the split impulse (5.5) move the body this substep only and are then dropped.

### 5.2 The normal row

For a contact at offset r_a from a's centre of mass (and r_b from b's, for a pair), with normal n pointing from b toward
a (for the terrain, out of the ground), the relative speed along n is

```
u  = (v_a + ω_a × r_a) - (v_b + ω_b × r_b)
vn = u · n
```

The effective inverse mass along a direction d at offset r is

```
k(d) = 1/m + d · ( (W (r × d)) × r )
```

summed over both bodies for a pair (a sleeping body, or the terrain, adds nothing: it is immovable). Each iteration:

```
Δj = (target - vn) / k(n)
J  ← max(0, J_old + Δj)          the accumulated clamp: the total impulse never pulls
Δj = J - J_old
v_a += n Δj / m_a      ω_a += W_a (r_a × n Δj)
v_b -= n Δj / m_b      ω_b -= W_b (r_b × n Δj)
```

Clamping the accumulated impulse J rather than each Δj lets a later iteration take back part of an earlier push, which
is what makes the iterations converge on a stack. The target is 0 (no approach) or, with restitution, `-e min(vn0, 0)`,
where vn0 is the normal speed before the solve. e is 0 by default.

### 5.3 Friction

Two fixed tangents per contact: t1 = n × up (or n × east when n is nearly vertical), normalised, and t2 = n × t1. Each
has its own accumulated impulse. Friction is a cone (#121, `opts.cone`, on by default): the two are solved together, as
one 2×2 system with the effective masses along t1 and t2 and the cross term k12 (an impulse along t1 moves the point
along t2 through the ship's turn), for the change that brings the tangent speed to 0; then the pair is kept within
`|(J_t1, J_t2)| ≤ μ J_n` as one vector, with the normal impulse of this iteration. That is how Rapier does it. μ is 0.5.

Before #121 each tangent was solved and clamped on its own (box friction, `cone: false`): a square, up to √2 μ along a
diagonal. A 3-cube pushed at 6 blocks/s on flat ground stopped in 1.75 blocks along an axis but 1.26 along a diagonal,
and a slide at 22.5° came out at 10°, turned towards the nearer tangent. In the cone it stops in 1.75 to 1.79 in every
direction (1.80 in theory, v²/2μg) and keeps its heading to within 1.2°. Solving the two tangents from the same speed
without the cross term (Jacobi) or one after the other and then clamping the pair both left a slow creep: a ship in a
pile sliding at 0.06 blocks/s for a thousand frames, a pile awake past frame 1,600. The 2×2 solve holds a contact still.

### 5.4 Iterations

`iters` (6 by default) passes over every row: joints first, then contacts, each contact's normal row then its friction
(the two tangents together). More iterations bring the answer closer to the exact one; 6 is enough for everything in
section 11 except tall piles of equal ships (section 12) and mass ratios, which shock propagation handles (section 7).

**The order** (#119, `opts.order`, on by default in `worldStep`). Sequential impulses are Gauss-Seidel: each row sees the
impulses of the rows before it in the same pass. `worldStep` sorts the contacts before the solve: terrain contacts
first, then each pair's by the height of its lower ship, a tie kept in the order found. The ground's push then reaches
the top of a stack within one pass, instead of one ship per pass. In the order found (the broadphase's), a 32-ship
pile awake as one island kept slumping; ordered, it settles in about half the frames for half the cost (step 9 in 11.2).
Top first is worse than either. The sort costs nothing measurable: the all-awake pile is 1.23-1.32 ms a frame against
1.36-1.38. The height is along y, as gravity is; Phase 4 orders along each ship's own down.

### 5.5 Split impulse: position correction without added speed

Contacts end every substep a little inside the ground, and the depth has to come out. The first body fed it into the
velocity (Baumgarte stabilisation): target = β/h · max(0, depth - slop). That speed stayed in the ship: a ship held by
one or two corners on a step edge was kicked over the edge each substep and rolled on down gentle stairs.

The split impulse (step 4, #98) solves the depth on its own, before the velocity rows, against pseudo-velocities that
start at zero each substep:

```
vn' = relative pseudo-velocity along n
Δp  = (β/h · max(0, depth - slop) - vn') / k(n)
P   ← max(0, P_old + Δp)
v' += n Δp / m,   ω' += W (r × n Δp)
```

with β 0.25 and slop 0.01. v' and ω' move the ship this substep and are dropped. The ship comes out of the ground and
keeps none of the push as speed. `opts.split`, default on; with it off the bias goes back into the normal row's target.

### 5.6 Warm starting

A contact that persists starts each substep with the impulses it ended the previous one with, applied before the
iterations, so a resting ship is already held when the solve begins instead of being caught from nothing (step 2, #96).

- A terrain contact is the same when the same corner pushes out of the same face code as the substep before (kept per
  body in `warm`: three impulses and the face, per corner).
- A pair contact is the same when the same corner of the same ship, in the same pair, pushes out of the same face of the
  other ship, and it was in contact in the previous substep (kept in the pair's memory, `wj`, `wc`, `wt`).
- A joint keeps its accumulated impulses from substep to substep (scaled the same way).

Impulses scale with the substep length, so when the substep count changes, the kept impulses are multiplied by
hs = h / h_prev. A 2 x 10 x 2 tower standing on end jittered at up to 0.16 blocks/s without warm starting and is still
with it.

### 5.7 Substeps: the tunnelling guard

The frame is cut into n substeps so that no corner moves more than 0.25 blocks in one:

```
speed = |v| + |ω| · radius                     for a ship (an upper bound on any corner's speed)
n     = min(32, max(1, ⌈speed · dt / 0.25⌉))
```

`worldStep` takes the largest n over every awake ship and every pair (a pair counts the sum of its two speeds, the
fastest they can close), and every ship in the world shares those substeps. A corner cannot cross more than a quarter of
a cell between two looks, so it is caught within a quarter block of a wall's face and pushed back out the way it came.
32 substeps cap this at 8 blocks a frame: 480 blocks/s at 60 fps, 240 at 30. Past that a corner can land past a thin
wall's middle and be pushed out of the far side (`docs/LANDMINES.md`). The owner's 60 blocks/s is 1 block a frame,
4 substeps for a ship flying straight.

### 5.8 One substep in `worldStep`, in full

1. Gravity on every awake ship; its rotation matrix and world inverse inertia (`frame`); its pseudo-velocity zeroed.
2. Its terrain contacts, written to the world contact array (stride `WC` = 31), with their warm impulses.
3. Each active pair's contacts (`contacts` with the pair's memory), with their warm impulses, and the shock flag.
4. The shock pass, if any contact had a heavy ship on a lighter one.
5. For every contact: the tangents, the normal speed before the solve, the effective masses (along n, t1 and t2, and
   the cross term of the friction cone), the warm impulses applied.
6. `jointsPrep`: the joints' anchors, errors and mass matrices, and their warm impulses.
7. The solve order (5.4): the contacts sorted from the ground up.
8. The split impulse: `iters` passes over the joints, then `iters` passes over the contacts, in that order.
9. `iters` passes of the velocity rows (joints, then contacts in that order).
10. The impulses kept for the next substep; every awake ship moved.

The world contact layout (`WC` = 31 numbers): 0 ship a, 1 ship b (-1 the terrain), 2-4 r_a, 5-7 r_b, 8-10 n, 11 depth,
12 k along n, 13-15 t1, 16-18 t2, 19-20 k along t1 and t2, 21-23 the accumulated impulses, 24 the normal speed before
the solve, 25 the split impulse, 26 kind (0 terrain, 1 pair), 27 corner, 28 face, 29 the lower ship's share (section 7),
30 the cross term k12 (5.3).

**No allocation in the hot loop.** Everything a corner or a substep touches is a scalar or a typed array kept on the body
or the world (step 1, #95). The first version allocated vectors per corner; the fleet of 32 skiffs went from 2.8-2.95 ms
to 1.8-2.0 ms a frame with the physics unchanged.

## 6. Ship against ship

### 6.1 The broadphase: `pairs`

Each ship gets a world box: its centre of mass plus its radius each way, grown by how far it can move this frame (its
velocity times dt, and its spin times its radius times dt), so a fast ship meets what lies along its path, not only where
it ends. **Sweep and prune** on x: the boxes are sorted by their low x, and each is compared only with those that start
before it ends; y and z overlap is checked after. The order is kept between calls and re-sorted by insertion, nearly
linear when ships move a little each frame. Two sleeping ships never pair; a sleeper and an awake ship do. No allocation
once the arrays have grown (step 5, #100).

| Ships flying at random | ms a call | Pairs a frame |
|---|---|---|
| 32 | 0.008 | 5.7 |
| 200 | 0.023 | 19.7 |
| 1000 | 0.16 | 21.5 |

### 6.2 The narrowphase: `contacts(a, b, out, mem)`

Each ship's corners are taken into the other ship's own grid (the inverse of its rotation, about its centre of mass) and
met with `penInto` on that ship's dense voxel grid, exactly as corners meet the terrain. The way out is turned back to
the world, and b's corners in a are flipped, so every normal points from b toward a (step 5, #101). Corners outside the
other ship's bounding sphere or box are skipped before any lookup. A pair contact row is 9 numbers (`NS`): the world
point, the normal, the depth, whose corner it is (0 a's in b, 1 b's in a) and its index.

Two skiffs overlapping by a cabin's width (136 contacts, 272 corners each) take 0.018 ms.

**Ridge across ridge** (#128, `opts.ridges`, on by default since #133, the owner's call). Corners miss two edges crossing between their corners
(section 12). A ship's ridges (`ridgesOf`: the unit lattice edges with one solid cell of the four around them, each with
its way out) are met in pairs: each ridge of a near b against the ridges of b starting within 1.5 cells of its middle.
A pair gives a contact when the closest points of the two segments lie strictly inside both (a crossing at a corner is
the corners' case), the two are not near parallel (|d × e| ≥ 0.2), the normal d × e points out of b's ridge and a's
ridge points into b, the depth along it is between 0 and `RIDGE_MAX` (0.5; deeper, the corners have it), and each
point lies inside the other ship. Two of these tests cover each other (a's ridge pointing into b, and b's point inside
a): either alone rejects a's top ridge just under b's, deep inside it. Ridge rows (kind 2) warm start from a map in the pair's memory keyed by the two ridges; without it a pile
sleeps four times later.

### 6.3 The pair's memory: `pairMem`

Ships built on a grid often lie on the same grid as each other: two level ships, one on top of the other. Then a corner
lies exactly on the other ship's side boundary, and the nearest way out is a side face at depth 0, as with the terrain in
section 4. A 1 x 1 x 4 beam resting aligned on another gave 8 contacts, every one sideways at depth 0, none upward: it
would sink through.

The cure is the terrain's: each corner's way out should be the face it came in by, or the face it held. The world keeps
one memory per pair, from frame to frame (#107): for each corner of each ship, its last place in the other ship's grid and
the face it pushed out of. With it, a beam or a 4-cube lowered onto an aligned twin pushes straight up at every depth,
in both orders of the pair. It costs about 18 µs a call for two 8-cubes with 128 contacts, against 14 µs without (every
corner's place must be kept, so the sphere skip is off).

### 6.4 Flush faces: `octOf` and the allow masks

Even with the memory, ships whose sides lie in one plane fell through each other: a 5-beam dropped onto a 4-beam, both
one block wide on the same z, sank a whole block. The corners on the shared side plane flicker in and out of the other
ship as it drifts by 1e-2, and each one that comes back in has crossed only that plane, so it took the side face at depth
0 again (#111).

The rule: **a face of the other ship may push a corner out only toward the corner's own body**, that is, only if one of
the corner's own solid cells lies on the side it pushes to. Two faces flush and facing the same way never touch. Two
ships flush side by side still push apart, since each one's body lies behind its corners.

How it is computed, per pair per call: for each of b's three axes, turned into a's frame, and each of the 8 cells around
a corner (`OA`), which of b's faces push toward that cell (24 dot products). A corner's allowed faces are the union over
its solid cells (`octOf`, a byte), looked up in a 256-entry table (`AL`) filled on first use each call. The mask goes to
`penInto` as `allow`. The terrain is unchanged (`step` gives the same bits on the seeded drops).

| Case | Before | After |
|---|---|---|
| Beam 0.05 into an aligned beam, no memory | 8 contacts, all sideways at depth 0 | 8, all up 0.05 |
| Beams of 5, 8 (0.5 along), 12 dropped on a beam of 4 | sink 1 block | rest (gaps 0.002 to 0.010) |
| 4-cube 0.1 into the side of an aligned 4-cube, 0.5 higher | 32 sideways | 32 sideways (unchanged) |
| Two 8-cubes, 128 contacts, a `contacts` call with memory | 17.4 µs | 21 µs |
| 32 3-cubes into a pit (3 runs) | 0.50 ms a frame, asleep at 635 | 0.44 ms, asleep at 481 |

### 6.5 The pair in the solve

A pair contact row is the same as a terrain row with a second body: r_b is measured from b's centre of mass, the
effective mass sums both ships' terms, and each impulse acts on a with +j and on b with -j. A sleeping ship counts as
immovable (k 0, no push): a still ship touching a sleeper rests on it as on the terrain (section 9).

## 7. Shock propagation

**The problem.** Sequential impulses pass a load down a stack one contact at a time, a little each iteration. With a
heavy ship on a light one, the light one's contacts with the ground and with the heavy one fight, and 6 iterations do
not carry the heavy one's weight through. A 6-cube (216) resting on a 2-cube (8), a mass ratio of 27, crept a block
into it; once a corner was deeper than the light cube's half-width its shortest way out was sideways, and it fell
through. 48 iterations held it. A light ship on a heavy one was fine.

**The fix** (#112, `opts.shock`, on by default). In a pair contact pointing up or down (|n.y| > 0.7) where the lower
ship is lighter than the upper, and the ground holds the lower ship up, the lower ship takes none of that contact's
impulses. To the ship on top it is the ground. In the maths, the lower ship's term is multiplied by s = 0 (slot 29) both
in the effective mass and in the impulse it receives:

```
k = k_upper + s · k_lower           Δv_lower = s · (its share of -Δj)
```

**Held by the ground** means: it touches the terrain from above (a terrain contact with n.y > 0.7), or it is asleep, or
it rests on a ship that is so held. A pass over the vertical pair contacts spreads "grounded" up the stacks each substep,
until nothing changes (at most one round per ship). The pass runs only in a substep that has some heavy-on-light contact.

**Where it does not apply.** A stack in free flight (nothing grounded): both ships take their share and the momentum is
kept (a 6-cube striking a 2-cube from above in open space keeps the momentum to 1e-6). Equal masses, or the lighter ship
on top: nothing to fix. A sleeping upper ship: no mass on either side would be left in the row.

**The cost.** While held, the lower ship's response to the upper one (friction drag included) is lost. That is right only
because the ground would have taken it.

| Case (6 iterations) | Before | After |
|---|---|---|
| 6-cube dropped 2 onto a 2-cube (27 to 1) | sinks through (2.0 deep; held only at 48 iterations) | rests, sunk 0.000 (deepest 0.094 on landing) |
| 6-cube dropped 15 onto a 2-cube | sinks through | rests (deepest 0.37 on landing) |
| 2-cube under a 4-cube under a 6-cube | both upper ones fall through | stands (gaps 0.010, 0.000), all asleep |
| Beams of 12 and 8 on beams of 4 and 2, off the grid by 0.3 | the upper beam falls and rolls over | rests |
| 6-cube striking a 2-cube from above in open space | momentum kept | momentum kept (to 1e-6) |
| 32 equal 3-cubes into a pit (3 runs) | 0.44 ms a frame | 0.45 ms (nothing lighter underneath) |

## 8. Joints

`tools/spike/joints.mjs` (#113). A joint holds an anchor point of ship a on the same point of ship b, or of the world
when b is null. Its rows are solved in the same substeps and iterations as the contacts.

```js
const j1 = fixed(a, b, anchor);                       // anchor: a world point
const j2 = hinge(a, null, anchor, axis, {            // axis: a world direction; null b: the world
  lo: -0.5, hi: 0.5,                                 // limits, radians from the angle when joined (optional)
  motor: { speed: 3, maxTorque: 2000 },              // velocity motor (optional)
  collide: false,                                    // joined ships do not collide unless true
});
const w = world([a, b], [j1, j2]);
```

At creation the anchor is kept in each ship's own frame (`la`, `lb`), and so are the hinge axis (`axa`, `axb`) and a
reference direction square to it (`refa`, `refb`, for the angle). A fixed joint keeps `q0`, b's turn to a's when joined.

### 8.1 The rows

**The point (both kinds), 3 rows solved as one block.** With r_a, r_b the anchor's offsets this substep and
C = p_a - p_b the anchor's drift:

```
K   = (1/m_a + 1/m_b) 1 - [r_a]× W_a [r_a]× - [r_b]× W_b [r_b]×
Ċ   = (v_a + ω_a × r_a) - (v_b + ω_b × r_b)
λ   = -K⁻¹ Ċ                     velocity rows
λ'  = -K⁻¹ (Ċ' + β/h C)          split rows, on the pseudo-velocities
```

and λ acts at the anchor, +a, -b. Solving the 3 x 3 block at once (`inv3`) rather than three rows in turn holds the
point in one pass.

**The fixed joint's turn, 3 rows.** The turn error is a rotation vector:

```
e = q_a ⊗ conj(q_b ⊗ q0)
E = ±2 · (e.x, e.y, e.z)          the sign of e.w, so the shorter way round
K_A = W_a + W_b
λ  = -K_A⁻¹ (ω_a - ω_b)           velocity
λ' = -K_A⁻¹ (ω'_a - ω'_b + β/h E)  split
```

**The hinge's axis, 2 rows.** With a's axis `ax` in the world and two directions t1, t2 square to it, the error is how
far b's axis has turned off a's, measured on t1 and t2: `E = ((ax_b × ax_a) · t1, (ax_b × ax_a) · t2)`. The 2 x 2 block
K_ij = t_i · (W_a + W_b) t_j is inverted directly, and the rows stop relative spin about t1 and t2 while leaving spin
about the axis free.

**The limit, 1 row, one-sided.** The angle is `atan2` of a's reference direction against b's, about the axis. Below `lo`
the row pushes only toward +, above `hi` only toward - (an accumulated clamp to one sign). Its split row takes the angle
past the limit out (with a slop of 0.002 rad). When the limit side changes, its accumulated impulse resets.

**The motor, 1 row.** Toward a target relative spin `speed` about the axis (a's spin less b's, rad/s), with the
accumulated impulse clamped to ±maxTorque · h a substep: a torque of at most maxTorque. A velocity motor only, by the
owner's call; no servo to an angle.

The order inside an iteration: motor, limit, the turn rows, then the point, so the point is the last word and the best
held. Every row is warm started from the substep before (scaled by hs, as contacts).

**Position errors go through the split impulse,** never as real speed (no Baumgarte). The pendulum below loses energy
instead of gaining any (its swing shrinks; section 12); that is the price of never pumping energy in.

### 8.2 Joined ships in the world

- Two ships joined do not collide with each other (`skip`), unless `collide` is set.
- Joined ships wake each other: a ship joined to an awake ship is woken, repeated until nothing changes.
- They sleep only as one island (section 9).
- A joint whose ships both sleep is skipped (`off`).

**The world as a joint's b** is a stand-in, `STATIC = { world: true, x, q, asleep: true }`. Its first field matters: built
as `{ x, q, asleep }` it shared V8's hidden class with the ships and made every frame of the 32-ship pile 10% slower,
joints or none (0.495 ms against 0.450). Found by bisecting the module; changing number literals to doubles did not help.

### 8.3 Measured

`r_spike`, 8 checks, each seen to fail with its row or rule broken; 6 iterations, 60 Hz.

| Case | Result |
|---|---|
| Pendulum: a 2-cube hinged to the world 3 from its centre, released level | anchor held to 0.0154; stays in its plane (z exactly 0); period 2.84 s against 2.98 s in theory for a level release (-5%, the swing shrinking); turns back at 19.77, 19.57, 19.38, 19.21 and 19.06 of 20 in 8 s |
| The same hung 2 along its axis (the turn rows at work) | axis in line to 6.7e-3 rad, 0.02 along it |
| Limits ±0.5 | stops at -0.544 (0.044 past), rests on the limit at -0.502, sleeps |
| Motor, speed 3, a centred 2-cube | spins at 3.0000 after 1 s, anchor still |
| Motor on the pendulum, maxTorque 200 (its weight's torque is 480) | cannot lift it: never above 0, hangs at -1.25 |
| The same, maxTorque 2000 | lifts it to 1.97 rad in 2 s |
| Fixed pair, thrown spinning onto the ground | distance held to 0.0037, turn kept (dot 1.000000), both asleep together |
| A ship at rest on the ground with a pendulum hinged to it | never sleeps while the pendulum swings |
| Chain of 8 hinged 2-cubes falling from level | worst anchor error 0.0132 (0.0195 for a chain of 4); axis 8.8e-3 rad; about 0.09 ms a frame |
| Two ships on a fixed joint, half inside each other | do not move |
| 32 3-cubes into the pit, no joints | 0.451 ms a frame, the same as before joints |

## 9. Sleep and islands

### 9.1 Still, and asleep

A ship is **still** in a frame when every point of it moves under `SLEEP_V` (0.05 blocks/s), taking
`|v| + |ω| · radius` as the bound. A ship still for `SLEEP_FRAMES` (30) frames in a row may sleep (step 2, #96). A
sleeping ship:

- is skipped by gravity, the terrain contacts and the move, and keeps its place whatever the world does;
- never pairs with another sleeper;
- counts as immovable in a contact with an awake ship;
- costs nothing: 32 skiffs at rest cost 0.001 ms a frame, against 1.9 ms awake.

So **a sleeping ship does not notice the world changing under it.** The game must wake it when a block near it changes
(section 14). `wakeAt(bodies, x, y, z)` does that for one block edit (#122): it wakes every sleeper whose box of cells,
grown by `1 + √3/2` in ship space, holds the edited cell's centre taken into ship space. So any cell whose cube comes
within a block of the ship's box wakes it, however the ship is turned; the test is a box, so a few cells near a turned
ship's corners wake it needlessly, which costs a frame or two awake. In `worldStep` the woken ship wakes its island at
the start of the next frame (9.2). The loop costs one rotation per sleeper and edit; a game with many sleepers would ask
the broadphase first.

### 9.2 Islands

`step` puts a ship to sleep alone. In the world, ships sleep and wake by **islands** (#114). An island is the ships
touching each other in some substep of this frame (`tch`), or joined, directly or through others, together with the
ships each one fell asleep with. One union-find a frame over those links (typed arrays, `w.isl`, `w.ready`):

- an island falls asleep, in one frame, once every ship of it is asleep or has been still for `SLEEP_FRAMES`;
- each of its ships then keeps the island's list (`isle`);
- waking any one of them wakes them all (`wakeUp`), whether a moving ship touches it or the game calls `wake()` (the
  world sees a ship woken from outside with an `isle` at the start of the frame and wakes its island).

**A still ship touching a sleeper** does not wake it: it rests on it as on the terrain and joins its island when it falls
asleep itself. A moving ship (at least `SLEEP_V`) touching a sleeper wakes its island. Without this rule two ships at rest
on each other would keep waking each other.

**The pair rounds.** Two sleeping ships are never paired. When a moving ship wakes an island in the pair pass, the pairs
are found again (up to 4 rounds), so the woken ships meet their contacts with each other in that same frame, not a frame
later after a substep of falling into each other.

| Case | Before (ships sleep alone) | After (islands) |
|---|---|---|
| Sleeping stack of three 2-cubes, ground removed, bottom woken | the bottom falls alone; the two above hang asleep | all three fall together (2.57 in 0.5 s, gaps within 0.003) |
| A 2-cube at 12 blocks/s striking the bottom of a sleeping stack | the bottom one wakes | all three wake in that frame, with their 4 pairs |
| A 4-cube landed on a 4-cube | they fall asleep in turn | the same frame |
| Tower of four 2-cubes, all asleep at frame (6 / 12 iterations) | 151 / 143 | 177 / 152 |
| A 33rd 3-cube dropped on the sleeping pile: back asleep at / ms a frame | 371 / 0.264 | 320 / 0.275 |
| 32 3-cubes into the pit: all asleep at / ms a frame (p99) | 481 / 0.451 (3.3) | 926 / 0.80 (3.4) |

**The cost is the pile.** Awake as one island, nothing pins the lower ships of a 15-high pile, and with 6 iterations it
keeps slumping (ships at 1 to 4 blocks/s as late as frame 840) until it settles a little lower (top 15.4 against 15.9).
Before, each ship that came to rest was frozen and held the rest up. A middle way was measured: a ship falls asleep once
it and every ship it touches or is joined to are still, and still wakes its whole island (0.62 ms a frame, asleep at
652). Full islands were kept, as only they put a stack to sleep and wake it whole, and 0.8 ms for 32 ships is well inside
a frame. The choice is a row on the Running Decisions page (`sp-islands-114`; Undo builds the middle way).

**The solve order took most of that cost back** (#119, 5.4). With the contacts solved from the ground up, the same pile
sleeps at frame 414 for 0.40 ms a frame (p99 3.0), cheaper than before islands; over six seeds the 3-cube piles sleep
at 289 to 414 (mean 352), against 242 to 1012 (mean 553) unordered. Dropping a 33rd 3-cube on a sleeping pile wakes it
all; over five seeds the pile is back asleep at 120 to 219, and 920 for one (seed 3), where unordered two of the five
were still awake at frame 1200. With friction in a cone (#121, 5.3) the pile sleeps at 380 for 0.42 ms, and after the
33rd cube all five seeds are asleep again by frame 212 (step 10 in 11.2).

## 10. The tuning knobs

The options of `step` and `worldStep` (`opts`):

| Option | Default | What it does | Turn it when |
|---|---|---|---|
| `g` | -20 | gravity, blocks/s², along y | per dimension (the game's own gravity); 0 in open space |
| `e` | 0 | restitution: the share of the approach speed sent back | ships should bounce (they should not, for now) |
| `mu` | 0.5 | friction coefficient | ships slide too far or stick on slopes |
| `cone` | true | friction in a cone (5.3); false: each tangent on its own (a box) | only to compare |
| `iters` | 6 | solver passes a substep (split and velocity each) | tall stacks slump or settle slowly (12 settles them sooner); cost grows linearly |
| `warm` | true | warm starting | only to compare (`--no-warm`) |
| `sleep` | 30 (`SLEEP_FRAMES`) | still frames before sleeping; 0 never sleeps | benches that must keep ships awake |
| `edges` | true | edge contacts on flat faces | only to compare (`--no-edges`) |
| `split` | true | split-impulse position correction (off: Baumgarte) | only to compare (`--no-split`) |
| `shock` | true (`worldStep` only) | shock propagation | only to compare |
| `order` | true (`worldStep` only) | solve the contacts from the ground up (5.4) | only to compare |
| `ridges` | true (`worldStep` only; on since #133) | ridge-across-ridge contacts between ships (6.2) | ships must not sink into each other edge on edge (costs settling time, section 12) |

The constants, in the code:

| Constant | Value | Where | Effect |
|---|---|---|---|
| substep reach | 0.25 blocks | `step`, `worldStep` | the tunnelling guard; smaller costs more substeps |
| substeps at most | 32 | `step`, `worldStep` | 8 blocks a frame; the top safe speed is 8 / dt |
| `slop` | 0.01 | both | depth left alone; resting ships sit this deep |
| `beta` | 0.25 | both, joints | the share of the depth (or joint error) taken out each substep |
| `SLEEP_V` | 0.05 blocks/s | `rigid.mjs` | still below this |
| `SLEEP_FRAMES` | 30 | `rigid.mjs` | half a second still, then sleep |
| `EDGE_DOT` | 0.7 | `rigid.mjs` | how far off a face's normal a way out must point to be an edge |
| `EDGE_MAX` | 0.5 | `rigid.mjs` | how close open air must be along the face normal |
| `RIDGE_MAX` | 0.5 | `broad.mjs` | the deepest ridge-across-ridge contact; deeper, corners take over |
| shock threshold | \|n.y\| > 0.7 | `worldStep` | which pair contacts count as one ship on another |
| limit slop | 0.002 rad | `jointsSplit` | angle past a hinge limit left alone |
| pair rounds | 4 | `worldStep` | wake-then-pair passes a frame |

## 11. Measurements

All in node 26 on one machine, 3 runs each unless stated, except the browser table in 11.1.

### 11.1 Where the body stands (main after #114)

The 32-ship target, in toy worlds (`worldStep`; the scratch bench these came from is now `tools/spike/bench32.mjs`):

| Scenario | Mean ms a frame | p99 |
|---|---|---|
| Pile: 32 3-cubes dropped into a 10-wide pit, frames 60-400 (up to 32 awake, up to 357 pair contacts) | 1.33-1.34 (1.24 before #121, 1.37 before #119) | 3.9-4.0 (3.3 before #121) |
| Flight: 32 4-cubes at 30 blocks/s with spin, no contacts | 0.35 | 0.64 |
| Collisions: 16 head-on pairs of 4-cubes closing at 20 blocks/s (up to 512 contacts) | 0.21 | 0.31 |
| The pit pile's full run, to all asleep at frame 380 (414 before #121, 926 before #119) | 0.42 (0.40, 0.80) | 3.2 (3.0, 3.4) |
| 32 resting skiffs | 0.001 | |

These are with ridges off. With ridges on, the default since #133, the pile sleeps at frame 784, at about 2.9 ms a
frame awake against 2.1 (section 12). `bench32.mjs` with the defaults after #135 (node 26, 3 runs): the pile, frames
60-400, 2.85-3.07 ms mean, p99 7.9-8.9; seed 3 asleep at frame 784, seed 42 at 918 (up to 554 and 416 pair
contacts); flight 0.33-0.35 (p99 0.39-0.43); collisions 0.32-0.33 (p99 0.47-0.52). The ridges roughly double the
pile's p99, still about half a 60 fps frame at worst.

A frame at 60 fps is 16.7 ms: 32 ships piled and awake use under a tenth of it on average and about a quarter in the
worst frames.

The game-booted bench (`tools/spike/ship.mjs`, against the game's world, seed 1337):

| Scenario | Result |
|---|---|
| Skiff (154 voxels, 356 corners) dropped on hills | 0.034 ms a frame (p99 0.49); deepest 0.126; at rest at frame 179; slid 5.2 |
| 10-cube (1,000 voxels, 988 corners) | 0.136 ms (p99 0.36); deepest 0.063; at rest at 391; slid 22.8 |
| 16-cube (4,096 voxels, 2,716 corners) | 0.387 ms (p99 0.96); deepest 0.105; at rest at 512; slid 19.4 |
| Skiff ramming 3-thick and 1-thick walls at 10 to 240 blocks/s | never through; deepest 0.20; 0.04-0.09 ms a frame |
| Free flight, skiff / 10-cube / 16-cube | 0.013 / 0.033 / 0.085 ms |
| Fleet of 32 skiffs dropped together | 0.52 ms a frame over the run; all at rest by frame 300; then 0.001 |
| The player aboard a turning, pitching, bobbing skiff | feet at the deck top (1.0001) throughout; stops at the bow rail; 0.002 ms |
| Chunk generation / meshing | 1.107 ms (p99 7.2) / 0.835 ms (p99 2.9) a chunk; 33 ms a new column at RD 8 |
| Top speed the chunk loader keeps up with | 232.6 blocks/s at 60 fps, 116.3 at 30 (node, no GPU upload) |

In the browser (headless Chrome 159, the same machine, the same scenarios in a blank page; 3 runs each, after #116, so
before the solve order):

| Scenario | Node 26, mean / p99 ms | Chrome 159, mean / p99 ms |
|---|---|---|
| Pile, frames 60-400 | 1.36-1.37 / 4.1 | 1.33-1.52 / 4.3-4.6 |
| Pile, the full run to all asleep | 1.07-1.08 / 3.5-3.8 (asleep at 926) | 0.99-1.11 / 3.3-4.3 (asleep at 928) |
| Flight, 32 4-cubes | 0.34-0.35 / 0.41-0.44 | 0.32-0.35 / 0.4-0.5 |
| Collisions, 16 head-on pairs | 0.22 / 0.38 | 0.21-0.23 / 0.3-0.4 |

Chrome costs the same as node to within 10%: both run V8, and the body touches no DOM. The full-run means here count the
first frames (the JIT warming up, up to 13 ms once), so they sit above the 0.80 measured over a longer run. The results
are not bit-identical across the two (the pile falls asleep two frames apart): `Math` functions may differ by an ulp
between V8 versions, so replays or lockstep would need their own care. Not measured: the body beside the game's own
frame (the renderer and its garbage).

### 11.2 Step by step

Each step was one PR, measured before and after.

**Step 1, performance** (#95): scalars and typed arrays, nothing allocated a corner.

| Measure (ms a frame) | Before | After |
|---|---|---|
| Fleet, 32 skiffs, mean | 2.81-2.95 | 1.79-1.98 |
| Fleet, all at rest (the last 120 frames) | 3.06-3.19 | 1.86-2.02 |
| 16-cube drop, mean | 0.40-0.43 | 0.34-0.41 |
| 16-cube free flight | 0.10 | 0.06 |

**Step 2, warm starting and sleep** (#96).

| Fleet, 32 skiffs (ms a frame) | Neither | Warm | Warm and sleep |
|---|---|---|---|
| Mean over the run | 1.96 | 1.89 | 0.49 |
| All at rest | 2.02 | 1.93 | 0.001 |

On the terrain the skiff comes to rest at frame 230 instead of 323 and slides 6.6 blocks instead of 14.6.

**Step 3, the way out follows the motion** (#97): a level 4-cube landing on a step edge leaves at 5.4 blocks/s, not 18.8;
a cube on a toy 1:2 staircase slides 42 blocks, not 248. Walls, the fleet, the drops and the player aboard unchanged.

**Step 4, edge contacts and split impulse** (#98, #99).

| Bench | Before (neither) | After (both) |
|---|---|---|
| Skiff drop, rests at frame | 241 | 179 |
| Skiff drop, travel | 6.7 | 5.2 |
| 10-cube drop, rests at frame / travel | 344 / 20.1 | 391 / 22.8 |
| 16-cube drop on the hillside, rests at frame / travel | never / 41.4 | 512 / 19.4 |
| Fleet, mean ms a frame | 0.53-0.59 | 0.51-0.56 |
| Fleet, all at rest from frame | 308 | 300 |

Split alone gives the hillside fix; edges alone leave the 16-cube sliding. Random drops onto toy stairs, 8 a cell, 10 s
each, at rest at the end (`tools/spike/stairs.mjs`):

| Stairs (4, 8, 16-cubes) | Custom before step 4 | Custom now | Rapier 0.21 |
|---|---|---|---|
| 1:3 | 2, 1, 4 | 5, 3, 3 | 5, 2, 5 |
| 1:4 | 6, 3, 4 | 7, 4, 5 | 8, 3, 5 |
| 1:6 | 8, 3, 6 | 8, 5, 6 | 8, 8, 7 |
| flat | 8, 8, 8 | 8, 8, 8 | 8, 8, 8 |
| all 96 | 61 | 70 | 75 |

Given longer (`--frames 1200` and `1800`, after #117), the gap on 1:6 closes: the custom cubes tumble a little longer
before they settle, and then they all do.

| Stairs (4, 8, 16-cubes) | Custom, 20 s | Rapier, 20 s | Custom, 30 s | Rapier, 30 s |
|---|---|---|---|---|
| 1:3 | 6, 3, 5 | 5, 2, 5 | 6, 3, 6 | 5, 2, 5 |
| 1:4 | 8, 8, 6 | 8, 4, 6 | 8, 8, 8 | 8, 4, 6 |
| 1:6 | 8, 8, 8 | 8, 8, 8 | 8, 8, 8 | 8, 8, 8 |
| flat | 8, 8, 8 | 8, 8, 8 | 8, 8, 8 | 8, 8, 8 |
| all 96 | 84 | 78 | 87 | 78 |

Rapier tumbles down 1:3 and 1:4 stairs as often: that is the physics of a cube landing on an edge. The energy probe
found no pumping: each cube's total energy never rises by more than 0.4 blocks²/s² a frame, against about 800 from the
drop.

**Step 5, the broadphase and narrowphase** (#100, #101, #107): the tables in 6.1 to 6.3.

**Step 6, the world step** (#108, #109), with flush faces (#111, table in 6.4) and shock propagation (#112, table in 7).

| Case | Result |
|---|---|
| One ship alone | moves as `step` moves it, to the last digit (rests at the same frame) |
| 4-cube dropped 3 blocks onto a 4-cube | rests on top (gap within 0.002) |
| Beam onto a beam on the same grid | rests on it (sunk 0.009, the slop) |
| Tower of four 2-cubes | stands, each sunk under 0.03 |
| Two 3-cubes colliding in open space | momentum kept to 1e-9; they leave together (e 0) |
| A 3-cube ramming one at 120 blocks/s | closest centres 2.82 of 3: no tunnelling |
| 32 3-cubes dropped into a 10-wide pit | a pile 16.7 high, none escaped or overlapping, all asleep at frame 635; 0.49 ms a frame |

**Step 7, joints** (#113): the table in 8.3. **Step 8, islands** (#114): the table in 9.2.

**Step 9, the solve order** (#119, 5.4). 32 cubes dropped into the 10-wide pit, all asleep at frame (the bench's seeds):

| Pile | Order found (before) | Ground up (after) | Top first (tried) |
|---|---|---|---|
| 3-cubes, seeds 3, 5, 11, 17, 23, 42 | 926, 372, 242, 1012, 274, 493 | 414, 380, 289, 344, 336, 349 | 588, 496, 633, 477, never, 1241 |
| 2-cubes, the same seeds | 332, 363, 320, 367, 860, 332 | 325, 292, 484, 301, 318, 396 | 284, 286, 309, 334, 412, 313 |
| A 33rd 3-cube dropped on the sleeping pile, seeds 3, 5, 11, 17, 42 | 320, never, 469, never, 206 | 920, 120, 126, 219, 140 | 322, 211, 257, 502, never |
| The pile with seed 3: ms a frame over the full run (p99) | 0.80-0.85 (3.4) | 0.40-0.47 (3.0-3.4) | |

"Never": not asleep within 1,200 frames (1,500 for the piles). Unchanged, to the digit: the single-ship hash, the tower
of four 2-cubes (177 / 152), heavy on light and light on heavy, the joints' chains, the island checks. Sorting each
pair's contacts together by ship index, the order alone without the height, sat between (3-cubes 274 to 535).

**Step 10, friction in a cone** (#121, 5.3). Box friction (before) against the cone (after), the same benches:

| Case | Box (before) | Cone (after) |
|---|---|---|
| A 3-cube pushed at 6 blocks/s on flat ground: stopped in, along an axis / 22.5° / 45° | 1.75 / 1.53 / 1.26 | 1.75 / 1.76 / 1.77 |
| The same: heading kept, pushed at 22.5° | 9.9° | 22.3° |
| 3-cube piles, seeds 3, 5, 11, 17, 23, 42: all asleep at frame | 414, 380, 289, 344, 336, 349 | 380, 331, 291, 307, 414, 320 |
| 2-cube piles, the same seeds | 325, 292, 484, 301, 318, 396 | 297, 327, 359, 323, 444, 327 |
| 40 seeds of each (another seeding): mean / median / slowest, 2-cubes | 357 / 337 / 614 | 345 / 337 / 505 |
| The same, 3-cubes | 422 / 370 / 1306 | 422 / 340 / 2170 |
| A 33rd 3-cube dropped on the sleeping pile, seeds 3, 5, 11, 17, 42 | 920, 120, 126, 219, 140 | 212, 210, 169, 192, 194 |
| Towers of 3, 4 and 5 2-cubes, six offsets each: frames to sleep, summed (never asleep within 900) | 532 / 1196 / 1458 (2 never) | 598 / 1331 / 1929 (2 never) |
| The tower of four 2-cubes, 6 / 12 iterations | 177 / 152 | 309 / 99 |
| Stairs, 96 drops: at rest at 10 s / 20 s (Rapier 75 / 78) | 70 / 84 | 68 / 83 |
| Game-booted drops (skiff, 10-cube, 16-cube): at rest at frame | 179, 391, 512 | 173, 421, 528 |
| The fleet of 32 skiffs: all at rest at frame, ms a frame | 300, 0.50 | 325, 0.53 |

Unchanged: heavy on light (gap -0.000, asleep at 95), light on heavy, flight and collisions (no resting contacts), the
deepest a game-booted drop sinks (no deeper). The cone costs about 8% in the busiest frames (the pile's frames 60 to
400, 11.1): one cross term per contact and a 2×2 solve. Two cheaper cones were tried and dropped (5.3): without the
cross term, 1 pile of 20 crept on to frame 1,643; one tangent after the other, then the pair clamped, the same at 1,719.

## 12. Limits and known gaps

- **Two edges crossing between their corners, and the terrain's edges.** Every contact is a corner inside a cell. Between
  ships both ships' corners are tested, and a ship's edges carry a corner every block, so an edge of one ship pressing
  into a face of the other is found by its own corners: a 4-cube turned 45° edge-down onto an aligned 4-cube gives 4 to 8
  contacts at every depth from 0.05, wherever it lies. Two edges crossing between their corners are not found: the same
  cube edge-down across the ridge of a cube turned the other way, the crossing 0.3 or 0.5 off the lattice, gives no
  contact at 0.05, 0.2 or 0.4 deep, and the first at about 0.4 to 0.6 (a probe after #115). Ships balanced edge on edge
  slide apart, so the cost is a brief overlap of up to half a block. The ridge test (#128, `opts.ridges`, 6.2) finds
  them: one contact, straight up, as deep as the overlap; two 4-cubes meeting crossed at 2 blocks/s overlap 0.033
  instead of 0.5. It was built off by default for what it costs, and the owner turned it on at 6 iterations (2026-12-10:
  more iterations only if they are needed): in the 32-ship pile of 3-cubes, ships that sank 0.1 to 0.23
  into each other and locked now rest on ridges at the slop and creep off them, so the pile sleeps at frame 784 instead
  of 380 at 6 iterations (343 at 8, 271 at 12, against 329 at 12 without), at about 2.9 ms a frame awake against 2.1;
  where 4-cubes touch the narrowphase costs about 65% more (`collide32` 0.33 ms against 0.20).
  The terrain has no corners of its own, so there a step's edge pressing into a ship's face between its corners goes
  unseen except where the edge contacts of section 4 apply (a corner inside one flat face). On 1:6 stairs this costs
  time, not rest: the 8 and 16-cubes come to rest within
  10 s less often than on Rapier (11 of 16 against 15), but within 20 s all 16 do, as on Rapier, and over all 96 drops
  the custom body has more at rest than Rapier (84 against 78 at 20 s, 87 against 78 at 30 s; step 4 in 11.2). Terrain
  points (the lattice points of a step's edge that lie inside a ship, each pushing it out along the ship's face) were
  tried after #117 and did worse: 62 of 96 at rest at 10 s against 70, the new contacts having no warm start and
  jittering at 0.01 to 0.07 blocks/s. Between ships the ridge test above is the fix; the stairs do not need it.
- **`penInto`'s boundary case.** Cells are `floor`ed, and the entry-face test uses strict comparisons (`ox < cx`,
  `ox > cx + 1`), so a corner whose place a substep before lay exactly on a face plane finds no crossing on that axis and
  falls back to the nearest open face. Against another ship this happens when a corner first meets it exactly on a cell
  boundary after sliding along the grid, and it can take a depth-0 side face: 1 of 32 contacts in the probe. The
  flush-face rule covers most of it; no failure is known from the rest.
- **Tall piles settle slowly at 6 iterations** while awake as one island (section 9). The solve order (#119) halved it,
  and the friction cone (#121) took the slowest re-settle from 920 frames to 212, but a pile can still take 500 frames
  to sleep, and a narrow tower longer: friction in a cone is up to √2 weaker than the box it replaced along a diagonal,
  so a tower's wobble dies more slowly (the tower of four 2-cubes sleeps at frame 309 with 6 iterations, 177 with box
  friction, and at 99 with 12). More iterations settle stacks sooner at about twice the solver cost; the middle way is
  on the decisions page.
- **Energy loss in joints.** The pendulum of 8.3, released level, turns back at 19.77, 19.57, 19.38, 19.21 and 19.06
  of 20 in 8 s: it loses 31% of its swing's energy at 60 Hz, 19% at 120 Hz and 11% at 240 Hz. The step size does it,
  not the iterations: 20 give the same numbers as 6 (the joints' split impulse is always on, so its share was not
  measured apart). Most likely a joint held on velocities loses a little speed each step as the tangent turns under
  it, more the faster it swings. The period follows the shrinking swing: 5% short over 8 s at 60 Hz (2.84 s against 2.98 for a level release), 2.9% at
  120 Hz, 1.7% at 240, 0.46% at 960, while a 10° swing keeps time (-0.07%) and a 45° one nearly (-0.23%). Fine for
  doors, turrets and rotors; a long-swinging crane or a clock would run down. If the game needs better: more substeps
  for a fast-turning joint, or joints held on positions.
- **No restitution in use**, and none tested beyond the option.
- **Speed.** 8 blocks a frame at most (32 substeps of 0.25). Above that, more substeps or a swept test.
- **Mass ratios in free flight.** Shock propagation needs the ground. A heavy ship pressed onto a light one in open space
  by thrust alone is back to plain iterations.
- **Sleepers ignore the world.** A block removed under a sleeping ship leaves it hanging until something wakes it.
  `wakeAt` (#122) wakes the ships near a block edit, but only if the game calls it for every edit: the player's, an
  explosion's, a mob's, a fluid's, a chunk reload's.
- **Rebuilding a shape costs.** `reshape` (#124) rebuilds a ship's whole `shape` for a block placed or broken aboard:
  1.1 ms for a solid 16×16×16 ship (4,096 blocks, 2,716 corners), 0.6 ms for its hull, 0.26 ms for a 526-block
  32×8×4 hull with ribs, 0.014 ms for a 3-cube (node, `shape` timed over 0.5 s; 9.6, 4.3, 1.8 and 0.07 before #125).
  An explosion's many edits should still rebuild once, not once per block; an update in place is the fix if the game
  needs more.
- **A ship broken in two splits only through `reshapeShip`** (#126). `reshape` alone, on a bare body, keeps it one body.
  A split runs a flood fill over the cells (`pieces`) and builds a shape per piece, so it costs about a rebuild.
- **The browser.** The physics alone costs the same in Chrome as in node (11.1). Not measured: the body inside the
  game's frame, and the chunk loader's speed ceiling with the GPU upload (the owner's window, on the real GPU).

## 13. Testing and debugging

### 13.1 The checks

`node tests/repo/r_spike.js` (about 6 s; quick tier, so `tools/verify.sh` and CI run it): 61 checks on toy worlds,
importing the modules (the game's `src/ships/` files, through the shims), no game boot. `tests/world/w_ships.js` (quick
tier) boots the built game: the four objects are exported and frozen, no helper leaks to the top level, and 3-cubes
dropped on the game's terrain rest and sleep, in neither the ground nor each other. Its last check holds this write-up to its count of checks (the status line,
section 1 and here), and `tests/repo/r_shipdoc.js` (quick tier) holds section 1's sizes and the four modules' total to
the files, within 1 KB. The step hash is pinned (`PIN` in r_spike: five seeded drops on stairs under `step` and a
12-ship pile under `worldStep` with the defaults, every final state to 17 digits): a change meant to keep the physics
(a refactor, a speed-up) must keep it, and one meant to move it updates `PIN` in its own PR, saying why. In groups:

- **Shapes and `pen`:** corner counts, centre of mass, the way out of a cell (nearest, entry face, held face, buried);
  300 random ships against a plain build keyed by strings (corners, normals, flat marks, in order) and `solid` in and
  around the box (fails with a wrong lattice index, a wrong buried test, a wrong face, `solid` unbounded).
- **One ship (`step`):** a level cube landing on a step edge, split impulse and edge contacts on stairs, a tilted plate
  and a turned 16-cube coming to rest, the 240 blocks/s ram through a one-block wall, free flight keeping speed and a
  unit quaternion, ship coordinates, the ship as a block source, warm starting on a tower, sleep and wake.
- **Broadphase and narrowphase:** the same pairs as brute force over 200 moving ships, the swept box, sleepers never
  paired, contact counts and normals for side, edge and turned cases, the pair memory, flush faces.
- **The world step:** one ship as `step`, stacks, beams on beams, a sleeper woken by a landing, momentum, the 120
  blocks/s ram, the shock cases.
- **Joints:** the pendulum, the axis, limits, the motor (strong and weak), the base that must stay awake, the fixed
  pair, the chain of 8, the overlapping fixed pair.
- **Islands:** two cubes asleep in one frame, the stack falling whole, the strike waking and pairing all three.
- **The solve order:** two 32-ship piles asleep by frame 500 with ridges off, the order alone (fails unordered, and top
  first).
- **Friction:** a 3-cube slid at 0°, 22.5° and 45°, by `step` and by `worldStep`, stops in the same distance and keeps
  its heading (fails with box friction in either).
- **Waking on block edits (`wakeAt`):** every cell within a block of a 3-cube in 20 random turns (2,973 cells) wakes
  it, cells 6 blocks beyond its radius wake none, and a hole dug under a sleeping stack of three wakes its bottom ship
  and the island drops whole (fails with the pad at 0.5, with the turn ignored, and with nothing woken).
- **Blocks placed or broken aboard (`reshape`):** a spinning 3-cube losing a corner keeps every other block where it
  was and as fast (to 1e-15), a fixed joint holds across a 2-cube growing to 12 blocks, and a beam asleep on a pillar
  tips off when a column goes on one end (fails without the centre's move, without ω × Δ, without the anchors' move,
  and with nothing woken).
- **A ship broken in two (`pieces`, `reshapeShip`):** a spinning dumbbell losing its bar becomes two ships of 8 blocks
  whose blocks keep their places and speeds (to 4e-15) and drift apart; a dumbbell held at one end by a fixed joint
  loses its bar, the free half falls and the held half stays, the joint now on the held piece; `pieces` sorts and orders
  as documented (fails with no split, with the new piece given b's velocity, without ω, with the joint left on b, and
  with the +z neighbour broken in `pieces`).
- **Ridge across ridge (`opts.ridges`):** two 4-cubes crossed off the lattice, 0.05 to 0.4 deep, give one contact each,
  straight up and as deep as the overlap, where corners give none; a ridge into a face, two flush cubes, a crossing 0.6
  deep and a ridge deep under another give none; meeting crossed at 2 blocks/s they overlap 0.033 with ridges against
  0.498 without, and the default is ridges on; a 32-ship pile with the defaults (ridges on, 6 iterations) sleeps by frame
  1,000, at 784 (fails with the default off, with no ridge rows, with the world not asking
  for them, with edges of two or three solid cells taken as ridges, with the depth or the normal reversed, with the closest points
  allowed outside the segments, without the inside test of a's point, without the depth cap, and without the ridge
  warm start).

**Every check was seen to fail** with the rule it guards broken, using `tools/fault.mjs`, which puts one fault in a file,
runs the command and puts the file back byte for byte:

```sh
node tools/fault.mjs --file src/ships/sh_world.js --find 'if (lo.sh.mass < hi.sh.mass)' \
  --replace 'if (false)' -- node tests/repo/r_spike.js
```

Exit 0 means the suite failed with the fault, as it should. Two lessons from doing this:

- A check must watch the right quantity. The motor check first read the final hinge angle, and the wrapped `atan2` angle
  hid the fault `mx = Infinity` (an unlimited motor spun the pendulum round). It tracks the largest angle now.
- A fault can need its own scenario. The group-sleep fault (joined ships sleeping one by one) passed every check until a
  pendulum hinged to a base resting on the ground was added; the fixed pair alone did not catch it.

### 13.2 The benches

- `npm run build && node tools/spike/ship.mjs [--json]` (3-4 s): the game-booted bench of section 11.1; results in
  `out/spike/results.json`. `--no-warm`, `--no-sleep`, `--no-split`, `--no-edges` turn a feature off to compare. With
  Rapier installed (`npm install --prefix out/spike --no-save @dimforge/rapier3d-compat@0.21.0`) it runs Rapier too.
- `node tools/spike/stairs.mjs [--frames N]`: the stairs tables of step 4, custom against Rapier (about 4 s for the
  custom body alone, 20 s with Rapier); `--frames 1200` runs each drop 20 s, to tell a slow settle from a slide.
- `node tools/spike/bench32.mjs [--json] [--runs N] [--base <dir>]` (about 13 s): the 32-ship toy-world table of
  section 11.1 with the defaults, as ranges over the runs; `--base` takes another checkout's root (a worktree of
  `origin/main`) and runs its modules in the same process, run for run, for before and after numbers.

### 13.3 How the steps were measured

These patterns were scratch scripts outside the repo; they are worth keeping in mind (the 32-ship bench is now
`tools/spike/bench32.mjs`, and its `--base` does the before and after below).

- **The step hash.** A refactor that should not change the physics (step 1's typed arrays, the shared
  `terrainContacts`, the flush-face masks on the terrain path) is checked by running seeded drops of several shapes and
  options for 400 frames and printing every final state to 17 digits; the output before and after must be identical.
- **Before and after in one process.** A git worktree of `origin/main` beside the branch; a probe imports both copies of
  the modules and runs the same seeded scenario on each, so the two timings share a machine state. Three runs each, and
  the mean, p99 and max of the per-frame times.
- **Bisecting a slowdown.** The `STATIC` hidden-class cost was found by reverting the joint module's parts one at a
  time with joints unused: only the stand-in's object literal mattered.
- **Probes.** The solver's state is plain data: a probe reads `w.C` (the contact rows), `w.pairs`, `w.pairContacts`,
  `w.substeps`, `w.woken`, a body's `contacts`, `still`, `asleep`, `isle`, a joint's `angle`, `limit` and
  accumulated impulses, per frame. Counting contacts by normal (riser against step top) is what found the edge-contact
  gap; tracking the deepest point and the frame of the first sleep found most of the rest.

### 13.4 What to look at when

| Symptom | Look at |
|---|---|
| A ship sinks into the ground | depth against `slop`; `split`; whether the corner's chosen face is sideways (`penInto`'s order) |
| A ship sinks into another ship | face codes of the pair contacts (sideways at depth 0: memory or flush faces); the mass ratio (shock, grounded); a missed edge (section 12) |
| A resting ship jitters | warm starting (face codes changing each substep); substep count changing (hs) |
| A ship slides or rolls down gentle slopes | riser contacts against step-top contacts (edges); Baumgarte left on (`split`) |
| A fast ship passes through a wall | the substep count and the speed (8 blocks a frame at most) |
| Ships never sleep | `still` per ship; islands linking to something that moves (a joint, a ship touching); `SLEEP_V` |
| A ship hangs in the air | it sleeps and the world changed under it: who should have called `wake` |
| A joint drifts | iterations; the anchor error per substep; a heavy chain (mass ratios along the chain) |
| A frame is slow | `w.substeps` (a fast ship sets everyone's), `w.pairContacts`, awake ships; hidden classes of new objects |

## 14. Phase 4: into the game

Phase 4 is ships in the game, on the owner's go. What follows is how this body would join, as far as the code shows it;
the open choices are listed at the end and are the owner's.

**The code** (done, #139). The four modules are `src/ships/sh_rigid.js`, `sh_broad.js`, `sh_joints.js` and
`sh_world.js`, at the end of the core in `src/ORDER.txt`. Each wraps its module in a function and keeps one top-level
name, a frozen object (`SHP_RIGID`, `SHP_BROAD`, `SHP_JOINTS`, `SHP_WORLD`): the game has about 3,800 shared names, and
the modules' own helpers (`v3`, `qmul`, `cross` and more, some in two modules) stay inside. No ES modules, no imports.
The hot paths already follow the game's per-frame rules: typed arrays, no allocation, no `Math.random`, `Date.now` or
`performance.now`.

**The tests.** `r_spike`'s checks move into a suite that boots the game, registered in `tests/gate.json`, so the body
is tested as it ships. The toy-world checks can stay where they are while `tools/spike/` remains the bench.

**The world.** `solid(x, y, z)` becomes the world's block source (`WORLD_SRC`, #65) asking whether a block is solid to
ships (which blocks stop a ship, water and plants among them, is a Phase 4 detail). Space is 160
blocks tall (`d1209-vm-height-pick`); the body has no height limit of its own. For now (#140) the world is `solidAt`, the
game's own test: what stops the player stops a ship, so water, plants and torches do not.

**The tick.** One `worldStep` a frame, registered with `frameTickAdd`. The step should run at a fixed dt (1/60 s), with
an accumulator over the game's variable frame time and the drawn ship placed between the last two states; a variable dt
works (`hs` rescales the warm impulses) but makes the results depend on the frame rate. Done (#140, `shipTick` in
`src/ships/sh_ships.js`): 1/60 s steps from an accumulator, at most 4 a frame, under the dimension's gravity (`GRAV`
times the table's factor), registered only while a ship exists; the ship is drawn at the last state, not between two.
Saved with the world since #141 (`save.ships`, written only while ships exist; `shipSaveFields`, `shipLoad`). The
Ship Wand (item 366, `src/ships/sh_wand.js`, #142) makes ships in play: a right-click on a block for one corner, one on
another for the opposite corner, and one inside the box calls `shipLift`. The Helm (block 217, `src/ships/sh_helm.js`,
#143) steers: a ship with one hovers (each step its velocity eases toward the pilot's wish, the step's gravity is
cancelled and its spin eases toward upright), and the pilot rides at its place in ship space, turned with the ship.

**A ship's blocks.** A ship's grid holds real block ids, not just solid or air. It is a second block source beside the
world (`shipSource` is the spike's stand-in): the mesher draws it with the ship's transform, raycasts and the player's
collision read it in ship coordinates, and the about 250 other `getBlock` callers (liquids, fire, explosions, drops,
mobs, the AI players) must learn to ask the right source (`docs/VOID_MODE.md`, "Everything works aboard from the
start"). Since #140 the grid is `shipGrid()` (`src/ships/sh_ships.js`): chunk-like arrays by chunk, drawn by the game's own
`meshChunk` into one `THREE.Group` per ship that follows the body, and `shipLift` makes a ship from a box of the world's
blocks. Placing or breaking a block aboard calls `reshapeShip(w, b, cells)` (#124): it rebuilds the ship's `shape`
(mass, centre of mass, inertia, corners) and keeps the ship where it is: the position moves with the centre of mass,
the velocity at the new centre is v + ω × Δ, ω is kept (a placed block is taken to move with the ship), the joint
anchors on the ship move by −Δ, the pair memory forgets its warm impulses, and the island wakes. It costs 1.1 ms for a
4,096-block ship (section 12). A ship whose cells no longer touch splits (#126): the largest piece stays the ship (its
index and pairs kept), every other piece becomes a new body appended to `w.bodies`, turned as the ship is, with its
blocks' own velocities and the same ω (momentum and angular momentum kept), and a joint goes with the piece holding the
cell nearest its anchor. The game must give each new body its share of the block ids and a place in the save. A placed block does not slow the ship: it moves with it (the owner, 2026-12-10).

**Waking.** Sleepers ignore the world, so the game calls `wakeAt(bodies, x, y, z)` for each block placed or broken
(it wakes the ships whose box, plus a block, holds the cell; 9.1), and `wake(b)` when the player or a mob pushes it,
when an explosion reaches it, and when its own blocks change. Waking one wakes its island.

**The player aboard.** Already shown in the spike: the player lives in ship coordinates while aboard, and `moveBody` with
the ship's block source keeps their feet on the deck through turns, pitch and bobbing (the Floor Magnet's field,
`d1209-vm-gravity-aboard`). Stepping on and off a ship converts with `toShip` and `toWorld`. Done (the Floor Magnet,
block 218, `src/ships/sh_magnet.js`): a ship holding one has a field, its blocks' box 2 wider each side, 3 taller and
1 below. In it the player's move (`updatePlayer`, one call) is the game's `moveBody` twice: in ship space against the
ship's own blocks, then that move in world space against the world's blocks (#149; sampling the world at the ship's
cell centres had sunk a player up to half a block into the ground beside a turned ship). Sneaking holds them on
whichever of the two they stand on. The block underfoot (soul sand, ice, a trampoline) is the ship's own where the deck
has one (`shipFootGet`). A player saved aboard is aboard again from the load (`shipAboardResume`, the last step of
`applySave`): the save keeps no player velocity, so boarding at the first move would have slid them across a moving
deck. After the ships step,
`shipAboardSeat` puts the player back at their place in ship space and turns their yaw with the ship's heading. Their
velocity in the field is relative to the ship (its velocity is taken off on the way in and given back on the way out).
Gravity stays the world's (ship-down only for an upright ship, which a Helm keeps): on a ship that came to rest tilted
(one without a Helm), the deck is a slope.

**Speed.** 60 blocks/s everywhere for now: 1 block a frame, 4 substeps for a ship flying straight, well inside the 8
blocks a frame the substeps guard and the chunk loader's 116 blocks/s at 30 fps (node). A cap per dimension follows a
browser measure.

**The budget.** 32 awake ships cost 0.2 to 1.4 ms a frame in node and in Chrome alike, depending on contacts. If the
game's own frame leaves less room than that, the knobs are `iters` and the sleep thresholds, and the first code to
optimise is the pair narrowphase (the pile's cost).

**Open choices for Phase 4 (the owner's, asked before building):** how ships are saved (ship state is saved data:
position, turn, velocity, blocks, and the persistence triple of `CLAUDE.md` section 4); the largest ship allowed; what a
ship is built from and how it starts moving (thrusters, the Floor Magnet, a helm); the speed cap per dimension after the
browser measure; whether ships collide with mobs and dropped items or only with each other and the terrain. Decided (2026-12-10): a block placed aboard moves with the ship and does not slow it,
as `reshape` does.
