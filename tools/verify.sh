#!/usr/bin/env bash
# The local check before a push, chosen from what this branch changed. CI on GitHub Actions is the merge gate (CLAUDE.md
# section 1); this catches the cheap failures before a push spends a CI run. One line per check; a failure's full log is in
# out/verify-<check>.log. Exit 0 means push.
#
#   tools/verify.sh            the quick tier, the secrets scan and the branch's progress notes (about 40 s)
#   tools/verify.sh --groups   also the gate groups the branch touches, every tier (heavy: only when the owner wants them here)
#   tools/verify.sh all        the whole gate, once (npm test: about 15 minutes here; one heavy job per machine)
#   tools/verify.sh --plan [--groups|all]
#                              print the checks it would run and the files it chose them by; run nothing, write nothing.
#                              VERIFY_FILES (one path a line) stands in for the branch's changed files, VERIFY_DELETED for
#                              the ones it deleted (tests/repo/r_verify.js)
#
# One run at a time on this machine's clones of the repo: the lock lives in git's common folder, which every worktree shares.
set -u
cd "$(dirname "$0")/.." || exit 2

plan=0 mode=quick
for a in "$@"; do
  case "$a" in
    --plan) plan=1 ;;
    --groups) mode=groups ;;
    all) mode=all ;;
    *) echo "verify: unknown argument $a (see the header of tools/verify.sh)" >&2; exit 2 ;;
  esac
done

# ---- what changed: the branch's diff from main, plus files git does not know yet -----------------------------------
if [ -n "${VERIFY_FILES+x}" ]; then
  changed=$VERIFY_FILES
  deleted=${VERIFY_DELETED-}
else
  git fetch -q origin 2>/dev/null
  base=$(git merge-base origin/main HEAD 2>/dev/null || git merge-base main HEAD 2>/dev/null || echo HEAD)
  changed=$( { git diff --name-only "$base"; git ls-files --others --exclude-standard; } | sort -u)
  deleted=$(git diff --name-only --diff-filter=D "$base")
fi

# ---- which gate groups those files reach ----------------------------------------------------------------------------
# A file of one update reaches its own group; the shared core, the page, the assets, the build and the test library reach
# every group (an update's smokes boot the whole game). Docs, tools and repo tests are covered by the quick tier.
ALL_GROUPS="core texpacks purgatory pilot creativity malgorath og_trace"
groups=""
add() { for g in "$@"; do case " $groups " in *" $g "*) ;; *) groups="$groups $g" ;; esac; done; }
while IFS= read -r f; do
  [ -n "$f" ] || continue
  case "$f" in
    src/texpacks/*|tests/texpacks/*) add texpacks og_trace ;;
    src/purgatory/*|tests/purgatory/*) add purgatory ;;
    src/ai_players/*|tests/pilot/*|brain/*) add pilot ;;
    src/creativity/*|tests/creativity/*) add creativity ;;
    src/malgorath/*|tests/malgorath/*) add malgorath ;;
    tests/core/*|tests/ui/*|tests/world/*|tests/entities/*) add core ;;
    src/*|html/*|assets/*|scripts/*|tests/lib/*|tests/fixtures/*|tests/gate.json|package.json|package-lock.json) add $ALL_GROUPS ;;
  esac
done <<< "$changed"
groups=${groups# }
# A note the branch deleted is not checked: the fold deletes every note it folds.
notes=$(grep -E '^docs/progress/[^/]+\.md$' <<< "$changed" | grep -v '/README\.md$' | grep -vxF -f <(printf '%s\n' "$deleted") || true)

checks="quick scan"
[ -z "$notes" ] || checks="$checks notes"
case "$mode" in
  groups) [ -z "$groups" ] || checks="$checks groups:${groups// /,}" ;;
  all) checks="gate-all scan${notes:+ notes}" ;;
esac

if [ "$plan" = 1 ]; then
  echo "checks: $checks"
  echo "groups touched: ${groups:-none}"
  echo "files: $(grep -c . <<< "$changed")"
  exit 0
fi

# ---- one run at a time ----------------------------------------------------------------------------------------------
common=$(git rev-parse --git-common-dir) || exit 2
lock="$common/dinglecraft-verify.lock"
if ! mkdir "$lock" 2>/dev/null; then
  pid=$(cat "$lock/pid" 2>/dev/null || true)
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then echo "verify: another run is going (pid $pid); one heavy job per machine" >&2; exit 2; fi
  rm -rf "$lock"; mkdir "$lock" || exit 2                     # a run that died left its lock: take it
fi
echo $$ > "$lock/pid"
trap 'rm -rf "$lock"' EXIT
[ ! -e .fault-backup.json ] || { echo "verify: a tools/fault.mjs fault may still be in this checkout: restore it first" >&2; exit 2; }

mkdir -p out
start=$SECONDS failed=0
run() { # name command...
  local name=$1 at=$SECONDS log="out/verify-${1//[:,]/_}.log"
  shift
  if "$@" > "$log" 2>&1; then echo "ok    $name $((SECONDS - at))s"
  else
    echo "FAIL  $name $((SECONDS - at))s, see $log"
    grep -aE '^FAIL|refused|GATE FAILED|Error' "$log" | cut -c1-200 | head -5 | sed 's/^/      /'
    failed=1
  fi
}
for c in $checks; do
  case "$c" in
    quick) run quick node scripts/gate.mjs --once --tier quick --keep-going ;;
    scan) run scan node tools/scan_secrets.mjs ;;
    notes) run notes node tools/progress_fold.mjs --check $notes ;;
    groups:*) run "$c" node scripts/gate.mjs --once --keep-going --group "${c#groups:}" ;;
    gate-all) run gate-all node scripts/gate.mjs --once --keep-going ;;
  esac
done
echo "done in $((SECONDS - start))s: $([ "$failed" = 0 ] && echo 'push' || echo 'fix the FAIL lines first')"
exit $failed
