## What changed (2026-12-10, docs-ideas-ships-aboard)

- The ideas and the open question from the stretch's last probes of standing aboard (#151, #153, and the reviewer agent
  on #153) go in the lists, so they live in the repo and not in one session's report. Nothing built.

## Ideas for the owner

- (d1210-ship-teleport-speed) **A move off a moving ship keeps its speed, or not**: `shipAboardSeat` treats any outside
  move of a player standing aboard (a teleport, a portal) as leaving, and gives them the ship's velocity (the reviewer's
  probe: 4.46 after a teleport off a ship at 4.11). Stepping off should keep it; a teleport probably should not. Today:
  kept, as built in #144.
- (d1210-ship-water-climb) **Climb out of the water onto a deck**: Space while swimming climbs onto a world block's top,
  never a ship's (`updatePlayer` reads the world only), so a swimmer beside a low hovering ship cannot get aboard.
- (d1210-ship-aboard-edges) **Tests for the edges of standing aboard**: a `w_ships` section for teleport, portal and
  death aboard a moving ship, once the speed each should keep is decided; and a shared save round-trip helper (snapshot,
  load, step, compare the place on the deck, the speed against the ship and the yaw) so each aboard state is one line.
