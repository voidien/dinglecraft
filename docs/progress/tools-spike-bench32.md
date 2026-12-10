## What changed (2026-12-10, tools-spike-bench32)

- The owner's yes to `d1210-idea-bench32`: `tools/spike/bench32.mjs`, the 32-ship bench that was a scratch script.
  Three scenarios on `worldStep` with the defaults: a pile of 32 3-cubes in a 10-wide pit (seeds 3 and 42), flight
  (32 4-cubes at 30 blocks/s with spin) and collisions (16 head-on pairs closing at 20 blocks/s). It prints the mean,
  p99 and max ms a frame as ranges over `--runs N` (3), the frame the pile is all asleep, and the peak pair
  contacts; `--json` for a script. `--base <dir>` imports another checkout's `tools/spike` modules and runs them
  in the same process, run for run, for before and after numbers. About 13 s; writes nothing.
- First numbers, node 26, after #135: the pile 2.85-3.07 ms mean over frames 60-400 (p99 7.9-8.9), asleep at frame
  784 (seed 3) and 918 (seed 42); flight 0.33-0.35; collisions 0.32-0.33. Against a worktree of `origin/main` with
  `--base` the two agree to within noise, as they should (the code is the same).
- `docs/SHIP_PHYSICS.md`: the section 1 table, 11.1, 13.2 and 13.3; `docs/DEBUG_TOOLS.md`.

## Decisions pending (for the owner)

- None new: the owner said build it. The scenarios are the scratch bench's, so the table in 11.1 stays comparable;
  the run count, the frame windows and the 1,500-frame sleep limit are tool details, decided alone and noted above.
