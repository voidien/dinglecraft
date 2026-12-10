## What changed (2026-12-10, spike-shock)

- `tools/spike/world.mjs`: shock propagation (`opts.shock`, on by default). A ship resting on a lighter one that the
  ground holds up (directly or through the ships under it) treats it as immovable in their contact. A 6-cube on a 2-cube
  (27 to 1) now holds at 6 iterations (it fell through below 48), and a 2/4/6 stack stands. In free flight both keep
  their momentum. Slot 29 of a world contact holds the lower ship's share.
- `tests/repo/r_spike.js`: 3 new checks (heavy on light dropped 2 and 15, the three-high stack, momentum in free flight),
  seen to fail with shock off and with the ground test removed. 41 checks.
- `docs/VOID_MODE_SPIKE.md`: step 6 part 3, with the before and after table; the limit paragraph now points to it.
