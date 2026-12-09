// r_fault: tools/fault.mjs puts one fault into a file, runs a command with it in place, and puts the file back byte for
// byte. It says "seen to fail" (exit 0) when the command fails, "NOT seen to fail" (exit 1) when it passes, and refuses
// (exit 2, nothing written) an anchor found zero or two times, a file outside the repository, or a start while a backup
// waits; --restore puts a file back after a crash. Works on a throwaway file under out/, with FAULT_BACKUP pointing
// its backup there too: nothing in the repository is touched, and --build is not run.
// node tests/repo/r_fault.js
// Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const TOOL = path.join(P.TOOLS, 'fault.mjs');
const DIR = P.outDir('r_fault');
const T = path.join(DIR, 'target.js'), BK = path.join(DIR, 'backup.json');
const SRC = 'module.exports = function () {\n  return 1 + 1;\n};\n';
const reset = () => { fs.writeFileSync(T, SRC); fs.rmSync(BK, { force: true }); };
const same = () => fs.readFileSync(T, 'utf8') === SRC;
/* the "test": passes when target.js still returns 2; also records whether the fault and the backup were there during it */
const SEEN = path.join(DIR, 'seen.json');
const TEST = [process.execPath, '-e', 'const fs=require("fs");const t=' + JSON.stringify(T) + ';delete require.cache[t];' +
  'fs.writeFileSync(' + JSON.stringify(SEEN) + ',JSON.stringify({src:fs.readFileSync(t,"utf8"),bk:fs.existsSync(' + JSON.stringify(BK) + ')}));' +
  'process.exit(require(t)()===2?0:1)'];
function fault(args, cmd) {
  fs.rmSync(SEEN, { force: true });
  const r = spawnSync(process.execPath, [TOOL, ...args, ...(cmd === undefined ? ['--', ...TEST] : cmd)], { cwd: P.REPO, encoding: 'utf8',
    env: Object.assign({}, process.env, { FAULT_BACKUP: BK }) });
  const seen = fs.existsSync(SEEN) ? JSON.parse(fs.readFileSync(SEEN, 'utf8')) : null;
  return { code: r.status, out: (r.stdout || '') + (r.stderr || ''), seen };
}

reset();
let r = fault(['--file', T, '--find', '1 + 1', '--replace', '1 + 2']);
ok('a fault the test catches: "seen to fail", exit 0 [' + r.out.trim().split('\n').pop() + ']', r.code === 0 && /seen to fail \(exit 1\)/.test(r.out));
ok('  ... the command ran with the fault in place, and the backup existed meanwhile', !!r.seen && r.seen.src.includes('1 + 2') && r.seen.bk === true);
ok('  ... and afterwards the file is back byte for byte, the backup gone', same() && !fs.existsSync(BK));

r = fault(['--file', T, '--find', '1 + 1', '--replace', '2 + 0']);
ok('a fault the test misses: "NOT seen to fail", exit 1', r.code === 1 && /NOT seen to fail/.test(r.out));
ok('  ... and the file is still put back', same() && !fs.existsSync(BK));

const FA = path.join(DIR, 'find.txt'), FB = path.join(DIR, 'repl.txt');
fs.writeFileSync(FA, '{\n  return 1 + 1;\n}'); fs.writeFileSync(FB, '{\n  return 0;\n}');
r = fault(['--file', T, '--find-file', FA, '--replace-file', FB]);
ok('--find-file and --replace-file take an anchor over several lines', r.code === 0 && !!r.seen && r.seen.src.includes('return 0;') && same());

r = fault(['--file', T, '--find', '1 + 3', '--replace', '1 + 2']);
ok('an anchor not found refuses (exit 2), nothing written, no command run', r.code === 2 && /occurs 0 times/.test(r.out) && same() && !fs.existsSync(BK) && r.seen === null);
r = fault(['--file', T, '--find', '1', '--replace', '7']);
ok('an anchor found twice refuses (exit 2), nothing written', r.code === 2 && /occurs 2 times/.test(r.out) && same() && r.seen === null);
r = fault(['--file', T, '--find', '1 + 1', '--replace', '1 + 1']);
ok('a replacement equal to the anchor refuses', r.code === 2 && same() && r.seen === null);
r = fault(['--file', path.join(P.REPO, '..', 'outside.js'), '--find', 'a', '--replace', 'b']);
ok('a file outside the repository refuses', r.code === 2 && /outside the repository/.test(r.out) && r.seen === null);

fs.writeFileSync(BK, JSON.stringify({ file: T, original: Buffer.from(SRC).toString('base64') }));
fs.writeFileSync(T, SRC.replace('1 + 1', '9 + 9'));
r = fault(['--file', T, '--find', '9 + 9', '--replace', '1 + 2']);
ok('a waiting backup refuses a new fault, and names --restore', r.code === 2 && /--restore/.test(r.out) && fs.readFileSync(T, 'utf8').includes('9 + 9') && r.seen === null);
r = fault(['--restore'], []);
ok('--restore puts the file back from the backup and deletes it', r.code === 0 && /restored/.test(r.out) && same() && !fs.existsSync(BK));
r = fault(['--restore'], []);
ok('--restore with no backup: "nothing to restore", exit 0', r.code === 0 && /nothing to restore/.test(r.out));

r = fault(['--file', T, '--find', '1 + 1', '--replace', '1 + 2'], []);
ok('no command after -- is a usage error', r.code === 2 && same());
r = fault(['--file', T, '--find', '1 + 1', '--replace', '1 + 2', '--force']);
ok('an unknown argument is a usage error', r.code === 2 && same() && r.seen === null);
r = fault(['--file', T, '--find', '1 + 1', '--replace', '1 + 2', '--', path.join(DIR, 'no-such-command')], []);
ok('a command that cannot start: exit 2, and the file is put back', r.code === 2 && /did not start/.test(r.out) && same() && !fs.existsSync(BK));

const gi = fs.readFileSync(path.join(P.REPO, '.gitignore'), 'utf8');
ok('.fault-backup.json is gitignored', /^\.fault-backup\.json$/m.test(gi));
ok('tools/verify.sh refuses to run while .fault-backup.json exists', /\.fault-backup\.json/.test(fs.readFileSync(path.join(P.TOOLS, 'verify.sh'), 'utf8')));

fs.rmSync(DIR, { recursive: true, force: true });
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
