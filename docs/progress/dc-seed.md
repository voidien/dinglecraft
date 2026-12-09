## What changed (2026-12-09, dc-seed)

- New `tests/lib/seed.js`, a preload (`node -r`) beside `tests/lib/jitter.js`: `DC_SEED=<n>` replaces `Math.random` with
  a seeded generator (mulberry32, the one `tests/lib/hr_boot.js` uses), so a suite that leaves `Math.random` unseeded
  draws the same numbers on every run of one seed. With the variable unset nothing changes; a suite that seeds itself
  replaces it. `scripts/gate.mjs --jitter N` now passes each seed to both preloads, and the `reproduce:` line it prints
  on a failure carries `DC_SEED` and the second `-r`, so a miss replays from its seed. The owner said build it
  (2026-12-09, 21:59 UTC).
- Tests: `tests/repo/r_jitter.js` gained 8 checks (20 now): the same seed gives the same numbers, another seed others,
  numbers in [0, 1), parsing, no change when unset (two processes differ), the same numbers across processes when set,
  and the gate's wiring. Each was seen to fail with `tools/fault.mjs` (the preload not installing, the preload always
  on, the gate not setting `DC_SEED`). A real `--jitter 2 --only r_spike.js` ran both seeds green.
- Docs: `docs/TESTING.md` (the option, the field-manual line), `docs/DEBUG_TOOLS.md`.
- Left open: seeding `c0_smoke` itself (d1209-idea-seed-c0) waits for the next CI miss's trace, as the owner asked.
- Closes: d1209-idea-dc-seed
