/* e_snail.js (core group): the Eternal Snail's touch (PART 47, updateSnail in src/features/part47.js) is measured along the
   path he moved this frame, not only where he ends it. He falls through terrain that is not generated yet (chunk generation
   has a wall-clock budget, so more often on a busy machine), and a fall of more than about 1.15 m in one frame carried him
   through the player without a touch: the frozen smoke's "his touch is the end" failed about one run in sixty that way, when
   it put the player on a snail that was falling fast.
   Covers: the player put on a fast-falling snail dies on the next frame; a snail falling through the player from just above
   (3.6 m in one 40 ms frame, from 1.4 m over his head to 2.2 m under his feet) kills; one falling past two metres to the side does not; one standing three metres off does not; god mode still shrugs
   him off. */
'use strict';
const boot = require('../lib/c_boot.js'), { ok } = boot;
const V = boot({});
const step = boot.stepper(660000);
V.startNewWorld('snail', '4242', 's'); V.GR.mobSpawn = false; step(160);
V.GR.snail = true; V.snailReset(); step(100);
const snail = () => V.entities.find(e => e.t === 'esnail' && !e.dead);
ok('the snail is here to be tested', !!snail());
/* a clear column of air high above the ground, so the falls below hit nothing */
const P = () => V.P, X = Math.floor(P().x) + 0.5, Z = Math.floor(P().z) + 0.5, Y = 66;
const reset = (god) => { const p = P(); p.dead = false; p.hp = 20; p.hurtT = 0; V.GR.god = !!god; p.x = X; p.y = Y; p.z = Z; p.vx = p.vy = p.vz = 0; p.fallD = 0; };
const place = (dx, dy, dz, vy) => { const e = snail(); e.x = X + dx; e.y = Y + dy; e.z = Z + dz; e.vx = e.vz = 0; e.vy = vy; e.onGround = false; return e; };
let clear = true; for (let y = Y - 8; y <= Y + 4; y++) for (let d = -3; d <= 3; d++) if (V.getBlock(Math.floor(X + d), y, Math.floor(Z)) !== V.B.AIR) clear = false;
ok('the test column is open air', clear);

reset(); place(0, 0, 0, -30); step(1);
ok('put on a snail already falling at 30 m/s, the player dies on the next frame', P().dead === true);
reset(); place(0, 1.4, 0, -90); step(1);
ok('a snail falling through the player from just above kills', P().dead === true);
reset(); const e1 = place(2, 1.4, 0, -90); step(1);
ok('one falling past two metres to the side does not', P().dead === false && e1.y < Y - 0.5);
reset(); place(3, 0, 0, 0); step(1);
ok('one hanging three metres off does not', P().dead === false);
reset(true); place(0, 0, 0, -30); step(1);
ok('god mode still shrugs off his touch', P().dead === false);
reset(); V.GR.god = false; V.GR.snail = false;
boot.done();
