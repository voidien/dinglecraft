/* rules.mjs: the dinglecraft-guard mod's rules, as plain functions of what register.ts reads (git, the process list, the lock,
   the shell reader's segments), so tests/repo/r_dcguard.js checks them in CI without Claude Code. Nothing here reads the
   disk or runs a command. */

export const MINUTE = 60_000;
export const ASIDE = 'If this check is wrong, tell the owner: /guard off pauses it.';

/* A DINGLECRAFT checkout: its origin is a repository named dinglecraft (the fork, a mirror, Dan's), never a path. */
export function isDinglecraftOrigin(url) {
  return /[:/][^/:\s]+\/dinglecraft(?:\.git)?\/?$/i.test(String(url || '').trim());
}

/* ---- heavy jobs (CLAUDE.md section 1: one heavy job per machine) ---- */
const HEAVY_CMD = [
  /^(?:(?:bash|sh)\s+)?(?:\S*\/)?verify\.sh(?:\s|$)/,                                  // the pre-push check (any folder: cd tools && ./verify.sh)
  /^npm\s+(?:test|run\s+(?:test|test:quick|gate|bench|soak))(?:\s|$)/,                   // the gate, the bench, the soak
  /^node\s+(?:\S*\/)?gate\.mjs(?:\s|$)/,
  /^node\s+(?:\S*\/)?(?:bench|soak)\.mjs(?:\s|$)/,
  /^node\s+\S+\.mjs\s.*--launch\b/,                                                                    // a browser rig that starts Chrome
];
const NOT_HEAVY = /\s--(?:plan|help|check)\b|\s-h(?:\s|$)/;

/* Does this simple command (a segment's text) start a heavy job? */
export function isHeavy(text) {
  const t = String(text || '').trim();
  return HEAVY_CMD.some((re) => re.test(t)) && !NOT_HEAVY.test(t);
}

const HEAVY_PROC = /tools\/verify\.sh|scripts\/gate\.mjs|tools\/bench\/(?:bench|soak)\.mjs|tools\/qa\/\S+\.mjs\s.*--launch/;
/* The heavy jobs in a process list (ps -eo pid=,args=), not counting the pids in skip (this session's own shell): [{pid, args}]. */
export function heavyProcesses(psText, skip = []) {
  return String(psText || '').split('\n').map((l) => /^\s*(\d+)\s+(.*)$/.exec(l)).filter(Boolean)
    .map((m) => ({ pid: +m[1], args: m[2] }))
    .filter((p) => !skip.includes(p.pid) && HEAVY_PROC.test(p.args) && !/\bgrep\b|\bps\s+-/.test(p.args));
}

/* The refusal for a command whose segments start a heavy job while one runs, or null.
   segs: the shell reader's segments; lockPid: the live pid holding the verify lock, or 0; procs: heavyProcesses(). */
export function heavyVerdict(segs, lockPid, procs) {
  const job = (segs || []).find((s) => isHeavy(s.text));
  if (!job) return null;
  if (!lockPid && !(procs || []).length) return null;
  const what = lockPid ? 'the heavy-job lock is held by pid ' + lockPid : 'pid ' + procs[0].pid + ' runs ' + procs[0].args.slice(0, 80);
  return 'dinglecraft-guard: another heavy job is running (' + what + '). One heavy job per machine (CLAUDE.md section 1): ' +
    'wait for it to end, then run this. ' + ASIDE;
}

/* ---- edits in a checkout on main ---- */
/* The refusal for an Edit or Write of a tracked (not ignored) file in a DINGLECRAFT checkout whose branch is main, or null. */
export function mainVerdict(tool, file, branch, ignored) {
  if (branch !== 'main' || ignored) return null;
  return 'dinglecraft-guard: ' + tool + ' ' + file + ' is in a checkout on main, and main changes only through a merged PR ' +
    '(CLAUDE.md section 1). Branch first (git switch -c <type>/<slug> origin/main), then edit. ' + ASIDE;
}

/* ---- the orchestrator's hot spots (CLAUDE.md section 1): warned after the edit, not refused ---- */
export const HOT_SPOTS = [
  [/^src\/core\/p01a_prologue\.js$/, 'GAME_VERSION and RELEASE_LABEL live here'],
  [/^package\.json$/, 'its version follows GAME_VERSION'],
  [/^src\/ui\/p28_patch_notes\.js$/, 'PATCH_LOG'],
  [/^scripts\/guards\.json$/, 'the section guards'],
  [/^html\/dom\/help\.html$/, 'the Controls screen'],
  [/^src\/ORDER\.txt$/, "the load order and its update blocks"],
  [/^PROGRESS\.md$/, 'the folded record'],
];
/* The note for an edit of a hot spot (rel: the path from the checkout's top), or null. */
export function hotSpotNote(rel) {
  const r = String(rel || '').replace(/\\/g, '/').replace(/^\.\//, '');
  const hit = HOT_SPOTS.find(([re]) => re.test(r));
  if (!hit) return null;
  return 'dinglecraft-guard: ' + r + ' is a hot spot the orchestrator owns (' + hit[1] + '; CLAUDE.md section 1). ' +
    'Unless this session is the orchestrator, or the owner asked for this edit, take the change back out and say in the PR ' +
    'that it is needed, so the orchestrator lands it.';
}

/* ---- /guard ---- */
/* /guard's arguments: {off: minutes} (60 by default, at most a day), {on: true}, or {status: true}. */
export function guardArgs(args) {
  const w = String(args || '').trim().split(/\s+/).filter(Boolean);
  if (w[0] === 'off') {
    const m = Number(w[1] ?? 60);
    return { off: Number.isFinite(m) && m > 0 ? Math.min(Math.round(m), 24 * 60) : 60 };
  }
  if (w[0] === 'on') return { on: true };
  return { status: true };
}

export function statusText(pausedUntil, now) {
  const state = pausedUntil > now ? 'paused for ' + Math.ceil((pausedUntil - now) / MINUTE) + ' more min' : 'on';
  return [
    'dinglecraft-guard is ' + state + '. In DINGLECRAFT checkouts it:',
    '- refuses a heavy job (tools/verify.sh, npm test, test:quick, gate, bench, soak, a browser rig with --launch) while another runs',
    '- refuses an Edit or Write of a tracked file in a checkout on main',
    '- warns Claude after an edit of a hot spot the orchestrator owns: ' + HOT_SPOTS.map(([re]) => re.source.replace(/\\|\^|\$/g, '')).join(', '),
    'The repo hook tools/claude/guard.mjs runs as well, for every session. A check that fails lets the call through.',
    '/guard off [minutes] pauses it (60 by default); /guard on turns it back on.',
  ].join('\n');
}
