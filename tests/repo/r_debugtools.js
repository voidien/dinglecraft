// r_debugtools: docs/DEBUG_TOOLS.md lists every debug tool. Fails when a file under tools/qa/ or tools/bench/ is not named in
// it (in backticks, by its name or its path from its folder), or when a tools/ file it names does not exist.
// node tests/repo/r_debugtools.js
// Reads only repo files; last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

const DOC = path.join(P.REPO, 'docs', 'DEBUG_TOOLS.md');
const ROOTS = ['tools/qa', 'tools/bench'];
const TOOL = /\.(?:mjs|js|sh|py|html)$/;

function walk(dir, out) {
  for (const e of fs.readdirSync(path.join(P.REPO, dir), { withFileTypes: true })) {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) walk(rel, out); else if (TOOL.test(e.name)) out.push(rel);
  }
  return out;
}

// named(text): every backticked token in the doc
function named(text) { const s = new Set(); for (const m of text.matchAll(/`([^`\n]+)`/g)) s.add(m[1]); return s; }
// listed(file, names): the file's name, or its path below tools/qa/ or tools/bench/ (lib/cdp.mjs), or its full path
function listed(rel, names) {
  const root = ROOTS.find((r) => rel.startsWith(r + '/'));
  return names.has(path.basename(rel)) || names.has(rel.slice(root.length + 1)) || names.has(rel);
}

const doc = fs.existsSync(DOC) ? fs.readFileSync(DOC, 'utf8') : '';
ok('docs/DEBUG_TOOLS.md exists', doc.length > 0);
const names = named(doc);
const files = ROOTS.flatMap((r) => walk(r, []));
ok('there are tools to list (' + files.length + ')', files.length > 20);
const missing = files.filter((f) => !listed(f, names));
ok('every tool under tools/qa/ and tools/bench/ is named in DEBUG_TOOLS.md' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''), missing.length === 0);

// a name in the doc that looks like a tool file must exist under the roots (or as a repo path)
const base = new Set(files.map((f) => path.basename(f)));
const stale = [...names].filter((n) => TOOL.test(n) && !/[\s(]/.test(n)).filter((n) =>
  !base.has(path.basename(n)) && !fs.existsSync(path.join(P.REPO, n)) && !ROOTS.some((r) => fs.existsSync(path.join(P.REPO, r, n))));
ok('every file DEBUG_TOOLS.md names exists' + (stale.length ? ' (gone: ' + stale.join(', ') + ')' : ''), stale.length === 0);

// self-check of the matcher on made-up names
const fake = new Set(['a.mjs', 'lib/b.mjs']);
ok('the matcher takes a bare name or a path below the root, and refuses an unnamed file',
  listed('tools/qa/x/a.mjs', fake) && listed('tools/qa/lib/b.mjs', fake) && !listed('tools/qa/c.mjs', fake));

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
