/* w_ticks.js (core group): the frame's tick list (src/core/p07h_boot_loop.js: FRAME_TICKS, frameTickAdd, frameTickRemove,
   frameTicksRun). A per-frame system registers there once instead of appending its call to frame()'s gated line, the line
   every two features in flight would otherwise both edit (docs/FORK_AUDIT.md, F7).
   Covers: frameTicksRun is the last call of the gated line, outside the Overworld-only block; an empty list draws no random
   number; ticks run once a frame with the frame's dt, lowest order first, ties in the order added; adding a name again
   replaces it; removing stops it; nothing runs while paused; a tick may remove itself mid-run; bad arguments throw. */
'use strict';
const fs = require('fs');
const boot = require('../lib/c_boot.js'), { ok } = boot;
const V = boot({});
const step = boot.stepper(670000);

/* ---- the frame line, read from the source ---- */
const src = fs.readFileSync(boot.P.SRC.core + 'p07h_boot_loop.js', 'utf8');
const line = src.split('\n').find(l => /^\s*if\(playing&&!paused\)\{if\(DIM==='over'\)/.test(l)) || '';
ok('the gated tick line is where the test looks for it', line.length > 0);
ok('frameTicksRun(dt) is the last call of the gated line', /processCrea\(dt\);frameTicksRun\(dt\);\}\s*$/.test(line));
{ const over = line.slice(0, line.indexOf('}') + 1);
  ok('it is outside the Overworld-only block, so it runs in every dimension', over.indexOf('frameTicksRun') < 0); }
ok('frameTicksRun appears once in the frame', src.split('frameTicksRun(dt);').length === 2);

V.startNewWorld('ticks', '4242', 's'); V.GR.mobSpawn = false; V.GR.snail = false; step(160);

/* ---- empty: nothing, and no random draw ---- */
ok('the list starts empty', V.FRAME_TICKS.length === 0);
{ const R = Math.random; let n = 0; Math.random = () => { n++; return R(); };
  try { V.frameTicksRun(0.05); } finally { Math.random = R; }
  ok('an empty list draws no random number', n === 0); }

/* ---- order ---- */
const log = [], dts = [];
V.frameTickAdd('t_mid', () => log.push('mid'));
V.frameTickAdd('t_late', () => log.push('late'), 5);
V.frameTickAdd('t_early', (dt) => { log.push('early'); dts.push(dt); }, -1);
V.frameTickAdd('t_mid2', () => log.push('mid2'));
step(1);
ok('each tick runs once a frame, lowest order first, ties in the order added', log.join() === 'early,mid,mid2,late');
ok('a tick gets the frame dt', dts.length === 1 && dts[0] > 0 && dts[0] <= 0.05 + 1e-9);
log.length = 0;
V.frameTickAdd('t_mid', () => log.push('mid*'));
step(1);
ok('adding a name again replaces it (one call, the new one, now after its ties)', log.join() === 'early,mid2,mid*,late');
log.length = 0;
ok('frameTickRemove says when it removed one', V.frameTickRemove('t_late') === true && V.frameTickRemove('t_late') === false);
step(1);
ok('a removed tick stops', log.join() === 'early,mid2,mid*');

/* ---- the gate ---- */
log.length = 0; V.pauseGame(); step(3);
ok('nothing runs while paused', V.getPaused() && log.length === 0);
V.resumeGame(); step(1);
ok('they run again on resume', log.length === 3);

/* ---- a tick that removes itself ---- */
log.length = 0;
V.frameTickAdd('t_once', () => { log.push('once'); V.frameTickRemove('t_once'); }, -2);
step(2);
ok('a tick may remove itself mid-run without skipping the next one', log.join() === 'once,early,mid2,mid*,early,mid2,mid*');

/* ---- bad arguments ---- */
const throws = f => { try { f(); return false; } catch (e) { return true; } };
ok('a missing name or function throws', throws(() => V.frameTickAdd('', () => 0)) && throws(() => V.frameTickAdd('x', null)));
for (const n of ['t_mid', 't_mid2', 't_early']) V.frameTickRemove(n);
ok('the list is empty again', V.FRAME_TICKS.length === 0);
boot.done();
