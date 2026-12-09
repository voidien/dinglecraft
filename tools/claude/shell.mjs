// shell.mjs: reads a Bash tool command as the simple commands it runs, each with the directory it runs in, for the guard
// (tools/claude/guard.mjs). Ported from a reader the owner wrote for another project: the TypeScript types were stripped
// mechanically (node:module stripTypeScriptTypes), which leaves their space inside some lines; the logic is unchanged.
// Test: tests/repo/r_guard.js.
//
// A best effort, not a shell, made to catch mistakes, not a deliberate way round. It follows quotes, line continuations, heredocs,
// `cd`, `pushd`/`popd` and ( subshells ), `git -C`, `bash -c`, `eval`, substitutions ($(...), backticks, <(...), in double quotes
// and unquoted heredocs too), text handed to a shell (`| bash`, `bash <<<`, `source <(echo ...)`), the commands `xargs`,
// `find -exec`, `trap`, `ssh`, `git rebase -x` and runner prefixes (timeout, nice, flock, ...) run, Python's and Node's ways of
// running a command, and plain `NAME=value` variables. A directory it cannot place is '?'. What it does not follow: a command word,
// an argument or a host built at run time (`$(echo git) push`, `curl $ARGS`), and quotes split inside a word (`cat '.e'nv`).
//
// segments(command, start, env) returns [{text, dir, into?}]: text is the simple command (prefixes such as `timeout 600` and
// `env` dropped, substitutions written as _SUB_), dir where it runs (absolute, or '?' when a variable hides it), into the
// commands its output is piped through. env gives values for the variables a command uses without setting (HOME).

const PREFIX = new RegExp(
  `^(?:${[
    String.raw`(?:then|do|else|elif|if|while|until|!|exec|nohup|command|builtin|coproc|\{)\s+`,
    String.raw`time(?:\s+(?:-[fo]\s+\S+|-[a-zA-Z]+|--\S+))*\s+`,
    String.raw`unbuffer(?:\s+-\S+)*\s+`,
    String.raw`function\s+[\w:.-]+\s*(?:\(\s*\))?\s*\{?\s*`,
    String.raw`[\w:.-]+\s*\(\s*\)\s*\{?\s*`,
    String.raw`env(?:\s+(?:-[iv0]+|--ignore-environment|--null|-u\s*\S+|--unset=\S+|-C\s*\S+|--chdir=\S+|-S|--split-string|--))*\s+`,
    String.raw`timeout(?:\s+(?:-[ks]\s*\S+|--\S+|-\S+))*\s+\S+\s+`,
    String.raw`nice(?:\s+(?:-n\s*\S+|-\d+|--adjustment=\S+))?(?:\s+--)?\s+`,
    String.raw`ionice(?:\s+(?:-[cnpt]\s*\S+|--\S+))*\s+`,
    String.raw`setsid(?:\s+-\S+)*\s+`,
    String.raw`stdbuf(?:\s+-\S+)*\s+`,
    String.raw`sudo(?:\s+(?:-[ugCDhpRrTU]\s*\S+|-\S+))*\s+`,
    String.raw`flock(?:\s+(?:-[wE]\s*\d+|-[a-zA-Z]+|--\S+))*\s+(?!-)\S+\s+`,
    String.raw`chrt(?:\s+-\S+)*\s+\d+\s+`,
    String.raw`taskset(?:\s+-\S+)*\s+\S+\s+`,
    String.raw`systemd-run(?:\s+(?:-[pE]\s*\S+|--\S+|-\S+))*\s+`,
    String.raw`xvfb-run(?:\s+(?:-[snfe]\s*\S+|-\S+))*\s+`,
    String.raw`[A-Za-z_]\w*=(?:'[^']*'|"[^"]*"|\S*)\s+`,
  ].join('|')})+`,
)
const SCRIPT = /^__guard_script_(\d+)__$/
const OPEN = '__guard_open__'
const CLOSE = '__guard_close__'
const MAX_DEPTH = 5
const INTERPRETER = /^(?:python3?(?:\.\d+)?|node|ruby|perl|deno|bun|php)$/

export function unquote(word        )         {
  return word.replace(/^(['"])(.*)\1$/s, '$2')
}

function ansi(text        )         {
  const named                         = { n: '\n', t: '\t', r: '\r', "'": "'", '"': '"', '\\': '\\', e: '\x1b', a: '\x07', '0': '\0' }

  return text.replace(/\\(n|t|r|'|"|\\|e|a|0)/g, (_whole, c        ) => named[c] ?? c)
}

// A word as the shell hands it on: quotes dropped, double quotes with the escapes bash undoes inside them (\$, \`, \", \\, a
// backslash before a newline), $'...' decoded, a backslash outside quotes taken as quoting the next character.
export function unquoteShell(word        )         {
  let out = ''
  for (const piece of word.matchAll(/'([^']*)'|"((?:\\.|[^"\\])*)"|\$'((?:\\.|[^'\\])*)'|\\([\s\S])|([^'"\\$]+|\$)/g)) {
    if (piece[1] !== undefined) out += piece[1]
    else if (piece[2] !== undefined) out += piece[2].replace(/\\\n/g, '').replace(/\\([$`"\\])/g, '$1')
    else if (piece[3] !== undefined) out += ansi(piece[3])
    else if (piece[4] !== undefined) out += piece[4] === '\n' ? '' : piece[4]
    else out += piece[5] ?? ''
  }

  return out
}

// A command's words, each with its quotes, as the shell splits them (quoted pieces and substitutions kept inside their word).
export function tokens(text        )           {
  const out           = []
  let current = ''
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i] ?? ''
    if (/\s/.test(c)) {
      if (current !== '') out.push(current)
      current = ''
      continue
    }
    if (c === "'") {
      const end = text.indexOf("'", i + 1)
      const stop = end === -1 ? text.length - 1 : end
      current += text.slice(i, stop + 1)
      i = stop
      continue
    }
    if (c === '"' || (c === '$' && text[i + 1] === "'")) {
      const open = c === '"' ? '"' : "'"
      let j = i + (c === '"' ? 1 : 2)
      while (j < text.length && text[j] !== open) {
        if (open === '"' && text[j] === '$' && text[j + 1] === '(') j = closingParen(text, j + 2) + 1
        else j += text[j] === '\\' ? 2 : 1
      }
      current += text.slice(i, j + 1)
      i = j
      continue
    }
    if (c === '\\') {
      current += text.slice(i, i + 2)
      i += 1
      continue
    }
    if (c === '$' && text[i + 1] === '(') {
      const end = closingParen(text, i + 2)
      current += text.slice(i, end + 1)
      i = end
      continue
    }
    if (c === '`') {
      const end = closingBacktick(text, i + 1)
      current += text.slice(i, end + 1)
      i = end
      continue
    }
    current += c
  }
  if (current !== '') out.push(current)

  return out
}

// Where the ) that closes a $( stands, its body starting at `from`: parentheses counted, quotes, escapes and comments skipped, and
// a case pattern's ) inside a case ... esac not counted.
function closingParen(text        , from        )         {
  let depth = 1
  let quote                = null
  let cases = 0
  for (let i = from; i < text.length; i += 1) {
    const c = text[i] ?? ''
    if (quote !== null) {
      if (c === '\\' && quote === '"') i += 1
      else if (c === quote) quote = null
      continue
    }
    if (c === '\\') {
      i += 1
      continue
    }
    if (c === "'" || c === '"') {
      quote = c
      continue
    }
    const atWord = i === from || /[\s;&|(]/.test(text[i - 1] ?? '')
    if (c === '#' && atWord) {
      while (i + 1 < text.length && text[i + 1] !== '\n') i += 1
      continue
    }
    if (atWord && /^case\b/.test(text.slice(i, i + 5))) cases += 1
    if (atWord && /^esac\b/.test(text.slice(i, i + 5))) cases = Math.max(0, cases - 1)
    if (c === '(') depth += 1
    else if (c === ')') {
      if (cases > 0 && depth === 1) continue
      depth -= 1
      if (depth === 0) return i
    }
  }

  return text.length
}

// Where the backtick that closes one opened before `from` stands.
function closingBacktick(text        , from        )         {
  let j = from
  while (j < text.length && text[j] !== '`') j += text[j] === '\\' ? 2 : 1

  return Math.min(j, text.length)
}

// Where the )) of an arithmetic whose inside starts at `from` stands.
function arithEnd(text        , from        )         {
  let depth = 2
  for (let i = from; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1
    else if (text[i] === ')') {
      depth -= 1
      if (depth === 0) return i
    }
  }

  return text.length
}

// Walks a text for the commands bash runs inside it, $(...), backticks, <(...) and >(...), outside single quotes and not escaped,
// inside double quotes too. With quotesAreLiteral, for the body of an unquoted heredoc, a quote is a plain character, as bash
// reads such a body. A $(( arithmetic )) is not a command, but a $(...) inside one is, and is found. `replace`, when set, gives
// the text with each of them written as it, and each arithmetic as _ARITH_ (for the rules, which read words).
function scanSubstitutions(text        , quotesAreLiteral         , replace         )                                                    {
  const bodies           = []
  const fed           = []
  let flat = ''
  let quote                = null
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i] ?? ''
    if (quote === "'") {
      if (c === "'") quote = null
      flat += c
      continue
    }
    if (c === '\\') {
      flat += text.slice(i, i + 2)
      i += 1
      continue
    }
    if (!quotesAreLiteral && quote === null && c === '$' && text[i + 1] === "'") {
      let j = i + 2
      while (j < text.length && text[j] !== "'") j += text[j] === '\\' ? 2 : 1
      flat += text.slice(i, j + 1)
      i = j
      continue
    }
    if (!quotesAreLiteral && (c === "'" || c === '"')) {
      if (quote === '"' && c === '"') quote = null
      else if (quote === null) quote = c
      flat += c
      continue
    }
    if (c === '$' && text[i + 1] === '(' && text[i + 2] === '(') {
      const end = arithEnd(text, i + 3)
      bodies.push(...scanSubstitutions(text.slice(i + 3, end - 1), quotesAreLiteral).bodies)
      flat += replace === undefined ? text.slice(i, end + 1) : '_ARITH_'
      i = end
      continue
    }
    const isProcess = quote === null && !quotesAreLiteral && (c === '<' || c === '>') && text[i + 1] === '('
    if ((c === '$' && text[i + 1] === '(') || isProcess) {
      const end = closingParen(text, i + 2)
      bodies.push(text.slice(i + 2, end))
      if (isProcess && c === '<') fed.push(text.slice(i + 2, end))
      flat += replace ?? text.slice(i, end + 1)
      i = end
      continue
    }
    if (c === '`') {
      const end = closingBacktick(text, i + 1)
      bodies.push(text.slice(i + 1, end).replace(/\\([`$\\])/g, '$1'))
      flat += replace ?? text.slice(i, end + 1)
      i = end
      continue
    }
    flat += c
  }

  return { bodies: bodies.filter(body => body.trim() !== ''), flat, fed }
}

export function substitutions(text        , quotesAreLiteral = false)           {
  return scanSubstitutions(text, quotesAreLiteral).bodies
}

// The bodies of a text's <(...) process substitutions: their output is read by the command around them, never printed.
function fedSubstitutions(text        )           {
  return scanSubstitutions(text, false).fed
}

// The text with every substitution written as _SUB_ and every $(( )) as _ARITH_: the words the rules read.
function flattened(text        )         {
  return scanSubstitutions(text, false, '_SUB_').flat
}


// Splits on ; & && | || newlines and ( subshell ) bounds outside quotes, and says which parts pipe into the next. A substitution
// stays inside its word ($(...), backticks, <(...)); a subshell's bounds become the parts OPEN and CLOSE, so a cd inside one does
// not outlive it. (( arithmetic )), a=( an array ), name() and \$( (no substitution, and not parsed by bash) stay text; a line
// continued with a backslash is joined.
function splitOnce(command        )        {
  const parts           = []
  const piped            = []
  let current = ''
  let quote                = null
  let openAt = -1
  const cut = (isPipe = false) => {
    parts.push(current)
    piped.push(isPipe)
    current = ''
  }
  const mark = (marker        ) => {
    cut()
    parts.push(marker)
    piped.push(false)
  }
  const keep = (end        , from        ) => {
    current += command.slice(from, end + 1)

    return end
  }
  for (let i = 0; i < command.length; i += 1) {
    const c = command[i] ?? ''
    if (quote !== null) {
      current += c
      if (quote === '"' && c === '$' && command[i + 1] === '(') i = keep(closingParen(command, i + 2), i + 1)
      else if (quote === '"' && c === '`') i = keep(closingBacktick(command, i + 1), i + 1)
      else if (c === '\\' && quote !== "'" && i + 1 < command.length) current += command[++i]
      else if (c === (quote === "$'" ? "'" : quote)) quote = null
      continue
    }
    if (c === '$' && command[i + 1] === "'") {
      quote = "$'"
      openAt = i
      current += "$'"
      i += 1
      continue
    }
    if (c === "'" || c === '"') {
      quote = c
      openAt = i
      current += c
      continue
    }
    if (c === '\\' && i + 1 < command.length) {
      if (command[i + 1] === '\n') {
        i += 1
        current += ' '
        continue
      }
      current += c + command[++i]
      if (command[i] === '$' && command[i + 1] === '(') i = keep(closingParen(command, i + 2), i + 1)
      continue
    }
    if (c === '#' && (current === '' || /\s$/.test(current))) {
      while (i + 1 < command.length && command[i + 1] !== '\n') i += 1
      continue
    }
    if (c === '&' && (command[i - 1] === '>' || command[i + 1] === '>')) {
      current += c
      continue
    }
    if (c === '$' && command[i + 1] === '{') {
      const close = command.indexOf('}', i)
      i = keep(close === -1 ? command.length - 1 : close, i)
      continue
    }
    if (c === '$' && command[i + 1] === '(') {
      i = keep(command[i + 2] === '(' ? arithEnd(command, i + 3) : closingParen(command, i + 2), i)
      continue
    }
    if (c === '`') {
      i = keep(closingBacktick(command, i + 1), i)
      continue
    }
    if (c === '(') {
      if (current.endsWith('<') || current.endsWith('>')) {
        i = keep(closingParen(command, i + 1), i)
        continue
      }
      // (( arithmetic )) wherever a command starts: alone, or after while, if, until, for and the like.
      if (command[i + 1] === '(' && (current === '' || /\s$/.test(current) || /(?:^|\s)for$/.test(current))) {
        i = keep(arithEnd(command, i + 2), i)
        continue
      }
      if (/(?:^|\s)[A-Za-z_]\w*(?:\[[^\]]*\])?\+?=$/.test(current)) {
        i = keep(closingParen(command, i + 1), i)
        continue
      }
      // name() { ...: a function's parentheses are no subshell.
      const empty = /^\(\s*\)/.exec(command.slice(i))
      if (empty !== null && current.trim() !== '') {
        current += '()'
        i += empty[0].length - 1
        continue
      }
      mark(OPEN)
      continue
    }
    if (c === ')') {
      mark(CLOSE)
      continue
    }
    if (c === '|') {
      if (command[i + 1] === '|') {
        cut()
        i += 1
      } else {
        cut(true)
        if (command[i + 1] === '&') i += 1
      }
      continue
    }
    if (';&\n'.includes(c)) {
      cut()
      continue
    }
    current += c
  }
  cut()
  const kept                                    = []
  parts.forEach((part, k) => {
    const pipe = piped[k] ?? false
    const last = kept[kept.length - 1]
    // ( ... ) | grep: the pipe cut an empty part after the CLOSE, and belongs to the subshell.
    if (part.trim() === '' && pipe && last?.part === CLOSE) last.pipe = true
    if (part.trim() !== '') kept.push({ part: part.trim(), pipe })
  })

  return { parts: kept.map(item => item.part), piped: kept.map(item => item.pipe), openAt: quote === null ? -1 : openAt }
}

// A quote that never closes (an apostrophe in prose) is read as a plain
// character, so it cannot swallow the commands after it.
function splitPiped(command        )                                        {
  let text = command
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const split = splitOnce(text)
    if (split.openAt === -1) return split
    text = `${text.slice(0, split.openAt)} ${text.slice(split.openAt + 1)}`
  }

  return splitOnce(text)
}

export function splitCommands(command        )           {
  return splitPiped(command).parts.filter(part => part !== OPEN && part !== CLOSE)
}

/** A simple command without its `timeout 600`, `env`, `VAR=value` and similar prefixes. */
export function stripped(part        )         {
  return part.replace(PREFIX, '').trim()
}

// The command word as the shell finds it: "git", 'git', \git and /usr/bin/git are all git.
function wordNormal(text        )         {
  return text.replace(/^(?:\\(?=[A-Za-z_.])|(['"])([\w./+-]+)\1(?=\s|$)|\/(?:usr\/(?:local\/)?)?s?bin\/(?=[A-Za-z]))/, (_whole, _q, word                    ) => word ?? '')
}

// A part as the command it runs: prefixes dropped, the command word normalized (/usr/bin/env python3 is python3).
function commandOf(part        )         {
  return stripped(wordNormal(stripped(part)))
}


// How a shell is run: 'stdin' when it reads its input as a script (bash, bash -s ARGS, bash -, bash /dev/stdin, source /dev/stdin),
// 'inline' for bash -c SCRIPT (the script given), 'file' for bash FILE, source FILE or bash < FILE, or null for no shell.
// Options that take a value (-o pipefail, -euo pipefail, -O extglob, --rcfile FILE) and redirects (> FILE, 2>&1) are passed over.
export function shellInvocation(text        )               {
  const words = tokens(commandOf(text))
  const first = words[0] ?? ''
  if (first === 'source' || first === '.') {
    const target = unquoteShell(words[1] ?? '')
    if (target === '') return null

    return target === '/dev/stdin' || target === '-' ? { mode: 'stdin' } : { mode: 'file', file: target }
  }
  if (!/^(?:bash|sh|zsh|dash|ksh)$/.test(first)) return null
  let isInline = false
  let fromFile
  for (let k = 1; k < words.length; k += 1) {
    const word = words[k] ?? ''
    if (/^\d*(?:>>?|<|&>|>&)$/.test(word)) {
      if (/<$/.test(word)) fromFile = unquoteShell(words[k + 1] ?? '')
      k += 1
      continue
    }
    if (/^\d*(?:>>?|&>|>&)\S/.test(word)) continue
    if (/^\d*<[^<(]/.test(word)) {
      fromFile = unquoteShell(word.replace(/^\d*</, ''))
      continue
    }
    if (word === '-s' || word === '-') return { mode: 'stdin' }
    if (word === '--') {
      const next = words[k + 1]
      if (isInline) return { mode: 'inline', script: unquoteShell(next ?? '') }

      return next === undefined || next === '/dev/stdin' ? { mode: 'stdin' } : { mode: 'file', file: unquoteShell(next) }
    }
    if (/^--(?:rcfile|init-file)$/.test(word)) {
      k += 1
      continue
    }
    if (word.startsWith('--')) continue
    if (/^[-+][a-zA-Z]+$/.test(word)) {
      if (word.startsWith('-') && word.includes('c')) isInline = true
      if (/[oO]$/.test(word)) k += 1
      continue
    }
    if (isInline) return { mode: 'inline', script: unquoteShell(word) }
    if (unquoteShell(word) === '/dev/stdin') return { mode: 'stdin' }

    return { mode: 'file', file: unquoteShell(word) }
  }
  if (isInline) return null

  return fromFile !== undefined ? { mode: 'file', file: fromFile } : { mode: 'stdin' }
}

export function readsStdinAsScript(command        )          {
  return shellInvocation(command)?.mode === 'stdin'
}

// Whether a part runs an interpreter on its standard input: python3 -, python3, node -, node.
function readsStdinAsCode(command        )          {
  const words = tokens(commandOf(command))
  if (!INTERPRETER.test(words[0] ?? '')) return false

  return words.slice(1).every(word => word === '-' || /^-[A-Za-z]+$/.test(word) || /^\d*(?:>>?|<|&>|>&)/.test(word))
}

// The code an interpreter's command line holds: python3 -c CODE (flags such as -I or -X utf8 first), node -e or -p CODE, perl and
// ruby -e CODE.
export function inlineCode(text        )                {
  const words = tokens(commandOf(text))
  const first = words[0] ?? ''
  for (let k = 1; k < words.length; k += 1) {
    const word = words[k] ?? ''
    if (/^python3?(?:\.\d+)?$/.test(first)) {
      if (/^-[XWm]$/.test(word)) {
        k += 1
        continue
      }
      if (/^-[A-Za-z]*c$/.test(word)) return unquoteShell(words[k + 1] ?? '')
    } else if (/^(?:node|deno|bun)$/.test(first)) {
      if (/^(?:-e|-p|--eval|--print)$/.test(word)) return unquoteShell(words[k + 1] ?? '')
      if (/^--eval=/.test(word)) return unquoteShell(word.slice(7))
    } else if (/^(?:perl|ruby)$/.test(first)) {
      if (/^-[A-Za-z]*[eE]$/.test(word)) return unquoteShell(words[k + 1] ?? '')
    } else return null
    if (!word.startsWith('-')) return null
  }

  return null
}

// The file an interpreter's command line runs: python3 FILE.py, node FILE.js.
export function interpreterFile(text        )                {
  const words = tokens(commandOf(text))
  if (!INTERPRETER.test(words[0] ?? '')) return null
  for (let k = 1; k < words.length; k += 1) {
    const word = words[k] ?? ''
    if (/^-[XWm]$/.test(word)) {
      k += 1
      continue
    }
    if (/^-[A-Za-z]*[ceE]$/.test(word) || word === '-') return null
    if (!word.startsWith('-')) return unquoteShell(word)
  }

  return null
}

// The text `echo ...` or `printf ...` prints, roughly: its words unquoted, printf's format dropped when it has a %.
function echoed(text        )                {
  const found = /^(echo|printf)\s+([\s\S]*)$/.exec(text)
  if (found === null) return null
  let words = tokens(found[2] ?? '').map(unquoteShell)
  if (found[1] === 'echo') while (/^-[neE]+$/.test(words[0] ?? '')) words = words.slice(1)
  if (found[1] === 'printf' && words.length > 1 && (words[0] ?? '').includes('%')) words = words.slice(1)

  return words.join(' ').replace(/\\n/g, '\n')
}

// The words of a part that name paths (/x, ./x, ../x, ~/x): what a command before xargs gives it, roughly.
function pathWords(text        )           {
  return tokens(text)
    .map(unquoteShell)
    .filter(word => /^(?:\/|\.\.?\/|~\/|\.\.?$)/.test(word))
}

// The command xargs runs, past its own options (those that take a value: -n 1, -I {}, -P 4, -d X, -L 1, -s N, -E S, -a FILE,
// --arg-file FILE), with -I's placeholder written as `fill`, or `fill` after it.
export function xargsCommand(text        , fill = '')         {
  const words = tokens(text).slice(1)
  let k = 0
  let placeholder
  while (k < words.length && /^-/.test(words[k] ?? '')) {
    const word = words[k] ?? ''
    if (word === '--') {
      k += 1
      break
    }
    if (word === '-I') placeholder = unquoteShell(words[k + 1] ?? '')
    else if (/^-I./.test(word)) placeholder = word.slice(2)
    else if (/^--replace=/.test(word)) placeholder = word.slice(10)
    k += /^(?:-[nIPdLsEa]|--arg-file|--delimiter|--max-args|--max-procs)$/.test(word) ? 2 : 1
  }
  const command = words.slice(k).join(' ')
  if (placeholder === undefined || placeholder === '') return fill === '' ? command : `${command} ${fill}`

  return command.split(placeholder).join(fill === '' ? '"$UNKNOWN"' : fill)
}

// The commands find runs, each -exec, -execdir, -ok or -okdir up to its \; or +, with {} written as find's start, and whether it
// runs in the found file's directory (-execdir, taken here as the start).
function findCommands(text        )                                                     {
  const words = tokens(text)
  const start = words.slice(1).find(word => !word.startsWith('-') && !/^[!(),]$/.test(word))
  const at = start === undefined ? '.' : unquoteShell(start)
  const out                                                     = []
  for (const found of text.matchAll(/\s-(exec|execdir|ok|okdir)\s+([\s\S]*?)\s+(?:\\;|';'|";"|\\?\+)(?=\s|$)/g)) {
    out.push({ run: (found[2] ?? '').split('{}').join(`'${at}'`), inStart: (found[1] ?? '').endsWith('dir'), start: at })
  }

  return out
}

// The command ssh runs on the other machine: what follows the host, past ssh's own options.
function sshCommand(text        )                {
  const words = tokens(text).slice(1)
  let k = 0
  while (k < words.length && (words[k] ?? '').startsWith('-')) k += /^-[bcDEeFIiJLlmOopQRSWw]$/.test(words[k] ?? '') ? 2 : 1
  const rest = words.slice(k + 1)
  if (rest.length === 0) return null

  return rest.length === 1 ? unquoteShell(rest[0] ?? '') : rest.map(unquoteShell).join(' ')
}

const STRING = String.raw`[rbfuRBFU]{0,2}(?:'''[\s\S]*?'''|"""[\s\S]*?"""|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|\`[^\`]*\`)`

// A Python or JavaScript string literal's value: quotes and prefixes dropped, escapes kept as they are.
function literal(text        )                {
  const found = /^[rbfuRBFU]{0,2}(?:'''([\s\S]*?)'''|"""([\s\S]*?)"""|'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"|`([^`]*)`)$/.exec(text.trim())
  if (found === null) return null

  return found[1] ?? found[2] ?? found[3] ?? found[4] ?? found[5] ?? ''
}

// Python or JavaScript code as its interpreter runs it, with the text it only holds taken out: a comment goes, and so does the
// content of a string literal that spans lines or holds a quote, which can only be text the code passes on (a test's source being
// edited, a note being written), never a path or a mode. Short literals stay as they are, so open('notes.md', 'w') still reads
// as the write it is while '(root / "notes.md").write_text(x)' inside a replacement string no longer does.
export function codeOutsideStrings(code        )         {
  return code.replace(new RegExp(`${STRING}|#[^\\n]*`, 'g'), found => {
    if (found.startsWith('#')) return ''
    const value = literal(found)
    if (value === null || !/['"`\n]/.test(value)) return found
    const quote = /^[rbfuRBFU]{0,2}(['"`])/.exec(found)?.[1] ?? "'"

    return `${quote}${quote}`
  })
}

// The value of an expression that is one or more literals (Python joins "a" "b"), a NAME bound to one, shlex.split(...) of one, or
// Path(...) of one; null when it is anything else.
function valueOf(expr        , vars                             )                {
  const text = expr.replace(/^\s*#.*$/gm, '').trim()
  const wrapped = /^(?:shlex\.split|Path|pathlib\.Path|str|String)\s*\(([\s\S]*)\)$/.exec(text)
  if (wrapped !== null) return valueOf(wrapped[1] ?? '', vars)
  if (/^[A-Za-z_]\w*$/.test(text)) return vars.get(text) ?? null
  const pieces = [...text.matchAll(new RegExp(STRING, 'g'))]
  if (pieces.length === 0 || text.replace(new RegExp(STRING, 'g'), '').trim() !== '') return null

  return pieces.map(piece => literal(piece[0]) ?? '').join('')
}

// A call's arguments, split at the top-level commas, comments dropped.
function callArgs(text        )           {
  const out           = []
  let depth = 0
  let current = ''
  let quote                = null
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i] ?? ''
    if (quote !== null) {
      current += c
      if (c === '\\') current += text[++i] ?? ''
      else if (text.startsWith(quote, i)) {
        current += quote.slice(1)
        i += quote.length - 1
        quote = null
      }
      continue
    }
    if (text.startsWith('"""', i) || text.startsWith("'''", i)) {
      quote = text.slice(i, i + 3)
      current += quote
      i += 2
      continue
    }
    if (c === "'" || c === '"' || c === '`') {
      quote = c
      current += c
      continue
    }
    if (c === '#') {
      while (i + 1 < text.length && text[i + 1] !== '\n') i += 1
      continue
    }
    if ('([{'.includes(c)) depth += 1
    if (')]}'.includes(c)) depth -= 1
    if (c === ',' && depth === 0) {
      out.push(current)
      current = ''
      continue
    }
    current += c
  }
  if (current.trim() !== '') out.push(current)

  return out.map(arg => arg.trim())
}

// The words of a list literal, each a literal or a bound NAME ("X" for anything else).
function listWords(text        , vars                             )                  {
  const found = /^\[([\s\S]*)\]$/.exec(text.trim())
  if (found === null) return null

  return callArgs(found[1] ?? '').map(item => valueOf(item, vars) ?? 'X')
}

// Where the ) that closes a call opened before `from` stands, in Python or JavaScript (strings, triple quotes and comments skipped).
function closingCall(text        , from        )         {
  let depth = 1
  let quote                = null
  for (let i = from; i < text.length; i += 1) {
    const c = text[i] ?? ''
    if (quote !== null) {
      if (c === '\\') i += 1
      else if (text.startsWith(quote, i)) {
        i += quote.length - 1
        quote = null
      }
      continue
    }
    if (text.startsWith('"""', i) || text.startsWith("'''", i)) {
      quote = text.slice(i, i + 3)
      i += 2
      continue
    }
    if (c === "'" || c === '"' || c === '`') {
      quote = c
      continue
    }
    if (c === '#') {
      while (i + 1 < text.length && text[i + 1] !== '\n') i += 1
      continue
    }
    if (c === '(') depth += 1
    else if (c === ')') {
      depth -= 1
      if (depth === 0) return i
    }
  }

  return text.length
}

// The shell commands Python or JavaScript code runs: os.system('...'), subprocess.run([...]), run(...) after an import, sp.run(...)
// after import as, os.popen, child_process.execSync('...'), spawnSync('git', [...]) and their kin. A command may be a string, a
// list, implicitly joined strings, shlex.split(...), or a NAME bound to a literal; it runs in the cwd= or {cwd:} the call names,
// or the directory of an os.chdir('...') or process.chdir('...') before it.
export function shellStringsIn(code        )           {
  const vars = new Map                ()
  for (const bound of code.matchAll(/^[ \t]*(?:(?:const|let|var)\s+)?([A-Za-z_]\w*)\s*=\s*([^\n]+?)\s*;?\s*$/gm)) {
    const value = valueOf(bound[2] ?? '', vars)
    if (value !== null) vars.set(bound[1] ?? '', value)
  }
  const chdirs = [...code.matchAll(/\b(?:os|process)\.chdir\s*\(([^)]*)\)/g)].map(found => ({ at: found.index ?? 0, dir: valueOf(found[1] ?? '', vars) }))
  const out           = []
  const calls = /\b(?:system|popen|run|call|check_call|check_output|Popen|getoutput|getstatusoutput|execSync|execFileSync|spawnSync|spawn|exec|execFile|execvp|execv|execl|execlp)\s*\(/g
  for (const call of code.matchAll(calls)) {
    const start = (call.index ?? 0) + call[0].length
    const args = callArgs(code.slice(start, closingCall(code, start)))
    if (args.length === 0) continue
    const positional = args.filter(arg => !/^\w+\s*=/.test(arg) && !arg.startsWith('{'))
    let words = listWords(positional[0] ?? '', vars)
    if (words === null) {
      const first = valueOf(positional[0] ?? '', vars)
      if (first === null) continue
      const second = listWords(positional[1] ?? '', vars)
      // spawnSync('git', ['stash']) and execvp('git', ['git', 'push']): the program, then its words.
      words = second === null ? [first] : second[0] === first ? second : [first, ...second]
    }
    const parts = words
    // Each word of a list is one word to the program: quoted, when it holds anything the shell would read (a space, ->, a $).
    const command = parts.length === 1 ? (parts[0] ?? '') : parts.map(word => (/[\s'"<>|&;()$`\\*?#~]/.test(word) ? `'${word.replace(/'/g, "'\\''")}'` : word)).join(' ')
    if (command.trim() === '') continue
    const keyword = args.find(arg => /^cwd\s*=/.test(arg))?.replace(/^cwd\s*=\s*/, '')
    const options = args.find(arg => arg.startsWith('{'))
    const cwdExpr = keyword ?? (options === undefined ? undefined : /\bcwd\s*:\s*([^,}]+)/.exec(options)?.[1])
    const before = chdirs.filter(chdir => chdir.at < (call.index ?? 0)).pop()
    const cwd = cwdExpr !== undefined ? (valueOf(cwdExpr, vars) ?? null) : before === undefined ? undefined : before.dir
    out.push(cwd === undefined ? command : cwd === null ? `cd "$UNKNOWN_CWD" && ${command}` : `cd '${cwd}' && ${command}`)
  }

  return out
}


// Reads a command line by line, as the shell does, for the heredocs each line opens, in order: a << the shell reads, so not one
// inside quotes, a comment or arithmetic ($(( )) or (( ))), nor <<<. Quotes carry over from one line to the next, so a
// python3 -c "..." that runs over two lines hides no << after it. Inside a $(...) or backticks, even within double quotes, a <<
// is the shell's again (bash -c "$(cat <<'EOF'"). The delimiter is quoted when any of it is: <<'EOF', <<"EOF", <<\EOF.
// isLive says whether the last line ended where a newline ends a command, after which the bodies of its heredocs begin;
// continues, whether a line ends in a backslash that joins the next line to it.

function scanner()          {
  const stack        = [{ kind: 'top', depth: 0 }]
  const run = (line        , state       )                                         => {
    const found           = []
    let trailing = false
    for (let i = 0; i < line.length; i += 1) {
      const c = line[i] ?? ''
      const ctx = state[state.length - 1] ?? { kind: 'top', depth: 0 }
      if (ctx.kind === 'sq') {
        if (c === "'") state.pop()
        continue
      }
      if (ctx.kind === 'ansi') {
        if (c === '\\') i += 1
        else if (c === "'") state.pop()
        continue
      }
      if (c === '\\') {
        if (i === line.length - 1) trailing = true
        i += 1
        continue
      }
      if (ctx.kind === 'dq') {
        if (c === '"') state.pop()
        else if (c === '$' && line[i + 1] === '(' && line[i + 2] !== '(') {
          state.push({ kind: 'sub', depth: 1 })
          i += 1
        } else if (c === '`') state.push({ kind: 'bt', depth: 0 })
        continue
      }
      if (ctx.kind === 'arith') {
        if (c === '(') ctx.depth += 1
        else if (c === ')') {
          ctx.depth -= 1
          if (ctx.depth === 0) state.pop()
        }
        continue
      }
      if (ctx.kind === 'bt' && c === '`') {
        state.pop()
        continue
      }
      if (c === "'") {
        state.push({ kind: 'sq', depth: 0 })
        continue
      }
      if (c === '"') {
        state.push({ kind: 'dq', depth: 0 })
        continue
      }
      if (c === '$' && line[i + 1] === "'") {
        state.push({ kind: 'ansi', depth: 0 })
        i += 1
        continue
      }
      const atWord = i === 0 || /[\s;&|(]/.test(line[i - 1] ?? '')
      if ((c === '$' && line[i + 1] === '(' && line[i + 2] === '(') || (c === '(' && line[i + 1] === '(' && atWord)) {
        state.push({ kind: 'arith', depth: 2 })
        i += c === '$' ? 2 : 1
        continue
      }
      if (c === '$' && line[i + 1] === '(') {
        state.push({ kind: 'sub', depth: 1 })
        i += 1
        continue
      }
      if (c === '`') {
        state.push({ kind: 'bt', depth: 0 })
        continue
      }
      if (ctx.kind === 'sub') {
        if (c === '(') ctx.depth += 1
        else if (c === ')') {
          ctx.depth -= 1
          if (ctx.depth === 0) state.pop()
          continue
        }
      }
      if (c === '#' && atWord) break
      if (c === '<' && line[i + 1] === '<') {
        if (line[i + 2] === '<') {
          i += 2
          continue
        }
        const m = /^<<(-?)[ \t]*((?:[^\s;&|<>()'"\\]|\\.|'[^']*'|"[^"]*")+)/.exec(line.slice(i))
        if (m !== null) {
          const word = m[2] ?? ''
          found.push({
            at: i,
            after: i + m[0].length,
            end: word.replace(/\\(.)/g, '$1').replace(/['"]/g, ''),
            isTabbed: m[1] === '-',
            isQuoted: /['"\\]/.test(word),
            inSub: state.some(entry => entry.kind === 'sub' || entry.kind === 'bt'),
          })
          i += m[0].length - 1
        }
      }
    }

    return { found, trailing }
  }

  return {
    feed: line => run(line, stack).found,
    isLive: () => {
      const kind = stack[stack.length - 1]?.kind ?? 'top'

      return kind === 'top' || kind === 'sub' || kind === 'bt'
    },
    continues: line => {
      const copy = stack.map(ctx => ({ ...ctx }))
      const { trailing } = run(line, copy)
      const kind = copy[copy.length - 1]?.kind ?? 'top'

      return trailing && kind !== 'sq' && kind !== 'ansi'
    },
  }
}

// The file a command writes its input to: a > or >> target, or tee's.
function writtenFile(text        )                     {
  const redirect = /(?:^|[^<>&\d])>>?\|?\s*(['"]?)([^\s'";&|<>()]+)\1/.exec(text)?.[2]
  if (redirect !== undefined && !redirect.startsWith('&') && !redirect.startsWith('/dev/')) return redirect

  return /(?:^|\s)tee\s+(?:-\S+\s+)*(['"]?)([^\s'";&|<>()]+)\1/.exec(text)?.[2]
}

// Whether a later part of the command runs a file: 'shell' (bash x.sh, source x.sh, ./x.sh, bash < x.sh), 'code' (python3 x.py),
// or null.
function fileRunner(later        , file        )                          {
  const base = file.split('/').pop() ?? file
  if (base === '' || base.includes('$')) return null
  const ends = (word                           ) => typeof word === 'string' && (word === base || word.endsWith(`/${base}`))
  for (const part of splitCommands(later)) {
    const shell = shellInvocation(part)
    if (shell?.mode === 'file' && ends(shell.file)) return 'shell'
    if (ends(unquoteShell(tokens(commandOf(part))[0] ?? ''))) return 'shell'
    if (ends(interpreterFile(part))) return 'code'
  }

  return null
}

// What a heredoc's body is to the command that reads it: 'shell' when a shell runs it as a script (bash <<EOF, cat <<EOF | tee x
// | bash, bash -c "$(cat <<EOF", or a file it is written to and then run), 'code' when an interpreter reads it (python3 - <<EOF,
// cat <<EOF | python3 -, python3 -c "$(cat <<EOF", a .py written and then run), 'xargs:CMD' when xargs makes it the arguments of
// CMD, and 'data' otherwise.
function heredocUse(before        , rest        , later        )         {
  const parts = splitCommands(before)
  const cmd = commandOf(parts[parts.length - 1] ?? '')
  if (readsStdinAsScript(cmd)) return 'shell'
  if (readsStdinAsCode(cmd)) return 'code'
  const pipeline = /^[^|]*\|&?\s*([\s\S]*)$/.exec(rest)
  if (pipeline !== null) {
    for (const element of (pipeline[1] ?? '').split(/\|&?/)) {
      const first = splitCommands(element)[0] ?? ''
      if (readsStdinAsScript(first)) return 'shell'
      if (readsStdinAsCode(first)) return 'code'
      if (/[;&]/.test(element)) break
    }
  }
  const feeder = String.raw`['"]?(?:\$\(|\()\s*cat(?:\s+-)?\s*$`
  if (new RegExp(String.raw`(?:(?:^|[\s;&|(])(?:bash|sh|zsh|dash)\s+(?:-\S+\s+)*-[a-zA-Z]*c[a-zA-Z]*\s+|(?:^|[\s;&|(])eval\s+|(?:^|[\s;&|(])(?:source|\.|bash|sh|zsh|dash)\s+<)${feeder}`).test(before)) {
    return 'shell'
  }
  if (new RegExp(String.raw`(?:^|[\s;&|(])(?:python3?(?:\.\d+)?\s+(?:-\S+\s+)*-[A-Za-z]*c|(?:node|deno|bun)\s+(?:-\S+\s+)*(?:-e|-p|--eval))\s+${feeder}`).test(before)) {
    return 'code'
  }
  if (INTERPRETER.test(tokens(cmd)[0] ?? '')) return 'code'
  if (/^xargs\b/.test(cmd)) return `xargs:${xargsCommand(cmd)}`
  const file = writtenFile(`${cmd} ${rest.split(/[|;&]/)[0] ?? ''}`)
  if (file !== undefined) return fileRunner(later, file) ?? 'data'

  return 'data'
}

// What bash does to an unquoted heredoc's body before a shell reads it: \$, \` and \\ lose their backslash, a backslash before a
// newline joins the lines.
function expandedBody(text        )         {
  return text.replace(/\\\n/g, '').replace(/\\([$`\\])/g, '$1')
}

// Heredoc bodies are data unless something runs them: a shell reading them (`bash <<EOF`, `cat <<EOF | bash`), a file they are
// written to and later run, or an interpreter (its code is kept apart, for rules about code, and the shell commands it runs are
// lifted). An unquoted heredoc's $(...) and backticks run before the command reads the body: each is lifted as a script too.
// A line that ends in a backslash is joined to the next first, as the shell joins it.
export function liftHeredocs(command        , scripts           = [], code           = [])         {
  const lines = command.split('\n')
  const out           = []
  const scan = scanner()
  let pending                                     = []
  for (let i = 0; i < lines.length; i += 1) {
    let line = lines[i] ?? ''
    while (i + 1 < lines.length && scan.continues(line)) {
      line = `${line.slice(0, -1)}${lines[i + 1] ?? ''}`
      i += 1
    }
    out.push(line)
    for (const opener of scan.feed(line)) pending.push({ opener, line })
    // The bodies begin after the first newline that ends the command, not one inside a quoted string.
    if (pending.length === 0 || !scan.isLive()) continue
    let j = i + 1
    let carry
    for (const { opener, line: at } of pending) {
      const body           = []
      for (; j < lines.length; j += 1) {
        const text = opener.isTabbed ? (lines[j] ?? '').replace(/^\t+/, '') : (lines[j] ?? '')
        if (text === opener.end) break
        // Inside a $( ), a line EOF) ends the heredoc and the substitution with it.
        if (opener.inSub && text.startsWith(opener.end) && /^\s*\)/.test(text.slice(opener.end.length))) {
          carry = text.slice(opener.end.length)
          break
        }
        body.push(text)
      }
      j += 1
      const text = body.join('\n')
      const lift = (script        ) => {
        const nested = liftHeredocs(script, scripts, code)
        scripts.push(nested.outer)
        out.push(`__guard_script_${scripts.length - 1}__`)
      }
      const use = heredocUse(at.slice(0, opener.at), at.slice(opener.after), lines.slice(j).join('\n'))
      if (use === 'shell') lift(opener.isQuoted ? text : expandedBody(text))
      else if (use.startsWith('xargs:')) lift(`${use.slice(6)} ${body.join(' ')}`)
      else {
        if (use === 'code') {
          code.push(text)
          for (const run of shellStringsIn(text)) lift(run)
        }
        if (!opener.isQuoted) for (const sub of substitutions(text, true)) lift(sub)
      }
    }
    pending = []
    if (carry !== undefined) {
      out.push(carry)
      scan.feed(carry)
    }
    i = j - 1
  }

  return { outer: out.join('\n'), scripts, code }
}

export function resolvePath(path        , from        , home        )         {
  if (path.startsWith('~') && home === '') return '?'
  if (from === '?' && !path.startsWith('/') && !path.startsWith('~')) return '?'
  const raw = path.startsWith('~') ? home + path.slice(1) : path.startsWith('/') ? path : `${from}/${path}`
  const out           = []
  for (const piece of raw.split('/')) {
    if (piece === '' || piece === '.') continue
    if (piece === '..') out.pop()
    else out.push(piece)
  }

  return `/${out.join('/')}`
}

function walk(command        , start        , env     , scripts                   , inherited                             , depth        )            {
  const vars = new Map(inherited)
  const home = env.HOME ?? ''
  const expand = (text        ) =>
    text.replace(/\$\{([A-Za-z_]\w*)\}|\$([A-Za-z_]\w*)/g, (whole, a                    , b                    ) => {
      const name = a ?? b ?? ''

      return vars.get(name) ?? env[name] ?? whole
    })
  const found            = []
  // The segments found from `from` on have their output piped on through `stages` too: a ( subshell ) or { group } piped as a
  // whole, a bash -c script whose shell is piped, a <(...) read by the command around it.
  const pipeOn = (from        , stages                   ) => {
    if (stages.length === 0) return
    for (let i = from; i < found.length; i += 1) {
      const seg = found[i]
      found[i] = { ...seg, into: [...(seg.into ?? []), ...stages] }
    }
  }
  // A script made of text the outer shell hands on (bash -c '...', eval, trap, echo ... | bash) is read as the inner shell reads
  // it, its own heredocs lifted out first; one lifted already, or a substitution's body, is read as it is. `stages`: where the
  // inner shell's output goes on to.
  const deeper = (text        , at        , isLifted = false, stages                    = []) => {
    if (depth >= MAX_DEPTH) return
    const from = found.length
    if (isLifted) {
      found.push(...walk(text, at, env, scripts, vars, depth + 1))
    } else {
      const own = [...scripts]
      const lifted = liftHeredocs(text, own)
      found.push(...walk(lifted.outer, at, env, own, vars, depth + 1))
    }
    pipeOn(from, stages)
  }
  let dir = start
  // Directories to go back to: a ( subshell )'s, and pushd's.
  const subshells           = []
  const pushed           = []
  // Open compound commands, each with where its segments start: ( ), { }, if/fi, for/while/until/select ... done, case/esac.
  const groups                                    = []
  const { parts, piped } = splitPiped(command)
  // The commands a part's output is piped through, in order.
  const stagesAfter = (k        )           => {
    const out           = []
    for (let n = k; n < parts.length && piped[n] === true; n += 1) out.push(flattened(commandOf(expand(parts[n + 1] ?? ''))))
    return out
  }
  const closeGroup = (close        , k        ) => {
    const top = groups[groups.length - 1]
    if (top === undefined || top.close !== close) return
    groups.pop()
    pipeOn(top.from, stagesAfter(k))
  }
  for (let k = 0; k < parts.length; k += 1) {
    const raw = parts[k] ?? ''
    if (raw === OPEN) {
      subshells.push(dir)
      groups.push({ close: CLOSE, from: found.length })
      continue
    }
    if (raw === CLOSE) {
      dir = subshells.pop() ?? dir
      closeGroup(CLOSE, k)
      continue
    }
    const opener = /^(?:(\{)|(if)|(for|while|until|select)|(case))(?=\s|$)/.exec(raw)
    if (opener !== null) groups.push({ close: opener[1] !== undefined ? '}' : opener[2] !== undefined ? 'fi' : opener[3] !== undefined ? 'done' : 'esac', from: found.length })
    const closer = /^(\}|fi|done|esac)(?=[\s;<>|&]|$)/.exec(raw)
    if (closer !== null) closeGroup(closer[1] ?? '', k)
    // A command inside a substitution (echo "$(...)", X=`...`, cat <(...)) runs where this part runs, in a subshell of its own;
    // a <(...)'s output is read by the command around it.
    const fed = fedSubstitutions(raw)
    for (const body of substitutions(raw)) deeper(body, dir, true, fed.includes(body) ? ['_SUB_'] : [])
    // An array's assignment runs nothing but its substitutions.
    if (/^[A-Za-z_]\w*(?:\[[^\]]*\])?\+?=\([\s\S]*\)\s*$/.test(raw)) continue
    // A part of nothing but assignments sets shell variables for later parts.
    if (/^([A-Za-z_]\w*=(?:'[^']*'|"[^"]*"|[^\s'"]*)\s*)+$/.test(raw)) {
      for (const m of raw.matchAll(/([A-Za-z_]\w*)=('[^']*'|"[^"]*"|[^\s'"]*)/g)) {
        const value = m[2] ?? ''
        vars.set(m[1] ?? '', value.startsWith("'") ? unquote(value) : expand(unquote(value)))
      }
      continue
    }
    const full = commandOf(expand(raw))
    const text = flattened(full)
    if (text === '' || /^(\}|fi|done|esac|;;)$/.test(text)) continue
    const into = stagesAfter(k)
    const script = SCRIPT.exec(text)
    if (script !== null) {
      deeper(scripts[Number(script[1])] ?? '', dir, true, into)
      continue
    }
    // Text handed to a shell: echo ... | bash, also through tee or sed on the way; and source <(echo ...).
    let isFed = false
    for (let n = k; n < parts.length && piped[n] === true; n += 1) {
      if (readsStdinAsScript(parts[n + 1] ?? '')) isFed = true
    }
    const said = isFed ? echoed(full) : null
    if (said !== null) deeper(said, dir)
    const sourced = /^(?:source|\.|bash|sh|zsh|dash)\s+(?:\S+\s+)*<\(([\s\S]*)\)\s*$/.exec(full)
    if (sourced !== null) {
      const fed = echoed(commandOf(sourced[1] ?? ''))
      if (fed !== null) deeper(fed, dir, false, into)
    }
    // bash <<< 'text', source /dev/stdin <<< 'text'
    const here = full.indexOf('<<<')
    if (here > 0 && readsStdinAsScript(full.slice(0, here))) deeper(unquoteShell(tokens(full.slice(here + 3))[0] ?? ''), dir, false, into)
    // eval runs its words as a command; so do trap's, ssh's on the other machine, git rebase -x's and git bisect run's.
    const evaled = /^eval\s+([\s\S]+)$/.exec(full)
    if (evaled !== null) {
      deeper(unquoteShell((evaled[1] ?? '').trim()), dir, false, into)
      continue
    }
    if (/^trap\s/.test(full)) deeper(unquoteShell(tokens(full)[1] ?? ''), dir)
    if (/^ssh\b/.test(full)) {
      const remote = sshCommand(full)
      if (remote !== null) deeper(remote, '?', false, into)
    }
    const rebaseExec = /^git\b[\s\S]*?\s(?:-x|--exec)(?:=|\s+)(\S+)/.exec(full)
    if (rebaseExec !== null && /\srebase\b/.test(full)) deeper(unquoteShell(rebaseExec[1] ?? ''), dir)
    const bisect = /^git\s+bisect\s+run\s+([\s\S]+)$/.exec(full)
    if (bisect !== null) deeper(bisect[1] ?? '', dir, false, into)
    if (/^xargs\b/.test(full)) {
      const fed = k > 0 && piped[k - 1] === true ? pathWords(parts[k - 1] ?? '') : []
      deeper(xargsCommand(full, fed.map(word => `'${word}'`).join(' ')), dir, false, into)
    }
    if (/^find\b/.test(full)) {
      for (const { run, inStart, start: from } of findCommands(full)) deeper(run, inStart ? resolvePath(from, dir, home) : dir, false, into)
    }
    const typescript = /^script\s+(?:-\S+\s+)*?-[a-zA-Z]*c\s+(\S+)/.exec(full)
    if (typescript !== null) deeper(unquoteShell(typescript[1] ?? ''), dir, false, into)
    const code = inlineCode(full)
    if (code !== null) for (const run of shellStringsIn(code)) deeper(run, dir)
    const shell = shellInvocation(full)
    if (shell?.mode === 'inline' && shell.script !== undefined) {
      deeper(shell.script, dir, false, into)
      continue
    }
    const cd = /^(?:cd|pushd)(?:\s+--)?(?:\s+(?:-[LPe]\s+)*((?:'[^']*'|"[^"]*"|[^\s<>])+))?((?:\s+\d*[<>]&?\S*)*)\s*$/.exec(full)
    if (cd !== null) {
      if (full.startsWith('pushd')) pushed.push(dir)
      const target = cd[1] === undefined ? '~' : unquoteShell(cd[1])
      dir = target.includes('$') || target === '-' ? '?' : resolvePath(target, dir, home)
      continue
    }
    if (/^popd\b/.test(full)) {
      dir = pushed.pop() ?? '?'
      continue
    }
    // git -C DIR, git --work-tree DIR and git --git-dir DIR act on that tree.
    const gitC = /^git\s+-C\s+((?:'[^']*'|"[^"]*"|\S)+)/.exec(full)
    const gitTree = /^git\b(?:\s+-\S+(?:\s+\S+)?)*?\s+--(?:work-tree|git-dir)[=\s](\S+)/.exec(full)
    const target = gitTree?.[1] ?? gitC?.[1]
    const at =
      target === undefined
        ? dir
        : target.includes('$') || target.includes('`')
          ? '?'
          : resolvePath(unquoteShell(target).replace(/\/\.git(?:\/.*)?$/, ''), dir, home)
    found.push(into.length > 0 ? { text, dir: at, into } : { text, dir: at })
  }

  return found
}

export function segments(command        , start        , env     )            {
  const { outer, scripts } = liftHeredocs(command)

  return walk(outer, start, env, scripts, new Map(), 0)
}

/** The command as it runs: heredoc data dropped, kept scripts appended. */
export function runnableText(command        )         {
  const { outer, scripts } = liftHeredocs(command)

  return [outer, ...scripts].join('\n')
}

/** The code interpreters run in the command: python3 -c's argument (and node -e's), and heredocs an interpreter reads or runs. */
export function interpreterCode(command        )           {
  const { outer, scripts, code } = liftHeredocs(command)
  const inline = splitCommands([outer, ...scripts].join('\n'))
    .map(part => inlineCode(part))
    .filter((found)                  => found !== null)

  return [...code, ...inline]
}
