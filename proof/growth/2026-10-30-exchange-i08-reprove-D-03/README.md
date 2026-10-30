# D-03 current-code re-proof

Row remains verified. Re-run at tree 6e0e80e59a6df5ef1da1c8dca5604f1c576c8629,
after wave 37 changed ArchitectSheets.tsx. The copied D-03 harness is
browser/d03-add-duplicate.mjs, byte-identical to the newest D-03 harness
at proof/growth/2026-10-29-exchange-reprove-D-03/browser/.

The cold first navigation timed out before the page loaded. After Vite was
warm, the unchanged harness passed at desktop 1280x800 and tablet
834x1112: 8 checks, 10 captures, zero browser errors. All ten D-03
captures were opened and read. Add and Duplicate produced independent sheet
and viewport identities; editing the copy kept the original unchanged; the
three-sheet set and edit survived reload. See browser/d03-add-duplicate.json
and tests-d03-acceptance-wave37.log.

The PDF/IFC/DXF conversion-report artifacts also present in this package
are exploratory and are not used for this D-03 result. No source was
changed by this re-proof.

Pin: Code commit 6e0e80e59a6df5ef1da1c8dca5604f1c576c8629.
Code: src/studio/architect/authoredSheetSet.ts;
src/studio/architect/ArchitectSheets.tsx;
src/studio/architect/authoredSheetSet.test.ts.
Re-proof: proof/growth/2026-10-30-exchange-i08-reprove-D-03/README.md.

Proposed register wording: keep D-03 verified on the bounded add,
duplicate, independent identity and reload evidence above. No production,
native, customer-data or professional sign-off claim.
