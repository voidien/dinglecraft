## What changed (2026-12-10, spike-islands)

- `tools/spike/world.mjs`: islands. Ships touching (in some substep) or joined, directly or through others, with the
  ships each fell asleep with, fall asleep in one frame once all are still and wake together; a ship keeps its island's
  list in `isle`. When a ship wakes an island the pairs are found again in that frame. The joint groups are now islands.
- `tests/repo/r_spike.js`: 3 checks (two ships asleep in one frame, a sleeping stack falls whole when its ground goes,
  a strike wakes a whole stack and pairs it), each seen to fail with its rule broken. 52 checks.
- `docs/VOID_MODE_SPIKE.md`: step 8, with the cost: the 32-ship pile sleeps at frame 926 (was 481), 0.80 ms a frame
  (was 0.45).

## Decisions pending (for the owner)

- Full islands (sleep together) over the middle way (a ship sleeps when it and its neighbours are still; 0.62 ms, asleep
  at 652): the owner's spec says islands sleep together. Logged on the Running Decisions page.
- From this stretch, also on the page: the flush-face rule (#111), shock propagation only onto a lighter grounded ship
  (#112), and joints in their own file, skipping collision, errors through the split impulse (#113).
