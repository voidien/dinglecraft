## The new-block skill (2026-12-09, new-block-skill)

- New `.claude/skills/new-block/SKILL.md`, the last Phase 3 skill: a plain cube block, after the `new-feature`
  skill's questions and the owner's go. The id comes from the orchestrator (the ledger); tiles register at boot after
  every other, as `crTiles` does, with painters seeded by name, never by atlas slot (`buildAtlas` seeds core
  painters by slot, so an inserted top-level `tile()` shifts later pixels and og_trace fails); Hyperreal needs
  nothing (`tpLutBytes` falls back to OG pixels); `def()`'s defaults and fields; the creative palette (no
  `hide`); `R`/`RS` recipes; the tests (a static seen to fail, old saves, og_trace green, a muted look).
- Out of scope: blocks with their own mesher (doors, beds, cross plants), and new Hyperreal art (a repack, blocked
  by the size cap).
- `HANDOFF.md`'s Phase 3 item names the skill in place of the recon.
- Docs only (a skill file).

## Decisions pending (for the owner)

- (d1209-da-new-block-skill) The skill's scope and shape, decided alone (a row on the Running Decisions page): plain
  cube blocks only; new tiles registered once at boot right after `crTiles()`, seeded by name; the id from the
  orchestrator's ledger; no og_trace re-bless for a new block. Default: kept unless undone.
