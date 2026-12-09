## c0_smoke traces the canvas after the Big Dingle (2026-12-09, c0-canvas-trace)

- The one-time CI miss in `tests/creativity/c0_smoke.js` ("big dingle": the canvas vanished after `megaNuke`) still
  does not reproduce: about 220 local runs this stretch and before, including 40 on node 22 (CI's version), 80 with
  `Math.random` seeded per run (the suite leaves it unseeded) and 40 on a slow, jittered clock with seeded random.
- So the next CI miss has to say what happened. The section now steps the 90 frames after the nuke one at a time and
  records, whenever it changes: whether the easel's block entity is still in `blockEnts`, how many creativity block
  entities still hold the canvas, each drop of the canvas (held by reference: out of the entity list, dead, another id,
  its count, on the ground) and Dan's count; then where each drop ended. On a miss it prints as `[canvas: …]` after
  `[where: …]`. A pass prints nothing new; the check itself is unchanged.
- Seen working with `tools/fault.mjs` forcing a miss: `f1 be 0 crbe 1 drops [] inv 0; f13 be 0 crbe 0 drops [n1] inv 0;
  f66 … ground | ends: 619.9,0.0,173.1`. The suite passed 3 runs in a row.
- `HANDOFF.md` item 1 lists what was tried.

## Ideas for the owner

- (d1209-idea-seed-c0) **Seed `Math.random` in `c0_smoke`** once the miss is understood, as `docs/TESTING.md` asks of
  smokes: its random drop velocities and loot make every run a different path, which is how a one-in-hundreds miss hides.
  Not before: seeding now could hide the bug rather than fix it.
