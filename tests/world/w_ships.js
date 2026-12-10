/* w_ships.js (core group): Void Mode Phase 4, the ship physics in the game (src/ships/, SHP_RIGID, SHP_BROAD, SHP_JOINTS,
   SHP_WORLD). tools/spike/ and r_spike test the same files on toy worlds (the step hash there pins every number); this
   suite checks them inside the built game.
   - The four objects are exported (VOX_EX) with the API the bench uses, and they leave no other top-level name behind.
   - A 3-cube dropped over the game's own terrain (seed 1337), under worldStep with solidAt as the world, falls, comes to
     rest and sleeps, with no hull corner deep inside a solid block; a second, dropped onto it, comes to rest too, never inside the first.
   - Ships in the world (sh_ships.js): shipLift turns a 3x3x3 stone cube in the air into a ship (the cells become air, the
     grid is drawn by the game's mesher, the ships' frame tick starts), which falls under the game's gravity, lands and
     sleeps, its group following the body; shipEuler turns as the quaternion does; an empty box, a side over 64, more than
     4,096 blocks and a block with contents are refused with the world untouched; unbreakable blocks (the Stage Door,
     Masking Black) stay in the world while the rest of the box is lifted; a new world clears the ships.
   - The Ship Wand (sh_wand.js): corner, opposite corner, a right-click inside lifts (through doUse too); outside starts a
     new box; sneak clears; a side over 64 and a chest are refused, saying why; no recipe makes it.
   - The Helm (sh_helm.js): block 217 and its boot tiles; a ship with one hovers; right-click takes it; W, Space, Shift and A
     move and turn the ship with the pilot on its seat; letting go is refused in the air and works near the ground;
     clearing the ships drops the pilot.
   - The Floor Magnet (sh_magnet.js): block 218 and its boot tiles; its ship's field; the player stands on the deck, is
     stopped by a block aboard, moves and turns with the ship, lets go of the Helm in the air, falls off the edge and out of
     the field; a ship with no magnet has none; clearing the ships ends it.
   - A save made aboard a turned ship loads with the player standing on the same place on the loaded ship's deck.
   - On the world's ground inside a landed, turned magnet ship's field, the player stands on that ground, not sunk into it.
   - Underfoot aboard: the deck's own trampoline, soul sand and ice work as they do on the ground.
   - A save made aboard a moving ship loads with the player aboard at once, not sliding on the deck. */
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
  /* unbreakable blocks (hard < 0: bedrock, the portals, the Stage Door and its Masking Black) stay behind, like bedrock */
  const ux = ax + 4, n0 = V.SHIPS.list.length;
  V.setBlock(ux, y0, az, B.STONE); V.setBlock(ux + 1, y0, az, B.PG_MBLACK); V.setBlock(ux + 2, y0, az, B.PG_DOOR);
  const ub = V.shipLift(ux, y0, az, ux + 2, y0, az);
  ok('unbreakable blocks (Masking Black, the Stage Door) stay in the world; the stone beside them is lifted', ub.ok && V.SHIPS.list.length === n0 + 1 &&
    V.getBlock(ux + 1, y0, az) === B.PG_MBLACK && V.getBlock(ux + 2, y0, az) === B.PG_DOOR && V.getBlock(ux, y0, az) === B.AIR);

  V.startNewWorld('ships2', '1337', 's'); step(20);
  ok('a new world clears the ships (list empty, group out of the scene, the frame tick gone)', V.SHIPS.list.length === 0 && !g.parent.children.includes(g) && !V.FRAME_TICKS.some((k) => k.name === 'ships'));
}

/* 4: saving with the world (save.ships) */
{ const B = V.B, rt = (o) => JSON.parse(JSON.stringify(o));
  ok('a world without ships saves no ships field', !('ships' in V.snapshot('s0')));
  const bytes = [[], [7], [1, 2], [0, 255, 128], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]];
  ok('shipB64 and shipUnB64 round-trip every length mod 3; a bad string reads as null', bytes.every((a) => { const u = V.shipUnB64(V.shipB64(Uint8Array.from(a))); return u && u.length === a.length && a.every((x, i) => u[i] === x); }) && V.shipUnB64('ab!d') === null && V.shipUnB64('abc') === null);
  const P = V.P, x0 = Math.floor(P.x) + 6, z0 = Math.floor(P.z) - 8;
  let top = 79; while (top > 0 && !V.solidAt(x0 + 1, top, z0 + 1)) top--;
  const cube = (x, y, z) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) V.setBlock(x + i, y + j, z + k, j === 2 ? B.PLANK_O : B.STONE);
    return V.shipLift(x, y, z, x + 2, y + 2, z + 2).ship; };
  const a = cube(x0, top + 6, z0); let f = 0; for (; f < 400 && !a.body.asleep; f++) step(1);
  /* the second just over where the first came to rest (it may slide as it lands), so it lands on it */
  const bx = Math.round(a.body.x.x - 1.5), by = Math.floor(a.body.x.y + 1.5) + 2, bz = Math.round(a.body.x.z - 1.5), b = cube(bx, by, bz); step(2);
  const grid = (s) => { const o = []; for (const c of s.grid.chunks.values()) for (let i = 0; i < c.bl.length; i++) if (c.bl[i] !== B.AIR) o.push(c.cx + ',' + c.cz + ':' + i + '=' + c.bl[i]); return o.sort().join(); };
  const st = (s) => JSON.stringify([s.dim, s.body.x, s.body.q, s.body.v, s.body.w, s.body.asleep]);
  const before = [a, b].map((s) => [grid(s), st(s)]);
  ok('two ships before the save: one landed and asleep, one falling (' + f + ' frames)', a.body.asleep && !b.body.asleep && b.body.v.y < -1);
  const save = rt(V.snapshot('s1'));
  ok('the save has both ships, each a few hundred characters', Array.isArray(save.ships) && save.ships.length === 2 && save.ships.every((e) => e.b.length === 144 && JSON.stringify(e).length < 600));
  V.applySave(rt(save));
  const L = V.SHIPS.list, held = JSON.stringify(L[1].body.x); V.shipTick(0.05);
  ok('right after a load, before the chunks under it are back, the falling ship is held (the step waits)', JSON.stringify(L[1].body.x) === held);
  ok('after a load both ships are back with the same blocks, dimension, place, turn, velocity, spin and sleep', L.length === 2 && L.every((s, i) => grid(s) === before[i][0] && st(s) === before[i][1]));
  ok('...drawn again (216 opaque vertices each), with the frame tick registered', L.every((s) => s.group.children.filter((m) => m.renderOrder === 0).reduce((n, m) => n + m.geometry.attributes.position.array.length / 3, 0) === 216) && V.FRAME_TICKS.some((k) => k.name === 'ships'));
  ok('...and the world still has the holes they left (the edits were saved)', V.getBlock(x0 + 1, top + 7, z0 + 1) === B.AIR && V.getBlock(bx + 1, by + 1, bz + 1) === B.AIR);
  const [a2, b2] = L; let g = 0; for (; g < 500 && !(a2.body.asleep && b2.body.asleep); g++) step(1);
  ok('the falling one goes on falling and lands on the other; both sleep (' + g + ' frames, ' + (b2.body.x.y - a2.body.x.y).toFixed(2) + ' above it)', a2.body.asleep && b2.body.asleep && b2.body.x.y - a2.body.x.y > 2.6 && b2.body.x.y - a2.body.x.y < 3.4);
  const s2 = rt(V.snapshot('s2'));
  ok('ships asleep together save one island number', s2.ships[0].z > 0 && s2.ships[0].z === s2.ships[1].z);
  V.applySave(rt(s2)); const [a3, b3] = V.SHIPS.list;
  ok('...and come back as one sleeping island (one set, both in it)', !!a3.body.isle && a3.body.isle === b3.body.isle && a3.body.isle.size === 2);
  const old = rt(s2); delete old.ships; V.applySave(old);
  ok('a save without ships (every older save, Dan\'s 6.9 worlds too) loads with none, and no frame tick', V.SHIPS.list.length === 0 && !V.FRAME_TICKS.some((k) => k.name === 'ships'));
  const bad = rt(s2); bad.ships[0].b = '@@@@'; bad.ships.push({ d: 'nowhere', x: [0, 0, 0], q: [1, 0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], z: 0, b: s2.ships[1].b }, null, { d: 'over' });
  let threw = null; try { V.applySave(bad); } catch (e) { threw = e; }
  ok('a ship entry that does not read is skipped, not thrown on (1 of 5 loads)', !threw && V.SHIPS.list.length === 1);
}

/* 5: the Ship Wand (sh_wand.js) */
step(40);   /* the chunks around the player, back after the loads above */
{ const P = V.P, B = V.B, d = V.DEFS[366], S = V.SHIP_SEL;
  ok('the Ship Wand is item 366 (IT.SHIP_WAND), one to a stack, used with right-click, with its own icon', !!d && d.item === true && d.name === 'Ship Wand' && V.IT.SHIP_WAND === 366 && d.stack === 1 && typeof d.puse === 'function' && typeof d.ipaint === 'function');
  ok('...and no recipe makes it (creative only for now)', !V.RECIPES.some((r) => r.o === 366));
  const x0 = Math.floor(P.x) - 10, z0 = Math.floor(P.z) - 10;
  let top = 79; while (top > 0 && !V.solidAt(x0 + 1, top, z0 + 1)) top--;
  const y0 = top + 10, box = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { V.setBlock(x0 + i, y0 + j, z0 + k, B.STONE); box.push([x0 + i, y0 + j, z0 + k]); }
  const use = (x, y, z, sneak) => { P.sneak = !!sneak; const r = d.puse({ id: 366, count: 1 }, x == null ? null : { x, y, z }, 0.016, true); P.sneak = false; return r; };
  const said = () => V.SHIPS.said || '', n0 = V.SHIPS.list.length;
  const r1 = use(x0, y0, z0);
  ok('a right-click on a block sets the first corner, drawn as a 1x1x1 box (' + said() + ')', r1 === true && String(S.a) === String([x0, y0, z0]) && S.b === null && !!S.mesh && S.mesh.visible && Math.abs(S.mesh.scale.x - 1.04) < 1e-9 && /first corner/.test(said()));
  use(x0 + 2, y0 + 2, z0 + 2);
  ok('a right-click on another sets the opposite corner, says the size and draws the box (' + said() + ')', String(S.b) === String([x0 + 2, y0 + 2, z0 + 2]) && /3 x 3 x 3 box/.test(said()) && [S.mesh.scale.x, S.mesh.scale.y, S.mesh.scale.z].every((v) => Math.abs(v - 3.04) < 1e-9) && Math.abs(S.mesh.position.x - (x0 + 1.5)) < 1e-9);
  use(x0 + 6, y0, z0);
  ok('a right-click outside the box starts a new one', String(S.a) === String([x0 + 6, y0, z0]) && S.b === null && V.SHIPS.list.length === n0);
  use(x0 + 6 + 64, y0, z0);
  ok('an opposite corner making a side over 64 is refused and the first corner kept (' + said() + ')', /Too big/.test(said()) && S.b === null && String(S.a) === String([x0 + 6, y0, z0]));
  use(null, null, null, true);
  ok('sneak + right-click clears the box', S.a === null && S.b === null && !S.mesh.visible);
  /* a chest in the box: refused, nothing moves */
  const cx = x0 + 1, cy = y0 + 4, cz = z0 + 1; V.setBlock(cx, cy, cz, B.CHEST); V.ensureBE(cx, cy, cz, 'chest');
  use(cx, cy, cz); use(cx + 1, cy, cz); use(cx, cy, cz);
  ok('a box holding a chest is not lifted, and says why (' + said() + ')', /contents/.test(said()) && V.SHIPS.list.length === n0 && V.getBlock(cx, cy, cz) === B.CHEST && !!S.b);
  use(x0, y0, z0); use(x0 + 2, y0 + 2, z0 + 2); use(x0 + 1, y0 + 1, z0 + 1);
  const s = V.SHIPS.list[V.SHIPS.list.length - 1];
  ok('a right-click inside the box lifts it into a ship of 27 blocks, leaves air and clears the box (' + said() + ')', V.SHIPS.list.length === n0 + 1 && s.n === 27 && box.every(([x, y, z]) => V.getBlock(x, y, z) === B.AIR) && S.a === null && !S.mesh.visible && /27 blocks/.test(said()));
  /* the whole path: the wand held, a right-click aimed at the ground under the player */
  let gy = 79; const gx = Math.floor(P.x), gz = Math.floor(P.z); while (gy > 0 && !V.solidAt(gx, gy, gz)) gy--;
  P.x = gx + 0.5; P.z = gz + 0.5; P.y = gy + 1; P.vx = P.vy = P.vz = 0; P.pitch = -1.55; P.sneak = false;
  const held = P.inv[P.sel]; P.inv[P.sel] = { id: 366, count: 1 };
  const doUse = V.doUse();   /* the export hands out the function */
  V.MB.r = false; doUse(0.016); V.MB.r = true; doUse(0.016); V.MB.r = false;
  ok('held and right-clicked at the ground, the wand sets its first corner there (through doUse)', String(S.a) === String([gx, gy, gz]));
  P.inv[P.sel] = held;
  V.shipClearAll();
  ok('clearing the ships (a new world, a load) clears the wand\'s box too', S.a === null && !S.mesh.visible);
}

/* 6: the Helm (sh_helm.js) */
step(40);
{ const B = V.B, d = V.DEFS[217], R = V.SHP_RIGID, K = V.KEY, C = V.crCore(), T = ['sh_helm_t', 'sh_helm_s', 'sh_helm_b'];
  const t0 = C.Tl.cr_c2b + 1;
  ok('the Helm is block 217 (B.SHIP_HELM), solid, axe; its three tiles come after every other boot tile and resolve', !!d && !d.item && d.name === 'Helm' && B.SHIP_HELM === 217 && d.solid !== false && d.toolClass === 'axe' &&
    T.every((n, i) => C.Tl[n] === t0 + i) && C.tn === t0 + 3 + V.SHIP_MAG.tiles.length && !!d._t && d._t.top === C.Tl.sh_helm_t && d._t.side === C.Tl.sh_helm_s && d._t.bot === C.Tl.sh_helm_b);
  ok('...and no recipe makes it (creative only for now)', !V.RECIPES.some((r) => r.o === 217));
  const P0 = V.P, x0 = Math.floor(P0.x) + 8, z0 = Math.floor(P0.z) + 8;
  let top = 79; while (top > 0 && !V.solidAt(x0 + 1, top, z0 + 1)) top--;
  const y0 = top + 10;
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) V.setBlock(x0 + i, y0, z0 + k, B.PLANK_O);
  V.setBlock(x0 + 1, y0 + 1, z0 + 1, B.SHIP_HELM);
  const s = V.shipLift(x0, y0, z0, x0 + 2, y0 + 1, z0 + 2).ship, b = () => s.body, yA = b().x.y;
  step(120);
  ok('a ship with a Helm aboard (counted: ' + s.helms + ') hovers where it was lifted (120 frames, moved ' + (b().x.y - yA).toFixed(3) + ')', s.helms === 1 && Math.abs(b().x.y - yA) < 0.05);
  /* stand on the Helm, look straight down at it, right-click */
  const helmAt = () => R.toWorld(b(), R.v3(1.5, 2.5, 1.5));
  const aim = () => { const P = V.P, h = helmAt(); P.x = h.x; P.y = h.y + 0.5; P.z = h.z; P.vx = P.vy = P.vz = 0; P.pitch = -1.55; P.sneak = false; };
  const doUse = V.doUse(), click = () => { V.MB.r = false; doUse(0.016); V.MB.r = true; doUse(0.016); V.MB.r = false; };
  const held = V.P.inv[V.P.sel]; V.P.inv[V.P.sel] = null;
  aim(); V.P.yaw = 0; click();
  const said = () => V.SHIPS.said || '';
  ok('right-clicking the Helm takes it: a helm ride, the ship its own (' + said() + ')', !!V.P.ride && V.P.ride.t === 'helm' && V.SHIPS.pilot === V.P.ride && V.P.ride.ship === s && /take the Helm/.test(said()));
  const seat = () => { const p = R.toWorld(b(), V.SHIPS.pilot.lp); return Math.hypot(p.x - V.P.x, p.y - V.P.y, p.z - V.P.z); };
  const hold = (k, n) => { K[k] = true; step(n); K[k] = false; };
  let p0 = { ...b().x }; hold('KeyW', 60);
  ok('W at yaw 0 moves the ship -z (' + (b().x.z - p0.z).toFixed(2) + ' z, ' + (b().x.x - p0.x).toFixed(2) + ' x), the pilot on its seat (' + seat().toExponential(1) + ' off)', b().x.z - p0.z < -4 && Math.abs(b().x.x - p0.x) < 0.5 && seat() < 1e-6);
  step(80); p0 = { ...b().x }; V.P.yaw = Math.PI / 2; hold('KeyW', 40); V.P.yaw = 0;
  ok('...and at yaw 90 degrees it moves -x (' + (b().x.x - p0.x).toFixed(2) + ' x, ' + (b().x.z - p0.z).toFixed(2) + ' z)', b().x.x - p0.x < -3 && Math.abs(b().x.z - p0.z) < 2);
  p0 = { ...b().x }; hold('Space', 40);
  ok('Space lifts it (' + (b().x.y - p0.y).toFixed(2) + ' up)', b().x.y - p0.y > 1.5);
  p0 = { ...b().x }; hold('ShiftLeft', 40);
  ok('Shift sinks it (' + (b().x.y - p0.y).toFixed(2) + '), and the pilot stays at the Helm', b().x.y - p0.y < -1.5 && !!V.P.ride && V.P.ride.t === 'helm');
  const hy0 = V.shipHeading(b().q), yaw0 = V.P.yaw; hold('KeyA', 40);
  const dh = V.shipHeading(b().q) - hy0;
  ok('A turns the ship left (' + dh.toFixed(2) + ' rad) and the pilot\'s yaw with it (' + (V.P.yaw - yaw0).toFixed(2) + ')', dh > 0.4 && Math.abs((V.P.yaw - yaw0) - dh) < 1e-6 && seat() < 1e-6);
  b().q = R.qaxis(R.v3(1, 0, 1), 0.4); R.wake(b()); step(90);
  ok('let go of the keys, tipped 0.4 rad, it stops and rights itself (speed ' + Math.hypot(b().v.x, b().v.y, b().v.z).toFixed(3) + ', tilt ' + Math.acos(Math.min(1, R.qrot(b().q, R.v3(0, 1, 0)).y)).toFixed(3) + ' rad)',
    Math.hypot(b().v.x, b().v.y, b().v.z) < 0.5 && R.qrot(b().q, R.v3(0, 1, 0)).y > 0.99);
  click();
  ok('letting go in the air is refused, saying why (' + said() + ')', !V.shipHelmLanded() && /Land first/.test(said()) && !!V.P.ride && V.SHIPS.pilot === V.P.ride);
  K.ShiftLeft = true; let f = 0; for (; f < 600 && !V.shipHelmLanded(); f++) step(1); K.ShiftLeft = false;
  click();
  ok('brought down within 3 blocks of the ground (' + f + ' frames), letting go works', V.P.ride === null && V.SHIPS.pilot === null && /let go/.test(said()));
  aim(); click();
  ok('taking it again, then clearing the ships (a new world, a load) drops the pilot', V.P.ride && V.P.ride.t === 'helm' && (V.shipClearAll(), V.P.ride === null && V.SHIPS.pilot === null));
  V.P.inv[V.P.sel] = held;
}

/* 7: standing aboard, the Floor Magnet (sh_magnet.js) */
step(40);
{ const B = V.B, d = V.DEFS[218], R = V.SHP_RIGID, K = V.KEY, C = V.crCore();
  ok('the Floor Magnet is block 218 (B.SHIP_MAGNET), solid, pick; its two tiles come right after the Helm\'s and resolve; no recipe',
    !!d && !d.item && d.name === 'Floor Magnet' && B.SHIP_MAGNET === 218 && d.solid !== false && d.toolClass === 'pick' &&
    C.Tl.sh_mag_t === C.Tl.sh_helm_b + 1 && C.Tl.sh_mag_s === C.Tl.sh_helm_b + 2 && C.tn === C.Tl.sh_mag_s + 1 &&
    !!d._t && d._t.top === C.Tl.sh_mag_t && d._t.side === C.Tl.sh_mag_s && !V.RECIPES.some((r) => r.o === 218));
  const P0 = V.P, x0 = Math.floor(P0.x) - 12, z0 = Math.floor(P0.z) + 6;
  let top = 79; for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) { let t = 79; while (t > 0 && !V.solidAt(x0 + i, t, z0 + k)) t--; top = Math.max(top === 79 ? 0 : top, t); }
  const y0 = top + 10;
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) V.setBlock(x0 + i, y0, z0 + k, B.PLANK_O);
  V.setBlock(x0 + 2, y0 + 1, z0 + 2, B.SHIP_HELM); V.setBlock(x0, y0 + 1, z0, B.SHIP_MAGNET);
  const s = V.shipLift(x0, y0, z0, x0 + 4, y0 + 1, z0 + 4).ship, b = () => s.body, f = V.shipMagField(s);
  ok('its ship has a field: one magnet, the blocks\' box 2 wider each side, 3 taller, 1 below (' + f.lo + ' / ' + f.hi + ')',
    f.mags === 1 && String(f.lo) === '-2,0,-2' && String(f.hi) === '7,6,7');
  const put = (gx, gy, gz, yaw) => { const p = R.toWorld(b(), R.v3(gx, gy, gz)), P = V.P; P.x = p.x; P.y = p.y; P.z = p.z; P.vx = P.vy = P.vz = 0; P.yaw = yaw; P.pitch = 0; P.sneak = false; P.onGround = false; };
  const lp = () => R.toShip(b(), R.v3(V.P.x, V.P.y, V.P.z)), A = () => V.SHIPS.aboard;
  const hold = (k, n) => { K[k] = true; step(n); K[k] = false; };
  put(2.5, 2.3, 4.5, 0); step(30);
  ok('put on the deck, the player stands on it, aboard (feet at ship y ' + lp().y.toFixed(4) + ')', !!A() && A().ship === s && V.P.onGround && Math.abs(lp().y - 2) < 1e-3);
  hold('KeyW', 60);
  ok('walking ahead (yaw 0, ship -z), the Helm on the deck stops them (ship z ' + lp().z.toFixed(4) + ')', !!A() && Math.abs(lp().z - 3.3) < 0.01 && Math.abs(lp().x - 2.5) < 0.01);
  let l0 = lp(), w0 = { x: V.P.x, y: V.P.y, z: V.P.z };
  b().x = R.v3(b().x.x + 3, b().x.y + 1, b().x.z); R.wake(b()); step(1);
  ok('the ship moved 3 east and 1 up: the player went with it (' + (V.P.x - w0.x).toFixed(3) + ', ' + (V.P.y - w0.y).toFixed(3) + '), keeping their place aboard',
    Math.abs(V.P.x - w0.x - 3) < 0.05 && Math.abs(V.P.y - w0.y - 1) < 0.05 && Math.hypot(lp().x - l0.x, lp().y - l0.y, lp().z - l0.z) < 0.02);
  step(30); l0 = lp(); const yaw0 = V.P.yaw, hy0 = V.shipHeading(b().q);
  b().q = R.qaxis(R.v3(0, 1, 0), 0.5); R.wake(b()); step(1);
  const dh = V.shipHeading(b().q) - hy0;
  ok('the ship turned ' + dh.toFixed(3) + ' rad: the player turned with it (' + (V.P.yaw - yaw0).toFixed(3) + ') and kept their place aboard',
    Math.abs(dh - 0.5) < 0.05 && Math.abs((V.P.yaw - yaw0) - dh) < 1e-6 && Math.hypot(lp().x - l0.x, lp().y - l0.y, lp().z - l0.z) < 0.02);
  step(30);
  /* the Helm: taking it from the deck, and letting go in the air with a magnet aboard */
  const helmTop = () => R.toWorld(b(), R.v3(2.5, 3.0, 2.5)), doUse = V.doUse(), click = () => { V.MB.r = false; doUse(0.016); V.MB.r = true; doUse(0.016); V.MB.r = false; };
  const held = V.P.inv[V.P.sel]; V.P.inv[V.P.sel] = null;
  { const h = helmTop(), P = V.P; P.x = h.x; P.y = h.y; P.z = h.z; P.vx = P.vy = P.vz = 0; P.pitch = -1.55; }
  click(); step(2);
  ok('taking the Helm from aboard: a helm ride, and no longer standing aboard', !!V.P.ride && V.P.ride.t === 'helm' && A() === null);
  click(); step(30);
  ok('in the air, with a Floor Magnet aboard, letting go works (' + (V.SHIPS.said || '') + '), and they stand on the Helm, aboard (ship y ' + lp().y.toFixed(3) + ')',
    !V.shipHelmLanded() && V.P.ride === null && /let go/.test(V.SHIPS.said || '') && !!A() && Math.abs(lp().y - 3) < 1e-3);
  V.P.inv[V.P.sel] = held;
  /* velocity: the ship's taken off on the way in, given back on the way out */
  { V.SHIPS.aboard = null; put(2.5, 2.01, 4.5, 0); b().v = R.v3(6, 0, 0); V.P.vx = 6;
    const inn = V.shipMoveAboard(0.016), rel = V.P.vx; V.shipAboardLeave(); const out = V.P.vx;
    ok('boarding a ship moving at 6 with its speed leaves the player still against it (' + rel.toFixed(2) + '); leaving gives the 6 back (' + out.toFixed(2) + ')',
      inn && Math.abs(rel) < 0.1 && Math.abs(out - 6) < 0.1 && V.SHIPS.aboard === null);
    b().v = R.v3(0, 0, 0); V.P.vx = 0; step(20); }
  /* walking off the edge */
  put(2.5, 2.0, 4.5, V.shipHeading(b().q) + Math.PI); step(10); hold('KeyW', 40); step(40);
  ok('walking off the deck\'s edge, they fall out of the field (ship y ' + lp().y.toFixed(2) + ') and are no longer aboard', A() === null && lp().y < -1);
  /* no magnet, no field */
  const xa = x0 + 10;
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) V.setBlock(xa + i, y0, z0 + k, B.PLANK_O);
  V.setBlock(xa + 1, y0 + 1, z0 + 1, B.SHIP_HELM);
  const s2 = V.shipLift(xa, y0, z0, xa + 2, y0 + 1, z0 + 2).ship; step(20);
  { const p = R.toWorld(s2.body, R.v3(0.5, 2.3, 0.5)), P = V.P; P.x = p.x; P.y = p.y; P.z = p.z; P.vx = P.vy = P.vz = 0; }
  const yTop = R.toWorld(s2.body, R.v3(0.5, 2, 0.5)).y; step(30);
  ok('a ship with no Floor Magnet has no field: the player falls through its deck (' + (V.P.y - yTop).toFixed(2) + ' below)', V.shipMagField(s2).mags === 0 && A() === null && V.P.y < yTop - 1);
  /* a magnet ship with no Helm falls and lands with the player on it: carried by the physics step, no fall damage */
  const xb = x0 + 20;
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) V.setBlock(xb + i, y0, z0 + k, B.STONE);
  V.setBlock(xb + 2, y0 + 1, z0 + 2, B.SHIP_MAGNET);
  const s3 = V.shipLift(xb, y0, z0, xb + 2, y0 + 1, z0 + 2).ship;
  { const p = R.toWorld(s3.body, R.v3(1.0, 2.0, 1.0)), P = V.P; P.x = p.x; P.y = p.y; P.z = p.z; P.vx = P.vy = P.vz = 0; }
  const hp0 = V.P.hp, yS = s3.body.x.y; let fr = 0; for (; fr < 600 && !(s3.body.asleep && fr > 30); fr++) step(1);
  const l3 = R.toShip(s3.body, R.v3(V.P.x, V.P.y, V.P.z));
  ok('a magnet ship with no Helm falls ' + (yS - s3.body.x.y).toFixed(1) + ' and lands (' + fr + ' frames) with the player standing on it the whole way (ship y ' + l3.y.toFixed(4) + ', hp ' + hp0 + ' to ' + V.P.hp + ')',
    yS - s3.body.x.y > 5 && s3.body.asleep && !!A() && A().ship === s3 && Math.abs(l3.y - 2) < 1e-3 && V.P.hp === hp0);
  put(2.5, 2.3, 1.5, 0); step(20);
  ok('back aboard, clearing the ships (a new world, a load) ends it', !!A() && (V.shipClearAll(), A() === null));
}

/* 8: a save made aboard: after the load the player stands on the same place on the deck of the loaded ship */
step(20);
{ const B = V.B, rt = (o) => JSON.parse(JSON.stringify(o)), P0 = V.P, x0 = Math.floor(P0.x) - 12, z0 = Math.floor(P0.z) + 16;
  let top = 0; for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) { let t = 75; while (t > 0 && !V.solidAt(x0 + i, t, z0 + k)) t--; top = Math.max(top, t); }
  const y0 = top + 10;
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) V.setBlock(x0 + i, y0, z0 + k, B.PLANK_O);
  V.setBlock(x0 + 2, y0 + 1, z0 + 2, B.SHIP_HELM); V.setBlock(x0, y0 + 1, z0, B.SHIP_MAGNET);
  const s = V.shipLift(x0, y0, z0, x0 + 4, y0 + 1, z0 + 4).ship;
  s.body.q = R.qaxis(R.v3(0, 1, 0), 0.6); R.wake(s.body);
  { const p = R.toWorld(s.body, R.v3(2.5, 2.01, 4.5)), P = V.P; P.x = p.x; P.y = p.y; P.z = p.z; P.vx = P.vy = P.vz = 0; }
  step(40);
  const here = () => { const S = V.SHIPS.list[0], l = R.toShip(S.body, R.v3(V.P.x, V.P.y, V.P.z)); return { S, l, y: V.P.y, a: V.SHIPS.aboard }; };
  const h0 = here(), hp0 = V.P.hp;
  ok('standing on a turned Helm ship with a Floor Magnet before the save (ship y ' + h0.l.y.toFixed(4) + ')', !!h0.a && h0.a.ship === s && V.P.onGround && Math.abs(h0.l.y - 2) < 1e-3);
  V.applySave(rt(V.snapshot('s8'))); step(60);
  const h1 = here(), d = Math.hypot(h1.l.x - h0.l.x, h1.l.y - h0.l.y, h1.l.z - h0.l.z);  ok('after the save loads, the player stands on the loaded ship at the same place (' + d.toFixed(4) + ' away), the same height, unhurt',
    V.SHIPS.list.length === 1 && h1.S !== s && !!h1.a && h1.a.ship === h1.S && V.P.onGround && d < 0.02 && Math.abs(h1.y - h0.y) < 0.02 && V.P.hp >= hp0);
  V.shipClearAll();
}

/* 9: the ground beside a ship: standing on the world's ground inside a landed, turned magnet ship's field, the player stands on
   that ground (the world's blocks collide in world space, not through the ship's grid) */
step(20);
{ const B = V.B, P0 = V.P, x0 = Math.floor(P0.x) - 12, z0 = Math.floor(P0.z) + 30;
  let top = 0; for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) { let t = 75; while (t > 0 && !V.solidAt(x0 + i, t, z0 + k)) t--; top = Math.max(top, t); }
  const y0 = top + 4;
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) V.setBlock(x0 + i, y0, z0 + k, B.STONE);
  V.setBlock(x0, y0 + 1, z0, B.SHIP_MAGNET);
  const s = V.shipLift(x0, y0, z0, x0 + 4, y0 + 1, z0 + 4).ship;
  s.body.q = R.qaxis(R.v3(0, 1, 0), 0.5); R.wake(s.body);
  let fr = 0; for (; fr < 600 && !(s.body.asleep && fr > 30); fr++) step(1);
  const res = [];
  for (const g of [[-1.0, 2.5], [2.5, -1.2], [2.5, 6.3], [6.2, 2.5], [-1.3, -1.3]]) {
    const p = R.toWorld(s.body, R.v3(g[0], 3.5, g[1])), P = V.P;
    let t = 75; while (t > 0 && !V.solidAt(Math.floor(p.x), t, Math.floor(p.z))) t--;
    P.x = p.x; P.z = p.z; P.y = t + 3; P.vx = P.vy = P.vz = 0; V.SHIPS.aboard = null; step(60);
    let g0 = 0; for (const dx of [-P.hw, P.hw]) for (const dz of [-P.hw, P.hw]) { let u = Math.floor(P.y + 0.5); while (u > 0 && !V.solidAt(Math.floor(P.x + dx), u, Math.floor(P.z + dz))) u--; g0 = Math.max(g0, u + 1); }
    res.push({ g: g.join(','), a: !!V.SHIPS.aboard, on: P.onGround, d: +(P.y - g0).toFixed(3) });
  }
  const inF = res.filter((r) => r.a);
  ok('beside a landed, turned magnet ship (' + fr + ' frames to land), on the ground in its field the player stands on that ground, not in it: ' + JSON.stringify(res),
    s.body.asleep && inF.length >= 3 && res.every((r) => r.on && r.d > -0.002 && r.d < 0.01));
  /* sneaking to the edge of a hovering Helm ship's deck, nothing below: the ship's pass holds them on it */
  const xh = x0 + 12;
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) V.setBlock(xh + i, y0 + 8, z0 + k, B.STONE);
  V.setBlock(xh + 2, y0 + 9, z0 + 2, B.SHIP_HELM); V.setBlock(xh, y0 + 9, z0, B.SHIP_MAGNET);
  const sh = V.shipLift(xh, y0 + 8, z0, xh + 4, y0 + 9, z0 + 4).ship; sh.body.q = R.qaxis(R.v3(0, 1, 0), 0.5); R.wake(sh.body); step(20);
  { const p = R.toWorld(sh.body, R.v3(2.5, 2.01, 3.8)), P = V.P, K = V.KEY; P.x = p.x; P.y = p.y; P.z = p.z; P.vx = P.vy = P.vz = 0; P.yaw = V.shipHeading(sh.body.q) + Math.PI; V.SHIPS.aboard = null; step(20);
    K.ShiftLeft = true; step(3); K.KeyW = true; step(60); K.KeyW = false; K.ShiftLeft = false; step(3);
    const l = R.toShip(sh.body, R.v3(P.x, P.y, P.z));
    ok('sneaking to the edge of a hovering ship\'s deck, the player stops there, still on the deck (ship z ' + l.z.toFixed(3) + ', y ' + l.y.toFixed(3) + ')',
      !!V.SHIPS.aboard && V.SHIPS.aboard.ship === sh && P.onGround && Math.abs(l.y - 2) < 0.01 && l.z > 5 && l.z < 5.31); }
  V.shipClearAll();
}

/* 10: underfoot aboard: a trampoline, soul sand and ice on a turned, hovering Helm ship's deck work as on the ground */
step(20);
{ const B = V.B, P0 = V.P, x0 = Math.floor(P0.x) - 12, z0 = Math.floor(P0.z) + 44;
  let top = 0; for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) { let t = 75; while (t > 0 && !V.solidAt(x0 + i, t, z0 + k)) t--; top = Math.max(top, t); }
  const y0 = top + 14;
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) V.setBlock(x0 + i, y0, z0 + k, B.STONE);
  V.setBlock(x0 + 1, y0, z0 + 3, B.TRAMP); V.setBlock(x0 + 3, y0, z0 + 1, B.SOULSAND); V.setBlock(x0 + 3, y0, z0 + 3, B.ICE);
  V.setBlock(x0 + 2, y0 + 1, z0 + 2, B.SHIP_HELM); V.setBlock(x0, y0 + 1, z0, B.SHIP_MAGNET);
  const s = V.shipLift(x0, y0, z0, x0 + 4, y0 + 1, z0 + 4).ship; s.body.q = R.qaxis(R.v3(0, 1, 0), 0.5); R.wake(s.body); step(20);
  const put = (x, y, z) => { const p = R.toWorld(s.body, R.v3(x, y, z)), P = V.P; P.x = p.x; P.y = p.y; P.z = p.z; P.vx = P.vy = P.vz = 0; V.SHIPS.aboard = null; };
  const lp = () => R.toShip(s.body, R.v3(V.P.x, V.P.y, V.P.z));
  put(3.5, 2.01, 3.5); step(10);
  ok('standing aboard on the deck\'s ice, the block underfoot is the ship\'s ice, not the world below', !!V.SHIPS.aboard && V.shipFootGet(undefined, 0.5) === B.ICE && V.shipFootGet(undefined, 1) === B.ICE);
  /* soul sand slows the walk as on the ground */
  const walk = (x, z) => { put(x, 2.01, z); V.P.yaw = V.shipHeading(s.body.q) + Math.PI / 2; step(10); const a = lp(); V.KEY.KeyW = true; step(12); V.KEY.KeyW = false; const c = lp(); step(10); return Math.hypot(c.x - a.x, c.z - a.z); };
  const dStone = walk(1.5, 1.5), dSoul = walk(3.5, 1.5);
  ok('walking on the deck\'s soul sand is slower than on its stone (' + dSoul.toFixed(3) + ' against ' + dStone.toFixed(3) + ')', dStone > 0.5 && dSoul < dStone * 0.75);
  /* a trampoline bounces a fall onto it, unhurt */
  const hp0 = V.P.hp; put(1.5, 9, 3.5); let up = 0, landed = false;
  for (let f = 0; f < 120; f++) { step(1); if (V.SHIPS.aboard && V.P.vy > up) up = V.P.vy; if (up > 0) landed = true; }
  ok('a fall onto the deck\'s trampoline bounces (up at ' + up.toFixed(2) + '), unhurt (hp ' + hp0 + ' to ' + V.P.hp + ')', landed && up >= 9 && V.P.hp >= hp0);
  V.shipClearAll();
}

/* 11: a save made aboard a moving ship: after the load the ship carries the player at once, and they do not slide on its deck */
step(20);
{ const B = V.B, rt = (o) => JSON.parse(JSON.stringify(o)), P0 = V.P, x0 = Math.floor(P0.x) - 12, z0 = Math.floor(P0.z) + 58;
  let top = 0; for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) { let t = 75; while (t > 0 && !V.solidAt(x0 + i, t, z0 + k)) t--; top = Math.max(top, t); }
  const y0 = top + 12;
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) V.setBlock(x0 + i, y0, z0 + k, B.PLANK_O);
  V.setBlock(x0 + 2, y0 + 1, z0 + 2, B.SHIP_HELM); V.setBlock(x0, y0 + 1, z0, B.SHIP_MAGNET);
  const s = V.shipLift(x0, y0, z0, x0 + 4, y0 + 1, z0 + 4).ship; s.body.q = R.qaxis(R.v3(0, 1, 0), 0.4); R.wake(s.body); step(20);
  { const p = R.toWorld(s.body, R.v3(3.5, 2.01, 3.5)), P = V.P; P.x = p.x; P.y = p.y; P.z = p.z; P.vx = P.vy = P.vz = 0; V.SHIPS.aboard = null; }
  step(20); s.body.v = R.v3(8, 0, 0); R.wake(s.body); step(1);
  const lp = (S) => R.toShip(S.body, R.v3(V.P.x, V.P.y, V.P.z)), l0 = lp(s), v0 = s.body.v.x;
  V.applySave(rt(V.snapshot('s11')));
  const S = V.SHIPS.list[0], vl = S.body.v.x; step(20);
  const l1 = lp(S), d = Math.hypot(l1.x - l0.x, l1.z - l0.z);
  ok('saved aboard a ship moving at ' + v0.toFixed(1) + ' (loaded at ' + vl.toFixed(1) + '), the player is aboard from the load and stays put on its deck (' + d.toFixed(3) + ' away, ship y ' + l1.y.toFixed(3) + ')',
    v0 > 4 && Math.abs(vl - v0) < 1e-6 && !!V.SHIPS.aboard && V.SHIPS.aboard.ship === S && d < 0.02 && Math.abs(l1.y - 2) < 0.01);
  V.shipClearAll();
}

boot.done ? boot.done() : null;
