# predictions.md - stage 2, Q-05 Information requirement checking

Wave 0 review of stage 2, committed before the first run. No run has happened yet (this
clone has no node_modules until Daniel approves npm ci; OPENCODE-COMMS Part 2 has no
INSTALL-APPROVALS entry naming oc-a). A miss against any prediction below stays in the
record and is explained in this package's README.

## Stage plan (handover row 2; census-2026-11-10/rows/Q-05.md)

- Kind: proof only; no source change. Short re-run on the tip in this NEW package.
- Rests on Daniel's answers to questions 8 and 16 (ROAD-TO-375, Update 2026-11-10):
  "the built-in checklists are enough, stated as the app's own". One answer settles
  both. The README of the run must therefore state plainly that the four rule sets are
  X-Ray's own built-in sets, not a published standard (the handover names this in the
  row's Watch out).
- What the run is: copy unchanged (sha256 recorded) from
  proof/growth/2026-11-05-q05-rerun/browser/ the harnesses
  q05-information-requirements.mjs (run with --base=), model-check.mjs,
  q05-independent-requirements.mjs and q05-breaks.mjs, plus the libraries they import
  (2026-10-27-assistant-boundaries/browser/lib.mjs and
  2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs), then run them at 1280x800
  and 834x1112 on a dev server on the tip. The reason a re-run is required at all: the
  row's pin 7e1d0872b predates the change to one listed file, modelCheck.ts, at
  363355ca7 (2026-11-09, the Q-04 wall-solids hook-in).

## Wave 0 reading of the tip (source commit bcc4fc12c4d8732ba795169affd65caa6e1decb9)

- src/studio/architect/informationRequirements.ts: contract xray.information-requirements/v1;
  four built-in rule sets (design-handover, cost-estimate, alteration-record,
  structural-mass); line 20 constant SOURCE = "X-Ray built-in rule set (not a published
  standard)"; missing() is presence-only (undefined, null, or blank after trim); the
  selection is stored per project under xray:information-requirements:v1:<projectId>
  and readSelection fails closed (anything unreadable, foreign or of an unknown rule
  set reads as no selection, never throws). Void layers are excluded (a wall-layer
  element is a layer with kind !== "void").
- src/studio/architect/modelCheck.ts lines 3, 16-17, 81-87: the hook-in is present on
  the tip - wallSolidOverlap(a, b) adds a finding with code overlapping-wall-solids for
  near-parallel walls not on one line whose solids overlap (wallFootprintOverlap). This
  is the changed pinned file the re-run exists for.
- src/studio/architect/informationRequirements.test.ts is unchanged since the 2026-11-05
  package (6 tests; the census names four of the thirteen breaks only the browser
  journey catches: choose-first, selection-stored-wrong, panel-says-pass,
  panel-hides-findings).

## Predictions for the green run (desktop 1280x800 and tablet 834x1112)

- P1 q05-information-requirements.mjs (with --base=): PASS with 18 checks per size,
  exactly the rule-set selection, fail-one and fix-one journey the row's register text
  describes.
- P2 model-check.mjs: PASS with 24 checks per size; the geometry check stays quiet
  about the sound demonstration design: "No problems found in 5 walls and 2 rooms".
  Prediction: design F gains NO overlapping-wall-solids finding from the new hook-in.
- P3 q05-independent-requirements.mjs: PASS with 248 checks at each pair of sizes as
  the 2026-11-05 package printed (124 per size), including all four built-in rule sets
  chosen by UI and read back from storage, design F failing Design handover v1 (3 in 3),
  Cost estimate v1 (10 in 6), Alteration record v1 (7 in 7), Structural mass v1 (4 in 4),
  the seven single defects, Phase B (typing drawing revision C removes exactly that
  finding), Phase C (complete design passes all four), and Phase H.
- P4 Phase H (400 parallel walls): still completes without a timeout. Prediction from
  reading: the extra wallSolidOverlap pair scan runs once per stored-design change, not
  per poll (ModelCheckPanel guards on the stored text), and the 100 mm third walls at
  300 mm centres have disjoint footprints, so the count stays 248 and the read stays
  within the harness timing. If the read slows measurably I record the number as an
  observation against Q-04, not as a Q-05 failure, and if a check reds by wording or
  timing drift alone I keep the original red and make a derived copy with only that
  line changed, diff kept, as the brief requires.
- P5 0 uncaught browser errors at both sizes; status of the Q-04 wall-solids regression
  journey (proof/growth/2026-11-09-fix-wall-footprint-overlap, run unchanged as shared-
  panel regression): PASS at both sizes.

## Predicted red runs (q05-breaks.mjs, 13 breaks, no committed source edit, restore byte for byte)

All 13 breaks red at both sizes against exactly the checks the 2026-11-05 package
predicted: missing-never, blank-string-present, null-present, undefined-present,
first-finding-only, void-layers-checked, choose-first, selection-read-null,
selection-write-noop, selection-stored-wrong, eval-ignores-rule-set, panel-says-pass,
panel-hides-findings. I predict the app is wrong nowhere in the path these breaks
test; only the served mutant fails, only at its named check.

## Gate predictions (run only after npm ci is approved in this clone)

- npx tsc --noEmit: exit 0; node scripts/run-src-tests.mjs: pass counts as at the
  chief's merge, 0 fail (no source change, no new suite: new suites to register NONE);
  npm run build: exit 0; both proof-expiry runs: 0 expired on the committed tree (the
  stage edits only files inside this new package folder).

## Known observations carried into the run README (not defects against the sentence)

1. An empty design passes all three checked sets with "all 0 required properties are
   present in 0 elements" wording (ROAD line 106, already recorded as a wording defect
   the owner has not asked to fix). Carried as an observation, not argued away.
2. At 834 px the Readiness card button overlaps the ENTITY DECISIONS label (cosmetic,
   pre-existing, named in the row text and the old README). Carried.
3. The categories cover the authored architectural design only; missing is presence
   only; the selection is a browser preference and is not in the backup. Limits stay
   in the proposed row wording.
