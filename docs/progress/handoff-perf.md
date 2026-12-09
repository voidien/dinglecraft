## HANDOFF brought up to date (2026-12-09, handoff-perf)

- `HANDOFF.md` still described `main` as 6.9 and `tools/verify.sh` as in flight. It now gives:
  - `main` on 6.10, and what landed in Phase 3;
  - the performance work so far: the bench, the soak, the mesher rebuild;
  - the soak's three leaks as the next items, in order, measured phase by phase: mob death leaves about 3 geometries a
    mob, each Purgatory visit about 17, and `chunkEdits` gains about one entry a round;
  - a short section on setting up another machine.
