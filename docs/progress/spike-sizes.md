## What changed (2026-12-10, spike-sizes)

- `docs/SHIP_PHYSICS.md`: two stale lines from the first write-up. The opening said it describes the code after #114;
  the write-up has been kept up through #129, so it says #129. The four modules the game would carry (`rigid`,
  `broad`, `world`, `joints`) come to about 85 KB of commented source now (30 + 17 + 24 + 14), not 66 KB; the
  file table's own sizes were already right.
