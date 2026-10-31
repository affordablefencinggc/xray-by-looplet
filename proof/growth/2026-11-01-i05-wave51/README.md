# I-05 LandXML and civil exchange on the wave 51 integration tree, 2026-11-01

Delivered by the chief after codex-1 stopped (its checkpoint 332bcb9f9 held the proof without a README). Row I-05 stays gap-to-partial in the register wording the chief applies at the merge; Jev review is pending and its earlier receipt (accuracy revise, no rationale) is quoted as received, not as approval.

## What the code does

Straight horizontal alignments and TIN surfaces are imported from and exported to LandXML 1.2 (module landXmlExchange.ts, panel in ArchitectCadExchange.tsx, optional civil collections in model.ts). Import converts declared linear units to millimetres, shows a review dialog with the counts and the omitted vertical profile, keeps authored design objects when a civil file is imported, and keeps civil data across a second import and a reload. Cancel changes nothing.

## Proof on this tree

- Unit suite src/studio/architect/landXmlExchange.test.ts (the chief registers it in scripts/src-test-files.json).
- Journey landxml-proof.mjs at desktop 1280x800 and tablet 834x1112: desktop-1280x800: 15 of 15; tablet-834x1112: 18 of 18 checks passed. Expected-red run (browser/expected-red.json) caught the injected defect at both sizes (review-import-counts).
- Retention supplement retention.mjs (cancel, authored-and-civil retention, second import, reload): desktop-1280x800: 13 of 13; tablet-834x1112: 12 of 12 steps passed.
- Multi-view audit: limited by the read-only session lock in the device frame (browser/landxml-mva.json says LIMITED_BY_READ_ONLY_SESSION_LOCK); no phone capture is claimed.
- The five rows the merge expires (C-05 C-06 C-10 R-02 X-07) were re-run with unchanged harnesses: proof/growth/2026-11-01-i05-wave51-reprove-<row>/README.md.
- Captures opened by the chief: desktop 02-authored-and-civil-retained.png, tablet 01-first-cancel.png, tablet 04-after-second-import-reload.png (0 stored after cancel; 1 alignment and 1 TIN after the first import with the design kept; 2 and 2 after the second import and reload).

## Limits

LandXML 1.2 straight alignments and TIN only: no curved alignments, vertical profiles are omitted and said so; no civil-engineering design check, no survey accuracy claim; one synthetic file; headless Chromium at two sizes; no phone.

Code: src/studio/architect/landXmlExchange.ts, src/studio/architect/ArchitectCadExchange.tsx, src/studio/architect/model.ts, src/studio/architect/landXmlExchange.test.ts. Tested tree: 5a2f2a77c845b689c116421a2abaa57574d35110.
