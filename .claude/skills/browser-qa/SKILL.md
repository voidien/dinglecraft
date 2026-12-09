---
name: browser-qa
description: Look at DINGLECRAFT in a real browser, muted, with software WebGL. Use when a change is visual, when asked to check, screenshot or boot the game in a browser, or before running any rig under tools/qa/.
---

# Browser QA, always muted

The Node suites prove behaviour. A real browser shows what they cannot: how OG and Hyperreal look, shader compiles, the
title logo, frame times. The full page is `docs/QA.md`; this is the order to do it in.

## 1. The mute rule, every time (CLAUDE.md hard rule 1)

Somebody may be at the machine. Use your own headless Chrome with `--mute-audio`. Before the page's scripts run, merge
`{snd:0, mus:0, tp:'og'}` into `localStorage['vx_vox_settings']`: merge it, never wipe what is there. After load, and
after every evaluation that might make a sound, run `soundOn=false; if(AC)AC.suspend()`. Never turn sound or music on.
Audio is checked offline (`c2_audio`, `m2_audio`, the parity rigs), never by listening. The shared driver
`tools/qa/lib/cdp.mjs` does the mute steps for you, freezes `requestAnimationFrame`, and points the brain at a dead port.

## 2. The quick check first

```
npm run build
tools/worktree.sh ports                                   # this checkout's pair: Chrome, then the server at +100
node tools/qa/boot_check.mjs --launch --port <chrome port>
```

`boot_check.mjs` starts and stops its own muted Chrome and server. It checks WebGL2, three r128, `__vox`,
`GAME_VERSION` and that sound is off. It renders an OG world, switches Hyperreal on and back, and needs zero console
errors. Its screenshots and summary go to `out/qa/boot_check_<time>/`, and it puts the pack back to OG.

## 3. A longer look, or a rig

- Start your own pieces: `tools/qa/chrome.sh <port> [profile]` (it prints the PID: `kill` it when done), and
  `node scripts/serve.mjs --port <port+100>`, which sends no-store, so you never see an old build.
- Agents render in software (`DC_GL=soft`, SwiftShader, the Linux default): the same picture on any machine, and the
  owner's GPU stays free. `chrome.sh --which` prints the browser it picked.
- The feature rigs live under `tools/qa/<area>/`; each header gives its port and options, and `docs/DEBUG_TOOLS.md`
  lists them all. They write to `out/qa/<rig>_<time>/`.
- Review frames as 5×6 contact sheets, not one image at a time.

## 4. Before you stop

- Put `tp:'og'` back: `vx_vox_settings` is shared by every page on the origin.
- Stop your Chrome and your server.
- Test in your own worlds; never open the player's. Never point a rig at the brain: it spends real money.
- A browser run is one heavy job on this machine: never run two at once, or one alongside `npm test`.
- Hyperreal on the real GPU is the owner's look, in a window; judge it on a full build only.
