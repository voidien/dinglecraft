## What changed (2026-12-09, spike-pair-memory)

- Ship against ship, part 3 (`tools/spike/broad.mjs`): `pairMem()` and a fourth argument to `contacts(a, b, out, mem)`.
  The pair's memory keeps each corner's last place in the other ship's grid and its last face, so a corner takes the
  face it came in by, then the face it held (`penInto`'s `prev` and `pc`, as on the terrain). This fixes the gap
  measured in #106: ships on the same grid got only depth-0 side faces, and an aligned beam had no upward contact at all.
- Measured: two 8-cubes, 128 contacts, about 18 µs a call with the memory against 14 µs without.
- Tests: `tests/repo/r_spike.js`, 30 checks (3 new): a beam and a 4-cube lowered onto aligned twins push straight up at
  each depth, in both orders; without the memory the beam still sees only side faces. Each new check was seen to fail
  with the memory not read, the held face dropped, or the memory not saved (`tools/fault.mjs`).
- Left open: a corner first meeting the other ship exactly on a cell boundary has no crossing to find (1 of 32 contacts
  after a 0.3 slide in the probe). Next: the two-body solve, with a memory per pair.
