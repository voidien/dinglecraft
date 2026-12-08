/* w_mesh.js (core group): the chunk mesher's output, pinned. meshChunk must turn the same blocks into the same geometry, number for
   number and in the same order, whatever is done inside it for speed.
   The chunks: a 3x3 patch of freshly generated chunks at each of eight far-apart places on seed 1337 (the centre chunk has all four
   neighbours, the edge and corner chunks are missing some, so both cases are pinned), and one patch whose centre chunk holds every
   defined block id twice, in a 16x16 plane at y 60 and again in reverse order at y 61: every mesh branch (beds, creativity meshes,
   pipes, rails, ramps, doors, wall torches, crosses, cubes, water, glass) meets every neighbour kind. Nothing steps a frame between
   generating and meshing, so no tick (water flow, growth) changes a block first.
   Each mesh is hashed per bucket (positions, normals, uvs, colours, indices, vertex count) into tests/fixtures/mesh_golden.json.
     node tests/world/w_mesh.js            compares with the golden
     node tests/world/w_mesh.js --print    prints the golden from the build under test (redirect it into the fixture; it writes nothing)
   Re-record only for a change that is MEANT to alter the mesh, and say why in the PR. */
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
    for (const f of ['p', 'n', 'u', 'c', 'ix']) h.update(Buffer.from(Float64Array.from(b[f]).buffer)).update('|');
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
  if (!golden) return;
  ok('the golden was made with the same block ids (' + golden.ids + ' then, ' + ids.length + ' now)', golden.ids === ids.length);
  const keys = Object.keys(out);
  ok('the golden has the same ' + keys.length + ' chunks', keys.length === Object.keys(golden.chunks).length && keys.every((k) => k in golden.chunks));
  const bad = keys.filter((k) => golden.chunks[k] !== out[k]);
  ok('every chunk meshes exactly as the golden' + (bad.length ? ' (differ: ' + bad.slice(0, 8).join(' ') + (bad.length > 8 ? ' ...' : '') + ')' : ''), bad.length === 0);
  const fill = ALL_IDS.join(',');
  ok('the all-ids chunk meshes exactly as the golden', golden.chunks[fill] === out[fill]);
});
