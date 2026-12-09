#!/bin/bash
# chrome.sh <port> [profile dir]: start YOUR OWN headless Chrome for the QA rigs. ALWAYS muted (--mute-audio).
#   Profile: out/qa/chrome_<port> (gitignored) unless given; its log goes beside it as <profile>.log.
#   Binary:  $CHROME, else the first found of: the standard macOS app; Playwright's newest Chromium (from
#            `npx playwright install chromium`, in Playwright's cache folder on Linux or macOS); then
#            google-chrome, google-chrome-stable, chromium or chromium-browser on PATH.
#   WebGL:   DC_GL=soft renders in software (SwiftShader: the same picture on any machine, and the GPU stays free; agents
#            use it), DC_GL=gpu on the GPU. Default: soft on Linux (headless ANGLE on the GPU fails Hyperreal's shaders),
#            gpu on macOS (Metal).
#   Window:  DC_HEADED=1 opens a real window instead of headless (still muted): the owner's GPU runs, such as
#            tools/bench/bench.mjs --headed. On Linux it needs a display (DISPLAY or WAYLAND_DISPLAY), or it exits 2 and
#            starts nothing; agents have none, and stay headless.
#   Prints the Chrome PID once the DevTools port answers; stop it with `kill <pid>` when you are done.
#   Pair it with your own static server on port+100:  node scripts/serve.mjs --port <port+100>
#   One Chrome per person/agent, on your own port: rigs default to the port they were written on, pass --port.
#   chrome.sh --which prints the binary and the WebGL mode it would use, and starts nothing.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"

find_chrome() {
  if [ -n "${CHROME:-}" ]; then echo "$CHROME"; return; fi
  local mac="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  [ -x "$mac" ] && { echo "$mac"; return; }
  local pw
  pw=$(ls -d "$HOME"/.cache/ms-playwright/chromium-*/chrome-linux*/chrome \
    "$HOME"/Library/Caches/ms-playwright/chromium-*/chrome-mac*/Chromium.app/Contents/MacOS/Chromium 2>/dev/null | sort -V | tail -n 1)
  [ -n "$pw" ] && [ -x "$pw" ] && { echo "$pw"; return; }
  local c
  for c in google-chrome google-chrome-stable chromium chromium-browser; do
    command -v "$c" >/dev/null 2>&1 && { command -v "$c"; return; }
  done
}

GL="${DC_GL:-}"
if [ -z "$GL" ]; then if [ "$(uname)" = "Darwin" ]; then GL=gpu; else GL=soft; fi; fi
case "$GL" in soft|gpu) ;; *) echo "chrome.sh: DC_GL is soft or gpu, not $GL" >&2; exit 2;; esac
HEADED="${DC_HEADED:-0}"
case "$HEADED" in 0|1) ;; *) echo "chrome.sh: DC_HEADED is 0 or 1, not $HEADED" >&2; exit 2;; esac
BIN="$(find_chrome)"

if [ "${1:-}" = "--which" ]; then echo "${BIN:-none}"; echo "$GL"; [ -n "$BIN" ]; exit $?; fi
PORT="${1:-}"
[ -n "$PORT" ] || { echo "usage: tools/qa/chrome.sh <port> [profile dir]   (or --which)" >&2; exit 2; }
if [ "$HEADED" = 1 ] && [ "$(uname)" != "Darwin" ] && [ -z "${DISPLAY:-}" ] && [ -z "${WAYLAND_DISPLAY:-}" ]; then
  echo "chrome.sh: DC_HEADED=1 needs a display (DISPLAY or WAYLAND_DISPLAY); none here, so nothing started" >&2; exit 2
fi
PROFILE="${2:-$REPO/out/qa/chrome_$PORT}"
[ -n "$BIN" ] && [ -x "$BIN" ] || { echo "chrome.sh: no Chrome binary found (${BIN:-none}); set CHROME to its path" >&2; exit 2; }
if curl -sf "http://127.0.0.1:$PORT/json/version" >/dev/null 2>&1; then echo "chrome.sh: port $PORT is already in use" >&2; exit 1; fi
if [ "$GL" = soft ]; then
  GPU=(--use-angle=swiftshader --enable-unsafe-swiftshader)
else
  GPU=(--enable-gpu --ignore-gpu-blocklist)
  [ "$(uname)" = "Darwin" ] && GPU+=(--use-angle=metal)
fi
HEADLESS=(--headless=new)
[ "$HEADED" = 1 ] && HEADLESS=()
mkdir -p "$PROFILE"
"$BIN" ${HEADLESS[@]+"${HEADLESS[@]}"} --remote-debugging-port="$PORT" --mute-audio --user-data-dir="$PROFILE" \
  --no-first-run --no-default-browser-check --disable-background-timer-throttling --disable-renderer-backgrounding \
  --disable-backgrounding-occluded-windows --window-size=1280,720 "${GPU[@]}" about:blank >"$PROFILE.log" 2>&1 &
PID=$!
for _ in $(seq 1 100); do
  if curl -sf "http://127.0.0.1:$PORT/json/version" >/dev/null 2>&1; then echo "$PID"; exit 0; fi
  kill -0 "$PID" 2>/dev/null || break
  sleep 0.1
done
echo "chrome.sh: Chrome did not open port $PORT (see $(basename "$PROFILE").log)" >&2
kill "$PID" 2>/dev/null
exit 1
