#!/usr/bin/env bash
# Lands one fork PR: refuses it unless every CI check is green, merges it with a merge commit, deletes its branch, and
# moves this checkout's main to origin/main. It switches the checkout to main only when it is on main or on the PR's own
# branch; on any other branch (another PR in progress, a verify running) it moves the main ref and leaves the branch be.
# CI on GitHub Actions is the merge gate (CLAUDE.md section 1, FORK_PLAN.md); this only does the steps after it, the same
# way each time.
#
#   tools/land.sh <PR>            check, merge, delete the branch, update main here
#   tools/land.sh <PR> --dry-run  check and print what it would run; merge nothing, change nothing
#   tools/land.sh <PR> --watch    first wait while any check is pending (or none has started), then as above
#
# Once main has moved here, it goes on to the owner's private mirror (git push -q mirror main) when this checkout has a
# remote named mirror that is not on GitHub; a failed push only warns, as the PR has landed. LAND_MIRROR stands in for
# the mirror's push URL (empty: no mirror). The address itself lives only in the local notes, never in the repo.
#
# Green means at least one check, and each one passed or was skipped (a docs-only PR skips the gate groups). A pending,
# failed or cancelled check refuses, as does a PR with no checks yet. LAND_CHECKS (one "<bucket> <name>" a line, the
# buckets gh pr checks gives) stands in for the PR's checks, LAND_REPO for the repository, LAND_HEAD for the PR's branch
# and LAND_CUR for this checkout's branch (empty: a detached HEAD) (tests/repo/r_land.js). LAND_CHECKS_SEQ (looks split
# by a line "--", the last repeating) stands in for checks that change. --watch looks every LAND_POLL seconds (20) and gives up, refusing, after
# LAND_WAIT seconds (1800); a failed check ends the wait at once, as it can only refuse.
# Exit 0: landed (or would land); 1: refused; 2: a usage or setup error.
set -u
cd "$(dirname "$0")/.." || exit 2

pr="" dry=0 watch=0
for a in "$@"; do
  case "$a" in
    --dry-run) dry=1 ;;
    --watch) watch=1 ;;
    ''|*[!0-9]*) echo "land: unknown argument $a (see the header of tools/land.sh)" >&2; exit 2 ;;
    *) pr=$a ;;
  esac
done
[ -n "$pr" ] || { echo "land: name a PR number (tools/land.sh <PR> [--dry-run] [--watch])" >&2; exit 2; }

# ---- the repository: the fork, read from origin (never upstream) ----------------------------------------------------
if [ -n "${LAND_REPO-}" ]; then
  repo=$LAND_REPO
else
  url=$(git remote get-url origin 2>/dev/null) || { echo "land: no origin remote" >&2; exit 2; }
  repo=$(printf '%s\n' "$url" | sed -E 's#^(https://github\.com/|git@github\.com:)##; s#\.git$##')
  case "$repo" in */*) ;; *) echo "land: origin is not a GitHub repository" >&2; exit 2 ;; esac
fi

# ---- the checks ------------------------------------------------------------------------------------------------------
seq_i=0
read_checks() {   # sets checks; LAND_CHECKS_SEQ gives one look per part (parts split by a line "--"), the last part repeats
  local c n
  if [ -n "${LAND_CHECKS_SEQ-}" ]; then
    n=$(printf '%s\n' "$LAND_CHECKS_SEQ" | grep -c '^--$')
    [ "$seq_i" -lt "$n" ] || seq_i=$n
    c=$(printf '%s\n' "$LAND_CHECKS_SEQ" | awk -v n="$seq_i" '/^--$/ { i++; next } i == n')
    seq_i=$((seq_i + 1))
  elif [ -n "${LAND_CHECKS+x}" ]; then c=$LAND_CHECKS
  else c=$(gh pr checks "$pr" --repo "$repo" --json bucket,name --jq '.[] | .bucket + " " + .name' 2>/dev/null); fi
  checks=$(printf '%s\n' "$c" | sed '/^[[:space:]]*$/d')
}
read_checks
if [ "$watch" = 1 ]; then
  poll=${LAND_POLL:-20} limit=${LAND_WAIT:-1800} start=$SECONDS
  # wait while nothing has started or something is pending, unless a check already failed (that can only refuse)
  while { [ -z "$checks" ] || printf '%s\n' "$checks" | awk '$1 == "pending" { p = 1 } END { exit !p }'; } &&
        ! printf '%s\n' "$checks" | awk '$1 == "fail" || $1 == "cancel" { f = 1 } END { exit !f }'; do
    if [ $((SECONDS - start)) -ge "$limit" ]; then
      echo "land: refused: PR $pr still has checks pending (or none) after ${limit}s"
      printf '%s\n' "$checks" | sed '/^$/d; s/^/  /'
      exit 1
    fi
    sleep "$poll"
    read_checks
  done
fi
if [ -z "$checks" ]; then echo "land: refused: PR $pr has no checks yet"; exit 1; fi
bad=$(printf '%s\n' "$checks" | awk '$1 != "pass" && $1 != "skipping"')
if [ -n "$bad" ]; then
  echo "land: refused: PR $pr is not green:"
  printf '%s\n' "$bad" | sed 's/^/  /'
  exit 1
fi
echo "land: PR $pr is green ($(printf '%s\n' "$checks" | wc -l | tr -d ' ') checks)"

# ---- where this checkout goes afterwards: to main only from main or the PR's own branch ------------------------------
if [ -n "${LAND_HEAD+x}" ]; then head=$LAND_HEAD
else head=$(gh pr view "$pr" --repo "$repo" --json headRefName --jq .headRefName 2>/dev/null); fi
if [ -n "${LAND_CUR+x}" ]; then cur=$LAND_CUR; else cur=$(git branch --show-current 2>/dev/null); fi
follow=0
if [ "$cur" = main ] || { [ -n "$head" ] && [ "$cur" = "$head" ]; }; then follow=1; fi
here=${cur:-a detached HEAD}

# ---- the owner's private mirror: main follows it there, plainly, after main moves here ------------------------------
if [ -n "${LAND_MIRROR+x}" ]; then murl=$LAND_MIRROR; else murl=$(git remote get-url --push mirror 2>/dev/null); fi
case "$murl" in *github.com[:/]*) echo "land: the mirror remote points at GitHub; main will not be pushed there" >&2; murl="" ;; esac
mirror_push() {   # main has landed on origin either way, so a failure only warns; never prompts (no terminal here)
  [ -n "$murl" ] || return 0
  local host out rc
  host=${murl#*://}; host=${host#*@}; host=${host%%[:/]*}
  out=$(GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o BatchMode=yes -o ConnectTimeout=20}" git push -q mirror main 2>&1); rc=$?
  # git and the pre-push hook may name the mirror's address; it stays out of this output (it lives in the local notes)
  [ -z "$out" ] || printf '%s\n' "${out//"$host"/<the mirror>}" >&2
  if [ "$rc" = 0 ]; then echo "land: pushed main to the mirror"
  else echo "land: warning: git push mirror main failed; main is landed on origin, so push it again by hand" >&2; fi
}

# ---- merge, delete the branch, update main ---------------------------------------------------------------------------
if [ "$dry" = 1 ]; then
  echo "would run: gh pr merge $pr --repo $repo --merge --delete-branch"
  if [ "$follow" = 1 ]; then echo "would run: git switch main && git pull --ff-only origin main (only when this checkout is clean)"
  else echo "would run: git fetch origin main:main (this checkout stays on $here)"; fi
  [ -z "$murl" ] || echo "would run: git push -q mirror main (once main has moved here; a failure only warns)"
  exit 0
fi
gh pr merge "$pr" --repo "$repo" --merge --delete-branch || { echo "land: the merge failed; nothing else was done" >&2; exit 1; }
if [ "$follow" = 0 ]; then
  if git fetch -q origin main:main 2>/dev/null; then echo "land: merged; main is at $(git rev-parse --short main), and this checkout stays on $here"; mirror_push
  else echo "land: merged; main here was not moved (git fetch origin main:main refused), and this checkout stays on $here"; fi
  exit 0
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "land: merged; this checkout has local changes, so main was not updated here"
  exit 0
fi
git switch -q main && git pull -q --ff-only origin main || exit 1
echo "land: merged; main is at $(git rev-parse --short HEAD)"
mirror_push
