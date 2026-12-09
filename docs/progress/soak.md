## A memory soak: npm run soak (2026-12-09, soak)

- The owner chose long-session memory as the next performance target. The bench's heap column had climbed from 176 MB
  to 1.5 GB across its pages, but that figure was taken without a garbage collection.
- `npm run soak -- --launch` (`tools/bench/soak.mjs`) plays the same seeded round again and again on one page that is
  never reloaded. A round flies 20 chunks out and back, visits the Nether, the Aether and Puppet Purgatory, turns
  Hyperreal tier 0 on and off, spawns and kills 30 mobs, and saves and reloads the world. After each round it forces a
  garbage collection and reads:
  - the JS heap;
  - three.js geometries, textures and programs;
  - scene nodes, entities, chunks and DOM nodes;
  - the size of all 70 top-level `Map`, `Set` and empty-array collections the game declares. These are found in
    `src/`, so new systems are covered without editing the tool.
- After two warm-up rounds, a value that rises in three steps of four is reported as a probable leak. The output is
  `out/bench/<time>/soak.md` and `soak.json`.
- The bench's lock and Chrome launch moved into `tools/bench/heavy.mjs`, which both tools share. The bench itself
  behaves as before.
- First run, 8 rounds (about 45 s a round here):
  - **No JS heap leak.** It is 41.5 MB after a collection, flat from round 3. The bench's climbing figure was
    uncollected garbage from the earlier pages.
  - **three.js geometries rise about 97 a round, and textures about 12** (761 to 1433 geometries over 8 rounds). Objects
    are created and never disposed, which is GPU memory the heap does not show.
  - **Entities rise about 7 a round, and scene nodes with them.**
  - **`chunkEdits` gains about one entry a round.**

  Each is a separate fix, one PR each, starting with finding the phase that leaks.
- Tests: `tests/repo/r_bench.js` gains 15 checks: the collection discovery, the leak rule (a steady rise, a cache that
  fills and stays, up and down, a single jump, the minimum rise, too few rounds), the summary, that the page code
  parses, that every phase runs and Hyperreal goes back to OG, and the tool's wiring (muted, the lock, capped rounds,
  output under `out/`, a forced collection). Seen to fail: without the three-steps-of-four rule, the single-jump check
  fails; with indented declarations allowed, the discovery check fails.

## Ideas for the owner

- (d1209-soak-headless) **A headless leak guard in the gate**: after the browser soak's leaks are fixed, a node suite
  runs a few rounds of the same phases and asserts that scene nodes, entities and the stub THREE's live geometry count
  stay flat. Then a leak fails CI instead of waiting for someone to run the soak.
