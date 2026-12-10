## What changed (2026-12-10, test-shipdoc-numbers)

- The owner's yes to `d1210-idea-doc-numbers`: `docs/SHIP_PHYSICS.md`'s figures are now checked against the code.
- `tests/repo/r_spike.js`: a last check (60) that the write-up gives the suite's count, this check included, in its
  three places (the status line, section 1, 13.1). Only a run knows the count (one `ok` runs in a loop), so the suite
  checks it of itself.
- `tests/repo/r_shipdoc.js` (new, quick tier, reads files only): each section 1 size is the file's size in KB (1,000
  bytes, rounded) to within 1 KB, and "the four modules the game would carry" total is their sum to within 1 KB. The
  1 KB slack is so a small edit does not force a docs edit; a 66-against-85 drift like the one #131 fixed fails.
- Seen to fail: the status line or section 1 count off by one (r_spike), the total at 66 KB, r_spike's size at 44 KB
  (r_shipdoc). Registered in `tests/gate.json`.
- `docs/SHIP_PHYSICS.md`: 60 checks, about 6 s (ridges on since #133), and 13.1 names both checks.

## Decisions pending (for the owner)

- None new: the owner said build it; the 1 KB slack is a test detail, decided alone and noted above.
