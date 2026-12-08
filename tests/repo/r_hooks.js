// r_hooks: the git hooks in tools/hooks/ that read only their input. commit-msg refuses a message that names a model
// (CLAUDE.md section 1: no model names in commits, PRs or code) and lets everything else through. The message goes in on
// stdin (/dev/stdin as the hook's file argument), so nothing is written.
// node tests/repo/r_hooks.js
// Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const HOOK = path.join(P.TOOLS, 'hooks', 'commit-msg');
if (process.platform === 'win32' || !fs.existsSync('/dev/stdin')) { console.log('  (1 skipped: no /dev/stdin on this machine)'); console.log('0 passed, 0 failed'); process.exit(0); }

// Node gives a child its stdin as a socket, which /dev/stdin cannot reopen: cat in front makes it a pipe.
function run(msg) { const r = spawnSync('sh', ['-c', 'cat | sh "$0" /dev/stdin', HOOK], { input: msg, encoding: 'utf8' }); return { code: r.status, err: r.stderr || '' }; }
const refused = (msg) => run(msg).code === 1;
const passed = (msg) => run(msg).code === 0;

const SUBJ = 'tools: a change\n\nWhy it changed.\n\n';
const FAMILIES = ['Opus', 'Sonnet', 'Haiku', 'Fable'];

// ---- refused ------------------------------------------------------------------------------------------------------------
ok('a Co-Authored-By line for Claude with a model is refused', refused(SUBJ + 'Co-Authored-By: Claude ' + FAMILIES[0] + ' 9 <noreply@anthropic.com>\n'));
ok('a Co-Authored-By line for Claude alone is refused', refused(SUBJ + 'Co-Authored-By: Claude <noreply@anthropic.com>\n'));
ok('a Co-Authored-By line at an anthropic address is refused', refused(SUBJ + 'Co-Authored-By: Someone <noreply@anthropic.com>\n'));
ok('the trailer is refused in any letter case', refused(SUBJ + 'co-authored-by: claude <x@example.invalid>\n'));
for (const f of FAMILIES) ok('Claude followed by ' + f + ' in the body is refused', refused(SUBJ + 'Written with Claude ' + f + ' help.\n'));
ok('a model id (claude-family-n) is refused', refused(SUBJ + 'Ran with claude-' + FAMILIES[1].toLowerCase() + '-9 today.\n'));
ok('the subject line is checked too', refused('docs: notes from Claude ' + FAMILIES[2] + '\n'));
const r = run(SUBJ + 'Co-Authored-By: Claude <noreply@anthropic.com>\n');
ok('a refusal names the line and says nothing was committed', /line 5:/.test(r.err) && /Nothing was committed/.test(r.err));

// ---- let through --------------------------------------------------------------------------------------------------------
ok('a plain message passes', passed(SUBJ));
ok('a Claude-Session line passes', passed(SUBJ + 'Claude-Session: https://claude.ai/code/session_x\n'));
ok('Claude Code and CLAUDE.md pass', passed('docs: CLAUDE.md step 5; the Claude Code guard hook\n'));
ok('a Co-Authored-By line for a person passes', passed(SUBJ + 'Co-Authored-By: A Person <1+a@users.noreply.github.com>\n'));
ok('a family word that is not after Claude passes (a haiku in a patch note)', passed('feat: the bard writes a ' + FAMILIES[2].toLowerCase() + ' when fed\n'));
ok('git comment lines are not checked', passed(SUBJ + '# Co-Authored-By: Claude <noreply@anthropic.com>\n'));

// ---- installed ----------------------------------------------------------------------------------------------------------
let mode = 0; try { mode = fs.statSync(HOOK).mode; } catch (e) {}
ok('the hook is executable (git skips one that is not)', (mode & 0o111) !== 0);
const pkg = JSON.parse(fs.readFileSync(path.join(P.REPO, 'package.json'), 'utf8'));
ok('npm run hooks points git at tools/hooks', /core\.hooksPath tools\/hooks/.test((pkg.scripts || {}).hooks || ''));

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
