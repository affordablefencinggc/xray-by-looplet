# D-15 current-code re-proof

D-15 harness copied unchanged and passed at tree
6e0e80e59a6df5ef1da1c8dca5604f1c576c8629: desktop 1280x800 and tablet
834x1112. It reports 12 checks, 14 captures and zero browser errors.
All captures were opened and read. The stored issue records stayed
byte-identical. Rev A versus Rev B shows one wall added, one removed and
one modified. The independent total wall run changes from 38.00 m to
42.00 m, a hand-checked +4.00 m. Overlay alignment changes only the
preview. The same comparison returns after reload. See
browser/d15-revision-delta.json and tests-d15-wave37.log.

Pin: Code commit 6e0e80e59a6df5ef1da1c8dca5604f1c576c8629.
Code: src/studio/architect/revisionDelta.ts;
src/studio/architect/annotationDelta.ts;
src/studio/architect/revisionDeltaIssues.test.ts;
src/studio/architect/ArchitectSheets.tsx;
src/studio/architect/RevisionOverlay.tsx;
src/studio/architect/revisionClouding.ts.
Re-proof: proof/growth/2026-10-30-exchange-i08-reprove-D-15/README.md.

Proposed register wording: keep D-15 verified for the tested geometry,
quantity delta, overlay and reload behavior. The overlay is not a raster
or scanned-sheet pixel difference; quantities are design values. No
production/native or professional sign-off claim.
