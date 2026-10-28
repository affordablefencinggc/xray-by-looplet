# J-09 Change events and approvals: assessment evidence (2026-10-28, worker w-quality)

Branch `feature/pricing-j09-change-events` in `C:\repos\xray-engine-w-quality`, STACKED on `feature/pricing-e14-groups` (same test file). Test commit `7bd42ab02`; no product code changed. No register edit; Jev review pending.

## The row

"Change events and approvals. Proposed variation cannot enter approved totals prematurely." State: gap, with the note "No programme, contract or commercial administration module exists". The row was moved to the post-v1 backlog on 2026-09-24, and category J is outside the launch scope of 22 October.

## What exists and was tested

The E-14 cost control (`src/studio/pricing/costControl.ts`, with the schema rules in `priceBooks.ts`) is a change-event and approval record against a sealed quote. A variation is a proposal event. It enters the approved total only through a later decision event naming who decided and on what source, and every event cites the quote's content hash. Two new tests, 15/15 (`gates/unit-costControl.log`), check:
1. A proposed variation stays out of the approved total. A rejected one never enters. An approved one enters, with the decider named.
2. A stored record cannot smuggle an approval in. When the library is read, the app refuses: a decision with no proposal, a decision stored before its proposal, a second decision, and a decision citing another quote's hash. The proper order is accepted.

Break-on-purpose (`gates/mutations.json`): 5 mutations, each turning a J-09 test red. Two are in `costControl.ts` (counting proposed or rejected variations). Three are in `priceBooks.ts`: the decision-order, decided-once and hash rules. Those were edited locally only and restored with git checkout; this branch does not change `priceBooks.ts`.

No new browser run. The visible behaviour (proposed and rejected shown, not counted) is the E-14 browser evidence, `proof/growth/2026-10-22-e14-cost-control` and the Chrome QA rerun of 2026-10-28, which both saw it at both sizes.

## Limits (why it is not more than partial)

- It is a single-quote cost record, not a contract administration module. There are no change-event types beyond variation and cost, no approval levels or authority limits, and no programme (time) effect.
- The decider is a typed name, not an authenticated identity (no accounts).

## Proposed register wording (the chief decides)

J-09 from **gap** to **partial**: "Variations against a sealed quote are change events with approvals. A proposal never enters the approved total until a named, sourced decision. A rejected variation never enters. A stored record with a decision missing its proposal, placed before it, repeated, or citing another quote's hash is refused when read (tests in `src/studio/pricing/costControl.test.ts`, test commit `7bd42ab02`, 5 break-on-purpose mutations red; visible behaviour in the E-14 browser evidence). Remaining: no contract administration module (change-event types, approval authority, programme effect), and the decider is a typed name." Proof: `proof/growth/2026-10-28-pricing-j09-change-events/README.md`. Because the row is in the post-v1 backlog and outside launch scope, the chief may prefer to leave it as gap and only note the evidence.
