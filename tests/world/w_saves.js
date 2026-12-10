/* w_saves.js (core group): the committed save fixtures (tests/fixtures/saves/) load into this build. Four were written by
   the shipped Release 1.0 build (game v6.9, Dan's last version) and one by 6.10, with tools/saves/make_saves.js, so these are
   the bytes real old worlds hold, not hand-made shapes. Content cleanup, Phase 2 prep: every switch or migration after this
   must keep them loading.
   - Each loads without throwing and plays 60 frames, the player alive, in the dimension it was saved in.
   - Every saved block edit near the player reads back from the world, and the inventory comes back stack for stack
     (count, wear and enchantments).
   - v69_over: a chest's contents, and a drop left in the Nether (the entity stash).
   - v69_purg_trunk: a Stage Door and Dan's Stage Trunk holding the things he carried in (an abandoned run).
   - v69_purg_inside: saved inside Puppet Purgatory; it loads inside, with the trunk outside still full.
   - v69_malg: Malgorath met; the meeting comes back.
   - v610_ships: one ship with a Helm and a Floor Magnet comes back with every block.
   - Saving each loaded world and loading that again gives the same edits, inventory and stash. */
'use strict';
const boot = require('../lib/c_boot.js'), { ok } = boot;
const fs = require('fs'), path = require('path');
const { FIX } = require('../lib/paths.js');
const V = boot({});
const step = boot.stepper(660000);
const DIR = path.join(FIX, 'saves');
const B = V.B;
const load = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f + '.json'), 'utf8'));
const sig = (s) => s ? s.id + 'x' + s.count + (s.dur != null ? 'd' + s.dur : '') + (s.ench ? 'e' + JSON.stringify(s.ench) : '') : '-';
const invSig = (inv) => (inv || []).map(sig).join('|');
const pfxOf = (d) => V.dimPfxOf(d);

V.startNewWorld('fixtures', '1337', 's'); V.GR.mobSpawn = false; step(40);
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
ok('five fixtures: four from 6.9, one from 6.10', JSON.stringify(files) === JSON.stringify(['v610_ships', 'v69_malg', 'v69_over', 'v69_purg_inside', 'v69_purg_trunk']) &&
  files.every((f) => load(f).v === (f.startsWith('v69') ? '6.9' : '6.10')));

/* load one fixture; returns the parsed save, or null if it threw */
function open(f) {
  const d = load(f); let threw = null;
  try { V.applySave(JSON.parse(JSON.stringify(d))); V.GR.mobSpawn = false; V.GR.snail = false; V.GR.jsc = 0; step(60); } catch (e) { threw = e; }
  ok(f + ': loads and plays 60 frames' + (threw ? ' (' + String(threw.message || threw).slice(0, 80) + ')' : ''), !threw && !!V.P && !V.P.dead);
  if (threw) return null;
  ok(f + ': in the dimension it was saved in (' + d.dim + ')', V.getDim() === d.dim);
  ok(f + ': the inventory comes back stack for stack', invSig(V.P.inv) === invSig(d.player.inv));
  /* every saved edit in a loaded chunk of the save's dimension reads back */
  const pfx = pfxOf(d.dim); let n = 0, bad = 0;
  for (const [ck, m] of Object.entries(d.edits || {})) {
    const own = pfx ? ck.startsWith(pfx) : !/^[a-z];/.test(ck); if (!own) continue;
    const [cx, cz] = ck.slice(pfx.length).split(',').map(Number);
    if (!V.chunks.has(ck)) continue;
    for (const [lk, id] of Object.entries(m)) { const [lx, y, lz] = lk.split(',').map(Number); n++; if (V.getBlock(cx * 16 + lx, y, cz * 16 + lz) !== id) bad++; }
  }
  ok(f + ': every saved edit near the player reads back (' + n + ' cells, ' + bad + ' wrong)', bad === 0 && (n > 0 || !Object.keys(d.edits || {}).some((k) => pfx ? k.startsWith(pfx) : !/^[a-z];/.test(k))));
  /* and every saved edit, in any dimension, is held (chunkEdits keeps them across unloads) */
  const E = V.chunkEdits(); let held = 0, miss = 0;
  for (const [ck, m] of Object.entries(d.edits || {})) for (const [lk, id] of Object.entries(m)) { const e = E.get(ck); if (e && e.get(lk) === id) held++; else miss++; }
  ok(f + ': every saved edit is held (' + held + ', ' + miss + ' missing)', held > 0 && miss === 0);
  return d;
}
function roundTrip(f) {
  const a = JSON.parse(JSON.stringify(V.snapshot(f + '-a')));
  V.applySave(JSON.parse(JSON.stringify(a))); step(10);
  const b = JSON.parse(JSON.stringify(V.snapshot(f + '-b')));
  ok(f + ': saved and loaded again, the same edits, inventory and stash', JSON.stringify(a.edits) === JSON.stringify(b.edits) &&
    invSig(a.player.inv) === invSig(b.player.inv) && JSON.stringify(a.stash || null) === JSON.stringify(b.stash || null));
}
const beAt = (k) => V.blockEnts.get(k);

{ const d = open('v69_over'); if (d) {
  const chests = Object.entries(d.be).filter(([, be]) => be && be.t === 'chest');
  ok('v69_over: every chest holds what it held (' + chests.length + ', the dungeons\' too)', chests.length > 1 && chests.every(([k, be]) => beAt(k) && invSig(beAt(k).inv) === invSig(be.inv)));
  ok('v69_over: the player\'s chest is one of them', chests.some(([k]) => beAt(k).inv.some((s) => s && s.id === B.DIRT && s.count === 20)));
  ok('v69_over: the drop left in the Nether is in the entity stash', !!(V.ENT_STASH.nether && V.ENT_STASH.nether.length === d.stash.nether.length && d.stash.nether.length > 0));
  ok('v69_over: one stack carries wear and an enchantment', V.P.inv.some((s) => s && s.dur === 40 && s.ench && s.ench.sharp === 2));
  roundTrip('v69_over'); } }

{ const d = open('v69_purg_trunk'); if (d) {
  const MP = V.getMP(), door = MP.door, tk = MP.trunks && MP.trunks.Dan, be = tk && beAt(tk);
  ok('v69_purg_trunk: the Stage Door stands where it was', !!door && V.getBlock(door.x, door.y, door.z) === B.PG_DOOR && !MP.inside);
  ok('v69_purg_trunk: Dan\'s Stage Trunk holds what he carried in', !!be && be.t === 'stash' && be.inv.some((s) => s && s.ench && s.ench.sharp === 2) && be.inv.some((s) => s && s.id === V.IT.GOLD));
  roundTrip('v69_purg_trunk'); } }

{ const d = open('v69_purg_inside'); if (d) {
  const MP = V.getMP(), tk = MP.trunks && MP.trunks.Dan, be = tk && beAt(tk);
  ok('v69_purg_inside: loads inside Puppet Purgatory', V.getDim() === 'puppet' && MP.inside === true);
  ok('v69_purg_inside: the trunk outside is still full', !!be && be.t === 'stash' && be.inv.filter(Boolean).length >= 4);
  roundTrip('v69_purg_inside'); } }

{ const d = open('v69_malg'); if (d) {
  ok('v69_malg: Malgorath remembers the meeting', V.getMALG().met === 1 && !V.getDEMON().dead);
  roundTrip('v69_malg'); } }

{ const d = open('v610_ships'); if (d) {
  const s = V.SHIPS.list;
  ok('v610_ships: one ship comes back', s.length === 1);
  /* the ship's blocks are 4-byte records (x, y, z, id) in base64; the reloaded ship must save the same blocks */
  const rec = V.shipUnB64(d.ships[0].b) || [], ids = []; for (let i = 3; i < rec.length; i += 4) ids.push(rec[i]);
  const again = JSON.parse(JSON.stringify(V.snapshot('v610-again'))).ships || [];
  ok('v610_ships: with all ' + ids.length + ' blocks, its Helm and its Floor Magnet among them', ids.length === 17 && ids.filter((i) => i === B.SHIP_HELM).length === 1 &&
    ids.filter((i) => i === B.SHIP_MAGNET).length === 1 && again.length === 1 && again[0].b === d.ships[0].b);
  roundTrip('v610_ships'); } }
boot.done();
