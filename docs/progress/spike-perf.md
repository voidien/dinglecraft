## What changed (2026-12-09, spike-perf)

- The owner's go (2026-12-09, in chat): grow the custom ship body into what Rapier would have given, in order:
  performance, ship against ship, fixed and hinge joints, islands. The target is 32 awake ships at 60 fps. This is
  step 1, performance. The answers are in `docs/VOID_MODE.md` ("After the spike"); the route row
  `d1209-vm-physics-route` leaves the Running Decisions page.
- `tools/spike/rigid.mjs`: `step()` works on scalars and a `Float64Array` of contacts per body (the rotation and
  the world inverse inertia once a substep, nothing allocated a corner), and `pen` shares its search with the hot loop.
  The physics is unchanged: every drop, ram and rest frame in `out/spike/results.json` matches the spike's.
- `tools/spike/ship.mjs`: a fleet scenario, 32 skiffs dropped over terrain and stepped together. Three runs each: the
  fleet went from 2.81-2.95 to 1.79-1.98 ms a frame, and at rest from 3.06-3.19 to 1.86-2.02 ms.
- Tests: `tests/repo/r_spike.js` (11 checks) passes unchanged; no new check, since the behaviour is the same.
- Next: warm starting and sleep (resting ships still cost about 2 ms for 32), then ship against ship.
