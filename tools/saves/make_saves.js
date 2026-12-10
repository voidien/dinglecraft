#!/usr/bin/env node
/* make_saves.js: writes the committed save fixtures (tests/fixtures/saves/) by playing short scripted sessions in a real
   build, headless, with that checkout's own test boot. Old worlds come from an old build: check the old commit out in a
   worktree, build it, and point this at it, so the saves are exactly what that version wrote.

     git worktree add --detach <dir> 5c4fa03 && (cd <dir> && npm run build)   # 5c4fa03: Release 1.0, game v6.9 (frozen)
     node tools/saves/make_saves.js <dir> old   <out dir>                       # v69_over, v69_purg_trunk, v69_purg_inside, v69_malg
     node tools/saves/make_saves.js .     ships <out dir>                       # v610_ships (ships exist from 6.10)

   Each session starts a fresh survival world (snail, jump scares and mob spawning off) and saves with snapshot(). Read by
   tests/world/w_saves.js, which loads every fixture into the current build. Writes only the named out dir. */
'use strict';
const path = require('path'), fs = require('fs');
const [root, which, outDir, only] = process.argv.slice(2);   /* only: one fixture name, to remake just that one */
const want = (n) => !only || only === n;
if (!root || !which || !outDir) { console.error('usage: make_saves.js <checkout> old|ships <out dir>'); process.exit(2); }
const boot = require(path.resolve(root, 'tests/lib/pg_boot.js'));
const V = boot({}), step = boot.stepper(560000), B = V.B, IT = V.IT;
const out = path.resolve(outDir); fs.mkdirSync(out, { recursive: true });
const save = (name) => { const d = JSON.parse(JSON.stringify(V.snapshot(name))); fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(d) + '\n');
  console.log(name + '.json', JSON.stringify(d).length, 'bytes, v' + d.v, 'keys:', Object.keys(d).length); };
function tp(x, z) { const P = V.P; V.forceChunksNear(x, z); P.x = x + 0.5; P.z = z + 0.5; P.y = V.surfaceTop(x, z) + 1.05; P.vx = P.vy = P.vz = 0; P.fallD = 0; step(25); }
/* a world with a little of everything a player leaves behind: an inventory (one enchanted, worn stack), a short wall,
   a chest with things in it, and drops left in the Nether (the entity stash) */
function lived(name) {
  boot.world(V, name, '1337', step);
  const P = V.P; P.inv.fill(null);
  const D = V.DEFS || (V.pgCore && V.pgCore().DEFS) || {}, sword = Object.keys(D).map(Number).find((id) => D[id] && /iron sword/i.test(D[id].name || ''));
  P.inv[0] = { id: sword || IT.IRON, count: 1, dur: 40, ench: { sharp: 2 } };
  P.inv[1] = { id: B.STONE, count: 37 }; P.inv[2] = { id: B.PLANK_O, count: 12 }; P.inv[3] = { id: B.TORCH, count: 9 };
  const x = Math.floor(P.x) + 3, z = Math.floor(P.z) + 3, y = V.surfaceTop(x, z) + 1;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) V.setBlock(x + i, y + j, z, B.COBBLE);
  V.setBlock(x, y, z + 2, B.CHEST); const be = V.ensureBE(x, y, z + 2);
  if (be && be.inv) { be.inv[0] = { id: B.DIRT, count: 20 }; be.inv[5] = { id: IT.IRON, count: 4 }; }
  const hx = P.x, hy = P.y, hz = P.z;   /* to the Nether and back: the drop left there is the entity stash */
  V.GR.god = true;   /* the Nether arrival point is not checked for air: no suffocating, no lava */
  V.setDim('nether', hx, 40, hz); step(40); V.spawnDrop(V.P.x + 1, V.P.y + 1, V.P.z, { id: B.STONE, count: 5 }, 0, 0, 0); step(10);
  V.setDim('over', hx, hy, hz); step(40); V.GR.god = false;
  if (V.P.dead || V.P.inv.filter(Boolean).length < 4) throw new Error(name + ': the player died or lost the inventory on the way');
  return { x, y, z };
}
if (which === 'old') {
  if (want('v69_over')) { lived('v69_over'); save('v69_over'); }
  if (want('v69_purg_trunk')) { lived('v69_purg_trunk'); V.mpSetPlayT(600); step(4); if (!V.getMP().door) throw new Error('no Stage Door'); V.P.inv[4] = { id: IT.GOLD, count: 2 };
  V.mpEnterNow(); step(30); V.mpExitNow({ abandon: true }); step(20); save('v69_purg_trunk'); }
  if (want('v69_purg_inside')) { lived('v69_purg_inside'); V.mpSetPlayT(600); step(4); V.mpEnterNow(); step(60); if (!V.getMP().inside) throw new Error('not inside'); save('v69_purg_inside'); }
  /* Malgorath: walk up to his site and mark him met, round 1 (what the first meeting writes; the fight itself is out of
     scope here), so the save carries mg and the site's own edits */
  if (want('v69_malg')) { lived('v69_malg'); V.GR.god = true; tp(1000 - 24, 1000); step(60); V.getMALG().met = 1; V.getMALG().seen = 1; step(20); V.GR.god = false;
    save('v69_malg'); }
} else if (which === 'ships') {
  lived('v610_ships'); const P = V.P; console.log('lived ok');
  const x0 = Math.floor(P.x) + 6, z0 = Math.floor(P.z) - 2, y0 = V.surfaceTop(x0, z0) + 4;
  for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) V.setBlock(x0 + i, y0, z0 + k, B.PLANK_O);
  V.setBlock(x0 + 2, y0 + 1, z0 + 1, B.SHIP_HELM); V.setBlock(x0 + 1, y0 + 1, z0 + 1, B.SHIP_MAGNET);
  const r = V.shipLift(x0, y0, z0, x0 + 4, y0 + 1, z0 + 2); console.log('lift', r.ok, r.why || '');
  step(60); save('v610_ships');
} else { console.error('make_saves: which is old or ships'); process.exit(2); }
process.exit(0);   /* the game keeps timers alive */
