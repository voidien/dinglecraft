## What changed (2026-12-10, spike-flush-faces)

- `tools/spike/broad.mjs`: `octOf(sh)` (which of the 8 cells around each corner are solid), and `cornersIn` lets a face
  of the other ship push a corner out only toward the corner's own body. Two ships on one grid with sides in one plane no
  longer fall through each other (a 5-beam on a 4-beam sank a block).
- `tools/spike/rigid.mjs`: `penInto` takes `allow`, a mask of the faces it may choose (all by default, so the terrain and
  `step` are unchanged, bit-identical on the seeded hash).
- `tests/repo/r_spike.js`: 2 new checks (flush beams rest; a side push stays sideways), one reworded (the bare aligned
  beam now pushes up), all seen to fail with the rule off. 38 checks.
- `docs/VOID_MODE_SPIKE.md`: step 6 part 2, with the before and after table.
