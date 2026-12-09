## What changed (2026-12-09, flake-ruled-out)

- `HANDOFF.md`'s flake item (`c0_smoke`, "big dingle": the canvas vanished after `megaNuke`) names three paths ruled
  out by reading the code: `megaNuke` removes drops near the crater but skips works (`crKeepDrop`); `updateDrop` has
  no height kill and never despawns a work; and works never merge, being 1/1. The canvas comes out at the next
  `crSweep` (every 0.5 s) through `crLost` and `crSpawnWork`, into a crater carved to the void. `agTryPickup` joins
  the places to instrument. Docs only; the flake stays open.
