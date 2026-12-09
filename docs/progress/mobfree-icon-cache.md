## e_mobfree's reload check no longer flakes on drop icons (2026-12-09, mobfree-icon-cache)

- `tests/entities/e_mobfree.js` failed once in CI (PR #36, a branch with no game change): "a world reload frees the
  bodies it drops". It passed locally every time.
- The cause: the suite counts every geometry, material and texture made inside a counted kill until it is disposed. A
  drop's icon (`iconTex`: a `SpriteMaterial` and its `CanvasTexture`) is made once per item id and kept in `ICONTEX`
  for every later drop of that item, so it is never disposed, by design. Whether an item drops for the first time inside a
  counted kill depends on the loot rolls. The rolls shift with the real clock: `updateChunks` stops after 8 ms of
  `performance.now()`, so a slower machine generates chunks in a different order and draws a different random stream.
  The XP section's kills check only geometry, so a new icon material slipped through to the reload check.
- Found by giving the suite a jittered `performance.now()` in a scratch copy: 2 of 10 clocks failed, both on exactly a
  `CanvasTexture` and a `SpriteMaterial` from `iconTex < spawnDrop < killMob < hurtMob`, besides the kegs' shared camo.
- The fix is in the test only: `live()` leaves out the materials in `ICONTEX` and their textures, as it already allows
  for the camo texture. The reload check's name now carries its counts, so a future failure says what stayed.
- Tests: 20 passed on the real clock and on 12 jittered clocks, including the 2 that failed. Still seen to fail: on the
  broken build without `entFree` (`out/proto/bm`), 9 checks fail, the reload check among them (geo 739, mat 787, tex 97).

## Ideas for the owner

- None new.
