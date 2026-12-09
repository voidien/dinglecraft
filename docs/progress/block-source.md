## The block source (2026-12-09, block-source)

- Void Mode step 1, second half (the owner's go, 2026-12-09: "go as listed"). A block source is any object with
  `get(x,y,z)`, `set(x,y,z,id)` and `chunk(cx,cz)` (a chunk-like `{bl}`, or null). `WORLD_SRC` in
  `src/world/p03c_chunk_store.js` is the world: it calls `getBlock` and `setBlock` late, so their later wraps are
  followed. `srcGet(src,x,y,z)` reads a source, or the world when given nothing. A ship's grid will be the next source.
- Taking a source, last argument, the world by default:
  - `solidAt`, `boxCollides` and `boxTouches` (`p04a_physics.js`);
  - `raycastB` (`p04b_raycast.js`);
  - `meshChunk(ch,src)`: its padded copy reads the neighbours from `src.chunk`, and its `gb` from `src.get`.
- From the entity: `sweep` and `supported` (so `moveBody`) use `e.bsrc`. The player's water, eye-water, soul sand,
  ice, clamber and trampoline reads in `p04d_player_update.js` use `P.bsrc`. Nothing sets either yet, and `P.bsrc`
  is not in `snapshot()`, so it is never saved.
- **OG is untouched.** With no source, every path makes the same `getBlock` call as before. og_trace 31/29/29/27,
  `w_mesh` 18 and the quick tier are unchanged. A scan of `src/` found no caller that already passed an extra
  argument to a changed function, or that used one as a callback.
- **Not yet source-aware** (Phase 4): the about 250 other `getBlock` callers, among them liquids, fire, explosions,
  drops, mob pathing, ramps (`rampSnap`) and the AI players.
- **Exports:** `WORLD_SRC`, `srcGet`, `bidx`, `solidAt`, `boxCollides`, `boxTouches`, `raycastB`, `moveBody` and
  `meshChunk` in `__vox`.
- **Tests:** new `tests/world/w_blocksrc.js` (core group, quick tier, 24 checks).
  - **World parity:** at 3,000 cells, 400 boxes, 400 rays and 9 chunks' meshes, `WORLD_SRC` gives what nothing
    gives.
  - **A toy source** (a sparse map, far from the world): it drives `solidAt`, `boxCollides`, `raycastB` and
    `moveBody` (a body lands on its floor and stops at its wall). It drives the mesher, where a toy neighbour across
    the chunk edge hides a face. It drives the player, who stands on a toy floor in mid-air and is in toy water.
  - **Seen to fail, four ways:** `sweep` ignoring `e.bsrc` (4 fail), `meshPad` ignoring the source (1),
    `raycastB` ignoring it (1), and the player's water read ignoring `P.bsrc` (1).
- Docs: `docs/ARCHITECTURE.md` section 4 (World) and `docs/VOID_MODE.md` (a Progress section in place of "Still the
  owner's", whose file list and go are answered).
