## chrome.sh finds Chrome on Linux and renders in software there (2026-12-09, qa-chrome)

- `tools/qa/chrome.sh` only knew the macOS app path, so on Linux every rig needed `CHROME` set (audit F2), and agents
  needed a wrapper outside the repo to add the software-WebGL flags (CLAUDE.md section 7).
- It now finds the browser: `CHROME`, else the macOS app, Playwright's newest Chromium (`npx playwright install
  chromium`; its headless shell is skipped), then `google-chrome`, `google-chrome-stable`, `chromium` or
  `chromium-browser` on PATH. `chrome.sh --which` prints the pick and the WebGL mode, and starts nothing.
- `DC_GL=soft` adds `--use-angle=swiftshader --enable-unsafe-swiftshader`; `DC_GL=gpu` keeps the GPU flags. The
  default is soft on Linux (headless ANGLE on the GPU fails every Hyperreal shader here) and gpu on macOS. The rigs that
  start Chrome (the bench, the soak, boot_check, ui_qa) go through chrome.sh, so they all get it. Still always muted.
- CLAUDE.md section 7 and `docs/QA.md` say so; the machine notes' wrapper is no longer needed.
- Tests: new `tests/repo/r_chrome.js` (repo group, quick tier, 15 checks): a fake Chrome (a node script that records its
  arguments and answers `/json/version`) and fake Playwright and PATH folders under `out/r_chrome/`. It checks the
  pick order, the default and both modes, refusals, the launch flags and that the rigs use chrome.sh. Seen to fail: on
  the old chrome.sh, 7 checks fail. `tests/repo/r_gate.js` lets it write, under `out/` only.

## Ideas for the owner

- None.
