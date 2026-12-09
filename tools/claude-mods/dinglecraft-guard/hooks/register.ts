import type { EngineInterface, Register, ToolCallResult } from 'claude-code'

// dinglecraft-guard: DINGLECRAFT's stateful rules, on top of the repo hook tools/claude/guard.mjs (which every session runs).
// The rules are plain functions in rules.mjs (tested in CI by tests/repo/r_dcguard.js); this file reads git, the process list
// and the lock, and wires them to Claude Code. shell.mjs is the repo guard's shell reader, copied in by tools/install-mods.sh.
// It acts only in a DINGLECRAFT checkout (found by its git origin). A check that throws lets the call through.
import { MINUTE, guardArgs, heavyProcesses, heavyVerdict, hotSpotNote, isDinglecraftOrigin, mainVerdict, statusText } from './rules.mjs'
import { segments } from './shell.mjs'

type Engine = EngineInterface
type Checkout = { top: string; branch: string }

const PAUSE_KEY = 'pausedUntil'

async function git($: Engine, dir: string, args: string[]): Promise<string | null> {
  const ran = await $.process.run(['git', '-C', dir, ...args], { timeoutMs: 5_000 }).catch(() => null)
  return ran === null || ran.exitCode !== 0 ? null : ran.stdout.trim()
}

// The DINGLECRAFT checkout a folder is in, with its branch; null outside one.
async function checkoutOf($: Engine, dir: string): Promise<Checkout | null> {
  const top = await git($, dir, ['rev-parse', '--show-toplevel'])
  if (top === null) return null
  if (!isDinglecraftOrigin(await git($, top, ['remote', 'get-url', 'origin']))) return null
  return { top, branch: (await git($, top, ['branch', '--show-current'])) ?? '' }
}

async function paused($: Engine): Promise<boolean> {
  const until = await $.store.get(PAUSE_KEY)
  return typeof until === 'number' && until > (await $.clock.now())
}

// The live pid holding the verify lock (tools/verify.sh, tools/bench/heavy.mjs: a folder in git's common dir), or 0.
async function lockPid($: Engine, top: string): Promise<number> {
  const common = await git($, top, ['rev-parse', '--path-format=absolute', '--git-common-dir'])
  if (common === null) return 0
  const text = await $.fs.read(common + '/dinglecraft-verify.lock/pid').catch(() => null)
  const pid = typeof text === 'string' ? Number(text.trim()) : 0
  if (!Number.isInteger(pid) || pid <= 0) return 0
  const alive = await $.process.run(['kill', '-0', String(pid)], { timeoutMs: 2_000 }).catch(() => null)
  return alive !== null && alive.exitCode === 0 ? pid : 0
}

function warned<R extends ToolCallResult>(result: R, note: string): R {
  if (result.deny !== undefined || result.isError === true) return result
  return { ...result, context: [...(result.context ?? []), note] }
}

function dirOf(file: string): string {
  const i = file.lastIndexOf('/')
  return i <= 0 ? '/' : file.slice(0, i)
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'guard',
      description: "DINGLECRAFT's guard: what it refuses; off [minutes] pauses it, on resumes",
      argumentHint: '[off [minutes]|on]',
      immediate: true,
    })
    return next(e)
  })

  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    if (await paused($)) return next(e)
    const cwd = await $.session.cwd()
    const co = await checkoutOf($, cwd)
    if (co === null) return next(e)
    const segs = segments(String(e.command ?? ''), cwd, { HOME: (await $.env.get('HOME').catch(() => undefined)) ?? '' })
    if (!segs.some((s: { text: string }) => /verify|npm|gate|bench|soak|qa\//.test(s.text))) return next(e)
    const pid = await lockPid($, co.top)
    const ps = pid ? null : await $.process.run(['ps', '-eo', 'pid=,args='], { timeoutMs: 5_000 }).catch(() => null)
    const deny = heavyVerdict(segs, pid, ps === null ? [] : heavyProcesses(ps.stdout))
    if (deny === null) return next(e)
    $.ui.log('dinglecraft-guard refused (second heavy job)')
    return { deny }
  }).catch(($, e, next) => next(e))

  for (const tool of ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']) {
    on('tool.call', { tool }, async ($, e, next) => {
      if (await paused($)) return next(e)
      const raw = String(e.file_path ?? e.notebook_path ?? '')
      if (raw === '') return next(e)
      const file = raw.startsWith('/') ? raw : (await $.session.cwd()) + '/' + raw
      const co = await checkoutOf($, dirOf(file))
      if (co === null) return next(e)
      const ignored = (await $.process.run(['git', '-C', co.top, 'check-ignore', '-q', file], { timeoutMs: 5_000 }).catch(() => null))?.exitCode === 0
      const deny = mainVerdict(tool, raw, co.branch, ignored)
      if (deny !== null) {
        $.ui.log('dinglecraft-guard refused (edit on main): ' + tool + ' ' + raw)
        return { deny }
      }
      const note = file.startsWith(co.top + '/') ? hotSpotNote(file.slice(co.top.length + 1)) : null
      if (note === null) return next(e)
      $.ui.log('dinglecraft-guard warned (hot spot): ' + tool + ' ' + raw)
      return warned(await next(e), note)
    }).catch(($, e, next) => next(e))
  }

  on('command.run', { command: 'guard' }, async ($, e) => {
    const a = guardArgs(e.args)
    if (a.off !== undefined) {
      await $.store.set(PAUSE_KEY, (await $.clock.now()) + a.off * MINUTE)
      return { text: 'dinglecraft-guard is paused for ' + a.off + ' min. /guard on turns it back on.' }
    }
    if (a.on) {
      await $.store.delete(PAUSE_KEY)
      return { text: 'dinglecraft-guard is on.' }
    }
    const until = await $.store.get(PAUSE_KEY)
    return { text: statusText(typeof until === 'number' ? until : 0, await $.clock.now()) }
  })
}

