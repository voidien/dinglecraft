## The soak's leak check runs headless in the gate (2026-12-09, soak-headless)

- The browser soak (`tools/bench/soak.mjs`) found three leaks (mob bodies, Purgatory visits, XP orbs), but only when
  someone ran it. `tests/entities/e_soak.js` (core group, about 20 s) runs the same kinds of rounds on the stub THREE in
  every gate run: 30 mobs of six kinds killed (XP orbs, drops, Guilt Ghosts), a Puppet Purgatory visit, a Nether and an
  Aether round trip, a save and reload, then every drop, orb and ghost aged out as their lifetimes would.
- Every geometry, material and texture made during the rounds is tracked until its `dispose()`, with the three stack
  frames that made it. After two warm-up rounds (what is built once: the shared orb geometry, a Purgatory door tag), the
  live counts and the entity count must be the same after every round, and the scene's nodes stay within 2. A failure
  names what grew, for example `+84 BoxGeometry from spawnXP < killMob < hurtMob`.
- Chunk geometry and chunk meshes are left out: how many chunks are loaded depends on the real clock. The tracker holds
  objects weakly except the live set, so a long run does not keep every chunk's buffers alive (a first draft ran out of
  memory that way).
- Drop icons are left out too: a drop's icon material and texture are cached once per item id (`ICONTEX`), and which
  item first drops in a round depends on loot rolls that shift with the real clock (the flake `e_mobfree` had,
  `docs/progress/mobfree-icon-cache.md`). Passes on the real clock and on 4 jittered `performance.now()` clocks.
- Seen to fail on both leaks it was built after, each put back in a copy of the build: one geometry per XP orb (the
  geometry check fails, naming `spawnXP`), and mob bodies never freed (geometry, material and texture checks fail, naming
  `makeMobMesh`). Clean: 11 passed, three runs in a row.
- Player-visible: none.
- Closes: d1209-soak-headless

## Ideas for the owner

- None new.
