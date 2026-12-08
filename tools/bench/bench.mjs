#!/usr/bin/env node
/* bench.mjs: the MUTED CPU bench of a built html. Where the game spends its time, by system, source file and function.

   node tools/bench/bench.mjs --launch [--port 9361] [--build dist/dinglecraft_v<VER>.html] [--frames 300] [--only a,b]
                              [--no-profile] [--save-baseline] [--bless-counts] [--out DIR]
   npm run bench -- --launch

   Each scenario (tools/bench/scenarios.mjs) gets a fresh page, a seeded world and a fixed 40 ms clock, waits for every
   chunk in render distance to be built, then runs two passes of --frames frames: one timing the frame loop's systems and
   the chunk work, one under Chrome's CPU profiler (time rolled up by source file through the build's line map).
   Writes out/bench/<time>/result.json and summary.md, and prints the summary with what moved against the baselines:
   counts (draw calls, triangles, chunks, geometries, textures) of the stable scenarios against tools/bench/baseline.json
   (committed; --bless-counts rewrites it), the frame median against out/bench/baseline.local.json (this machine only;
   --save-baseline writes it).
   One heavy job per machine: it takes the same lock as tools/verify.sh. CPU timings only: under software WebGL the GPU's
   share is not measured (counts stand in for it). MUTED, always (tools/qa/lib/cdp.mjs), and tp:'og' restored at the end.
   --launch starts your own Chrome (tools/qa/chrome.sh, binary from $CHROME) on --port and the server on port+100. */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { args, connect, REPO, defaultBuild, gameVersion, rel } from '../qa/lib/cdp.mjs';
import { HARNESS, SCENARIOS } from './scenarios.mjs';
import { stats, lineMap, attribute, systems, compare, countBaseline, timeBaseline, summarize, readJSON, COUNT_BASELINE, TIME_BASELINE } from './report.mjs';

const A = args(), PORT = +(A.port || 9361), SRV = +(A.server || PORT + 100), BUILD = A.build || defaultBuild(), FRAMES = +(A.frames || 300);
const WARM = +(A.warm || 400);   // paced frames after settling, before the timed passes (see the stall note in scenarios.mjs)
const ONLY = A.only ? String(A.only).split(',') : null, PROFILE = !A['no-profile'];
const LIST = SCENARIOS.filter((s) => !ONLY || ONLY.includes(s.id));
if (!LIST.length) { console.error('bench: no scenario matches --only ' + A.only + ' (have ' + SCENARIOS.map((s) => s.id).join(', ') + ')'); process.exit(2); }
if (!fs.existsSync(path.join(REPO, BUILD))) { console.error(`bench: ${BUILD} not found: run npm run build first`); process.exit(2); }
const OUT = path.resolve(A.out || path.join(REPO, 'out', 'bench', new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- one heavy job per machine: the lock tools/verify.sh takes ------------------------------------------------------
const common = execFileSync('git', ['-C', REPO, 'rev-parse', '--git-common-dir'], { encoding: 'utf8' }).trim();
const LOCK = path.resolve(REPO, common, 'dinglecraft-verify.lock');
try { fs.mkdirSync(LOCK); } catch (e) {
  let pid = 0; try { pid = +fs.readFileSync(path.join(LOCK, 'pid'), 'utf8'); } catch (e2) {}
  let alive = false; try { if (pid) { process.kill(pid, 0); alive = true; } } catch (e3) {}
  if (alive) { console.error(`bench: another heavy job is running (pid ${pid}); one heavy job per machine`); process.exit(2); }
  fs.rmSync(LOCK, { recursive: true, force: true }); fs.mkdirSync(LOCK);
}
fs.writeFileSync(path.join(LOCK, 'pid'), String(process.pid));
const kids = [];
const cleanup = () => { for (const k of kids) { try { process.kill(k, 'SIGTERM'); } catch (e) {} } try { fs.rmSync(LOCK, { recursive: true, force: true }); } catch (e) {} };
process.on('exit', cleanup); for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { cleanup(); process.exit(130); });

// ---- the line map: built html line -> source file --------------------------------------------------------------------
const B = path.join(REPO, 'build'), S = path.join(REPO, 'src');
const order = fs.readFileSync(path.join(S, 'ORDER.txt'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
const parts = [{ name: 'head', text: fs.readFileSync(path.join(B, 'head.html'), 'utf8') }]
  .concat(order.map((f) => ({ name: f, text: fs.readFileSync(path.join(S, f), 'utf8') })))
  .concat([{ name: '(packed art)', area: 'art', text: fs.readFileSync(path.join(B, 'hrassets.js'), 'utf8') }]);
const three = fs.readFileSync(path.join(REPO, 'assets', 'vendor', 'three.r128.min.js'), 'utf8');
const RANGES = lineMap(parts, three);
{ // the map must cover the page the bench loads, or the build is stale
  const html = fs.readFileSync(path.join(REPO, BUILD), 'utf8'), head = parts[0].text.length + parts.slice(1).reduce((a, p) => a + p.text.length, 0);
  if (!html.startsWith(parts[0].text) || html.length < head) { console.error('bench: build/ does not match ' + BUILD + ': run npm run build first'); process.exit(2); }
}

if (A.launch) {
  const prof = path.resolve(A.profile || path.join(REPO, 'out', 'qa', 'chrome_' + PORT));
  kids.push(+execFileSync(path.join(REPO, 'tools', 'qa', 'chrome.sh'), [String(PORT), prof], { encoding: 'utf8' }).trim());
  const srv = spawn(process.execPath, [path.join(REPO, 'scripts', 'serve.mjs'), '--port', String(SRV)], { cwd: REPO, stdio: 'ignore' });
  kids.push(srv.pid);
  for (let i = 0; i < 50; i++) { try { if (await fetch(`http://127.0.0.1:${SRV}/`)) break; } catch (e) {} await sleep(100); }
}

fs.mkdirSync(OUT, { recursive: true });
const C = await connect(PORT);
const result = { version: gameVersion(), build: BUILD, date: new Date().toISOString(), frames: FRAMES, rd: null, webgl: null, scenarios: [] };
const loads = [];

for (const sc of LIST) {
  const t0 = Date.now(), url = `http://127.0.0.1:${SRV}/${BUILD}?bench=${Date.now()}`;
  process.stdout.write(`bench: ${sc.id} ... `);
  const row = { id: sc.id, title: sc.title, stable: sc.stable };
  try {
    await C.open(url);
    loads.push(Date.now() - t0);
    await C.ev(HARNESS);
    if (!result.webgl) result.webgl = await C.ev(`const g=renderer.getContext(),d=g.getExtension('WEBGL_debug_renderer_info');return (d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):'webgl')+'';`);
    const w0 = Date.now();
    await C.ev(`__bench.seed(1337);` + sc.setup);
    row.settleFrames = await C.ev(`return __bench.settle(900);`);
    row.worldMs = Date.now() - w0;
    result.rd = await C.ev(`return __vox.getRD();`);
    if (sc.during) await C.ev(sc.during);
    const frames = Math.min(FRAMES, sc.frames || FRAMES), warm = Math.min(WARM, sc.warm || WARM);
    row.frames = frames;
    row.warmStalls = await C.ev(`return __bench.warm(${warm});`);
    const m = await C.ev(`__bench.wrap();const r=__bench.measure(${frames});__bench.unwrap();return r;`);
    row.framesTimed = m.frameMsAll.length;
    // Renderer-bound: most frames are software-renderer stalls, so the frame time is the software rasterizer's, not the
    // game's. Its timings keep every frame and stay out of the time baseline; its counts stay good.
    row.rendererBound = m.stalls.length > m.frameMsAll.length / 2;
    const fm = row.rendererBound ? m.frameMsAll : m.frameMs;
    const tot = fm.reduce((a, b) => a + b, 0);
    row.frame = stats(fm);
    row.stalls = m.stalls;
    row.systems = systems(row.rendererBound ? m.sysMsAll : m.sysMs, fm.length, tot);
    row.chunk = m.chunk;
    row.swGpuMsPerFrame = m.swGpuMsPerFrame;
    row.counts = { drawCalls: m.drawCalls, triangles: m.triangles, chunks: m.chunks, entities: m.entities, geometries: m.geometries, textures: m.textures, heapMB: m.heapMB, missing: m.missing };
    row.pack = { tp: m.tp, q: m.q };
    if (PROFILE) {
      await C.send('Profiler.enable'); await C.send('Profiler.setSamplingInterval', { interval: 200 });
      await C.send('Profiler.start');
      row.framesProfiled = await C.ev(`return __bench.paced(${frames});`);
      const p = await C.send('Profiler.stop'); await C.send('Profiler.disable');
      row.profile = attribute(p.result.profile, RANGES, url);
    }
    const errs = C.logs.filter((l) => /^(error|exception)/.test(l));
    if (errs.length) row.consoleErrors = errs.slice(0, 5);
    C.logs.length = 0;
    console.log(`${row.framesTimed}/${frames} frames, frame med ${row.frame.med} ms, p95 ${row.frame.p95}, ${row.counts.drawCalls} draw calls (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  } catch (e) {
    row.error = String(e.message || e).slice(0, 400);
    console.log('error: ' + row.error.slice(0, 200));
  }
  result.scenarios.push(row);
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(result, null, 1));   // kept after each scenario: a stopped run keeps what it measured
}
await C.restoreOG();
C.close();
result.load = stats(loads);

fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(result, null, 1));
const cur = Object.fromEntries(result.scenarios.filter((s) => !s.error).map((s) => [s.id, s]));
if (A['bless-counts']) fs.writeFileSync(COUNT_BASELINE, JSON.stringify({ _doc: 'Counts of the stable bench scenarios (tools/bench/report.mjs): the same on any machine. Rewritten by bench.mjs --bless-counts.', version: result.version, scenarios: countBaseline(result) }, null, 1) + '\n');
if (A['save-baseline']) { fs.mkdirSync(path.dirname(TIME_BASELINE), { recursive: true }); fs.writeFileSync(TIME_BASELINE, JSON.stringify(timeBaseline(result), null, 1)); }
const flags = compare(cur, readJSON(COUNT_BASELINE, {}).scenarios, readJSON(TIME_BASELINE, null));
const md = summarize(result, flags);
fs.writeFileSync(path.join(OUT, 'summary.md'), md);
console.log('\n' + md);
console.log(`bench: result.json and summary.md in ${rel(OUT)}`);
process.exit(result.scenarios.some((s) => s.error) ? 1 : 0);
