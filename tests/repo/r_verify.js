// r_verify: tools/verify.sh chooses its checks from the files a branch changed: the quick tier and the scan always, the
// branch's progress notes when it has some, and with --groups the gate groups those files reach (every group for shared
// code). Runs the script's --plan mode only, with VERIFY_FILES standing in for the diff: nothing runs, nothing is written.
// node tests/repo/r_verify.js
// Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
const SKIPS = [];
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const SH = path.join(P.TOOLS, 'verify.sh');
const bash = spawnSync('bash', ['-c', 'echo ok'], { encoding: 'utf8' });
if (bash.status !== 0) { SKIPS.push('no bash on this machine'); console.log('  (1 skipped: no bash on this machine)'); console.log('0 passed, 0 failed'); process.exit(0); }

function plan(files, ...args) { return planDel(files, [], ...args); }
function planDel(files, deleted, ...args) {
  const r = spawnSync('bash', [SH, '--plan', ...args], { cwd: P.REPO, encoding: 'utf8', env: Object.assign({}, process.env, { VERIFY_FILES: files.join('\n'), VERIFY_DELETED: deleted.join('\n') }) });
  const out = r.stdout || '';
  const line = (k) => ((out.match(new RegExp('^' + k + ': (.*)$', 'm')) || [])[1] || '').trim();
  return { code: r.status, checks: line('checks').split(/\s+/).filter(Boolean), groups: line('groups touched').split(/\s+/).filter((g) => g && g !== 'none'), out };
}
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// ---- always the quick tier and the scan; notes when the branch has some ---------------------------------------------
let r = plan(['docs/ROADMAP.md', 'tools/README.md', 'tests/repo/r_gate.js']);
ok('docs, tools and repo tests: the quick tier and the scan only', r.code === 0 && same(r.checks, ['quick', 'scan']) && r.groups.length === 0);
r = plan(['docs/progress/some-change.md']);
ok('a progress note adds the notes check', same(r.checks, ['quick', 'scan', 'notes']));
r = planDel(['docs/progress/a.md', 'docs/progress/b.md'], ['docs/progress/a.md', 'docs/progress/b.md']);
ok('notes the branch deleted (a fold) add no notes check', r.code === 0 && same(r.checks, ['quick', 'scan']));
r = planDel(['docs/progress/a.md', 'docs/progress/b.md'], ['docs/progress/a.md']);
ok('a note kept beside a deleted one still adds the notes check', same(r.checks, ['quick', 'scan', 'notes']));
r = plan(['docs/progress/README.md']);
ok('the notes README is not a note', same(r.checks, ['quick', 'scan']));
r = plan([]);
ok('no changes: still the quick tier and the scan', r.code === 0 && same(r.checks, ['quick', 'scan']));

// ---- the groups a file reaches -----------------------------------------------------------------------------------------
const reach = (f) => plan([f]).groups;
ok('an update file reaches its own group (purgatory)', same(reach('src/purgatory/p3_x.js'), ['purgatory']));
ok('a texture-pack file reaches texpacks and og_trace', same(reach('src/texpacks/t_x.js'), ['texpacks', 'og_trace']));
ok('the AI players and the brain reach pilot', same(reach('src/ai_players/a.js'), ['pilot']) && same(reach('brain/prompts.mjs'), ['pilot']));
ok('creativity and malgorath reach their own groups', same(reach('tests/creativity/c0_smoke.js'), ['creativity']) && same(reach('src/malgorath/hr/x.js'), ['malgorath']));
ok('a core UI suite reaches core', same(reach('tests/ui/u_scale.js'), ['core']));
ok('the world and entity suites reach core', same(reach('tests/world/w_ticks.js'), ['core']) && same(reach('tests/entities/e_snail.js'), ['core']));
const gate = JSON.parse(fs.readFileSync(path.join(P.REPO, 'tests', 'gate.json'), 'utf8'));
const every = gate.groups.filter((g) => g !== 'repo');
for (const f of ['src/core/p07h_boot_loop.js', 'html/dom/help.html', 'scripts/build.mjs', 'tests/lib/hr_boot.js', 'tests/gate.json', 'src/ORDER.txt'])
  ok('shared code reaches every gate group but repo: ' + f, same(reach(f), every));
const byDir = new Map();   /* one suite per folder and group is enough: the mapping reads folders */
for (const e of gate.entries) if (e.group !== 'repo') byDir.set(path.dirname(e.suite) + ' ' + e.group, e);
const strays = [...byDir.values()].filter((e) => !reach(e.suite).includes(e.group)).map((e) => e.suite + ' (' + e.group + ')');
ok('every gate suite\'s own folder reaches its group' + (strays.length ? ' (not: ' + strays.join(', ') + ')' : ''), strays.length === 0);
ok('every gate group but repo can be reached', every.every((g) => ['src/texpacks/a.js', 'src/purgatory/a.js', 'src/ai_players/a.js', 'src/creativity/a.js', 'src/malgorath/a.js', 'tests/core/test.js']
  .some((f) => reach(f).includes(g))));

// ---- the modes -----------------------------------------------------------------------------------------------------------
r = plan(['src/purgatory/p3_x.js', 'src/creativity/c.js']);
ok('without --groups, touched groups are only reported', same(r.checks, ['quick', 'scan']) && same(r.groups, ['purgatory', 'creativity']));
r = plan(['src/purgatory/p3_x.js', 'src/creativity/c.js'], '--groups');
ok('--groups runs the touched groups in one gate call', r.checks.includes('groups:purgatory,creativity') && r.checks.includes('quick'));
r = plan(['docs/x.md'], '--groups');
ok('--groups with no group touched adds nothing', same(r.checks, ['quick', 'scan']));
r = plan(['docs/progress/a.md'], 'all');
ok('all runs the whole gate, the scan and the notes', same(r.checks, ['gate-all', 'scan', 'notes']));
const bad = spawnSync('bash', [SH, '--nope'], { cwd: P.REPO, encoding: 'utf8' });
ok('an unknown argument exits 2 and runs nothing', bad.status === 2 && /unknown argument/.test(bad.stderr));

if (SKIPS.length) console.log('  (' + SKIPS.length + ' skipped: ' + SKIPS.join('; ') + ')');
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
