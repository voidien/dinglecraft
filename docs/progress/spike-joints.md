## What changed (2026-12-10, spike-joints)

- `tools/spike/joints.mjs` (new): fixed and hinge joints between ships, or a ship and the world, solved in the world
  step with the contacts: a point block, the turn rows, a hinge limit and a velocity motor (target speed, max torque).
  Errors come out through the split impulse; every row is warm started.
- `tools/spike/world.mjs`: `world(bodies, joints)`. Joined ships skip their pair's contacts (unless `collide`), wake
  each other and sleep only as a group. No cost with no joints (pile32 0.451 ms, as on main).
- `tests/repo/r_spike.js`: 8 joint checks (pendulum, axis, limits, motor, group sleep, fixed pair, chain of 8, no
  collision), each seen to fail with its row or rule broken. 49 checks.
- `docs/VOID_MODE_SPIKE.md`: step 7, the API, the rows and the results table.
