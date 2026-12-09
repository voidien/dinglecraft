/* w_blocksrc.js (core group): the block source (WORLD_SRC and srcGet in src/world/p03c_chunk_store.js), Void Mode step 1.
   A block source answers get(x,y,z), set(x,y,z,id) and chunk(cx,cz). Collision (solidAt, boxCollides, boxTouches, and sweep and
   moveBody through e.bsrc), raycastB, the mesher (meshChunk, its padded copy and gb) and the player's own block reads (P.bsrc)
   take one, and nothing given means the world, as before.
   - World parity: WORLD_SRC and srcGet give what getBlock gives (loaded, unloaded, below and above the world); WORLD_SRC.set
     writes the world and chunk() is the world's chunk; solidAt, boxTouches, raycastB and meshChunk give the same with WORLD_SRC
     as with nothing.
   - A toy source (a sparse map, nothing to do with the world): solidAt, boxCollides, raycastB and moveBody see its blocks and
     not the world's; meshChunk meshes a toy chunk and culls a face against a toy neighbour across the chunk edge (so the padded
     copy reads the source's chunks); the player stands on a toy floor in mid-air and is in toy water.
   og_trace and w_mesh pin that the world's own paths are unchanged. */
'use strict';
const crypto = require('crypto');
const boot = require('../lib/c_boot.js'), { ok } = boot;
const V = boot({});
const B = V.B, D = V.DEFS, CH = 16, WH = 80, S = V.WORLD_SRC;
const step = boot.stepper(650000);
V.startNewWorld('bsrc', '1337', 's'); V.GR.mobSpawn = false; step(160);
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

/* 1: world parity */
{ const P = V.P, px = Math.floor(P.x), pz = Math.floor(P.z);
  let bad = 0, n = 0, solid = 0;
  for (let i = 0; i < 3000; i++) {
    const x = px + ri(-40, 40), y = ri(-3, WH + 3), z = pz + ri(-40, 40), g = V.getBlock(x, y, z); n++;
    if (S.get(x, y, z) !== g || V.srcGet(null, x, y, z) !== g || V.srcGet(undefined, x, y, z) !== g || V.srcGet(S, x, y, z) !== g) bad++;
    if (V.solidAt(x, y, z) !== V.solidAt(x, y, z, S)) bad++; else if (V.solidAt(x, y, z)) solid++;
  }
  ok('WORLD_SRC.get, srcGet (null, nothing, WORLD_SRC) and solidAt with WORLD_SRC agree with the world at ' + n + ' cells (' + solid + ' solid)', bad === 0 && solid > 100);
  const far = [1e6 + 3, 40, -1e6 - 7];
  ok('...and where no chunk is loaded: air, as getBlock gives', S.get(...far) === V.getBlock(...far) && S.get(...far) === B.AIR && S.chunk(62500, -62501) === null);
  ok('...and below the world bedrock, above it air', S.get(px, -1, pz) === B.BEDROCK && S.get(px, WH, pz) === B.AIR);
  const cx = Math.floor(px / CH), cz = Math.floor(pz / CH);
  ok('WORLD_SRC.chunk is the world\'s chunk', S.chunk(cx, cz) === V.chunks.get(cx + ',' + cz) && !!S.chunk(cx, cz));
  const y = WH - 6, was = V.getBlock(px + 3, y, pz + 3);
  S.set(px + 3, y, pz + 3, B.STONE); const set1 = V.getBlock(px + 3, y, pz + 3) === B.STONE;
  S.set(px + 3, y, pz + 3, was);
  ok('WORLD_SRC.set writes the world (and puts it back)', set1 && V.getBlock(px + 3, y, pz + 3) === was);
  let tb = 0;
  for (let i = 0; i < 400; i++) { const x = px + rnd() * 60 - 30, yy = 20 + rnd() * 50, z = pz + rnd() * 60 - 30;
    for (const f of ['solid', 'slippery']) if (!!V.boxTouches(x, yy, z, 0.3, 1.8, f) !== !!V.boxTouches(x, yy, z, 0.3, 1.8, f, S)) tb++;
    if (V.boxCollides(x, yy, z, 0.3, 1.8) !== V.boxCollides(x, yy, z, 0.3, 1.8, S)) tb++; }
  ok('boxTouches and boxCollides agree with WORLD_SRC and with nothing (400 boxes)', tb === 0);
  let rb = 0, hits = 0;
  for (let i = 0; i < 400; i++) {
    const ox = px + rnd() * 40 - 20, oy = 30 + rnd() * 40, oz = pz + rnd() * 40 - 20;
    let dx = rnd() * 2 - 1, dy = rnd() * 2 - 1.3, dz = rnd() * 2 - 1; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    const a = V.raycastB(ox, oy, oz, dx, dy, dz, 24), b = V.raycastB(ox, oy, oz, dx, dy, dz, 24, S);
    if (JSON.stringify(a) !== JSON.stringify(b)) rb++; else if (a) hits++;
  }
  ok('raycastB gives the same hit with WORLD_SRC as with nothing (400 rays, ' + hits + ' hits)', rb === 0 && hits > 50);
  const hashMesh = (bufs) => { const h = crypto.createHash('sha256');
    for (const k of Object.keys(bufs).sort()) { const m = bufs[k]; h.update(k + ':' + m.vc + ':');
      for (const f of ['p', 'n', 'u', 'c']) h.update(Buffer.from(Float32Array.from(m[f]).buffer)).update('|');
      h.update(Buffer.from(Float64Array.from(m.ix).buffer)).update('|'); }
    return h.digest('hex'); };
  let mb = 0, mc = 0;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const ch = V.chunks.get((cx + dx) + ',' + (cz + dz)); if (!ch) continue; mc++;
    if (hashMesh(V.meshChunk(ch)) !== hashMesh(V.meshChunk(ch, S))) mb++; }
  ok('meshChunk gives the same geometry with WORLD_SRC as with nothing (' + mc + ' chunks)', mc === 9 && mb === 0);
}

/* 2: a toy source */
function toy(list) {
  const m = new Map(), k = (x, y, z) => x + ',' + y + ',' + z;
  for (const [x, y, z, id] of list || []) m.set(k(x, y, z), id);
  return { m,
    get(x, y, z) { if (y < 0) return B.BEDROCK; if (y >= WH) return B.AIR; return m.get(k(x, y, z)) || B.AIR; },
    set(x, y, z, id) { if (id === B.AIR) m.delete(k(x, y, z)); else m.set(k(x, y, z), id); },
    chunk(cx, cz) { const bl = new Uint8Array(CH * WH * CH); let any = false;
      for (const [key, id] of m) { const [x, y, z] = key.split(',').map(Number);
        if (Math.floor(x / CH) === cx && Math.floor(z / CH) === cz) { bl[V.bidx(x - cx * CH, y, z - cz * CH)] = id; any = true; } }
      return any ? { bl, cx, cz } : null; } };
}
{ const X = 16000, Z = 16000, fl = [];                           // far from any loaded chunk: the world there is all air
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) fl.push([X + dx, 60, Z + dz, B.STONE]);
  fl.push([X + 2, 61, Z, B.STONE], [X + 2, 62, Z, B.STONE]);       // a wall two high, east of the middle
  const T = toy(fl);
  ok('the toy\'s place is empty in the world (no chunk there)', !V.chunks.get(Math.floor(X / CH) + ',' + Math.floor(Z / CH)) && V.getBlock(X, 60, Z) === B.AIR);
  ok('solidAt reads the toy: its floor is solid, the air over it is not, and the world is not asked',
    V.solidAt(X, 60, Z, T) && !V.solidAt(X, 61, Z, T) && !V.solidAt(X, 60, Z));
  ok('boxCollides reads the toy (a body in its floor collides, one on it does not)',
    V.boxCollides(X + 0.5, 60.5, Z + 0.5, 0.3, 1.8, T) && !V.boxCollides(X + 0.5, 61.001, Z + 0.5, 0.3, 1.8, T) && !V.boxCollides(X + 0.5, 60.5, Z + 0.5, 0.3, 1.8));
  const h = V.raycastB(X + 0.5, 65, Z + 0.5, 0, -1, 0, 10, T);
  ok('raycastB hits the toy\'s floor from above (y 60, normal up, stone)', !!h && h.x === X && h.y === 60 && h.z === Z && h.ny === 1 && h.id === B.STONE);
  ok('...and finds nothing there in the world', V.raycastB(X + 0.5, 65, Z + 0.5, 0, -1, 0, 10) === null);
  const e = { x: X + 0.5, y: 63, z: Z + 0.5, hw: 0.3, h: 1.8, vx: 0, vy: 0, vz: 0, onGround: false, bsrc: T };
  for (let i = 0; i < 30; i++) V.moveBody(e, 0, -0.25, 0, false);
  ok('moveBody with e.bsrc lands a body on the toy floor (y ' + e.y.toFixed(4) + ')', e.onGround && Math.abs(e.y - 61) < 0.001);
  for (let i = 0; i < 10; i++) V.moveBody(e, 0.25, -0.05, 0, false);
  ok('...and stops it at the toy wall (x ' + (e.x - X).toFixed(4) + ', the wall face at 2)', Math.abs(e.x - (X + 2 - 0.3)) < 0.001);
  const w = { x: X + 0.5, y: 63, z: Z + 0.5, hw: 0.3, h: 1.8, vx: 0, vy: 0, vz: 0, onGround: false };
  for (let i = 0; i < 30; i++) V.moveBody(w, 0, -0.25, 0, false);
  ok('...while a body with no bsrc falls through (the world is air there)', !w.onGround && w.y < 57);

  /* the mesher: one stone gives six faces; a toy neighbour across the chunk edge hides one */
  const vc = (bufs) => Object.keys(bufs).reduce((a, k) => a + (bufs[k] && bufs[k].vc || 0), 0);
  const cx = Math.floor(X / CH), cz = Math.floor(Z / CH), x0 = cx * CH, z0 = cz * CH;
  const one = toy([[x0 + 15, 40, z0 + 8, B.STONE]]);
  ok('meshChunk meshes a toy chunk: one stone, six faces (' + vc(V.meshChunk(one.chunk(cx, cz), one)) + ' vertices)', vc(V.meshChunk(one.chunk(cx, cz), one)) === 24);
  const two = toy([[x0 + 15, 40, z0 + 8, B.STONE], [x0 + 16, 40, z0 + 8, B.STONE]]);
  ok('...and a toy neighbour in the next chunk hides the face between them (' + vc(V.meshChunk(two.chunk(cx, cz), two)) + ' vertices)', vc(V.meshChunk(two.chunk(cx, cz), two)) === 20);
  ok('...which the world cannot see: with no source the face stays', vc(V.meshChunk(two.chunk(cx, cz))) === 24);
}

/* 3: the player on a toy floor in mid-air, and in toy water */
{ const P = V.P; P.mode = 's'; P.flying = false;
  let X = Math.floor(P.x), Z = Math.floor(P.z);
  for (let i = 0; i < 40 && V.surfaceTop(X, Z) > 52; i++) X += 7;
  V.forceChunksNear(X, Z); step(25);
  const top = V.surfaceTop(X, Z), fl = [];
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) fl.push([X + dx, 66, Z + dz, B.STONE]);
  const T = toy(fl);
  ok('the world under the toy floor is open well below it (surface ' + top + ')', top < 60);
  P.bsrc = T; P.x = X + 0.5; P.z = Z + 0.5; P.y = 69; P.vx = P.vy = P.vz = 0; P.fallD = 0;
  step(40);
  ok('with P.bsrc the player stands on the toy floor at y 67 (y ' + P.y.toFixed(3) + ', on ground ' + P.onGround + ')', P.onGround && Math.abs(P.y - 67) < 0.01 && Math.abs(P.x - X - 0.5) < 0.2);
  T.set(X, 67, Z, B.WATER); step(2);
  ok('...and is in the toy\'s water where the world has air', P.inWater === true && V.getBlock(X, 67, Z) === B.AIR);
  T.set(X, 67, Z, B.AIR); step(2);
  ok('...and out of it again', P.inWater === false);
  delete P.bsrc; step(30);
  ok('without P.bsrc the player falls again (the world is air there)', P.y < 66);
  P.y = top + 2; P.vy = 0; P.fallD = 0; step(20);
}
boot.done();
