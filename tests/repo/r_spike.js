// r_spike: the Void Mode physics spike's custom rigid body (tools/spike/rigid.mjs, docs/VOID_MODE_SPIKE.md), on toy worlds with
// no game boot: the shape's corners, the way out of a solid cell, a tilted plate and a 16-cube coming to rest on a floor at
// the right height, a ship at 240 blocks a second stopped by a one-block wall (the substeps), free flight keeping its
// speed, ship coordinates to world and back, the way out of a cell chosen by a corner's motion, warm starting (a tall tower stands still), sleep (a body at rest stops
// costing anything until wake), split-impulse position correction and edge contacts (cubes at rest on gentle stairs), and ship against ship (the broadphase, the narrowphase and the world step's one solve). The game-world runs are tools/spike/ship.mjs (not part of any tier).
// node tests/repo/r_spike.js
// Last line "N passed, M failed".
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

(async () => {
  const R = await import(pathToFileURL(path.join(P.TOOLS, 'spike', 'rigid.mjs')).href);
  const plate = []; for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) plate.push([i, 0, k]);
  const cube = n => { const c = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) c.push([i, j, k]); return c; };
  const floor = (x, y) => y < 10;

  /* the shape */
  const sp = R.shape(plate);
  ok('a 5x1x5 plate has 72 surface corners, its centre of mass mid-plate, mass 25',
    sp.pts.length === 72 && Math.abs(sp.com.x - 2.5) < 1e-12 && Math.abs(sp.com.y - 0.5) < 1e-12 && sp.mass === 25);
  ok('a 4-cube leaves out the one corner only its 8 buried voxels share: 124 of the 5x5x5 lattice', R.shape(cube(4)).pts.length === 124);

  /* the way out of a solid cell */
  const p1 = R.pen(floor, R.v3(0.5, 9.8, 0.5));
  ok('pen: a point 0.2 under the floor top leaves upward, 0.2 deep', !!p1 && p1.n && p1.n.y === 1 && Math.abs(p1.d - 0.2) < 1e-9);
  ok('pen: a point in the open is null', R.pen(floor, R.v3(0.5, 10.2, 0.5)) === null);
  const all = () => true, b0 = R.pen(all, R.v3(0.5, 0.5, 0.5));
  ok('pen: a point with no open face next to it is buried (no normal)', !!b0 && b0.n === null);

  /* the way out, chosen by the corner's motion: a corner on a cell's side boundary (x 18.0) falling into a step top took the
     riser beside it (depth 0) as its way out, so ships landing on a step's edge were pushed sideways */
  const steps = (x, y) => y < 10 + Math.floor(x / 2), q = R.v3(18, 18.9, 0.5);
  ok('pen: the nearest open face of a corner on the side boundary of a step is the riser (-x, depth 0)', R.pen(steps, q).n.x === -1 && R.pen(steps, q).d === 0);
  const e1 = R.penFrom(steps, q, R.v3(18, 19.1, 0.5), 0), e2 = R.penFrom(steps, q, null, 3);
  ok('pen: the same corner, having come in through the step top, leaves up (depth 0.1)', e1.n.y === 1 && e1.f === 3 && Math.abs(e1.d - 0.1) < 1e-9);
  ok('pen: a corner that held the top face the substep before keeps it', e2.n.y === 1 && e2.f === 3);
  { const sh = R.shape(cube(4)), b = R.body(sh, R.v3(20, 30, 0)); let hit = -1, vx = 0;
    for (let f = 0; f < 120; f++) { R.step(b, steps, 1 / 60, { sleep: 0 }); if (hit < 0 && b.contacts) hit = f; if (hit >= 0 && f < hit + 30) vx = Math.max(vx, Math.abs(b.v.x)); }
    ok('a level 4-cube landing on a step edge of a 1:2 staircase is not thrown sideways (' + vx.toFixed(1) + ' blocks/s at most)', hit > 0 && vx < 10); }

  /* split impulse: pushing a corner out of a step through the real velocity left that push in the ship as speed, so a cube
     resting on one or two step edges was kicked over them and rolled on down the stairs */
  const lean = (n, run, opts) => { const st = (x, y) => y < 10 + Math.floor(x / run), a = Math.atan(1 / run), x0 = 80;
    const b = R.body(R.shape(cube(n)), R.v3(x0, 10 + x0 / run + n / 2 / Math.cos(a) + 0.6, 8), R.qaxis(R.v3(0, 0, 1), a));
    for (let f = 0; f < 600; f++) R.step(b, st, 1 / 60, { sleep: 0, ...opts });
    let riser = 0, sat = 0, tot = 0; const C = b.cbuf;
    for (let c = 0; c < b.contacts; c++) { const o = c * R.CS; if (C[o + 3] < -0.9) riser++; if (C[o + 16] > 0) { tot++; if (Math.hypot(C[o + 17], C[o + 18]) > 0.499 * C[o + 16]) sat++; } }
    return { slid: x0 - b.x.x, v: Math.hypot(b.v.x, b.v.y, b.v.z) + Math.hypot(b.w.x, b.w.y, b.w.z), riser, sat, tot }; };
  { const r = lean(4, 4, {});
    ok('split impulse: a 4-cube set down along 1:4 stairs comes to rest within 20 blocks (' + r.slid.toFixed(1) + ' blocks, ' + r.v.toFixed(3) + ' blocks/s at 10 s)', r.v < 0.01 && Math.abs(r.slid) < 20); }
  /* edge contacts: a corner of a flat ship face pressed onto a step edge takes the face normal, not the riser beside it, which
     points downhill and held a 16-cube on 1:4 stairs up by friction at its limit */
  { const r = lean(16, 4, {});
    ok('edge contacts: a 16-cube resting on 1:4 stairs is held by step tops, not risers (' + r.riser + ' riser contacts, friction at its limit on ' + r.sat + ' of ' + r.tot + ')',
      r.v < 0.01 && r.riser <= 2 && r.sat < 0.6 * r.tot); }

  /* coming to rest */
  { const b = R.body(sp, R.v3(0, 15, 0), R.qaxis(R.v3(1, 0, 1), 0.3)); let deep = 0;
    for (let f = 0; f < 300; f++) { R.step(b, floor, 1 / 60, { sleep: 0 }); for (const l of sp.pts) { const h = R.pen(floor, R.worldPoint(b, l)); if (h) deep = Math.max(deep, h.d); } }
    const v = Math.hypot(b.v.x, b.v.y, b.v.z), w = Math.hypot(b.w.x, b.w.y, b.w.z);
    ok('a tilted plate dropped 5 blocks rests flat on the floor (centre 10.5), still, sinking under 0.2 on landing (' + b.x.y.toFixed(3) + ', ' + deep.toFixed(3) + ')',
      Math.abs(b.x.y - 10.5) < 0.02 && v < 0.01 && w < 0.01 && deep < 0.2); }
  { const sh = R.shape(cube(16)), b = R.body(sh, R.v3(0, 30, 0), R.qaxis(R.v3(1, 0, 0.5), 0.25));
    for (let f = 0; f < 900; f++) R.step(b, floor, 1 / 60, { sleep: 0 });
    ok('a turned 16-cube (4096 voxels) comes to rest on its face (centre 18)', Math.abs(b.x.y - 18) < 0.02 && Math.hypot(b.v.x, b.v.y, b.v.z) < 0.01); }

  /* no tunnelling */
  { const wall = x => x === 20, b = R.body(sp, R.v3(0, 5, 2.5)); b.v = R.v3(240, 0, 0); let front = -1e9, n = 0;
    for (let f = 0; f < 120; f++) { R.step(b, wall, 1 / 60, { g: 0 }); n = Math.max(n, b.substeps); for (const l of sp.pts) front = Math.max(front, R.worldPoint(b, l).x); }
    ok('at 240 blocks a second (4 a frame) a one-block wall stops the ship: no corner past x 20.3 (' + front.toFixed(3) + '), ' + n + ' substeps a frame',
      front < 20.3 && b.x.x < 20 && n >= 16); }

  /* free flight */
  { const b = R.body(sp, R.v3(0, 0, 0)); b.v = R.v3(3, 1, -2); b.w = R.v3(0.4, 0.9, 0.2);
    for (let f = 0; f < 600; f++) R.step(b, () => false, 1 / 60, { g: 0 });
    const qn = Math.hypot(b.q.w, b.q.x, b.q.y, b.q.z);
    ok('in empty space the ship keeps its speed and its rotation stays a unit quaternion',
      Math.abs(b.v.x - 3) < 1e-12 && Math.abs(b.v.y - 1) < 1e-12 && Math.abs(b.v.z + 2) < 1e-12 && Math.abs(qn - 1) < 1e-9 && Math.abs(b.x.x - 30) < 1e-9); }

  /* ship coordinates */
  { const b = R.body(sp, R.v3(100, 40, -7), R.qaxis(R.v3(0.3, 1, -0.2), 2.1)), p = R.v3(1.25, 1.0, 3.5);
    const back = R.toShip(b, R.toWorld(b, p)), src = R.shipSource(sp, 7, 0);
    ok('ship coordinates to world and back give the same point', Math.hypot(back.x - p.x, back.y - p.y, back.z - p.z) < 1e-9);
    ok('the ship as a block source answers its own grid only', src.get(0, 0, 0) === 7 && src.get(4, 0, 4) === 7 && src.get(5, 0, 0) === 0 && src.get(0, 1, 0) === 0 && src.chunk(0, 0) === null); }

  /* warm starting: each corner keeps its impulse from the substep before, so a tall, narrow ship standing on its end is
     held still rather than nudged afresh every substep (without it this tower jitters at about 0.16 blocks a second) */
  { const sh = R.shape(cube(2).flatMap(([i, , k]) => Array.from({ length: 10 }, (_, j) => [i, j, k])).filter((c, n, a) => a.findIndex(d => d.join() === c.join()) === n));
    const b = R.body(sh, R.v3(1, 15.01, 1)); let maxv = 0;
    for (let f = 0; f < 900; f++) { R.step(b, floor, 1 / 60, { sleep: 0 }); if (f > 200) maxv = Math.max(maxv, Math.hypot(b.v.x, b.v.y, b.v.z) + Math.hypot(b.w.x, b.w.y, b.w.z)); }
    ok('warm starting: a 2x10x2 tower (' + sh.mass + ' voxels) standing on a floor stays still (' + maxv.toExponential(1) + ' blocks/s at most after frame 200)',
      sh.mass === 40 && maxv < 1e-3 && Math.abs(b.x.y - 15) < 0.02); }

  /* sleep */
  { const b = R.body(sp, R.v3(0, 12, 0)); let at = -1;
    for (let f = 0; f < 300 && at < 0; f++) { R.step(b, floor, 1 / 60); if (b.asleep) at = f; }
    ok('sleep: a plate at rest on a floor falls asleep (frame ' + at + ')', at > 0 && at < 300 && b.v.y === 0);
    const x = { ...b.x }, q = { ...b.q };
    for (let f = 0; f < 60; f++) R.step(b, () => false, 1 / 60);
    ok('sleep: a sleeping body does not move, even with the floor gone', b.asleep && b.x.x === x.x && b.x.y === x.y && b.x.z === x.z && b.q.w === q.w && b.contacts === 0);
    R.wake(b); for (let f = 0; f < 60; f++) R.step(b, () => false, 1 / 60);
    ok('sleep: wake(b) and it falls (' + b.x.y.toFixed(2) + ')', !b.asleep && b.x.y < x.y - 5); }

  /* ship against ship, the broadphase (broad.mjs): the pairs whose swept boxes overlap, as a brute-force check finds them */
  { const BP = await import(pathToFileURL(path.join(P.TOOLS, 'spike', 'broad.mjs')).href);
    let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const bs = Array.from({ length: 200 }, () => { const b = R.body(sp, R.v3(rnd() * 300, rnd() * 60, rnd() * 300)); b.v = R.v3((rnd() - 0.5) * 60, (rnd() - 0.5) * 20, (rnd() - 0.5) * 60); b.w = R.v3(rnd() - 0.5, 0, rnd() - 0.5); b.asleep = rnd() < 0.2; return b; });
    const bp = BP.broad(); let same = true, found = 0;
    for (let f = 0; f < 60; f++) { for (const b of bs) if (!b.asleep) { b.x.x += b.v.x / 60; b.x.y += b.v.y / 60; b.x.z += b.v.z / 60; }
      BP.pairs(bs, 1 / 60, bp); const B = bp.box, want = new Set(), got = new Set();
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (!(bs[i].asleep && bs[j].asleep) && [0, 1, 2].every(a => B[6 * j + a] <= B[6 * i + 3 + a] && B[6 * i + a] <= B[6 * j + 3 + a])) want.add(i + ',' + j);
      for (let k = 0; k < bp.n; k++) got.add(bp.out[2 * k] + ',' + bp.out[2 * k + 1]);
      found += got.size; if (want.size !== got.size || [...want].some(x => !got.has(x))) same = false; }
    ok('broadphase: 200 moving ships, 60 frames, the same pairs as brute force (' + found + ' in all)', same && found > 0);
    const a = R.body(sp, R.v3(0, 0, 0)), c = R.body(sp, R.v3(sp.radius * 2 + 3, 0, 0)); a.v = R.v3(240, 0, 0);
    const n0 = BP.pairs([a, c], 0).n, n1 = BP.pairs([a, c], 1 / 60).n;
    c.x.x = sp.radius; a.asleep = c.asleep = true; const n2 = BP.pairs([a, c], 1 / 60).n; c.asleep = false; const n3 = BP.pairs([a, c], 1 / 60).n;
    ok('broadphase: a ship at 240 blocks a second meets one 3 blocks beyond its reach within the frame (' + n0 + ' then ' + n1 + '); two asleep never pair, a sleeper and a waker do (' + n2 + ', ' + n3 + ')', n0 === 0 && n1 === 1 && n2 === 0 && n3 === 1); }

  /* ship against ship, the narrowphase: each ship's corners in the other's voxels, normals from b toward a */
  { const BP = await import(pathToFileURL(path.join(P.TOOLS, 'spike', 'broad.mjs')).href), c4 = R.shape(cube(4));
    const rows = r => Array.from({ length: r.n }, (_, k) => Array.from(r.out.slice(k * BP.NS, k * BP.NS + BP.NS)));
    const B = R.body(c4, R.v3(0, 0, 0), R.qaxis(R.v3(0, 0, 1), Math.PI / 2)), s = rows(BP.contacts(R.body(c4, R.v3(3.8, 0.4, 0.5)), B));
    ok('narrowphase: a 4-cube 0.2 into the side of another touches it with both ships corners (' + s.length + '), every one pushing +x 0.2 deep',
      s.length > 0 && s.every(c => Math.abs(c[3] - 1) < 1e-9 && Math.abs(c[6] - 0.2) < 1e-9) && s.some(c => Math.abs(c[0] - 1.8) < 1e-9) && s.some(c => Math.abs(c[0] - 2) < 1e-9));
    ok('narrowphase: 0.1 apart, no contacts', BP.contacts(R.body(c4, R.v3(4.1, 0.4, 0.5)), B).n === 0);
    const B3 = R.body(c4, R.v3(0, 0, 0), R.qaxis(R.v3(0, 1, 0), Math.PI / 2)), A3 = R.body(c4, R.v3(0.3, 2 + Math.SQRT2 * 2 - 0.1, 0.2), R.qaxis(R.v3(0, 0, 1), Math.PI / 4));
    const e = rows(BP.contacts(A3, B3));
    ok('narrowphase: a cube turned 45 degrees resting its edge 0.1 into a turned cube below: ' + e.length + ' contacts along the edge, pushing up 0.1',
      e.length === 4 && e.every(c => Math.abs(c[4] - 1) < 1e-9 && Math.abs(c[6] - 0.1) < 1e-9 && Math.abs(c[1] - 1.9) < 1e-9));
    /* an L (a bar with a post at one end) tells b's rotation from its inverse, which a cube cannot */
    const L = R.shape([...Array.from({ length: 16 }, (_, n) => [n % 8, (n >> 3) & 1, 0]), ...Array.from({ length: 16 }, (_, n) => [n % 8, (n >> 3) & 1, 1]), [7, 2, 0], [7, 2, 1], [7, 3, 0], [7, 3, 1]]);
    const BL = R.body(L, R.v3(0, 0, 0), R.qaxis(R.v3(0, 1, 0), Math.PI / 2)), top = R.toWorld(BL, R.v3(1.5, 2, 1));
    const l = rows(BP.contacts(R.body(R.shape(cube(2)), R.v3(top.x + 0.3, top.y + 0.9, top.z)), BL));
    ok('narrowphase: a 2-cube resting 0.1 into the top of a turned L, far from its post: ' + l.length + ' contacts, all pushing up 0.1',
      l.length >= 4 && l.every(c => Math.abs(c[4] - 1) < 1e-9 && Math.abs(c[6] - 0.1) < 1e-9));
    /* ships on the same grid: a corner on the other ship's side boundary is at depth 0 to the side; the pair's memory
       (the face it came in by, then the face it held) keeps it pushing the way it arrived, and a face of the other ship
       flush with the corner's own, facing the same way, is never its way out */
    const beam = R.shape([[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0]]);
    const dn = (rs, d) => rs.length > 0 && rs.every(c => Math.abs(c[4] - 1) < 1e-9 && Math.abs(c[6] - d) < 1e-9);
    const bareB = rows(BP.contacts(R.body(beam, R.v3(0, 0.95, 0)), R.body(beam, R.v3(0, 0, 0))));
    for (const [nm, sh, h] of [['beam', beam, 1], ['4-cube', c4, 4]]) {
      const Bg = R.body(sh, R.v3(0, 0, 0)), Ag = R.body(sh, R.v3(0, h + 0.05, 0)), mem = BP.pairMem(), seen = [];
      BP.contacts(Ag, Bg, undefined, mem);
      for (const d of [0.02, 0.05, 0.05, 0.1]) { Ag.x.y = h - d; const r = rows(BP.contacts(Ag, Bg, undefined, mem)); seen.push(r.length + (dn(r, d) ? ' up' : ' NOT up')); }
      const rev = BP.pairMem(), A2 = R.body(sh, R.v3(0, h + 0.05, 0)); BP.contacts(Bg, A2, undefined, rev); A2.x.y = h - 0.05;
      const rv = rows(BP.contacts(Bg, A2, undefined, rev));
      ok('narrowphase, pair memory: a ' + nm + ' lowered onto an aligned ' + nm + ' pushes straight up at every depth (' + seen.join(', ') + '), and down with the pair reversed',
        seen.every(x => !/NOT/.test(x)) && rv.length > 0 && rv.every(c => Math.abs(c[4] + 1) < 1e-9 && Math.abs(c[6] - 0.05) < 1e-9));
    }
    ok('narrowphase, no memory: a beam 0.05 into an aligned beam pushes straight up (' + bareB.length + ' contacts), none sideways from the flush faces',
      bareB.length === 8 && dn(bareB, 0.05));
    const fa = BP.contacts(R.body(c4, R.v3(3.9, 0.5, 0)), R.body(c4, R.v3(0, 0, 0))), fr = rows(fa);
    ok('narrowphase: a 4-cube 0.1 into the side of an aligned 4-cube, half a block higher, pushes only sideways (' + fr.length + ' contacts)',
      fr.length > 0 && fr.every(c => Math.abs(c[3] - 1) < 1e-9 && Math.abs(c[4]) < 1e-9 && Math.abs(c[6] - 0.1) < 1e-9)); }

  /* ship against ship, the world step: terrain and pair contacts in one solve */
  { const W = await import(pathToFileURL(path.join(P.TOOLS, 'spike', 'world.mjs')).href), c4 = R.shape(cube(4)), c3 = R.shape(cube(3));
    const flat = (x, y) => y < 0, none = () => false;
    const a = R.body(c4, R.v3(0.3, 6, 0.2), R.qaxis(R.v3(1, 0.3, 0.2), 0.4)), b = R.body(c4, R.v3(0.3, 6, 0.2), R.qaxis(R.v3(1, 0.3, 0.2), 0.4));
    a.v = R.v3(2, 0, 1); b.v = R.v3(2, 0, 1); const w1 = W.world([b]); let fa = -1, fb = -1;
    for (let f = 0; f < 300; f++) { R.step(a, flat, 1 / 60); W.worldStep(w1, flat, 1 / 60); if (a.asleep && fa < 0) fa = f; if (b.asleep && fb < 0) fb = f; }
    ok('world: one ship alone moves as step moves it (tumbles to rest at frame ' + fb + ', step ' + fa + ', within 1e-6)',
      fa > 0 && fa === fb && Math.abs(a.x.x - b.x.x) < 1e-6 && Math.abs(a.x.y - b.x.y) < 1e-6 && Math.abs(a.x.z - b.x.z) < 1e-6);
    const stack = (sh, h, lo0, hi0, frames) => { const lo = R.body(sh, R.v3(...lo0)), hi = R.body(sh, R.v3(...hi0)), w = W.world([lo, hi]); let rest = -1, woke = 0;
      for (let f = 0; f < frames; f++) { W.worldStep(w, flat, 1 / 60); woke += w.woken; if (rest < 0 && lo.asleep && hi.asleep) rest = f; }
      return { gap: hi.x.y - lo.x.y - h, lo: lo.x.y, rest, woke }; };
    const s1 = stack(c4, 4, [0, 2, 0], [0.7, 9, 0.4], 300);
    ok('world: a 4-cube dropped 3 onto a 4-cube rests on top (gap ' + s1.gap.toFixed(3) + ', the lower one at ' + s1.lo.toFixed(3) + ') and both sleep (frame ' + s1.rest + ')',
      Math.abs(s1.gap) < 0.02 && Math.abs(s1.lo - 2) < 0.02 && s1.rest > 0);
    const beam = R.shape([[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0]]), s2 = stack(beam, 1, [0, 0.5, 0], [0, 3.5, 0], 240);
    ok('world: a beam dropped onto a beam on the same grid rests on it (gap ' + s2.gap.toFixed(3) + ') and both sleep (frame ' + s2.rest + ')', Math.abs(s2.gap) < 0.02 && s2.rest > 0);
    const beams = [[4, 5, 0], [4, 8, 0.5], [4, 12, 0]].map(([m, k, dx]) => { const lo = R.body(R.shape(Array.from({ length: m }, (_, i) => [i, 0, 0])), R.v3(0, 0.5, 0)),
      hi = R.body(R.shape(Array.from({ length: k }, (_, i) => [i, 0, 0])), R.v3(dx, 3.5, 0)), w = W.world([lo, hi]);
      for (let f = 0; f < 300; f++) W.worldStep(w, flat, 1 / 60); return hi.x.y - lo.x.y - 1; });
    ok('world: beams of 5, 8 and 12 dropped onto a beam of 4, all on one grid (their sides flush), rest on it (gaps ' + beams.map(g => g.toFixed(3)).join(', ') + ')',
      beams.every(g => Math.abs(g) < 0.02));
    const lo = R.body(c4, R.v3(0, 2, 0)), w0 = W.world([lo]); for (let f = 0; f < 200 && !lo.asleep; f++) W.worldStep(w0, flat, 1 / 60);
    const was = lo.asleep, hi = R.body(c4, R.v3(0.5, 9, 0.5)), w2 = W.world([lo, hi]); let woke = -1;
    for (let f = 0; f < 240; f++) { W.worldStep(w2, flat, 1 / 60); if (woke < 0 && w2.woken) woke = f; }
    ok('world: a ship asleep on the ground wakes when another lands on it (frame ' + woke + ') and holds it up (gap ' + (hi.x.y - lo.x.y - 4).toFixed(3) + ')', was && woke > 0 && Math.abs(hi.x.y - lo.x.y - 4) < 0.02);
    const p = R.body(c3, R.v3(0, 0, 0)), q2 = R.body(c3, R.v3(5, 0.4, 0.3)); p.v = R.v3(10, 0, 0); const w3 = W.world([p, q2]);
    for (let f = 0; f < 60; f++) W.worldStep(w3, none, 1 / 60, { g: 0, sleep: 0 });
    ok('world: two ships colliding in open space keep their momentum (' + [p.v.x + q2.v.x, p.v.y + q2.v.y, p.v.z + q2.v.z].map(v => v.toFixed(6)).join(' ') + ') and the struck one moves off (' + q2.v.x.toFixed(2) + ')',
      Math.abs(p.v.x + q2.v.x - 10) < 1e-9 && Math.abs(p.v.y + q2.v.y) < 1e-9 && Math.abs(p.v.z + q2.v.z) < 1e-9 && q2.v.x > 4);
    const f1 = R.body(c3, R.v3(0, 0, 0)), f2 = R.body(c3, R.v3(8, 0.2, 0.1)); f1.v = R.v3(120, 0, 0); const w4 = W.world([f1, f2]); let gap = 9;
    for (let f = 0; f < 30; f++) { W.worldStep(w4, none, 1 / 60, { g: 0, sleep: 0 }); gap = Math.min(gap, f2.x.x - f1.x.x); }
    ok('world: a ship at 120 blocks a second rams another and does not pass into it (closest centres ' + gap.toFixed(2) + ' of 3)', gap > 2.5 && f2.x.x > f1.x.x);
    /* shock propagation: a heavy ship on a light one (27 to 1) holds at the default 6 iterations, a three-high stack of
       growing ships too, and a heavy ship striking a light one in open space still keeps the momentum */
    const c2 = R.shape(cube(2)), c6 = R.shape(cube(6)), deep = [];
    for (const drop of [2, 15]) { const L = R.body(c2, R.v3(0, 1, 0)), H = R.body(c6, R.v3(0.2, 5 + drop, 0.1)), w5 = W.world([L, H]); let d = 0;
      for (let f = 0; f < 400; f++) { W.worldStep(w5, flat, 1 / 60); d = Math.max(d, 4 - (H.x.y - L.x.y)); } deep.push(d, 4 - (H.x.y - L.x.y)); }
    ok('world: a 6-cube dropped 2 and 15 onto a 2-cube stays on it (deepest ' + deep[0].toFixed(3) + ' and ' + deep[2].toFixed(3) + ', at rest ' + deep[1].toFixed(3) + ' and ' + deep[3].toFixed(3) + ')',
      deep[0] < 0.5 && deep[2] < 0.5 && Math.abs(deep[1]) < 0.02 && Math.abs(deep[3]) < 0.02);
    const s0 = R.body(c2, R.v3(0, 1, 0)), s1b = R.body(R.shape(cube(4)), R.v3(0.1, 4.2, 0)), s2b = R.body(c6, R.v3(0.15, 9.2, 0.1)), w6 = W.world([s0, s1b, s2b]);
    for (let f = 0; f < 600; f++) W.worldStep(w6, flat, 1 / 60);
    const g1 = s1b.x.y - s0.x.y - 3, g2 = s2b.x.y - s1b.x.y - 5;
    ok('world: a 2-cube under a 4-cube under a 6-cube stands (gaps ' + g1.toFixed(3) + ', ' + g2.toFixed(3) + ') and sleeps', Math.abs(g1) < 0.02 && Math.abs(g2) < 0.02 && s0.asleep && s1b.asleep && s2b.asleep);
    const fl = R.body(c2, R.v3(0, 0, 0)), fh = R.body(c6, R.v3(0.2, 4.5, 0.1)); fh.v = R.v3(0, -5, 0); const w7 = W.world([fl, fh]);
    for (let f = 0; f < 60; f++) W.worldStep(w7, none, 1 / 60, { g: 0, sleep: 0 });
    const pm = fl.sh.mass * fl.v.y + fh.sh.mass * fh.v.y, p0m = fh.sh.mass * -5;
    ok('world: a 6-cube striking a 2-cube from above in open space keeps the momentum (' + pm.toFixed(3) + ' of ' + p0m.toFixed(3) + ') and pushes it (' + fl.v.y.toFixed(2) + ')',
      Math.abs(pm - p0m) < 1e-6 * Math.abs(p0m) && fl.v.y < -4);
    /* joints (joints.mjs): a hinge to the world swings as a pendulum and holds its anchor and its plane, limits stop it,
       a velocity motor reaches its speed and gives up at its torque, a fixed pair tumbles as one and sleeps together, a
       chain of 8 holds, and joined ships do not collide */
    const JN = await import(pathToFileURL(path.join(P.TOOLS, 'spike', 'joints.mjs')).href);
    const pend = (o) => { const b = R.body(c2, R.v3(3, 20, 0)), j = JN.hinge(b, null, R.v3(0, 20, 0), R.v3(0, 0, 1), o), w = W.world([b], [j]); return { b, j, w }; };
    { const { b, w } = pend(); let drift = 0, zoff = 0, px = b.x.x; const cr = [];
      for (let f = 0; f < 480; f++) { W.worldStep(w, none, 1 / 60, { sleep: 0 }); drift = Math.max(drift, Math.abs(Math.hypot(b.x.x, b.x.y - 20) - 3)); zoff = Math.max(zoff, Math.abs(b.x.z));
        if (px < 0 && b.x.x >= 0) cr.push((f + 1) / 60); px = b.x.x; }
      const m = b.sh.mass, Lq = (1 / b.sh.Iinv[8] + 9 * m) / (3 * m), Tth = 4 * 1.854075 * Math.sqrt(Lq / 20), Tm = cr.length > 2 ? (cr[2] - cr[0]) / 2 : 0;
      ok('joints: a hinge to the world swings a 2-cube from horizontal as a pendulum: the anchor holds (' + drift.toFixed(4) + '), it stays in its plane (z ' + zoff + '), period ' + Tm.toFixed(2) + ' s against ' + Tth.toFixed(2) + ' s in theory',
        drift < 0.03 && zoff === 0 && Math.abs(Tm / Tth - 1) < 0.1); }
    { const b = R.body(c2, R.v3(3, 20, 2)), j = JN.hinge(b, null, R.v3(0, 20, 0), R.v3(0, 0, 1)), w = W.world([b], [j]); let ae = 0, zd = 0;
      for (let f = 0; f < 480; f++) { W.worldStep(w, none, 1 / 60, { sleep: 0 }); ae = Math.max(ae, Math.hypot(j.E[0], j.E[1])); zd = Math.max(zd, Math.abs(b.x.z - 2)); }
      ok('joints: a pendulum hung 2 along its hinge axis keeps the axis in line (worst ' + ae.toExponential(2) + ' rad) and its distance along it (' + zd.toFixed(4) + ')', ae < 0.02 && zd < 0.05); }
    { const { b, j, w } = pend({ lo: -0.5, hi: 0.5 }); let mn = 0;
      for (let f = 0; f < 240; f++) { W.worldStep(w, none, 1 / 60); mn = Math.min(mn, j.angle); }
      ok('joints: a hinge limited to +-0.5 stops the pendulum (lowest ' + mn.toFixed(3) + '), rests on the limit (' + j.angle.toFixed(3) + ') and sleeps', mn >= -0.56 && Math.abs(j.angle + 0.5) < 0.01 && b.asleep); }
    { const b = R.body(c2, R.v3(0, 20, 0)), j = JN.hinge(b, null, R.v3(0, 20, 0), R.v3(0, 0, 1), { motor: { speed: 3, maxTorque: 1000 } }), w = W.world([b], [j]);
      for (let f = 0; f < 60; f++) W.worldStep(w, none, 1 / 60);
      const weak = pend({ motor: { speed: 1, maxTorque: 200 } }), strong = pend({ motor: { speed: 1, maxTorque: 2000 } });
      let wmx = 0; for (let f = 0; f < 240; f++) { W.worldStep(weak.w, none, 1 / 60); wmx = Math.max(wmx, weak.j.angle); }
      for (let f = 0; f < 120; f++) W.worldStep(strong.w, none, 1 / 60);
      ok('joints: a hinge motor spins a wheel up to its speed (' + b.w.z.toFixed(4) + ' of 3), a weak one cannot lift the pendulum (hangs at ' + weak.j.angle.toFixed(3) + ', never above ' + wmx.toFixed(3) + ') and a strong one does (' + strong.j.angle.toFixed(3) + ')',
        Math.abs(b.w.z - 3) < 1e-3 && Math.hypot(b.x.x, b.x.y - 20, b.x.z) < 1e-3 && weak.j.angle < -1 && wmx < 0.01 && strong.j.angle > 1.5); }
    { const base = R.body(R.shape(cube(4)), R.v3(0, 2, 0)), p = R.body(c2, R.v3(6, 5, 0)), w = W.world([base, p], [JN.hinge(p, base, R.v3(3, 5, 0), R.v3(0, 0, 1))]); let bad = 0;
      for (let f = 0; f < 600; f++) { W.worldStep(w, flat, 1 / 60); if (base.asleep !== p.asleep) bad++; }
      ok('joints: a ship at rest on the ground stays awake while the pendulum hinged to it swings (' + bad + ' frames apart)', bad === 0 && !base.asleep); }
    { const a = R.body(c2, R.v3(0, 6, 0), R.qaxis(R.v3(1, 0.3, 0.2), 0.5)), off = R.qrot(a.q, R.v3(2, 0, 0)), b = R.body(c2, R.v3(off.x, 6 + off.y, off.z), { ...a.q });
      const an = R.qrot(a.q, R.v3(1, 0, 0)), j = JN.fixed(a, b, R.v3(an.x, 6 + an.y, an.z)), w = W.world([a, b], [j]); a.v = R.v3(3, 0, 1); a.w = R.v3(0, 2, 0);
      let err = 0, split = false; for (let f = 0; f < 400; f++) { W.worldStep(w, flat, 1 / 60); err = Math.max(err, Math.abs(Math.hypot(a.x.x - b.x.x, a.x.y - b.x.y, a.x.z - b.x.z) - 2)); split = split || a.asleep !== b.asleep; }
      const dot = Math.abs(a.q.w * b.q.w + a.q.x * b.q.x + a.q.y * b.q.y + a.q.z * b.q.z);
      ok('joints: two 2-cubes on a fixed joint, thrown spinning onto the ground, keep their distance (' + err.toFixed(4) + ') and turn (' + dot.toFixed(6) + ') and fall asleep together',
        err < 0.01 && dot > 0.9999 && a.asleep && b.asleep && !split); }
    { const bs = [], js = []; for (let i = 0; i < 8; i++) bs.push(R.body(c2, R.v3(1 + 2 * i, 30, 0)));
      js.push(JN.hinge(bs[0], null, R.v3(0, 30, 0), R.v3(0, 0, 1))); for (let i = 1; i < 8; i++) js.push(JN.hinge(bs[i], bs[i - 1], R.v3(2 * i, 30, 0), R.v3(0, 0, 1)));
      const w = W.world(bs, js); let err = 0;
      for (let f = 0; f < 600; f++) { W.worldStep(w, none, 1 / 60, { sleep: 0 }); for (const j of js) err = Math.max(err, Math.hypot(...j.C)); }
      ok('joints: a chain of 8 hinged 2-cubes falling from horizontal holds every anchor (worst ' + err.toFixed(4) + ')', err < 0.03); }
    { const a = R.body(c2, R.v3(0, 0, 0)), b = R.body(c2, R.v3(1, 0.2, 0.1)), w = W.world([a, b], [JN.fixed(a, b, R.v3(0.5, 0.1, 0))]); let mv = 0;
      for (let f = 0; f < 60; f++) { W.worldStep(w, none, 1 / 60, { g: 0, sleep: 0 }); mv = Math.max(mv, Math.hypot(a.x.x, a.x.y, a.x.z), Math.hypot(b.x.x - 1, b.x.y - 0.2, b.x.z - 0.1)); }
      ok('joints: two ships on a fixed joint, half inside each other, do not push apart (moved ' + mv.toExponential(1) + ')', mv < 1e-9); }
    /* islands: ships touching or joined sleep in one frame and wake together, so a stack whose ground goes falls whole,
       and a ship striking the bottom of a sleeping stack wakes all of it, its pairs found in that frame */
    { const lo = R.body(c4, R.v3(0, 2, 0)), hi = R.body(c4, R.v3(0.7, 9, 0.4)), w = W.world([lo, hi]); let apart = 0, met = false;
      for (let f = 0; f < 300; f++) { W.worldStep(w, flat, 1 / 60); met = met || w.pairContacts > 0; if (met && lo.asleep !== hi.asleep) apart++; }
      ok('islands: a 4-cube landed on a 4-cube falls asleep with it, in the same frame (' + apart + ' frames apart once they met)', met && apart === 0 && lo.asleep && hi.asleep); }
    const stack3 = () => { const bs = [0, 1, 2].map(k => R.body(c2, R.v3(0.1 * k, 1 + 2 * k, 0))), w = W.world(bs); for (let f = 0; f < 300; f++) W.worldStep(w, flat, 1 / 60); return { bs, w }; };
    { const { bs, w } = stack3(), was = bs.every(b => b.asleep), y0 = bs.map(b => b.x.y);
      R.wake(bs[0]); for (let f = 0; f < 30; f++) W.worldStep(w, none, 1 / 60);
      const fell = bs.map((b, i) => y0[i] - b.x.y), g1 = bs[1].x.y - bs[0].x.y - 2, g2 = bs[2].x.y - bs[1].x.y - 2;
      ok('islands: a sleeping stack of three whose ground is gone falls whole when its bottom ship is woken (fell ' + fell.map(v => v.toFixed(2)).join(', ') + '; gaps ' + g1.toFixed(3) + ', ' + g2.toFixed(3) + ')',
        was && fell.every(v => v > 2) && Math.abs(g1) < 0.02 && Math.abs(g2) < 0.02); }
    { const { bs } = stack3(), p = R.body(c2, R.v3(-6, 1, 0)); p.v = R.v3(12, 0, 0); const w = W.world([...bs, p]); let at = -1, pairsAt = 0;
      for (let f = 0; f < 60; f++) { W.worldStep(w, flat, 1 / 60); if (at < 0 && bs.every(b => !b.asleep)) { at = f; pairsAt = w.pairs; } }
      ok('islands: a ship striking the bottom of a sleeping stack wakes all three (frame ' + at + ') and pairs them in that frame (' + pairsAt + ' pairs)', at > 0 && pairsAt >= 3); }
    /* the solve order: contacts from the ground up, so the support climbs a pile in one pass. Solved in the order they
       were found, a pile of 32 awake as one island kept slumping (asleep at frame 926 with seed 3); top first, 1241 with
       seed 42 */
    { const pit = (x, y, z) => y < 0 || x < -5 || x > 5 || z < -5 || z > 5, got = [];
      for (const seed of [3, 42]) {
        let sd = seed; const rn = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296;
        const bs = Array.from({ length: 32 }, (_, k) => R.body(c3, R.v3(rn() * 6 - 3, 4 + k * 2.2, rn() * 6 - 3), R.qaxis(R.v3(rn(), rn(), rn()), rn() * 3)));
        const w = W.world(bs); let at = -1;
        for (let f = 0; f < 500 && at < 0; f++) { W.worldStep(w, pit, 1 / 60, { ridges: false }); if (bs.every(b => b.asleep)) at = f; }   /* the order alone: ridges (on by default) settle a pile later, checked below */
        let close = 0; for (let i = 0; i < 32; i++) for (let j = i + 1; j < 32; j++) if (Math.hypot(bs[i].x.x - bs[j].x.x, bs[i].x.y - bs[j].x.y, bs[i].x.z - bs[j].x.z) < 2.4) close++;
        got.push({ at, close, out: bs.filter(b => Math.abs(b.x.x) >= 6 || Math.abs(b.x.z) >= 6 || b.x.y <= 0).length }); }
      ok('solve order: 32 3-cubes dropped into a 10-wide pit all sleep by frame 500 (frames ' + got.map(g => g.at).join(', ') + '), none escaped or inside another',
        got.every(g => g.at > 0 && g.close === 0 && g.out === 0)); }
    /* friction in a cone: each tangent kept within mu on its own (a box) stopped a slide along a diagonal 30% sooner
       and turned a slide at 22.5° to 10° */
    { const v2 = 6, want = v2 * v2 / (2 * 0.5 * 20), got = [];
      for (const [ang, yaw] of [[0, 0], [Math.PI / 8, 0], [Math.PI / 4, 0], [Math.PI / 4, Math.PI / 4]]) for (const inWorld of [false, true]) {
        const b = R.body(c3, R.v3(0, 1.5, 0), R.qaxis(R.v3(0, 1, 0), yaw)), w = W.world([b]);
        const st = () => inWorld ? W.worldStep(w, flat, 1 / 60, { sleep: 0 }) : R.step(b, flat, 1 / 60, { sleep: 0 });
        for (let f = 0; f < 60; f++) st();
        const x0 = b.x.x, z0 = b.x.z; b.v = R.v3(v2 * Math.cos(ang), 0, v2 * Math.sin(ang));
        for (let f = 0; f < 120; f++) st();
        got.push({ d: Math.hypot(b.x.x - x0, b.x.z - z0), off: Math.abs(Math.atan2(b.x.z - z0, b.x.x - x0) - ang) * 180 / Math.PI }); }
      const ds = got.map(g => g.d);
      ok('friction cone: a 3-cube sliding at 6 blocks/s stops in the same distance along an axis, at 22.5° and 45° (' + ds.map(d => d.toFixed(2)).join(', ') + '; ' + want.toFixed(2) + ' in theory) and keeps its heading (' + Math.max(...got.map(g => g.off)).toFixed(1) + '° off at most)',
        Math.max(...ds) / Math.min(...ds) < 1.03 && ds.every(d => Math.abs(d / want - 1) < 0.05) && got.every(g => g.off < 1.5)); }
    /* wakeAt: a sleeper ignores the world, so the game calls wakeAt for each block it places or breaks. Every cell within
       a block of a turned ship must wake it; a hole dug under a sleeping stack wakes its bottom ship, the island the rest */
    { let sd = 9, near = 0, missed = 0, far = 0; const rn = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296;
      const off = [[0, 0, 0], [0.99, 0, 0], [-0.99, 0, 0], [0, 0.99, 0], [0, -0.99, 0], [0, 0, 0.99], [0, 0, -0.99]];
      for (let t = 0; t < 20; t++) {
        const b = R.body(c3, R.v3(rn() * 10, 5 + rn() * 10, rn() * 10), R.qaxis(R.v3(rn() - 0.5, rn() - 0.5, rn() - 0.5), rn() * 6)), cells = new Set();
        for (const l of c3.pts) { const p = R.worldPoint(b, l); for (const [dx, dy, dz] of off) cells.add(Math.floor(p.x + dx) + ',' + Math.floor(p.y + dy) + ',' + Math.floor(p.z + dz)); }
        for (const c of cells) { b.asleep = true; near++; const [x, y, z] = c.split(',').map(Number); if (R.wakeAt([b], x, y, z) !== 1 || b.asleep) missed++; }
        b.asleep = true; const r6 = c3.radius + 6;
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) far += R.wakeAt([b], Math.floor(b.x.x + dx * r6), Math.floor(b.x.y + dy * r6), Math.floor(b.x.z + dz * r6)); }
      const { bs, w } = stack3(), hole = new Set(), ground = (x, y, z) => y < 0 && !hole.has(x + ',' + y + ',' + z);
      const was = bs.every(b => b.asleep), y0 = bs.map(b => b.x.y), away = R.wakeAt(bs, 30, -1, 30); let woke = 0;
      for (let x = -3; x < 4; x++) for (let z = -3; z < 4; z++) for (let y = -6; y < 0; y++) { hole.add(x + ',' + y + ',' + z); woke += R.wakeAt(bs, x, y, z); }
      for (let f = 0; f < 90; f++) W.worldStep(w, ground, 1 / 60);
      const fell = bs.map((b, i) => y0[i] - b.x.y);
      ok('wakeAt: every cell within a block of a turned 3-cube wakes it (' + near + ' cells over 20 turns, ' + missed + ' missed), cells 6 blocks out wake none (' + far + '); a hole dug under a sleeping stack wakes it (' + woke + ' by the edits, ' + away + ' by an edit far off) and it falls whole (fell ' + fell.map(v => v.toFixed(2)).join(', ') + ')',
        near > 1000 && missed === 0 && far === 0 && was && away === 0 && woke >= 1 && fell.every(v => v > 4)); }
    /* reshape: a block placed or broken aboard rebuilds the shape and keeps the ship where it is and as fast as it was,
       its joints holding, and a sleeper wakes to the change */
    { const cells = cube(3), b = R.body(c3, R.v3(0, 10, 0), R.qaxis(R.v3(1, 2, 3), 0.7)); b.v = R.v3(3, 1, -2); b.w = R.v3(1.5, -0.7, 2);
      const w = W.world([b]); for (let f = 0; f < 30; f++) W.worldStep(w, none, 1 / 60, { g: 0, sleep: 0 });
      const keep = cells.filter(c => c.join() !== '2,2,2'), cen = c => R.toWorld(b, R.v3(c[0] + 0.5, c[1] + 0.5, c[2] + 0.5));
      const vel = p => { const rx = p.x - b.x.x, ry = p.y - b.x.y, rz = p.z - b.x.z; return [b.v.x + b.w.y * rz - b.w.z * ry, b.v.y + b.w.z * rx - b.w.x * rz, b.v.z + b.w.x * ry - b.w.y * rx]; };
      const P0 = keep.map(cen), V0 = P0.map(vel); W.reshapeShip(w, b, keep); const P1 = keep.map(cen), V1 = P1.map(vel);
      let dp = 0, dv = 0; for (let i = 0; i < keep.length; i++) { dp = Math.max(dp, Math.hypot(P1[i].x - P0[i].x, P1[i].y - P0[i].y, P1[i].z - P0[i].z)); dv = Math.max(dv, Math.hypot(V1[i][0] - V0[i][0], V1[i][1] - V0[i][1], V1[i][2] - V0[i][2])); }
      const c2b = cube(2), ja = R.body(R.shape(c2b), R.v3(0, 0, 0)), jb = R.body(R.shape(c2b), R.v3(2, 0, 0)), jt = JN.fixed(ja, jb, R.v3(1, 0, 0));
      ja.w = R.v3(0.5, 1.5, 0.3); jb.w = R.v3(0.5, 1.5, 0.3); const wj = W.world([ja, jb], [jt]);
      const jerr = () => { const pa = R.worldPoint(ja, R.v3(...jt.la)), pb = R.worldPoint(jb, R.v3(...jt.lb)); return Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z); };
      for (let f = 0; f < 60; f++) W.worldStep(wj, none, 1 / 60, { g: 0, sleep: 0 });
      W.reshapeShip(wj, jb, [...c2b, [2, 0, 0], [2, 1, 0], [2, 0, 1], [2, 1, 1]]); let je = 0;
      for (let f = 0; f < 120; f++) { W.worldStep(wj, none, 1 / 60, { g: 0, sleep: 0 }); je = Math.max(je, jerr()); }
      const pillar = (x, y, z) => y < 0 && x === 0 && z >= -1 && z < 1, beam = []; for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) beam.push([i, 0, k]);
      const bb = R.body(R.shape(beam), R.v3(0.5, 0.5, 0)), wb = W.world([bb]); let at = -1;
      for (let f = 0; f < 300 && at < 0; f++) { W.worldStep(wb, pillar, 1 / 60); if (bb.asleep) at = f; }
      const y0 = bb.x.y, more = [...beam]; for (let j = 1; j < 4; j++) for (let k = 0; k < 2; k++) more.push([5, j, k]);
      W.reshapeShip(wb, bb, more); for (let f = 0; f < 120; f++) W.worldStep(wb, pillar, 1 / 60);
      ok('reshape: a spinning 3-cube losing a corner keeps every other block where it was (' + dp.toExponential(1) + ') and as fast (' + dv.toExponential(1) + '); a fixed joint holds across a 2-cube growing to 12 blocks (' + je.toFixed(4) + '); a beam asleep on a pillar (frame ' + at + ') tips off when a column goes on one end (fell ' + (y0 - bb.x.y).toFixed(1) + '); no cells, no ship',
        dp < 1e-9 && dv < 1e-9 && je < 0.01 && at > 0 && y0 - bb.x.y > 3 && R.reshape(R.body(c3, R.v3()), []) === null); }
    /* shape looks cells and corners up in dense arrays (#125): its corners, normals and flat marks must match a plain
       build keyed by strings, in the same order, and solid() must answer for every cell of the box and around it */
    { let sd = 7, bad = 0, wrong = 0, n = 0; const rn = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296;
      const ref = cells => { const K = (i, j, k) => i + ',' + j + ',' + k, has = new Set(cells.map(c => K(...c))), cs = new Map(), acc = new Map(), N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
        for (const [i, j, k] of cells) { if (N6.every(([a, b, c]) => has.has(K(i + a, j + b, k + c)))) continue;
          for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) cs.set(K(i + a, j + b, k + c), [i + a, j + b, k + c]); }
        for (const [i, j, k] of cells) for (const [a, b, c] of N6) { if (has.has(K(i + a, j + b, k + c))) continue;
          for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) { const x = a ? i + (a > 0 ? 1 : 0) : i + u, y = b ? j + (b > 0 ? 1 : 0) : j + (a ? u : v), z = c ? k + (c > 0 ? 1 : 0) : k + v;
            const m = acc.get(K(x, y, z)) || [0, 0, 0]; m[0] += a; m[1] += b; m[2] += c; acc.set(K(x, y, z), m); } }
        return { has, K, pts: [...cs.values()], ns: [...cs.keys()].map(q => acc.get(q) || [0, 0, 0]) }; };
      for (let t = 0; t < 300; t++) {
        const s = new Map(), len = 1 + Math.floor(rn() * 200); let p = [Math.floor(rn() * 20) - 10, Math.floor(rn() * 20) - 10, Math.floor(rn() * 20) - 10];
        for (let q = 0; q < len; q++) { s.set(p.join(), p); p = [...p]; p[Math.floor(rn() * 3)] += rn() < 0.5 ? -1 : 1; }
        const cells = [...s.values()], sh = R.shape(cells), r = ref(cells); n++;
        let same = sh.pts.length === r.pts.length;
        for (let i = 0; same && i < r.pts.length; i++) { const [x, y, z] = r.pts[i], [a, b, c] = r.ns[i], m = Math.hypot(a, b, c);
          same = sh.P[3 * i] === x - sh.com.x && sh.P[3 * i + 1] === y - sh.com.y && sh.P[3 * i + 2] === z - sh.com.z &&
            (m ? sh.NS[3 * i] === a / m && sh.NS[3 * i + 1] === b / m && sh.NS[3 * i + 2] === c / m : sh.NS[3 * i] === 0) &&
            sh.flat[i] === (m > 0 && (a !== 0) + (b !== 0) + (c !== 0) === 1 ? 1 : 0); }
        if (!same) bad++;
        for (let i = sh.lo.x - 3; i < sh.hi.x + 3; i++) for (let j = sh.lo.y - 3; j < sh.hi.y + 3; j++) for (let k = sh.lo.z - 3; k < sh.hi.z + 3; k++) if (sh.solid(i, j, k) !== r.has.has(r.K(i, j, k))) wrong++; }
      /* split: a ship whose cells no longer touch breaks into ships, each block keeping its place and speed */
    { const bell = [...cube(2), [2, 0, 0], ...cube(2).map(([i, j, k]) => [i + 3, j, k])], bar = bell.filter(c => c.join() !== '2,0,0');
      const b = R.body(R.shape(bell), R.v3(0, 10, 0), R.qaxis(R.v3(1, 2, 3), 0.7)); b.v = R.v3(3, 1, -2); b.w = R.v3(1.5, -0.7, 2);
      const w = W.world([b]); for (let f = 0; f < 30; f++) W.worldStep(w, none, 1 / 60, { g: 0, sleep: 0 });
      const state = () => new Map(w.bodies.flatMap(c => c.sh.cells.map(([i, j, k]) => { const q = R.toWorld(c, R.v3(i + 0.5, j + 0.5, k + 0.5)), rx = q.x - c.x.x, ry = q.y - c.x.y, rz = q.z - c.x.z;
        return [i + ',' + j + ',' + k, [q.x, q.y, q.z, c.v.x + c.w.y * rz - c.w.z * ry, c.v.y + c.w.z * rx - c.w.x * rz, c.v.z + c.w.x * ry - c.w.y * rx]]; })));
      const s0 = state(); W.reshapeShip(w, b, bar); const s1 = state(); let dp = 0, dv = 0;
      for (const [s, a] of s1) { const o = s0.get(s); dp = Math.max(dp, Math.hypot(a[0] - o[0], a[1] - o[1], a[2] - o[2])); dv = Math.max(dv, Math.hypot(a[3] - o[3], a[4] - o[4], a[5] - o[5])); }
      const n = w.bodies.length, sizes = w.bodies.map(c => c.sh.cells.length).join(' and ');
      for (let f = 0; f < 60; f++) W.worldStep(w, none, 1 / 60, { g: 0, sleep: 0 });
      const gap = n === 2 ? Math.hypot(w.bodies[1].x.x - b.x.x, w.bodies[1].x.y - b.x.y, w.bodies[1].x.z - b.x.z) : 0;
      const h = R.body(R.shape(bell), R.v3(0, 20, 0)), far = R.toWorld(h, R.v3(4.5, 1, 1)), jt = JN.fixed(h, null, far), wh = W.world([h], [jt]);
      for (let f = 0; f < 60; f++) W.worldStep(wh, none, 1 / 60);
      const y0 = h.x.y; W.reshapeShip(wh, h, bar); const held = wh.bodies[1], hy0 = held ? held.x.y : 0;
      for (let f = 0; f < 60; f++) W.worldStep(wh, none, 1 / 60);
      const pc = R.pieces([[0, 0, 0], [5, 5, 5], [1, 0, 0], [5, 5, 6], [9, 9, 9], [2, 0, 0]]).map(p => p.map(c => c.join('.')).join(' ')).join(' / ');
      ok('split: a spinning dumbbell whose bar breaks becomes ' + n + ' ships (' + sizes + ' blocks), every block where it was (' + dp.toExponential(1) + ') and as fast (' + dv.toExponential(1) + '), flying apart (' + gap.toFixed(2) + ' after 1 s); held at one end by a world joint, the other half falls (' + (y0 - h.x.y).toFixed(1) + ') and the held half stays (' + (held ? Math.abs(held.x.y - hy0) : -1).toFixed(3) + '), the joint going with it; pieces: ' + pc,
        n === 2 && sizes === '8 and 8' && dp < 1e-9 && dv < 1e-9 && gap > 6 && y0 - h.x.y > 5 && held && jt.a === held && Math.abs(held.x.y - hy0) < 0.01 && pc === '0.0.0 1.0.0 2.0.0 / 5.5.5 5.5.6 / 9.9.9'); }
      /* ridges: two edges crossing between their corners (opts.ridges), found by neither ship's corners */
    { const BP = await import(pathToFileURL(path.join(P.TOOLS, 'spike', 'broad.mjs')).href), s4 = R.shape(cube(4)), hd = Math.SQRT2 * 2;
      const rows = (r, k) => { const o = []; for (let c = 0; c < r.n; c++) if (r.out[c * 9 + 7] === k) o.push(Array.from(r.out.slice(c * 9 + 3, c * 9 + 7))); return o; };
      const cross = (off, d) => [R.body(s4, R.v3(off, 2 * hd - d, off), R.qaxis(R.v3(1, 0, 0), Math.PI / 4)), R.body(s4, R.v3(0, 0, 0), R.qaxis(R.v3(0, 0, 1), Math.PI / 4))];
      let found = 0, off = 0;   /* off the lattice, 0.05 to 0.4 deep: one row each, straight up, as deep as the overlap */
      for (const o of [0.3, 0.5]) for (const d of [0.05, 0.2, 0.4]) { const [a, b] = cross(o, d), r0 = BP.contacts(a, b), r = BP.contacts(a, b, undefined, null, true), e = rows(r, 2);
        if (o === 0.3 && d < 0.3) off += r0.n; if (e.length === 1 && Math.abs(e[0][1] - 1) < 1e-9 && Math.abs(e[0][3] - d) < 1e-9) found++; }
      let extra = 0;   /* none where corners already hold: a ridge into a face, two cubes flush, crossing too deep */
      { const a = R.body(s4, R.v3(0.3, 2 + hd - 0.2, 0.3), R.qaxis(R.v3(1, 0, 0), Math.PI / 4)), b = R.body(s4, R.v3(0, 0, 0)); extra += rows(BP.contacts(a, b, undefined, null, true), 2).length; }
      { const a = R.body(s4, R.v3(0.3, 3.99, 0.2)), b = R.body(s4, R.v3(0, 0, 0)); extra += rows(BP.contacts(a, b, undefined, null, true), 2).length; }
      { const [a, b] = cross(0.3, 0.6); extra += rows(BP.contacts(a, b, undefined, null, true), 2).length; }
      { const [a, b] = cross(0.3, 2 * hd + 0.2); extra += rows(BP.contacts(a, b, undefined, null, true), 2).length; }   /* a's top ridge just under b's, deep inside */
      const deep = ridges => { const [a, b] = cross(0.3, -0.3); a.v = R.v3(0, -1, 0); b.v = R.v3(0, 1, 0); const wr = W.world([a, b]); let m = 0;
        for (let f = 0; f < 60; f++) { W.worldStep(wr, none, 1 / 60, { g: 0, sleep: 0, ridges }); for (const e of rows(BP.contacts(a, b, undefined, null, true), 2)) m = Math.max(m, e[3]); } return m; };
      const d0 = deep(false), d1 = deep(true), dd = deep(undefined);   /* ridges are on by default (the owner, 2026-12-10) */
      let slept = -1;   /* 32 3-cubes piled in a pit sleep with the defaults, ridges on at 6 iterations (by frame 1000; never without the ridges' warm start) */
      { let sd = 3; const rn = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296, pit = (x, y, z) => y < 0 || x < -5 || x > 5 || z < -5 || z > 5, s3 = R.shape(cube(3));
        const bs = Array.from({ length: 32 }, (_, k) => R.body(s3, R.v3(rn() * 6 - 3, 4 + k * 2.2, rn() * 6 - 3), R.qaxis(R.v3(rn(), rn(), rn()), rn() * 3))), wp = W.world(bs);
        for (let f = 0; f < 1000 && slept < 0; f++) { W.worldStep(wp, pit, 1 / 60); if (bs.every(b => b.asleep)) slept = f; } }
      ok('ridges: two 4-cubes crossing edge on edge off the lattice give one contact, straight up and as deep as they overlap (' + found + ' of 6; corners alone ' + off + '), none where corners hold (' + extra + '), and meeting at 2 blocks/s they overlap ' + d1.toFixed(3) + ' with ridges (' + dd.toFixed(3) + ' by default) against ' + d0.toFixed(3) + ' without; a 32-ship pile with the defaults (ridges on, 6 iterations) sleeps by frame 1000 (' + slept + ')',
        found === 6 && off === 0 && extra === 0 && d1 < 0.06 && d0 > 0.4 && dd === d1 && slept >= 0); }
    ok('shape: 300 random ships have the corners, normals and flat marks of a plain build, in its order (' + bad + ' differ), and solid() answers every cell in and around the box (' + wrong + ' wrong)', n === 300 && bad === 0 && wrong === 0); } }

  /* the step hash: seeded drops (step, and a 12-ship world with the defaults), every final state to 17 digits, hashed.
     A change that should not move the physics (a refactor, a speed-up) must keep it; one that should updates it in its
     own PR and says why (docs/SHIP_PHYSICS.md 13.1). */
  { const W = await import(pathToFileURL(path.join(P.TOOLS, 'spike', 'world.mjs')).href), PIN = '6e3b16f7';
    const stairs = (x, y, z) => y < Math.floor(-x / 4) || y < -40, pit = (x, y, z) => y < 0 || x < -5 || x > 5 || z < -5 || z > 5;
    let rnd = 7; const r = () => (rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0) / 4294967296, out = [];
    const fix = (v) => typeof v === 'number' ? v.toPrecision(17) : v;
    for (const [n, opts] of [[4, {}], [8, {}], [8, { split: false }], [8, { edges: false }], [8, { warm: false }]]) {
      const b = R.body(R.shape(cube(n)), R.v3(r() * 20, 10 + r() * 5, r() * 3), R.qaxis(R.v3(r(), r(), r()), r() * 3));
      b.v = R.v3(r() * 4 - 2, 0, r() * 2 - 1); b.w = R.v3(r(), r(), r());
      for (let f = 0; f < 400; f++) R.step(b, stairs, 1 / 60, opts);
      out.push([b.x.x, b.x.y, b.x.z, b.q.w, b.q.x, b.v.y, b.asleep, b.contacts].map(fix).join(',')); }
    const s3 = R.shape(cube(3)), bs = Array.from({ length: 12 }, (_, k) => R.body(s3, R.v3(r() * 6 - 3, 4 + k * 2.2, r() * 6 - 3), R.qaxis(R.v3(r(), r(), r()), r() * 3)));
    const w = W.world(bs);
    for (let f = 0; f < 240; f++) W.worldStep(w, pit, 1 / 60);
    for (const b of bs) out.push([b.x.x, b.x.y, b.x.z, b.q.w, b.q.x, b.v.y, b.asleep].map(fix).join(','));
    const s = out.join('\n'); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    const got = h.toString(16).padStart(8, '0');
    ok('step hash: 5 seeded drops on stairs and a 12-ship pile end where they did when it was pinned (' + got + ' against ' + PIN + ')', got === PIN); }

  /* docs/SHIP_PHYSICS.md gives this suite's count, this check included, in three places (r_shipdoc checks its other figures) */
  { const said = [...require('fs').readFileSync(path.join(P.REPO, 'docs', 'SHIP_PHYSICS.md'), 'utf8').matchAll(/(\d+) checks(, quick tier| on toy worlds)/g)].map(m => +m[1]), n = pass + fail + 1;
    ok('docs/SHIP_PHYSICS.md gives this suite\'s count, ' + n + ', in its status line, file table and 13.1 (' + said.join(', ') + ')', said.length === 3 && said.every(x => x === n)); }

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH ' + (e && e.stack || e)); console.log(pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
