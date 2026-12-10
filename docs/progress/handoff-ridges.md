## What changed (2026-12-10, handoff-ridges)

- `HANDOFF.md` item 3: the ship physics work through #129 (ridge across ridge between ships, off by default, #128;
  the pendulum's energy loss measured again, #129). The limits now say edges crossing between corners go unseen only
  with ridges off. "Waiting on the owner" names eleven rows, `sp-flush-faces-111` to `sp-ridges-128`. Two numbers in
  item 3 moved out (#119's sleep frame, "grown to what Rapier gives"; both are in `docs/SHIP_PHYSICS.md`) to keep the
  file under the 8,000-character cap.
