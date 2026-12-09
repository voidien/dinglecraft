#!/usr/bin/env node
// report.mjs: turns a tools/bench/bench.mjs run into a ranked summary, and compares it with the baselines.
//
//   node tools/bench/report.mjs out/bench/<run>/result.json     prints the summary and writes summary.md beside the result
//
// The pure parts are exported for tests/repo/r_bench.js: stats, the html line map, the profile roll-up, the comparison.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '..', '..');
export const COUNT_KEYS = ['drawCalls', 'triangles', 'chunks', 'geometries', 'textures'];
export const COUNT_TOL = 0.02;   // a stable scene's counts may move 2% before the comparison flags them
export const TIME_TOL = 0.15;    // the frame median may move 15% on this machine before it is flagged

export function stats(a) {
  if (!a || !a.length) return null;
  const s = [...a].sort((x, y) => x - y), at = (p) => s[Math.min(s.length - 1, Math.floor(s.length * p))];
  const r = (x) => +x.toFixed(3);
  return { n: s.length, med: r(at(0.5)), p95: r(at(0.95)), max: r(s[s.length - 1]), mean: r(s.reduce((x, y) => x + y, 0) / s.length) };
}

const lines = (t) => { let n = 0; for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) === 10) n++; return n; };

// Where each source file sits in the built html, by 0-based line: the build is plain concatenation (docs/BUILD.md):
// build/head.html, then every src file in src/ORDER.txt order, then the packed art, then html/tail.html.
// parts: [{name, text}] in document order; three: the vendored three.js text, found inside the head.
export function lineMap(parts, three) {
  const ranges = [];
  let at = 0;
  for (const p of parts) {
    const n = lines(p.text);
    if (p.name === 'head' && three) {
      const i = p.text.indexOf(three.slice(0, 200));
      if (i >= 0) {
        const s = lines(p.text.slice(0, i)), e = s + lines(three) + (three.endsWith('\n') ? 0 : 1), end = at + n + (p.text.endsWith('\n') ? 0 : 1);
        ranges.push({ file: '(html head)', area: 'html', from: at, to: at + s });
        ranges.push({ file: 'three.js r128', area: 'three.js', from: at + s, to: at + e });
        if (at + e < end) ranges.push({ file: '(html head)', area: 'html', from: at + e, to: end });
        at += n; continue;
      }
    }
    const area = p.area || (p.name.includes('/') ? p.name.split('/')[0] : p.name);
    ranges.push({ file: p.name, area, from: at, to: at + n + (p.text.endsWith('\n') ? 0 : 1) });
    at += n;
  }
  return ranges;
}

export function locate(ranges, line) {
  let lo = 0, hi = ranges.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1, r = ranges[m]; if (line < r.from) hi = m - 1; else if (line >= r.to) lo = m + 1; else return r; }
  return null;
}

export const GL_CALL = /^(uniform|vertexAttrib|draw|bind|buffer|tex|clear|enable|disable|blend|depth|use|getUniform|getAttrib|getParameter|getError|viewport|scissor|color|stencil|cull|frontFace|lineWidth|polygonOffset|pixelStorei|readPixels|framebuffer|renderbuffer|invalidate|generateMipmap|compressed|copyTex|flush|createBuffer|createTexture|deleteBuffer|deleteTexture|activeTexture|attachShader|compileShader|linkProgram|shaderSource)/;

// A CDP Profiler profile -> self time by area, by file and by function. Time comes from the samples and their deltas.
export function attribute(profile, ranges, docUrl) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  const s = profile.samples || [], d = profile.timeDeltas || [];
  for (let i = 0; i < s.length; i++) self.set(s[i], (self.get(s[i]) || 0) + Math.max(0, d[i] || 0) / 1000);
  const area = new Map(), file = new Map(), fn = new Map();
  let total = 0, gpu = 0;
  const add = (m, k, v, extra) => { const o = m.get(k) || Object.assign({ ms: 0 }, extra || {}); o.ms += v; m.set(k, o); };
  for (const [id, ms] of self) {
    const n = byId.get(id); if (!n || !ms) continue;
    const cf = n.callFrame, name = cf.functionName || '(anonymous)';
    let a, f, line = null;
    if (name === '(idle)') continue;                       // the page waiting: not the game's cost
    if (!cf.url && name === 'finish') { gpu += ms; continue; } // the bench draining the software renderer between frames
    if (!cf.url && GL_CALL.test(name)) { a = 'webgl calls'; f = '(WebGL API, native)'; }
    else if (!cf.url) { a = 'engine'; f = /^\(/.test(name) ? name : '(native code)'; } // (garbage collector), (program)
    else if (docUrl && cf.url.split('?')[0] !== docUrl.split('?')[0]) { a = 'other'; f = cf.url.split('/').pop(); }
    else { const r = locate(ranges, cf.lineNumber); a = r ? r.area : 'unknown'; f = r ? r.file : 'unknown'; line = r ? cf.lineNumber - r.from + 1 : null; }
    total += ms;
    add(area, a, ms); add(file, f, ms, { area: a });
    add(fn, name + ' ' + f + (line ? ':' + line : ''), ms, { fn: name, file: f, line, area: a });
  }
  // pctJs: the share of the game's own JavaScript (three.js included), leaving out native WebGL calls and the engine
  // (garbage collector, compiler): under software WebGL those mostly measure the renderer, not the game.
  const NOT_JS = new Set(['webgl calls', 'engine']);
  let js = 0; for (const [k, v] of area) if (!NOT_JS.has(k)) js += v.ms;
  const rank = (m, keyName, top) => [...m.entries()].map(([k, v]) => Object.assign({ [keyName]: k }, v, { ms: +v.ms.toFixed(2), pct: total ? +(100 * v.ms / total).toFixed(1) : 0,
      pctJs: js && !NOT_JS.has(v.area || k) ? +(100 * v.ms / js).toFixed(1) : null }))
    .sort((x, y) => y.ms - x.ms).slice(0, top);
  return { totalMs: +total.toFixed(2), jsMs: +js.toFixed(2), drainMs: +gpu.toFixed(2), byArea: rank(area, 'area', 50), byFile: rank(file, 'file', 30), byFn: rank(fn, 'key', 40).map(({ key, ...v }) => v) };
}

// Systems: ms per frame for each of the frame loop's direct callees, largest first, plus what the wrapped calls leave over.
export function systems(sysMs, frames, frameMsTotal) {
  const rows = Object.entries(sysMs || {}).map(([name, ms]) => ({ name, msPerFrame: +(ms / frames).toFixed(3) })).sort((a, b) => b.msPerFrame - a.msPerFrame);
  const sum = rows.reduce((a, r) => a + r.msPerFrame, 0), all = frameMsTotal / frames;
  for (const r of rows) r.pct = all ? +(100 * r.msPerFrame / all).toFixed(1) : 0;
  rows.push({ name: '(the rest of frame)', msPerFrame: +Math.max(0, all - sum).toFixed(3), pct: all ? +(100 * Math.max(0, all - sum) / all).toFixed(1) : 0 });
  return rows;
}

// cur, base: {scenarioId: {...}}. Counts compare for stable scenarios against the committed baseline; the frame median
// against this machine's local baseline. Returns flagged rows only.
export function compare(cur, countBase, timeBase) {
  const out = [];
  for (const [id, sc] of Object.entries(cur)) {
    const cb = countBase && countBase[id];
    if (sc.stable && cb) for (const k of COUNT_KEYS) {
      const a = cb[k], b = sc.counts && sc.counts[k];
      if (a == null || b == null) continue;
      const rel = a === 0 ? (b === 0 ? 0 : 1) : (b - a) / a;
      if (Math.abs(rel) > COUNT_TOL) out.push({ scenario: id, what: k, base: a, now: b, change: +(100 * rel).toFixed(1) });
    }
    const tb = timeBase && timeBase[id];
    if (tb && tb.frameMed && !sc.rendererBound && sc.frame && sc.frame.med != null) {
      const rel = (sc.frame.med - tb.frameMed) / tb.frameMed;
      if (Math.abs(rel) > TIME_TOL) out.push({ scenario: id, what: 'frame ms (median)', base: tb.frameMed, now: sc.frame.med, change: +(100 * rel).toFixed(1) });
    }
  }
  return out;
}

export function countBaseline(result) {
  const o = {};
  for (const sc of result.scenarios) if (sc.stable && !sc.error) o[sc.id] = Object.fromEntries(COUNT_KEYS.map((k) => [k, sc.counts[k]]));
  return o;
}

export function timeBaseline(result) {
  const o = {};
  for (const sc of result.scenarios) if (!sc.error && !sc.rendererBound) o[sc.id] = { frameMed: sc.frame.med, frameP95: sc.frame.p95 };
  return o;
}

export function summarize(result, flags) {
  const L = [];
  const f = (x) => (x == null ? '-' : String(x));
  L.push(`# Bench ${result.version}, ${result.date.slice(0, 16).replace('T', ' ')} UTC`);
  L.push('');
  const gpu = result.mode === 'headed-gpu';
  L.push(`Up to ${result.frames} frames per pass (Hyperreal fewer; every pass stops after 60 s of wall time), render distance ${result.rd}, ${result.webgl}. ` +
    (gpu ? 'Headed, on the GPU (this machine): frame times are the CPU work with the real driver; the GPU wait per frame is the GPU\'s share. Compared with the GPU baseline only.' : 'CPU time only (this machine).'));
  L.push('');
  L.push('| scenario | frame ms med | p95 | max | draw calls | triangles | chunks | heap MB |');
  L.push('|---|---|---|---|---|---|---|---|');
  for (const sc of result.scenarios) {
    if (sc.error) { L.push(`| ${sc.id} | error: ${sc.error.slice(0, 80)} | | | | | | |`); continue; }
    L.push(`| ${sc.id}${sc.rendererBound ? ' (renderer-bound)' : ''} | ${f(sc.frame.med)} | ${f(sc.frame.p95)} | ${f(sc.frame.max)} | ${f(sc.counts.drawCalls)} | ${f(sc.counts.triangles)} | ${f(sc.counts.chunks)} | ${f(sc.counts.heapMB)} |`);
  }
  if (result.scenarios.some((sc) => sc.rendererBound)) { L.push(''); L.push('Renderer-bound: most frames are software-renderer stalls, so the frame times are the software rasterizer at work, not the game. They are kept whole, left out of the time baseline, and say nothing about a GPU. Counts and the systems outside the renderer still hold.'); }
  if (result.load) { L.push(''); L.push(`Page load to ready: median ${result.load.med} ms over ${result.load.n} loads.`); }
  for (const sc of result.scenarios) {
    if (sc.error) continue;
    L.push(''); L.push(`## ${sc.id}: ${sc.title}`); L.push('');
    if (sc.framesTimed != null) L.push(`Frames: ${sc.framesTimed} timed, ${sc.framesProfiled != null ? sc.framesProfiled : '-'} profiled, of ${sc.frames}; settled in ${sc.settleFrames} frames.`);
    if ((sc.stalls && sc.stalls.length) || (sc.warmStalls && sc.warmStalls.length)) L.push(`Software-renderer stalls (${sc.rendererBound ? 'kept: renderer-bound' : 'left out'}): ${(sc.warmStalls || []).length} in warm-up, ${(sc.stalls || []).length} in the timed pass${sc.stalls && sc.stalls.length ? ' (' + sc.stalls.map((s) => s[1] + ' ms').join(', ') + ')' : ''}.`);
    if (gpu && sc.swGpuMsPerFrame != null) L.push(`GPU wait per frame (gl.finish): ${sc.swGpuMsPerFrame} ms.`);
    L.push('Systems (ms per frame): ' + sc.systems.slice(0, 8).map((r) => `${r.name} ${r.msPerFrame} (${r.pct}%)`).join(', '));
    if (sc.chunk && Object.keys(sc.chunk).length) L.push('Chunk work per call (ms): ' + Object.entries(sc.chunk).map(([k, v]) => `${k} n=${v.n} med ${v.med} p95 ${v.p95}`).join(', '));
    if (sc.profile) {
      L.push('Profile by area (share of all CPU): ' + sc.profile.byArea.slice(0, 8).map((r) => `${r.area} ${r.pct}%`).join(', '));
      const jsOnly = (rows) => rows.filter((r) => r.pctJs != null);
      L.push('Game code by file (share of JS): ' + jsOnly(sc.profile.byFile).slice(0, 8).map((r) => `${r.file} ${r.pctJs}%`).join(', '));
      L.push('Game code by function (share of JS): ' + jsOnly(sc.profile.byFn).slice(0, 8).map((r) => `${r.fn} (${r.file}${r.line ? ':' + r.line : ''}) ${r.pctJs}%`).join(', '));
    }
  }
  L.push(''); L.push('## Against the baselines'); L.push('');
  if (!flags.length) L.push('Nothing moved past the tolerances (counts 2%, frame median 15%).');
  for (const r of flags) L.push(`- ${r.scenario}: ${r.what} ${r.base} -> ${r.now} (${r.change > 0 ? '+' : ''}${r.change}%)`);
  return L.join('\n') + '\n';
}

export function readJSON(file, dflt) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return dflt; } }
export const COUNT_BASELINE = path.join(REPO, 'tools', 'bench', 'baseline.json');
export const TIME_BASELINE = path.join(REPO, 'out', 'bench', 'baseline.local.json');
/* The frame-median baseline for a mode: a headed GPU run (bench.mjs --headed) is never compared with a headless one. */
export const timeBaselineFile = (headed) => (headed ? TIME_BASELINE.replace(/\.local\.json$/, '.gpu.local.json') : TIME_BASELINE);

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = process.argv[2];
  if (!file) { console.error('usage: node tools/bench/report.mjs out/bench/<run>/result.json'); process.exit(2); }
  const result = readJSON(file, null);
  if (!result) { console.error('report: cannot read ' + file); process.exit(2); }
  const cur = Object.fromEntries(result.scenarios.filter((s) => !s.error).map((s) => [s.id, s]));
  const flags = compare(cur, readJSON(COUNT_BASELINE, {}).scenarios, readJSON(timeBaselineFile(result.mode === 'headed-gpu'), null));
  const md = summarize(result, flags);
  fs.writeFileSync(path.join(path.dirname(file), 'summary.md'), md);
  process.stdout.write(md);
}

// ---- the soak (tools/bench/soak.mjs) --------------------------------------------------------------------------------------

/* Every collection the game keeps at the top level of its one script: `const|let|var NAME = new Map(...)`, `new Set(...)` or
   `[]`, including later names in the same declaration. files: [{name, text}] in ORDER.txt order. Returns [{name, kind, file}]. */
export function collections(files) {
  const out = new Map();
  for (const f of files) for (const line of f.text.split('\n')) {
    if (!/^(const|let|var) /.test(line)) continue;
    const re = /(?:^(?:const|let|var) |,\s*)([A-Za-z_$][\w$]*)\s*=\s*(new (Map|Set)\(|\[\])/g; let m;
    while ((m = re.exec(line))) if (!out.has(m[1])) out.set(m[1], { name: m[1], kind: m[3] || 'Array', file: f.name });
  }
  return [...out.values()];
}

/* A probable leak: after the warm-up rounds, the value rose in at least three steps of four and by at least minAbs overall.
   A cache that fills once and stays, or a count that goes up and down with what is near, is not flagged. */
export function growth(series, o) {
  o = o || {}; const skip = o.skip == null ? 2 : o.skip, minAbs = o.minAbs == null ? 3 : o.minAbs;
  const s = (series || []).slice(skip).filter((v) => typeof v === 'number' && isFinite(v));
  if (s.length < 3) return { leak: false, rise: 0, ups: 0, steps: Math.max(0, s.length - 1) };
  let ups = 0; for (let i = 1; i < s.length; i++) if (s[i] > s[i - 1]) ups++;
  const steps = s.length - 1, rise = +(s[s.length - 1] - s[0]).toFixed(3);
  return { leak: ups >= Math.ceil(steps * 0.75) && rise >= minAbs, rise, ups, steps, perRound: +(rise / steps).toFixed(3) };
}

export const SOAK_KEYS = ['heapMB', 'geometries', 'textures', 'programs', 'sceneNodes', 'entities', 'chunks', 'domNodes'];

/* rounds: [{round, metrics: {key: number}}]. Every metric gets growth(); heap in MB needs 2 MB, counts 3. */
export function soakFlags(rounds) {
  const keys = new Set(); for (const r of rounds) for (const k in r.metrics) keys.add(k);
  const flags = [];
  for (const k of [...keys].sort()) {
    const s = rounds.map((r) => r.metrics[k]), g = growth(s, { minAbs: k === 'heapMB' ? 2 : 3 });
    if (g.leak) flags.push(Object.assign({ key: k, first: s[0], last: s[s.length - 1] }, g));
  }
  return flags.sort((a, b) => (b.key === 'heapMB') - (a.key === 'heapMB') || b.rise - a.rise);
}

export function soakSummary(res) {
  const L = [`# Soak ${res.version}, ${res.date.slice(0, 16).replace('T', ' ')} UTC`, '',
    `${res.rounds.length} rounds on one page (${res.round}), a garbage collection forced before each reading. ` +
    `Software WebGL (${res.webgl}); counts are the same on any machine, the heap is this browser's.`, ''];
  const flags = soakFlags(res.rounds);
  L.push('## Probable leaks', '');
  if (!flags.length) L.push('Nothing grew round after round past the warm-up (rounds 0 and 1).');
  else {
    L.push('| what | round 0 | last | rise after warm-up | per round | rounds rising |', '|---|---|---|---|---|---|');
    for (const f of flags) L.push(`| ${f.key} | ${f.first} | ${f.last} | ${f.rise} | ${f.perRound} | ${f.ups} of ${f.steps} |`);
  }
  L.push('', '## Every round', '', '| round | ' + SOAK_KEYS.join(' | ') + ' | seconds |', '|' + '---|'.repeat(SOAK_KEYS.length + 2));
  for (const r of res.rounds) L.push(`| ${r.round} | ` + SOAK_KEYS.map((k) => r.metrics[k] == null ? '-' : r.metrics[k]).join(' | ') + ` | ${r.seconds} |`);
  if (res.errors && res.errors.length) L.push('', '## Errors', '', ...res.errors.map((e) => '- ' + e));
  return L.join('\n') + '\n';
}
