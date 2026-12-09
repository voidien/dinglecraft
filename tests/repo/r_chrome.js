// r_chrome: tools/qa/chrome.sh finds a browser on Linux and macOS and starts it muted, in software WebGL by default on
// Linux (DC_GL=soft: SwiftShader, what agents use) or on the GPU (DC_GL=gpu). A fake Chrome (a small node script that
// records its arguments and answers the DevTools /json/version) stands in for the browser; Playwright's folder and PATH are
// fakes under out/r_chrome/. Writes only under out/.
// node tests/repo/r_chrome.js
// Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawnSync } = require('child_process');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const SH = path.join(P.TOOLS, 'qa', 'chrome.sh');
const W = path.join(P.OUT, 'r_chrome');
fs.rmSync(W, { recursive: true, force: true });
const HOME = path.join(W, 'home'), BIN = path.join(W, 'bin'), ARGS = path.join(W, 'args.json');
fs.mkdirSync(BIN, { recursive: true });
/* the fake: records argv, serves /json/version on --remote-debugging-port, exits on SIGTERM or after 20 s */
const FAKE = '#!' + process.execPath + '\n' +
  "const a=process.argv.slice(2);require('fs').writeFileSync(process.env.R_CHROME_ARGS,JSON.stringify(a));\n" +
  "const p=+(a.find(x=>x.startsWith('--remote-debugging-port='))||'=0').split('=')[1];\n" +
  "const s=require('http').createServer((q,r)=>{r.end('{}');}).listen(p,'127.0.0.1');\n" +
  "process.on('SIGTERM',()=>process.exit(0));setTimeout(()=>process.exit(0),20000);\n";
const fake = (f) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, FAKE); fs.chmodSync(f, 0o755); return f; };
const env = (o) => Object.assign({}, process.env, { HOME, R_CHROME_ARGS: ARGS }, o);
delete process.env.CHROME; delete process.env.DC_GL; delete process.env.DC_HEADED;
const which = (o) => { const r = spawnSync('bash', [SH, '--which'], { encoding: 'utf8', env: env(o) }); return { code: r.status, lines: (r.stdout || '').trim().split('\n'), err: r.stderr || '' }; };
const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const mac = process.platform === 'darwin';

(async () => {
  // ---- which browser ----------------------------------------------------------------------------------------------------
  const own = fake(path.join(W, 'own', 'chrome'));
  let w = which({ CHROME: own });
  ok('CHROME wins over everything', w.code === 0 && w.lines[0] === own);
  if (mac) console.log('(4 skipped: the macOS app path comes before Playwright and PATH here)');
  else {
    const pwOld = fake(path.join(HOME, '.cache', 'ms-playwright', 'chromium-1200', 'chrome-linux64', 'chrome'));
    const pwNew = fake(path.join(HOME, '.cache', 'ms-playwright', 'chromium-1255', 'chrome-linux64', 'chrome'));
    fake(path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1300', 'chrome-linux', 'headless_shell'));
    const onPath = fake(path.join(BIN, 'google-chrome'));
    const PATHV = BIN + ':' + process.env.PATH;
    w = which({ PATH: PATHV });
    ok("without CHROME: Playwright's newest Chromium (by number, not its headless shell)", w.code === 0 && w.lines[0] === pwNew && pwOld !== pwNew);
    fs.rmSync(path.join(HOME, '.cache'), { recursive: true, force: true });
    w = which({ PATH: PATHV });
    ok('without Playwright: google-chrome on PATH', w.code === 0 && w.lines[0] === onPath);
    ok('Linux renders in software by default', w.lines[1] === 'soft');
    ok('DC_GL=gpu picks the GPU', which({ PATH: PATHV, DC_GL: 'gpu' }).lines[1] === 'gpu');
  }
  w = which({ CHROME: own, DC_GL: 'fast' });
  ok('an unknown DC_GL is refused (exit 2)', w.code === 2 && /DC_GL is soft or gpu/.test(w.err));
  ok('no port: usage, exit 2', spawnSync('bash', [SH], { encoding: 'utf8', env: env({ CHROME: own }) }).status === 2);
  ok('a CHROME that is not there: exit 2', spawnSync('bash', [SH, '9'], { encoding: 'utf8', env: env({ CHROME: path.join(W, 'nope') }) }).status === 2);

  // ---- the launch -------------------------------------------------------------------------------------------------------
  const launch = async (gl) => {
    const port = await freePort(); try { fs.unlinkSync(ARGS); } catch (e) { /* first run */ }
    const r = spawnSync('bash', [SH, String(port), path.join(W, 'prof_' + gl)], { encoding: 'utf8', env: env({ CHROME: own, DC_GL: gl }), timeout: 30000 });
    const pid = +(r.stdout || '').trim();
    if (pid > 0) try { process.kill(pid, 'SIGTERM'); } catch (e) { /* gone */ }
    let a = []; try { a = JSON.parse(fs.readFileSync(ARGS, 'utf8')); } catch (e) { a = []; }
    return { code: r.status, pid, a, port };
  };
  let L = await launch('soft');
  ok('it prints the PID once the DevTools port answers', L.code === 0 && L.pid > 0);
  ok('always muted, headless, on the given port and profile', L.a.includes('--mute-audio') && L.a.includes('--headless=new') &&
    L.a.includes('--remote-debugging-port=' + L.port) && L.a.includes('--user-data-dir=' + path.join(W, 'prof_soft')));
  ok('DC_GL=soft: SwiftShader, no GPU flags', L.a.includes('--use-angle=swiftshader') && L.a.includes('--enable-unsafe-swiftshader') && !L.a.includes('--enable-gpu'));
  L = await launch('gpu');
  ok('DC_GL=gpu: the GPU flags, no SwiftShader, still muted', L.code === 0 && L.a.includes('--enable-gpu') && !L.a.some((x) => /swiftshader/.test(x)) && L.a.includes('--mute-audio'));

  // ---- DC_HEADED=1: a window, for the owner's GPU runs (bench.mjs --headed) -------------------------------------------------
  const run = async (o, drop) => {
    const port = await freePort(); try { fs.unlinkSync(ARGS); } catch (e) { /* first run */ }
    const e = env(Object.assign({ CHROME: own }, o)); for (const k of drop || []) delete e[k];
    const r = spawnSync('bash', [SH, String(port), path.join(W, 'prof_headed')], { encoding: 'utf8', env: e, timeout: 30000 });
    const pid = +(r.stdout || '').trim();
    if (pid > 0) try { process.kill(pid, 'SIGTERM'); } catch (e2) { /* gone */ }
    let a = null; try { a = JSON.parse(fs.readFileSync(ARGS, 'utf8')); } catch (e3) { a = null; }
    return { code: r.status, err: r.stderr || '', a };
  };
  let H = await run({ DC_HEADED: '1', DISPLAY: ':99' });
  ok('DC_HEADED=1 with a display: a window (no --headless), still muted', H.code === 0 && H.a && !H.a.some((x) => /^--headless/.test(x)) && H.a.includes('--mute-audio'));
  H = await run({ DC_HEADED: '0' });
  ok('DC_HEADED=0 is headless as before', H.code === 0 && H.a && H.a.includes('--headless=new'));
  if (mac) console.log('(1 skipped: macOS needs no DISPLAY for a window)');
  else {
    H = await run({ DC_HEADED: '1' }, ['DISPLAY', 'WAYLAND_DISPLAY']);
    ok('DC_HEADED=1 on Linux with no display: exit 2, says why, starts nothing', H.code === 2 && /needs a display/.test(H.err) && H.a === null);
  }
  H = await run({ DC_HEADED: 'yes' });
  ok('an unknown DC_HEADED is refused (exit 2)', H.code === 2 && /DC_HEADED is 0 or 1/.test(H.err) && H.a === null);

  // ---- the rigs that start Chrome go through chrome.sh ---------------------------------------------------------------------
  for (const f of ['tools/bench/heavy.mjs', 'tools/qa/boot_check.mjs', 'tools/qa/ui/ui_qa.mjs'])
    ok(f + ' starts Chrome through chrome.sh', /'chrome\.sh'/.test(fs.readFileSync(path.join(P.REPO, f), 'utf8')));

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('CRASH', e && e.stack || e); process.exit(1); });
