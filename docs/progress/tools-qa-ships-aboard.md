## What changed (2026-12-10, tools-qa-ships-aboard)

- New muted browser rig `tools/qa/ships/aboard_qa.mjs` (listed in `docs/DEBUG_TOOLS.md`): the first look at standing
  aboard (#144) in a real page. It builds a 7x7 plank deck with a Helm, two Floor Magnets and two stone pillars in a new
  world, lifts it into a ship, and checks that the player stands on the deck, rides it 8 blocks up, turns with it
  (0.8 rad) keeping their place in ship space, and is still there 120 frames later. Two views (a magnet beside the
  player, the deck from a pillar's top) in OG and Hyperreal must render, with zero console errors, sound off and OG
  put back. `--launch` starts and stops its own Chrome and server, as `boot_check.mjs` does.
- Run on this machine (software WebGL): 11 passed, 0 failed. Seen to fail with `tools/fault.mjs` (the
  `updatePlayer` call to `shipMoveAboard` removed: 5 of 8 checks fail; the player falls through the deck). Removing
  only the seat (`shipAboardSeat`) does not fail it: the next frame's move puts the player back at their kept place,
  so both paths carry the player, as #144 meant.
- Not in the gate: a browser run is a heavy job, and CI has no browser rig yet.

## Ideas for the owner

- (d1210-hr-ship-tiles) **Hyperreal art for the ship blocks**: the Floor Magnet's steel sides render nearly black in
  Hyperreal (the Helm's and the magnet's tiles are painted at boot and have no Hyperreal maps). Needs art, so the owner's
  call; this rig's `hr_*` views show it.

## Decisions pending (for the owner)

- `p4-qa-aboard-rig` (Running Decisions page): the rig lives in `tools/qa/ships/` and stays out of the gate (run by
  hand, like the other browser rigs).
