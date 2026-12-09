## Empty chunk edit maps go with their chunk (2026-12-09, empty-chunk-edits)

- `createChunk` gives every chunk an edit map in `chunkEdits`, which outlives the chunk so its edits come back. A chunk
  with no edits kept its empty map forever too: about 1,070 of them after one Nether and Aether round trip, and one more
  for every new chunk a walk reaches (the soak's "`chunkEdits` gains about one entry a round"). Saves never held them
  (`snapshot` skips empty maps).
- `dropEmptyEdits(k)` (`src/world/p03c_chunk_store.js`) deletes a chunk's entry when it is empty. It runs where a chunk
  goes: the unload in `updateChunks` and the dimension switch in `setDim`. A chunk made again gets a fresh map, as
  before.
- Tests: `tests/entities/e_soak.js` gains a check (12): after each round's Nether and Aether trip, no empty entry is left
  for a chunk that is not loaded. Seen to fail before the fix (1,085, 1,068, 1,069, 1,071, 1,070); passes 3 runs after.
- Player-visible: none.
