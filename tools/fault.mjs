#!/usr/bin/env node
/* fault.mjs: see a test fail (CLAUDE.md section 2, step 4). It puts one deliberate fault into a file, runs the test with
   the fault in place, and puts the file back byte for byte, whatever happens. The test must fail; if it passes, the
   test does not guard what the fault broke.

     node tools/fault.mjs --file F --find A --replace B [--build] -- <command...>
     node tools/fault.mjs --file F --find-file FA --replace-file FB [--build] -- <command...>
     node tools/fault.mjs --restore

   --find names exact text that occurs exactly once in F (the editing rule of CLAUDE.md section 3); anything else
   changes nothing (exit 2). --find-file and --replace-file read the text from a file, for an anchor over several
   lines. --build runs the build (scripts/build.mjs) with the fault in place before the command, and again after
   putting the file back, as the suites read the build, not src/. F must be inside the repository.

   Exit 0: the command failed with the fault in place (seen to fail). Exit 1: the command passed with the fault in
   place, or the build broke on the fault (choose a fault the build accepts). Exit 2: a usage error or a refusal.

   Before it writes the fault, it saves the original to .fault-backup.json at the repo root (FAULT_BACKUP names another
   path, for tests). It refuses to start while that file exists. tools/verify.sh refuses to run while it exists, and
   --restore puts the file back after a crash. The backup is gitignored. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const BACKUP = process.env.FAULT_BACKUP ? path.resolve(process.env.FAULT_BACKUP) : path.join(REPO, '.fault-backup.json');
const rel = (p) => path.relative(REPO, p) || '.';

function usage(msg) {
  if (msg) console.error('fault: ' + msg);
  console.error('usage: node tools/fault.mjs --file F (--find A | --find-file FA) (--replace B | --replace-file FB) [--build] -- <command...>');
  console.error('       node tools/fault.mjs --restore');
  process.exit(2);
}
function refuse(msg) { console.error('fault: refused: ' + msg); process.exit(2); }

/** Puts the backed-up file back and deletes the backup. Returns the file restored, or null when there was no backup. */
function restore() {
  if (!fs.existsSync(BACKUP)) return null;
  const b = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
  fs.writeFileSync(b.file, Buffer.from(b.original, 'base64'));
  fs.rmSync(BACKUP);
  return b.file;
}

function build() {
  const r = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'build.mjs')], { cwd: REPO, encoding: 'utf8' });
  return { ok: r.status === 0, out: ((r.stdout || '') + (r.stderr || '')).trim() };
}

const argv = process.argv.slice(2);
if (argv.length === 1 && argv[0] === '--restore') {
  const f = restore();
  console.log(f ? 'fault: restored ' + rel(f) : 'fault: nothing to restore');
  process.exit(0);
}

const dash = argv.indexOf('--');
const opts = dash < 0 ? argv : argv.slice(0, dash), cmd = dash < 0 ? [] : argv.slice(dash + 1);
const A = {};
for (let i = 0; i < opts.length; i++) {
  const k = opts[i];
  if (k === '--build') { A.build = true; continue; }
  if (!['--file', '--find', '--replace', '--find-file', '--replace-file'].includes(k)) usage('unknown argument ' + k);
  if (i + 1 >= opts.length) usage(k + ' needs a value');
  A[k.slice(2)] = opts[++i];
}
if (!cmd.length) usage('no command after --');
if (!A.file) usage('no --file');
if ((A.find === undefined) === (A['find-file'] === undefined)) usage('give one of --find and --find-file');
if ((A.replace === undefined) === (A['replace-file'] === undefined)) usage('give one of --replace and --replace-file');

const file = path.resolve(A.file);
if (file !== REPO && !file.startsWith(REPO + path.sep)) refuse('--file is outside the repository');
if (!fs.existsSync(file) || !fs.statSync(file).isFile()) refuse('no such file: ' + rel(file));
if (fs.existsSync(BACKUP)) refuse(rel(BACKUP) + ' exists: a fault may still be in place. Run node tools/fault.mjs --restore first');
const find = A.find !== undefined ? A.find : fs.readFileSync(A['find-file'], 'utf8');
const repl = A.replace !== undefined ? A.replace : fs.readFileSync(A['replace-file'], 'utf8');
if (!find) refuse('the text to find is empty');
if (find === repl) refuse('the replacement is the text itself: that is no fault');

const original = fs.readFileSync(file);
const text = original.toString('utf8');
const n = text.split(find).length - 1;
if (n !== 1) refuse('the text to find occurs ' + n + ' times in ' + rel(file) + ' (it must occur exactly once); nothing changed');

fs.writeFileSync(BACKUP, JSON.stringify({ file, original: original.toString('base64'), at: new Date().toISOString() }) + '\n');
let result = 1;
const back = () => { const f = restore(); if (f) console.log('fault: restored ' + rel(f)); };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { back(); process.exit(130); });
try {
  fs.writeFileSync(file, text.replace(find, () => repl));
  console.log('fault: in place in ' + rel(file));
  let built = true;
  if (A.build) {
    const b = build();
    if (!b.ok) { built = false; console.log('fault: the build fails with this fault, so no test ran: choose a fault the build accepts\n' + b.out.split('\n').slice(-5).join('\n')); }
  }
  if (built) {
    const r = spawnSync(cmd[0], cmd.slice(1), { cwd: process.cwd(), stdio: 'inherit' });
    if (r.error) { console.log('fault: the command did not start: ' + r.error.message); result = 2; }
    else if (r.signal === 'SIGINT' || r.signal === 'SIGTERM') { console.log('fault: the command was interrupted (' + r.signal + '): no verdict'); result = 2; }
    else if (r.status === 0) console.log('fault: NOT seen to fail: the command passed with the fault in place');
    else { console.log('fault: seen to fail (' + (r.status === null ? 'signal ' + r.signal : 'exit ' + r.status) + ')'); result = 0; }
  }
} finally {
  back();
  if (A.build) { const b = build(); if (!b.ok) { console.log('fault: the rebuild after restoring failed\n' + b.out); result = result || 1; } }
}
process.exit(result);
