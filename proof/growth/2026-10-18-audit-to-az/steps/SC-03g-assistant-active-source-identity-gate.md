# SC-03g — Assistant active-source identity gate

**Status:** verified bounded sub-slice; parent SC-03 and AF-02 remain open
**Checkpoint:** `assistant-active-source-identity-gate` (Codex-selected under Daniel's updated naming rule)

## Change

Assistant work packets now capture the active drawing's project, document ID, SHA-256, selected sheet, loading state and identity readiness at intake. The scope is captured before awaiting saved-task recovery and is immutable when the packet's working snapshot refreshes. Before model preparation, the runtime refuses to continue if the drawing or sheet has changed; assistant edit tools repeat the check and refuse while the source is loading, mismatched or represented by a legacy packet without a source-bound scope.

Active-plan reads, source geometry reads and room preparation require the ready PDF bytes to match the active document and project. Each asynchronous read verifies that the same project, drawing, hash and readiness still apply before returning. Listing assistant attachments remains available while a drawing loads; it does not claim to read that drawing. Source-building render requests bind the captured image to the current drawing and sheet and discard a result if that scope changes during capture or provider work. Source-free illustrative drafting remains available when the project still has no selected drawing.

## Source files

- `src/studio/assistant/workPacket.ts` and `workPacket.test.ts`
- `src/studio/assistant/workPacketRuntime.ts`
- `src/studio/assistant/appTools.ts` and `appTools.test.ts`
- `src/studio/assistant/renderTool.ts` and `renderTool.test.ts`

## Executed checks

- Focused work-packet, assistant-tool and render-tool tests: **52 passed, 0 failed, 0 skipped**.
- Full `npm run test:src`: **2,440 passed, 0 failed, 0 skipped** across seven batches.
- `npm run typecheck`: exit 0.
- ESLint on the seven changed source/test files: exit 0.
- `npm run build:dev`: exit 0; Vite/Nitro build completed.
- `git diff --check`: exit 0.

Logs and exit codes are in `proof/growth/2026-10-19-assistant-source-identity-gate/`.

## Limits

The regressions use synthetic snapshots and in-memory/fake render transport; no customer plan or derived customer geometry was read. This does not prove a live provider request or browser journey, professional review, engineering adequacy, code compliance, deployment or native build. The production `npm run build` was not run because that script also invokes database migration; the non-migrating `build:dev` completed. No A–Z checkbox changed; AF-02 and parent SC-03 remain open.

## Review and commit

This proof package is submitted for Jev review before the scoped local commit. The review request and receipt are saved alongside these logs; the named checkpoint is committed only if the exact package is approved. No push or merge is claimed.
