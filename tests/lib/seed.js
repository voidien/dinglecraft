// seed: a preload that replaces Math.random with a seeded generator (mulberry32, the one tests/lib/hr_boot.js uses), so a
// suite that leaves Math.random unseeded draws the same numbers on every run of one seed, and a CI miss replays from it.
//
//   DC_SEED=<seed> node -r ./tests/lib/seed.js tests/<group>/<suite>.js
//   node scripts/gate.mjs --jitter N [--only NAME]       seeds 1..N drive both this and the jitter clock (tests/lib/jitter.js)
//
// With DC_SEED unset it changes nothing. A suite that seeds Math.random itself (boot({seed}), its own SEEDED) replaces
// this one from that point on. tests/repo/r_jitter.js checks it.
'use strict';

function makeRandom(seed) {
  let a = seed | 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function parse(spec) {
  const m = /^\s*(\d+)\s*$/.exec(spec || '');
  if (!m) throw new Error('seed: DC_SEED must be a whole number, got ' + JSON.stringify(spec));
  return +m[1];
}

let active = null;
if (process.env.DC_SEED) {
  const seed = parse(process.env.DC_SEED);
  Math.random = makeRandom(seed);
  active = { seed };
}

module.exports = { makeRandom, parse, active: () => active };
