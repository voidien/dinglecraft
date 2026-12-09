## The owner's answers of 2026-12-09, late (2026-12-09, owner-answers-1209-late)

- Ticked on the Running Decisions page at 21:59 UTC, read at 23:07 (the session before last checked at about 21:55):
  - `d1209-vm-ship-speed`: **60 blocks/s everywhere for now**; a cap per dimension after a browser measure
    (`docs/VOID_MODE.md`, `docs/VOID_MODE_SPIKE.md`).
  - `d1209-da-void-spike` (#89) and `d1209-da-ci-done` (#90): kept.
  - `d1209-idea-dc-seed`: build it (a `DC_SEED` preload beside `DC_JITTER`, so a CI miss replays from its seed).
  - `d1209-idea-seed-c0`: build it after the fix (seed `c0_smoke`'s `Math.random` once the next CI miss's trace
    explains the flake).
  - On `d1209-vm-physics-route` (already answered in chat) the owner asked what the major differences are and whether
    the custom body has downsides against Rapier: answered in the end report, and `tools/spike/stairs.mjs` (#99) now
    measures the two side by side.
- The rows left the page. `HANDOFF.md`'s waiting list says so. Docs only.
