## The chunk mesher reads a padded copy of the chunk, same output (2026-12-08, mesher-fast)

- The bench (`npm run bench`) ranked the chunk mesher first: flying into new terrain spent 79% of each frame in
  `updateChunks`, and `faceVisible` and `meshChunk` were 44% of all JavaScript. Every face neighbour, and three more
  blocks per vertex for corner shading, went through the `gb` closure, `getBlock` past the chunk's edge, and a `DEFS`
  object per block.
- `meshChunk` now copies the chunk and a one-block border of its eight neighbours into one padded array (bedrock below
  the world, air above it and where no chunk is loaded, exactly as `gb` returns) and reads the opaque, cull-same and
  water flags from typed arrays filled from `DEFS` at each call. The special mesh branches (beds, creativity, pipes,
  rails, ramps, doors, wall torches, crosses) are untouched and still get `gb`; plain cubes skip their checks.
- Same output, number for number, and faster: in the bench (`walk`, software WebGL) one `meshChunk` takes 1.3 ms
  instead of 5.0, `updateChunks` averages 2.6 ms a frame instead of 7.2, and the frame's p95 is 12.8 ms instead of
  16.5. The median frame fell from 11.7 ms to 1.4 because meshing now keeps up and most frames have none to do. Each new
  chunk is still meshed about three times (392 meshes for 136 chunks): the next change.
- Tests: `tests/world/w_mesh.js` (core group, quick tier) pins the mesh of 81 chunks to hashes recorded from the mesher
  before this change: eight 3x3 patches of fresh seed-1337 terrain (centres with every neighbour, edges and corners
  without) and one patch whose centre holds every block id twice, so every branch meets every neighbour kind.
  `--print` prints the golden and writes nothing. Seen to fail: with one face's shade nudged from 0.55 to 0.56, both
  parity checks fail.

## Ideas for the owner

- (d1208-mesh-addquad) **Typed-array mesh buffers**: `addQuad` (19% of the mesher's time now) pushes into plain arrays
  that `applyMesh` copies again. Growable typed arrays would save both, but every custom mesher pushes into the same
  arrays, so it touches creativity, Purgatory and the rails; worth it only if the bench still shows meshing on top
  after the neighbour-wait change.
