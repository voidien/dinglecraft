// r_worktree: tools/worktree.sh hands each checkout its own worktree and port pair.
// node tests/repo/r_worktree.js
// Drives the script on a throwaway repository under out/r_worktree/ (its own git init, no remote), with DC_PORT_RANGE set
// to a small high range and DC_WORKTREES under out/: a pair is handed out once and kept, a claimed port held by another
// checkout is refused, a port something listens on is skipped (the Chrome port or the server's), a new worktree gets
// copies of the local files with its ports added, remove keeps the branch and frees the pair, a dirty worktree is not
// removed, and a folder deleted by hand frees its pair. Writes only under out/; last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawnSync, execFileSync } = require('child_process');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const SH = path.join(P.TOOLS, 'worktree.sh');
const BASE = path.join(P.outDir('r_worktree'), String(process.pid));
fs.rmSync(BASE, { recursive: true, force: true });
const REPO = path.join(BASE, 'repo'), WTS = path.join(BASE, 'wts');
fs.mkdirSync(path.join(REPO, 'tools'), { recursive: true });
const LO = 39300;
const ENV = Object.assign({}, process.env, { DC_PORT_RANGE: LO + '-' + (LO + 5), DC_WORKTREES: WTS, TZ: 'UTC0',
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' });
const git = (cwd, ...a) => execFileSync('git', a, { cwd, env: ENV, encoding: 'utf8' }).trim();
function wt(cwd, ...a) {
  const r = spawnSync('bash', [SH, ...a], { cwd, env: ENV, encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
const reg = () => { const f = path.join(REPO, '.git', 'dc-ports'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; };
const real = (d) => fs.realpathSync(d);

ok('the script parses', spawnSync('bash', ['-n', SH]).status === 0);

git(REPO, 'init', '-q', '-b', 'main');
fs.writeFileSync(path.join(REPO, '.gitignore'), '*.local.md\n*.local.txt\n');
git(REPO, 'add', '.gitignore');
git(REPO, 'commit', '-q', '-m', 'init');
fs.writeFileSync(path.join(REPO, 'CLAUDE.local.md'), '# machine notes\n');
fs.writeFileSync(path.join(REPO, 'tools', 'private_terms.local.txt'), 'word\n');

let r = wt(REPO, 'ports');
ok('the main checkout gets the first pair: ' + r.out.trim(), r.code === 0 && r.out.trim() === LO + ' ' + (LO + 100));
ok('asking again gives the same pair', wt(REPO, 'ports').out.trim() === LO + ' ' + (LO + 100));

r = wt(REPO, 'add', 'a');
const A = path.join(WTS, 'a');
ok('add makes the worktree on its own branch', r.code === 0 && fs.existsSync(path.join(A, '.gitignore')) && git(A, 'branch', '--show-current') === 'a');
ok('add hands it the next pair', /Chrome 39301, server 39401/.test(r.out));
ok('add prints no shell errors', !/command not found|No such file/.test(r.out));
const note = fs.existsSync(path.join(A, 'CLAUDE.local.md')) ? fs.readFileSync(path.join(A, 'CLAUDE.local.md'), 'utf8') : '';
ok('the worktree gets a copy of the local notes', note.startsWith('# machine notes\n'));
ok("the copy names the worktree's ports and branch", note.includes('Chrome on **39301**') && note.includes('**39401**') && note.includes('(branch \x60a\x60'));
ok('the worktree gets a copy of the private terms', fs.existsSync(path.join(A, 'tools', 'private_terms.local.txt')));
ok('ports inside the worktree gives its own pair', wt(A, 'ports').out.trim() === '39301 39401');
ok('the main checkout keeps its pair', wt(REPO, 'ports').out.trim() === LO + ' ' + (LO + 100));

r = wt(REPO, 'add', 'b', '--port', '39304');
ok('add --port claims a given port', r.code === 0 && /Chrome 39304, server 39404/.test(r.out));
r = wt(REPO, 'add', 'c', '--port', '39304');
ok('a port another checkout holds is refused', r.code === 2 && /held by/.test(r.out));
ok('a refused add leaves no folder and no branch', !fs.existsSync(path.join(WTS, 'c')) && !git(REPO, 'branch', '--list', 'c'));
ok('an existing branch name is refused', wt(REPO, 'add', 'a').code === 2);
ok('a bad name is refused', wt(REPO, 'add', 'x..y').code === 2);
ok('a bad DC_PORT_RANGE is refused', spawnSync('bash', [SH, 'ports'], { cwd: REPO, env: Object.assign({}, ENV, { DC_PORT_RANGE: 'lots' }) }).status === 2);

r = wt(REPO, 'list');
ok('list shows every checkout with its pair', r.code === 0 && r.out.split('\n').filter((l) => /^393\d\d 394\d\d  /.test(l)).length === 3);

// something listening: a busy Chrome port is skipped, and a busy server port makes its pair unusable
function listen(port) { return new Promise((res) => { const s = net.createServer(); s.listen(port, '127.0.0.1', () => res(s)); }); }
(async () => {
  const busy = [await listen(39302), await listen(39405)];
  r = wt(REPO, 'add', 'd');
  ok('a port something listens on is skipped', r.code === 0 && /Chrome 39303, server 39403/.test(r.out));
  r = wt(REPO, 'add', 'e');
  ok('a pair whose server port is busy is skipped, and a full range is an error', r.code === 2 && /no free port pair/.test(r.out) && !fs.existsSync(path.join(WTS, 'e')) && !git(REPO, 'branch', '--list', 'e'));
  for (const s of busy) s.close();

  r = wt(REPO, 'remove', 'a');
  ok('remove takes the worktree away', r.code === 0 && !fs.existsSync(A));
  ok('remove keeps the branch', git(REPO, 'branch', '--list', 'a') !== '');
  ok('remove frees the pair', !/^39301 /m.test(reg()));

  const B = path.join(WTS, 'b');
  fs.writeFileSync(path.join(B, 'scratch.txt'), 'x\n');
  r = wt(REPO, 'remove', 'b');
  ok('a worktree with changes is not removed', r.code === 2 && fs.existsSync(path.join(B, 'scratch.txt')));
  ok('its pair stays held and its local notes stay', /^39304 /m.test(reg()) && fs.existsSync(path.join(B, 'CLAUDE.local.md')));
  ok('the main checkout cannot be removed', wt(REPO, 'remove', 'main').code === 2 && fs.existsSync(REPO));

  fs.rmSync(path.join(WTS, 'd'), { recursive: true, force: true });
  wt(REPO, 'list');
  ok('a folder deleted by hand frees its pair', !/^39303 /m.test(reg()) && /^39304 /m.test(reg()));
  ok('the record names real paths', reg().split('\n').filter(Boolean).every((l) => fs.existsSync(l.slice(l.indexOf(' ') + 1))) && reg().includes(real(REPO)));

  fs.rmSync(BASE, { recursive: true, force: true });
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
