#!/usr/bin/env node
/* stairs.mjs: random drops onto toy staircases (1:3, 1:4, 1:6 and flat), on the custom JS body (rigid.mjs) and, when it is
   installed, on the Rapier engine, from the same starts. 8 drops a cell (4, 8 and 16-cubes), 10 s each: how many are at rest
   at the end (speed under 0.1) and how far they went downhill. Fair tumbling down steep stairs shows on both engines; a gap
   between them is the custom body's to close. No game boot.
     node tools/spike/stairs.mjs [--json] [--frames N] [--no-warm] [--no-split] [--no-edges]
   --frames: how long each drop runs, in 60 fps frames (600, 10 s, by default; 1200 shows which drops are slow to settle and
   which keep going).
   Rapier: see the header of ship.mjs. Results: docs/VOID_MODE_SPIKE.md. Writes only out/spike/stairs.json. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as R from './rigid.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, '../../out/spike');
const RAPIER_PATH = path.join(OUT, 'node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs');
const has = f => process.argv.includes(f);
const OPTS = { sleep: 0, warm: !has('--no-warm'), split: !has('--no-split'), edges: !has('--no-edges') };
const arg = f => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : undefined; };
const RUNS = [3, 4, 6, 0], SIZES = [4, 8, 16], DROPS = 8, FRAMES = Math.max(1, +(arg('--frames') ?? 600) | 0), G = -20;
const cube = n => { const o = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) o.push([i, j, k]); return o; };
const top = run => x => 10 + (run ? Math.floor(x / run) : 0);
/* the same starts for both engines: a seeded generator, restarted per engine */
function starts() { let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; const s = [];
  for (const run of RUNS) for (const n of SIZES) for (let k = 0; k < DROPS; k++)
    s.push({ run, n, pos: R.v3(40 + rnd() * 3, 40 + 40 / (run || 1e9) + n, rnd() * 3), q: R.qaxis(R.v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), rnd() * 3) });
  return s; }
const key = (run, n) => (run ? '1:' + run : 'flat') + ' c' + n;
function tally(rows) { const o = {}; for (const r of rows) { const c = o[key(r.run, r.n)] ||= { rest: 0, slid: 0 }; c.rest += r.rest; c.slid += r.slid / DROPS; }
  for (const k in o) o[k].slid = +o[k].slid.toFixed(1); return o; }

function custom() { const rows = [];
  for (const s of starts()) { const t = top(s.run), solid = (x, y) => y < t(x), b = R.body(R.shape(cube(s.n)), s.pos, s.q);
    for (let f = 0; f < FRAMES; f++) R.step(b, solid, 1 / 60, { g: G, ...OPTS });
    rows.push({ run: s.run, n: s.n, rest: Math.hypot(b.v.x, b.v.y, b.v.z) < 0.1 ? 1 : 0, slid: Math.abs(s.pos.x - b.x.x) }); }
  return tally(rows); }

async function rapier() {
  if (!fs.existsSync(RAPIER_PATH)) return null;
  const RA = (await import(RAPIER_PATH)).default; await RA.init();
  const grids = new Map(), rows = [];
  for (const run of RUNS) { const t = top(run), g = [];          /* a 4-block shell of the stairs is all a drop can reach */
    for (let x = -160; x < 90; x++) for (let z = -40; z < 45; z++) for (let y = Math.max(0, t(x) - 4); y < t(x); y++) g.push(x, y, z);
    grids.set(run, new Int32Array(g)); }
  for (const s of starts()) { const sh = R.shape(cube(s.n)), w = new RA.World({ x: 0, y: G, z: 0 }); w.timestep = 1 / 60;
    w.createCollider(RA.ColliderDesc.voxels(grids.get(s.run), { x: 1, y: 1, z: 1 }), w.createRigidBody(RA.RigidBodyDesc.fixed()));
    const b = w.createRigidBody(RA.RigidBodyDesc.dynamic().setTranslation(s.pos.x, s.pos.y, s.pos.z).setRotation({ x: s.q.x, y: s.q.y, z: s.q.z, w: s.q.w }).setCcdEnabled(true));
    w.createCollider(RA.ColliderDesc.voxels(new Int32Array(cube(s.n).flat()), { x: 1, y: 1, z: 1 }).setTranslation(-sh.com.x, -sh.com.y, -sh.com.z).setFriction(0.5), b);
    for (let f = 0; f < FRAMES; f++) w.step();
    const v = b.linvel(); rows.push({ run: s.run, n: s.n, rest: Math.hypot(v.x, v.y, v.z) < 0.1 ? 1 : 0, slid: Math.abs(s.pos.x - b.translation().x) }); w.free(); }
  return tally(rows); }

const res = { opts: OPTS, drops: DROPS, frames: FRAMES, js: custom(), rapier: await rapier() };
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'stairs.json'), JSON.stringify(res, null, 1));
if (has('--json')) console.log(JSON.stringify(res));
else { const sum = t => t && Object.values(t).reduce((a, c) => a + c.rest, 0);
  console.log('cell        custom (rest/' + DROPS + ', slid)   rapier');
  for (const k in res.js) console.log(k.padEnd(12) + (res.js[k].rest + '/' + DROPS + ', ' + res.js[k].slid).padEnd(24) + (res.rapier ? res.rapier[k].rest + '/' + DROPS + ', ' + res.rapier[k].slid : 'not installed'));
  console.log('at rest: custom ' + sum(res.js) + ', rapier ' + (res.rapier ? sum(res.rapier) : '-') + ' of ' + RUNS.length * SIZES.length * DROPS); }
