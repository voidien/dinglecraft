## What changed (2026-12-10, docs-handoff-stretch-end)

- `HANDOFF.md` brought up to date for the end of the ship physics stretch: item 2, main's branch protection, is done
  (the owner's ruleset requires a PR and `ci done`, auto-merge is allowed, and `tools/land.sh` landed #133-#136
  under it); item 3 covers #95-#136 (the step hash, the doc-number checks, `tools/spike/bench32.mjs`, whose ranges
  give 0.3-3.1 ms a frame for 32 awake ships); the orchestrator proposal waits on the owner's design; "Waiting on the
  owner" says the stretch's rows were answered.
- The owner's answers on the Running Decisions page (2026-12-10), recorded here as the page's rule asks: Keep for
  `sp-flush-faces-111`, `sp-shock-112`, `sp-joints-113`, `sp-islands-114`, `sp-solve-order-119`,
  `sp-friction-cone-121`, `sp-wake-at-122`, `sp-reshape-124`, `sp-fast-shape-125`, `sp-split-126`,
  `sp-ridges-128` and `tools-pr-sh-132`; "Yes, build it" for `d1210-idea-step-hash` (#135),
  `d1210-idea-doc-numbers` (#134) and `d1210-idea-bench32` (#136). In chat the same day: a block placed aboard
  keeps the ship's speed, and ridge contacts on (at 8 iterations only if needed; 6 sufficed), both #133.

## Decisions pending (for the owner)

- None new.
