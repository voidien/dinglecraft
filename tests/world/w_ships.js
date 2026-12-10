/* w_ships.js (core group): Void Mode Phase 4, the ship physics in the game (src/ships/, SHP_RIGID, SHP_BROAD, SHP_JOINTS,
   SHP_WORLD). tools/spike/ and r_spike test the same files on toy worlds (the step hash there pins every number); this
   suite checks them inside the built game.
   - The four objects are exported (VOX_EX) with the API the bench uses, and they leave no other top-level name behind.
   - A 3-cube dropped over the game's own terrain (seed 1337), under worldStep with solidAt as the world, falls, comes to
     rest and sleeps, with no hull corner deep inside a solid block; a second, dropped onto it, comes to rest too, never inside the first. */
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

boot.done ? boot.done() : null;
