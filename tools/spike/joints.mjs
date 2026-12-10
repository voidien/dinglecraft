/* joints.mjs: the bench's view of the game's SHP_JOINTS (src/ships/sh_joints.js), through load.mjs. */
import { SHP } from './load.mjs';
export const { fixed, hinge, jointsPrep, jointsSolve, jointsSplit } = SHP.SHP_JOINTS;
