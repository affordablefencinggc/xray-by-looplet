# SC-03l — exact-source revision work inventory

**Status:** verified bounded slice; parent SC-03 and AF-06 remain open

**Checkpoint:** `source-revision-evidence-inventory`

## Requirement

Make the source drawing register show the project records explicitly linked to each registered issue, while preserving the issue's original document ID and SHA-256. The inventory is read-only and cannot change the selected current issue, geometry, or quantities.

## Change

- Added a per-issue **Source-linked work** panel to the drawing register.
- Counts exact-source calibration candidates, measured runs, gates, annotations, assigned measurements, model-part links, overlap reviews, and supporting-document references.
- Uses only the selected project's registered drawing ID, document ID, and exact source SHA-256. A mismatched saved workspace withholds its workspace counts. Legacy, unbound, wrong-hash, or other-project records are never inferred into an issue.
- Current and superseded issues keep their existing stored evidence references; changing the current issue does not move or recalculate work.
- Labels the panel as a saved-link inventory and states that it does not compare drawing geometry or recalculate quantities.

## Verification

- Focused source-revision inventory tests: **5 passed, 0 failed**.
- Full source suite: **2,501 passed, 0 failed, 0 skipped** across seven batches.
- Typecheck, changed-file ESLint, `npm run build:dev`, and `git diff --check`: exit 0.
- Local preview route returned HTTP 200. An interactive visual browser check was not available in this run; no visual acceptance claim is made.
- Executed logs are in [`evidence/`](evidence/).

## Limits

This is a count of saved identity links, not a visual drawing overlay, geometric delta, quantity delta, or proof that a linked model part is physically correct. Tests use synthetic source files and project records; no customer drawing, live provider, professional review, production/native build, or deployment was used. No A–Z requirement was checked off. D-09 and T-10 remain the already verified revision-lineage and current-source navigation items; T-09 quantity-change comparison remains open. Parent SC-03 and AF-06 remain open.
