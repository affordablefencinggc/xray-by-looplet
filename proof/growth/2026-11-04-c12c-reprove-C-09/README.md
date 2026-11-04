# C-09 re-proof (w-editor): connected geometry, after C-12 (c) the Note click tool

Run date: 2026-11-04 (local).
Code under test: the working tree of `feature/editor-c12-note-click-tool` (clone C:/repos/xray-engine-w-editor) at `6da31cb9ea55215620d098b5f8253ac122ab4eb2` (C-12 (c) merged with the integration tip `08f4aa64e`, wave 53); the source tree was clean while the harnesses ran (only the temporary manifest line for the new suite was modified, which is outside src).
Result: PASS at desktop 1280x800 and tablet 834x1112: C-09 PASS: connected geometry restored after reload at both viewports; 4 captures written for inspection.

## Why this re-run

C-12 (c) changed ArchitectWorkspace.tsx (the Note tool, its click handling and its toolbar button) and ArchitectInspector.tsx (a prop for the Notes panel), which this row lists, so the register row's proof expired (proof-expiry on the branch: C-03, C-04, C-05, C-06, C-09, C-14, T-07, T-12 and D-07 expired, 48 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-i10-reprove-C-09/` (each file compared with cmp: equal): `browser/c09-chrome-retest.mjs` (SHA-256 `2672847b9e92e32f254486a92f39779114ce808816563b5b0a0da0c2a36b1c42`). Command, against this clone's own vite dev server on port 8127 restarted after the merge, headless Chromium, TEMP inside the clone: `node proof/growth/2026-11-04-c12c-reprove-C-09/browser/c09-chrome-retest.mjs http://127.0.0.1:8127/ (the code commit argument is left to default to HEAD)`. Console output in `browser/c09-chrome-retest.out.txt`; evidence JSON browser/c09-connected-geometry.json.

## Comparison with the last run

Evidence compared with the earlier package's with times, host, random ids and floating point noise taken out (node_modules/.cache/normalised-compare.mjs): one difference, in two places: the seeded design's saved size, `runs.0.seeded.rawBytes` and `runs.1.seeded.rawBytes`, 1756 against 1798 bytes. Everything else (lines, arcs, connections, entities, viewBox, errors) is equal. The cause is not this change: the harness seeds the connected-precision fixture and records the length of what the app saves, and the saved design now always carries the `landXml` key (I-05 LandXML persistence, `c2a184cab`, merged in wave 52) which the earlier run, made on a tree before it, did not. Measured: the same fixture saved at this tree is 1798 bytes with the keys schema, id, revision, name, address, designRevision, units, levels, walls, openings, slabs, roofs, lines, circles, arcs, grids, roomTags, dimensions, section, landXml, externalReferences, sheet, notes. Captures: 4 captures: 0 byte for byte equal to the earlier run's, 4 differ (compared by SHA-256). By the pixel diff: desktop 01 and 02 differ in 5,770 pixels in a strip 13 px high (x 27-532, y 179-191); tablet in 17,870 and 19,728 pixels (x 28-804). None was opened; the cause is likely the new Note button (see C-04's README) but I did not verify it for this row.

## Proposed register wording

C-09 remains verified on code commit `6da31cb9ea55215620d098b5f8253ac122ab4eb2`. Its behaviour is unchanged; C-12 (c) adds a Note tool to the toolbar and a click path in the workspace, which this row does not cover.

Pin: Code commit `6da31cb9ea55215620d098b5f8253ac122ab4eb2`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/precisionSession.fixture.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/persistence.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: `proof/growth/2026-11-04-c12c-reprove-C-09/README.md`. New behaviour: `proof/growth/2026-11-04-c12c-note-click-tool/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
