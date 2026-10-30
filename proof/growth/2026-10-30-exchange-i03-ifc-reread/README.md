# I-03 current IFC export re-read

This is a proof-only recheck of the IFC export at integration code pin
`b614b730c6094de2b12fa9868b89c87b63eecc19`. The browser harness recorded an
empty `sourceChanges` field. No application source or test manifest was changed
for this recheck.

## What was exercised

`browser/i03-ifc-exports.mjs` loaded the synthetic “Courtyard studio /
demonstration” design at desktop 1280×800, tablet 834×1112, and phone 390×844.
It exported the IFC through the visible control with a real pointer click on
desktop and phone, and with keyboard focus plus Enter on tablet. Each download
was parsed independently by the existing `web-ifc` reader in
`verify/read-ifc.mjs`.

All three parses reported IFC4; one project, site, building, and storey; five
walls, two doors, one window, one slab, and one roof; 14 unique IFC GlobalIds;
the five expected wall tags; and the storey name `Ground`. The declared units
were millimetres for length, square metres for area, and cubic metres for
volume. The download was 42,089 bytes in each run. The exact per-run output,
including file hashes, element IDs, UI status, and capture hashes, is in
`browser/i03-export.json`.

The UI reported that this export does not carry two room tags, four dimensions,
four grid lines, the hinge side and swing of two doors, or one drawing sheet.
The browser run had no console or page errors. The expected-red run deliberately
expected six walls; the independent reader found five and the assertion was
caught as intended (`EXPECTED_RED_CAUGHT`). See
`browser/i03-expected-red.json` and its log.

## Viewport and capture review

The desktop run used a pointer event. Tablet used Enter on the focused Export
IFC button. Phone used a pointer event. The multi-view-audit desktop captures
showed both the draggable phone and tablet frames with the current project in
read-only mode. No takeover or other write action was used. The direct tablet
and phone runs exercised the export separately. All ten final captures plus
the MVA diagnostic capture were opened and visually read; the index and
per-view notes are in `capture-review.md`.

## Gates

| Gate | Result |
| --- | --- |
| Focused I-03 reader/browser checks | 6/6 green checks across the three viewport runs |
| Expected-red negative control | Caught the deliberate `5 !== 6` wall-count assertion |
| Source tests | 5,519 total: 5,518 passed, 1 skipped, 0 failed (533 files in 14 batches) |
| TypeScript (`tsc --noEmit`) | Exit 0 |
| Production build | Exit 0; database migration skipped because `DATABASE_URL` is unset |
| Planning/governance tests | 70 passed, 0 failed |

Full gate output is retained in `gates/`.

## Boundary

This recheck confirms the tested synthetic export and its IFC structure. It
does not validate import, round-trip editing, a desktop CAD application's
interpretation, real project data, or production/native/hardware behavior.
I-03 therefore remains partial and unchecked; this package is evidence for the
current-code recheck only and does not change the register.
