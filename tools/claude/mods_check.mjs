#!/usr/bin/env node
/* mods_check.mjs: does this machine run the Claude Code mods DINGLECRAFT's workflow leans on, recent enough, and loaded?
   The owner's mods are user-level (~/.claude/mods/<name>/), shared by every project, and none of them is kept here.
   They load only when CLAUDE_CODE_PLUGIN_DIRS in the env block of ~/.claude/settings.json names their folders
   (~/.claude/mods/enable-everywhere.sh writes that list); a settings file with no list says nothing, so the check passes
   there. tools/install-mods.sh runs this: the solo mod runs `tools/install-mods.sh --check` before an unattended stretch
   and starts none while it exits 1.
   The repository also keeps mods of its own (REPO_MODS, under tools/claude-mods/): without --check, one missing from the
   mods folder or older there than here is copied in (with tools/claude/shell.mjs, the shell reader it shares with the
   repo guard, as hooks/shell.mjs). It never creates the mods folder. They are reported only (owner, 2026-12-09): one missing,
   older than this checkout's or not loaded gets its MISSING, BEHIND or OFF line saying what to run, but the check still
   passes, so a stretch never waits on them.
     node tools/claude/mods_check.mjs [--check]     one line a mod (ok, MISSING, BEHIND, OFF); exit 1 if one of the
                                                    owner's mods is not ok
   DC_MODS_DIR and DC_CLAUDE_SETTINGS move the two places (tests/repo/r_mods.js uses them). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/* name, the lowest version this repo's workflow needs, and what for */
export const NEED = [
  ['solo', '0.3.0', 'unattended stretches (CLAUDE.md section 1); 0.3.0 runs this check before one'],
  ['handoff', '0.3.0', 'handoff docs and fresh starts as the context grows (it writes .claude/handoffs/, ignored by git)'],
  ['decisions', '0.1.0', 'tells the session what the owner answered on a decisions page'],
  ['jobs', '0.1.0', 'reports the end of a background heavy job (verify.sh, npm test, the bench, the soak)'],
];

/* mods kept in this repository, under tools/claude-mods/<name>/ */
export const REPO_MODS = ['dinglecraft-guard'];
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_MODS_DIR = path.resolve(HERE, '..', 'claude-mods');
export const READER = path.join(HERE, 'shell.mjs');

const parts = (v) => String(v).split('.').map((p) => (/^\d+$/.test(p) ? +p : 0));
export function atLeast(have, need) {
  const a = parts(have), b = parts(need);
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i] || 0, y = b[i] || 0; if (x !== y) return x > y; }
  return true;
}

function readFile(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }

/* the mod folders CLAUDE_CODE_PLUGIN_DIRS loads, or null when the settings name none (then nothing is OFF) */
function loadedDirs(readJSON, settings) {
  const s = readJSON(settings), list = s && s.env && typeof s.env.CLAUDE_CODE_PLUGIN_DIRS === 'string' ? s.env.CLAUDE_CODE_PLUGIN_DIRS : null;
  return list === null ? null : new Set(list.split(':').filter(Boolean).map((p) => path.resolve(p)));
}

/* o.read(file) -> parsed JSON or null stands in for the disk (tests/repo/r_mods.js) */
export function check(o = {}) {
  const readJSON = o.read || readFile;
  const modsDir = o.modsDir || process.env.DC_MODS_DIR || path.join(os.homedir(), '.claude', 'mods');
  const settings = o.settings || process.env.DC_CLAUDE_SETTINGS || path.join(os.homedir(), '.claude', 'settings.json');
  const loaded = loadedDirs(readJSON, settings);
  return NEED.map(([mod, need, why]) => {
    const dir = path.join(modsDir, mod), m = readJSON(path.join(dir, '.claude-plugin', 'plugin.json'));
    const have = m ? String(m.version || '0') : null;
    const state = have === null ? 'MISSING' : !atLeast(have, need) ? 'BEHIND' : loaded && !loaded.has(path.resolve(dir)) ? 'OFF' : 'ok';
    return { mod, have, need, why, state };
  });
}

/* The repo's own mods against the mods folder: [{mod, repo, have, action, off}], action install (missing), update (older
   there), current, or newer (the mods folder has a later version: left alone); off: the settings list mods and not this
   one's folder. o as for check(). */
export function plan(o = {}) {
  const readJSON = o.read || readFile;
  const modsDir = o.modsDir || process.env.DC_MODS_DIR || path.join(os.homedir(), '.claude', 'mods');
  const repoDir = o.repoModsDir || REPO_MODS_DIR;
  const settings = o.settings || process.env.DC_CLAUDE_SETTINGS || path.join(os.homedir(), '.claude', 'settings.json');
  const loaded = loadedDirs(readJSON, settings);
  return REPO_MODS.map((mod) => {
    const r = readJSON(path.join(repoDir, mod, '.claude-plugin', 'plugin.json'));
    const m = readJSON(path.join(modsDir, mod, '.claude-plugin', 'plugin.json'));
    const repo = r ? String(r.version || '0') : null, have = m ? String(m.version || '0') : null;
    const action = repo === null ? 'absent' : have === null ? 'install' : !atLeast(have, repo) ? 'update' : have === repo ? 'current' : 'newer';
    const to = path.join(modsDir, mod);
    return { mod, repo, have, action, off: !!loaded && !loaded.has(path.resolve(to)), from: path.join(repoDir, mod), to };
  });
}

/* Copies in each repo mod plan() marks install or update. o.ops = {exists(dir), replaceDir(from, to), copyFile(from, to)}
   stands in for the disk (tests/repo/r_mods.js). Returns plan()'s rows; with no mods folder it copies nothing and
   returns null. */
export function install(o = {}) {
  const ops = o.ops || {
    exists: (d) => fs.existsSync(d),
    replaceDir: (from, to) => { fs.rmSync(to, { recursive: true, force: true }); fs.cpSync(from, to, { recursive: true }); },
    copyFile: (from, to) => fs.copyFileSync(from, to),
  };
  const modsDir = o.modsDir || process.env.DC_MODS_DIR || path.join(os.homedir(), '.claude', 'mods');
  if (!ops.exists(modsDir)) return null;
  const rows = plan(Object.assign({}, o, { modsDir }));
  for (const r of rows) {
    if (r.action !== 'install' && r.action !== 'update') continue;
    ops.replaceDir(r.from, r.to);
    ops.copyFile(o.reader || READER, path.join(r.to, 'hooks', 'shell.mjs'));
  }
  return rows;
}

/* plan() or install() rows pass: every repo mod there, as recent as this checkout's (install() has just copied in what
   was not) and loaded. done: they came from install(); null (no mods folder) fails */
export function repoOk(rows, done) {
  return rows !== null && rows.every((r) => r.action !== 'absent' && !r.off && (done || r.action === 'current' || r.action === 'newer'));
}

/* the script's exit code: 1 if one of the owner's mods (check() rows) is not ok. The repository's own mods are reported
   only (owner, 2026-12-09): they never fail the check */
export function exitCode(rows) {
  return rows.every((r) => r.state === 'ok') ? 0 : 1;
}

/* plan() or install() rows as lines; done: they were installed (not --check) */
export function reportRepo(rows, done) {
  if (rows === null) return 'This repository\'s own mods (' + REPO_MODS.join(', ') + '): no mods folder on this machine, so none installed.';
  const tail = repoOk(rows, done) ? '' : '\nReported only: this repository\'s own mods do not fail the check (owner, 2026-12-09).';
  const OFF = (r) => `OFF     ${r.mod}: installed, but CLAUDE_CODE_PLUGIN_DIRS in the Claude Code settings does not load it: run ~/.claude/mods/enable-everywhere.sh, then restart Claude Code`;
  return rows.map((r) => {
    if (r.action === 'absent') return `MISSING ${r.mod}: not in tools/claude-mods/ of this checkout`;
    if (r.off && (r.action === 'current' || r.action === 'newer')) return OFF(r);
    if (r.action === 'current') return `ok      ${r.mod} ${r.have} (kept in this repository)`;
    if (r.action === 'newer') return `ok      ${r.mod} ${r.have} (newer than this checkout's ${r.repo}; left alone)`;
    const was = r.action === 'install' ? 'not installed' : 'installed ' + r.have;
    return done ? `${r.action === 'install' ? 'INSTALLED' : 'UPDATED  '} ${r.mod} ${r.repo} (was ${was}): restart Claude Code to load it; if CLAUDE_CODE_PLUGIN_DIRS lists mods one by one, run ~/.claude/mods/enable-everywhere.sh first`
      : `${r.action === 'install' ? 'MISSING' : 'BEHIND '} ${r.mod}: ${was}, this checkout has ${r.repo}: run tools/install-mods.sh (without --check) to copy it in, then restart Claude Code`;
  }).join('\n') + tail;
}

export function report(rows) {
  const lines = rows.map((r) => {
    if (r.state === 'ok') return `ok      ${r.mod} ${r.have}`;
    if (r.state === 'MISSING') return `MISSING ${r.mod}: not installed (${r.need} or later wanted: ${r.why})`;
    if (r.state === 'BEHIND') return `BEHIND  ${r.mod}: installed ${r.have}, ${r.need} or later wanted (${r.why})`;
    return `OFF     ${r.mod} ${r.have}: installed, but CLAUDE_CODE_PLUGIN_DIRS in the Claude Code settings does not load it`;
  });
  if (rows.some((r) => r.state !== 'ok')) lines.push('These are the owner\'s mods, not this repository\'s: install or update them from the owner\'s mod pack into ~/.claude/mods, run ~/.claude/mods/enable-everywhere.sh, then restart Claude Code.');
  return lines.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const bad = process.argv.slice(2).filter((a) => a !== '--check');
  if (bad.length) { console.error('mods_check: unknown argument ' + bad[0] + ' (see the header of tools/claude/mods_check.mjs)'); process.exit(2); }
  const onlyCheck = process.argv.includes('--check');
  const repoRows = onlyCheck ? plan() : install();
  const rows = check();
  console.log(report(rows));
  console.log(reportRepo(repoRows, !onlyCheck));
  process.exit(exitCode(rows));
}
