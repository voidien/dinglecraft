#!/usr/bin/env bash
# Lands one fork PR: refuses it unless every CI check is green, merges it with a merge commit, deletes its branch, and
# moves this checkout's main to origin/main. It switches the checkout to main only when it is on main or on the PR's own
# branch; on any other branch (another PR in progress, a verify running) it moves the main ref and leaves the branch be.
# CI on GitHub Actions is the merge gate (CLAUDE.md section 1, FORK_PLAN.md); this only does the steps after it, the same
# way each time.
#
#   tools/land.sh <PR>            check, merge, delete the branch, update main here
#   tools/land.sh <PR> --dry-run  check and print what it would run; merge nothing, change nothing
#
# Green means at least one check, and each one passed or was skipped (a docs-only PR skips the gate groups). A pending,
# failed or cancelled check refuses, as does a PR with no checks yet. LAND_CHECKS (one "<bucket> <name>" a line, the
# buckets gh pr checks gives) stands in for the PR's checks, LAND_REPO for the repository, LAND_HEAD for the PR's branch
# and LAND_CUR for this checkout's branch (empty: a detached HEAD) (tests/repo/r_land.js).
# Exit 0: landed (or would land); 1: refused; 2: a usage or setup error.
set -u
cd "$(dirname "$0")/.." || exit 2

pr="" dry=0
for a in "$@"; do
  case "$a" in
    --dry-run) dry=1 ;;
    ''|*[!0-9]*) echo "land: unknown argument $a (see the header of tools/land.sh)" >&2; exit 2 ;;
    *) pr=$a ;;
  esac
done
[ -n "$pr" ] || { echo "land: name a PR number (tools/land.sh <PR> [--dry-run])" >&2; exit 2; }

# ---- the repository: the fork, read from origin (never upstream) ----------------------------------------------------
if [ -n "${LAND_REPO-}" ]; then
  repo=$LAND_REPO
else
  url=$(git remote get-url origin 2>/dev/null) || { echo "land: no origin remote" >&2; exit 2; }
  repo=$(printf '%s\n' "$url" | sed -E 's#^(https://github\.com/|git@github\.com:)##; s#\.git$##')
  case "$repo" in */*) ;; *) echo "land: origin is not a GitHub repository" >&2; exit 2 ;; esac
fi

# ---- the checks ------------------------------------------------------------------------------------------------------
if [ -n "${LAND_CHECKS+x}" ]; then
  checks=$LAND_CHECKS
else
  checks=$(gh pr checks "$pr" --repo "$repo" --json bucket,name --jq '.[] | .bucket + " " + .name' 2>/dev/null)
fi
checks=$(printf '%s\n' "$checks" | sed '/^[[:space:]]*$/d')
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

# ---- merge, delete the branch, update main ---------------------------------------------------------------------------
if [ "$dry" = 1 ]; then
  echo "would run: gh pr merge $pr --repo $repo --merge --delete-branch"
  if [ "$follow" = 1 ]; then echo "would run: git switch main && git pull --ff-only origin main (only when this checkout is clean)"
  else echo "would run: git fetch origin main:main (this checkout stays on $here)"; fi
  exit 0
fi
gh pr merge "$pr" --repo "$repo" --merge --delete-branch || { echo "land: the merge failed; nothing else was done" >&2; exit 1; }
if [ "$follow" = 0 ]; then
  if git fetch -q origin main:main 2>/dev/null; then echo "land: merged; main is at $(git rev-parse --short main), and this checkout stays on $here"
  else echo "land: merged; main here was not moved (git fetch origin main:main refused), and this checkout stays on $here"; fi
  exit 0
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "land: merged; this checkout has local changes, so main was not updated here"
  exit 0
fi
git switch -q main && git pull -q --ff-only origin main && echo "land: merged; main is at $(git rev-parse --short HEAD)"
