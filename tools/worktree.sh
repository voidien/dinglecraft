#!/usr/bin/env bash
# A second checkout for a second session, with its own branch and its own port pair, so two sessions on one machine never
# share a working tree, a Chrome or a game server (CLAUDE.md sections 1 and 7).
#
#   tools/worktree.sh add <name> [--from <ref>] [--port <p>]
#                         a new worktree in $DC_WORKTREES/<name> (default: <repo>-wt/<name> beside this checkout) on a new
#                         branch <name> from --from (default origin/main after a fetch, else main), with its own port pair
#   tools/worktree.sh ports [--port <p>]
#                         this checkout's pair, "CHROME_PORT SERVER_PORT" (server = Chrome + 100), handed out on first ask
#                         (--port claims a given one); in a script: read -r P S < <(tools/worktree.sh ports)
#   tools/worktree.sh list
#                         every checkout of this repo with its pair
#   tools/worktree.sh remove <name>
#                         git worktree remove (refused while it has changes), then frees its pair; the branch is kept
#
# Pairs come from $DC_PORT_RANGE (default 9300-9399) and skip a port another checkout holds and a pair something listens
# on now. They are recorded in git's common folder, which every worktree shares, as "<port> <path>" lines in dc-ports. A new
# worktree gets copies of the gitignored local files (CLAUDE.local.md, tools/private_terms.local.txt), with its ports added
# to its CLAUDE.local.md so its session reads them at the start. Changes no tracked file; never pushes.
set -u

die() { echo "worktree: $*" >&2; exit 2; }
top=$(git rev-parse --show-toplevel 2>/dev/null) || die "not inside a git checkout"
common=$(cd "$top" && cd "$(git rev-parse --git-common-dir)" && pwd) || die "no git common folder"
REG="$common/dc-ports"
LOCK="$common/dc-ports.lock"
range=${DC_PORT_RANGE:-9300-9399}
lo=${range%-*} hi=${range#*-}
case "$lo$hi" in *[!0-9]*|'') die "DC_PORT_RANGE must look like 9300-9399, not $range" ;; esac
[ "$lo" -le "$hi" ] || die "DC_PORT_RANGE runs backwards: $range"

lock() {
  local n=0
  until mkdir "$LOCK" 2>/dev/null; do
    n=$((n + 1)); [ $n -gt 50 ] && die "the port record is locked ($LOCK); remove that folder if no other worktree.sh runs"
    sleep 0.1
  done
}
unlock() { rmdir "$LOCK" 2>/dev/null; }

# drop the lines whose checkout no longer exists, so a folder deleted by hand frees its pair
prune() {
  [ -f "$REG" ] || return 0
  local port path
  while read -r port path; do
    [ -n "$port" ] && [ -d "$path" ] && printf '%s %s\n' "$port" "$path"
  done < "$REG" > "$REG.tmp"
  mv "$REG.tmp" "$REG"
}
held_by() { [ -f "$REG" ] && awk -v p="$1" '$1 == p { $1 = ""; sub(/^ /, ""); print; exit }' "$REG"; }
port_of() { [ -f "$REG" ] && awk -v d="$1" '{ p = $1; $1 = ""; sub(/^ /, ""); if ($0 == d) { print p; exit } }' "$REG"; }
listening() { # exit 0 when something listens on 127.0.0.1:$1
  node -e 'const s=require("net").createServer();s.once("error",()=>process.exit(0));s.listen(+process.argv[1],"127.0.0.1",()=>s.close(()=>process.exit(1)));' "$1"
}
free_pair() { ! listening "$1" && ! listening "$(($1 + 100))"; }

# the pair for the checkout at $1 (an absolute path); $2 is a port to claim, or empty
assign() {
  local dir=$1 want=$2 have p who
  lock; prune
  have=$(port_of "$dir")
  if [ -n "$want" ]; then
    case "$want" in *[!0-9]*) unlock; die "--port takes a number, not $want" ;; esac
    who=$(held_by "$want")
    if [ -n "$who" ] && [ "$who" != "$dir" ]; then unlock; die "port $want is held by $who"; fi
    if [ "$have" != "$want" ]; then
      if [ -f "$REG" ]; then
        awk -v d="$dir" '{ l = $0; $1 = ""; sub(/^ /, ""); if ($0 != d) print l }' "$REG" > "$REG.tmp"; mv "$REG.tmp" "$REG"
      fi
      printf '%s %s\n' "$want" "$dir" >> "$REG"
    fi
    unlock; echo "$want"; return 0
  fi
  if [ -n "$have" ]; then unlock; echo "$have"; return 0; fi
  for ((p = lo; p <= hi; p++)); do
    [ -n "$(held_by "$p")" ] && continue
    free_pair "$p" || continue
    printf '%s %s\n' "$p" "$dir" >> "$REG"
    unlock; echo "$p"; return 0
  done
  unlock; die "no free port pair in $range"
}

wt_dir() { echo "${DC_WORKTREES:-$(dirname "$top")/$(basename "$top")-wt}"; }

cmd=${1:-}; [ $# -gt 0 ] && shift
case "$cmd" in
  ports)
    want=""
    while [ $# -gt 0 ]; do case "$1" in --port) want=${2:-}; shift 2 ;; *) die "ports: unknown argument $1" ;; esac; done
    p=$(assign "$top" "$want") || exit 2
    echo "$p $((p + 100))"
    ;;
  list)
    lock; prune; unlock
    git -C "$top" worktree list --porcelain | sed -n 's/^worktree //p' | while IFS= read -r d; do
      p=$(port_of "$d"); b=$(git -C "$d" branch --show-current 2>/dev/null)
      if [ -n "$p" ]; then echo "$p $((p + 100))  ${b:-(detached)}  $d"; else echo "-    -     ${b:-(detached)}  $d"; fi
    done
    ;;
  add)
    name=${1:-}; [ -n "$name" ] || die "add needs a name (it is also the branch's name)"; shift
    from="" want=""
    while [ $# -gt 0 ]; do
      case "$1" in --from) from=${2:-}; shift 2 ;; --port) want=${2:-}; shift 2 ;; *) die "add: unknown argument $1" ;; esac
    done
    git check-ref-format --branch "$name" >/dev/null 2>&1 || die "$name is not a valid branch name"
    git -C "$top" show-ref --verify --quiet "refs/heads/$name" && die "branch $name already exists"
    base_dir=$(wt_dir)
    dir="$base_dir/$name"
    [ -e "$dir" ] && die "$dir already exists"
    if [ -z "$from" ]; then
      if git -C "$top" remote get-url origin >/dev/null 2>&1; then
        git -C "$top" fetch -q origin || die "git fetch origin failed"
        from=origin/main
      else
        from=main
      fi
    fi
    git -C "$top" rev-parse --verify --quiet "$from^{commit}" >/dev/null || die "no such ref: $from"
    mkdir -p "$base_dir" || die "cannot create $base_dir"
    git -C "$top" worktree add -q --no-track -b "$name" "$dir" "$from" || die "git worktree add failed"
    dir=$(cd "$dir" && pwd)
    if ! p=$(assign "$dir" "$want"); then
      git -C "$top" worktree remove "$dir"; git -C "$top" branch -q -D "$name"; exit 2
    fi
    for f in CLAUDE.local.md tools/private_terms.local.txt; do
      if [ -f "$top/$f" ]; then mkdir -p "$(dirname "$dir/$f")" && cp "$top/$f" "$dir/$f"; fi
    done
    {
      [ -f "$dir/CLAUDE.local.md" ] && echo
      echo "## This worktree (written by tools/worktree.sh)"
      echo
      echo "- This checkout is the worktree **$name** (branch \`$name\`, from \`$from\`). Its port pair: Chrome on **$p**, the"
      echo "  game server on **$((p + 100))**; they replace any pair named above. \`tools/worktree.sh ports\` prints them."
    } >> "$dir/CLAUDE.local.md"
    echo "worktree: $dir"
    echo "branch:   $name (from $from)"
    echo "ports:    Chrome $p, server $((p + 100))"
    ;;
  remove)
    name=${1:-}; [ -n "$name" ] || die "remove needs a name"
    dir=$(git -C "$top" worktree list --porcelain | awk -v n="$name" '/^worktree /{ d = substr($0, 10) } /^branch /{ if ($2 == "refs/heads/" n) print d }')
    [ -n "$dir" ] || die "no worktree on a branch named $name"
    [ "$dir" = "$(cd "$common/.." && pwd)" ] && die "$dir is the main checkout"
    git -C "$top" worktree remove "$dir" || die "git worktree remove refused (changes in $dir?); its pair is still held"
    lock; prune; unlock
    echo "removed $dir (branch $name kept)"
    ;;
  -h|--help) sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//' ;;
  *) sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2 ;;
esac
