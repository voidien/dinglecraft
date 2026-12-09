// jitter: a preload that makes performance.now() drift by a seeded random step, so a suite that leans on the real clock
// shows it. The engine budgets chunk meshing at 8 ms of wall time per frame, so chunk order, and the loot and spawns that
// follow it, can change with machine load: a suite that passes here and fails on CI often does so for that reason.
//
//   DC_JITTER=<seed>[,<ms>] node -r ./tests/lib/jitter.js tests/<group>/<suite>.js
//   node scripts/gate.mjs --jitter N [--only NAME]       runs each picked suite N times, on seeds 1..N
//
// Each call adds a random step in [0, ms) (default 4) to the real clock, so the clock still only moves forward. The same
// seed gives the same steps. With DC_JITTER unset it changes nothing. A suite that sets its own clock (boot.detClock, the
// HR boot's fake clock) replaces this one. tests/repo/r_jitter.js checks it.
'use strict';

function makeJitter(seed, ms, real) {
  let s = (seed >>> 0) || 1, extra = 0;
  const step = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s / 4294967296) * ms; };
  const now = () => { extra += step(); return real() + extra; };
  return { now, offset: () => extra };
}

function parse(spec) {
  const m = /^\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?)\s*)?$/.exec(spec || '');
  if (!m) throw new Error('jitter: DC_JITTER must be <seed>[,<ms>], got ' + JSON.stringify(spec));
  return { seed: +m[1], ms: m[2] === undefined ? 4 : +m[2] };
}

let active = null;
if (process.env.DC_JITTER) {
  const { seed, ms } = parse(process.env.DC_JITTER);
  const j = makeJitter(seed, ms, performance.now.bind(performance));
  performance.now = j.now;
  active = { seed, ms, offset: j.offset };
}

module.exports = { makeJitter, parse, active: () => active };
