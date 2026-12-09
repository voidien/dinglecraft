// r_guard: the Claude Code guard hook (tools/claude/guard.mjs) refuses the clearest breaks of CLAUDE.md's hard rules and
// lets everyday work through; .claude/settings.json wires it for every file tool and Bash.
// node tests/repo/r_guard.js
// Each case runs the hook once with a synthetic PreToolUse event on stdin: exit 2 is a refusal, exit 0 a pass. The hook
// reads nothing but its stdin and, for gh pr create, git's origin and upstream URLs. Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
const SKIPS = [];
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const HOOK = path.join(P.TOOLS, 'claude', 'guard.mjs');
function run(tool, input, cwd) {
  const env = Object.assign({}, process.env); delete env.TZ;
  const r = spawnSync(process.execPath, [HOOK], { cwd: cwd || P.REPO, env, input: JSON.stringify({ tool_name: tool, tool_input: input }), encoding: 'utf8' });
  return { code: r.status, err: r.stderr || '' };
}
const NO = (tool, input, rule) => { const r = run(tool, input);
  ok('refused: ' + tool + ' ' + (input.command || input.file_path) + ' (' + rule + ')', r.code === 2 && r.err.includes(rule)); };
const YES = (tool, input) => { const r = run(tool, input);
  ok('allowed: ' + tool + ' ' + (input.command || input.file_path), r.code === 0); };
const B = (command) => ({ command });
const F = (file_path) => ({ file_path });

// ---- the wiring -------------------------------------------------------------------------------------------------------
let S = null;
try { S = JSON.parse(fs.readFileSync(path.join(P.REPO, '.claude', 'settings.json'), 'utf8')); } catch (e) { S = null; }
ok('.claude/settings.json parses', !!S);
const pre = (S && S.hooks && S.hooks.PreToolUse) || [];
const wired = pre.filter((h) => (h.hooks || []).some((x) => x.type === 'command' && /tools\/claude\/guard\.mjs/.test(x.command || '')));
const matched = wired.map((h) => String(h.matcher || '')).join('|');
for (const t of ['Bash', 'Read', 'Edit', 'MultiEdit', 'Write', 'NotebookEdit'])
  ok('the guard is wired for ' + t, wired.length > 0 && new RegExp('(^|\\|)' + t + '($|\\|)').test(matched));
ok('the hook command finds the guard from the project folder, not an absolute path',
  wired.every((h) => h.hooks.every((x) => !/tools\/claude\/guard\.mjs/.test(x.command) || x.command.includes('$CLAUDE_PROJECT_DIR'))));
const deny = (S && S.permissions && S.permissions.deny) || [];
ok('settings deny reading .env files outright', deny.includes('Read(./.env)') && deny.includes('Read(./.env.*)'));
ok('settings allow no paid tool and no real brain', !JSON.stringify((S && S.permissions && S.permissions.allow) || []).match(/fal\.mjs|wave\.py|mg_art|npm run brain|dingle-brain/));

// ---- rule 2: secrets --------------------------------------------------------------------------------------------------
NO('Read', F('.env'), 'rule 2'); NO('Read', F('brain/.env.local'), 'rule 2'); NO('Edit', F('.env'), 'rule 2');
NO('Write', F('tools/x.pem'), 'rule 2'); NO('Read', F('id_ed25519'), 'rule 2');
NO('Bash', B('cat .env'), 'rule 2'); NO('Bash', B("grep FAL_KEY '.env'"), 'rule 2'); NO('Bash', B('cp .env.local out/env_copy'), 'rule 2');
NO('Bash', B('source ./.env && echo ok'), 'rule 2');
YES('Read', F('.env.example')); YES('Bash', B('cat .env.example')); YES('Bash', B('git check-ignore -v .env'));
YES('Bash', B('node -e "console.log(process.env.HOME ? 1 : 0)"')); YES('Bash', B("grep -n 'dotenv' brain/dingle-brain.mjs"));
// jq's filter reads a key named env; a file of that name next to it is still refused
YES('Bash', B("jq -r '.env.CLAUDE_CODE_PLUGIN_DIRS' ~/.claude/settings.json")); YES('Bash', B("jq -r --arg k v .env.PATH a.json | tr ':' ' '"));
NO('Bash', B('jq . .env'), 'rule 2'); NO('Bash', B('jq .env < .env'), 'rule 2'); NO('Bash', B("jq -r '.env.X' .env.local"), 'rule 2');
NO('Bash', B("jq --rawfile x .env -n '$x'"), 'rule 2'); NO('Bash', B('jq -f .env a.json'), 'rule 2'); NO('Bash', B("bash -c 'jq . .env'"), 'rule 2');

// ---- rule 3: paid calls -----------------------------------------------------------------------------------------------
NO('Bash', B('node tools/art/fal.mjs --model x'), 'rule 3'); NO('Bash', B('python3 tools/art/texpacks/wave.py'), 'rule 3');
NO('Bash', B('python3 tools/art/purgatory/run_wave.py --dry'), 'rule 3'); NO('Bash', B('python tools/art/malgorath/mg_art.py'), 'rule 3');
NO('Bash', B('cd tools/art/texpacks && python3 wave.py'), 'rule 3'); NO('Bash', B('npm run brain'), 'rule 3');
NO('Bash', B('npm run brain:launch'), 'rule 3'); NO('Bash', B('node brain/dingle-brain.mjs'), 'rule 3');
NO('Bash', B('node brain/launch.mjs --no-open'), 'rule 3'); NO('Bash', B('npm start --prefix brain'), 'rule 3');
YES('Bash', B('node tools/art/fal_selftest.mjs')); YES('Bash', B('npm run test:brain')); YES('Bash', B('node brain/selftest.mjs'));
YES('Bash', B('python3 tools/art/texpacks/pack_assets.py')); YES('Bash', B('npm run repack'));
YES('Bash', B('tools/grep-safe.sh FAL_KEY tools/art/fal.mjs | cut -c1-200'));

// ---- rules 4 and 5: frozen files --------------------------------------------------------------------------------------
NO('Edit', F('tests/core/smoke.js'), 'rule 5'); NO('Write', F('/x/repo/tests/core/stubs.js'), 'rule 5');
NO('Bash', B("sed -i 's/a/b/' tests/core/test.js"), 'rule 5'); NO('Bash', B('echo x >> tests/core/botsmoke.js'), 'rule 5');
NO('Bash', B('cp out/x.js tests/core/smoke.js'), 'rule 5'); NO('Bash', B('rm tests/core/stubs.js'), 'rule 5');
NO('Write', F('dist/dinglecraft_v6.9.html'), 'rule 4'); NO('Edit', F('DINGLECRAFT.html'), 'rule 4');
NO('Bash', B('cp dist/dinglecraft_v6.10.html DINGLECRAFT.html'), 'rule 4');
YES('Read', F('tests/core/smoke.js')); YES('Bash', B('node tests/core/test.js > out/t.log 2>&1'));
YES('Bash', B('cp tests/core/stubs.js out/stubs_copy.js')); YES('Edit', F('tests/repo/r_gate.js'));
YES('Bash', B('npm run build'));

// ---- rule 6: big generated text ---------------------------------------------------------------------------------------
NO('Read', F('build/hrassets.js'), 'rule 6'); NO('Read', F('dist/dinglecraft_v6.9.html'), 'rule 6');
NO('Read', F('assets/packed/hr/manifest.json'), 'rule 6'); NO('Read', F('build/tex.gen.js'), 'rule 6');
NO('Bash', B('cat build/hrassets.js'), 'rule 6'); NO('Bash', B('head -50 dist/dinglecraft_v6.9.html'), 'rule 6');
NO('Bash', B('grep -n THREE build/hrassets.js'), 'rule 6');
YES('Bash', B('wc -c dist/dinglecraft_v6.9.html')); YES('Bash', B('md5sum dist/dinglecraft_v6.9.html'));
YES('Bash', B('grep -c THREE build/hrassets.js')); YES('Bash', B('grep -n THREE build/hrassets.js | cut -c1-300'));
YES('Bash', B('head -c 200 build/hrassets.js')); YES('Bash', B('ls -la dist/'));
YES('Read', F('src/core/p07h_boot_loop.js')); YES('Read', F('build/head.html'));

// ---- section 1: git ---------------------------------------------------------------------------------------------------
NO('Bash', B('git push origin main'), 'section 1'); NO('Bash', B('git push -u origin HEAD:main'), 'section 1');
NO('Bash', B('git push --force origin fix/x'), 'section 1'); NO('Bash', B('git push -f origin fix/x'), 'section 1');
NO('Bash', B('git push origin +fix/x'), 'section 1'); NO('Bash', B('git push upstream fix/x'), 'section 1');
NO('Bash', B('gh pr create --title x --body y'), 'section 1');
NO('Bash', B('gh pr create --repo someone-else/dinglecraft --title x'), 'section 1');
YES('Bash', B('git push -u origin docs/maintenance-notes')); YES('Bash', B('git fetch upstream'));
YES('Bash', B('git push origin --delete fix/x'));
NO('Bash', B('cd sub && git push origin main'), 'section 1'); NO('Bash', B('git -C sub push origin main'), 'section 1');
NO('Bash', B('git push -uf origin fix/x'), 'section 1');
// rule 7: commits written by any git command carry UTC (the test runs the hook with TZ unset, like a normal shell)
NO('Bash', B('git rebase origin/main'), 'rule 7'); NO('Bash', B('git commit -m x'), 'rule 7');
NO('Bash', B('git cherry-pick abc123'), 'rule 7'); NO('Bash', B('git merge origin/main'), 'rule 7');
NO('Bash', B('TZ=Europe/Paris git commit -m x'), 'rule 7'); NO('Bash', B('git -C sub rebase main'), 'rule 7');
YES('Bash', B('TZ=UTC0 git rebase origin/main')); YES('Bash', B('TZ=UTC0 git commit -q -F out/msg.txt'));
YES('Bash', B('env TZ=UTC0 git cherry-pick abc123')); YES('Bash', B('git merge --ff-only origin/main'));
YES('Bash', B('git rebase --abort')); YES('Bash', B('git pull --ff-only'));
// text that only mentions a refused command is not a command: a heredoc body, a quoted message
YES('Bash', B("cat > out/notes.md <<'EOF'\nNever git push origin main; gh pr create needs --repo.\nDo not cat .env or run node tools/art/fal.mjs.\nEOF\nwc -l out/notes.md"));
YES('Bash', B("cat > out/x.txt <<EOF\ncat build/hrassets.js\nEOF"));
NO('Bash', B("cat > out/notes.md <<'EOF'\ntext\nEOF\ngit push origin main"), 'section 1');

// ---- disguises the shell reader (tools/claude/shell.mjs) unwraps -----------------------------------------------------
NO('Bash', B('eval "git push origin main"'), 'section 1'); NO('Bash', B("bash -c 'git push origin main'"), 'section 1');
NO('Bash', B("sh <<'EOF'\ngit push origin main\nEOF"), 'section 1'); NO('Bash', B('echo "git push origin main" | bash'), 'section 1');
NO('Bash', B('B=main; git push origin $B'), 'section 1');
NO('Bash', B('node -e "require(\'child_process\').execSync(\'git push origin main\')"'), 'section 1');
NO('Bash', B('xargs -a out/list.txt node tools/art/fal.mjs'), 'rule 3'); NO('Bash', B('cd tools && node art/fal.mjs'), 'rule 3');
NO('Bash', B('cd tools/art && node ./fal.mjs'), 'rule 3'); NO('Bash', B('(cd brain && npm start)'), 'rule 3');
NO('Bash', B('cd brain && node launch.mjs'), 'rule 3');
NO('Bash', B("cat '.e'nv"), 'rule 2'); NO('Bash', B('cd tests && cat ../.env'), 'rule 2');
NO('Bash', B("bash -c 'cat build/hrassets.js'"), 'rule 6');
// everyday commands still pass: a commit message that mentions refused commands, pipes, cd into a folder
YES('Bash', B("TZ=UTC0 git commit -q -F - <<'EOF'\ntools: x\n\nNever git push origin main or cat .env.\nEOF"));
YES('Bash', B('timeout 600 node tests/repo/r_guard.js | tail -5')); YES('Bash', B('cd brain && npm test'));
YES('Bash', B('cd tools/art && node fal_selftest.mjs')); YES('Bash', B("bash -c 'git push -u origin fix/x'"));
YES('Bash', B('cd src && ls -la'));
const GSRC = fs.readFileSync(HOOK, 'utf8');
ok('the guard loads the reader inside try, so a broken reader leaves the pattern checks working',
  /try \{ READER = await import\('\.\/shell\.mjs'\); \} catch/.test(GSRC) && /try \{ segs = READER\.segments\(/.test(GSRC));
ok('the reader runs nothing: it imports no module', !/^\s*import\b|require\(/m.test(fs.readFileSync(path.join(P.TOOLS, 'claude', 'shell.mjs'), 'utf8').replace(/\/\/.*$/gm, '')));
let fork = '';
try { const u = execFileSync('git', ['-C', P.REPO, 'remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const m = u.match(/[:/]([^/:]+\/[^/]+?)(?:\.git)?$/); fork = m ? m[1] : ''; } catch (e) { fork = ''; }
if (fork) YES('Bash', B('gh pr create --repo ' + fork + ' --base main --head fix/x --title x --body-file out/pr.md'));
else SKIPS.push('gh pr create to the fork (no origin remote)');
// the owner's one exception (2026-12-09): a performance fix, from an upstream/perf-* branch, may go to the upstream
// repository. Checked in a throwaway repository under out/ with both remotes, so it runs in CI too.
{ const D = path.join(P.outDir('r_guard'), 'remotes');
  fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true });
  execFileSync('git', ['init', '-q', D]);
  execFileSync('git', ['-C', D, 'remote', 'add', 'origin', 'https://github.com/forker/game.git']);
  execFileSync('git', ['-C', D, 'remote', 'add', 'upstream', 'https://github.com/maker/game.git']);
  const UP = (cmd, yes, name) => { const r = run('Bash', B(cmd), D);
    ok((yes ? 'allowed: ' : 'refused: ') + name, yes ? r.code === 0 : r.code === 2 && r.err.includes('section 1')); };
  UP('gh pr create --repo maker/game --base main --head forker:upstream/perf-xp-orbs --title x --body-file out/pr.md', true, 'a performance fix PR to upstream from upstream/perf-*');
  UP('gh pr create --repo maker/game --head=upstream/perf-mesher --title x', true, 'the same with --head=');
  UP('gh pr create --repo forker/game --head fix/x --title x', true, 'a PR to the fork');
  UP('gh pr create --repo maker/game --base main --head forker:fix/xp-orbs --title x', false, 'a PR to upstream from another branch');
  UP('gh pr create --repo maker/game --title x', false, 'a PR to upstream with no --head');
  UP('gh pr create --repo someone/game --head forker:upstream/perf-x --title x', false, 'an upstream/perf-* PR to a third repository');
  UP('git push upstream upstream/perf-xp-orbs', false, 'a push to upstream, even of an upstream/perf-* branch');
  // the owner's exception (2026-12-09, d1209-mirror-push): main, plainly, to the remote named mirror, when it pushes to
  // neither GitHub nor origin nor upstream
  UP('git push mirror main', false, 'main to a mirror remote that does not exist');
  execFileSync('git', ['-C', D, 'remote', 'add', 'mirror', 'ssh://forge.example/forker/game.git']);
  UP('git push mirror main', true, 'main to the mirror');
  UP('git push -q mirror main', true, 'main to the mirror, quietly');
  UP('git push mirror main:main', true, 'main:main to the mirror');
  UP('git push mirror refs/heads/main:refs/heads/main', true, 'refs/heads/main to the mirror');
  UP('git push origin main', false, 'main to origin, with a mirror set up');
  UP('git push mirror fix/x:main', false, 'another branch onto the mirror\'s main');
  UP('git push mirror main fix/x:main', false, 'main and another branch onto main at once');
  UP('git push --force mirror main', false, 'a force-push to the mirror');
  UP('git push mirror +main', false, 'a + force-push to the mirror');
  UP('git push --delete mirror main', false, 'deleting the mirror\'s main');
  UP('git push -o x mirror main', false, 'main to the mirror with another option');
  execFileSync('git', ['-C', D, 'remote', 'set-url', '--push', 'mirror', 'https://github.com/someone/game.git']);
  UP('git push mirror main', false, 'main to a mirror whose push URL is GitHub');
  execFileSync('git', ['-C', D, 'remote', 'set-url', '--push', 'mirror', 'ssh://forge.example/forker/game.git']);
  execFileSync('git', ['-C', D, 'remote', 'set-url', '--push', 'origin', 'ssh://forge.example/forker/game.git']);
  UP('git push mirror main', false, 'main to a mirror that pushes where origin does');
  fs.rmSync(D, { recursive: true, force: true }); }

// ---- anything it cannot read passes -----------------------------------------------------------------------------------
const junk = spawnSync(process.execPath, [HOOK], { cwd: P.REPO, input: 'not json', encoding: 'utf8' });
ok('unreadable input passes (exit 0)', junk.status === 0);
YES('Glob', { pattern: '**/.env' });

if (SKIPS.length) console.log('  (' + SKIPS.length + ' skipped: ' + SKIPS.join('; ') + ')');
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
