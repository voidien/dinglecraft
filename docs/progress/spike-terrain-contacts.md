## What changed (2026-12-09, spike-terrain-contacts)

- `tools/spike/rigid.mjs`: the gathering of a body's terrain contacts moves out of `step` into an exported
  `terrainContacts(b, solid, S, edges, G)` (stride `GS = 9`: corner, r, normal, depth, face code), so the world step that
  solves ships against each other can share it. No change in behaviour: six seeded tumbling drops (split, edges and warm
  starting on and off) end bit for bit where they did, and the benches are unchanged: the skiff rests at frame 179, the
  16-cube at 512 after 19.4 blocks, 70 of 96 stairs drops rest, and the 32-ship fleet takes 0.50 to 0.55 ms a frame
  (0.49 to 0.56 before, 3 runs each).
- Tests: `tests/repo/r_spike.js` (30) unchanged and green; a refactor with no new behaviour adds no check.
