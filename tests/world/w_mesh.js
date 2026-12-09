/* w_mesh.js (core group): the chunk mesher's output, pinned. meshChunk must turn the same blocks into the same geometry, number for
   number and in the same order, whatever is done inside it for speed.
   The chunks: a 3x3 patch of freshly generated chunks at each of eight far-apart places on seed 1337 (the centre chunk has all four
   neighbours, the edge and corner chunks are missing some, so both cases are pinned), and one patch whose centre chunk holds every
   defined block id twice, in a 16x16 plane at y 60 and again in reverse order at y 61: every mesh branch (beds, creativity meshes,
   pipes, rails, ramps, doors, wall torches, crosses, cubes, water, glass) meets every neighbour kind. Nothing steps a frame between
   generating and meshing, so no tick (water flow, growth) changes a block first.
   Each mesh is hashed per bucket (positions, normals, uvs, colours, indices, vertex count) into tests/fixtures/mesh_golden.json.
   Vertex values are hashed as float32, the precision three.js uploads (the golden was re-recorded that way, from the same mesher,
   when meshChunk's buffers became Float32Arrays).
     node tests/world/w_mesh.js            compares with the golden
     node tests/world/w_mesh.js --print    prints the golden from the build under test (redirect it into the fixture; it writes nothing)
   Re-record only for a change that is MEANT to alter the mesh, and say why in the PR.
   Then the frame loop (Void Fork 0.1): a chunk is meshed only once all eight chunks around it exist, so flying into fresh land meshes
   each chunk about once (it used to be about three times; a structure placed later by world generation still remeshes its chunk), no chunk inside the render distance is left unmeshed or stale at render
   distances 2 to 8, and a neighbour that arrives late (after an eviction) still gets its chunk remeshed. These run on a clock that
   reads 2 ms per performance.now call (mg_boot's detClock), so every frame gets the same meshing budget on any machine. */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const boot = require('../lib/c_boot.js'), { ok } = boot;
const V = boot({});
const PRINT = process.argv.includes('--print');
const GOLDEN = boot.FIX + 'mesh_golden.json';
const C = V.crCore(), D = V.DEFS, CH = 16;

const SPOTS = [[200, 0], [-300, 150], [50, -400], [1000, 1000], [-2000, 500], [600, -1500], [-900, -900], [1500, -200]];
const ALL_IDS = [3000, 3000];        // the patch that holds every block id
const BUCKETS = ['op', 'cut', 'wat'];

function hashMesh(bufs) {
  const h = crypto.createHash('sha256');
  const keys = Object.keys(bufs).sort();
  for (const k of keys) {
    const b = bufs[k];
    h.update(k + ':' + b.vc + ':');
    for (const f of ['p', 'n', 'u', 'c']) h.update(Buffer.from(Float32Array.from(b[f]).buffer)).update('|');   // what the GPU gets
    h.update(Buffer.from(Float64Array.from(b.ix).buffer)).update('|');
  }
  return h.digest('hex').slice(0, 24);
}

boot.run(async () => {
  V.startNewWorld('wmesh', '1337', 's');
  const ids = [];
  for (let id = 1; id < 256; id++) if (D[id] && D[id].bucket) ids.push(id);   // blocks; items share the table but have no bucket
  const flags = ['bed', 'crm', 'pcord', 'rail', 'railup', 'ramp', 'door', 'wt', 'cross'];
  const branch = Object.fromEntries(flags.map((f) => [f, ids.filter((id) => D[id][f]).length]));

  const out = {}, verts = { op: 0, cut: 0, wat: 0 };
  const patch = (cx, cz, fill) => {
    V.forceChunksNear(cx * CH + 8, cz * CH + 8);
    if (fill) {
      const bl = V.chunks.get(cx + ',' + cz).bl;
      const put = (lx, y, lz, id) => { bl[(lx * 80 + y) * CH + lz] = id; };
      ids.forEach((id, i) => { put(i % CH, 60, (i >> 4) % CH, id); put(i % CH, 61, (i >> 4) % CH, ids[ids.length - 1 - i]); });
    }
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const ch = V.chunks.get((cx + dx) + ',' + (cz + dz));
      const bufs = C.meshChunk(ch);
      for (const k of BUCKETS) if (bufs[k]) verts[k] += bufs[k].vc;
      out[(cx + dx) + ',' + (cz + dz)] = hashMesh(bufs);
    }
  };
  for (const [cx, cz] of SPOTS) patch(cx, cz, false);
  patch(ALL_IDS[0], ALL_IDS[1], true);

  if (PRINT) {
    process.stdout.write(JSON.stringify({ _doc: 'Hashes of meshChunk output per chunk, from tests/world/w_mesh.js --print. Never edit by hand.',
      ids: ids.length, chunks: out }, null, 1) + '\n');
    process.exit(0);
  }

  ok('the world has block ids to mesh (' + ids.length + ')', ids.length > 150);
  ok('every special mesh branch has a block in the all-ids chunk (' + flags.map((f) => f + ' ' + branch[f]).join(', ') + ')',
    flags.every((f) => branch[f] > 0));
  ok('the meshes are not empty (vertices: op ' + verts.op + ', cut ' + verts.cut + ', wat ' + verts.wat + ')', verts.op > 10000 && verts.cut > 100 && verts.wat > 100);
  let golden = null;
  try { golden = JSON.parse(fs.readFileSync(GOLDEN, 'utf8')); } catch (e) { /* reported below */ }
  ok('the golden exists (tests/fixtures/mesh_golden.json)', !!golden);
  if (golden) {
  ok('the golden was made with the same block ids (' + golden.ids + ' then, ' + ids.length + ' now)', golden.ids === ids.length);
  const keys = Object.keys(out);
  ok('the golden has the same ' + keys.length + ' chunks', keys.length === Object.keys(golden.chunks).length && keys.every((k) => k in golden.chunks));
  const bad = keys.filter((k) => golden.chunks[k] !== out[k]);
  ok('every chunk meshes exactly as the golden' + (bad.length ? ' (differ: ' + bad.slice(0, 8).join(' ') + (bad.length > 8 ? ' ...' : '') + ')' : ''), bad.length === 0);
  const fill = ALL_IDS.join(',');
  ok('the all-ids chunk meshes exactly as the golden', golden.chunks[fill] === out[fill]);
  }
  ring();
});

/* ---- the frame loop: chunks wait for their neighbours ---- */
function ring() {
  let base = 0, calls = 0; const fs0 = V.frameStep;          // detClock: 2 ms per performance.now call within a frame
  V.frameStep = function (T) { base = T; calls = 0; return fs0.apply(this, arguments); };
  try { performance.now = () => base + (calls++) * 2; } catch (e) { /* the define below */ }
  if (performance.now() === performance.now()) Object.defineProperty(globalThis, 'performance', { value: { now: () => base + (calls++) * 2 }, configurable: true, writable: true });
  const step = boot.stepper(600000), P = V.P;
  V.GR.mobSpawn = false; P.mode = 'c';
  const seen = new Map(), per = new Map();                    // chunk -> the meshes array last seen, and how often it changed
  let meshes = 0;
  const frame = (hold) => {
    if (hold) { P.y = 72; P.vx = P.vy = P.vz = 0; P.fallD = 0; }
    step(1);
    for (const ch of V.chunks.values()) if (ch.meshes && seen.get(ch) !== ch.meshes) { seen.set(ch, ch.meshes); meshes++; per.set(ch, (per.get(ch) || 0) + 1); }
  };
  const pc = () => [Math.floor(P.x / CH), Math.floor(P.z / CH)];
  const within = (rd) => { const [x, z] = pc(), a = []; for (let dx = -rd; dx <= rd; dx++) for (let dz = -rd; dz <= rd; dz++) a.push((x + dx) + ',' + (z + dz)); return a; };
  const settled = (rd) => within(rd).every((k) => { const ch = V.chunks.get(k); return ch && ch.meshes && !ch.dirty; });
  const settle = (rd, cap) => { let n = 0; while (n < cap && !settled(rd)) { frame(true); n++; } frame(true); return n; };
  const fly = (x, z) => { P.x = x + 0.5; P.z = z + 0.5; };
  const vcOf = (ch) => ch.meshes.reduce((a, m) => a + m.geometry.index.length, 0);   // index lengths: the headless THREE keeps setIndex's array
  const vcNow = (ch) => { const b = C.meshChunk(ch); return BUCKETS.reduce((a, k) => a + (b[k] && b[k].vc ? b[k].ix.length : 0), 0); };

  // fly into fresh land at render distance 8: every chunk inside is meshed once, and the ring beyond holds blocks but no mesh
  V.setRD(8, true); fly(-6000, 6000);
  meshes = 0; per.clear();
  const n1 = settle(8, 3000), inside = within(8), ringKeys = within(9).filter((k) => !inside.includes(k));
  ok('flying in: every chunk within render distance 8 is meshed and clean (' + n1 + ' frames)', settled(8));
  const twice = inside.filter((k) => (per.get(V.chunks.get(k)) || 0) > 1).length;   // world-gen structures (processCells) still setBlock into a meshed chunk
  ok('flying in: ' + meshes + ' meshes for ' + inside.length + ' chunks (' + (meshes / inside.length).toFixed(2) + ' each, at most 1.05; ' + twice + ' meshed twice)',
    meshes >= inside.length && meshes <= inside.length * 1.05);
  ok('flying in: the ring one beyond holds blocks (' + ringKeys.filter((k) => V.chunks.has(k)).length + ' of ' + ringKeys.length + ') and no mesh',
    ringKeys.every((k) => V.chunks.has(k) && !V.chunks.get(k).meshes));

  // walk four chunks east: the new column is meshed once each, nothing behind it again
  meshes = 0; per.clear();
  const x0 = P.x; while (P.x < x0 + 4 * CH) { P.x += 0.5; frame(true); }
  settle(8, 600);
  const ratio = meshes / (4 * 17);
  ok('walking 4 chunks: ' + meshes + ' meshes for 68 new chunks (' + ratio.toFixed(2) + ' each, at most 1.15)', settled(8) && ratio <= 1.15);

  // no holes and nothing stale at render distances 2, 3, 5 and 8
  for (const [rd, x, z] of [[2, 9000, 0], [3, 0, -9000], [5, -9000, -400], [8, 4000, -7000]]) {
    V.setRD(rd, true); fly(x, z); const n = settle(rd, 3000);
    const keys = within(rd), stale = keys.filter((k) => { const ch = V.chunks.get(k); return !ch || !ch.meshes || vcOf(ch) !== vcNow(ch); });
    const lone = keys.filter((k) => { const [cx, cz] = k.split(',').map(Number); return [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, b]) => !V.chunks.has((cx + a) + ',' + (cz + b))); });
    ok('render distance ' + rd + ': all ' + keys.length + ' chunks meshed as their blocks are now, every neighbour present (' + n + ' frames' +
      (stale.length ? ', stale ' + stale.slice(0, 4).join(' ') : '') + (lone.length ? ', lone ' + lone.slice(0, 4).join(' ') : '') + ')', settled(rd) && !stale.length && !lone.length);
  }

  // a neighbour that comes back after an eviction still remeshes the chunk beside it
  const [px, pz] = pc(), edge = V.chunks.get((px + 8) + ',' + pz), nk = (px + 9) + ',' + pz;
  const before = edge.meshes; V.chunks.delete(nk);
  V.forceChunksNear((px + 9) * CH + 8, pz * CH + 8);
  ok('a late neighbour: recreating it marks the chunk beside it dirty', V.chunks.has(nk) && edge.dirty === true);
  settle(8, 200);
  ok('a late neighbour: that chunk is remeshed with it in place', edge.meshes !== before && !edge.dirty && vcOf(edge) === vcNow(edge));
  V.frameStep = fs0;
}
