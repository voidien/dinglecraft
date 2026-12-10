## What changed (2026-12-10, fix-ships-load-aboard-moving)

- Bug in saving aboard (#141, #144): a player saved standing on a moving Floor Magnet ship slid backwards across its
  deck after the load (0.77 blocks at 7.4 blocks/s; at the 60 blocks/s cap it would throw them off). The save keeps no
  player velocity, so after the load they were still in world terms, and the first move aboard took the ship's velocity
  off theirs as on boarding. Found by a probe of saving while piloting a Helm.
- `src/ships/sh_magnet.js`: new `shipAboardResume()`: a player standing in a ship's field (not riding; a dead player
  is skipped too, as a guard only, since `newPlayer` loads them alive) is aboard it
  from the load, with their place on the deck kept, so the first frame's `shipAboardSeat` carries them and the first
  move does not take the ship's velocity off. No save-format change.
- `src/core/p07e_save_load.js`: `applySave` calls it last (after the player and every other system are restored).
- `tests/world/w_ships.js` section 11 (78 to 79 checks): saved aboard a turned Helm ship moving at 7.4, the ship loads
  at 7.4 and the player is aboard at once and stays within 0.02 of their place on the deck. Seen to fail with the call
  removed (0.771 away). 3 runs of 3. The reviewer agent (saves) found no defect in it: old saves, ships in another dimension, corrupt
  ships and odd player fields all load, and nothing moves the player after `applySave` in either load path.
- `docs/SHIP_PHYSICS.md` section 14 names it.
