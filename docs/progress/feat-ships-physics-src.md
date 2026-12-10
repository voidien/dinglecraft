## What changed (2026-12-10, feat-ships-physics-src)

- Void Mode Phase 4 starts (the owner's go and answers, 2026-12-10, now in `docs/VOID_MODE.md`). The ship physics is game
  source: `src/ships/sh_rigid.js`, `sh_broad.js`, `sh_joints.js` and `sh_world.js`, listed at the end of the core in
  `src/ORDER.txt`. Each wraps the bench module it came from in a function and keeps one top-level name, a frozen object
  (`SHP_RIGID`, `SHP_BROAD`, `SHP_JOINTS`, `SHP_WORLD`, on `VOX_EX`), so the modules' helpers (`v3`, `qmul`,
  `cross`, some in two modules) never meet the game's 3,800 names. The bodies are indented one step inside the wrapper,
  so `r_names`' line cross-check does not read them as top-level functions. Nothing a player sees changes yet.
- One copy of the code: `tools/spike/rigid.mjs`, `broad.mjs`, `joints.mjs` and `world.mjs` are now shims over
  `tools/spike/load.mjs`, which runs the four `src/ships/` files once, strict, as the game does. `r_spike` (61 checks)
  passes unchanged, the step hash (`PIN`) included, so the code moved without one number changing; `bench32 --base`
  against `origin/main` gives the same times within noise.
- New `tests/world/w_ships.js` (core group, quick tier, boots the game): the four objects are exported and frozen, no helper
  leaks to the top level, and 3-cubes dropped on the game's own terrain (seed 1337) rest and sleep, in neither the ground
  nor each other. Seen to fail with `SHP_WORLD` left off `VOX_EX` and with terrain contacts turned off (`r_spike` fails
  on that one too, which shows the shims run the `src/` code). Three runs, 8 of 8 each.
- `r_shipdoc` checks the four `src/ships/` files' total (88 KB). Docs: `docs/SHIP_PHYSICS.md` sections 1, 13.1 and 14,
  `docs/VOID_MODE.md` (the answers, Progress), `HANDOFF.md` item 3.
- A hot spot: `src/ORDER.txt` gains a "Void Mode: ships" block. The owner said to go on without an orchestrator, so this
  PR makes the edit itself.
- A flake fixed at its root: `tC_smoke`'s boomer goes off beside Dan, where two zombies stand (hp 19 and 20 against up to
  22) and the cow wanders. A bystander that died left a corpse that was not the boomer's, so "the detonation leaves no
  corpse" and "a bot death leaves a corpse" both failed (CI on `main` 2026-12-08, and this PR's first run). Moving the cow
  into the blast reproduced both failures every time. The bystanders now get an hp floor (`e.pfloor`, the game's own) for
  the blast, and the suite passes with the cow forced into it, 93 of 93.

## Decisions pending (for the owner)

- `p4-physics-src-139` (Running Decisions page): the physics lives in `src/ships/` with the bench loading it, rather
  than two copies or a generated file. Default kept.
- `p4-order-core-139`: the ships go at the end of the core in `src/ORDER.txt`, not as a new update PART with a marker
  and a `guards.json` section; they are engine code that the later ship systems call. Default kept.
