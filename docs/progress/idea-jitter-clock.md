## An idea logged: suites on a jittered clock (2026-12-09, idea-jitter-clock)

- Logged for the owner, nothing built. A scratch preload that makes `performance.now()` drift by a seeded random step
  found the `e_mobfree` flake (#36), and drove the checks of #44 and of the `c0_smoke` "big dingle" flake (18 runs, no
  repeat). Kept as a tool, it would catch a suite that leans on the real clock before CI does.
- Player-visible: none.

## Ideas for the owner

- (d1209-jitter-clock) **Run suites on a jittered clock**: a `tests/lib/jitter.js` preload (`node -r`) whose
  `performance.now()` drifts by a seeded random step (`DC_JITTER=<seed>,<ms>`), and `scripts/gate.mjs --jitter N`
  to run a suite N times on N seeds. The 8 ms chunk budget makes loot rolls and chunk order follow the real clock; this
  is how the `e_mobfree` flake was found, and a new smoke could be run this way once before it merges.
