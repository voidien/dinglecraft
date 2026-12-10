/* w_dims.js (core group): the dimension table (DIMS in src/world/p03b_dimkeys_genchunk.js), Void Mode step 1. The table must
   change nothing: every save key keeps its prefix, so old saves (Dan's 6.9 worlds included) load as before.
   - dimPfx and dimPfxOf give what the old three-way ternary gave, for the four dimensions, an unknown one and none (both the
     Aether's 'a;', as before), and dimPfx follows setDim.
   - keyDim gives what the old one gave for every prefix, an unknown prefix letter, a bare key and short keys.
   - A key made with a dimension's prefix reads back as that dimension, and keyCore strips the prefix.
   - Each prefix is unique and is '' or one letter and ';'.
   - The fields nothing reads yet (floor, ceil, grav, sky) describe today's code: the floor and the roof are checked on chunks
     generated in each dimension, gravity is the one GRAV everywhere, and each sky names a branch of updateSky.
   Old functions are copied here from v6.9 on purpose: they are the reference. */
'use strict';
const boot = require('../lib/c_boot.js'), { ok } = boot;
const { readSrc } = require('../lib/paths.js');
const V = boot({});

const oldPfx = d => d === 'over' ? '' : (d === 'nether' ? 'n;' : (d === 'puppet' ? 'm;' : 'a;'));
const oldKeyDim = k => k[1] === ';' ? (k[0] === 'n' ? 'nether' : (k[0] === 'm' ? 'puppet' : 'aether')) : 'over';
const NAMES = ['over', 'nether', 'aether', 'puppet'];
const D = V.DIMS, B = V.B;

ok('the table has the four dimensions, in order', JSON.stringify(Object.keys(D)) === JSON.stringify(NAMES));

/* 1: the prefix, pure and through setDim */
for (const d of [...NAMES, 'space', undefined, '', 'constructor', 'toString'])
  ok('dimPfxOf(' + JSON.stringify(d) + ') is the old ' + JSON.stringify(oldPfx(d)), V.dimPfxOf(d) === oldPfx(d));
for (const d of [...NAMES, 'space', undefined]) {
  V.setDim(d, 0, 60, 0);
  ok('after setDim(' + JSON.stringify(d) + '), dimPfx() is ' + JSON.stringify(oldPfx(d)), V.getDim() === d && V.dimPfx() === oldPfx(d));
}
V.setDim('over', 0, 60, 0);

/* 2: keyDim */
const KEYS = ['1,2,3', '-1,2,3', '12,-3', 'n;1,2', 'm;1,2', 'a;1,2,3', 'x;1,2', 's;-4,5', 'N;1,2', ';;1', 'a', 'n', '', 'n;'];
for (const k of KEYS) ok('keyDim(' + JSON.stringify(k) + ') is the old ' + oldKeyDim(k), V.keyDim(k) === oldKeyDim(k));

/* 3: round trip */
for (const d of NAMES) for (const core of ['0,0', '-17,40', '3,70,-9']) {
  const k = V.dimPfxOf(d) + core;
  ok('a ' + d + ' key ' + JSON.stringify(k) + ' reads back as ' + d + ' with core ' + core, V.keyDim(k) === d && V.keyCore(k) === core);
}

/* 4: prefixes */
const pf = NAMES.map(d => D[d].pfx);
ok('the prefixes are unique', new Set(pf).size === pf.length);
ok('each prefix is empty or one letter and ;', pf.every(p => p === '' || /^[a-z];$/.test(p)));
ok('only the Overworld has no prefix', NAMES.filter(d => D[d].pfx === '').join() === 'over');

/* 5: the descriptive fields against today's code */
function chunkIn(d, cx, cz) { V.setDim(d, 0, 60, 0); const bl = V.genChunk(cx, cz); V.setDim('over', 0, 60, 0); return bl; }
const CH = 16, at = (bl, WH, x, y, z) => bl[x * WH * CH + y * CH + z];   /* bidx(lx,y,lz) */
function columns(bl, fn) { const WH = bl.length / (CH * CH); let all = true, any = false;
  for (let x = 0; x < CH; x++) for (let z = 0; z < CH; z++) { const r = fn(y => at(bl, WH, x, y, z), WH); all = all && r !== false; any = any || r === true; }
  return { all, any }; }
const GEN = { over: [[0, 0], [7, -3], [-20, 11]], nether: [[0, 0], [5, 5]], aether: [[0, 0], [-6, 9]], puppet: [[0, 0], [2, -4]] };
for (const d of NAMES) {
  const r = D[d];
  for (const [cx, cz] of GEN[d]) {
    const bl = chunkIn(d, cx, cz), WH = bl.length / (CH * CH);
    ok(d + ' chunk ' + cx + ',' + cz + ': ceil ' + r.ceil + ' is WH or below it', r.ceil <= WH && r.ceil > WH - 8);
    if (r.floor === null) {
      ok(d + ' chunk ' + cx + ',' + cz + ': no floor, y 0 is air everywhere', columns(bl, g => g(0) === B.AIR).all);
    } else if (d === 'puppet') {      /* the map's ground; columns outside the map are void */
      const c = columns(bl, g => g(0) === B[r.floor] ? true : (g(0) === B.AIR ? null : false));
      ok(d + ' chunk ' + cx + ',' + cz + ': y 0 is ' + r.floor + ' (or void past the map edge)', c.all && c.any);
    } else {
      ok(d + ' chunk ' + cx + ',' + cz + ': y 0 is ' + r.floor + ' everywhere', columns(bl, g => g(0) === B[r.floor]).all);
    }
    if (r.ceil < WH) ok(d + ' chunk ' + cx + ',' + cz + ': the roof from y ' + r.ceil + ' up is ' + r.floor,
      columns(bl, g => { for (let y = r.ceil; y < WH; y++) if (g(y) !== B[r.floor]) return false; return g(r.ceil - 1) !== B[r.floor]; }).all);
    else ok(d + ' chunk ' + cx + ',' + cz + ': no roof, the top layer is air', columns(bl, g => g(WH - 1) === B.AIR).all);
  }
}
const prologue = readSrc('core/p01a_prologue.js'), sky = readSrc('core/p07c_sky_lights.js');
ok('one gravity: GRAV is set once, and each row has grav 1', /\bconst GRAV = 24;/.test(prologue) && NAMES.every(d => D[d].grav === 1));
ok('the Overworld sky is the day sky; updateSky branches only away from it', D.over.sky === 'day' && sky.includes("if(DIM!=='over'){"));
for (const d of ['nether', 'aether', 'puppet'])
  ok(d + ' sky names its updateSky branch', D[d].sky === d && sky.includes("DIM==='" + d + "'"));

/* the entity stash of every dimension (mobs, drops and vehicles left behind on a dimension change) is saved and loaded by the
   core, not by PART 55 (content cleanup, Phase 2 prep: Puppet Purgatory can be switched off without losing Nether stashes) */
{
  V.startNewWorld('wd-stash', '7', 's');
  const S = V.ENT_STASH; for (const k of Object.keys(S)) delete S[k];
  ok('a world with nothing stashed writes no stash key', !('stash' in V.snapshot('wd-s0')));
  S.nether = [{ t: 'drop', x: 1.5, y: 40, z: 2.5, st: { id: B.STONE, count: 3 } }];
  const d = JSON.parse(JSON.stringify(V.snapshot('wd-s1')));
  ok('a Nether stash is written as save.stash', !!(d.stash && d.stash.nether && d.stash.nether.length === 1));
  for (const k of Object.keys(S)) delete S[k];
  V.applySave(d);
  ok('...and comes back on load', !!(V.ENT_STASH.nether && V.ENT_STASH.nether[0] && V.ENT_STASH.nether[0].st.count === 3));
  const sl = readSrc('core/p07e_save_load.js'), pc = readSrc('purgatory/p0_contract.js');
  const mpSave = pc.slice(pc.indexOf('function mpSaveFields'), pc.indexOf('function mpReset'));
  ok('the core saves and loads it (entStashSave, entStashLoad); PART 55 no longer touches save.stash',
    sl.includes('...entStashSave(),') && sl.includes('entStashLoad(d.stash)') && mpSave.length > 0 && !/ENT_STASH/.test(mpSave));
}
boot.done();
