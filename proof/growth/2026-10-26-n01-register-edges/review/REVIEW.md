# N-01 follow-up review: register collisions and diagram labels

Reviewed: 2026-10-26
Baseline branch: feature/electrical-n01-register-edges
Baseline commit: fe76d7cfc22e8141fd3e75c485dce94f6ec1d857
Requirement: N-01, Circuit identity is consistent across drawings and schedules.

## Row state

N-01 remains partial and unchecked. The current worksheet uses manually entered and CSV-imported structured records; it does not extract or reconcile identities from a source drawing or CAD file. No independent calculation or qualified electrical review is claimed. This review does not change the register or verified count.

## Findings from current code and baseline run

1. `electricalCircuitRenameError` compares the target id only with other circuit-list rows and uses case-sensitive equality. A target id present only in loads, way assignments, voltage runs, protection, earthing, test rows, containment routes, or a typed mention can therefore be accepted and merge records. A newly added registry row can collide with those records too. Imported CSV mentions are intentionally retained as source facts and are not locally renamed.
2. A rename refusal is rendered before the circuit list as a `role=status` note. It is not tied to the edited field and does not move into view when the user tabs or clicks away.
3. The diagram shortens labels by a fixed character count but does not clip them to the node rectangle. A long node label can still cross its box; the SVG title already retains the full description.
4. Electrical validation calls a visible field `Run 2` but reports errors using `Voltage drop run 2 ...`; use the label the person sees so a multi-row refusal points at the right input.

## Proposed scope

Add a case-insensitive guard against ids already present in locally owned records; refuse before changing linked records; show the plain refusal directly below the edited id with an alert role and bring it into view; clip diagram text to its node while retaining the full SVG title; and align voltage-drop error prefixes with the displayed run labels. Tests will cover collision refusal, unchanged records, case-only duplicates, inline interaction and diagram bounds. Existing requirements and non-claims remain in force.

## Baseline

`node scripts/run-src-tests.mjs`: 203 passed, 0 failed (log: `review/baseline-src-tests.log`).

Browser before-state will be exercised at 1280x800 and 834x1112 in the H1 proof package. No changed code has been written yet.