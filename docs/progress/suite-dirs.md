## verify.sh and r_gate cover tests/world and tests/entities (2026-12-09, suite-dirs)

- Both tools named the suite folders by hand, and both lists predate `tests/world/` and `tests/entities/` (eight core
  suites today). `tools/verify.sh --groups` did not reach the core group for a branch that changed only one of those
  suites, and `tests/repo/r_gate.js` did not catch an unregistered suite there.
- `tools/verify.sh`: `tests/world/*` and `tests/entities/*` reach core. `tests/repo/r_verify.js` (23 to 25): those
  two folders reach core, and every gate suite's folder reaches that suite's group, so a new folder missing from the
  mapping fails here. Seen to fail with the old mapping (2 fail).
- `tests/repo/r_gate.js`: the suite folders are read from disk (every folder of `tests/` but `lib` and `fixtures`).
  Seen to fail with an unregistered probe file in `tests/world/`, which the old hand list passed.
