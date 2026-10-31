---
name: feedback-avoid-expiring-rows
description: "Touching a file that a ticked register row lists expires that row and the chief must re-run it; put new tests, CSS and helpers in new files, check with proof-expiry, and ask the chief to register a new test suite"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 6a8836eb-d065-4e60-a679-b68dca5b7e81
  modified: 2026-10-29T12:08:53.732Z
---

A ticked row in PROFESSIONAL-A-Z-CHECKLIST.md lists code and test files; if any of them changes after the row's pin, `node scripts/proof-expiry.mjs --register` marks the row expired and the chief (w-plan) has to re-run its proof. So where a change lands decides how many rows it costs.

**Why:** my first draft of C-08 (2026-10-29) appended 14 tests to `architect.test.ts`, a one-line helper to `precision.ts` and a style block to `architect.css`, which expired C-03, C-04, C-09 and R-02 for nothing. Moving them to `transforms.test.ts`, `displayNumbers.ts` and `transformPanel.css` left only D-07 (the inspector mount, unavoidable). The same applies to `quotePdf.ts` (E-13, E-03), `sheetExport.test.ts` (D-08), `issuedDrawingPdf.ts` (D-13).

**How to apply:** before picking a file, `grep '^- \[x\]' PROFESSIONAL-A-Z-CHECKLIST.md | grep -c <path>`; after the first commit run `node proof/growth/<package>/tests/newly-expired.mjs <integration tip>` (copy it from an earlier package) and list the rows in the delivery. Prefer a new module, a new `.css` imported by the component, and a new test suite. A new `*.test.ts` has to be listed in `scripts/src-test-files.json`, which is the chief's file: `run-src-tests` refuses an unlisted test file. So say "please register src/.../x.test.ts" in the delivery, and for my own gate run add the line to the manifest inside the gate script and put the manifest back with `git show HEAD:scripts/src-test-files.json > scripts/src-test-files.json` (never commit it). See [[project-w-editor-lane]], [[reference-reproving-expired-rows]].
