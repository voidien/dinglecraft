// r_bench: the CPU bench's arithmetic and its scenario list, without a browser (tools/bench/). Stats, the map from a
// line of the built html to its source file, the profile roll-up (idle and the bench's own GPU drain left out, native
// WebGL kept apart from the game's JavaScript), the systems table, the baseline comparison, the committed count baseline;
// and the memory soak (soak.mjs): the collections it finds in src/, the leak rule, its summary and its page code.
// node tests/repo/r_bench.js
// Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const vm = require('vm');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }
const near = (a, b) => Math.abs(a - b) < 1e-6;

(async () => {
  const R = await import(pathToFileURL(path.join(P.TOOLS, 'bench', 'report.mjs')).href);
  const S = await import(pathToFileURL(path.join(P.TOOLS, 'bench', 'scenarios.mjs')).href);

  // ---- stats --------------------------------------------------------------------------------------------------------------
  const st = R.stats([5, 1, 3, 2, 4]);
  ok('stats: median, p95, max and mean of a small list', st.n === 5 && st.med === 3 && st.p95 === 5 && st.max === 5 && st.mean === 3);
  ok('stats of nothing is null', R.stats([]) === null && R.stats(null) === null);

  // ---- the line map ----------------------------------------------------------------------------------------------------------
  const three = 'THREE=1;\nTHREE.x=2;\n';
  const parts = [{ name: 'head', text: '<html>\n<script>\n' + three + '</script>\n<script>\n' },
    { name: 'core/a.js', text: 'function a(){\n}\n' }, { name: 'world/b.js', text: 'function b(){\n  x();\n}\n' },
    { name: '(packed art)', area: 'art', text: 'ART=1;\n' }];
  const M = R.lineMap(parts, three);
  const at = (l) => { const r = R.locate(M, l); return r ? r.file : null; };
  ok('head lines before three.js are the html head', at(0) === '(html head)' && at(1) === '(html head)');
  ok('three.js lines are three.js', at(2) === 'three.js r128' && at(3) === 'three.js r128');
  ok('the first source file starts right after the head', at(6) === 'core/a.js' && at(7) === 'core/a.js');
  ok('the next file follows on the next line', at(8) === 'world/b.js' && at(10) === 'world/b.js');
  ok('the packed art comes after the sources', at(11) === '(packed art)' && R.locate(M, 11).area === 'art');
  ok("a source file's area is its folder", R.locate(M, 8).area === 'world' && R.locate(M, 6).area === 'core');
  ok('a line past the end maps to nothing', at(99) === null);

  // ---- the profile roll-up ---------------------------------------------------------------------------------------------------
  const URL = 'http://127.0.0.1:1/dist/x.html?bench=1';
  const node = (id, functionName, url, lineNumber) => ({ id, callFrame: { functionName, url, lineNumber, columnNumber: 0 } });
  const prof = { nodes: [node(1, '(root)', '', -1), node(2, '(idle)', '', -1), node(3, 'finish', '', -1), node(4, 'uniformMatrix4fv', '', -1),
    node(5, 'b', URL.replace('bench=1', 'bench=2'), 9), node(6, 'At', URL, 2), node(7, '(garbage collector)', '', -1)],
    samples: [2, 3, 4, 5, 5, 6, 7], timeDeltas: [9000, 5000, 4000, 2000, 2000, 1000, 1000] };
  const A = R.attribute(prof, M, URL);
  const area = (k) => (A.byArea.find((r) => r.area === k) || {}).ms;
  ok('idle is not the game', !A.byArea.some((r) => r.area === 'idle') && near(A.totalMs, 10));
  ok("the bench's own GPU drain (finish) is counted apart", near(A.drainMs, 5));
  ok('native WebGL calls are their own area', near(area('webgl calls'), 4));
  ok('a function in a source file lands in its area, whatever the query string', near(area('world'), 4) && near(area('three.js'), 1));
  ok('the garbage collector is the engine', near(area('engine'), 1));
  const fb = A.byFn.find((r) => r.fn === 'b');
  ok('a function row names its file, line in that file, and area', fb && fb.file === 'world/b.js' && fb.line === 2 && fb.area === 'world');
  ok('the share of JS leaves out WebGL and the engine', near(A.jsMs, 5) && fb.pctJs === 80 && A.byFn.find((r) => r.fn === 'uniformMatrix4fv').pctJs === null);
  ok('rows are ranked by time', A.byArea[0].ms >= A.byArea[A.byArea.length - 1].ms);

  // ---- systems -------------------------------------------------------------------------------------------------------------------
  const sy = R.systems({ updateChunks: 60, 'renderer.render': 30 }, 10, 100);
  ok('systems: ms per frame, largest first, and the rest of the frame', sy[0].name === 'updateChunks' && near(sy[0].msPerFrame, 6) && near(sy[0].pct, 60)
    && sy[sy.length - 1].name === '(the rest of frame)' && near(sy[sy.length - 1].msPerFrame, 1));

  // ---- comparing with the baselines ----------------------------------------------------------------------------------------------
  const cur = { idle: { stable: true, counts: { drawCalls: 103, triangles: 1000, chunks: 289, geometries: 10, textures: 5 }, frame: { med: 1.2 } },
    walk: { stable: false, counts: { drawCalls: 500 }, frame: { med: 20 } } };
  const flags = R.compare(cur, { idle: { drawCalls: 100, triangles: 1010, chunks: 289, geometries: 10, textures: 5 }, walk: { drawCalls: 100 } }, { idle: { frameMed: 1.0 }, walk: { frameMed: 19 } });
  ok('a stable count past 2% is flagged; one within 2% is not', flags.some((f) => f.scenario === 'idle' && f.what === 'drawCalls') && !flags.some((f) => f.what === 'triangles'));
  ok('counts of an unstable scenario are not compared', !flags.some((f) => f.scenario === 'walk' && f.what === 'drawCalls'));
  ok('a frame median past 15% is flagged; one within is not', flags.some((f) => f.scenario === 'idle' && /frame/.test(f.what)) && !flags.some((f) => f.scenario === 'walk' && /frame/.test(f.what)));
  ok('no baseline, no flags', R.compare(cur, null, null).length === 0);
  const res = { scenarios: [{ id: 'idle', stable: true, counts: cur.idle.counts, frame: { med: 1, p95: 2 } }, { id: 'walk', stable: false, counts: {}, frame: { med: 2, p95: 3 } }, { id: 'bad', stable: true, error: 'x' }] };
  ok('the count baseline keeps stable scenarios that ran, and only the counts', JSON.stringify(Object.keys(R.countBaseline(res))) === '["idle"]' && Object.keys(R.countBaseline(res).idle).join() === R.COUNT_KEYS.join());
  ok('the time baseline keeps every scenario that ran', JSON.stringify(Object.keys(R.timeBaseline(res))) === '["idle","walk"]');
  // renderer-bound: the frame time is the software rasterizer's, so it is never compared or saved; the counts still are
  const rb = { hr: { stable: true, rendererBound: true, counts: { drawCalls: 150 }, frame: { med: 400 } } };
  const rbFlags = R.compare(rb, { hr: { drawCalls: 100 } }, { hr: { frameMed: 10 } });
  ok('a renderer-bound frame median is not compared; its counts are', !rbFlags.some((x) => /frame/.test(x.what)) && rbFlags.some((x) => x.what === 'drawCalls'));
  const rbRes = { scenarios: [{ id: 'hr', stable: true, rendererBound: true, counts: { drawCalls: 1 }, frame: { med: 400, p95: 500 } }] };
  ok('a renderer-bound scenario stays out of the time baseline but in the count baseline', !('hr' in R.timeBaseline(rbRes)) && 'hr' in R.countBaseline(rbRes));
  ok('the summary marks a renderer-bound scenario', /hr \(renderer-bound\)/.test(R.summarize({ version: 'x', date: '2026-01-01T00:00', frames: 1, rd: 8, webgl: 'w', scenarios: [Object.assign({ title: 't', systems: [] }, rbRes.scenarios[0])] }, [])));

  // ---- the scenarios -------------------------------------------------------------------------------------------------------------
  const ids = S.SCENARIOS.map((s) => s.id);
  ok('scenario ids are unique', new Set(ids).size === ids.length && ids.length >= 5);
  ok('every scenario has a title, a stable flag and a setup', S.SCENARIOS.every((s) => s.title && typeof s.stable === 'boolean' && typeof s.setup === 'string'));
  // compiled only (vm.Script never runs it): the page code must at least parse
  let parsed = true; try { new vm.Script(S.HARNESS); for (const s of S.SCENARIOS) new vm.Script('(async()=>{' + s.setup + (s.during || '') + '})'); } catch (e) { parsed = false; }
  ok('the harness and every setup parse as JavaScript', parsed);
  ok('the harness paces frames with gl.finish() and leaves software-renderer stalls out', /finish\(\)/.test(S.HARNESS) && /stalls\.push/.test(S.HARNESS));
  ok('every Hyperreal tier has a scenario', [0, 1, 2, 3].every((q) => S.SCENARIOS.some((s) => new RegExp('setQuality\\(' + q + '\\)').test(s.setup))));

  // ---- the committed count baseline and the wiring ---------------------------------------------------------------------------------
  let base = {}; try { base = JSON.parse(fs.readFileSync(path.join(P.TOOLS, 'bench', 'baseline.json'), 'utf8')); } catch (e) {}
  const stableIds = S.SCENARIOS.filter((s) => s.stable).map((s) => s.id);
  ok('baseline.json covers exactly the stable scenarios', JSON.stringify(Object.keys(base.scenarios || {}).sort()) === JSON.stringify([...stableIds].sort()));
  ok('every baseline row holds the count keys as numbers', Object.values(base.scenarios || {}).every((r) => R.COUNT_KEYS.every((k) => typeof r[k] === 'number')));
  const pkg = JSON.parse(fs.readFileSync(path.join(P.REPO, 'package.json'), 'utf8'));
  ok('npm run bench runs the bench', (pkg.scripts || {}).bench === 'node tools/bench/bench.mjs');
  const drv = fs.readFileSync(path.join(P.TOOLS, 'bench', 'bench.mjs'), 'utf8');
  const hv = fs.readFileSync(path.join(P.TOOLS, 'bench', 'heavy.mjs'), 'utf8');
  // ---- --headed: the owner's GPU run, in a window ----------------------------------------------------------------------------
  const { spawnSync } = require('child_process');
  const bench = (...a) => spawnSync(process.execPath, [path.join(P.TOOLS, 'bench', 'bench.mjs'), ...a], { encoding: 'utf8', timeout: 30000 });
  let hb = bench('--headed');
  ok('--headed without --launch: exit 2, says why, before the lock or a browser', hb.status === 2 && /--headed needs --launch/.test(hb.stderr));
  hb = bench('--headed', '--launch', '--bless-counts');
  ok('--headed refuses --bless-counts (exit 2)', hb.status === 2 && /refuses --bless-counts/.test(hb.stderr));
  ok('a headed run has its own time baseline beside the usual one', R.timeBaselineFile(false) === R.TIME_BASELINE &&
    R.timeBaselineFile(true) === path.join(path.dirname(R.TIME_BASELINE), 'baseline.gpu.local.json'));
  const hres = (mode) => ({ version: 'x', date: '2026-01-01T00:00', mode, frames: 1, rd: 8, webgl: 'w', scenarios: [{ id: 'idle', title: 't', stable: true, counts: {}, frame: { med: 1, p95: 2 }, systems: [], swGpuMsPerFrame: 3.5 }] });
  const hmd = R.summarize(hres('headed-gpu'), []), smd0 = R.summarize(hres('headless'), []);
  ok('the summary of a headed run says so and gives the GPU wait per frame', /Headed, on the GPU/.test(hmd) && !/CPU time only/.test(hmd) && /GPU wait per frame \(gl\.finish\): 3\.5 ms/.test(hmd));
  ok('a headless summary is as before: CPU time only, no GPU wait line', /CPU time only/.test(smd0) && !/GPU wait/.test(smd0));
  ok('--headed launches with DC_GL=gpu DC_HEADED=1, records its mode and uses its own baseline to save and compare',
    /HEADED \? \{ DC_GL: 'gpu', DC_HEADED: '1' \}/.test(drv) && /mode: HEADED \? 'headed-gpu'/.test(drv) && /TBASE = timeBaselineFile\(HEADED\)/.test(drv) &&
    !/TIME_BASELINE/.test(drv) && /readJSON\(TBASE, null\)/.test(drv));
  ok('heavy.mjs hands launch() env to chrome.sh', /launch\(port, server, profile, env\)/.test(hv) && /env: Object\.assign\(\{\}, process\.env, env \|\| \{\}\)/.test(hv));
  ok('the bench drives the muted QA client and takes the heavy-job lock', /from '\.\.\/qa\/lib\/cdp\.mjs'/.test(drv) && /heavy\('bench'\)/.test(drv) && /dinglecraft-verify\.lock/.test(hv) && /restoreOG\(\)/.test(drv));

  // ---- the soak -------------------------------------------------------------------------------------------------------------------
  const cols = R.collections([{ name: 'core/a.js', text: 'const A=new Map(),B=new Set([1]);\nlet C=[];\n  const D=new Map();\nconst E=new Foo();\nvar F=[1];\nfunction g(){const H=new Map();}' },
    { name: 'world/b.js', text: 'const A=new Set();\nconst I=1,J=new Set();' }]);
  const cn = (n) => cols.find((c) => c.name === n);
  ok('collections: every top-level Map, Set and empty array, later names in a declaration too', ['A', 'B', 'C', 'J'].every((n) => cn(n)) && cn('B').kind === 'Set' && cn('C').kind === 'Array');
  ok('collections: not indented, not other classes, not filled arrays, the first file wins', !cn('D') && !cn('E') && !cn('F') && !cn('H') && cn('A').file === 'core/a.js' && cn('A').kind === 'Map');
  ok('growth: a value rising every round after the warm-up is a leak', R.growth([10, 50, 60, 70, 80, 90]).leak === true);
  ok('growth: a cache that fills during the warm-up and stays is not', R.growth([10, 500, 500, 501, 500, 500]).leak === false);
  ok('growth: one jump is not, it must rise in three steps of four', R.growth([10, 10, 10, 10, 10, 50]).leak === false && R.growth([10, 10, 10, 20, 30, 50]).leak === true);
  ok('growth: up and down is not', R.growth([5, 9, 20, 25, 18, 26, 19]).leak === false);
  ok('growth: a rise below minAbs is not', R.growth([1, 2, 3, 4, 5], { minAbs: 3 }).leak === false && R.growth([1, 2, 3, 4, 6], { minAbs: 3 }).leak === true);
  ok('growth: too few rounds after the warm-up says nothing', R.growth([1, 2, 3, 4]).leak === false);
  const rounds = [0, 1, 2, 3, 4, 5].map((i) => ({ round: i, seconds: 1, metrics: { heapMB: 40 + i * 0.3, geometries: 700 + i * 90, chunks: 361 } }));
  const fl = R.soakFlags(rounds);
  ok('soakFlags: geometries rising 90 a round are flagged; 0.3 MB of heap a round and a steady count are not',
    fl.length === 1 && fl[0].key === 'geometries' && fl[0].perRound === 90);
  const smd = R.soakSummary({ version: 'x', date: '2026-01-01T00:00', webgl: 'w', round: 'r', rounds, errors: ['round 1: hr: boom'] });
  ok('the soak summary lists the leaks, every round and the phase errors', /\| geometries \| 700 \| 1150 \|/.test(smd) && /\| 5 \| 41\.5 \|/.test(smd) && /round 1: hr: boom/.test(smd));
  let sp = true; try { new vm.Script(S.SOAK); } catch (e) { sp = false; }
  ok('the soak page code parses', sp);
  ok('the soak round runs every phase, and Hyperreal goes back to OG inside it', ['fly', 'nether', 'aether', 'purgatory', 'hr', 'mobs', 'save'].every((p) => S.SOAK.includes("phase('" + p + "'")) &&
    /setPack\('hr'\)[^]*setPack\('og'\)/.test(S.SOAK));
  const sk = fs.readFileSync(path.join(P.TOOLS, 'bench', 'soak.mjs'), 'utf8');
  ok('npm run soak runs the soak', (pkg.scripts || {}).soak === 'node tools/bench/soak.mjs');
  ok('the soak is muted, takes the heavy-job lock, caps its rounds and writes under out/', /from '\.\.\/qa\/lib\/cdp\.mjs'/.test(sk) && /heavy\('soak'\)/.test(sk) &&
    /restoreOG\(\)/.test(sk) && /Math\.min\(40,/.test(sk) && /'out', 'bench'/.test(sk) && /HeapProfiler\.collectGarbage/.test(sk));

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
