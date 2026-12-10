## What changed (2026-12-10, ship-physics-edges)

- `docs/SHIP_PHYSICS.md` section 12 claimed that an edge of one ship pressing into a face of another went unseen between
  corners. A probe after #115 shows it does not: both ships' corners are tested, and the edge's own corners (one every
  block) find the face, 4 to 8 contacts at every depth from 0.05. What goes unseen is two edges crossing between their
  corners, up to about 0.4 deep, and on the terrain a step's edge pressing into a ship's face away from the flat-face
  edge contacts. The limit now says so, with the numbers.
- Docs only.
