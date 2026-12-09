## What changed (2026-12-09, spike-split)

- Step 4 of growing the custom ship body (`tools/spike/rigid.mjs`): edge contacts and split-impulse position
  correction, both default on (`opts.edges`, `opts.split`; the bench takes `--no-edges` and `--no-split`).
- Edge contacts: a corner inside one flat ship face, pressed by a step's edge, pushes along the face's normal instead of
  the riser's (`EDGE_DOT` 0.7, `EDGE_MAX` 0.5, `rayDepth`). A 16-cube on 1:4 stairs: 1 riser contact of 15 (was 8
  of 42), friction at its limit on 8 (was 31).
- Split impulse: the push out of a corner's depth is solved as a pseudo-velocity used for one substep's move, not kept
  as speed. A 4-cube set down along 1:4 stairs stops after 15 blocks (it slid 45 and still rolled). On the bench the
  hillside 16-cube rests at frame 512 after 19 blocks (never, 41 before) and the skiff at frame 179 (241); walls, the
  fleet and the player aboard are unchanged.
- Tests: `tests/repo/r_spike.js`, 21 checks (2 new), each seen to fail with its feature off (`tools/fault.mjs`).
- Still open: big cubes dropped from height still tumble down 1:3 to 1:6 stairs past 10 s in about half the runs; the
  next probe tracks energy over time. Numbers: `docs/VOID_MODE_SPIKE.md`, step 4.
