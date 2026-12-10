## What changed (2026-12-10, test-spike-step-hash)

- The owner's yes to `d1210-idea-step-hash`: `tests/repo/r_spike.js` pins the physics. Five seeded drops on 1:4
  stairs under `step` (a 4-cube, an 8-cube, and the 8-cube without the split impulse, edge contacts or warm starting)
  and a 12-ship pile of 3-cubes under `worldStep` with the defaults (ridges on), every final state to 17 digits,
  hashed (FNV-1a) against `PIN`. About 0.3 s. Until now a refactor's "the physics did not move" was checked by hand
  with a scratch script.
- Seen to fail with gravity at -20.000001 instead of -20 (only this check fails) and with ridges off by default. A
  sleep threshold 0.2% higher and a quaternion helper off by 1e-12 moved nothing it covers (`step` turns ships through
  typed arrays, not `qrot`), so they are not evidence.
- CI runs node 22, this machine node 26; the pin was taken on 26, so CI is the cross-version check.
- `docs/SHIP_PHYSICS.md`: 61 checks; 13.1 says how to keep or update the pin.

## Decisions pending (for the owner)

- None new: the owner said build it; which drops it covers is a test detail, decided alone and noted above.
