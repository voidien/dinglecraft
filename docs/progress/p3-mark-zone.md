## p3_smoke's Mark zone check reads where a mob spawned (2026-12-09, p3-mark-zone)

- `p3_smoke.js` section 19 failed once in CI (#58): `none spawned within 16 m of the Mark (pghen@10,-124)`. The check
  read each mob's position after about 3,000 frames, not where it spawned. A probe over 40 runs caught the case: a Rubber
  Hen spawned 28.5 m from the Mark and wandered to 13.1 m. The game's rule (`pmNoSpawn`) held; the rig was wrong.
- The fix (test only): the section notes each mob's position on its first frame (a `WeakMap`, nothing on the entity)
  and checks that. The bound is 15 m, since `pmNoSpawn` tests the cell corner and the mob stands at the cell centre, up
  to 0.71 m nearer. Seen to fail with a hen spawned 4 m from the Mark; 30 runs in a row green after.
- Left open: from the section's spot (44,-100, 57 m from the Mark) the 14-36 m spawn ring never reaches the zone, so the
  check guards wanderers more than the rule. See the idea below.

## Ideas for the owner

- (d1209-p3-mark-reach) **Test the Mark's no-spawn zone where it can bite**: run a short spawning phase with the player
  near the Mark, so ring points fall inside 16 m, or check `pmNoSpawn` directly on points either side of the edge. Today
  the ambient phase stands 57 m away and the zone is never in reach.
