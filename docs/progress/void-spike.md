## The Void Mode physics spike (2026-12-09, void-spike)

- Phase 0 of Void Mode, run outside the game (the owner's briefing, 20:02 UTC): `tools/spike/rigid.mjs`, a custom rigid
  body for voxel ships, and `tools/spike/ship.mjs`, which boots the game headless and runs drops, rams, free flight and a
  player aboard on it and on Rapier, and times chunk generation and meshing. Rapier lives only in the gitignored
  `out/spike/`. The write-up with the numbers: `docs/VOID_MODE_SPIKE.md`.
- The result: both engines work, so by the owner's rule (`d1209-vm-physics-route`) the route is custom JS. Rapier is
  4.3 MB against 2.47 MB of headroom, needs a terrain copy per ship region and stalls its first step; the custom body is
  about 8 KB and under 1 ms a frame for a 4,096-voxel ship. Gaps: slope friction, ship against ship, sleep.
- The chunk loader keeps up to about 112 blocks/s at 30 fps and 223 at 60 fps (node, without the GPU upload).
- Test: `tests/repo/r_spike.js` (quick tier, 11 checks on toy worlds, no boot), seen to fail with the substeps removed
  and with the bias removed (`tools/fault.mjs`).
- `docs/VOID_MODE.md` Progress, `HANDOFF.md`, `docs/DEBUG_TOOLS.md` and `tools/README.md` name it.

## Decisions pending (for the owner)

- (d1209-vm-physics-route) The route: custom JS, by your rule (both engines work). Default: custom JS; the ships phase
  (Phase 4) waits on your go either way.
- (d1209-vm-ship-speed) The speed cap per dimension. Default until a browser measure: about 60 blocks/s in the
  Overworld, under the 112 blocks/s ceiling at 30 fps; space and the other dimensions use the same cap until measured.
- (d1209-da-void-spike) The spike's shape, decided alone: a headless bench under `tools/spike/`, Rapier only in the
  gitignored `out/spike/`, `r_spike` in the quick tier, my own scenarios (the draft plan's spike spec is not in the
  repo). Default: kept unless undone.
