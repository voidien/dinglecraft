// r_progress: the progress fold (tools/progress_fold.mjs) folds PR notes into PROGRESS.md as docs/progress/README.md says,
// refuses the notes it would mangle, and every note waiting in docs/progress/ folds cleanly into today's PROGRESS.md.
// node tests/repo/r_progress.js
// Uses the fold's pure functions only (strings in, strings out): writes nothing. Last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const BASE = [
  '# Progress', '', 'Intro.', '',
  '## Ideas for the owner', '', '- (d1201-old-idea) **An old idea**', '  with a second line', '',
  '## Decisions pending (for the owner)', '', '- None.', '',
  '## Something earlier (2026-12-01, earlier)', '', '- It happened.', ''].join('\n');

(async () => {
  let F = null;
  try { F = await import(pathToFileURL(path.join(P.TOOLS, 'progress_fold.mjs')).href); } catch (e) { /* reported below */ }
  if (!ok('tools/progress_fold.mjs loads and exports foldText and parseNote', !!F && typeof F.foldText === 'function' && typeof F.parseNote === 'function')) {
    console.log(pass + ' passed, ' + fail + ' failed'); process.exit(1);
  }
  const fold = (notes, base) => F.foldText(base == null ? BASE : base, notes);
  const note = (name, ...lines) => ({ name, text: lines.join('\n') + '\n' });

  // ---- a good fold ----------------------------------------------------------------------------------------------------
  const a = note('alpha.md', '## Alpha did a thing (2026-12-08, alpha)', '', '- Because.', '',
    '## Ideas for the owner', '', '- (d1208-new-idea) **A new idea**', '', '## Decisions pending (for the owner)', '',
    '- (d1208-da-x) A choice taken alone.');
  const b = note('beta.md', '## Beta came first (2026-12-07, beta)', '', '- Earlier.', '', '## Ideas for the owner', '', '- None new.');
  const r = fold([a, b]);
  ok('a good fold has no errors and a text', r.errors.length === 0 && typeof r.text === 'string');
  const t = r.text || '';
  const idx = (s) => t.indexOf(s);
  ok('the intro stays at the top', t.startsWith('# Progress\n\nIntro.\n\n## Ideas for the owner'));
  ok('a new idea joins the list after the old ones', idx('(d1201-old-idea)') > 0 && idx('(d1208-new-idea)') > idx('(d1201-old-idea)') && idx('(d1208-new-idea)') < idx('## Decisions pending'));
  ok('an old idea keeps its second line', t.includes('- (d1201-old-idea) **An old idea**\n  with a second line'));
  ok('a pending decision replaces "- None."', t.includes('## Decisions pending (for the owner)\n\n- (d1208-da-x) A choice taken alone.\n') && !/Decisions pending[^#]*- None\./.test(t));
  ok('"- None new." is left out', !t.includes('None new'));
  ok('entries go under the lists, newest first, before the older entries',
    idx('## Alpha did a thing') > idx('## Decisions pending') && idx('## Beta came first') > idx('## Alpha did a thing') && idx('## Something earlier') > idx('## Beta came first'));
  ok('the fold logs each note', r.log.filter((l) => l.startsWith('folded ')).length === 2);
  ok('folding the same text with no notes changes nothing', fold([], t).text === t);

  // ---- Closes --------------------------------------------------------------------------------------------------------
  const c = fold([note('gamma.md', '## Gamma built the old idea (2026-12-08, gamma)', '', '- Closes: d1201-old-idea, d0000-nope')]);
  const ct = c.text || '';
  ok('Closes moves the idea, word for word, under its line', ct.includes('- Closes: d1201-old-idea, d0000-nope\n  - (d1201-old-idea) **An old idea**\n    with a second line'));
  ok('the closed idea leaves the list ("- None." when it empties)', /## Ideas for the owner\n\n- None\.\n/.test(ct));
  ok('an unknown id is said, and its line stays', c.log.some((l) => l.includes('d0000-nope')));
  const both = fold([note('delta.md', '## Delta closes an idea from the same fold (2026-12-08, delta)', '', '- Closes: d1208-new-idea'), a]);
  ok('an idea and the note closing it may come in one fold', (both.text || '').includes('- Closes: d1208-new-idea\n  - (d1208-new-idea)'));

  // ---- refusals: all or nothing ----------------------------------------------------------------------------------------
  const refused = (n, notes, frag) => { const x = fold(notes); ok('refused: ' + n, x.text === null && x.errors.some((e) => e.includes(frag))); };
  refused('a list under ### inside an entry', [note('e.md', '## E (2026-12-08, e)', '', '### Ideas for the owner', '', '- (x) y')], 'under ###');
  refused('an entry heading without (date, slug)', [note('f.md', '## F did things', '', '- x')], 'does not end with');
  refused('an entry naming another note\'s slug', [note('g.md', '## G (2026-12-08, h)', '', '- x')], 'names slug');
  refused('text before the first heading', [note('h.md', 'stray words', '## H (2026-12-08, h)')], 'before the first');
  refused('a note with no section', [note('i.md', '')], 'no "## " section');
  refused('a line in a list that is not a bullet', [note('j.md', '## J (2026-12-08, j)', '', '## Ideas for the owner', '', 'Known issues: none.')], 'not a bullet');
  const mixed = fold([a, note('k.md', '## K did things', '')]);
  ok('one bad note refuses the whole fold', mixed.text === null && mixed.errors.length === 1);
  ok('a PROGRESS.md without the two lists is refused', fold([a], '# Progress\n').text === null);

  // ---- the archive: entries more than 28 days older than the newest leave for docs/history/ ------------------------
  const OLD = BASE + ['', '## Long ago (2026-10-02, long-ago)', '', '- Old news.', '', '## On the edge (2026-11-10, edge)', '', '- Exactly 28 days.', ''].join('\n');
  const ar = fold([a], OLD), at = ar.text || '';
  ok('the archive: an entry more than 28 days before the newest leaves PROGRESS.md', !at.includes('## Long ago') && at.includes('## Alpha did a thing'));
  ok('the archive: it goes to its month, word for word', !!ar.archive && Array.isArray(ar.archive['2026-10']) && ar.archive['2026-10'].length === 1 &&
    ar.archive['2026-10'][0] === '## Long ago (2026-10-02, long-ago)\n\n- Old news.');
  ok('the archive: an entry exactly 28 days old stays, and so do the newer ones', at.includes('## On the edge') && at.includes('## Something earlier') && !ar.archive['2026-11']);
  ok('the archive: the fold says what it moved', ar.log.some((l) => l === 'archived 1 entry to docs/history/progress-2026-10.md'));
  ok('the archive: nothing moves when every entry is recent', Object.keys(r.archive || {}).length === 0);
  ok('the archive: folding the archived text again moves nothing more', Object.keys(fold([], at).archive || {}).length === 0);
  const h1 = F.historyText('', '2026-10', ['## B (2026-10-05, b)\n\n- b']);
  const h2 = F.historyText(h1, '2026-10', ['## C (2026-10-20, c)\n\n- c', '## A (2026-10-01, a)\n\n- a', '## B (2026-10-05, b)\n\n- b']);
  ok('a history file keeps what it held, newest first, each entry once', h2.startsWith('# Progress history, 2026-10\n') &&
    h2.indexOf('## C') < h2.indexOf('## B') && h2.indexOf('## B') < h2.indexOf('## A') && h2.split('## B (').length === 2);

  // ---- the repo's own files --------------------------------------------------------------------------------------------
  const prog = fs.readFileSync(path.join(P.REPO, 'PROGRESS.md'), 'utf8');
  const dir = path.join(P.REPO, 'docs', 'progress');
  const waiting = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort() : [];
  const real = F.foldText(prog, waiting.map((f) => ({ name: f, text: fs.readFileSync(path.join(dir, f), 'utf8') })));
  ok('every note waiting in docs/progress/ folds cleanly into PROGRESS.md (' + waiting.length + ' notes)' +
    (real.errors.length ? ': ' + real.errors.join('; ') : ''), real.errors.length === 0 && typeof real.text === 'string');
  ok('docs/progress/README.md exists', fs.existsSync(path.join(dir, 'README.md')));

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('CRASH ' + (e && e.stack || e)); process.exit(1); });
