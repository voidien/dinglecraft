## Suites on a jittered clock (2026-12-09, jitter-clock)

- New `tests/lib/jitter.js`, a preload (`node -r`) that makes `performance.now()` drift by a seeded random step:
  `DC_JITTER=<seed>[,<ms>]`, 4 ms by default. The clock only moves forward, and with the variable unset nothing changes.
  `scripts/gate.mjs --jitter N` runs each picked suite N times on seeds 1 to N and prints the line that reproduces a
  failure. A scratch version of it found the `e_mobfree` flake (#36). The owner said build it (2026-12-09 briefing).
- Tests: `tests/repo/r_jitter.js` (quick tier, 13 checks). It covers the same seed giving the same clock, the clock
  moving only forward, the step bound, no change when unset, the drift across processes, and the gate's option. It
  was seen to fail when the clock reset instead of drifting. A real `--jitter 2 --only r_context.js` ran both seeds.
- Docs: `docs/TESTING.md` (the option, and a field-manual line), `docs/DEBUG_TOOLS.md`.
- Closes: d1209-jitter-clock
