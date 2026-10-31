# D-13 re-proof (w-editor): issue sets, after C-12 (b) notes in issued drawings and paper height

Run date: 2026-11-01 (local).
Code under test: the working tree of `feature/editor-c12-issued-notes` (clone C:/repos/xray-engine-w-editor) at `0f0ccb81bc9e447b49e3b270e353e5f89d47b087` (C-12 (b) on the integration tip `c59305eb5`, wave 51); the source tree was clean while the harnesses ran.
Result: PASS at desktop 1280x800 and tablet 834x1112: D-13 acceptance passed at desktop-1280x800 and tablet-834x1112..

## Why this re-run

C-12 (b) changed issueHistory.ts (an issue now freezes the design's notes), which this row lists, so the register row's proof expired (proof-expiry on the branch: C-05, C-06, C-10, I-08, D-08, D-13 and D-15 expired, 50 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-d12cr-reprove-D-13/` (each file compared with cmp: equal): `browser/d13-issue-sets.mjs` (SHA-256 `9ebb8d9f2c9ea862421846b417d703376a1093dd7826d2030a0368fe9882c441`). Command, against this clone's own vite dev server on port 8127, headless Chromium: `node proof/growth/2026-11-01-c12b-reprove-D-13/browser/d13-issue-sets.mjs http://127.0.0.1:8127/`. Console output in `browser/d13-issue-sets.out.txt`; evidence JSON browser/d13-issue-sets.json.

## Comparison with the last run

Evidence compared with the earlier package's with the random PDF font tags and floating point noise below 1e-9 taken out (node_modules/.cache/normalised-compare.mjs): the PDF font subset tags are random six-letter prefixes and are taken out; the only difference left is the order of two font names in one list (LiberationSans and LiberationSans-Bold, the same two fonts). Captures: 18 captures: 18 byte for byte equal to the earlier run's, 0 differ (compared by SHA-256). I opened none of them for this re-run: the checks read the page and the files, and a capture that differs from the earlier run was not examined (the earlier package's README says which of its own captures were opened).

## Proposed register wording

D-13 remains verified on code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Its behaviour is unchanged; C-12 (b) adds notes to issued drawings and the paper height of a note on sheets, PDF and DXF, which this row does not cover.

Pin: Code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-11-01-c12b-reprove-D-13/README.md`. New behaviour: `proof/growth/2026-11-01-c12b-issued-notes/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
