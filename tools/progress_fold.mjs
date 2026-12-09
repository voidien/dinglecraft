#!/usr/bin/env node
/* progress_fold.mjs: folds the PR notes in docs/progress/*.md into PROGRESS.md and deletes them (rules:
   docs/progress/README.md). The orchestrator runs it, in a docs-only PR of its own, so notes never conflict.

     node tools/progress_fold.mjs                 fold every note, write PROGRESS.md, delete the notes
     node tools/progress_fold.mjs --check [NOTE]  read the notes (all, or the ones named) as the fold will; write nothing;
                                                  exit 1 naming each problem, so a bad note stops its PR, not a later fold

   A note is one or more "## " sections. "## Ideas for the owner" and "## Decisions pending (for the owner)" add their
   bullets to those lists at the top of PROGRESS.md (a bare "- None." or "- None new." is left out). Any other "## "
   section is an entry, headed "## What changed (YYYY-MM-DD, slug)" with slug the note's file name; entries go in under
   the lists, newest first. A line "- Closes: ID[, ID]" in an entry takes each idea whose bullet starts with "(ID)" out of
   the ideas list and puts it, word for word, under that line, so nothing is lost.

   The archive: an entry dated more than KEEP_DAYS (28) days before the newest entry leaves PROGRESS.md for
   docs/history/progress-YYYY-MM.md (the month of its date), newest first, so the file a session reads stays short. The age
   is measured from the newest entry, not the clock, so a fold gives the same result on any day.

   The fold is all or nothing: one note it would refuse, and nothing is written or deleted.
   foldText(), parseNote() and historyText() are pure (strings in, strings out) for tests/repo/r_progress.js. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const IDEAS = 'Ideas for the owner';
export const PENDING = 'Decisions pending (for the owner)';
const LISTS = [IDEAS, PENDING];
const NONE = /^-\s+None(?: new| yet)?\.?\s*$/;
const ENTRY_HEAD = /\((\d{4}-\d{2}-\d{2}), `?([a-z0-9][a-z0-9._-]*)`?\)\s*$/;
export const KEEP_DAYS = 28;
const dayNo = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
/* an entry's date from its heading line, or '' */
const entryDate = (part) => { const m = part.split('\n')[0].slice(3).trim().match(ENTRY_HEAD); return m ? m[1] : ''; };

/* the bullets of a list body: each "- " line with the indented lines under it */
function bullets(body) {
  const out = []; let cur = null;
  for (const line of body.split('\n')) {
    if (/^- /.test(line)) { cur = [line]; out.push(cur); }
    else if (cur && /^\s+\S/.test(line)) cur.push(line);
    else if (line.trim()) { cur = null; out.push([line]); }      /* a stray line keeps its place */
  }
  return out.map((b) => b.join('\n'));
}

/* name: the file name (slug.md); returns {entries:[{date, slug, text}], ideas:[], pending:[], errors:[]} */
export function parseNote(name, text) {
  const slug = name.replace(/\.md$/, '');
  const r = { name, entries: [], ideas: [], pending: [], errors: [] };
  const err = (m) => r.errors.push(name + ': ' + m);
  text = String(text).replace(/\r\n/g, '\n');
  const parts = text.split(/^(?=## )/m);
  if (parts[0] && !parts[0].startsWith('## ') && parts[0].trim()) err('text before the first "## " heading would be lost');
  const secs = parts.filter((p) => p.startsWith('## '));
  if (!secs.length) err('no "## " section');
  for (const s of secs) {
    const nl = s.indexOf('\n');
    const title = (nl < 0 ? s : s.slice(0, nl)).slice(3).trim();
    const body = nl < 0 ? '' : s.slice(nl + 1);
    const list = LISTS.find((l) => l.toLowerCase() === title.toLowerCase());
    if (list) {
      const bs = bullets(body.trim()).filter((b) => !NONE.test(b));
      const bad = bs.filter((b) => !b.startsWith('- '));
      if (bad.length) err('"' + list + '" holds a line that is not a bullet: put it in the entry');
      (list === IDEAS ? r.ideas : r.pending).push(...bs.filter((b) => b.startsWith('- ')));
      continue;
    }
    for (const l of LISTS) if (new RegExp('^#{3,}\\s+' + l.replace(/[()]/g, '\\$&') + '\\s*$', 'mi').test(body))
      err('"' + l + '" is under ### inside an entry: make it a "## " section of its own, or its bullets stay in the entry');
    const m = title.match(ENTRY_HEAD);
    if (!m) { err('entry heading "' + title + '" does not end with (YYYY-MM-DD, ' + slug + ')'); continue; }
    if (m[2] !== slug) err('entry heading names slug "' + m[2] + '", but the note is ' + name);
    r.entries.push({ date: m[1], slug: m[2], text: s.replace(/\s+$/, '') });
  }
  return r;
}

/* the three parts of PROGRESS.md: what comes before the lists, each list's bullets, the entries after */
function splitProgress(text) {
  text = String(text).replace(/\r\n/g, '\n');
  const at = (t) => text.search(new RegExp('^## ' + t.replace(/[()]/g, '\\$&') + '\\s*$', 'm'));
  const a = at(IDEAS), b = at(PENDING);
  if (a < 0 || b < 0 || b < a) return null;
  const afterB = text.slice(b).split('\n').slice(1).join('\n');
  const nextHead = afterB.search(/^## /m);
  const pendingBody = nextHead < 0 ? afterB : afterB.slice(0, nextHead);
  const rest = nextHead < 0 ? '' : afterB.slice(nextHead);
  const ideasBody = text.slice(a, b).split('\n').slice(1).join('\n');
  return { head: text.slice(0, a), ideas: bullets(ideasBody.trim()), pending: bullets(pendingBody.trim()), rest: rest.replace(/^\s+/, '') };
}

/* progress: PROGRESS.md's text; notes: [{name, text}]. Returns {text, archive:{'YYYY-MM':[entry text]}, log:[], errors:[]};
   text is null on any error. opts.keepDays overrides KEEP_DAYS. */
export function foldText(progress, notes, opts = {}) {
  const log = [], errors = [];
  const P = splitProgress(progress);
  if (!P) return { text: null, log, errors: ['PROGRESS.md: needs "## ' + IDEAS + '" then "## ' + PENDING + '"'] };
  const parsed = notes.map((n) => parseNote(n.name, n.text));
  for (const p of parsed) errors.push(...p.errors);
  if (errors.length) return { text: null, log, errors };
  let ideas = P.ideas.filter((b) => !NONE.test(b)), pending = P.pending.filter((b) => !NONE.test(b));
  for (const p of parsed) { ideas.push(...p.ideas); pending.push(...p.pending); }
  const entries = parsed.flatMap((p) => p.entries).sort((x, y) => (y.date.localeCompare(x.date)) || x.slug.localeCompare(y.slug));
  /* every note's ideas are in before any Closes line is read, so an idea and its closing may come in one fold */
  for (const e of entries) {
    e.text = e.text.replace(/^- Closes: (.+)$/gm, (line, ids) => {
      const moved = [];
      for (const id of ids.split(',').map((s) => s.trim().replace(/^`|`$/g, '')).filter(Boolean)) {
        const i = ideas.findIndex((b) => b.startsWith('- (' + id + ')'));
        if (i < 0) { log.push('Closes: ' + id + ' (in ' + e.slug + ') names no idea in the list; its line stays'); continue; }
        moved.push(ideas[i].split('\n').map((l) => '  ' + l).join('\n'));
        ideas.splice(i, 1);
        log.push('closed idea ' + id + ' into ' + e.slug);
      }
      return moved.length ? line + '\n' + moved.join('\n') : line;
    });
  }
  const list = (bs) => (bs.length ? bs.join('\n') : '- None.');
  const text = P.head.replace(/\s*$/, '\n\n') + '## ' + IDEAS + '\n\n' + list(ideas) + '\n\n## ' + PENDING + '\n\n' + list(pending) + '\n\n' +
    entries.map((e) => e.text + '\n\n').join('') + P.rest;
  for (const p of parsed) log.push('folded ' + p.name + ': ' + p.entries.length + ' entr' + (p.entries.length === 1 ? 'y' : 'ies') +
    ', ' + p.ideas.length + ' idea(s), ' + p.pending.length + ' decision(s)');
  const A = archiveSplit(text.replace(/\n{3,}/g, '\n\n').replace(/\s*$/, '\n'), opts.keepDays == null ? KEEP_DAYS : opts.keepDays);
  for (const [mo, es] of Object.entries(A.archive)) log.push('archived ' + es.length + ' entr' + (es.length === 1 ? 'y' : 'ies') + ' to docs/history/progress-' + mo + '.md');
  return { text: A.text, archive: A.archive, log, errors };
}

/* the entries under the lists dated more than keepDays before the newest one move out, by the month of their date */
function archiveSplit(text, keepDays) {
  const P = splitProgress(text), archive = {};
  if (!P || !P.rest) return { text, archive };
  const parts = P.rest.split(/^(?=## )/m);
  const dates = parts.map(entryDate), newest = dates.filter(Boolean).sort().pop();
  if (!newest) return { text, archive };
  const keep = [];
  parts.forEach((p, i) => {
    if (dates[i] && dayNo(newest) - dayNo(dates[i]) > keepDays) (archive[dates[i].slice(0, 7)] ||= []).push(p.replace(/\s+$/, ''));
    else keep.push(p);
  });
  if (!Object.keys(archive).length) return { text, archive };
  const cut = text.length - P.rest.length;
  return { text: (text.slice(0, cut) + keep.join('')).replace(/\n{3,}/g, '\n\n').replace(/\s*$/, '\n'), archive };
}

/* a month's history file: what it held plus the newly archived entries, newest first, each entry once */
export function historyText(existing, month, entries) {
  const old = String(existing || '').replace(/\r\n/g, '\n').split(/^(?=## )/m).filter((p) => p.startsWith('## ')).map((p) => p.replace(/\s+$/, ''));
  const all = [...new Set([...entries, ...old])].map((t, i) => ({ t, i, d: entryDate(t) }));
  all.sort((x, y) => y.d.localeCompare(x.d) || x.i - y.i);
  return '# Progress history, ' + month + '\n\nEntries that `tools/progress_fold.mjs` moved out of `PROGRESS.md` (dated more than ' + KEEP_DAYS +
    ' days before its newest entry), newest first.\n\n' + all.map((e) => e.t).join('\n\n') + '\n';
}

/* ---- the command line ---------------------------------------------------------------------------------------------- */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'docs', 'progress');
const FILE = path.join(ROOT, 'PROGRESS.md');
const HISTORY = path.join(ROOT, 'docs', 'history');
function main(argv) {
  const check = argv[0] === '--check';
  const named = check ? argv.slice(1) : argv;
  if (!check && named.length) { console.error('progress_fold: the fold takes every note; --check NOTE... reads some'); return 2; }
  const all = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.md') && f !== 'README.md').sort() : [];
  const files = named.length ? named.map((n) => path.resolve(n)) : all.map((f) => path.join(DIR, f));
  const notes = files.map((f) => ({ name: path.basename(f), text: fs.readFileSync(f, 'utf8') }));
  const r = foldText(fs.readFileSync(FILE, 'utf8'), notes);
  for (const l of r.log) if (!check || !l.startsWith('folded')) console.log(l);
  if (r.errors.length) { for (const e of r.errors) console.error('refused: ' + e); console.error('progress_fold: nothing written'); return 1; }
  if (check) { console.log('progress_fold --check: ' + notes.length + ' note(s) fold cleanly'); return 0; }
  if (!notes.length) { console.log('progress_fold: no notes to fold'); return 0; }
  fs.writeFileSync(FILE, r.text);
  for (const [mo, es] of Object.entries(r.archive)) {
    const hf = path.join(HISTORY, 'progress-' + mo + '.md');
    fs.mkdirSync(HISTORY, { recursive: true });
    fs.writeFileSync(hf, historyText(fs.existsSync(hf) ? fs.readFileSync(hf, 'utf8') : '', mo, es));
  }
  for (const f of files) fs.unlinkSync(f);
  console.log('progress_fold: ' + notes.length + ' note(s) folded into PROGRESS.md and deleted');
  return 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
