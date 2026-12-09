## The snail's touch, measured along his fall (2026-12-09, snail-touch)

- CI on #65 failed the frozen smoke's `his touch is the end` once. It is not #65: `main` fails it too, about one run in
  thirty with four smokes at once on this machine (4 of 112 runs, on `main` and on #65), and never in 25 plain runs.
- A probe in `updateSnail` showed the cause. The smoke puts the player on the snail's position right after a Nether round
  trip. In the failing runs the snail was already falling at about 30 m/s: chunk generation has an 8 ms wall-clock budget
  per frame, so on a busy machine he drops through terrain that is not there yet. `updateSnail` moved him first and then
  tested the touch where he ended, 1.4 m below the player, outside the 1.15 m reach. The touch tunnelled.
- Fix (`src/features/part47.js`): the touch is the nearest point of the path he moved this frame, so a fall through the
  player kills, as standing in him does. Nothing else in the snail changes, and og_trace is unchanged (31/29/29/27).
- New suite `tests/entities/e_snail.js` (core group, quick tier, 7 checks): put on a snail falling at 30 m/s, the player
  dies next frame; a snail falling 3.6 m in one frame through the player from just above kills; one falling past 2 m to
  the side, one 3 m off and god mode do not. Seen to fail: without the fix the first two fail.
- After the fix: 80 of 80 smoke runs, four at a time, green.
- Not done: the core row of `docs/TESTING.md` does not list the entity suites (nor `e_mobfree.js`, `e_soak.js`); left
  for a docs pass, as #65 edits that row too.
