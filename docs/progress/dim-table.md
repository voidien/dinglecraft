## The dimension table (2026-12-09, dim-table)

- `src/world/p03b_dimkeys_genchunk.js`: a table `DIMS` with one row per dimension (over, nether, aether, puppet), as
  Void Mode step 1 asks (`docs/VOID_MODE.md`; the owner said build it, 2026-12-09 briefing). Each row holds the save-key
  prefix, the floor (the block at y 0, `null` for void), the roof (`ceil`, the first y of the roof, `WH` for none),
  a gravity factor and the sky's `updateSky` branch.
- Only `pfx` is read so far: `dimPfx()` is now `dimPfxOf(DIM)`, and `keyDim` reads a prefix-letter map. Both give
  exactly what the old ternaries gave, so every save key is unchanged and old saves (Dan's 6.9 worlds included) load
  as before. A dimension not in the table still gets the Aether's `'a;'`, as it always has. Nothing reads `floor`,
  `ceil`, `grav` or `sky` yet: wiring them would touch the OG physics and sky paths, which is a later step.
- Exports: `DIMS`, `dimPfx`, `dimPfxOf`, `keyDim`, `keyCore` and `genChunk` in `__vox`.
- Tests: new `tests/world/w_dims.js` (core group, quick tier, 77 checks). It compares `dimPfxOf`, `dimPfx` after
  `setDim` and `keyDim` with copies of the old functions (the four dimensions, `space`, none, odd keys), checks the
  round trip and the prefixes, and checks the floor and roof against chunks generated in each dimension. Seen to fail:
  the Aether's prefix changed to `e;` with an unknown key letter read as the Overworld (9 fail), the Aether given a
  bedrock floor (2 fail), the Nether's roof moved up one (2 fail). og_trace is unchanged.
