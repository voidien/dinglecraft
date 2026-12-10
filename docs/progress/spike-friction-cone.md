## What changed (2026-12-10, spike-friction-cone)

- `tools/spike/rigid.mjs` and `tools/spike/world.mjs`: friction in a cone (`opts.cone`, on by default). The two
  tangents of a contact are solved together, as one 2x2 system with the cross term (an impulse along one tangent moves
  the point along the other through the ship's turn), then kept within mu times the normal impulse as one vector, as
  Rapier does. Box friction (each tangent clamped on its own, `cone: false`) stopped a slide along a diagonal 30% sooner
  than along an axis and turned a slide at 22.5° to 10°. The contact strides grow by one (`CS` 22, `WC` 31).
- Measured (`docs/SHIP_PHYSICS.md`, step 10 in 11.2): a 3-cube now stops in 1.75 to 1.79 blocks in every direction
  (1.80 in theory). Piles settle as before or sooner; the slowest re-settle after a 33rd cube went from 920 frames to
  212. Towers settle more slowly (four 2-cubes: 309 frames against 177), and stairs about the same (68 and 83 of 96 at
  rest at 10 and 20 s, against 70 and 84). About 8% more in the busiest frames.
- Two cheaper cones were tried and dropped: without the cross term, and one tangent after the other then clamped. Both
  left a slow creep (a pile awake past frame 1,600).
- `tests/repo/r_spike.js`: a new check, a 3-cube slid at 0°, 22.5° and 45° by `step` and by `worldStep` stops in the same
  distance and keeps its heading. Seen to fail with box friction in `step` and, separately, in `worldStep`
  (`tools/fault.mjs`). The solve-order check still fails unordered under the cone. 54 checks.
- Docs: `docs/SHIP_PHYSICS.md` (5.3, 5.4, 5.8, the knobs, 11.1, step 10, the limits, 13.1), `docs/VOID_MODE_SPIKE.md`
  step 10, the Progress line of `docs/VOID_MODE.md`.

## Decisions pending (for the owner)

- `sp-friction-cone-121`: friction in a cone by default, as Rapier does, though towers take longer to settle. Undo makes
  box friction the default again (`cone: false`); the code stays.
