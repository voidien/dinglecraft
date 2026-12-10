#!/usr/bin/env bash
# Opens one fork PR from this branch, the same way each time: refuses a branch that is not ready, runs the local check,
# pushes the branch and opens the PR on the fork (never upstream, CLAUDE.md section 1). tools/land.sh does the steps after
# CI.
#
#   tools/pr.sh --title <title> --body-file <file>           check, verify, push, open the PR, print its address
#   tools/pr.sh --title <title> --body-file <file> --land    the same, then tools/land.sh <PR> --watch
#   tools/pr.sh ... --dry-run                                check and print what it would run; run, push or open nothing
#
# Refused (exit 1), before anything runs: main or a detached HEAD; uncommitted or untracked changes (they would not be in
# the PR); no commits past origin/main; no progress note (docs/progress/<slug>.md) among the branch's files (CLAUDE.md
# section 2, step 8); a missing or empty body file; a title or body naming an absolute home folder (rule 7: the fork is
# public). Then tools/verify.sh must pass (exit 0) before the push. A branch that already has an open PR is pushed again
# and its PR named, not opened twice.
#
# Stand-ins (tests/repo/r_pr.js; set, they replace what git and gh would say): PR_REPO the repository, PR_CUR this
# checkout's branch (empty: a detached HEAD), PR_DIRTY the uncommitted changes (empty: none), PR_AHEAD the commits past
# origin/main, PR_FILES the branch's changed files (one a line), PR_OPEN the address of the branch's open PR (empty: none).
# Exit 0: opened (or would open); 1: refused; 2: a usage or setup error.
set -u
cd "$(dirname "$0")/.." || exit 2

title="" body="" dry=0 land=0
while [ $# -gt 0 ]; do
  case "$1" in
    --title) [ $# -ge 2 ] || { echo "pr: --title needs a value" >&2; exit 2; }; title=$2; shift ;;
    --body-file) [ $# -ge 2 ] || { echo "pr: --body-file needs a value" >&2; exit 2; }; body=$2; shift ;;
    --dry-run) dry=1 ;;
    --land) land=1 ;;
    *) echo "pr: unknown argument $1 (see the header of tools/pr.sh)" >&2; exit 2 ;;
  esac
  shift
done
[ -n "$title" ] && [ -n "$body" ] || { echo "pr: name a title and a body file (tools/pr.sh --title <t> --body-file <f>)" >&2; exit 2; }

# ---- the repository: the fork, read from origin (never upstream) ----------------------------------------------------
if [ -n "${PR_REPO-}" ]; then
  repo=$PR_REPO
else
  url=$(git remote get-url origin 2>/dev/null) || { echo "pr: no origin remote" >&2; exit 2; }
  repo=$(printf '%s\n' "$url" | sed -E 's#^(https://github\.com/|git@github\.com:)##; s#\.git$##')
  case "$repo" in */*) ;; *) echo "pr: origin is not a GitHub repository" >&2; exit 2 ;; esac
fi

refuse() { echo "pr: refused: $1"; exit 1; }

# ---- the branch ------------------------------------------------------------------------------------------------------
if [ -n "${PR_CUR+x}" ]; then cur=$PR_CUR; else cur=$(git branch --show-current 2>/dev/null); fi
[ -n "$cur" ] || refuse "this checkout is on a detached HEAD; switch to the PR's branch"
[ "$cur" != main ] || refuse "this checkout is on main; a PR comes from its own branch (git switch -c <type>/<slug> origin/main)"
if [ -n "${PR_DIRTY+x}" ]; then dirty=$PR_DIRTY; else dirty=$(git status --porcelain 2>/dev/null); fi
if [ -n "$dirty" ]; then
  echo "pr: refused: uncommitted or untracked changes would not be in the PR; commit them or set them aside:"
  printf '%s\n' "$dirty" | head -10 | sed 's/^/  /'
  exit 1
fi
if [ "$dry" = 0 ] && [ -z "${PR_AHEAD+x}" ]; then git fetch -q origin main 2>/dev/null; fi
if [ -n "${PR_AHEAD+x}" ]; then ahead=$PR_AHEAD; else ahead=$(git rev-list --count origin/main..HEAD 2>/dev/null || echo 0); fi
[ "$ahead" -gt 0 ] 2>/dev/null || refuse "$cur has no commits past origin/main"
if [ -n "${PR_FILES+x}" ]; then files=$PR_FILES
else files=$(git diff --name-only "$(git merge-base origin/main HEAD 2>/dev/null || echo HEAD)" HEAD 2>/dev/null); fi
printf '%s\n' "$files" | grep -q -E '^docs/progress/[^/]+\.md$' ||
  refuse "no progress note among the branch's files; add docs/progress/<slug>.md (its README has the shape)"

# ---- the title and body ----------------------------------------------------------------------------------------------
[ -f "$body" ] || refuse "no body file $body"
[ -s "$body" ] || refuse "the body file $body is empty"
home='(^|[^A-Za-z0-9._/-])(/home/|/Users/)|[A-Za-z]:[\\/]Users[\\/]'
if printf '%s\n' "$title" | grep -q -E "$home" || grep -q -E "$home" "$body"; then
  refuse "the title or body names an absolute home folder; the fork is public (CLAUDE.md rule 7)"
fi

# ---- the PR already open? --------------------------------------------------------------------------------------------
if [ -n "${PR_OPEN+x}" ]; then open=$PR_OPEN
else open=$(gh pr list --repo "$repo" --head "$cur" --state open --json url --jq '.[0].url // ""' 2>/dev/null); fi

if [ "$dry" = 1 ]; then
  echo "pr: $cur is ready ($ahead commits past origin/main)"
  echo "would run: tools/verify.sh (the push waits for it to pass)"
  echo "would run: git push -u origin $cur"
  if [ -n "$open" ]; then echo "would name the open PR: $open (none opened)"
  else echo "would run: gh pr create --repo $repo --base main --head $cur --title <title> --body-file $body"; fi
  [ "$land" = 0 ] || echo "would run: tools/land.sh <PR> --watch"
  exit 0
fi

tools/verify.sh || refuse "tools/verify.sh did not pass; nothing was pushed"
git push -q -u origin "$cur" || { echo "pr: the push failed" >&2; exit 1; }
if [ -n "$open" ]; then
  echo "pr: pushed $cur; its PR is already open: $open"
else
  open=$(gh pr create --repo "$repo" --base main --head "$cur" --title "$title" --body-file "$body") ||
    { echo "pr: pushed $cur, but gh pr create failed" >&2; exit 1; }
  echo "pr: opened $open"
fi
if [ "$land" = 1 ]; then
  n=${open##*/}
  case "$n" in ''|*[!0-9]*) echo "pr: cannot read the PR number from $open; land it with tools/land.sh <PR> --watch" >&2; exit 1 ;; esac
  exec tools/land.sh "$n" --watch
fi
