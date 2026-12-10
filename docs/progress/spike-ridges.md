## What changed (2026-12-10, spike-ridges)

- `tools/spike/broad.mjs`: `ridgesOf(sh)`, a ship's ridges (unit lattice edges with one solid cell of the four around
  them, each with its way out, looked up by lattice point), and `ridgesIn`, ridge across ridge: two edges crossing
  between their corners, which no corner finds. `contacts(a, b, out, mem, ridges)` adds them as kind-2 rows.
  `RIDGE_MAX` = 0.5.
- `tools/spike/world.mjs`: `opts.ridges` (off by default), ridge rows in the solve with their own warm start, kept in
  the pair's memory by the two ridges. With it off, the world bench's hash matches `main`.
- Measured: two 4-cubes crossed off the lattice give one contact straight up, as deep as they overlap, where corners
  gave none below about 0.4 deep; meeting at 2 blocks/s they overlap 0.033 against 0.5. In the 32-ship pile, ships that
  sank 0.1 to 0.23 into each other and locked now rest on ridges and creep off them: the pile sleeps at frame 784
  against 380 at 6 iterations (343 at 8, 271 at 12; without the ridge warm start 2,262 and 1,287), about 2.9 ms a frame
  awake against 2.1, and where 4-cubes touch the narrowphase costs about 65% more. So it stays off by default.
- `tests/repo/r_spike.js`: a new check (59, about 4 s). Seen to fail with ten faults (`docs/SHIP_PHYSICS.md` 13.1);
  the two tests that cover each other were seen to fail together.
- `docs/SHIP_PHYSICS.md`: section 1, 6.2, the knobs, the limits, 13.1; `docs/VOID_MODE.md`'s Progress line.

## Decisions pending (for the owner)

- `sp-ridges-128`: ridge-across-ridge contacts between ships, built and off by default (`opts.ridges`). On, ships no
  longer sink into each other edge on edge, but a pile takes about twice as long to sleep at 6 iterations and the
  narrowphase costs more where ships touch. Undo removes the option; the other choice is to turn it on (with 8
  iterations a pile sleeps sooner than today).
