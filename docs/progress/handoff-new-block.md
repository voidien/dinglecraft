## What changed (2026-12-09, handoff-new-block)

`HANDOFF.md`'s Phase 3 item keeps what the recon for the `new-block` skill found before the stretch ended: core atlas
tiles take their painter seed from their slot (`buildAtlas`), so a new tile goes after every other one, registered at
boot by name as `crTiles` does. Two questions are left for whoever writes the skill: a new tile's Hyperreal side and
the creative inventory list. Docs only.
