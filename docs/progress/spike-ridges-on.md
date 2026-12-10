## What changed (2026-12-10, spike-ridges-on)

- The owner's answers (2026-12-10): ridge-across-ridge contacts go on, at 6 iterations ("8 only if we absolutely have
  to": at 6 a 32-ship pile still sleeps, at frame 784 instead of 380, so 8 is not needed); a block placed aboard does
  not slow the ship (`reshape` already moves it with the ship).
- `tools/spike/world.mjs`: `opts.ridges` defaults to true.
- `tests/repo/r_spike.js`: the solve-order check runs with ridges off (it measures the order alone, and with ridges a
  pile sleeps after its 500-frame limit); the ridge check's pile now runs with the defaults (ridges on, 6 iterations) and
  must sleep by frame 1,000 (it does at 784), and the check asks that the default overlap is the ridges-on one. Seen to
  fail with the default back off, without the ridges' warm start (the pile never sleeps) and with the frame limit
  broken.
- `docs/SHIP_PHYSICS.md` (section 1, 6.2, 11.1, the knobs, the limits, 13.1, 14): ridges on by default; the
  momentum-on-a-placed-block choice is closed. `docs/VOID_MODE.md`'s Progress line and `HANDOFF.md` item 3.

## Decisions pending (for the owner)

- None: both choices were the owner's, answered 2026-12-10 (`sp-reshape-124`, `sp-ridges-128`).
