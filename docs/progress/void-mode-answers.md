## The owner's Void Mode answers are written down (2026-12-09, void-mode-answers)

- The owner answered the twelve open questions of the Void Mode draft plan on a questions page. `docs/VOID_MODE.md`
  records each answer with its row id, and what the answers change in the plan; `docs/ROADMAP.md` points to it.
- Two answers differ from the recommendation and grow the plan: space is raised to two or three times the 80-block slab,
  for space only (the height becomes a per-dimension value in the dimension table), and everything works aboard a ship
  from the start (the world's other `getBlock` callers become ship-aware in Phase 4).
- Docs only. No code: the file list and the owner's go come first.
- Player-visible: none.

## Decisions pending (for the owner)

- (d1209-vm-height-pick) The space height: 2× (160 blocks) or 3× (240). Asked when the dimension table lands.
