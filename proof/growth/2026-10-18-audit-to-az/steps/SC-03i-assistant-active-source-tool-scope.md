# SC-03i — Assistant active-source tool scope

**Status:** verified bounded sub-slice; parent SC-03 and AF-02 remain open

**Checkpoint:** `assistant-active-source-tool-scope`

## Requirement

An assistant task must not silently switch to a newly selected drawing, revision, or sheet when it reads the live source or operates on a source-backed Model view. Independent references and static catalogue scenes remain usable.

## Change

Assistant source-scope integrity now applies to active-source reads and live source/model operations as well as project edits. It covers source geometry and room preparation, source sheets, takeoff evidence, the selected source file, the designed source-building scene, source-building captures/renders, and operations on the currently mounted Magic Pencil/model view. A `read_assistant_file` listing or explicit read of a different project attachment remains outside the active-drawing gate; static catalogue scenes and architect-only captures/renders are not treated as the uploaded drawing.

The immutable task scope is checked before the permission prompt, after permission, after the durable `tool-intent` journal write and before handler execution. The active scope is checked again after an asynchronous source-bound tool returns. If it changed in flight, the tool result is withheld and the runtime records an uncertain outcome instead of writing a successful result receipt. Source readiness and project binding are required whenever an active source identity is present. A source-free task cannot adopt a drawing uploaded later. An explicit page argument may read another page of the same active PDF while the UI-selected document/sheet scope remains unchanged.

## Source files

- `src/studio/assistant/workPacket.ts`
- `src/studio/assistant/workPacketRuntime.ts`
- `src/studio/assistant/workPacket.test.ts`

## Verification

- Focused work-packet tests: **34 passed, 0 failed, 0 skipped**.
- Full `npm run test:src`: **2,460 passed, 0 failed, 0 skipped** across seven batches; exit 0. The raw transcript was excluded after its privacy scan found an unrelated customer name; only aggregate counts were retained.
- `npm run typecheck`: exit 0.
- Changed-file ESLint: exit 0.
- `npm run build:dev`: exit 0. The build log also records non-blocking Three.js dynamic-import and chunk-size warnings in unrelated files.
- `git diff --check`: exit 0.

Evidence is in `proof/growth/2026-10-19-assistant-active-source-tool-gate/evidence/`.

## Limits

Coverage uses synthetic snapshots and controlled deferred promises. No customer file, plan geometry, live provider request, browser journey, engineering/compliance decision, production build, native build, or deployment was used. Static catalogue and non-active project attachments remain independently readable. No A–Z checkbox changed; AF-02 and parent SC-03 remain open.

## Review and commit

The exact staged source and proof snapshot is submitted for fresh Jev review before this local checkpoint is committed. The review receipt is retained in the local review store and linked from the delivery. No push or merge is claimed.
