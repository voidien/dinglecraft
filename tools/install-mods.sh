#!/usr/bin/env bash
# The Claude Code mods this repository's workflow leans on (solo, handoff, decisions, jobs): are they on this machine,
# recent enough, and loaded? The owner's solo mod runs `tools/install-mods.sh --check` before an unattended stretch and
# refuses to start one while it exits 1. The mods are user-level and this repository carries none, so this script only
# checks, with or without --check: tools/claude/mods_check.mjs has the list and the rules.
exec node "$(cd "$(dirname "$0")" && pwd)/claude/mods_check.mjs" "$@"
