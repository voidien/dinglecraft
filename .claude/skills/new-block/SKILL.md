---
name: new-block
description: Add a new cube block (its id, tiles, definition, recipe and tests) to the DINGLECRAFT fork. Use when a feature needs a new placeable block, after the new-feature skill's questions have their answers and the owner has said go.
---

# A new block

Start with the `new-feature` skill: the block's name, look, hardness, drops and recipe are always the owner's
(names, art, numbers and balance). This skill covers a plain cube block. A block with its own shape or a special
mesher (doors, beds, cross plants) needs recon in the mesher first.

## The id

Block ids are one byte (below 256) and share one space with items. The id comes from the orchestrator, who records it
in the ID ledger (`docs/ARCHITECTURE.md` section 7). Grep it before use (`tools/grep-safe.sh`). A block of an update
gets its id only in that update's contract file (`p0_contract.js`, `c0_contract.js`, `m0_contract.js`). Once a
fork release has the block, its id is never reused: saves hold block ids.

## The tiles

- **Never add a `tile()` call among the top-level ones** in `src/core/p02_atlas_icons.js` or a PART file. Tiles
  take atlas slots in call order, and `buildAtlas` seeds each core painter from its slot, so one inserted tile
  shifts every later slot's pixels and og_trace fails.
- Register new tiles **at boot, after every other**, as `crTiles` does (`src/creativity/c0_contract.js`): a
  function that runs once (a flag, like `CRF.tiled`), called from `buildAtlas` right after `crTiles()`. Seed
  its painters from the tile's name, not its slot (`crTilePaint` uses `mulberry32(crHash(n))`), so a later tile
  never changes its pixels. The atlas has 1024 slots (32 by 32).
- **Hyperreal** needs nothing: a tile the pack's manifest does not name samples its OG pixels (`tpLutBytes`,
  `src/texpacks/tA_assets.js`). New Hyperreal art means a repack, blocked by the html size cap for now.

## The definition

`def(id, {...})` (`src/core/p01c_blocks_items.js`) over the defaults `solid`, `opq`, `bucket:'op'`,
`hard:1`, `toolClass:null`, `tier:0`, `req:false`, `stack:64`. `tiles` is one name or
`{top, side, bot}`; `buildAtlas` resolves the names into `_t`. Read two existing blocks like it before choosing
fields. The creative palette lists every `DEFS` id but air and bedrock that has no `hide`
(`src/ui/p06d_modal_inventory.js`); `pg` blocks show only in Puppet Purgatory.

A recipe uses `R(pattern, key, out, n)` or `RS(inputs, out, n)` (`src/core/p01d_crafting_inventory.js`): read
both before writing one.

## Tests and checks

- A static or smoke that the definition, the tiles (`Tl[name]` set, after every core tile) and the recipe exist,
  registered in `tests/gate.json`, seen to fail with the block broken (`tools/fault.mjs`).
- An old save (Dan's 6.9 included) still loads; a new world places, breaks and drops the block.
- `node scripts/gate.mjs --once --group og_trace` stays green. If it moves, find out why; never re-bless for a new
  block.
- Look at it muted in OG and Hyperreal (`browser-qa`). Patch-note lines go in a fragment, `docs/patch-notes/`.
