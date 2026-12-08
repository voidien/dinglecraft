#!/usr/bin/env node
// Says whether a push or pull request changes only docs, so CI can skip the game groups and the brain self-test for it.
// Docs are Markdown files anywhere and everything under docs/: no suite outside the repo group reads them, and the repo
// group and the secrets scan still run on every change (.github/workflows/ci.yml).
//
//   node tools/ci_changes.mjs BASE HEAD    prints code=true or code=false (for $GITHUB_OUTPUT) and the files it read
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

function changedFiles(base, head) {
  if (!base || /^0+$/.test(base) || !head) return null;
  try {
    const out = execFileSync('git', ['diff', '--name-only', '-z', base, head], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split('\0').filter(Boolean);
  } catch (e) { return null; }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [base, head] = process.argv.slice(2);
  const files = changedFiles(base, head);
  const code = needsCode(files);
  console.log('code=' + code);
  console.error(files ? `ci_changes: ${files.length} file(s), ${files.filter(isDoc).length} doc(s): ${code ? 'run everything' : 'docs only'}`
    : 'ci_changes: no diff to read (new branch, unknown base or git error): run everything');
}
