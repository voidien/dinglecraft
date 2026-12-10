#!/usr/bin/env node
/* bench32.mjs: the 32-ship target in toy worlds, on worldStep with its defaults (the numbers of SHIP_PHYSICS.md 11.1).
   Three scenarios: a pile (32 3-cubes dropped into a 10-wide pit, seeds 3 and 42, as in r_spike's solve-order check),
   flight (32 4-cubes at 30 blocks/s with spin, no gravity, no contacts) and collisions (16 head-on pairs of 4-cubes
   closing at 20 blocks/s). Prints the mean, p99 and max ms a frame, and the frame the pile is all asleep. No game boot.
     node tools/spike/bench32.mjs [--json] [--runs N] [--base <dir>]
   --runs: repeats of each scenario (3 by default); the table gives the range over the runs.
   --base: another checkout's root (a git worktree of origin/main, say): its tools/spike modules run the same scenarios
   in the same process, interleaved run by run, for before and after numbers on one machine state.
   Writes nothing. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const has = f => process.argv.includes(f);
const arg = f => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : undefined; };
const JSON_OUT = has('--json'), RUNS = Math.max(1, +(arg('--runs') ?? 3) | 0), BASE = arg('--base');
const PILE_MAX = 1500;   /* frames the pile may take to sleep */

const cube = n => { const o = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) o.push([i, j, k]); return o; };
const pit = (x, y, z) => y < 0 || x < -5 || x > 5 || z < -5 || z > 5, open = () => false;
const stat = ms => { const s = [...ms].sort((a, b) => a - b), n = s.length;
  return { mean: s.reduce((a, b) => a + b, 0) / n, p99: s[Math.min(n - 1, Math.floor(n * 0.99))], max: s[n - 1] }; };

async function load(root) {
  const dir = path.join(root, 'tools/spike');
  const [R, W] = await Promise.all(['rigid.mjs', 'world.mjs'].map(f => import(pathToFileURL(path.join(dir, f)).href)));
  return { R, W };
}

/* each returns { rows: { name: ms stats }, ...facts } */
function pile({ R, W }, seed) {
  let sd = seed; const rn = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296;
  const s3 = R.shape(cube(3)), bs = Array.from({ length: 32 }, (_, k) => R.body(s3, R.v3(rn() * 6 - 3, 4 + k * 2.2, rn() * 6 - 3), R.qaxis(R.v3(rn(), rn(), rn()), rn() * 3)));
  const w = W.world(bs), ms = []; let asleep = -1, pcMax = 0;
  for (let f = 0; f < PILE_MAX && asleep < 0; f++) {
    const t0 = performance.now(); W.worldStep(w, pit, 1 / 60); ms.push(performance.now() - t0);
    pcMax = Math.max(pcMax, w.pairContacts | 0); if (bs.every(b => b.asleep)) asleep = f; }
  const escaped = bs.filter(b => Math.abs(b.x.x) > 6 || Math.abs(b.x.z) > 6 || b.x.y < -1).length;
  return { awake: stat(ms.slice(60, 400)), full: stat(ms.slice(60)), asleep, pcMax, escaped };
}
function flight({ R, W }) {
  const s4 = R.shape(cube(4)), bs = Array.from({ length: 32 }, (_, k) => { const b = R.body(s4, R.v3((k % 8) * 10, 20, Math.floor(k / 8) * 10)); b.v = R.v3(30, 0, 0); b.w = R.v3(0.3, 0.5, 0.1); return b; });
  const w = W.world(bs), ms = [];
  for (let f = 0; f < 600; f++) { const t0 = performance.now(); W.worldStep(w, open, 1 / 60, { g: 0, sleep: 0 }); ms.push(performance.now() - t0); }
  return { ms: stat(ms.slice(60)) };
}
function collide({ R, W }) {
  const s4 = R.shape(cube(4)), bs = [];
  for (let k = 0; k < 16; k++) { const a = R.body(s4, R.v3(0, 10 * k, 0)), b = R.body(s4, R.v3(12, 10 * k + 0.5, 0.3)); a.v = R.v3(10, 0, 0); b.v = R.v3(-10, 0, 0); bs.push(a, b); }
  const w = W.world(bs), ms = []; let pcMax = 0;
  for (let f = 0; f < 300; f++) { const t0 = performance.now(); W.worldStep(w, open, 1 / 60, { g: 0, sleep: 0 }); ms.push(performance.now() - t0); pcMax = Math.max(pcMax, w.pairContacts | 0); }
  return { ms: stat(ms.slice(30)), pcMax };
}

const sets = [['this', await load(path.resolve(HERE, '../..'))]];
if (BASE) sets.push(['base', await load(path.resolve(BASE))]);
const res = {};
for (const [name] of sets) res[name] = { pile3: [], pile42: [], flight: [], collide: [] };
for (let r = 0; r < RUNS; r++) for (const [name, M] of sets) {
  const o = res[name];
  o.pile3.push(pile(M, 3)); o.pile42.push(pile(M, 42)); o.flight.push(flight(M)); o.collide.push(collide(M)); }

const span = (xs, d = 2) => { const lo = Math.min(...xs), hi = Math.max(...xs), f = v => v.toFixed(d); return f(lo) === f(hi) ? f(lo) : f(lo) + '-' + f(hi); };
if (JSON_OUT) console.log(JSON.stringify({ runs: RUNS, base: !!BASE, res }));
else for (const [name] of sets) {
  const o = res[name];
  console.log((sets.length > 1 ? '[' + name + '] ' : '') + 'worldStep, defaults, ' + RUNS + ' run(s); ms a frame, mean / p99 / max');
  for (const k of ['pile3', 'pile42']) {
    const p = o[k], seed = k.slice(4);
    console.log('  pile, seed ' + seed + ', frames 60-400: ' + span(p.map(x => x.awake.mean), 3) + ' / ' + span(p.map(x => x.awake.p99)) + ' / ' + span(p.map(x => x.awake.max)) +
      '; to all asleep: ' + span(p.map(x => x.full.mean), 3) + ' / ' + span(p.map(x => x.full.p99)) +
      '; asleep at frame ' + span(p.map(x => x.asleep), 0) + (p.some(x => x.asleep < 0) ? ' (-1: not by ' + PILE_MAX + ')' : '') +
      '; up to ' + span(p.map(x => x.pcMax), 0) + ' pair contacts' + (p.some(x => x.escaped) ? '; ESCAPED: ' + span(p.map(x => x.escaped), 0) : ''));
  }
  console.log('  flight, 32 4-cubes: ' + span(o.flight.map(x => x.ms.mean), 3) + ' / ' + span(o.flight.map(x => x.ms.p99)) + ' / ' + span(o.flight.map(x => x.ms.max)));
  console.log('  collisions, 16 pairs: ' + span(o.collide.map(x => x.ms.mean), 3) + ' / ' + span(o.collide.map(x => x.ms.p99)) + ' / ' + span(o.collide.map(x => x.ms.max)) +
    '; up to ' + span(o.collide.map(x => x.pcMax), 0) + ' pair contacts');
}
