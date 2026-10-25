# N-01 register-edge correction review

Reviewed: 2026-10-26
Branch: feature/electrical-n01-register-edges
Reviewed code tip: 53f10c61eda7ed338c01b1c332756dc4576b0aa2
Requirement: N-01, circuit identity remains consistent across drawings and schedules.

## Findings

1. A blank circuit-list row is the supported way to add registry fields for an id already in schedule records. Refusing that adoption leaves the circuit unlisted and forces record deletion and re-entry. A saved duplicate circuit-list id is a narrower recovery case: when the selected row's own load and way records carry a schedule-only id on the same board, it may adopt that id without changing those records. General merges remain refused.
2. Voltage-run validation filters blank rows before numbering errors. With visible Run 1 blank and visible Run 2 incomplete, the error incorrectly names Run 1.
3. SVG clip paths hide parts of shortened text, including the ellipsis and ordinary ids. Truncation must fit before the clip is applied; keep a short id whole when it fits and retain the complete source text in the SVG title.
4. A refused rename after calculation leaves the prior result on screen without saying so. A later Calculate click is swallowed while the refusal remains, with no reason near the button.
5. Re-casing the selected circuit id must be handled explicitly. The conservative correction is to allow a case-only change for the same row and update its locally owned linked ids, while leaving imported mentions as source facts.

## Required behavior

- Refuse a listed-circuit rename onto an id already used by another owned record before any record changes.
- Allow a blank row to adopt an id already present in schedules, typed mentions or other owned records; change only the circuit-list row and calculated state.
- Allow recovery of an ambiguous duplicate registry row only when the target id is absent from the registry and all found target references are scoped to that row's board; leave the references unchanged. Do not permit a general merge.
- Keep case-insensitive duplicate-target checks and the existing visible refusal for a new row duplicating a registry id.
- Number voltage-run errors by their visible array position, including blank rows before them.
- Shorten SVG labels conservatively before clipping. Preserve a fitting circuit-id suffix, render the ellipsis, and keep full titles.
- Show the exact previous-result notice on refusal when a prior calculation remains visible. A subsequent Calculate click must show "Not calculated: <reason>" near the button and focus or scroll to that status.
- Permit a case-only re-case of the selected registry id and update locally owned records to the chosen casing; imported CSV mentions remain unchanged.
- Keep N-01 partial and unchecked. This work does not add source-plan extraction, standards, qualified review, or compliance claims.

## Proof plan

Use focused tests for adoption across owned record types, the same-board saved-duplicate recovery, case-only re-casing and sparse voltage-run numbering. Use a headless Playwright harness with a baseline --expect-red run and a corrected green run at desktop 1280x800 and tablet 834x1112. Exercise blank-row adoption, the saved duplicate recovery, refusal status after Enter and a second Calculate click, case-only re-casing, measured SVG label widths, visible ellipses and complete fitting ids. Capture and inspect the required viewports, and record zero browser errors and failed app resources.
