// r_dcguard: the dinglecraft-guard Claude Code mod (tools/claude-mods/dinglecraft-guard/), kept in this repository and
// installed by tools/install-mods.sh. Its rules are plain functions (hooks/rules.mjs), checked here without Claude Code;
// register.ts, which wires them to Claude Code's hooks, is checked by its text and then run end to end on a fake engine
// (tests/lib/mod_engine.js) with a fake git, kill and ps. Nothing is read outside the repo or written.
// node tests/repo/r_dcguard.js
// Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
const SKIPS = [];
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const DIR = path.join(P.TOOLS, 'claude-mods', 'dinglecraft-guard');
(async () => {
  const R = await import(pathToFileURL(path.join(DIR, 'hooks', 'rules.mjs')).href);
  const S = await import(pathToFileURL(path.join(P.TOOLS, 'claude', 'shell.mjs')).href);
  const segs = (c) => S.segments(c, '/r', { HOME: '/h' });

  // ---- the manifest and the wiring ------------------------------------------------------------------------------------
  let man = null; try { man = JSON.parse(fs.readFileSync(path.join(DIR, '.claude-plugin', 'plugin.json'), 'utf8')); } catch (e) { man = null; }
  ok('plugin.json names the mod and a version', !!man && man.name === 'dinglecraft-guard' && /^\d+\.\d+\.\d+$/.test(man.version));
  ok('plugin.json holds no path and no host (it is public)', !!man && !/\/home\/|\/Users\/|\.ts\.net|userConfig/.test(JSON.stringify(man)));
  let hooks = null; try { hooks = JSON.parse(fs.readFileSync(path.join(DIR, 'hooks', 'hooks.json'), 'utf8')); } catch (e) { hooks = null; }
  ok('hooks.json loads register.ts', !!hooks && JSON.stringify(hooks.modules) === '["./register.ts"]');
  const reg = fs.readFileSync(path.join(DIR, 'hooks', 'register.ts'), 'utf8');
  ok('register.ts takes its rules from rules.mjs and the reader from shell.mjs', /from '\.\/rules\.mjs'/.test(reg) && /from '\.\/shell\.mjs'/.test(reg));
  ok('register.ts guards Bash, every file-writing tool and /guard', /tool: 'Bash'/.test(reg) && /\['Edit', 'Write', 'MultiEdit', 'NotebookEdit'\]/.test(reg) && /command: 'guard'/.test(reg));
  ok('every hook lets the call through when a check throws', (reg.match(/\.catch\(\(\$, e, next\) => next\(e\)\)/g) || []).length === 2);
  ok('it finds a DINGLECRAFT checkout by its origin, never a path', /isDinglecraftOrigin\(/.test(reg) && !/\/home\/|\/Users\//.test(reg));
  const strip = require('module').stripTypeScriptTypes;
  if (typeof strip === 'function') {
    let parsed = false;
    try { new Function(strip(reg).replace(/^\s*import\b.*$/gm, '').replace(/^export /gm, '')); parsed = true; } catch (e) { console.log('  ' + e.message); }
    ok('register.ts is valid TypeScript with erasable types only (strips and parses)', parsed);
  } else SKIPS.push('register.ts syntax (this Node has no stripTypeScriptTypes)');
  ok('the reader is not kept twice: the mod folder has no shell.mjs (install copies tools/claude/shell.mjs in)', !fs.existsSync(path.join(DIR, 'hooks', 'shell.mjs')));

  // ---- which checkout -------------------------------------------------------------------------------------------------
  ok('an origin named dinglecraft is a DINGLECRAFT checkout (https, ssh, .git)', R.isDinglecraftOrigin('https://github.com/someone/dinglecraft.git') &&
    R.isDinglecraftOrigin('github.com:someone/dinglecraft') && R.isDinglecraftOrigin('ssh://host:2222/owner/DINGLECRAFT.git'));
  ok('another repository is not', !R.isDinglecraftOrigin('https://github.com/someone/other-game.git') && !R.isDinglecraftOrigin('https://github.com/someone/dinglecraft-tools') && !R.isDinglecraftOrigin(null));

  // ---- a second heavy job ---------------------------------------------------------------------------------------------
  for (const c of ['tools/verify.sh', 'bash tools/verify.sh --groups', 'npm test', 'npm run test:quick', 'npm run gate', 'node scripts/gate.mjs --once --group core',
    'npm run bench', 'npm run soak', 'node tools/bench/soak.mjs', 'node tools/qa/boot_check.mjs --launch --port 9341', './verify.sh', 'node gate.mjs --once'])
    ok('heavy: ' + c, R.isHeavy(c));
  for (const c of ['tools/verify.sh --plan', 'npm run build', 'node tests/repo/r_guard.js', 'npm run test:brain', 'node scripts/gate.mjs --help', 'grep verify.sh tools/README.md', 'node tools/qa/boot_check.mjs'])
    ok('not heavy: ' + c, !R.isHeavy(c));
  const ps = '  101 /usr/bin/node scripts/gate.mjs --once --group core\n  202 bash tools/verify.sh\n  303 vim notes.txt\n  404 grep scripts/gate.mjs\n';
  ok('the heavy processes in ps output, without grep and without skipped pids', JSON.stringify(R.heavyProcesses(ps, [202]).map((p) => p.pid)) === '[101]');
  ok('a heavy job while the lock is held is refused, naming the pid', /another heavy job is running \(the heavy-job lock is held by pid 77\)/.test(R.heavyVerdict(segs('npm test'), 77, []) || ''));
  ok('a heavy job while a heavy process runs is refused', /pid 101 runs/.test(R.heavyVerdict(segs('tools/verify.sh'), 0, R.heavyProcesses(ps)) || ''));
  ok('a heavy job hidden one step away is seen (bash -c, cd, a pipe)', !!R.heavyVerdict(segs("bash -c 'npm test'"), 77, []) &&
    !!R.heavyVerdict(segs('cd tools && ./verify.sh 2>&1 | tail -5'), 77, []));
  ok('a heavy job with nothing else running passes', R.heavyVerdict(segs('npm test'), 0, []) === null);
  ok('a light command while a heavy job runs passes', R.heavyVerdict(segs('git status && npm run build'), 77, R.heavyProcesses(ps)) === null);

  // ---- edits on main --------------------------------------------------------------------------------------------------
  ok('an Edit of a tracked file in a checkout on main is refused, saying to branch', /checkout on main.*Branch first/.test(R.mainVerdict('Edit', 'src/x.js', 'main', false) || ''));
  ok('an ignored file on main passes (a handoff, CLAUDE.local.md, out/)', R.mainVerdict('Write', '.claude/handoffs/h.md', 'main', true) === null);
  ok('an Edit on a branch passes', R.mainVerdict('Edit', 'src/x.js', 'fix/x', false) === null && R.mainVerdict('Edit', 'src/x.js', '', false) === null);

  // ---- hot spots ------------------------------------------------------------------------------------------------------
  for (const f of ['src/core/p01a_prologue.js', 'package.json', 'src/ui/p28_patch_notes.js', 'scripts/guards.json', 'html/dom/help.html', 'src/ORDER.txt', 'PROGRESS.md', './src/ORDER.txt'])
    ok('hot spot: ' + f, /hot spot the orchestrator owns/.test(R.hotSpotNote(f) || ''));
  for (const f of ['brain/package.json', 'src/core/p01b_x.js', 'docs/progress/x.md', 'html/ORDER.txt'])
    ok('not a hot spot: ' + f, R.hotSpotNote(f) === null);

  // ---- /guard ---------------------------------------------------------------------------------------------------------
  ok('/guard off pauses 60 min by default', JSON.stringify(R.guardArgs('off')) === '{"off":60}');
  ok('/guard off 15 pauses 15 min; at most a day; a bad number is 60', R.guardArgs('off 15').off === 15 && R.guardArgs('off 99999').off === 1440 && R.guardArgs('off x').off === 60 && R.guardArgs(' off  -3').off === 60);
  ok('/guard on and bare /guard', R.guardArgs('on').on === true && R.guardArgs('').status === true && R.guardArgs(undefined).status === true);
  ok('the status says paused or on, and lists the rules', /paused for 5 more min/.test(R.statusText(5 * R.MINUTE, 0)) && /^dinglecraft-guard is on\./.test(R.statusText(0, 1)) && /\/guard off \[minutes\]/.test(R.statusText(0, 1)));

  // ---- end to end: the real register.ts on a fake engine (tests/lib/mod_engine.js) -------------------------------------
  const ME = require('../lib/mod_engine.js');
  const register = await ME.loadRegister(path.join(DIR, 'hooks', 'register.ts'), { './shell.mjs': path.join(P.TOOLS, 'claude', 'shell.mjs') });
  if (!register) SKIPS.push('end to end (this Node has no stripTypeScriptTypes)');
  else {
    // A DINGLECRAFT checkout at /r, answered by a fake git, kill and ps. w: origin, branch, lock (pid in the lock file),
    // alive (live pids), ps (the process list), ignored (absolute paths git ignores).
    const world = (w = {}) => {
      const W = { origin: 'https://github.com/someone/dinglecraft.git', branch: 'fix/x', lock: 0, alive: [], ps: '', ignored: [], ...w };
      const eng = ME.makeEngine({ cwd: '/r', env: { HOME: '/h' }, files: W.lock ? { '/r/.git/dinglecraft-verify.lock/pid': W.lock + '\n' } : {},
        run: (a) => {
          if (a[0] === 'git') {
            const dir = a[2], rest = a.slice(3).join(' ');
            if (dir !== '/r' && !dir.startsWith('/r/')) return { exitCode: 128 };
            if (rest === 'rev-parse --show-toplevel') return { stdout: '/r\n' };
            if (rest === 'remote get-url origin') return { stdout: W.origin + '\n' };
            if (rest === 'branch --show-current') return { stdout: W.branch + '\n' };
            if (rest === 'rev-parse --path-format=absolute --git-common-dir') return { stdout: '/r/.git\n' };
            if (a[3] === 'check-ignore') return { exitCode: W.ignored.includes(a[5]) ? 0 : 1 };
          }
          if (a[0] === 'kill') return { exitCode: W.alive.includes(+a[2]) ? 0 : 1 };
          if (a[0] === 'ps') return { stdout: W.ps };
          return undefined;
        } });
      register(eng.on);
      return eng;
    };
    const bash = (eng, command) => eng.fire('tool.call', { tool: 'Bash', command });
    const edit = (eng, tool, file_path) => eng.fire('tool.call', { tool, file_path });
    const guard = (eng, args) => eng.fire('command.run', { command: 'guard', args });

    let eng = world();
    await eng.fire('session.start', {});
    ok('e2e: session start registers /guard', eng.st.commands.length === 1 && eng.st.commands[0].name === 'guard');
    ok('e2e: one Bash hook, four file-tool hooks, one /guard hook, every tool hook with a catch',
      eng.hooks.filter((h) => h.event === 'tool.call').length === 5 && eng.hooks.filter((h) => h.event === 'tool.call').every((h) => !!h.onError) &&
      eng.hooks.filter((h) => h.event === 'command.run').length === 1);

    eng = world({ lock: 77, alive: [77] });
    let r = await bash(eng, 'npm test');
    ok('e2e: npm test while a live pid holds the lock is refused, and the call never runs',
      !r.ran && /the heavy-job lock is held by pid 77/.test(r.result && r.result.deny || '') && eng.st.logs.some((l) => /second heavy job/.test(l)));
    r = await bash(eng, 'git status && npm run build');
    ok('e2e: a light command with the lock held runs', r.ran && !(r.result && r.result.deny));
    eng = world({ lock: 77, alive: [77] });
    r = await bash(eng, 'git log --oneline -3');
    ok('e2e: a command naming no heavy tool runs without reading the lock', r.ran && !eng.st.runs.some((c) => /^kill|^ps |git-common-dir/.test(c)));
    eng = world({ lock: 77, alive: [77] });
    r = await bash(eng, "cd tools && bash -c 'npm run gate' | tail -3");
    ok('e2e: a heavy job hidden behind cd, bash -c and a pipe is refused', !r.ran && !!(r.result && r.result.deny));

    eng = world({ lock: 77, alive: [] });
    r = await bash(eng, 'npm test');
    ok('e2e: a lock left by a dead pid, with nothing heavy in ps, lets npm test run', r.ran && eng.st.runs.some((c) => c === 'kill -0 77') && eng.st.runs.some((c) => /^ps /.test(c)));
    eng = world({ ps: '  101 /usr/bin/node scripts/gate.mjs --once --group core\n' });
    r = await bash(eng, 'tools/verify.sh');
    ok('e2e: with no lock, a heavy process in ps refuses a second one', !r.ran && /pid 101 runs/.test(r.result && r.result.deny || ''));
    eng = world({ lock: 77, alive: [77], origin: 'https://github.com/someone/other-game.git' });
    r = await bash(eng, 'npm test');
    ok('e2e: outside a DINGLECRAFT checkout nothing is refused', r.ran && !eng.st.runs.some((c) => /^kill|^ps /.test(c)));

    eng = world({ branch: 'main' });
    r = await edit(eng, 'Edit', 'src/x.js');
    ok('e2e: an Edit of a tracked file on main is refused (a relative path, read from the cwd)', !r.ran && /checkout on main.*Branch first/.test(r.result && r.result.deny || ''));
    eng = world({ branch: 'main', ignored: ['/r/.claude/handoffs/h.md'] });
    r = await edit(eng, 'Write', '/r/.claude/handoffs/h.md');
    ok('e2e: a Write of an ignored file on main runs', r.ran && !(r.result && r.result.deny));
    eng = world({ branch: 'main' });
    r = await edit(eng, 'Edit', '/elsewhere/notes.md');
    ok('e2e: an Edit outside the checkout runs, even with the checkout on main', r.ran);

    eng = world();
    r = await edit(eng, 'MultiEdit', '/r/src/ORDER.txt');
    ok('e2e: an edit of a hot spot runs and comes back with the note', r.ran && (r.result.context || []).some((c) => /hot spot the orchestrator owns/.test(c)) && r.result.output === 'ran');
    r = await edit(eng, 'NotebookEdit', '/r/docs/progress/x.md');
    ok('e2e: an edit elsewhere comes back untouched', r.ran && r.result.context === undefined);
    r = await eng.fire('tool.call', { tool: 'Edit', file_path: '/r/PROGRESS.md' }, () => ({ isError: true }));
    ok('e2e: a hot-spot edit that failed gets no note', r.ran && r.result.isError === true && r.result.context === undefined);
    ok('e2e: none of the edit calls above threw inside a hook', eng.st.errors.length === 0);

    eng = world({ lock: 77, alive: [77], branch: 'main' });
    r = await guard(eng, 'off 15');
    ok('e2e: /guard off 15 pauses for 15 minutes', /paused for 15 min/.test(r.result.text) && eng.st.store.get('pausedUntil') === eng.st.now + 15 * R.MINUTE);
    r = await bash(eng, 'npm test');
    const r2 = await edit(eng, 'Edit', 'src/x.js');
    ok('e2e: while paused, a heavy job and an edit on main both run', r.ran && r2.ran);
    r = await guard(eng, '');
    ok('e2e: bare /guard says it is paused', /paused for 15 more min/.test(r.result.text));
    eng.st.now += 16 * R.MINUTE;
    r = await bash(eng, 'npm test');
    ok('e2e: after the pause runs out it refuses again', !r.ran && !!(r.result && r.result.deny));
    await guard(eng, 'off');
    r = await guard(eng, 'on');
    const r3 = await bash(eng, 'npm test');
    ok('e2e: /guard on ends a pause at once', r.result.text === 'dinglecraft-guard is on.' && !eng.st.store.has('pausedUntil') && !r3.ran);

    eng = world({ lock: 77, alive: [77] });
    eng.st.store = null;                                            // $.store.get now throws inside the hook
    r = await bash(eng, 'npm test');
    ok('e2e: a hook that throws lets the call through', r.ran && eng.st.errors.length === 1);
  }

  if (SKIPS.length) console.log('  (' + SKIPS.length + ' skipped: ' + SKIPS.join('; ') + ')');
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('CRASH', e && e.stack || e); process.exit(1); });
