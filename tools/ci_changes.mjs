#!/usr/bin/env node
// Says whether a push or pull request changes only docs, so CI can skip the game groups and the brain self-test for it.
// Docs are Markdown files anywhere and everything under docs/: no suite outside the repo group reads them, and the repo
// group and the secrets scan still run on every change (.github/workflows/ci.yml).
//
//   node tools/ci_changes.mjs BASE HEAD    prints code=true or code=false (for $GITHUB_OUTPUT) and the files it read
//   node tools/ci_changes.mjs --done       the "ci done" job: reads NEEDS (the workflow's toJSON(needs)), exit 1 unless
//                                          every job passed or was skipped on purpose (ciDone below)
//
// Any doubt runs everything: no base (a new branch), a base git cannot find (a force push), a git error, or no files.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const isDoc = (f) => /\.md$/i.test(f) || f.startsWith('docs/');

// files: the changed paths, or null when they could not be read. true means run every check.
export function needsCode(files) {
  if (!Array.isArray(files) || files.length === 0) return true;
  return !files.every(isDoc);
}

// The always-run summary check ("ci done"), one check that branch protection can require for every change. needs is the
// workflow's needs context: { job: { result, outputs } }. A job passes when it succeeded, or when it was skipped on purpose:
// the game groups and the brain self-test only on a docs-only change (code == 'false'), the docs-only repo run only on any
// other change. A missing job, a failure, a cancel or a skip the switch did not call for fails it. Returns the problems.
export const DONE_JOBS = ['changes', 'game', 'docs', 'brain', 'scan'];
export function ciDone(needs) {
  if (!needs || typeof needs !== 'object') return ['no needs context to read'];
  const ch = needs.changes, docsOnly = !!(ch && ch.result === 'success' && ch.outputs && ch.outputs.code === 'false');
  const skipOk = { game: docsOnly, brain: docsOnly, docs: !docsOnly };
  const bad = [];
  for (const j of DONE_JOBS) {
    const r = needs[j] && needs[j].result;
    if (r === 'success') continue;
    if (r === 'skipped' && skipOk[j]) continue;
    bad.push(j + ': ' + (r || 'missing') + (r === 'skipped' ? ' (not expected on a ' + (docsOnly ? 'docs-only' : 'code') + ' change)' : ''));
  }
  return bad;
}

function changedFiles(base, head) {
  if (!base || /^0+$/.test(base) || !head) return null;
  try {
    const out = execFileSync('git', ['diff', '--name-only', '-z', base, head], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split('\0').filter(Boolean);
  } catch (e) { return null; }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv[2] === '--done') {
  let needs = null;
  try { needs = JSON.parse(process.env.NEEDS || ''); } catch (e) {}
  const bad = ciDone(needs);
  for (const j of DONE_JOBS) console.log(j + ': ' + ((needs && needs[j] && needs[j].result) || 'missing'));
  console.log(bad.length ? 'ci done: FAIL: ' + bad.join('; ') : 'ci done: every check passed or was skipped on purpose');
  process.exit(bad.length ? 1 : 0);
} else if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [base, head] = process.argv.slice(2);
  const files = changedFiles(base, head);
  const code = needsCode(files);
  console.log('code=' + code);
  console.error(files ? `ci_changes: ${files.length} file(s), ${files.filter(isDoc).length} doc(s): ${code ? 'run everything' : 'docs only'}`
    : 'ci_changes: no diff to read (new branch, unknown base or git error): run everything');
}
