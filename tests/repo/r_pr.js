// r_pr: tools/pr.sh opens a PR only from a branch that is ready: not main or a detached HEAD, nothing uncommitted, commits
// past origin/main, a progress note among its files, a body file with something in it, and no absolute home folder in
// the title or body (the fork is public). Runs its --dry-run mode only, with PR_REPO, PR_CUR, PR_DIRTY, PR_AHEAD,
// PR_FILES and PR_OPEN standing in for git and gh: nothing is verified, pushed or opened. Writes its body files under out/.
// node tests/repo/r_pr.js
// Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const SH = path.join(P.TOOLS, 'pr.sh');
const bash = spawnSync('bash', ['-c', 'echo ok'], { encoding: 'utf8' });
if (bash.status !== 0) { console.log('  (1 skipped: no bash on this machine)'); console.log('0 passed, 0 failed'); process.exit(0); }

const DIR = P.outDir('r_pr');
function bodyFile(name, text) { const f = path.join(DIR, name); fs.writeFileSync(f, text); return f; }
const BODY = bodyFile('body.md', 'Docs only: a fix.\n');

function pr(env, args) {
  const r = spawnSync('bash', [SH, ...(args || ['--title', 'docs: a fix', '--body-file', BODY, '--dry-run'])], { cwd: P.REPO, encoding: 'utf8',
    env: Object.assign({}, process.env, { PR_REPO: 'owner/repo', PR_CUR: 'docs/fix', PR_DIRTY: '', PR_AHEAD: '1',
      PR_FILES: 'docs/A.md\ndocs/progress/fix.md', PR_OPEN: '' }, env || {}) });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
const CREATE = /would run: gh pr create --repo owner\/repo --base main --head docs\/fix /;

let r = pr();
ok('a ready branch: would open its PR (exit 0) [' + r.out.trim().split('\n')[0] + ']', r.code === 0 && CREATE.test(r.out));
ok('  ... after verify, then the push, then the PR, in that order',
  r.out.indexOf('tools/verify.sh') >= 0 && r.out.indexOf('tools/verify.sh') < r.out.indexOf('git push -u origin docs/fix') &&
  r.out.indexOf('git push -u origin docs/fix') < r.out.search(CREATE));
ok('  ... and names no landing without --land', !/land\.sh/.test(r.out));
r = pr(null, ['--title', 'docs: a fix', '--body-file', BODY, '--dry-run', '--land']);
ok('--land: lands after opening', r.code === 0 && /would run: tools\/land\.sh <PR> --watch/.test(r.out) && r.out.search(CREATE) < r.out.indexOf('land.sh'));

const REFUSED = (x) => x.code === 1 && /refused/.test(x.out) && !/would run/.test(x.out);
r = pr({ PR_CUR: 'main' });
ok('on main: refused', REFUSED(r) && /on main/.test(r.out));
r = pr({ PR_CUR: '' });
ok('on a detached HEAD: refused', REFUSED(r) && /detached/.test(r.out));
r = pr({ PR_DIRTY: ' M HANDOFF.md\n?? notes.txt' });
ok('uncommitted or untracked changes: refused, and named', REFUSED(r) && /M HANDOFF\.md/.test(r.out) && /notes\.txt/.test(r.out));
r = pr({ PR_AHEAD: '0' });
ok('no commits past origin/main: refused', REFUSED(r) && /no commits/.test(r.out));
r = pr({ PR_FILES: 'docs/A.md\ntools/x.sh' });
ok('no progress note: refused', REFUSED(r) && /progress note/.test(r.out));
r = pr({ PR_FILES: 'docs/progress/README.md/x\ndocs/progress/sub/fix.md' });
ok('  ... a file deeper under docs/progress/ is not a note', REFUSED(r));
r = pr(null, ['--title', 'docs: a fix', '--body-file', path.join(DIR, 'none.md'), '--dry-run']);
ok('a missing body file: refused', REFUSED(r) && /no body file/.test(r.out));
r = pr(null, ['--title', 'docs: a fix', '--body-file', bodyFile('empty.md', ''), '--dry-run']);
ok('an empty body file: refused', REFUSED(r) && /empty/.test(r.out));
for (const [what, p] of [['a Linux home', '/ho' + 'me/someone/x'], ['a macOS home', '/Use' + 'rs/someone/x'], ['a Windows home', 'C:\\Use' + 'rs\\someone']]) {
  r = pr(null, ['--title', 'docs: a fix', '--body-file', bodyFile('home.md', 'See ' + p + '.\n'), '--dry-run']);
  ok('a body naming ' + what + ' folder: refused', REFUSED(r) && /home folder/.test(r.out));
}
r = pr(null, ['--title', 'docs: fix ' + '/ho' + 'me/someone', '--body-file', BODY, '--dry-run']);
ok('a title naming a home folder: refused', REFUSED(r) && /home folder/.test(r.out));
r = pr(null, ['--title', 'docs: a fix', '--body-file', bodyFile('rel.md', 'Edited docs/ho' + 'me/x.md and tools/Users.md.\n'), '--dry-run']);
ok('a repo path that only contains the words: not refused', r.code === 0);

r = pr({ PR_OPEN: 'https://github.com/owner/repo/pull/7' });
ok('a PR already open: pushes again and names it, opens none', r.code === 0 && /would run: git push -u origin docs\/fix/.test(r.out) &&
  /pull\/7/.test(r.out) && !CREATE.test(r.out));

r = pr(null, ['--body-file', BODY, '--dry-run']);
ok('no title: a usage error (exit 2)', r.code === 2);
r = pr(null, ['--title', 'x', '--dry-run']);
ok('no body file named: a usage error', r.code === 2);
r = pr(null, ['--title', 'x', '--body-file', BODY, '--force']);
ok('an unknown argument: a usage error', r.code === 2);
r = pr(null, ['--title']);
ok('--title with no value: a usage error', r.code === 2);

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
