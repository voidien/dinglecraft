## Landmines from the physics spike (2026-12-09, landmines-spike)

- `docs/LANDMINES.md` gains a Void Mode section, from the spike (#89): the substep limit (8 blocks a frame, so a speed
  cap above that needs more substeps), start heights from the ground under the whole ship, a Rapier terrain copy wide
  enough for a rolling ship, Rapier's first-step cost, the player aboard in ship coordinates, and what the chunk-loader
  ceiling does not include.
- Under Tests and QA: some smokes leave `Math.random` unseeded, and how to replay a miss with a seeded preload and
  `DC_JITTER` (the c0_smoke hunt, #91).
- Docs only.

## Ideas for the owner

- (d1209-idea-dc-seed) **A `DC_SEED` preload beside `DC_JITTER`** (`tests/lib/`): seeds `Math.random` per run for the
  suites that leave it unseeded, and `scripts/gate.mjs --jitter N` could pass the same seed to both, so a CI miss
  could be replayed from its seed. The c0_smoke hunt used a scratch copy of it.
