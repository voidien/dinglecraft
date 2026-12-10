/* load.mjs: the ship physics lives in the game's source, src/ships/ (one classic script, each module an object:
   SHP_RIGID, SHP_BROAD, SHP_JOINTS, SHP_WORLD). The bench and r_spike import it through the four shims beside this file
   (rigid.mjs, broad.mjs, joints.mjs, world.mjs), which this loader feeds: it reads the four files in their build order and
   runs them once, strict, as the game does. One copy of the code, so the bench measures what the game ships. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/ships');
export const FILES = ['sh_rigid.js', 'sh_broad.js', 'sh_joints.js', 'sh_world.js'];
const code = FILES.map((f) => fs.readFileSync(path.join(SRC, f), 'utf8')).join('');
export const SHP = new Function('"use strict";\nconst VOX_EX = [];\n' + code + 'return { SHP_RIGID, SHP_BROAD, SHP_JOINTS, SHP_WORLD };')();
