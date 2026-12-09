#!/usr/bin/env node
/* mods_check.mjs: does this machine run the Claude Code mods DINGLECRAFT's workflow leans on, recent enough, and loaded?
   The owner's mods are user-level (~/.claude/mods/<name>/), shared by every project, and this repository carries none.
   They load only when CLAUDE_CODE_PLUGIN_DIRS in the env block of ~/.claude/settings.json names their folders
   (~/.claude/mods/enable-everywhere.sh writes that list); a settings file with no list says nothing, so the check passes
   there. tools/install-mods.sh runs this: the solo mod runs `tools/install-mods.sh --check` before an unattended stretch
   and starts none while it exits 1.
     node tools/claude/mods_check.mjs [--check]     one line a mod (ok, MISSING, BEHIND, OFF); exit 1 if any is not ok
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

const parts = (v) => String(v).split('.').map((p) => (/^\d+$/.test(p) ? +p : 0));
export function atLeast(have, need) {
  const a = parts(have), b = parts(need);
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i] || 0, y = b[i] || 0; if (x !== y) return x > y; }
  return true;
}

function readFile(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }

/* o.read(file) -> parsed JSON or null stands in for the disk (tests/repo/r_mods.js) */
export function check(o = {}) {
  const readJSON = o.read || readFile;
  const modsDir = o.modsDir || process.env.DC_MODS_DIR || path.join(os.homedir(), '.claude', 'mods');
  const settings = o.settings || process.env.DC_CLAUDE_SETTINGS || path.join(os.homedir(), '.claude', 'settings.json');
  const s = readJSON(settings), list = s && s.env && typeof s.env.CLAUDE_CODE_PLUGIN_DIRS === 'string' ? s.env.CLAUDE_CODE_PLUGIN_DIRS : null;
  const loaded = list === null ? null : new Set(list.split(':').filter(Boolean).map((p) => path.resolve(p)));
  return NEED.map(([mod, need, why]) => {
    const dir = path.join(modsDir, mod), m = readJSON(path.join(dir, '.claude-plugin', 'plugin.json'));
    const have = m ? String(m.version || '0') : null;
    const state = have === null ? 'MISSING' : !atLeast(have, need) ? 'BEHIND' : loaded && !loaded.has(path.resolve(dir)) ? 'OFF' : 'ok';
    return { mod, have, need, why, state };
  });
}

export function report(rows) {
  const lines = rows.map((r) => {
    if (r.state === 'ok') return `ok      ${r.mod} ${r.have}`;
    if (r.state === 'MISSING') return `MISSING ${r.mod}: not installed (${r.need} or later wanted: ${r.why})`;
    if (r.state === 'BEHIND') return `BEHIND  ${r.mod}: installed ${r.have}, ${r.need} or later wanted (${r.why})`;
    return `OFF     ${r.mod} ${r.have}: installed, but CLAUDE_CODE_PLUGIN_DIRS in the Claude Code settings does not load it`;
  });
  if (rows.some((r) => r.state !== 'ok')) lines.push('This repository carries no mods: install or update them from the owner\'s mod pack into ~/.claude/mods, run ~/.claude/mods/enable-everywhere.sh, then restart Claude Code.');
  return lines.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const bad = process.argv.slice(2).filter((a) => a !== '--check');
  if (bad.length) { console.error('mods_check: unknown argument ' + bad[0] + ' (see the header of tools/claude/mods_check.mjs)'); process.exit(2); }
  const rows = check();
  console.log(report(rows));
  process.exit(rows.every((r) => r.state === 'ok') ? 0 : 1);
}
