## Chunks are meshed once their neighbours exist (2026-12-08, mesher-ring)

- After the mesher speedup (mesher-fast) the bench still showed each new chunk meshed about three times: `updateChunks`
  meshed a chunk the moment it existed, and `createChunk` marked it dirty again as each neighbour arrived, because its
  edge faces and corner shading read those neighbours.
- `updateChunks` now creates a chunk's eight surrounding chunks before it meshes it. Block data is therefore generated
  one ring beyond the render distance (361 chunks at render distance 8 instead of 289), and that ring has blocks but no
  mesh until the player comes closer. Every mesh is final the first time. `createChunk` still marks its four neighbours
  dirty, so a chunk whose neighbour was evicted and comes back is remeshed. Eight rather than four: corner shading on a
  chunk's corner column reads the diagonal chunk, and the ring is square either way, so eight costs no extra chunks
  (Running Decisions row `d1208-da-mesh-eight`).
- The bench (`walk`, software WebGL, against `main` after mesher-fast): `meshChunk` runs 136 times for 136 chunks
  instead of 392, `updateChunks` averages 1.1 ms a frame instead of 2.6, and the frame's mean is 2.5 ms instead of 4.5
  (p95 11.1 instead of 12.8, worst 13.3 instead of 56.8). Creating chunks costs a little more (152 instead of 136, for
  the ring). Idle draws 9.8% fewer triangles: edge chunks no longer build walls facing the empty space beyond the render
  distance, faces that point away from the player anyway. `tools/bench/baseline.json` is re-blessed (chunks 289 to
  361).
- Tests: `tests/world/w_mesh.js` gains the frame loop, on a clock of 2 ms per `performance.now` call so every frame
  gets the same budget. Flying into fresh land at render distance 8 meshes each of the 289 chunks about once (at most
  5% more: world generation places structures with `setBlock` after a chunk exists, which remeshes it), and the ring
  beyond holds blocks and no mesh. Walking four chunks meshes the 68 new chunks about once each. At render distances 2,
  3, 5 and 8 every chunk inside is meshed, matches its blocks as they are now, and has all eight neighbours. A neighbour
  that comes back after an eviction still remeshes the chunk beside it. Seen to fail: with the old `updateChunks`, 7 of
  the 18 checks fail (2.80 meshes a chunk flying in, 3.00 walking, edge chunks meshed without their neighbours); the
  late-neighbour check guards `createChunk`'s `markDirty` and passes on both.
- The four og_trace goldens are re-blessed with that reason: chunks load in a different order and faster, so each
  digest holds more meshed chunks (289 at frame 40 instead of 251), and the entities that spawn on loaded land differ.
- The Purgatory speed-run pilot (`tests/pilot/route.js`, the hotplate leg) depended on luck. A Burner Coil that missed
  the 2 m pickup magnet and came to rest in the mined Burner's pit, inside the Cook's cleaver arc, was never collected:
  every 1.5 s collect attempt ended before the pilot got back between his swings (1.8 s apart). The new loading order
  shifted the random sequence onto that throw. A resting coil now gets a 5 s walk, so the pilot replans after a
  knockback. On `main` the magnet takes the coil first, and that path is unchanged.
- `docs/LANDMINES.md` notes the ring: code that counts loaded chunks sees `(2RD+3)²`.
