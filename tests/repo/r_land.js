// r_land: tools/land.sh lands a PR only when every check is green (passed, or skipped as on a docs-only PR), and refuses
// one with a pending, failed or cancelled check, or with no checks yet; afterwards it switches this checkout to main only
// from main or the PR's own branch. Runs its --dry-run mode only, with LAND_CHECKS standing in for the PR's checks,
// LAND_REPO for the repository, LAND_HEAD for the PR's branch and LAND_CUR for this checkout's branch: nothing calls
// GitHub, nothing is merged or written.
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
    env: Object.assign({}, process.env, { LAND_CHECKS: checks.join('\n'), LAND_REPO: 'owner/repo', LAND_HEAD: 'feat/x', LAND_CUR: 'feat/x' }, where || {}) });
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

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
