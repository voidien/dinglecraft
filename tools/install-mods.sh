#!/usr/bin/env bash
# The Claude Code mods this repository's workflow leans on (solo, handoff, decisions, jobs): are they on this machine,
# recent enough, and loaded? The owner's solo mod runs `tools/install-mods.sh --check` before an unattended stretch and
# refuses to start one while it exits 1. Without --check it also installs the mods this repository keeps itself
# (tools/claude-mods/, today dinglecraft-guard) into ~/.claude/mods when they are missing or older there; the owner's
# other mods come from their mod pack. tools/claude/mods_check.mjs has the lists and the rules.
exec node "$(cd "$(dirname "$0")" && pwd)/claude/mods_check.mjs" "$@"
