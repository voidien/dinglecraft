## What changed (2026-12-10, fix-ships-aboard-underfoot)

- Bug in the Floor Magnet (#144): aboard, `updatePlayer` read the block under the player's feet from the world at their
  world place, never from the ship. A trampoline on a deck did not bounce (the fall hurt instead), soul sand on a deck
  did not slow and ice on a deck did not slide (found by a probe of `updatePlayer`'s underfoot reads).
- `src/ships/sh_magnet.js`: new `shipFootGet(src, d)`, the block `d` below the player's feet: aboard (and not moved
  since the last move), the ship's own block in its grid first, else the world's as before (`srcGet`).
- `src/core/p04d_player_update.js`: its three underfoot reads (soul sand, slipperiness, the trampoline) call it. Off a
  ship they read exactly what they did (`Math.floor(y)-1` is `Math.floor(y-1)`).
- `tests/world/w_ships.js` section 10 (75 to 78 checks): on a turned, hovering Helm ship, the deck's ice is the block
  underfoot, walking on its soul sand is slower than on its stone (0.60 of it), and a fall onto its trampoline bounces,
  unhurt. All three seen to fail with the ship's lookup turned off. 3 runs of 3.
- `docs/SHIP_PHYSICS.md` section 14 names it. No patch-note fragment: the Floor Magnet's own fragment covers the block,
  and the fix lands before any fork release.
