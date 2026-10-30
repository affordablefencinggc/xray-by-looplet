# X-07 current-tip re-proof

## Disposition

The branch's `src/studio/architect/architect.css` change caused the proof-expiry gate to flag X-07 because that row lists the shared stylesheet as code. This re-proof ran the existing browser harness unchanged against current code commit `618394d131c77f08f407de4282e641a8ba9e4096`. No X-07 implementation code was changed in this re-proof.

## Harness and result

The copied harness is byte-for-byte identical to the newest row harness at `proof/growth/2026-10-22-x07-layout-proposal-review/browser/x07-layout-changes.mjs` (SHA-256 `4530077172877d150bd265d52dbf4074c3a278b631228898bddd3313d47ae1f2`). Its copied `verify.mjs` is also unchanged (SHA-256 `196cba3d06574e25aa7185c4f6eb9203ebc0c6aad7c3bf89cbdc81d9b344f4c3`).

Command: `node proof/growth/2026-10-30-codex1-reprove-X-07/browser/x07-layout-changes.mjs --base=http://127.0.0.1:8136/`

The current-tip run passed 24/24 checks: 12/12 desktop at 1280x800 and 12/12 tablet at 834x1112. It produced four PNG captures and reported zero browser errors. `browser/x07-layout-changes.json` records source commit `618394d131c77f08f407de4282e641a8ba9e4096` with no source changes. The checks cover the proposal change sentence, red removed marks and green added marks, unchanged authored design while reviewing, discard, apply and undo.

The copied history verifier passed 11/11 checks against the original pinned proof blobs. That verifier establishes the original evidence package's integrity; the fresh browser run above is the current-tip re-proof.

## Capture review and limits

All four new captures were opened and read; see `capture-review.md`. The provider is a deterministic scripted fixture, not a live AI model. The overlay compares the selected level; the room shapes are shown but not counted in its sentence. Validation does not establish code compliance, structural safety, accessibility or egress. This proves the web development UI at desktop and tablet sizes only.

## Pin for the chief

Code commit `618394d131c77f08f407de4282e641a8ba9e4096`.

Code: `src/studio/architect/layoutDiff.ts`, `src/studio/architect/layoutDiff.test.ts`, `src/studio/architect/layoutDiff.css`, `src/studio/architect/ArchitectAi.tsx`, `src/studio/architect/architect.css`, `src/studio/architect/architectAiCompare.test.ts`, `src/studio/architect/layoutAi.ts`, `src/studio/architect/layoutTransport.ts`, `src/studio/assistant/proposalPreview.ts`, `src/studio/assistant/ProposalPreviewFigure.tsx`.

Re-proof: `proof/growth/2026-10-30-codex1-reprove-X-07/README.md`.

## Proposed register action

Keep X-07 verified and ticked. The chief can re-pin the row to code commit `618394d131c77f08f407de4282e641a8ba9e4096` and the current-tip evidence in this package.
