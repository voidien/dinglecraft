## A static for repeated top-level names (2026-12-09, r-names)

- The game is one classic script, so a second top-level `function` with a name already in use replaces the first,
  wherever it sits in `src/ORDER.txt`, with no error. The rule in `CLAUDE.md` section 4 (grep first, use a prefix) had
  nothing behind it.
- New `tests/repo/r_names.js` (static, quick tier) joins `src/` in ORDER.txt order, as the build does, and finds every
  function declared at the top level with a small tokenizer that skips strings, templates (nested too), comments and
  regex literals. It fails on a name declared twice, or declared both as a function and with `var`, `let`, `const` or
  `class`, and prints each place. Functions inside the cast loaders' wrappers are local and do not count.
- Today: 2,955 top-level functions across 193 files, no repeats. The suite cross-checks the tokenizer against a plain
  line match (every `function` at the start of a line in a file that starts at the top level is found) and checks that
  the joined source ends at depth 0, so a tokenizer slip shows up as a failure rather than a silent miss.
- Only the first name of a `var a=1,b=2` list is read; a repeated function name, the case that bites, is always read.
- Tests: 22 checks, 16 of them the tokenizer on small inputs. Seen to fail: with `function frame(){}` and
  `var snapshot=1` appended to a source file, the two repeat checks fail and name both places.

## Ideas for the owner

- None new.
