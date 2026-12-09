#!/usr/bin/env node
/* patch_fold.mjs: patch-note fragments. A PR with a player-visible change adds docs/patch-notes/<slug>.md instead of
   editing PATCH_LOG (src/ui/p28_patch_notes.js), so two PRs never collide on its top entry. The orchestrator folds the
   fragments into that entry at a fork release (docs/RELEASING.md), in its own PR.

     node scripts/patch_fold.mjs                      fold every fragment into the top PATCH_LOG entry, delete them
     node scripts/patch_fold.mjs --check [FRAGMENT]   read the fragments (all, or the ones named) as the fold will;
                                                      write nothing; exit 1 naming each problem

   A fragment holds one or more lines "- <text>", each one patch-note line, written exactly as it goes between the single
   quotes of a PATCH_LOG string (CLAUDE.md section 9: Dan's voice; no raw ', < or >: use ’, &#x27;, &lt;, &gt;). Blank
   lines are allowed; any other line is refused, so nothing is lost silently. The fold takes fragments in file-name order
   and their lines in order, appends them to the top entry's lines, drops its 'TODO patch notes' placeholder, and deletes
   the fragments. All or nothing: one bad fragment, and nothing is written or deleted.
   parseFragment(), foldInto() and evalPatchLog() are pure (strings in, values out) for tests/repo/r_patchnotes.js. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '..');
export const DIR = process.env.DC_PATCH_NOTES ? path.resolve(process.env.DC_PATCH_NOTES) : path.join(REPO, 'docs', 'patch-notes');   /* DC_PATCH_NOTES: tests only */
export const PATCH_FILE = path.join(REPO, 'src', 'ui', 'p28_patch_notes.js');
const TOP = /^const PATCH_LOG=\[\n \{v:GAME_VERSION,label:RELEASE_LABEL,title:'[^'\n]*',lines:\[\n/m;
const END = '\n  ]},\n';
const TODO_LINE = "    'TODO patch notes',\n";

/** One fragment's text: { lines, problems }. */
export function parseFragment(text) {
  const lines = [], problems = [];
  String(text).split('\n').forEach((raw, i) => {
    const l = raw.replace(/\s+$/, ''), at = 'line ' + (i + 1);
    if (!l) return;
    const m = /^- (.+)$/.exec(l);
    if (!m) { problems.push(at + ': not a "- " line'); return; }
    const t = m[1].trim();
    if (t.includes("'")) problems.push(at + ": a raw ' (use ’ or &#x27;)");
    if (/[<>]/.test(t)) problems.push(at + ': a raw < or > (use &lt; or &gt;)');
    if (/\\(?!u[0-9a-fA-F]{4})/.test(t)) problems.push(at + ': a backslash that is not a \\uXXXX escape');
    if (/\bTODO\b/.test(t)) problems.push(at + ': says TODO');
    lines.push(t);
  });
  if (!lines.length && !problems.length) problems.push('no "- " lines');
  return { lines, problems };
}

/** PATCH_LOG as values, from the source of p28 (the same sandbox scripts/lib/version.mjs uses). */
export function evalPatchLog(src, gameVersion = 'GV', releaseLabel = 'RL') {
  const a = src.indexOf('const PATCH_LOG=['), b = src.indexOf('\n];', a);
  if (a < 0 || b < 0) throw new Error('PATCH_LOG array not found');
  return vm.runInNewContext('(' + src.slice(a + 'const PATCH_LOG='.length, b + 2) + ')', { GAME_VERSION: gameVersion, RELEASE_LABEL: releaseLabel }, { timeout: 1000 });
}

/** The source of p28 with lines appended to the top entry, and its TODO placeholder gone. */
export function foldInto(src, lines) {
  const m = TOP.exec(src);
  if (!m) throw new Error("the top PATCH_LOG entry is not {v:GAME_VERSION,label:RELEASE_LABEL,title:'...',lines:[ (run npm run bump first)");
  const start = m.index + m[0].length, end = src.indexOf(END, start - 1);
  if (end < 0) throw new Error('the top PATCH_LOG entry has no closing "  ]},"');
  let body = src.slice(start, end + 1);
  body = body.split(TODO_LINE).join('');
  body += lines.map((l) => "    '" + l + "',\n").join('');
  return src.slice(0, start) + body + src.slice(end + 1);
}

/** The fragment files: the ones named, or every waiting one in DIR (file-name order). scripts/release.mjs refuses while any wait. */
export function fragments(named = []) {
  if (named.length) return named.map((f) => path.resolve(f));
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((f) => f.endsWith('.md') && f !== 'README.md').sort().map((f) => path.join(DIR, f));
}

function main() {
  const argv = process.argv.slice(2), check = argv.includes('--check');
  const files = fragments(argv.filter((a) => a !== '--check'));
  const rel = (f) => path.relative(REPO, f);
  const all = [], bad = [];
  for (const f of files) {
    if (!fs.existsSync(f)) { bad.push(rel(f) + ': missing'); continue; }
    const r = parseFragment(fs.readFileSync(f, 'utf8'));
    for (const p of r.problems) bad.push(rel(f) + ': ' + p);
    all.push(...r.lines);
  }
  let out = null;
  if (!bad.length && all.length) {
    try {
      const src = fs.readFileSync(PATCH_FILE, 'utf8');
      out = foldInto(src, all);
      const top = evalPatchLog(out)[0];
      if (!top || top.lines.length < all.length) bad.push('the folded PATCH_LOG does not read back');
    } catch (e) { bad.push(e.message); }
  }
  if (bad.length) { for (const b of bad) console.log('patch_fold: ' + b); console.log('patch_fold: refused; nothing written'); process.exit(1); }
  if (check) { console.log('patch_fold --check: ' + files.length + ' fragment(s), ' + all.length + ' line(s), fold cleanly'); return; }
  if (!files.length) { console.log('patch_fold: no fragments; nothing to fold'); return; }
  fs.writeFileSync(PATCH_FILE, out);
  for (const f of files) fs.rmSync(f);
  console.log('patch_fold: ' + all.length + ' line(s) from ' + files.length + ' fragment(s) into the top PATCH_LOG entry; fragments deleted');
  for (const f of files) console.log('  ' + rel(f));
}

const isMain = (() => { try { return !!process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } })();
if (isMain) main();
