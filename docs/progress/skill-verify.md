## What changed (2026-12-09, skill-verify)

- The fork's first skill, `.claude/skills/verify/SKILL.md`, from Phase 3's skills list. It covers when to run
  `tools/verify.sh` and in which mode, how to read its lines and logs, what its two refusals mean (the machine lock and a
  leftover fault), and the rules that go with a red check. Everything in it comes from `tools/verify.sh`, CLAUDE.md and
  `docs/TESTING.md`. `HANDOFF.md`'s Phase 3 list notes that it exists.
- Docs only; no tests change. The other skills on the list (`new-feature`, `new-block`, `browser-qa`) are still to come.
