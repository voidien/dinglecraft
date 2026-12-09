## A Puppet Purgatory visit gives back what it built (2026-12-09, purgatory-leak)

- Two things were rebuilt on every visit and never disposed. The bomber arena's deco (`hnDeco`) has two canvas-faced
  signs (`hnFaceMat`: a texture and a material each); `hnTr` took the deco out of the scene on enter and exit and
  dropped it. The Felt Dan hanging on the guest hook (`PMS.hang`, three rig materials) was dropped by
  `pmResetTransient`; only the path where he stops showing freed them. Headless, each visit left 5 materials and 2
  textures alive.
- Now `hnTr` frees each deco's own canvas faces (`hnDecoFree`: a material whose map is marked `pown`, and the map);
  the shared deco materials (`hnMat`, `hnBasic`) stay. `pmResetTransient` disposes the hang's materials.
- Tests: `tests/purgatory/p_free.js` (purgatory group, 15 checks) counts every geometry, material and texture made
  across four visits on the stub THREE (chunk meshes left out: how many are loaded depends on the real clock). The
  counts are the same after every visit; the deco's faces and the hang's materials are disposed, the shared materials
  are not. Seen to fail: without the deco free, 4 checks fail (materials 154 to 160, textures 13 to 19); without the
  hang free, 3 fail (materials 155 to 164).
- The soak (`npm run soak -- --launch --rounds 6`, software WebGL): textures flat at 127 to 129. Geometries still rise
  about 14 a round, and the headless visit no longer adds any, so that rise comes from another phase of the round; the
  next step finds which. `chunkEdits` still gains about two entries a round (HANDOFF's next item).

## Ideas for the owner

- None.
