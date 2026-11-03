# Delivery: N-06 earthing criteria document links

**Branch:** `feature/electrical-n06-earthing`

**Code checkpoint:** `3c9e49a9352755fe6ac264591467a4252a971e13`

**Row state:** partial, unchecked before and after. The register and generated coverage files were not changed.

## What changed

Added a typed list of user-entered design criteria document records to the electrical worksheet. Each record stores a document id, title, revision, page or source reference, user-reported review status, reviewer reference and review date. Earthing conductor minimums, electrode limits and test-point expected criteria can link to a document id. The draft check reports missing, duplicate, dangling, unreviewed and incomplete review metadata using sentences that name the affected record and next action. The result lists document identities, source references, reported review metadata and the criteria links.

The check does not read the document, confirm its contents or reviewer identity, judge an actual measurement, select a conductor or design lightning protection. It does not establish a wiring-standard, safety or compliance result. Review details are entered by the user. N-06 remains partial and unchecked.

## Evidence

- Tests-first H0 expected-red focused run is retained at `proof/growth/2026-10-30-electrical-n06-design-criteria/h0/criteria-links-red.log`.
- The focused post-change suite passed 102/102; full source suite passed 5,496, skipped 1 and failed 0; planning tests passed 34/34.
- Green and expected-red headless browser flows passed at 1280x800 and 834x1112 with real form events. Green checks: 9/9. Expected-red checks: 7/7. All 16 captures were read. MVA screenshots show the same page with phone 390x844 and tablet 820x1180 frames on desktop; all views fit without horizontal overflow.
- During MVA, the iframe used a test-only namespaced workspace lock and a read-only localStorage guard. This allowed the same-origin page to render beside desktop while preserving look-only review. The complete localStorage snapshot was unchanged. The test records all blocked writes.
- `npx tsc --noEmit`: exit 0, log `proof/growth/2026-10-30-electrical-n06-design-criteria/h1/tsc-noEmit.log`.
- Proof expiry: 50/50 ticked rows current, 0 expired; see the H1 register log. No ticked row expired.

The synthetic expected test-point value is 0.4 ohm and was checked only for exact preservation as entered. No actual test result or standard value is represented.

Proof package: `proof/growth/2026-10-30-electrical-n06-design-criteria/README.md`.

No package was installed. No production, native or hardware claim is made.
