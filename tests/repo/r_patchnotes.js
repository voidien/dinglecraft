// r_patchnotes: patch-note fragments (docs/patch-notes/<slug>.md) and their fold into the top PATCH_LOG entry
// (scripts/patch_fold.mjs). Every fragment waiting in docs/patch-notes reads cleanly; the parser refuses what would break
// a PATCH_LOG string or lose a line; the fold, run on the real p28 source in memory, appends the lines, drops the TODO
// placeholder and leaves every other entry alone. npm run release (scripts/release.mjs) refuses while a fragment waits.
// Writes only throwaway fragments under out/r_patchnotes/ (DC_PATCH_NOTES points the scripts there).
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

  // ---- npm run release refuses while fragments wait (DC_PATCH_NOTES and DC_OUT_DIR point at throwaway folders) ----
  const W = P.outDir('r_patchnotes'), FR = path.join(W, 'frags'), OD = path.join(W, 'out');
  fs.rmSync(FR, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true }); fs.mkdirSync(OD, { recursive: true });
  fs.writeFileSync(path.join(FR, 'README.md'), '# not a fragment\n');
  const release = () => { const r = spawnSync(process.execPath, [path.join(P.REPO, 'scripts', 'release.mjs')], { cwd: P.REPO, encoding: 'utf8',
    env: Object.assign({}, process.env, { DC_PATCH_NOTES: FR, DC_OUT_DIR: OD }) }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
  let rr = release();
  ok('release with only a README in the fragment folder: no fragment refusal [' + rr.out.trim().split('\n').pop() + ']', !/fragment/.test(rr.out));
  fs.writeFileSync(path.join(FR, 'b-feature.md'), '- B.\n'); fs.writeFileSync(path.join(FR, 'a-feature.md'), '- A.\n');
  rr = release();
  ok('release refuses (exit 1) while fragments wait, names how many and the fold [' + rr.out.trim().split('\n').pop() + ']',
    rr.code === 1 && /2 patch-note fragment\(s\) wait/.test(rr.out) && /patch_fold\.mjs/.test(rr.out));
  const ls = spawnSync(process.execPath, ['--input-type=module', '-e', 'const m=await import(' + JSON.stringify(pathToFileURL(path.join(P.REPO, 'scripts', 'patch_fold.mjs')).href) +
    ');console.log(JSON.stringify(m.fragments().map(f=>f.slice(m.DIR.length+1))))'], { encoding: 'utf8', env: Object.assign({}, process.env, { DC_PATCH_NOTES: FR }) });
  ok('fragments() lists the waiting ones in file-name order, README left out [' + (ls.stdout || ls.stderr || '').trim() + ']', (ls.stdout || '').trim() === '["a-feature.md","b-feature.md"]');
  fs.rmSync(W, { recursive: true, force: true });

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL r_patchnotes crashed: ' + e.message); console.log(pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
