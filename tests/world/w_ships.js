/* w_ships.js (core group): Void Mode Phase 4, the ship physics in the game (src/ships/, SHP_RIGID, SHP_BROAD, SHP_JOINTS,
   SHP_WORLD). tools/spike/ and r_spike test the same files on toy worlds (the step hash there pins every number); this
   suite checks them inside the built game.
   - The four objects are exported (VOX_EX) with the API the bench uses, and they leave no other top-level name behind.
   - A 3-cube dropped over the game's own terrain (seed 1337), under worldStep with solidAt as the world, falls, comes to
     rest and sleeps, with no hull corner deep inside a solid block; a second, dropped onto it, comes to rest too, never inside the first.
   - Ships in the world (sh_ships.js): shipLift turns a 3x3x3 stone cube in the air into a ship (the cells become air, the
     grid is drawn by the game's mesher, the ships' frame tick starts), which falls under the game's gravity, lands and
     sleeps, its group following the body; shipEuler turns as the quaternion does; an empty box, a side over 64, more than
     4,096 blocks and a block with contents are refused with the world untouched; a new world clears the ships. */
'use strict';
const boot = require('../lib/c_boot.js'), { ok } = boot;
const V = boot({});
const step = boot.stepper(650000);
V.startNewWorld('ships', '1337', 's'); V.GR.mobSpawn = false; step(160);
const R = V.SHP_RIGID, W = V.SHP_WORLD;

/* 1: the exports */
const want = { SHP_RIGID: ['shape', 'body', 'step', 'v3', 'qaxis', 'toWorld', 'toShip', 'wake', 'wakeAt', 'reshape', 'pieces', 'shipSource'],
  SHP_BROAD: ['pairs', 'contacts', 'pairMem', 'broad'], SHP_JOINTS: ['fixed', 'hinge'], SHP_WORLD: ['world', 'worldStep', 'reshapeShip'] };
for (const k of Object.keys(want)) {
  const o = V[k];
  ok(k + ' is exported, frozen, with ' + want[k].join(', '), !!o && Object.isFrozen(o) && want[k].every((f) => typeof o[f] === 'function'));
}
ok('...and the modules\' own helpers stay inside them (no top-level v3, qmul, worldStep)', typeof V.v3 === 'undefined' && typeof V.qmul === 'undefined' && typeof V.worldStep === 'undefined');

/* 2: a drop onto the game's terrain */
{ const P = V.P, x0 = Math.floor(P.x) + 0.5, z0 = Math.floor(P.z) + 0.5;
  let top = 79; while (top > 0 && !V.solidAt(Math.floor(x0), top, Math.floor(z0))) top--;
  const solid = (x, y, z) => V.solidAt(x, y, z);
  const cube = (n) => { const c = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) c.push([i, j, k]); return c; };
  const s3 = R.shape(cube(3));
  const a = R.body(s3, R.v3(x0, top + 10, z0)), w = W.world([a]);
  let slept = -1; for (let f = 0; f < 900 && slept < 0; f++) { W.worldStep(w, solid, 1 / 60); if (a.asleep) slept = f; }
  const corners = (b) => { const o = []; for (const i of [0, 3]) for (const j of [0, 3]) for (const k of [0, 3]) o.push(R.toWorld(b, R.v3(i, j, k))); return o; };
  const deep = (b) => corners(b).filter((p) => V.solidAt(Math.floor(p.x), Math.floor(p.y + 0.2), Math.floor(p.z))).length;
  ok('a 3-cube dropped 10 blocks over the terrain (top ' + top + ') falls and sleeps (frame ' + slept + ', y ' + a.x.y.toFixed(2) + ')', slept > 0 && a.x.y < top + 6);
  ok('...with no hull corner 0.2 deep in a solid block (' + deep(a) + ')', deep(a) === 0);
  const b = R.body(s3, R.v3(a.x.x, a.x.y + 8, a.x.z)); w.bodies.push(b);
  let slept2 = -1; for (let f = 0; f < 900 && slept2 < 0; f++) { W.worldStep(w, solid, 1 / 60); if (a.asleep && b.asleep) slept2 = f; }
  const gap = Math.max(Math.abs(b.x.x - a.x.x), Math.abs(b.x.y - a.x.y), Math.abs(b.x.z - a.x.z));
  ok('a second 3-cube dropped onto it comes to rest too, never inside the first (frame ' + slept2 + ', centres ' + gap.toFixed(2) + ' apart on the widest axis)', slept2 > 0 && gap > 2.6 && deep(b) === 0);
}

/* 3: lifting a box of blocks into a ship (sh_ships.js) */
{ const P = V.P, B = V.B, x0 = Math.floor(P.x) + 6, z0 = Math.floor(P.z) + 6;
  let top = 79; while (top > 0 && !V.solidAt(x0 + 1, top, z0 + 1)) top--;
  const y0 = top + 12, box = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { V.setBlock(x0 + i, y0 + j, z0 + k, B.STONE); box.push([x0 + i, y0 + j, z0 + k]); }
  const tick0 = V.FRAME_TICKS.some((k) => k.name === 'ships');
  const r = V.shipLift(x0, y0, z0, x0 + 2, y0 + 2, z0 + 2), s = r.ship;
  ok('no ship, no ships\' frame tick', tick0 === false);
  ok('shipLift takes a 3x3x3 stone cube in the air (' + (r.why || r.ok) + ', ' + (s && s.n) + ' blocks), and the ships\' frame tick starts with it', r.ok === true && s.n === 27 && V.SHIPS.list.length === 1 && V.FRAME_TICKS.some((k) => k.name === 'ships'));
  ok('...and leaves air where it was', box.every(([x, y, z]) => V.getBlock(x, y, z) === B.AIR));
  const ops = s.group.children.filter((m) => m.renderOrder === 0), verts = ops.reduce((n, m) => n + m.geometry.attributes.position.array.length / 3, 0);
  ok('its grid is drawn with the game\'s mesher: one group in the scene, an opaque mesh of 216 vertices (54 faces) (' + verts + ')', !!s.group.parent && s.group.parent.children.includes(s.group) && ops.length === 1 && verts === 216);
  const b = s.body, y1 = b.x.y;
  ok('the body starts where the blocks were (centre ' + y1.toFixed(2) + ', expected ' + (y0 + 1.5) + ')', Math.abs(b.x.x - (x0 + 1.5)) < 1e-9 && Math.abs(y1 - (y0 + 1.5)) < 1e-9 && Math.abs(b.x.z - (z0 + 1.5)) < 1e-9);
  let f = 0; for (; f < 400 && !b.asleep; f++) step(1);
  ok('with no Helm it falls under the game\'s gravity, lands and sleeps (' + f + ' frames, centre ' + b.x.y.toFixed(2) + ', ground ' + top + ')', b.asleep && b.x.y < top + 3 && b.x.y > top + 1);
  const o = V.SHP_RIGID.toWorld(b, V.SHP_RIGID.v3(0, 0, 0)), g = s.group;
  ok('the group follows the body (position at grid origin, the body\'s turn)', Math.hypot(g.position.x - o.x, g.position.y - o.y, g.position.z - o.z) < 1e-9 && g.visible === true);
  /* shipEuler against the body's own rotation: the Euler angles (XYZ) rebuild the quaternion's turn of a test vector */
  const rot = (e, p) => { let [x, y, z] = [p.x, p.y, p.z], c, s2;
    c = Math.cos(e[2]); s2 = Math.sin(e[2]); [x, y] = [c * x - s2 * y, s2 * x + c * y];
    c = Math.cos(e[1]); s2 = Math.sin(e[1]); [x, z] = [c * x + s2 * z, -s2 * x + c * z];
    c = Math.cos(e[0]); s2 = Math.sin(e[0]); [y, z] = [c * y - s2 * z, s2 * y + c * z]; return { x, y, z }; };
  const qs = [b.q, V.SHP_RIGID.qaxis(V.SHP_RIGID.v3(1, 2, 3), 1.1), V.SHP_RIGID.qaxis(V.SHP_RIGID.v3(0, 1, 0), Math.PI / 2), V.SHP_RIGID.qaxis(V.SHP_RIGID.v3(-2, 0.5, 1), 2.7)], pv = V.SHP_RIGID.v3(0.3, -1.2, 2);
  const err = Math.max(...qs.map((q) => { const a = V.SHP_RIGID.toWorld({ x: V.SHP_RIGID.v3(), q, sh: { com: V.SHP_RIGID.v3() } }, pv), e = rot(V.shipEuler(q), pv); return Math.hypot(a.x - e.x, a.y - e.y, a.z - e.z); }));
  ok('shipEuler turns as the quaternion does (4 turns, a 90-degree one among them; error ' + err.toExponential(1) + ')', err < 1e-9);

  /* refusals change nothing */
  const ax = x0 + 10, az = z0;
  ok('an empty box is refused', V.shipLift(ax, y0, az, ax + 3, y0 + 3, az + 3).why === 'empty');
  ok('a box over 64 on a side is refused', V.shipLift(ax, 1, az, ax + 64, 2, az).why === 'side');
  const under = top - 18, before = [];
  for (let x = ax; x < ax + 24; x += 5) for (let z = az; z < az + 16; z += 5) before.push(V.getBlock(x, under + 4, z));
  const big = V.shipLift(ax, under, az, ax + 23, under + 15, az + 15);
  const after = []; for (let x = ax; x < ax + 24; x += 5) for (let z = az; z < az + 16; z += 5) after.push(V.getBlock(x, under + 4, z));
  ok('more than 4,096 blocks are refused (24x16x16 underground), and the ground stays', big.why === 'count' && before.join() === after.join());
  V.setBlock(ax, y0, az, B.STONE); V.setBlock(ax + 1, y0, az, B.STONE); V.blockEnts.set(ax + ',' + y0 + ',' + az, { t: 'chest', items: [] });
  const ch = V.shipLift(ax, y0, az, ax + 1, y0, az);
  ok('a box holding a block with contents (a chest\'s entry) is refused, and both blocks stay', ch.why === 'container' && V.getBlock(ax, y0, az) === B.STONE && V.getBlock(ax + 1, y0, az) === B.STONE && V.SHIPS.list.length === 1);
  V.blockEnts.delete(ax + ',' + y0 + ',' + az);

  V.startNewWorld('ships2', '1337', 's'); step(20);
  ok('a new world clears the ships (list empty, group out of the scene, the frame tick gone)', V.SHIPS.list.length === 0 && !g.parent.children.includes(g) && !V.FRAME_TICKS.some((k) => k.name === 'ships'));
}

boot.done ? boot.done() : null;
