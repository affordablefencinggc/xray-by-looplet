# C-06 current-code proof

Code commit: 71508fdd1
Code: src/studio/architect/ArchitectWorkspace.tsx

The unchanged layer and isolation harnesses passed their green walks at desktop 1280x800 and tablet 834x1112. Their expected-red runs returned PASS after detecting the configured breaks at both sizes. The deliberately broken lock cases include timed-out browser interactions; the inherited harness classifies those as caught expected-red cases. No claim is made that those mutations are current-code failures. All 42 screenshots were reviewed.

Artifacts: `browser/layers.mjs`, `browser/isolate.mjs`, `browser/editor-lib.mjs`, four result JSON files, and `runs/` plus `runs-red/`.

Pin: Code commit 71508fdd1; Code: src/studio/architect/ArchitectWorkspace.tsx; Proof: proof/growth/2026-10-30-codex1-i04-expiry-reproof-C-06/README.md
