#!/usr/bin/env node
/* ship.mjs: the Void Mode physics spike (Phase 0). Boots the game headless (tests/lib/c_boot.js), then runs the same ship
   scenarios on the custom JS body (rigid.mjs) and, when it is installed, on the Rapier engine, against the game's own world.
   It also times chunk generation and meshing, for the top speed a ship can fly before the chunk loader falls behind.
     node tools/spike/ship.mjs [--json] [--no-warm] [--no-sleep] [--no-split] [--no-edges]     (npm run build first)
   Rapier is never part of the repo or the build. To include it, install it into the gitignored out/ folder:
     npm install --prefix out/spike --no-save @dimforge/rapier3d-compat@0.21.0
   Results: docs/VOID_MODE_SPIKE.md. Writes only out/spike/results.json. */
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as R from './rigid.mjs';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const OUT = path.join(ROOT, 'out/spike');
const RAPIER_PATH = path.join(OUT, 'node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs');
const JSON_OUT = process.argv.includes('--json');
/* --no-warm: no warm starting; --no-sleep: bodies never sleep; --no-split: position correction through the velocities
   (Baumgarte); --no-edges: no edge contacts (to compare the custom body with and without each) */
const OPTS = { warm: !process.argv.includes('--no-warm'), sleep: process.argv.includes('--no-sleep') ? 0 : undefined,
  split: !process.argv.includes('--no-split'), edges: !process.argv.includes('--no-edges') };
const log = (...a) => { if (!JSON_OUT) console.log(...a); };

const boot = require('../../tests/lib/c_boot.js');
const V = boot({});
const B = V.B, step = boot.stepper(700000);
V.startNewWorld('spike', '1337', 'c'); V.GR.mobSpawn = false; step(160);
const P = V.P, X0 = Math.floor(P.x), Z0 = Math.floor(P.z);
const solid = (x, y, z) => V.solidAt(x, y, z);
const now = () => Number(process.hrtime.bigint()) / 1e6;
const stats = a => { const s = [...a].sort((p, q) => p - q), n = s.length;
  return { mean: +(s.reduce((p, q) => p + q, 0) / n).toFixed(3), p99: +s[Math.min(n - 1, Math.floor(n * 0.99))].toFixed(3), max: +s[n - 1].toFixed(3) }; };

/* ---------- ships ---------- */
function skiff() {          /* a 7 x 13 deck, a one-block rail, a 3 x 3 x 3 cabin at the stern: 154 voxels */
  const c = [];
  for (let i = 0; i < 13; i++) for (let k = 0; k < 7; k++) {
    c.push([i, 0, k]);
    if (i === 0 || i === 12 || k === 0 || k === 6) c.push([i, 1, k]);
  }
  for (let i = 1; i < 4; i++) for (let k = 2; k < 5; k++) for (let j = 2; j < 5; j++) c.push([i, j, k]);
  const seen = new Set(); return c.filter(q => { const k = q.join(); if (seen.has(k)) return false; seen.add(k); return true; });
}
const cube = n => { const c = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) c.push([i, j, k]); return c; };

/* how far into the world the ship's surface corners are: the same measure for both engines */
function depth(sh, pos, q) { let max = 0, n = 0;
  for (const l of sh.pts) { const w = R.qrot(q, l), h = R.pen(solid, R.v3(pos.x + w.x, pos.y + w.y, pos.z + w.z)); if (h) { n++; max = Math.max(max, h.d); } }
  return { max, n }; }

/* ---------- the scenes ---------- */
function columnTop(x, z) { for (let y = 79; y >= 0; y--) if (solid(x, y, z)) return y; return -1; }
const DROP = { x: X0 + 0.5, z: Z0 + 0.5 };
{ let top = -1; for (let a = -14; a <= 14; a++) for (let b = -14; b <= 14; b++) top = Math.max(top, columnTop(X0 + a, Z0 + b));
  DROP.y = top + 16; }    /* clear of the ground under the widest ship (a 16-cube turned 0.25 rad), whatever the hills */
/* the wall: stone, 3 thick, 25 wide, 16 tall, 30 blocks east of the start, the flight path cleared above the ground */
const RAM = { x: X0 - 10.5, z: Z0 + 40.5 };
V.forceChunksNear(X0 + 10, Z0 + 40); step(30);
let ground = -1; for (let x = X0 - 20; x <= X0 + 30; x++) for (let z = Z0 + 28; z <= Z0 + 53; z++) ground = Math.max(ground, columnTop(x, z));
RAM.y = Math.min(70, ground + 8);
const WALL = { x0: X0 + 20, x1: X0 + 22, z0: Z0 + 28, z1: Z0 + 52, y0: RAM.y - 8, y1: RAM.y + 8 };
for (let x = WALL.x0; x <= WALL.x1; x++) for (let z = WALL.z0; z <= WALL.z1; z++) for (let y = WALL.y0; y <= WALL.y1; y++) V.setBlock(x, y, z, B.STONE);
/* the thin wall: one block thick, as a player builds them, 40 blocks further south */
const RAM2 = { x: RAM.x, z: RAM.z + 40 };
V.forceChunksNear(X0 + 10, Z0 + 80); step(30);
{ let g2 = -1; for (let x = X0 - 20; x <= X0 + 30; x++) for (let z = Z0 + 68; z <= Z0 + 93; z++) g2 = Math.max(g2, columnTop(x, z)); RAM2.y = Math.min(70, g2 + 8); }
const WALL2 = { x0: X0 + 20, x1: X0 + 20, z0: Z0 + 68, z1: Z0 + 92, y0: RAM2.y - 8, y1: RAM2.y + 8 };
for (let z = WALL2.z0; z <= WALL2.z1; z++) for (let y = WALL2.y0; y <= WALL2.y1; y++) V.setBlock(WALL2.x0, y, z, B.STONE);

/* the fleet: 32 skiffs, 8 x 4, 20 blocks apart, each dropped 16 blocks above its own ground: the cost a frame of every
   ship awake at once (the owner's target, 2026-12-09: 32 awake ships at 60 fps). Spaced so no two touch: ship against
   ship is not built yet. */
const FLEET = [];
for (let a = 0; a < 8; a++) for (let c = 0; c < 4; c++) FLEET.push({ x: X0 - 70.5 + a * 20, z: Z0 - 110.5 + c * 20 });
for (const s of FLEET) V.forceChunksNear(Math.floor(s.x), Math.floor(s.z));
step(30);
for (const s of FLEET) { let top = -1; for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) top = Math.max(top, columnTop(Math.floor(s.x) + a, Math.floor(s.z) + b)); s.y = top + 16; }
const DT = 1 / 60;

/* ---------- the custom JS body ---------- */
function jsDrop(cells, frames = 600) {
  const sh = R.shape(cells), b = R.body(sh, R.v3(DROP.x, DROP.y, DROP.z), R.qaxis(R.v3(1, 0, 0.5), 0.25));
  const ms = [], deep = []; let rest = -1, contacts = 0;
  for (let f = 0; f < frames; f++) {
    const t = now(); R.step(b, solid, DT, OPTS); ms.push(now() - t);
    contacts = Math.max(contacts, b.contacts);
    deep.push(depth(sh, b.x, b.q).max);
    if (rest < 0 && f > 30 && Math.hypot(b.v.x, b.v.y, b.v.z) < 0.05 && Math.hypot(b.w.x, b.w.y, b.w.z) < 0.05) rest = f;
  }
  return { voxels: cells.length, corners: sh.pts.length, ms: stats(ms), maxDepth: +Math.max(...deep).toFixed(3),
    restDepth: +deep[deep.length - 1].toFixed(3), restAtFrame: rest, maxContacts: contacts, endY: +b.x.y.toFixed(2),
    endSpeed: +Math.hypot(b.v.x, b.v.y, b.v.z).toFixed(3), endSpin: +Math.hypot(b.w.x, b.w.y, b.w.z).toFixed(3),
    travel: +Math.hypot(b.x.x - DROP.x, b.x.z - DROP.z).toFixed(1) };
}
function jsRam(speed, start = RAM, wall = WALL, frames = 240) {
  const sh = R.shape(skiff()), b = R.body(sh, R.v3(start.x, start.y, start.z)); b.v = R.v3(speed, 0, 0);
  let front = -1e9, maxD = 0; const ms = [];
  for (let f = 0; f < frames; f++) { const t = now(); R.step(b, solid, DT, { ...OPTS, g: 0 }); ms.push(now() - t);
    for (const l of sh.pts) front = Math.max(front, b.x.x + R.qrot(b.q, l).x);
    maxD = Math.max(maxD, depth(sh, b.x, b.q).max); }
  return { speed, wall: wall.x1 - wall.x0 + 1, frontMax: +(front - wall.x0).toFixed(2), through: b.x.x > wall.x1 + 1, maxDepth: +maxD.toFixed(3), ms: stats(ms) };
}
function jsFree(cells, frames = 300) {             /* in space, nothing near: the cost of the body alone */
  const sh = R.shape(cells), b = R.body(sh, R.v3(X0, 300, Z0)); b.v = R.v3(5, 0, 2); b.w = R.v3(0.2, 0.5, 0.1);
  const ms = []; for (let f = 0; f < frames; f++) { const t = now(); R.step(b, solid, DT, { ...OPTS, g: 0 }); ms.push(now() - t); }
  return { voxels: cells.length, corners: sh.pts.length, ms: stats(ms) };
}
function jsFleet(frames = 600) {
  const sh = R.shape(skiff()), bs = FLEET.map((s, i) => R.body(sh, R.v3(s.x, s.y, s.z), R.qaxis(R.v3(1, 0, 0.5), 0.25 + i * 0.01)));
  const ms = []; let rest = -1, maxD = 0;
  for (let f = 0; f < frames; f++) {
    const t = now(); for (const b of bs) R.step(b, solid, DT, OPTS); ms.push(now() - t);
    if (f % 10 === 0) for (const b of bs) maxD = Math.max(maxD, depth(sh, b.x, b.q).max);
    if (rest < 0 && f > 30 && bs.every(b => Math.hypot(b.v.x, b.v.y, b.v.z) < 0.05 && Math.hypot(b.w.x, b.w.y, b.w.z) < 0.05)) rest = f;
  }
  const late = ms.slice(-120);
  return { ships: bs.length, voxels: sh.mass * bs.length, ms: stats(ms), restingMs: stats(late), allRestAtFrame: rest, maxDepth: +maxD.toFixed(3) };
}
/* the player aboard, in ship coordinates (the Floor Magnet's field): the game's own moveBody against the ship's grid,
   while the ship flies, turns and pitches in the world */
function aboard(frames = 600) {
  const sh = R.shape(skiff()), b = R.body(sh, R.v3(X0, 200, Z0));
  const src = R.shipSource(sh, B.STONE, B.AIR);
  const e = { x: 6.5, y: 1.0, z: 3.5, hw: 0.3, h: 1.8, vx: 0, vy: 0, vz: 0, onGround: false, bsrc: src };
  let minY = 1e9, maxY = -1e9, maxX = -1e9; const ms = [], worldPath = [];
  for (let f = 0; f < frames; f++) {
    const t = f * DT;
    b.v = R.v3(20 * Math.cos(t * 0.5), 3 * Math.sin(t), 20 * Math.sin(t * 0.5));          /* a wide turn, bobbing */
    b.q = R.qaxis(R.v3(0.2, 1, 0.1), t * 0.5);                                               /* yaw, with some pitch and roll */
    b.x = R.v3(b.x.x + b.v.x * DT, b.x.y + b.v.y * DT, b.x.z + b.v.z * DT);
    const t0 = now();
    e.vy = Math.max(-40, e.vy - 32 * DT);                                                    /* the magnet's pull, ship-down */
    e.vx = f > 120 && f < 360 ? 4 : 0;                                                       /* walk at the bow rail for 4 s */
    V.moveBody(e, e.vx * DT, e.vy * DT, e.vz * DT, false);
    const w = R.toWorld(b, R.v3(e.x, e.y, e.z)); worldPath.push(w);
    ms.push(now() - t0);
    if (f > 30) { minY = Math.min(minY, e.y); maxY = Math.max(maxY, e.y); }
    maxX = Math.max(maxX, e.x + e.hw);
  }
  const back = R.toShip(b, worldPath[worldPath.length - 1]);
  return { deckTop: 1, minY: +minY.toFixed(4), maxY: +maxY.toFixed(4), onGround: e.onGround, bowRail: 12, maxX: +maxX.toFixed(3),
    roundTrip: +Math.hypot(back.x - e.x, back.y - e.y, back.z - e.z).toExponential(1), ms: stats(ms) };
}

/* ---------- Rapier ---------- */
async function rapier() {
  if (!fs.existsSync(RAPIER_PATH)) return { skipped: 'not installed (see the header)' };
  const RA = (await import(RAPIER_PATH)).default; await RA.init();
  const voxelsAround = (cx, cy, cz, rx, ry, rz) => { const a = [];
    for (let x = cx - rx; x <= cx + rx; x++) for (let y = Math.max(0, cy - ry); y <= Math.min(79, cy + ry); y++) for (let z = cz - rz; z <= cz + rz; z++)
      if (solid(x, y, z)) a.push(x, y, z);
    return new Int32Array(a); };
  function world(grid) { const w = new RA.World({ x: 0, y: -20, z: 0 }); w.timestep = DT;
    const t = now(); const fb = w.createRigidBody(RA.RigidBodyDesc.fixed());
    w.createCollider(RA.ColliderDesc.voxels(grid, { x: 1, y: 1, z: 1 }), fb); return { w, buildMs: now() - t }; }
  function ship(w, cells, pos, q, ccd = true) { const sh = R.shape(cells);
    const b = w.createRigidBody(RA.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(q ? { x: q.x, y: q.y, z: q.z, w: q.w } : { x: 0, y: 0, z: 0, w: 1 }).setCcdEnabled(ccd));
    w.createCollider(RA.ColliderDesc.voxels(new Int32Array(cells.flat()), { x: 1, y: 1, z: 1 }).setTranslation(-sh.com.x, -sh.com.y, -sh.com.z).setFriction(0.5), b);
    return { b, sh }; }
  const pose = b => { const t = b.translation(), r = b.rotation(); return { pos: t, q: { w: r.w, x: r.x, y: r.y, z: r.z } }; };
  const out = {};
  const g1 = voxelsAround(Math.floor(DROP.x), Math.floor(DROP.y), Math.floor(DROP.z), 48, 80, 48);   /* the terrain the engine sees: 97 x 80 x 97 */
  out.dropWorldVoxels = g1.length / 3;
  for (const [name, cells] of [['skiff', skiff()], ['cube10', cube(10)], ['cube16', cube(16)]]) {
    const { w, buildMs } = world(g1), s = ship(w, cells, R.v3(DROP.x, DROP.y, DROP.z), R.qaxis(R.v3(1, 0, 0.5), 0.25));
    const ms = [], deep = []; let rest = -1;
    for (let f = 0; f < 600; f++) { const t = now(); w.step(); ms.push(now() - t);
      const p = pose(s.b); deep.push(depth(s.sh, p.pos, p.q).max);
      const v = s.b.linvel(), a = s.b.angvel();
      if (rest < 0 && f > 30 && Math.hypot(v.x, v.y, v.z) < 0.05 && Math.hypot(a.x, a.y, a.z) < 0.05) rest = f; }
    out['drop_' + name] = { voxels: cells.length, worldBuildMs: +buildMs.toFixed(1), ms: stats(ms), maxDepth: +Math.max(...deep).toFixed(3),
      restDepth: +deep[deep.length - 1].toFixed(3), restAtFrame: rest, endY: +pose(s.b).pos.y.toFixed(2),
      travel: +Math.hypot(pose(s.b).pos.x - DROP.x, pose(s.b).pos.z - DROP.z).toFixed(1) };
    w.free();
  }
  for (const [tag, st, wl, speeds] of [['ram_', RAM, WALL, [10, 30, 60, 120]], ['thin_', RAM2, WALL2, [10, 30, 60, 120, 240]]]) {
  const g2 = voxelsAround(Math.floor(st.x) + 15, Math.floor(st.y), Math.floor(st.z), 30, 16, 16);
  for (const speed of speeds) for (const ccd of [true, false]) {
    const { w } = world(g2); w.gravity = { x: 0, y: 0, z: 0 };
    const s = ship(w, skiff(), R.v3(st.x, st.y, st.z), null, ccd); s.b.setLinvel({ x: speed, y: 0, z: 0 }, true);
    let front = -1e9, maxD = 0; const ms = [];
    for (let f = 0; f < 240; f++) { const t = now(); w.step(); ms.push(now() - t); const p = pose(s.b);
      for (const l of s.sh.pts) front = Math.max(front, p.pos.x + R.qrot(p.q, l).x);
      maxD = Math.max(maxD, depth(s.sh, p.pos, p.q).max); }
    out[tag + speed + (ccd ? '' : '_noccd')] = { speed, ccd, wall: wl.x1 - wl.x0 + 1, frontMax: +(front - wl.x0).toFixed(2), through: pose(s.b).pos.x > wl.x1 + 1,
      maxDepth: +maxD.toFixed(3), ms: stats(ms) };
    w.free();
  }
  }
  /* changing the world: a block set or broken near a ship means the terrain collider is rebuilt (or edited) */
  const t = now(); for (let i = 0; i < 10; i++) { const { w } = world(g1); w.free(); } out.rebuildDropWorldMs = +((now() - t) / 10).toFixed(2);
  return out;
}

/* ---------- chunks: how fast can a ship fly before the loader falls behind? ---------- */
function chunkCost() {
  const gen = [], mesh = [];
  for (let i = 0; i < 60; i++) { const t = now(); V.genChunk(5000 + i * 3, -5000 - i * 5); gen.push(now() - t); }
  const loaded = [...V.chunks.values()].filter(c => c && c.cx !== undefined).slice(0, 60);
  for (const c of loaded) { const t = now(); V.meshChunk(c); mesh.push(now() - t); }
  const g = stats(gen), m = stats(mesh), rd = V.RD ?? 8, cols = 2 * rd + 1;
  /* updateChunks spends up to 8 ms a frame. Flying along x, each new chunk column needs cols chunks generated (the ring
     beyond) and cols meshed: one column per 16 blocks. At 60 fps that is 480 ms of chunk work a second. */
  const perCol = cols * (g.mean + m.mean), budget = 8 * 60;
  return { gen: g, mesh: m, meshed: loaded.length, rd, chunksPerColumn: cols, msPerColumn: +perCol.toFixed(1),
    maxSpeed60fps: +(budget / perCol * 16).toFixed(1), maxSpeed30fps: +(8 * 30 / perCol * 16).toFixed(1) };
}

const res = { node: process.version, opts: OPTS, start: { x: X0, z: Z0 }, drop: DROP, ram: RAM, wall: WALL, ram2: RAM2, wall2: WALL2 };
res.js = { drop_skiff: jsDrop(skiff()), drop_cube10: jsDrop(cube(10)), drop_cube16: jsDrop(cube(16)),
  ram: [10, 30, 60, 120].map(s => jsRam(s)), ramThin: [10, 30, 60, 120, 240].map(s => jsRam(s, RAM2, WALL2)), free: [skiff(), cube(10), cube(16)].map(c => jsFree(c)), aboard: aboard(), fleet: jsFleet() };
res.rapier = await rapier();
res.chunks = chunkCost();
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(res, null, 1));
if (JSON_OUT) console.log(JSON.stringify(res)); else log(JSON.stringify(res, null, 1));
process.exit(0);
