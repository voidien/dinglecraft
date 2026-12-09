## What changed (2026-12-09, owner-answers-1209)

- The owner answered every row on the Running Decisions page (2026-12-09). The page was cleaned: answered rows left
  it, and every open question, idea and unlogged choice went on it.
  - The answers to the twelve Void Mode questions are in `docs/VOID_MODE.md`, with the height (double, 160 blocks)
    and the story and name picks: the player, from a crashed supply pod; the Nuke Kegs ruined the Overworld; the
    Floor Magnet, Void Dust and the Void Gate.
  - The guard mod's check stays report only (`d1209-dcguard-need`, as built in #42). The public history stays as it
    is. Upstream PRs go without a bump. Every decided-alone row is kept.
  - Branch protection (`d1208-idea-branch-protection`): the owner said build it. It is next in `HANDOFF.md`.
  - The guard mod on the other machine: the owner said install it. That machine's session installed and enabled it
    (2026-12-09); it loads after the owner restarts Claude Code there (`d1209-dcguard-other`).
- A Void Reclaimer session sent the spec of Void Reclaimer's debug lookup on request. It is kept below as an idea, so it can be
  ported when `docs/DEBUG_TOOLS.md` (4.6 KB today) grows.
- Docs only.

## Ideas for the owner

- (d1209-debug-lookup) **A ranked lookup over the debug tool list**, ported from Void Reclaimer's
  `tools/debug_lookup.py` (spec from a Void Reclaimer session, 2026-12-09). The CLI takes a task in plain words and prints
  the best 8 rows: line, section path, command and the start of the text. It has `--line N`, `--names` (the
  overview), `--section TEXT` and `--misses`, and exits 0 even with no match.
  - **Data:** `| Command | What it does |` tables under headings, plus a "Find a tool by task" table whose task
    words tag the rows it names. A test fails when an index row names no tool.
  - **Ranking:** a synonym file (`word: synonym ...`) and a light stemmer. IDF is log(1 + N/df). A word in the
    command scores 4.0, in the tags 4.0, in the section 1.5. Text scores (1 + ln count) / (1 + length/300). A synonym
    counts at 0.6. The total is multiplied by 0.4 + 0.6 × the share of the question matched.
  - **Misses:** a best score under 2.5 is "no good match" and is logged, and the misses become synonyms.
  - **Tests:** 20 to 30 real questions, each of which must find its tool in the top 3.
  - **When:** worth it when the list passes about 30 KB (theirs was built at about 200 KB). Its source is about 1,000
    lines with its tests, and that session offered to send it.

## Decisions pending (for the owner)

- (d1209-private-mirror) The private mirror on the owner's forge: set up later, or dropped. Default: wait.
- (d1209-phase4-machines) Which machines run sessions in Phase 4. Default: asked again when Phase 4 is proposed.
