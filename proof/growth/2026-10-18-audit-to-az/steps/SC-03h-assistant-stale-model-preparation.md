# SC-03h — Assistant stale model-preparation scope

**Status:** verified bounded sub-slice; parent SC-03 and AF-02 remain open

**Checkpoint:** `assistant-preparation-source-scope`

## Change

The work packet's captured project, active drawing, source bytes/hash, readiness and selected sheet must still match the live project before assistant preparation can use the packet. The runtime now repeats that check after stored-attachment listing and after saving the complete model checkpoint. A change blocks the packet, records which preparation boundary detected it, and records `modelRequestSent: false`.

There was one final handoff gap: even after the last asynchronous preparation check, the caller could yield before starting the provider request. The assistant caller now dispatches through a synchronous source-scope guard. If the project, drawing, source bytes or sheet changed in that gap, it journals the blocked state and never calls the provider. The immutable scope is never rebased to the new selection.

An unchanged active drawing and a source-free illustrative task still prepare and dispatch. Existing source-bound edit and render guards remain in place.

## Source files

- `src/studio/assistant/workPacket.ts`
- `src/studio/assistant/workPacketRuntime.ts`
- `src/studio/assistant/useAssistantChat.ts`
- `src/studio/assistant/workPacket.test.ts`

## Executed checks

- Focused work-packet suite: **29 passed, 0 failed, 0 skipped**.
- Full `npm run test:src`: **2,455 passed, 0 failed, 0 skipped** across seven source test batches.
- `npm run typecheck`: exit 0.
- `npm run build:dev`: exit 0.
- `git diff --check`: exit 0.

Logs and exit codes are in `proof/growth/2026-10-19-assistant-stale-model-preparation/evidence/`.

## Limits

The regressions use synthetic project snapshots, fake providers and controlled deferred promises. They exercise project switch, active-document switch, same-ID source-byte replacement, and sheet switch after attachment listing, after checkpoint writing, and at provider dispatch. No customer document, live provider request or browser journey was used. This does not prove engineering adequacy, code compliance, production deployment or native build. No A–Z checkbox changed; AF-02 and parent SC-03 remain open.

## Review and commit

Jev reviewed and approved the exact staged source and proof snapshot before commit. The local receipt is `C:/Users/danie/.codex/reviews/xray-assistant-preparation-source-scope-precommit.receipt.json` (request SHA-256 `7b9a5ca336b10727777566865597c8c5e1b56ad2fe9d882ea523e6e4442133c1`); all five checks approved: accuracy, requirement coverage, actionability, claims matching evidence, and commit scope.

The checkpoint was committed locally as `19dba48915285ab5fd968fdffb58b3a04d27d57b` (`assistant-preparation-source-scope`). No push or merge is claimed.
