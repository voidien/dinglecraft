// r_land: tools/land.sh lands a PR only when every check is green (passed, or skipped as on a docs-only PR), and refuses
// one with a pending, failed or cancelled check, or with no checks yet; afterwards it switches this checkout to main only
// from main or the PR's own branch, and names the push of main to the owner's mirror when one exists. Runs its --dry-run
// mode only, with LAND_CHECKS standing in for the PR's checks, LAND_REPO for the repository, LAND_HEAD for the PR's
// branch, LAND_CUR for this checkout's branch and LAND_MIRROR for the mirror's push URL: nothing calls GitHub or the
// mirror, nothing is merged, pushed or written.
// node tests/repo/r_land.js
// Last line "N passed, M failed".
'use strict';
const path = require('path');
const { spawnSync } = require('child_process');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const SH = path.join(P.TOOLS, 'land.sh');
const bash = spawnSync('bash', ['-c', 'echo ok'], { encoding: 'utf8' });
if (bash.status !== 0) { console.log('  (1 skipped: no bash on this machine)'); console.log('0 passed, 0 failed'); process.exit(0); }

function land(checks, args, where) {
  const r = spawnSync('bash', [SH, ...(args || ['12', '--dry-run'])], { cwd: P.REPO, encoding: 'utf8',
    env: Object.assign({}, process.env, { LAND_CHECKS: checks.join('\n'), LAND_REPO: 'owner/repo', LAND_HEAD: 'feat/x', LAND_CUR: 'feat/x', LAND_MIRROR: '' }, where || {}) });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

let r = land(['pass scan', 'pass gate repo', 'skipping brain']);
ok('all passed or skipped: lands (exit 0) [' + r.out.trim() + ']', r.code === 0 && /is green \(3 checks\)/.test(r.out));
ok('  ... and the dry run names the merge with a merge commit and the branch deleted, on the named repository',
  r.out.includes('gh pr merge 12 --repo owner/repo --merge --delete-branch'));

r = land(['pass scan', 'pending gate repo']);
ok('a pending check refuses (exit 1) and is named', r.code === 1 && /refused/.test(r.out) && /pending gate repo/.test(r.out) && !/would run/.test(r.out));
r = land(['pass scan', 'fail gate texpacks']);
ok('a failed check refuses', r.code === 1 && /fail gate texpacks/.test(r.out));
r = land(['cancel scan']);
ok('a cancelled check refuses', r.code === 1 && /cancel scan/.test(r.out));
r = land([]);
ok('no checks yet refuses', r.code === 1 && /no checks yet/.test(r.out));
r = land(['skipping brain', 'skipping gate x']);
ok('only skipped checks lands (a docs-only PR skips its gate groups)', r.code === 0);
r = land(['pass scan'], ['--dry-run']);
ok('no PR number is a usage error (exit 2)', r.code === 2);
r = land(['pass scan'], ['12', '--force']);
ok('an unknown argument is a usage error', r.code === 2);

// ---- where the checkout goes afterwards ----
const GREEN = ['pass scan'], SWITCH = /would run: git switch main/, STAY = /would run: git fetch origin main:main \(this checkout stays on ([^)]*)\)/;
r = land(GREEN);
ok('on the PR\'s own branch: switches to main and pulls', SWITCH.test(r.out) && !STAY.test(r.out));
r = land(GREEN, null, { LAND_CUR: 'main' });
ok('on main: pulls main', SWITCH.test(r.out) && !STAY.test(r.out));
r = land(GREEN, null, { LAND_CUR: 'feat/other' });
ok('on another branch: stays on it and only moves the main ref [' + (r.out.match(STAY) || [])[0] + ']', !SWITCH.test(r.out) && (r.out.match(STAY) || [])[1] === 'feat/other');
r = land(GREEN, null, { LAND_CUR: '' });
ok('on a detached HEAD: stays', !SWITCH.test(r.out) && (r.out.match(STAY) || [])[1] === 'a detached HEAD');
r = land(GREEN, null, { LAND_CUR: 'feat/other', LAND_HEAD: '' });
ok('the PR\'s branch unknown: stays (never switches on a guess)', !SWITCH.test(r.out) && STAY.test(r.out));
r = land(['pending scan'], null, { LAND_CUR: 'feat/other' });
ok('a refused PR names no checkout step', r.code === 1 && !/would run/.test(r.out));

// ---- --watch: waits while checks are pending or none has started (LAND_CHECKS_SEQ: one look per part, the last repeats) ----
function watchLand(looks, env) {
  const t0 = Date.now();
  const x = spawnSync('bash', [SH, '12', '--dry-run', '--watch'], { cwd: P.REPO, encoding: 'utf8', timeout: 15000,   /* a wait that never ends fails, not hangs */
    env: Object.assign({}, process.env, { LAND_CHECKS_SEQ: looks.map((l) => l.join('\n')).join('\n--\n'), LAND_REPO: 'owner/repo',
      LAND_HEAD: 'feat/x', LAND_CUR: 'feat/x', LAND_MIRROR: '', LAND_POLL: '0.05', LAND_WAIT: '20' }, env || {}) });
  return { code: x.status, out: (x.stdout || '') + (x.stderr || ''), ms: Date.now() - t0 };
}
r = watchLand([['pending gate core', 'pass scan'], ['pending gate core', 'pass scan'], ['pass gate core', 'pass scan']]);
ok('--watch waits out a pending check, then lands when it passes', r.code === 0 && /is green \(2 checks\)/.test(r.out));
r = watchLand([[], ['pass scan']]);
ok('--watch waits while no check has started', r.code === 0 && /is green \(1 checks\)/.test(r.out));
r = watchLand([['pending gate core', 'fail scan']]);
ok('--watch stops at once on a failed check, and refuses naming it [' + r.ms + ' ms]', r.code === 1 && r.ms < 5000 && /fail scan/.test(r.out) && !/would run/.test(r.out));
r = watchLand([['pending gate core']], { LAND_WAIT: '1' });
ok('--watch gives up after LAND_WAIT seconds, refusing [' + r.ms + ' ms]', r.code === 1 && /still has checks pending/.test(r.out) && /pending gate core/.test(r.out));
r = watchLand([['pending gate core', 'pass scan'], ['pass gate core', 'fail scan']]);
ok('--watch refuses a check that fails while it waits', r.code === 1 && /fail scan/.test(r.out) && !/would run/.test(r.out));
r = land(['pending gate core']);
ok('without --watch a pending check still refuses at once', r.code === 1 && /pending gate core/.test(r.out));

// ---- the owner's mirror: main goes there too, after main moves here, only where a non-GitHub mirror remote exists ----
const MIRROR = 'ssh://forge.example/forker/game.git', PUSH = /would run: git push -q mirror main/;
r = land(GREEN);
ok('no mirror remote: no push named', r.code === 0 && !/mirror/.test(r.out));
r = land(GREEN, null, { LAND_MIRROR: MIRROR });
ok('a mirror, on the PR\'s branch: the push comes after the switch to main', r.code === 0 && PUSH.test(r.out) && r.out.indexOf('git switch main') < r.out.search(PUSH));
r = land(GREEN, null, { LAND_MIRROR: MIRROR, LAND_CUR: 'feat/other' });
ok('a mirror, on another branch: the push comes after the main ref moves', r.code === 0 && PUSH.test(r.out) && r.out.search(STAY) < r.out.search(PUSH));
ok('  ... and the output never names the mirror\'s address', !r.out.includes('forge.example'));
r = land(GREEN, null, { LAND_MIRROR: 'https://github.com/someone/game.git' });
ok('a mirror remote on GitHub: no push, and says why', r.code === 0 && !PUSH.test(r.out) && /points at GitHub/.test(r.out));
r = land(GREEN, null, { LAND_MIRROR: 'github.com:someone/game.git' });
ok('  ... in the scp form too', r.code === 0 && !PUSH.test(r.out) && /points at GitHub/.test(r.out));
r = land(['fail scan'], null, { LAND_MIRROR: MIRROR });
ok('a refused PR pushes nothing to the mirror', r.code === 1 && !PUSH.test(r.out));
r = watchLand([['pending gate core'], ['pass gate core']], { LAND_MIRROR: MIRROR });
ok('--watch, then the push to the mirror', r.code === 0 && PUSH.test(r.out));

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
