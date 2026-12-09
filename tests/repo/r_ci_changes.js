// r_ci_changes: CI skips the game groups and the brain self-test for a change of docs only, and runs everything otherwise
// or on any doubt. Checks tools/ci_changes.mjs (the pure rule, and its CLI on this checkout's own history, read only) and
// how .github/workflows/ci.yml wires it: the repo group and the scan run on every change.
// node tests/repo/r_ci_changes.js
// Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');
const { pathToFileURL } = require('url');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

(async () => {
  const TOOL = path.join(P.TOOLS, 'ci_changes.mjs');
  const { isDoc, needsCode, ciDone } = await import(pathToFileURL(TOOL).href);

  // ---- the rule ---------------------------------------------------------------------------------------------------------
  ok('Markdown anywhere is a doc', isDoc('HANDOFF.md') && isDoc('docs/progress/x.md') && isDoc('brain/README.md') && isDoc('CLAUDE.md'));
  ok('anything under docs/ is a doc', isDoc('docs/img/a.png'));
  ok('code, html, tests, assets, workflows and build files are not docs', !['src/core/p01a_prologue.js', 'html/dom/help.html',
    'tests/repo/r_gate.js', 'assets/logo.png', '.github/workflows/ci.yml', 'package.json', 'LICENSE', 'tools/verify.sh'].some(isDoc));
  ok('docs only: the game groups are skipped', needsCode(['README.md', 'docs/ROADMAP.md']) === false);
  ok('one code file among docs runs everything', needsCode(['README.md', 'src/ui/p28_patch_notes.js']) === true);
  ok('no files, or files unread, run everything', needsCode([]) === true && needsCode(null) === true && needsCode(undefined) === true);

  // ---- the "ci done" summary: passes only when every job passed or was skipped on purpose -----------------------------------
  const run = (code, o = {}) => Object.assign({ changes: { result: 'success', outputs: { code } }, scan: { result: 'success' } },
    code === 'false' ? { game: { result: 'skipped' }, brain: { result: 'skipped' }, docs: { result: 'success' } }
      : { game: { result: 'success' }, brain: { result: 'success' }, docs: { result: 'skipped' } }, o);
  ok('ci done: a code change with every job green passes', ciDone(run('true')).length === 0);
  ok('ci done: a docs-only change (game and brain skipped, docs green) passes', ciDone(run('false')).length === 0);
  ok('ci done: a failed or cancelled job fails it', ciDone(run('true', { game: { result: 'failure' } })).length === 1
    && ciDone(run('false', { docs: { result: 'cancelled' } })).length === 1 && ciDone(run('true', { scan: { result: 'failure' } })).length === 1);
  ok('ci done: a skip the switch did not call for fails it (game skipped on a code change, docs skipped on docs only)',
    ciDone(run('true', { game: { result: 'skipped' } })).length === 1 && ciDone(run('false', { docs: { result: 'skipped' } })).length === 1);
  ok('ci done: a failed changes job fails it, and its skips are not excused', ciDone(run('false', { changes: { result: 'failure' } })).length >= 3);
  ok('ci done: a missing job or no context fails it', ciDone((({ brain, ...r }) => r)(run('true'))).length === 1 && ciDone(null).length === 1
    && ciDone(undefined).length === 1);

  // ---- the CLI on this checkout's own history (read only) ----------------------------------------------------------------
  const cli = (...a) => spawnSync(process.execPath, [TOOL, ...a], { cwd: P.REPO, encoding: 'utf8' });
  const say = (r) => (r.stdout || '').trim();
  ok('no base (a new branch) runs everything', say(cli('', 'HEAD')) === 'code=true' && say(cli('0000000000000000000000000000000000000000', 'HEAD')) === 'code=true');
  ok('an unknown base (a force push) runs everything', say(cli('1234567890123456789012345678901234567890', 'HEAD')) === 'code=true');
  let head = '';
  try { head = execFileSync('git', ['-C', P.REPO, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) {}
  if (head) {
    ok('the same commit on both sides (no files) runs everything', say(cli(head, head)) === 'code=true');
    const docsOnly = (() => { try { return execFileSync('git', ['-C', P.REPO, 'log', '--format=%H', '-n', '400', '--', 'docs'], { encoding: 'utf8' }).split('\n').filter(Boolean); } catch (e) { return []; } })()
      .find((c) => { try { const f = execFileSync('git', ['-C', P.REPO, 'diff', '--name-only', c + '^', c], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean); return f.length && f.every(isDoc); } catch (e) { return false; } });
    if (docsOnly) ok('a docs-only commit in this history says code=false', say(cli(docsOnly + '^', docsOnly)) === 'code=false');
    else console.log('  (1 skipped: no docs-only commit in the last 400 that touch docs/)');
  } else console.log('  (2 skipped: not a git checkout)');

  // ---- the workflow ------------------------------------------------------------------------------------------------------
  const ci = fs.readFileSync(path.join(P.REPO, '.github', 'workflows', 'ci.yml'), 'utf8');
  const job = (name) => { const m = ci.match(new RegExp('^  ' + name + ':\\n([\\s\\S]*?)(?=^  [a-z]+:\\n|(?![\\s\\S]))', 'm')); return m ? m[1] : ''; };
  const changes = job('changes'), game = job('game'), docs = job('docs'), brain = job('brain'), scan = job('scan');
  ok('a changes job runs the tool on the base and the head, with full history', /node tools\/ci_changes\.mjs "\$BASE" "\$GITHUB_SHA" >> "\$GITHUB_OUTPUT"/.test(changes)
    && /fetch-depth: 0/.test(changes) && /code: \$\{\{ steps\.diff\.outputs\.code \}\}/.test(changes));
  ok('a pull request diffs from its base, a push from the commit before it', /github\.event\.pull_request\.base\.sha/.test(changes) && /github\.event\.before/.test(changes));
  ok('the game groups skip only on code == false (a missing answer runs them)', /needs: changes/.test(game) && /if: needs\.changes\.outputs\.code != 'false'/.test(game));
  ok('the brain self-test skips only on code == false', /needs: changes/.test(brain) && /if: needs\.changes\.outputs\.code != 'false'/.test(brain));
  ok('a docs-only change still runs the repo group', /if: needs\.changes\.outputs\.code == 'false'/.test(docs) && /scripts\/gate\.mjs --once --group repo/.test(docs));
  ok('CI runs on pull requests and on pushes to main only (once per change, not twice)', /^on:\n  push:\n    branches: \[main\]\n  pull_request:\n/m.test(ci));
  ok('the secrets scan runs on every change', /tools\/scan_secrets\.mjs/.test(scan) && !/needs:|if:/.test(scan));
  const done = job('done');
  ok('"ci done" always runs, needs every other job and hands their results to ci_changes --done',
    /name: ci done/.test(done) && /if: always\(\)/.test(done) && /needs: \[changes, game, docs, brain, scan\]/.test(done)
    && /NEEDS: \$\{\{ toJSON\(needs\) \}\}/.test(done) && /node tools\/ci_changes\.mjs --done/.test(done));
  const jobs = [...ci.slice(ci.indexOf('\njobs:\n')).matchAll(/^  ([a-z]+):\n/gm)].map((m) => m[1]).filter((j) => j !== 'done');
  ok('"ci done" needs every job in the workflow (' + jobs.join(', ') + ')', jobs.length > 0 && jobs.every((j) => new RegExp('needs: \\[[^\\]]*\\b' + j + '\\b').test(done)));
  const cliDone = (needs) => spawnSync(process.execPath, [TOOL, '--done'], { cwd: P.REPO, encoding: 'utf8', env: { ...process.env, NEEDS: needs } });
  ok('ci_changes --done exits 0 on a green run and 1 on a red one or bad JSON', cliDone(JSON.stringify(run('false'))).status === 0
    && cliDone(JSON.stringify(run('true', { brain: { result: 'failure' } }))).status === 1 && cliDone('not json').status === 1);

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
