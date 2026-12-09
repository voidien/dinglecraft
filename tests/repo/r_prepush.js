// r_prepush: the pre-push hook scans what a push adds, and no more.
// node tests/repo/r_prepush.js
// Drives tools/hooks/pre-push in a throwaway repository under out/r_prepush/ whose tools/scan_history.mjs is a stub that
// records the range it is given: a branch already on the remote is scanned from the remote's tip, a new branch for the
// commits no ref of that remote holds yet (what is already published is not re-judged), a deleted ref is skipped. Then
// the real tools/scan_history.mjs takes a range of several rev-list arguments ('HEAD --not HEAD' scans 0 commits).
// Writes only under out/; last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const HOOK = path.join(P.TOOLS, 'hooks', 'pre-push');
const BASE = path.join(P.outDir('r_prepush'), String(process.pid));
fs.rmSync(BASE, { recursive: true, force: true });
const REPO = path.join(BASE, 'repo'), LOG = path.join(BASE, 'ranges.txt');
fs.mkdirSync(path.join(REPO, 'tools'), { recursive: true });
const ENV = Object.assign({}, process.env, { TZ: 'UTC0', R_PREPUSH_LOG: LOG,
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' });
const git = (...a) => execFileSync('git', a, { cwd: REPO, env: ENV, encoding: 'utf8' }).trim();
/* the stub scanner: one line per call, its --range value */
fs.writeFileSync(path.join(REPO, 'tools', 'scan_history.mjs'),
  "import fs from 'node:fs';const a=process.argv.slice(2);fs.appendFileSync(process.env.R_PREPUSH_LOG,a[a.indexOf('--range')+1]+'\\n');\n");
git('init', '-q', '-b', 'main');
git('add', '.');
git('commit', '-q', '-m', 'init');
const A = git('rev-parse', 'HEAD');
git('commit', '-q', '--allow-empty', '-m', 'two');
const B = git('rev-parse', 'HEAD');
const Z = '0'.repeat(40);
function push(lines, remote) {
  fs.rmSync(LOG, { force: true });
  const r = spawnSync('sh', [HOOK, remote || 'origin', 'https://example.invalid/r.git'], { cwd: REPO, env: ENV, input: lines.join('\n') + '\n', encoding: 'utf8' });
  return { code: r.status, ranges: fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').trim().split('\n') : [] };
}

ok('the hook parses', spawnSync('sh', ['-n', HOOK]).status === 0);
let r = push(['refs/heads/main ' + B + ' refs/heads/main ' + A]);
ok('a branch already on the remote is scanned from the remote tip (' + r.ranges.join('|') + ')', r.code === 0 && r.ranges.length === 1 && r.ranges[0] === A + '..' + B);
r = push(['refs/heads/new ' + B + ' refs/heads/new ' + Z]);
ok('a new branch is scanned for what no ref of the remote holds (' + r.ranges.join('|') + ')', r.code === 0 && r.ranges.length === 1 && r.ranges[0] === B + ' --not --remotes=origin');
r = push(['(delete) ' + Z + ' refs/heads/gone ' + A]);
ok('a deleted ref publishes nothing and is not scanned', r.code === 0 && r.ranges.length === 0);
r = push(['refs/heads/main ' + B + ' refs/heads/main ' + A, 'refs/heads/new ' + B + ' refs/heads/new ' + Z]);
ok('each ref of a push is scanned once', r.code === 0 && r.ranges.length === 2);

/* another remote (the owner's mirror) also skips what origin, the public fork, already holds */
r = push(['refs/heads/main ' + B + ' refs/heads/main ' + Z], 'mirror');
ok('a new branch on another remote skips what that remote and origin hold (' + r.ranges.join('|') + ')', r.code === 0 && r.ranges[0] === B + ' --not --remotes=mirror --remotes=origin');
r = push(['refs/heads/main ' + B + ' refs/heads/main ' + A], 'mirror');
ok('a branch already on another remote: from its tip, without what origin holds (' + r.ranges.join('|') + ')', r.code === 0 && r.ranges[0] === A + '..' + B + ' --not --remotes=origin');
git('update-ref', 'refs/remotes/origin/main', A);
const revs = (range) => git('rev-list', ...range.split(' ')).split('\n').filter(Boolean);
ok('  ... so with origin at the first commit, only the second is scanned', JSON.stringify(revs(B + ' --not --remotes=mirror --remotes=origin')) === JSON.stringify([B]));
git('update-ref', 'refs/remotes/origin/main', B);
ok('  ... and with origin holding both, nothing is', revs(B + ' --not --remotes=mirror --remotes=origin').length === 0);

/* the real scanner takes a range of several rev-list arguments */
const s = spawnSync(process.execPath, [path.join(P.TOOLS, 'scan_history.mjs'), '--range', 'HEAD --not HEAD'], { cwd: P.REPO, encoding: 'utf8' });
const out = (s.stdout || '') + (s.stderr || '');
ok('scan_history takes a range of several rev-list arguments (exit ' + s.status + ')', s.status === 0 && /\b0 commits\b/.test(out));

fs.rmSync(BASE, { recursive: true, force: true });
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
