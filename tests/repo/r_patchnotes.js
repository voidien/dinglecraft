// r_patchnotes: patch-note fragments (docs/patch-notes/<slug>.md) and their fold into the top PATCH_LOG entry
// (scripts/patch_fold.mjs). Every fragment waiting in docs/patch-notes reads cleanly; the parser refuses what would break
// a PATCH_LOG string or lose a line; the fold, run on the real p28 source in memory, appends the lines, drops the TODO
// placeholder and leaves every other entry alone. Writes nothing.
// node tests/repo/r_patchnotes.js
// Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }
const BS = String.fromCharCode(92);   /* one backslash */

(async () => {
  const PF = await import(pathToFileURL(path.join(P.REPO, 'scripts', 'patch_fold.mjs')).href);
  const SRC = fs.readFileSync(PF.PATCH_FILE, 'utf8');

  // ---- the fragments waiting here ----
  const frags = fs.existsSync(PF.DIR) ? fs.readdirSync(PF.DIR).filter((f) => f.endsWith('.md') && f !== 'README.md') : [];
  const badFrags = frags.filter((f) => PF.parseFragment(fs.readFileSync(path.join(PF.DIR, f), 'utf8')).problems.length);
  ok('every fragment in docs/patch-notes reads cleanly (' + frags.length + ')' + (badFrags.length ? ' (not: ' + badFrags.join(', ') + ')' : ''), badFrags.length === 0);
  ok('docs/patch-notes holds only .md files', !fs.existsSync(PF.DIR) || fs.readdirSync(PF.DIR).every((f) => f.endsWith('.md')));
  const chk = spawnSync(process.execPath, [path.join(P.REPO, 'scripts', 'patch_fold.mjs'), '--check'], { cwd: P.REPO, encoding: 'utf8' });
  ok('patch_fold --check passes on this checkout [' + (chk.stdout || '').trim() + ']', chk.status === 0);

  // ---- the parser ----
  const pf = (t) => PF.parseFragment(t);
  let r = pf('- ONE: a line.\n\n- TWO: another, with &#x27;quotes&#x27; and &lt;b&gt; and a ' + BS + 'u2019.\n');
  ok('two "- " lines, a blank between, entities and a backslash-u escape: read in order', r.problems.length === 0 && r.lines.length === 2 && r.lines[0] === 'ONE: a line.');
  ok('a raw single quote is refused', pf("- it's here").problems.length === 1);
  ok('a raw < or > is refused', pf('- a <b>bold</b> claim').problems.length === 1);
  ok('a stray backslash is refused', pf('- back' + BS + 'slash').problems.length === 1);
  ok('a TODO is refused', pf('- TODO write this').problems.length === 1);
  ok('a line that is not "- " is refused, not dropped', pf('- fine\nloose text').problems.length === 1);
  ok('a fragment with no lines is refused', pf('\n\n').problems.length === 1);

  // ---- the fold, in memory, on the real p28 ----
  const before = PF.evalPatchLog(SRC);
  const out = PF.foldInto(SRC, ['ONE: a line.', 'TWO: &#x27;quoted&#x27;.']);
  const after = PF.evalPatchLog(out);
  const top0 = before[0].lines.filter((l) => l !== 'TODO patch notes');
  ok('the fold appends the lines to the top entry, in order', JSON.stringify(after[0].lines) === JSON.stringify([...top0, 'ONE: a line.', 'TWO: &#x27;quoted&#x27;.']));
  ok('  ... and the TODO placeholder is gone', !after[0].lines.includes('TODO patch notes'));
  ok('  ... and every other entry is untouched', JSON.stringify(after.slice(1)) === JSON.stringify(before.slice(1)) && after[0].title === before[0].title);
  const head = (s) => s.slice(0, s.indexOf('const PATCH_LOG=[')), tail = (s) => s.slice(s.indexOf('\n];', s.indexOf('const PATCH_LOG=[')));
  ok('  ... and nothing outside PATCH_LOG changed', head(out) === head(SRC) && tail(out) === tail(SRC));
  const twice = PF.evalPatchLog(PF.foldInto(out, ['THREE.']));
  ok('a second fold appends after the first', twice[0].lines.slice(-3).join('|') === 'ONE: a line.|TWO: &#x27;quoted&#x27;.|THREE.');
  let threw = '';
  try { PF.foldInto(SRC.replace('{v:GAME_VERSION,label:RELEASE_LABEL,', "{v:'6.10',label:'x',"), ['x']); } catch (e) { threw = e.message; }
  ok('a top entry not on GAME_VERSION is refused (bump first)', /bump/.test(threw));

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL r_patchnotes crashed: ' + e.message); console.log(pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
