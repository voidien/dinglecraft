// r_mods: tools/install-mods.sh (tools/claude/mods_check.mjs) tells whether this machine runs the Claude Code mods the
// workflow leans on (solo, handoff, decisions, jobs), recent enough and loaded; the owner's solo mod refuses a stretch while
// its --check exits 1. The checker reads fake mod folders and settings from memory (check({read})); the script itself runs
// against folders that do not exist (DC_MODS_DIR, DC_CLAUDE_SETTINGS), and once against fake mod folders it writes under
// out/r_mods/ and removes. Nothing is read outside the repo or written outside out/.
// Also: installing the repo's own mods (tools/claude-mods/) on fake disk operations, and that git ignores what the handoff
// and solo mods write into the checkout.
// node tests/repo/r_mods.js
// Last line "N passed, M failed".
'use strict';
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const CUR = { solo: '0.3.0', handoff: '0.3.0', decisions: '0.1.0', jobs: '0.1.0' };
const MD = '/m/mods', ST = '/m/settings.json';
/* a machine in memory: mods (name -> version), the names the settings load (null: a settings file with no list) */
function machine(mods, listed) {
  const files = {};
  for (const [m, v] of Object.entries(mods)) files[path.join(MD, m, '.claude-plugin', 'plugin.json')] = { name: m, version: v };
  const names = listed === undefined ? Object.keys(mods) : listed;
  files[ST] = names === null ? { env: {} } : { env: { CLAUDE_CODE_PLUGIN_DIRS: names.map((m) => path.join(MD, m)).join(':') } };
  return { modsDir: MD, settings: ST, read: (f) => (f in files ? files[f] : null) };
}
function script(env, args) {
  const r = spawnSync('bash', [path.join(P.TOOLS, 'install-mods.sh'), ...args], { cwd: P.REPO, encoding: 'utf8', env: Object.assign({}, process.env, env) });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

(async () => {
  const M = await import(pathToFileURL(path.join(P.TOOLS, 'claude', 'mods_check.mjs')).href);
  const st = (rows) => Object.fromEntries(rows.map((r) => [r.mod, r.state]));
  const all = (rows, s) => rows.every((r) => r.state === s);

  ok('the list: solo, handoff, decisions and jobs', M.NEED.map((n) => n[0]).join() === 'solo,handoff,decisions,jobs');
  let rows = M.check(machine(CUR));
  ok('every mod current and loaded: all ok', all(rows, 'ok') && !/install or update/.test(M.report(rows)));
  rows = M.check(machine(Object.assign({}, CUR, { solo: '0.2.9' })));
  ok('a mod older than wanted is BEHIND, naming both versions', st(rows).solo === 'BEHIND' && st(rows).jobs === 'ok' && /^BEHIND\s+solo: installed 0\.2\.9, 0\.3\.0 or later/m.test(M.report(rows)));
  const { jobs, ...noJobs } = CUR;
  rows = M.check(machine(noJobs));
  ok('a mod not installed is MISSING, with the hint to install from the pack', st(rows).jobs === 'MISSING' && /enable-everywhere\.sh/.test(M.report(rows)));
  rows = M.check(machine(CUR, ['solo', 'handoff', 'jobs']));
  ok('installed but not in CLAUDE_CODE_PLUGIN_DIRS is OFF', st(rows).decisions === 'OFF' && st(rows).solo === 'ok');
  ok('a settings file with no list says nothing (ok)', all(M.check(machine(CUR, null)), 'ok'));
  ok('no settings file at all says nothing either', all(M.check(Object.assign(machine(CUR), { settings: '/m/none.json' })), 'ok'));
  ok('versions compare as numbers (0.10.0 is after 0.3.0, 1.0 after 0.1.0)', all(M.check(machine(Object.assign({}, CUR, { handoff: '0.10.0', jobs: '1.0' }))), 'ok')
    && M.atLeast('0.10.0', '0.3.0') && !M.atLeast('0.2.9', '0.3.0') && M.atLeast('0.3', '0.3.0'));

  // ---- the script solo runs ------------------------------------------------------------------------------------------
  const none = { DC_MODS_DIR: path.join(P.OUT, 'r_mods_none', 'mods'), DC_CLAUDE_SETTINGS: path.join(P.OUT, 'r_mods_none', 'settings.json') };
  let r = script(none, ['--check']);
  ok('tools/install-mods.sh --check exits 1 with nothing installed, one MISSING line a mod, the repo\'s own included', r.code === 1 &&
    (r.out.match(/^MISSING /gm) || []).length === 5 && /^MISSING dinglecraft-guard: not installed, this checkout has [\d.]+: run tools\/install-mods\.sh/m.test(r.out));
  {
    const fs = require('fs'), base = P.outDir('r_mods'), md = path.join(base, 'mods');
    fs.rmSync(base, { recursive: true, force: true });
    for (const [m, v] of Object.entries(CUR)) { fs.mkdirSync(path.join(md, m, '.claude-plugin'), { recursive: true }); fs.writeFileSync(path.join(md, m, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: m, version: v })); }
    fs.writeFileSync(path.join(base, 'settings.json'), JSON.stringify({ env: { CLAUDE_CODE_PLUGIN_DIRS: Object.keys(CUR).map((m) => path.join(md, m)).join(':') } }));
    const o = script({ DC_MODS_DIR: md, DC_CLAUDE_SETTINGS: path.join(base, 'settings.json') }, ['--check']);
    ok('--check passes with the owner\'s mods ok and the repo\'s own missing, reporting it (owner, 2026-12-09)', o.code === 0 &&
      /^MISSING dinglecraft-guard: not installed/m.test(o.out) && /^Reported only/m.test(o.out));
    fs.rmSync(base, { recursive: true, force: true });
  }
  r = script(none, []);
  ok('without --check and with no mods folder it installs nothing and says so', r.code === 1 && /no mods folder on this machine, so none installed/.test(r.out));

  // ---- the repo's own mods (tools/claude-mods/), installed with fake disk operations ------------------------------------
  const RM = '/m/repo-mods';
  function repoMachine(installed, listed) {
    const files = { [path.join(RM, 'dinglecraft-guard', '.claude-plugin', 'plugin.json')]: { version: '0.2.0' } };
    if (listed !== undefined) files[ST] = { env: { CLAUDE_CODE_PLUGIN_DIRS: listed.map((m) => path.join(MD, m)).join(':') } };
    if (installed) files[path.join(MD, 'dinglecraft-guard', '.claude-plugin', 'plugin.json')] = { version: installed };
    const did = [];
    const ops = { exists: (d) => d === MD, replaceDir: (a, b) => did.push(['dir', a, b]), copyFile: (a, b) => did.push(['file', a, b]) };
    return { o: { modsDir: MD, repoModsDir: RM, settings: ST, read: (f) => (f in files ? files[f] : null), ops, reader: '/m/shell.mjs' }, did };
  }
  ok('the repo keeps dinglecraft-guard, and its folder has a manifest', M.REPO_MODS.join() === 'dinglecraft-guard' &&
    require('fs').existsSync(path.join(M.REPO_MODS_DIR, 'dinglecraft-guard', '.claude-plugin', 'plugin.json')));
  let m = repoMachine(null), rr = M.install(m.o);
  ok('a repo mod not installed is copied in, with the shell reader as hooks/shell.mjs', rr[0].action === 'install' &&
    m.did.length === 2 && m.did[0][2] === path.join(MD, 'dinglecraft-guard') && m.did[1][1] === '/m/shell.mjs' &&
    m.did[1][2] === path.join(MD, 'dinglecraft-guard', 'hooks', 'shell.mjs') && /^INSTALLED dinglecraft-guard 0\.2\.0/.test(M.reportRepo(rr, true)));
  m = repoMachine('0.1.0'); rr = M.install(m.o);
  ok('an older installed copy is updated', rr[0].action === 'update' && m.did.length === 2 && /^UPDATED/.test(M.reportRepo(rr, true)));
  m = repoMachine('0.2.0'); rr = M.install(m.o);
  ok('the same version is left alone', rr[0].action === 'current' && m.did.length === 0);
  m = repoMachine('0.3.0'); rr = M.install(m.o);
  ok('a newer installed copy is left alone', rr[0].action === 'newer' && m.did.length === 0 && /left alone/.test(M.reportRepo(rr, true)));
  m = repoMachine(null); m.o.ops.exists = () => false;
  ok('with no mods folder nothing is copied', M.install(m.o) === null && m.did.length === 0);
  m = repoMachine(null);
  ok('plan() alone copies nothing', M.plan(m.o)[0].action === 'install' && m.did.length === 0);
  ok('an unknown argument exits 2', script(none, ['--install']).code === 2);

  // ---- the repo's own mods are reported only (owner, 2026-12-09): repoOk says whether they are fine, exitCode ignores it
  const chk = (installed, listed) => { const p = M.plan(repoMachine(installed, listed).o); return { ok: M.repoOk(p, false), text: M.reportRepo(p, false) }; };
  let c = chk(null);
  ok('--check: a repo mod not installed fails, saying how to install it', !c.ok && /^MISSING dinglecraft-guard: not installed, this checkout has 0\.2\.0: run tools\/install-mods\.sh/.test(c.text));
  c = chk('0.1.0');
  ok('--check: an older copy fails as BEHIND', !c.ok && /^BEHIND\s+dinglecraft-guard: installed 0\.1\.0, this checkout has 0\.2\.0/.test(c.text));
  c = chk('0.2.0', ['solo', 'handoff']);
  ok('--check: current but not in CLAUDE_CODE_PLUGIN_DIRS fails as OFF, naming enable-everywhere.sh', !c.ok && /^OFF\s+dinglecraft-guard: .*enable-everywhere\.sh/.test(c.text));
  ok('--check: current and loaded passes; newer passes; a settings file with no list says nothing',
    chk('0.2.0', ['solo', 'dinglecraft-guard']).ok && chk('0.3.0', ['dinglecraft-guard']).ok && chk('0.2.0').ok);
  m = repoMachine(null, ['solo']); rr = M.install(m.o);
  ok('install: a fresh copy that the settings do not list yet still fails, with the restart hint', !M.repoOk(rr, true) && /^INSTALLED .*enable-everywhere\.sh/.test(M.reportRepo(rr, true)));
  m = repoMachine(null); rr = M.install(m.o);
  ok('install: a fresh copy with no settings list passes', M.repoOk(rr, true));
  ok('install: no mods folder fails', !M.repoOk(null, true));
  ok('a checkout without the mod\'s folder fails', !M.repoOk([{ mod: 'x', action: 'absent', off: false }], false));
  c = chk(null);
  ok('reported only: a repo mod not ok adds the report-only line, and the owner\'s mods alone set the exit code',
    /^Reported only: this repository's own mods do not fail the check/m.test(c.text) && !/Reported only/.test(chk('0.2.0').text) &&
    M.exitCode(M.check(machine(CUR))) === 0 && M.exitCode(M.check(machine(noJobs))) === 1);

  // ---- what the handoff and solo mods write into the checkout stays out of git ---------------------------------------
  const ignored = (f) => spawnSync('git', ['check-ignore', '-q', f], { cwd: P.REPO }).status === 0;
  ok('git ignores .claude/handoffs/ and .claude/solo-questions.md', ignored('.claude/handoffs/2026-12-09-x.md') && ignored('.claude/solo-questions.md'));
  ok('.claude/settings.json itself stays tracked', !ignored('.claude/settings.json'));

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('CRASH', e && e.stack || e); process.exit(1); });
