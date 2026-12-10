## What changed (2026-12-10, ship-physics)

- `docs/SHIP_PHYSICS.md`: the full write-up of the custom ship body the owner asked for once joints and islands landed
  (`docs/VOID_MODE.md`, "After the spike"). It covers how the body works and why (shapes, terrain contacts, the way out
  of a cell, edge contacts), the solver's maths (the normal and friction rows, the accumulated clamp, split impulse, warm
  starting, substeps), ship against ship (broadphase, narrowphase, the pair's memory, flush faces), shock propagation,
  the joint rows, sleep and islands, the tuning knobs, every step's measurements before and after with today's totals
  (32 awake ships: 0.21 to 1.37 ms a frame in node), the limits, testing and debugging, and how it joins the game in
  Phase 4.
- `docs/VOID_MODE.md` Progress (steps 6 to 8 and the write-up), a pointer from `docs/VOID_MODE_SPIKE.md`, and
  `HANDOFF.md` item 3 and "Waiting on the owner" brought up to date.
- Docs only; the numbers are from `main` after #114 (`tools/spike/ship.mjs` and scratch benches, node 26).

## Ideas for the owner

- (d1210-idea-bench32) **Commit the 32-ship bench**: the pile, flight and head-on scenarios of the write-up's section
  11.1 as `tools/spike/bench32.mjs`, with a `--base <dir>` switch that runs the same scenarios on another checkout in
  the same process. Every step of the stretch re-created them as scratch scripts; one committed copy makes the numbers
  repeatable.
- (d1210-idea-step-hash) **Commit the step hash**: seeded drops of several shapes and options, every final state printed
  to 17 digits, as an `r_spike` check against a pinned hash, so a refactor that should not change the physics is
  checked by the suite rather than by hand.
