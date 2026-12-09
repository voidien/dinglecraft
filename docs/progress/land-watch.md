## land.sh --watch (2026-12-09, land-watch)

- The owner's yes to `d1209-land-watch` (2026-12-09, on the Running Decisions page). Every PR was landed by a hand-written
  line: sleep, `gh pr checks --watch`, then `tools/land.sh`.
- `tools/land.sh <PR> --watch` first waits while any check is pending or none has started, looking every `LAND_POLL`
  seconds (20), then lands or refuses exactly as before. A failed or cancelled check ends the wait at once, since it can
  only refuse. After `LAND_WAIT` seconds (1800) it gives up and refuses, naming what is still pending.
  `LAND_CHECKS_SEQ` (one look per part, parts split by a line `--`, the last repeating) stands in for checks that change.
- `tests/repo/r_land.js`: 15 to 21 checks; it writes no file (each watching run is killed after 15 s, so a wait that
  never ends fails rather than hangs). Seen to fail four ways: `--watch` ignored (4 fail), no stop on a failed check (1),
  no time limit (1), and the stand-in not moving to its next look (3).
- Closes: d1209-land-watch

## Decisions pending (for the owner)

- The owner's answers of 2026-12-09, evening, on the Running Decisions page: every `d1209-da-*` row of PRs 64 to 68
  kept; `d1209-land-watch` built here; `d1209-mirror-guard`: "I make the guard change, or approve it in a session I
  watch", then in chat, "Yes make the changes to guard.mjs" (its own PR).
