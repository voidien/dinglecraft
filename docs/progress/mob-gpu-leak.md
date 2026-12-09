## Killed mobs give back their GPU memory (2026-12-09, mob-gpu-leak)

- Every OG mob body is boxes: new geometries, materials and face textures per mob. `removeEnt` only took the body out of
  the scene, so every kill, despawn, critter jar and world reload left them in three.js's memory (the soak's first
  finding, `docs/progress/soak.md`). Headless, 30 mobs of the OG kinds left 233 geometries, 247 materials and 30
  textures each round.
- Now `spawnMob` lists what the new body owns (`entOwn`: its geometries, materials and their textures) in `e.own`, and
  `removeEnt` disposes exactly that (`entFree`). It is listed when the body is built, not found at death, so what other
  systems hang on a mob later (Puppet Purgatory's props) is left alone. Textures every body shares are kept in
  `ENT_SHARED` and never disposed: today that is the kegs' camo texture.
- Also covered: a snake's grown segments join its list, a mob's ghost frees its body when it fades, and the OG body a mob
  born in Hyperreal gets when the pack goes back to OG is listed too. Purgatory bodies (shared rigs, `mpDispose`),
  Malgorath's and Hyperreal bodies (`hrFree`) already free their own; `entOwn` returns null for them.
- `removeEnt` joins `__vox` for tests.
- Tests: `tests/entities/e_mobfree.js` (core group, 16 checks) counts every geometry, material and texture made while
  mobs spawn until its `dispose()`: three rounds of 30 mobs (killed, removed, reloaded) leave none alive, the camo
  texture is never disposed, and the snake, ghost, hung-on object, Purgatory and Hyperreal cases. Seen to fail: without
  the free in `removeEnt`, 8 checks fail (233, 466, 699 geometries alive after the rounds); without the camo texture
  in `ENT_SHARED`, the 2 camo checks fail.
- The soak (`npm run soak -- --launch`, 8 rounds): textures are flat (127, and 129 in the last round), where they rose
  about 12 a round; geometries rise about 14 a round, down from about 97. What is left is about the Puppet Purgatory
  visit's leak (HANDOFF's next item, about 17 a round). `chunkEdits` still gains about one entry a round (the item
  after it). The JS heap stays near 40 MB.
