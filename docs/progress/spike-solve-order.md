## What changed (2026-12-10, spike-solve-order)

- `tools/spike/world.mjs`: `worldStep` solves the contacts from the ground up (`opts.order`, on by default): terrain
  contacts first, then each pair's by the height of its lower ship. The pit pile of 32 3-cubes sleeps at frame 414 for
  0.40 ms a frame (was 926 and 0.80, the cost islands added in #114); over six seeds 289 to 414 against 242 to 1012. A
  33rd cube dropped on a sleeping pile: back asleep by frame 219 in 4 of 5 seeds and 920 in one, where unordered two of
  the five were still awake at 1,200. The single-ship hash, the tower, the mass-ratio cases, joints and islands are
  unchanged.
- `tests/repo/r_spike.js`: one check (53 now), two piles asleep by frame 500, seen to fail unordered and top first.
- `docs/SHIP_PHYSICS.md` (5.4, 5.8, 9.2, the knobs, 11.1, step 9 in 11.2, the limits), `docs/VOID_MODE_SPIKE.md` step 9,
  `docs/VOID_MODE.md`'s progress line.

## Decisions pending (for the owner)

- `sp-solve-order-119` (Running Decisions page): the contacts solved from the ground up, on by default. Kept unless
  undone; Undo turns the default off (the option stays for benches).
