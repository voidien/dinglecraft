## The mesher writes typed arrays (2026-12-09, mesh-typed)

- `meshChunk` (`src/world/p03d_mesher.js`) built every chunk's vertices by pushing into plain arrays, which three.js then
  copied into Float32Arrays. Its positions, normals, uvs and colours are now growable Float32Arrays (`MeshArr`).
  `addQuad`, the cube faces that are most of a chunk, writes them in place, and `meshDone` hands `applyMesh`
  exact-length arrays.
- `MeshArr.push` takes the same arguments as an array's `push`, so every custom mesher that adds to a chunk (beds, rails,
  ramps, doors, wall torches, crosses, creativity blocks, Purgatory cords) is unchanged. `newBuf` keeps plain arrays
  for its other users (Purgatory's collapse mesh), and `addQuad` still pushes into those.
- The index stays a plain array, and `applyMesh` still builds `Float32BufferAttribute`s. So three.js picks the same
  16- or 32-bit index type, and og_trace's constructor counts are unchanged: all three goldens pass with no re-bless.
- Headless, `meshChunk` alone went from 0.84 to 0.535 ms a chunk (36 chunks on seed 1337, median of 7 passes, 3 runs
  each). Not measured: the browser, where `applyMesh`'s copy from a Float32Array is also cheaper.
- `tests/world/w_mesh.js` hashes vertex values as float32, the precision three.js uploads. Hashed as doubles, the same
  numbers rounded on storage looked different. The golden was re-recorded with the new hash from the mesher before this
  change; the new mesher matches it exactly.
- Seen to fail: with two of the fast path's uvs swapped, both golden checks fail.
- The cube loop's shape is unchanged, so a block-getter parameter (the Void Mode plan's block-source refactor) still
  fits.
- Player-visible: none (faster chunk loading).
- Closes: d1208-mesh-addquad

## Ideas for the owner

- None new.
