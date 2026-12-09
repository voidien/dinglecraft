## c0_smoke says where each work is when the Big Dingle loses one (2026-12-09, c0-where)

- `HANDOFF.md`'s flake item (`c0_smoke`, "big dingle": the canvas vanished after `megaNuke`) was seen once and not
  reproduced in 60 runs. Rather than guess, the check now names, on a miss only, where each of the four works is: its
  record, any block entity still holding it (and whether `blockEnts` lost it), every entity carrying it (type, dead,
  position) and the inventory count. The next failure on CI reads the truth.
- Seen with a forced miss: the four works lie as drops at y 0, the crater's floor. Three passing runs (113 each). The
  flake stays open; the cause is not fixed here.
