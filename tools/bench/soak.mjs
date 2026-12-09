#!/usr/bin/env node
/* soak.mjs: the MUTED memory soak of a built html. Does anything the game keeps grow, play round after play round?

   node tools/bench/soak.mjs --launch [--port 9361] [--build dist/dinglecraft_v<VER>.html] [--rounds 8] [--out DIR]
   npm run soak -- --launch

   One page, never reloaded, a seeded world on the bench's fixed 40 ms clock (scenarios.mjs, HARNESS and SOAK). Each round
   flies 20 chunks out and back, visits the Nether, the Aether and Puppet Purgatory, turns Hyperreal tier 0 on and off,
   spawns and kills 30 mobs, and saves and reloads the world. After each round it forces a garbage collection and reads the
   JS heap, three.js memory (geometries, textures, programs), scene nodes, entities, chunks, DOM nodes and the size of every
   top-level Map, Set and array the game declares (found in src/ by report.mjs collections(), so new systems are covered).
   Rounds 0 and 1 are warm-up (caches fill, shaders compile); after them, a value that rises in three steps of four is
   reported as a probable leak (report.mjs growth()). Writes out/bench/<time>/soak.json and soak.md and prints the summary.
   One heavy job per machine (heavy.mjs). MUTED, always (tools/qa/lib/cdp.mjs), and tp:'og' restored at the end.
   --launch starts your own Chrome (tools/qa/chrome.sh, binary from $CHROME) on --port and the server on port+100. */
import fs from 'node:fs';
import path from 'node:path';
import { args, connect, REPO, defaultBuild, gameVersion, rel } from '../qa/lib/cdp.mjs';
import { HARNESS, SOAK } from './scenarios.mjs';
import { collections, soakFlags, soakSummary } from './report.mjs';
import { heavy } from './heavy.mjs';

const A = args(), PORT = +(A.port || 9361), SRV = +(A.server || PORT + 100), BUILD = A.build || defaultBuild();
const ROUNDS = Math.max(4, Math.min(40, +(A.rounds || 8)));   // fewer than 4 leaves nothing after the warm-up; 40 is about an hour
if (!fs.existsSync(path.join(REPO, BUILD))) { console.error(`soak: ${BUILD} not found: run npm run build first`); process.exit(2); }
const OUT = path.resolve(A.out || path.join(REPO, 'out', 'bench', new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)));

const job = heavy('soak');
const order = fs.readFileSync(path.join(REPO, 'src', 'ORDER.txt'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
const NAMES = collections(order.map((f) => ({ name: f, text: fs.readFileSync(path.join(REPO, 'src', f), 'utf8') }))).map((c) => c.name);

if (A.launch) await job.launch(PORT, SRV, A.profile);
fs.mkdirSync(OUT, { recursive: true });
const C = await connect(PORT);
const res = { version: gameVersion(), build: BUILD, date: new Date().toISOString(), webgl: null,
  round: 'fly 20 chunks out and back, the Nether, the Aether, Puppet Purgatory, Hyperreal tier 0 on and off, 30 mobs, save and reload',
  collections: NAMES.length, rounds: [], errors: [] };
const write = () => { fs.writeFileSync(path.join(OUT, 'soak.json'), JSON.stringify(res, null, 1)); fs.writeFileSync(path.join(OUT, 'soak.md'), soakSummary(res)); };

try {
  await C.open(`http://127.0.0.1:${SRV}/${BUILD}?soak=${Date.now()}`);
  await C.ev(HARNESS); await C.ev(SOAK);
  res.webgl = await C.ev(`const g=renderer.getContext(),d=g.getExtension('WEBGL_debug_renderer_info');return (d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):'webgl')+'';`);
  const settled = await C.ev('return __soak.start();');
  if (settled < 0) res.errors.push('start: the world did not settle (' + settled + ')');
  for (let i = 0; i < ROUNDS; i++) {
    process.stdout.write(`soak: round ${i} ... `);
    const r = await C.ev(`return await __soak.round(${i});`);
    await C.send('HeapProfiler.collectGarbage');
    const heap = await C.send('Runtime.getHeapUsage');
    const metrics = await C.ev(`return __soak.read(${JSON.stringify(NAMES)});`);
    metrics.heapMB = heap && heap.result && heap.result.usedSize != null ? +(heap.result.usedSize / 1048576).toFixed(1) : null;
    if (metrics.heapMB == null) delete metrics.heapMB;
    res.rounds.push({ round: i, seconds: r.seconds, metrics });
    for (const e of r.errors) res.errors.push(`round ${i}: ${e}`);
    write();                                                              // kept after each round: a stopped run keeps what it read
    console.log(`${r.seconds} s, heap ${metrics.heapMB} MB${r.errors.length ? ', ' + r.errors.length + ' phase error(s)' : ''}`);
  }
} finally {
  await C.restoreOG();
  C.close();
}
write();
console.log('\n' + soakSummary(res));
console.log(`soak: ${soakFlags(res.rounds).length} probable leak(s); soak.json and soak.md in ${rel(OUT)}`);
process.exit(res.errors.length ? 1 : 0);   // the launched server keeps the event loop alive; exit stops it (heavy.mjs cleanup)
