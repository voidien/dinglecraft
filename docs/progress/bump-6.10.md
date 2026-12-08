## main moves to 6.10, Void Fork 0.1 (2026-12-08, bump-6.10)

- `npm run bump -- 6.10 "Void Fork 0.1" --label "Void Fork 0.1"`: `GAME_VERSION` 6.10, `RELEASE_LABEL` and the title
  screen and win screen say Void Fork 0.1, `package.json` 6.10.0, and `PATCH_LOG` gains a 6.10 entry (its title is
  the label, the owner's call) whose notes stay `TODO` until a release writes them.
- Why now: the chunk mesher change is the first that alters the build's output, and 6.9 is shipped and frozen; the
  owner's version rule (`docs/FORK_PLAN.md`) has the first such PR move `main` to 6.10. 6.10 is not in
  `tests/fixtures/shipped.json`, so later output changes build freely, and `dist/dinglecraft_v6.9.html` is untouched.
- Tests: no new suite. `tests/repo/r_build.js` checks that every version site agrees; the quick tier and the scan pass.
