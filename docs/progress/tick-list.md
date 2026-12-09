## The frame's tick list (2026-12-09, tick-list)

- The first of the conflict fixes the owner said yes to (`docs/FORK_PLAN.md`, "Conflict fixes"; `docs/FORK_AUDIT.md`, F7).
  Every per-frame system appended its call to the same gated line of `frame(t)`, so any two in flight conflicted there.
- `src/core/p07h_boot_loop.js`: `FRAME_TICKS`, `frameTickAdd(name, fn, order)`, `frameTickRemove(name)` and
  `frameTicksRun(dt)`, the last call of the gated line (playing, not paused, every dimension). Lowest order first, ties
  in the order added; the same name again replaces its entry; a tick may remove itself while the list runs. Nothing
  registers yet, and an empty list returns at once and draws no random number, so OG frames are unchanged: og_trace
  31/29/29/27.
- Exported in `__vox`. Docs: `docs/ARCHITECTURE.md` ("The frame") and the frame line of `CLAUDE.md` section 4.
- New suite `tests/world/w_ticks.js` (core group, quick tier, 16 checks). Seen to fail five ways: the call missing from
  the line (9 fail), no sort (3), adding a name again keeping the old entry (5), running the list without a copy (1),
  and the call moved into the Overworld-only block (2).
- Existing per-frame systems stay on the line; moving them would change nothing a player sees and risks the order.
