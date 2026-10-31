# D-07 current-code re-proof

D-07 harness copied unchanged and passed at tree
6e0e80e59a6df5ef1da1c8dca5604f1c576c8629: desktop 1280x800 and tablet
834x1112. It reports 12 checks, 10 captures and zero browser errors.
All captures were opened and read.

Short metadata fills the linked title block. Long name and address values
shorten with an ellipsis, stay clear of the sheet number and paper edge,
and retain their full values; A3 and A1 PDFs are read back with pdf.js.
Restoring short values and reloading preserves the project metadata.
See browser/d07-title-blocks.json and tests-d07-wave37.log. The script
uses real mouse and keyboard input. Its temporary browser profiles were
removed after the run.

Pin: Code commit 6e0e80e59a6df5ef1da1c8dca5604f1c576c8629.
Code: src/studio/architect/titleBlock.ts;
src/studio/architect/ArchitectSheets.tsx;
src/studio/architect/ArchitectInspector.tsx;
src/studio/architect/titleBlock.test.ts.
Re-proof: proof/growth/2026-10-30-exchange-i08-reprove-D-07/README.md.

Proposed register wording: keep D-07 verified for the built-in A3/A1
title block's fitted fields, PDF readback and persisted metadata. No
editable template library or production/native claim.
