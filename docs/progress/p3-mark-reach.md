## The Mark's spawn edge, tested where it bites (2026-12-09, p3-mark-reach)

- `tests/purgatory/p3_smoke.js` section 19: its check that nothing spawns within 16 m of the Mark could not fail. The
  spawning phases stand at the Woods site, 57 m from the Mark, and the spawn ring reaches only 14-36 m. A probe in
  `mpAmbient` found a second cover: while the Demolitionist is unbeaten, his arena's 40 m no-spawn zone takes everything
  south of z -119, most of the Mark's circle. Standing 17 m out, nothing spawned nearer than about 18 m in 11 runs.
- New phase: the Demolitionist is marked beaten for this phase only (put back after), the player stands on the Mark, and
  hens (the Kitchen) then the Hands (three Palace BLACKOUT rounds) spawn for 1,400 frames a round. The ring's inner 2 m
  is refused, and 16-20 m holds about a fifth of its tries. Two new checks:
  - some hens or Hands spawned within 20 m of the Mark (the edge is reached);
  - none spawned on a ring cell inside 16 m. A hen or a Hand stands on its cell's centre, so the cell is the one
    `pmNoSpawn` tested, and the bound is the full 16 m. The old 15 m first-position check stays for the other mobs,
    which spawn in groups off the cell's centre.
- The first-position record now keeps every mob seen (an array beside the `SP` WeakMap), so the 15 m check also covers
  mobs that a later `wipe()` removed.
- Seen to fail: the Mark's zone shrunk from 16 m to 14 m fails the new check in 3 of 3 runs (the old 15 m check failed in
  2 of them). Green in 5 of 5 plain runs and in `gate.mjs --jitter 5 --only p3_smoke.js` (167 checks). No game code
  changed.
- Closes: d1209-p3-mark-reach
