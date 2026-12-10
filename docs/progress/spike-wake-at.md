## What changed (2026-12-10, spike-wake-at)

- `tools/spike/rigid.mjs`: `wakeAt(bodies, x, y, z)`, for the game to call on each block it places or breaks. It wakes
  every sleeping ship whose box of cells (`shape`'s new `lo` and `hi`, in ship space), grown by `1 + √3/2`, holds the
  edited cell's centre taken into ship space, so any cell within a block of the ship wakes it however the ship is turned.
  In `worldStep` the woken ship wakes its island. This closes the "sleepers ignore the world" gap for block edits, as
  far as the bench goes; the game must still call it for every edit.
- The pile, flight and collision benches cost the same with the shape's two new fields (1.32-1.33, 0.35, 0.22 ms).
- `tests/repo/r_spike.js`: a new check. Every cell within a block of a 3-cube in 20 random turns (2,973 cells) wakes it,
  cells 6 blocks beyond its radius wake none, and a hole dug under a sleeping stack of three wakes it and it falls whole.
  Seen to fail with the pad at 0.5, with the turn ignored and with nothing woken (`tools/fault.mjs`). 55 checks.
- `docs/SHIP_PHYSICS.md`: 9.1, the limits, 13.1, section 14's waking, and the file sizes in section 1 (two were stale).
  `docs/VOID_MODE.md`: the Progress line.

## Decisions pending (for the owner)

- `sp-wake-at-122`: a block edit wakes the sleepers whose box, plus a block, holds it (a box test, so a turned ship's
  corners wake it a little early). Undo removes `wakeAt` and leaves waking to `wake(b)` alone.
