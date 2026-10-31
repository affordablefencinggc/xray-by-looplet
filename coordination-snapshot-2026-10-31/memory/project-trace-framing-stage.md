---
name: project-trace-framing-stage
description: "Stage 2 of the automatic trace (2026-10-17/18): \"Frame the walls\" puts the tagged framing in the full 3D viewer; what exists, how verified, limits, and the branch/commit state"
metadata:
  node_type: memory
  type: project
  originSessionId: 76fb96ce-6661-4f28-bd37-fa686dee5971
  modified: 2026-10-17T19:25:44.871Z
---

Daniel's direction (2026-10-17/18): the automatic plan trace (walls + estimated roof, from the Python engine) is only stage 1 of "everything we've built"; he wants the rest of the pipeline in the app, starting with the tagged framing ("build the framing stage ... inferred only, no prices"). Sent as screenshots and one-line messages; "just a process of building confusion" was his reaction to layers of new modes and notes.

**Built, in the work copy** `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-scene-render-claude`, branch `claude/scene-render-3js-20261017`:
- Commits (all mine, checkpoint names Daniel gave): `0a9ef216` strip (`where-next-strip`), `42df142a` full viewer for the trace, Parts control, press-to-save HD, sheets list on every screen (`model-full-viewer`). An earlier handover that called these "a second session" was wrong: it is this same line of work, and the server on 8090 was Claude's own.
- Framing stage committed as `5ae17507` (checkpoint `trace-framing-stage`, 2026-10-18): `src/studio/traceFraming.ts`, `TraceFramingControl.tsx`, `useTraceFraming.ts`, `useAnchoredPanel.ts`, `tracePick.ts`, tests, `fixtures/wardoo-page12.*.json`, `scripts/trace-framing-check.mjs`, the discovery fix in `LiveWireframeViewer.tsx`, the engine-pick note, HD footer wording. Proof: `proof/growth/2026-10-17-trace-framing/README.md`. Pushed to the mirror on 2026-10-18 with Daniel's approval (`0de5ab47..5ae17507`, fast-forward, push carried checkpoint `trace-framing-stage`). Codex's branch is NOT fast-forwarded and nothing is merged to `main` (needs his explicit approval). Still uncommitted on purpose: the regenerated older proof folders (assistant-rail, components-pane, site-layout-editor, where-next-strip PNGs) and `2026-10-17-hd-download-check` (13 MB of pictures). Commit only when Daniel names a checkpoint; stage explicit paths.
- How it works: runs from traced wall boxes (joint tolerance 60 mm, centre 30 mm, end 120 mm) -> existing `/api/wall-framing` builder, one request per stud size (90 mm walls 90x45 @600, 70 mm walls 70x35 @450), tags renumbered to run on -> parts added to the scene as `frame-*` category boxes with the tag as id, walls ghosted, roof off. Wardoo: sheet 6 (engine's own pick) 17 runs / 8 openings / 293 parts; sheet 12 16 / 9 of 13 / 296.
- Found and fixed: React's double effect used up the "discovery done" mark, so the engine never picked the plan sheet itself in development (it traced the cover sheet, 422, dropped to 2D). Now it picks sheet 6 "Ground floor plan".

**Limits to keep saying:** inferred only; wall height 2.7 m and opening head 2.1 m are the trace's assumptions, openings are door-like (no window/door info); 4 of 13 openings on sheet 12 are not framed; corner/junction rule not hand-checked; needs the dev engine; no prices/quote; `LATEST-VERIFIED-BUILD.md` untouched. Not built from the plan (docs/encyclopedia/PLAN.md): rule sheet + equation registry (phase 0), fences in tagged style (2), slabs/roof/stairs/sheds/civil (3-6), tags on 2D drawings and DXF (7), rate book in Price sheets (8). Daniel also named a kit page (Construction Encyclopedia Kit artifact) as "what we've built"; offered one Encyclopedia button in the top bar, no answer yet.

**Remaining-work ledger (31 slices, SC-01..SC-31, written 2026-10-18):** `XRAY-REMAINING-LEDGER-20261018.md` at the root of the work copy, committed as `ea15667e` (checkpoint `remaining-ledger`) and pushed to the private GitHub repo only (mirror still at `5ae17507`). Start there to resume; it lists what needs Daniel's answer, what is blocked, and a suggested order.

**2026-10-18: Daniel went back to Codex.** Handover written (uncommitted) at `HANDOVER-CLAUDE-TO-CODEX-20261018.md` in the work copy root: where everything is, commits, proof, what is uncommitted on purpose, open ledger items, how to work with him. If resumed in Claude, check what Codex changed since `ea15667e` first. Daniel then pointed at `...\az-web-bundle-r2\xray-claude-standalone`: a standalone clone (own `.git`, full history, only remote `github`, same branch at `ea15667e`, own node_modules) made 04:41 that day, not by Claude; the handover copy there was rewritten to describe that folder. Treat the standalone folder as the place to work from now on.

Details of the earlier pieces: [[project-takeoff-from-tagged-build]], [[project-boundaries-next]], [[reference-construction-encyclopedia]], [[feedback-round-up-always]]. How to work with him: [[feedback-fewer-layers-clear-choices]].
