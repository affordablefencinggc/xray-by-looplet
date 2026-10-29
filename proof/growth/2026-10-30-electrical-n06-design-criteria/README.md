# N-06: earthing criteria document links

**Delivery state:** partial, unchecked. The register was not edited.

## Change

Electrical earthing records can now refer to a user-entered design criteria document with an id, title, revision, source reference, reported review status, reviewer reference and review date. Conductor minimums, electrode limits and test-point expected criteria can link to that document. The check reports missing, duplicate, dangling, unreviewed or incomplete document references against the relevant circuit, electrode or test point. The result names the supplied document identity and its user-reported review details.

The link records make supplied criteria traceable within the worksheet. X-Ray does not read or validate the linked document, confirm reviewer identity or decide whether a review is qualified.

## Tests and proof

- Tests first: the H0 focused test run failed on the new criteria-link behavior before the implementation. The post-change focused suite passed 102/102. The full source suite passed 5,496 tests, skipped 1 and failed 0; planning tests passed 34/34. Logs are in `h0/`.
- `npx tsc --noEmit` exited 0 on the proof tip. Its log is `h1/tsc-noEmit.log`.
- Headless Chromium exercised real form events at 1280x800 and 834x1112. Green passed 9/9 checks; expected-red confirmed the two unreviewed-link issues in 7/7 checks. All 16 captures were opened and inspected.
- The multi-view-audit overlay was used on the 1280x800 desktop with the same page in the 390x844 phone frame and the 820x1180 tablet frame. Both green and expected-red states were inspected. The direct tablet run was 834x1112. None of these views had horizontal overflow.
- To render the second same-origin view without triggering X-Ray's single-window lock, the test harness scopes a distinct workspace Web Lock name to the MVA iframe. It also blocks and records all localStorage writes from that iframe. No MVA inputs are touched, and the full localStorage snapshot stays byte-for-byte unchanged. The recorded attempted writes and frame dimensions are in the two `results.json` files.
- The synthetic expected test-point value is 0.4 ohm. It is carried through as user-entered test data and is not a measured result or a standard value. No independent calculation is claimed.
- The harness records zero browser errors, failed HTTP responses or unexpected request failures. It separately records best-effort pricing-research GETs cancelled during navigation or frame teardown.

## Gates

- `node scripts/proof-expiry.mjs`: 18 verified rows current, 0 expired; 40 partial proofs remain partial (2 fresh, 38 stale).
- `node scripts/proof-expiry.mjs --register`: 50/50 ticked rows current, 0 expired. No ticked row expired.

## Limits

The worksheet stores user-reported design-document metadata and checks links; it does not confirm the document contents or review. It does not judge measured earthing results, select conductors, provide lightning-protection design, check a wiring standard or establish safety or compliance. N-06 therefore remains partial and unchecked.
