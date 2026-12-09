#!/usr/bin/env node
/* guard.mjs: a Claude Code PreToolUse hook that refuses the clearest breaks of CLAUDE.md's hard rules before a tool runs.
   Wired in .claude/settings.json. It reads the hook's JSON on stdin ({tool_name, tool_input}); exit 2 refuses the call
   and its stderr line tells the agent why and what to do instead; exit 0 lets it through. Anything it cannot read passes.

   It is a net under the rules, not the rules. A shell command is matched by pattern twice: as it is written, and as each
   simple command the shell reader (shell.mjs) finds in it, so a break hidden behind eval, bash -c, a heredoc or text
   piped into a shell, a variable, xargs, find -exec or a cd before a relative path is refused too. The reader is a best
   effort, made to catch mistakes: a command word built at run time still gets through. If the reader cannot be loaded
   or throws, the written form alone is checked. It never prints a file, a value or the command it refused, only the rule.

   Refused:
     secrets (rule 2)    reading, editing or writing .env / .env.* (not .env.example), *.pem, *.key, *.p12, *.pfx, id_rsa*,
                         id_ed25519*, id_ecdsa*; a shell command that names one of them
     paid calls (rule 3) running tools/art/fal.mjs or an art driver (mg_art.py, run_wave.py, wave.py); starting the brain
                         for real (npm run brain, npm run brain:launch, brain/dingle-brain.mjs, brain/launch.mjs,
                         npm start in brain/); fal_selftest.mjs and brain/selftest.mjs stay free and allowed
     frozen (rules 4, 5) editing or writing tests/core/{stubs,test,smoke,botsmoke}.js, a dist/ html or DINGLECRAFT.html
     big text (rule 6)   reading build/hrassets.js, build/*.gen.js, dist/*.html, DINGLECRAFT.html, assets/packed/**, the
                         og_trace goldens; a shell command that prints one without cutting its lines (| cut, | wc, -c, -l)
     UTC (rule 7)        git commit, rebase, cherry-pick, revert, am, merge or pull (not --ff-only) without TZ=UTC0
     git (section 1)     pushing to main (except main, plainly, to the owner's private mirror: a remote named mirror whose
                         push URL is not GitHub, origin's or upstream's), force-pushing, pushing to upstream; gh pr create
                         without --repo naming the fork,
                         except a PR to the upstream repository whose --head is an upstream/perf-* branch (a performance fix)
                         (origin's owner/name, read from git at run time: on a fork gh can default to the parent)
   Test: tests/repo/r_guard.js. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

let input = '';
try { input = fs.readFileSync(0, 'utf8'); } catch (e) { process.exit(0); }
let ev = null;
try { ev = JSON.parse(input); } catch (e) { process.exit(0); }
const tool = String(ev && ev.tool_name || '');
const ti = (ev && ev.tool_input) || {};

function refuse(rule, why) { process.stderr.write('guard: refused by CLAUDE.md ' + rule + '. ' + why + '\n'); process.exit(2); }
/* the remote named mirror pushes to the owner's private forge: a push URL that is set, not GitHub, and not origin's or
   upstream's (their push URLs too). dir: git -C's folder, or '' for here. Any doubt is false. */
function mirrorOk(dir) {
  const url = (r) => { try { return execFileSync('git', [...(dir ? ['-C', dir] : []), 'remote', 'get-url', '--push', r], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return ''; } };
  const m = url('mirror');
  return !!m && !/github\.com/i.test(m) && m !== url('origin') && m !== url('upstream');
}

/* paths, repo-relative or absolute */
const norm = (p) => String(p || '').replace(/\\/g, '/');
const base = (p) => norm(p).split('/').pop();
const SECRET_NAME = /^(?:\.env(?:\..+)?|.*\.(?:pem|key|p12|pfx)|id_(?:rsa|ed25519|ecdsa).*)$/;
const isSecret = (p) => { const b = base(p); return SECRET_NAME.test(b) && b !== '.env.example'; };
const QUARTET = /(?:^|\/)tests\/core\/(?:stubs|test|smoke|botsmoke)\.js$/;
const SHIPPED = /(?:^|\/)(?:dist\/[^/]*\.html|DINGLECRAFT\.html)$/;
const BIG = /(?:^|\/)(?:build\/hrassets\.js|build\/[^/]*\.gen\.js|dist\/[^/]*\.html|DINGLECRAFT\.html|assets\/packed\/.+|tests\/fixtures\/og_trace[^/]*\/.+)$/;

const FILE_TOOLS = ['Read', 'Edit', 'MultiEdit', 'Write', 'NotebookEdit'];
if (FILE_TOOLS.includes(tool)) {
  const p = norm(ti.file_path || ti.notebook_path || ti.path);
  if (!p) process.exit(0);
  if (isSecret(p)) refuse('rule 2 (secrets)', 'Never read, print, copy, create or edit a .env file or a key.');
  if (tool !== 'Read' && QUARTET.test(p)) refuse('rule 5 (the frozen quartet)', 'tests/core/{stubs,test,smoke,botsmoke}.js never change: new behaviour goes in a new suite.');
  if (tool !== 'Read' && SHIPPED.test(p)) refuse('rule 4 (shipped versions are frozen)', 'A dist/ html or DINGLECRAFT.html is written only by the build, never by hand.');
  if (tool === 'Read' && BIG.test(p)) refuse('rule 6 (big generated text)', 'Search it with tools/grep-safe.sh <pattern> [paths] and cut long lines (| cut -c1-300) instead of reading it.');
  process.exit(0);
}

if (tool !== 'Bash') process.exit(0);
const raw = String(ti.command || '');
if (!raw) process.exit(0);
/* a heredoc's body is text (a message, a file being written), not commands: drop it, keep the line that opens it */
const dropHeredocs = (text) => { const out = []; const ends = [];
  for (const line of text.split('\n')) {
    if (ends.length) { if (line.replace(/^\t+/, '') === ends[0]) ends.shift(); continue; }
    out.push(line);
    for (const m of line.matchAll(/<<-?\s*(['"]?)([A-Za-z_][\w-]*)\1/g)) ends.push(m[2]);
  }
  return out.join('\n'); };

/* The shell reader (shell.mjs) unwraps what a pattern cannot see: eval, bash -c, a heredoc or text piped into a shell, a
   variable, xargs, find -exec, cd before a relative path. Each command it finds is checked as the raw command is. If it
   cannot be loaded or throws, the guard checks the raw command alone, as it did before the reader. */
let READER = null;
try { READER = await import('./shell.mjs'); } catch (e) { READER = null; }
const unq = (w) => { try { return READER ? READER.unquoteShell(w) : w; } catch (e) { return w; } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const START = norm(ev.cwd || process.cwd());

/* the filter operand of each jq (gojq, yq) command among segs (lists of words): the first word that is not an option or
   an option's value; none when the filter comes from a file (-f, --from-file) */
function jqFilters(segs) {
  const out = [];
  for (const s of segs) {
    if (!/^(?:jq|gojq|yq)$/.test(base(s[0] || ''))) continue;
    for (let i = 1; i < s.length; i++) {
      const w = s[i];
      if (w === '-f' || w === '--from-file') break;
      if (/^--(?:arg|argjson|slurpfile|rawfile)$/.test(w)) { i += 2; continue; }
      if (/^(?:--indent|-L)$/.test(w)) { i += 1; continue; }
      if (w === '--') { if (i + 1 < s.length) out.push(s[i + 1]); break; }
      if (w.startsWith('-')) continue;
      out.push(w); break;
    }
  }
  return out;
}

/* one command line, checked against every rule. at: the repo-relative folder it runs in ('' at the root or when unknown);
   top: the raw command (rule 7 reads its TZ= prefix, which the reader drops from the commands it returns) */
function checkShell(cmd, at, top) {
  /* the commands in it: split at ; & | and new lines, each as its words with quotes stripped */
  const SEGS = cmd.split(/[;&|\n]+/).map((s) => s.trim().split(/\s+/).map((w) => w.replace(/^['"]+|['"]+$/g, '')).filter((w) => w && !/^\w+=/.test(w)));

  /* the shell words a command is made of, quotes stripped (good enough for matching paths and verbs) */
  const words = cmd.split(/[\s;&|()<>`]+/).map((w) => w.replace(/^['"]+|['"]+$/g, '')).filter(Boolean);

  /* rule 2: a shell command that names a secret file (grep-safe.sh and git's own bookkeeping never need to). jq's first
     operand is a filter, not a file: '.env.X' there reads a key named env. Each filter is let through once, so a file of
     the same name given as an operand or a redirect is still refused (jq .env < .env). */
  const filters = jqFilters(SEGS);
  const once = (list, f) => { const left = filters.slice(); return list.filter((w) => { const i = left.indexOf(f(w)); if (i < 0) return true; left.splice(i, 1); return false; }); };
  if (once(words, (w) => w).some((w) => isSecret(w.replace(/^[^=]*=/, ''))) || once(cmd.split(/[\s;&|()<>`]+/).filter(Boolean), unq).some((w) => isSecret(unq(w)))) {
    if (!/^\s*git\s+(?:status|check-ignore|ls-files)\b/.test(cmd)) refuse('rule 2 (secrets)', 'A command may not name a .env file or a key; the scans report path:line and a rule, never a value.');
  }

  /* rule 3: the paid tools */
  const PAID = /(?:^|\/)tools\/art\/(?:fal\.mjs|malgorath\/mg_art\.py|purgatory\/run_wave\.py|texpacks\/wave\.py)$/;
  const PAID_BASE = /^(?:fal\.mjs|mg_art\.py|run_wave\.py|wave\.py)$/;
  /* run, not named: a runner (node, python, a shell...) then the file, or the file run directly; searching or reading is fine */
  const RUNNER = /^(?:node|nodejs|python[\d.]*|py|pypy3?|uv|bash|sh|zsh|exec|nohup|npx|bun|deno|env|time|timeout)$/;
  const inArt = /\bcd\s+\S*tools\/art\b/.test(cmd) || /^tools\/art(?:\/|$)/.test(at);
  const runs = (test) => cmd.split(/[;&|]+/).some((seg) => {
    const ws = seg.trim().split(/\s+/).map((w) => w.replace(/^['"]+|['"]+$/g, '')).filter((w) => w && !/^\w+=/.test(w));
    if (!ws.length) return false;
    if (test(ws[0])) return true;                                           /* ./tools/art/fal.mjs run directly */
    return RUNNER.test(base(ws[0])) && ws.slice(1).some((w) => !w.startsWith('-') && test(w));
  });
  if (runs((w) => PAID.test(w) || (PAID_BASE.test(base(w)) && (inArt || /tools\/art\//.test(w)))))
    refuse('rule 3 (no paid API calls)', 'Never run fal.mjs or an art driver; node tools/art/fal_selftest.mjs is the free check.');
  if (/\bnpm\s+(?:run\s+)?brain(?::launch)?\b/.test(cmd) || runs((w) => /(?:^|\/)dingle-brain\.mjs$|(?:^|\/)brain\/launch\.mjs$/.test(w)) ||
      (/\bcd\s+\S*brain\b/.test(cmd) && runs((w) => /^(?:\.\/)?launch\.mjs$/.test(w))) ||
      /\bnpm\s+(?:start|run\s+start)\b[^;&|]*--prefix\s+\S*brain\b/.test(cmd) || (at === 'brain' && /^\s*npm\s+(?:start|run\s+start)\b/.test(cmd)) || /Start AI Brain\.command/.test(cmd))
    refuse('rule 3 (no paid API calls)', 'Never start the brain in real mode; npm run test:brain is the free self-test.');

  /* rules 4 and 5: shell writes to the frozen files (a redirect into one, or an in-place edit, tee, rm, mv, or cp/install
     onto one; reading or running them is fine) */
  const FROZEN = (w) => QUARTET.test(w) || /(?:^|\/)DINGLECRAFT\.html$/.test(w);
  const strip = (w) => w.replace(/^['"]+|['"]+$/g, '');
  const targets = [...cmd.matchAll(/(?<![0-9&])>>?\s*([^\s;&|<>]+)/g)].map((m) => strip(m[1]));
  for (const seg of cmd.split(/[;&|]+/)) {
    const ws = seg.trim().split(/\s+/).map(strip).filter(Boolean);
    const v = ws.findIndex((w) => !/^\w+=/.test(w) && w !== 'sudo');
    if (v < 0) continue;
    const verb = ws[v], args = ws.slice(v + 1).filter((w) => !w.startsWith('-'));
    if ((verb === 'sed' && ws.some((w) => /^-[a-zA-Z]*i/.test(w) || w.startsWith('--in-place'))) ||
        (verb === 'perl' && ws.some((w) => /^-[a-zA-Z]*i/.test(w))) || ['tee', 'rm', 'mv', 'truncate'].includes(verb)) targets.push(...args);
    else if (['cp', 'install', 'ln', 'rsync'].includes(verb) && args.length) targets.push(args[args.length - 1]);
  }
  if (targets.some(FROZEN)) {
    if (targets.some((w) => QUARTET.test(w))) refuse('rule 5 (the frozen quartet)', 'tests/core/{stubs,test,smoke,botsmoke}.js never change: new behaviour goes in a new suite.');
    refuse('rule 4 (shipped versions are frozen)', 'DINGLECRAFT.html is never written by the fork.');
  }

  /* rule 6: printing big generated text without cutting its lines */
  if (words.some((w) => BIG.test(w))) {
    const segs = cmd.split(/\|/);
    const cut = /\|\s*(?:cut\s+-c|wc\b|head\s+-c|md5sum|sha\d+sum|shasum|od\b|xxd\b.*\|\s*head)/.test(cmd);
    const printer = segs.some((s) => (/^\s*(?:\w+=\S+\s+)*(?:cat|less|more|bat|head|tail|sed|awk|nl|tac)\b/.test(s) &&
        !/^\s*(?:\w+=\S+\s+)*(?:head|tail)\s+(?:-\w+\s+)*-c\s*\d/.test(s)) ||
      (/^\s*(?:grep|rg|egrep|fgrep)\b/.test(s) && !/\s-[a-zA-Z]*[clqL]\b|--(?:count|files-with-matches|quiet)\b/.test(s)));
    if (printer && !cut) refuse('rule 6 (big generated text)', 'Its lines run to megabytes: count (wc -c), hash, or grep -c it, or cut lines (| cut -c1-300); search with tools/grep-safe.sh.');
  }

  /* rule 7: every git command that writes a commit runs in UTC (the pre-commit hook sees only git commit; a rebase,
     cherry-pick, merge, revert, am or pull would stamp the local time zone, and the pre-push history scan then refuses) */
  const UTC = /^(?:UTC0?|Etc\/UTC|UTC\+?0|GMT0?|Etc\/GMT)$/;
  const utcEnv = UTC.test(String(process.env.TZ || ''));
  for (const seg of top ? cmd.split(/[;&|\n]+/) : []) {
    const ws = seg.trim().split(/\s+/).map((w) => w.replace(/^['"]+|['"]+$/g, '')).filter(Boolean);
    const envs = [];
    while (ws.length && /^\w+=/.test(ws[0])) envs.push(ws.shift());
    if (ws[0] === 'env') { ws.shift(); while (ws.length && /^\w+=/.test(ws[0])) envs.push(ws.shift()); }
    if (ws[0] !== 'git') continue;
    let i = 1; while (ws[i] === '-C' || ws[i] === '-c') i += 2;
    const sub = ws[i], rest = ws.slice(i + 1);
    const writes = ['commit', 'rebase', 'cherry-pick', 'revert', 'am'].includes(sub) ||
      ((sub === 'merge' || sub === 'pull') && !rest.includes('--ff-only') && !rest.includes('--abort'));
    if (!writes || rest.includes('--abort') || rest.includes('--quit')) continue;
    const tz = envs.find((e) => e.startsWith('TZ='));
    if (tz ? !UTC.test(tz.slice(3)) : !utcEnv) refuse('rule 7 (UTC commit metadata)', 'Run it as TZ=UTC0 git ' + sub + ' ...: a commit it writes would carry the local time zone.');
  }

  /* section 1: git and the upstream repository */
  /* only where a command starts with git push or gh pr create, never text that mentions them */
  for (const s of SEGS) {
    if (s[0] !== 'git') continue;
    const at = s[1] === 'push' ? 1 : (s[1] === '-C' && s[3] === 'push' ? 3 : -1);
    if (at < 0) continue;
    const args = s.slice(at + 1);
    if (args.some((a) => /^(?:-f|--force(?:-with-lease)?(?:=.*)?|\+.+)$/.test(a) || /^-[a-zA-Z]*f[a-zA-Z]*$/.test(a))) refuse('section 1 (git)', 'Never force-push.');
    if (args.includes('upstream')) refuse('section 1 (git)', 'upstream is for reading only: no pushes or PRs to the original repository.');
    /* the owner's exception (2026-12-09, d1209-mirror-push): main may go to their private mirror, as git push [-q] mirror
       main (or main:main), when the remote named mirror pushes somewhere that is not GitHub, origin or upstream */
    const pos = args.filter((a) => !a.startsWith('-')), flags = args.filter((a) => a.startsWith('-'));
    if (pos[0] === 'mirror' && pos.length > 1 && flags.every((f) => ['-q', '--quiet', '-v', '--verbose'].includes(f)) &&
        pos.slice(1).every((a) => /^(?:refs\/heads\/)?main(?::(?:refs\/heads\/)?main)?$/.test(a)) && mirrorOk(at === 3 ? s[2] : '')) continue;
    if (args.some((a) => /^(?:[^:]*:)?(?:refs\/heads\/)?main$/.test(a))) refuse('section 1 (git)', 'Never push to main: open a PR from a branch.');
  }
  const prc = SEGS.filter((s) => s[0] === 'gh' && s[1] === 'pr' && s[2] === 'create');
  if (prc.length) {
    const slug = (remote) => { try { const u = execFileSync('git', ['remote', 'get-url', remote], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      const m = u.match(/[:/]([^/:]+\/[^/]+?)(?:\.git)?$/); return m ? m[1] : ''; } catch (e) { return ''; } };
    const fork = slug('origin'), up = slug('upstream');
    for (const s of prc) {
      const i = s.findIndex((w) => w === '--repo' || w === '-R' || w.startsWith('--repo='));
      const repo = i < 0 ? '' : (s[i].startsWith('--repo=') ? s[i].slice(7) : s[i + 1] || '').replace(/\.git$/, '');
      /* the owner's one exception (2026-12-09): a performance fix, from an upstream/perf-* branch, to the upstream repository */
      const h = s.findIndex((w) => w === '--head' || w === '-H' || w.startsWith('--head='));
      const head = h < 0 ? '' : (s[h].startsWith('--head=') ? s[h].slice(7) : s[h + 1] || '');
      if (repo && up && repo === up && /^(?:[^:\s]+:)?upstream\/perf-[a-z0-9][a-z0-9-]*$/.test(head)) continue;
      if (!repo || !fork || repo !== fork)
        refuse('section 1 (git)', 'gh pr create names the fork itself (--repo <origin owner/name>): on a fork gh can default to the original repository.');
    }
  }
}

checkShell(dropHeredocs(raw), '', true);
if (READER) {
  let segs = [];
  try { segs = READER.segments(raw, START, { HOME: os.homedir() }); } catch (e) { segs = []; }
  for (const s of segs) {
    /* a command piped on keeps its pipe (grep ... | cut is not a printer); a relative path is read from where it runs */
    const text = [s.text, ...(s.into || [])].join(' | ');
    const dir = norm(s.dir);
    const rel = dir === '?' ? '' : norm(path.relative(ROOT, dir));
    const at = rel.startsWith('..') || path.isAbsolute(rel) ? '' : rel;
    const moved = dir !== '?' && dir !== START;
    checkShell(dropHeredocs(moved ? text.split(/\s+/).map((w, i) => !w || w.startsWith('-') || /['"$=:+]/.test(w) || !(/\//.test(w) || (i > 0 && /\.\w+$/.test(w))) ? w :
      (() => { const r = norm(path.relative(ROOT, path.resolve(dir, w))); return r.startsWith('..') || path.isAbsolute(r) ? w : r; })()).join(' ') : text), at, false);
  }
}

process.exit(0);
