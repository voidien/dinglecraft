## What changed (2026-12-09, spike-warm-sleep)

- Step 2 of growing the custom ship body (the owner's go, 2026-12-09): warm starting and sleep, in
  `tools/spike/rigid.mjs`.
- Warm starting: a corner touching the same cell face as in the substep before starts with its last impulses (scaled
  to the substep length). A 2 x 10 x 2 tower standing on its end jittered at up to 0.16 blocks/s without it and is still
  with it. On the bench's terrain the skiff rests at frame 230 instead of 323 and slides 6.6 blocks instead of 14.6.
- Sleep: still (under 0.05 blocks/s at every point) for 30 steps, and a body sleeps until `wake(b)`. The 32-skiff
  fleet at rest went from 2.02 to 0.001 ms a frame; over the whole run from 1.96 to 0.49.
- `tools/spike/ship.mjs` takes `--no-warm` and `--no-sleep` to compare.
- Tests: `tests/repo/r_spike.js`, 15 checks (4 new: the tower, falling asleep, a sleeping body staying put with its
  floor gone, and `wake`), each seen to fail with its feature broken (`tools/fault.mjs`). The two older rest checks
  now step with sleep off, so they still test the solver itself.
- The owner asked for a full write-up when the custom physics is finished (recorded in `docs/VOID_MODE.md`).
- Still open: slopes. The 16-cube still slides 41 blocks on the hillside, and a 4-cube on a 1:2 staircase reaches 44
  blocks/s; likely the contact normals on stepped terrain. That is the next step.
