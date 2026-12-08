// r_context: the files every session loads at its start stay small, and the docs they point to exist.
// node tests/repo/r_context.js
// CLAUDE.md (the rules) stays under 27,000 characters and HANDOFF.md (the current state, once it exists) under 8,000
// (CLAUDE.md section 10). Every doc in CLAUDE.md's "Where to look" table exists, so a fresh session is never sent to a
// file that has moved. Reads only repo files; last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../lib/paths.js');

const ROOT = P.REPO;
let pass = 0, fail = 0;
const SKIPS = [];
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const CAPS = { 'CLAUDE.md': 27000, 'HANDOFF.md': 8000 };
const chars = (s) => [...s].length;

for (const [f, cap] of Object.entries(CAPS)) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) {
    if (f === 'CLAUDE.md') ok('CLAUDE.md exists', false); else SKIPS.push(f + ' not written yet');
    continue;
  }
  const n = chars(fs.readFileSync(p, 'utf8'));
  ok(f + ' is under ' + cap + ' characters (' + n + ')', n < cap);
}

const rules = fs.existsSync(path.join(ROOT, 'CLAUDE.md')) ? fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8') : '';
const look = rules.split(/\n## \d+\. Where to look\n/)[1] || '';
const rows = look.split('\n').filter((l) => /^\|/.test(l) && !/^\|\s*(for|---)/.test(l));
ok('CLAUDE.md has a "Where to look" table with rows', rows.length >= 5);
const docs = [];
for (const r of rows) for (const m of r.split('|')[2].matchAll(/`([^`]+)`/g)) docs.push(m[1]);
for (const d of docs) ok('the "Where to look" doc exists: ' + d, fs.existsSync(path.join(ROOT, d)));

// section numbers CLAUDE.md cites point at a heading that exists
const heads = new Set([...rules.matchAll(/^## (\d+)\. /gm)].map((m) => m[1]));
const cites = [...rules.matchAll(/\bsection (\d+)\b/g)].map((m) => m[1]);
for (const c of new Set(cites)) ok('CLAUDE.md cites section ' + c + ', which exists', heads.has(c));

if (SKIPS.length) console.log('  (' + SKIPS.length + ' skipped: ' + SKIPS.join('; ') + ')');
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
