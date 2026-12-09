## XP orbs no longer leak GPU memory (2026-12-09, xp-orb-leak)

- The soak's last steady rise: three.js geometries climbed about 14 a round even with every drop, orb and ghost aged out
  and the entity count back to 2. Each phase run alone pinned it on the mobs phase (save, Purgatory, Nether and Aether,
  flying and Hyperreal were flat), and a probe that stamps each geometry with its creation stack named `spawnXP`.
- Every XP orb built its own `BoxGeometry` and `MeshLambertMaterial`; `removeEnt` only takes an orb out of the scene,
  so both stayed in three.js's memory: about 15 geometries per 30 kills, for the whole session.
- `spawnXP` (`src/features/p16_xp_enchanting_dungeon.js`) now builds one geometry and one material on the first orb and
  every orb shares them, so a kill allocates nothing for its orbs. Orbs look and behave the same.
- The rest of the soak's rises were not leaks: entities (and the geometries of mob ghosts) wait out their lifetimes (drops
  300 s, orbs 120 s, Guilt Ghosts 60 s) and a world load frees them all.
- Tests: `tests/entities/e_mobfree.js` gains 4 checks (20): 30 kills drop orbs, the orbs share one geometry, no orb
  geometry stays alive, and the shared one is never disposed. Seen to fail: on the old `spawnXP`, 54 orb geometries stay
  alive and 3 checks fail.
- In the browser (mobs phase alone, 6 rounds, after expiry): 237 geometries every round, where it was 249, 264, 279, 294,
  308 before.
- Player-visible: none (a long session holds less GPU memory).

## Ideas for the owner

- None new.
