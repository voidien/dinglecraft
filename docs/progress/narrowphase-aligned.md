## What changed (2026-12-09, narrowphase-aligned)

- `docs/VOID_MODE_SPIKE.md`, step 5 part 2: the narrowphase's known gap, measured. With ships exactly on the same grid,
  a 1×1×4 beam on an aligned beam gets 8 contacts, all sideways at depth 0, none upward (it would sink through). A
  4-cube on an aligned 4-cube gets 8 of 32 sideways, which would hold it against sliding. Off the grid, all point up.
  So the entry face from relative motion, kept per pair, comes before the two-body solve. Docs only; the probe was a
  scratch script.
