## What changed (2026-12-09, spike-world)

- Ship against ship, the solve: new `tools/spike/world.mjs`, `world(bodies)` and `worldStep(w, solid, dt, opts)`. Every
  ship's terrain contacts and every pair's contacts go into one solve (split impulse, sequential impulses with friction,
  warm starting per corner and face), with substeps on the fastest ship or pair. A moving ship wakes a sleeper it
  touches; a still one rests on it as on the terrain. `broad.mjs`'s `NS` grows to 9 (whose corner, and its index).
- Measured: one ship alone moves exactly as `step` does; stacks and an aligned beam rest and sleep; momentum is kept to
  1e-9 in a collision; no tunnelling at 120 blocks/s; 32 3-cubes piled in a pit take 0.49 ms a frame (p99 2.7 ms) and
  all sleep by frame 635. Table in `docs/VOID_MODE_SPIKE.md`, step 6.
- Tests: `tests/repo/r_spike.js`, 36 checks (6 new), each seen to fail with `tools/fault.mjs`: the pair impulse not
  applied to the second ship, no waking, still ships waking sleepers, the pair memory unread, pair warm starting off.
- Left open: a mass ratio of 27 (a 6-cube on a 2-cube) sinks through with 6 iterations. Next: shock propagation.
