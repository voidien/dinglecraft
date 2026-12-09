## The export list (2026-12-09, export-list)

- The second conflict fix the owner said yes to (`docs/FORK_PLAN.md`, "Conflict fixes"; `docs/FORK_AUDIT.md`, F8). Every
  testable name went onto the one core export line in `src/boot/export_boot.js`, so any two features in flight
  conflicted there.
- `VOX_EX`, an array in `src/core/p01b_rng_noise.js` (the first core file after the prologue, which is the
  orchestrator's, so every file can push to it): new code adds `VOX_EX.push({...})` beside itself. `export_boot.js`
  adds its names to `window.__vox` once, after the literal and only where no other export has the name, so every other
  export wins a clash; it also exports `VOX_EX` itself. The literal is untouched, so the update statics that pin its
  start (`c_static`, `m_static`) and its live getters (`V.P`) stay as they were.
- The tick list (#68) is its first user: its four names left the core line for a push in `p07h_boot_loop.js`. Nothing
  else moved. No game path reads the list, so og_trace is unchanged.
- Docs: `docs/ARCHITECTURE.md` ("Export objects for tests") and step 3 of `CLAUDE.md` section 2.
- New suite `tests/world/w_exports.js` (core group, quick tier, 6 checks). Seen to fail four ways, one check each: a name
  pushed twice, a name the core line hides, the list overriding other exports, and a tick name back on the core line.
