## What changed (2026-12-09, reviewer-agent)

- New `.claude/agents/reviewer.md`, the Phase 3 reviewer agent (audit: VR rule 9, "carry over, rewritten for
  persistence, byte pinning, OG parity, texture packs and the ledger"). CLAUDE.md section 1 already says when to use
  it: only for risky diffs. It is read-only (Read, Grep, Glob, Bash; no edits, commits, pushes or GitHub comments),
  starts by reading CLAUDE.md, LANDMINES and the area's doc, and checks each area against a list: the persistence
  triple and old saves, shipped bytes, the quartet and the goldens, OG branches and per-frame hazards, ids and the
  ledger, then names, tests and rule 7. It may build, run single suites and `tools/fault.mjs`, but no heavy job. Its
  report gives `file:line`, a concrete failure, evidence and a severity (blocker, should fix, nit), then ideas.
- `CLAUDE.md` drops "once it exists"; `HANDOFF.md`'s Phase 3 list drops the reviewer and `tools/fault.mjs`.
- No test: an agent file is prose. The repo group passed (1,071 checks).

## Decisions pending (for the owner)

- (d1209-da-reviewer-agent) Decided alone: the reviewer is read-only and reports to the session that spawned it (never
  on GitHub); its severities are blocker, should fix and nit; it names no model, so it runs on the session's own. A
  row on the Running Decisions page.
