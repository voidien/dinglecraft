# Fork plan

The owner's answers to the Phase 2 interview of 2026-12-08, after the fork audit (`docs/FORK_AUDIT.md`; finding numbers
F1-F21 refer to it). This file holds decisions, not machine details: those live in a gitignored local file.

## Decisions (owner, 2026-12-08)

| Topic | Decision | What it changes |
|---|---|---|
| Port to C, C++ or Rust | **No. Stay in JS and fix in place.** The motives were performance and the JS constraints | The constraints are handled by the seam fixes below, ROADMAP step 2 (lint, hook registries, modules) and step 3 (lazy textures). Profiling is deferred. If it later shows CPU hot spots, those systems may move to Rust compiled to WebAssembly inside the single file |
| Add-ons | **Set aside.** Everything new is built into the game directly. If add-ons come back, they are build-time (`addons/<name>/` folders picked by a build profile) | F14-F18 are not built now. The small conflict fixes are built anyway (below) |
| Upstream | **Diverge freely** | The core, Dan's `CLAUDE.md` and the og_trace goldens may change when a change is deliberate (a re-bless states its reason). No PRs to Dan's repository, except performance fixes (owner, 2026-12-09: a clean port per fix, from a branch `upstream/perf-<slug>` off `upstream/main`, with nothing of the fork in it). `upstream` stays as a remote for reading his changes; merging them is optional and case by case |
| Version scheme | **One dev version, `6.10`** | `main` sits on 6.10. Feature PRs never bump. Only the orchestrator bumps, at a fork release. The shipped-bytes check still guards 6.9 and older. The first PR that changes the output moves 6.9 to 6.10 |
| Forgejo | **A private Forgejo mirror**, the owner's call. The audit flagged it as a grey area under `LICENSE` §2.1 (§9: a breach ends the licence) | The mirror's address goes only in the local machine file, never in a tracked file. GitHub stays the canonical home, where PRs, issues and CI live. Set up by the owner on 2026-12-09; `tools/land.sh` pushes `main` to the remote `mirror` after each landing (PRs 72 to 76) |
| Block ids | **Widen chunks to 16-bit now**, as an early game PR | About 20 `Uint8Array` sites, the mesher, the atlas and the texture-pack arrays; old saves still load (edits are JSON numbers); og_trace re-blessed with a reason. It gets the reviewer agent, and a save round-trip suite with worlds from 6.9 |
| Merge gate and CI | **GitHub Actions on every PR; a PR merges on green CI.** Agents run in local sessions | The owner enables Actions on the fork (GitHub keeps them off on a fork by default). Dan's `ci.yml` (one job per gate group, the brain self-test and the scan) is the gate. Locally, `test:quick` while iterating and a fast pre-push check; the heavy suites run on Actions, not on the owner's machines |
| Merging | **Automatic once CI is green** (owner, 2026-12-08), replacing "ask before merging until `tools/land.sh` exists" | Every PR merges with a merge commit as soon as every check passes, and its branch is deleted; a red check is fixed in the same PR. `tools/land.sh` will do the same steps |
| Agents on Actions | **No.** Claude runs only in local sessions | No API key or token as a repo secret |
| Machines | **This machine only** (owner, 2026-12-09): sessions run here; the heavy work stays on Actions | Phase 4 is planned for one machine |
| Coordination | **GitHub issues, labels and PR comments** on the fork | The backlog is issues; labels mark claimed, blocked and needs-owner; handoffs are PR comments. Nothing important lives only in one session. The fork is public, so no machine details go there |
| Unattended stretches | **Decide and log, Void Reclaimer style** | Tools, tests, debug aids, wording, hints, layout and invisible implementation details are decided alone, with a one-line reason and a row on the Running Decisions page (Keep / Undo it; an untouched row is kept; an undo is built next). Always questions: numbers and balance, gameplay rules, saved data, new names, story text and art. Ideas go under "Ideas for the owner" |
| Decisions page | **A new Running Decisions page for DINGLECRAFT** | Separate from Void Reclaimer's. Its link goes in `HANDOFF.md` |
| More than 3 open questions | **A decisions page** (checkbox options, recommended first, a notes box). 3 or fewer through AskUserQuestion | As in Void Reclaimer |
| Rules layout | **Rewrite `CLAUDE.md` as one merged set**, under 27,000 characters, with detail moved to `docs/` | Dan's privacy rules are kept word for word. Rules his tooling enforces are respected. His other conventions merge with ours as the audit's rules table recommends, adjusted by these answers |
| Release label | **`Void Fork 0.1`** for 6.10 (owner, 2026-12-08) | Later fork releases count up: 0.2, 0.3 |
| Commits | **Dan's prefixes** (`feat:`, `fix:`, `test:`, `build:`, `tools:`, `docs:`, `release:`), with a scope when useful | Plus `TZ=UTC0` and the noreply identity, as the hooks require |
| Patch-note voice | **Keep Dan's playful voice** in `PATCH_LOG` | Commits, docs and code stay plain |
| Conflict fixes | **Yes, early in Phase 3** | A tick list appended once to the `frame()` line, an export list spread once into `__vox`, and patch-note fragments folded into `PATCH_LOG` by the orchestrator at a release. No change to OG behaviour |
| Privacy scanner | **Fix it, in its own PR** | Move the user-in-a-path and host rules from `tests/repo/r_privacy.js` into `tools/scan_secrets.mjs` so the hooks run them, and correct the comment in `tools/lib/private_terms.cjs` (F4) |
| Browser checks by agents | **Software WebGL (SwiftShader)** | A local `CHROME` wrapper adds the flags. The owner looks at Hyperreal on the real GPU in a window when it matters (F2) |
| Claude Code guard | **Both** (owner, 2026-12-09): the in-repo hook gains the shell reader of the owner's other project, and a `dinglecraft-guard` mod, kept in this repository under `tools/claude-mods/`, adds stateful rules on the owner's machines | `tools/claude/guard.mjs` stays the floor every session and machine runs, tested in CI. The mod refuses a second heavy job and edits in a checkout on `main`, warns on edits to the orchestrator's hot spots, and has a `/guard off [minutes]` switch; `tools/install-mods.sh` installs it. It reuses the same reader |

## Waiting on the owner

- Fill `tools/private_terms.local.txt`: every machine name, the tailnet name, private folder names.

## Still open (small, for the next batch of questions)

- None: which machines run sessions was answered on 2026-12-09 (this machine only).

## How this changes Phase 3

Phase 3 is listed as PRs before any are built, and waits for the owner's go. These answers change the kickoff's list:

- **`tools/verify.sh` and `tools/verified.sh`** become a fast local pre-push check (the quick tier plus the gate groups
  the diff touches, when the owner wants them run locally), with a lock against a second run. **CI on Actions is the
  merge gate**, so `tools/land.sh` refuses a PR whose checks are not green (`gh pr checks`), merges it, deletes the
  branch and moves the primary checkout to `origin/main`.
- **CI model:** Dan's CI on PRs and on `main`, chosen above.
- **`new-addon` skill:** dropped while add-ons are set aside. A `new-feature` skill covers built-in features instead.
- **Early game PRs** after the workflow PRs: the conflict fixes, the scanner fix, then the 16-bit block ids.
