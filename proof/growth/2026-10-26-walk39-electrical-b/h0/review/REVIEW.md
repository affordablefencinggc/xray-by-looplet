# Walk 39 item B review - board feeds, roll-up and submain

Date: 2026-10-26
Branch: feature/electrical-walk39-b
Review base: c1d7cfb11993e9749ddd9cf4e49aae7c0b885cd7
Integration tip fetched: dd08d36ccd403213f19805cc6b3dad34e6e74ea6 (already an ancestor)
Rows in scope: N-01, N-02 and N-03. All stay partial and unchecked.

## Acceptance and current state

The inbox item asks for optional board supply relationships (supply or another listed board), a board-to-board single-line path, connected and demand roll-up, a typed and sourced diversity factor, a submain voltage drop added to the downstream circuit run, and a load-schedule-derived current starting value that remains editable. Old records must continue to open with the supply described as not stated. The handover and cable-sizing items are later queue items and are out of scope here.

N-02 remains partial in PROFESSIONAL-A-Z-CHECKLIST.md: circuit loads and phases are typed or imported; demand uses only supplied per-circuit diversity factors; no relationship between board schedules is modelled. The row does not claim that a checked calculation or diagram supplies the inputs.

N-03 remains partial in PROFESSIONAL-A-Z-CHECKLIST.md: the current run reproduces only the local typed mV/A/m x current x route length / 1000 calculation against its typed nominal voltage and limit. It does not select or size a cable or read a supplied cable table, and it has no upstream board drop. The acceptance sentence requires selected assumptions to reproduce a checked calculation, so a synthetic arithmetic case is evidence for the new propagation only; it does not complete N-03 or justify a verified tick.

## Source review

- electricalForm.ts uses strict board and voltage-run records. A board currently holds its id, way count, way-count source and phase-balance threshold. It has no feed parent, feed type, feed source, feeder factor, or submain-drop record. A voltage run contains a circuit id and the five individually sourced operands; it is not linked to a board hierarchy or the load schedule. Any additions must be optional/defaulted so older stored forms still parse, with an explicit not-stated state rather than an assumed supply.
- loadSchedule.ts sums each circuit once into its declared board and sums those board totals once into the all-boards total. Three-phase loads are evenly split across phases for this estimate. Demand is Unknown unless every load on that board has a sourced diversity factor. There is no parent/child traversal or roll-up contribution.
- singleLineDiagram.ts models source-reference, board, way, circuit and load nodes. The input has no board feed relation, so a second board is shown as a separate branch; it cannot draw supply to MB-1 to SB-2.
- voltageDrop.ts calculates one typed run as mV/A/m x current x route length / 1000 and divides by that run's nominal voltage. Current is entered manually; no load schedule, power-factor input, phase-based current calculation, or submain sum exists.
- The existing tests cover the current per-board and all-board sums, per-circuit diversity, phase totals, the single-line records, and typed voltage-drop arithmetic. They do not cover board feeds or accumulated submain drop.

## Executed baseline

Focused existing tests passed: 77 tests, 77 passed, 0 failed, 0 skipped. The command and compact result are in source-test-baseline.log.

The existing Walk 39 replay was run on the current A branch at desktop 1280x800 and tablet 834x1112. It showed the board rows have no feed controls, MB-1 totals 3.8 kW, SB-2 totals 13.2 kW, and the all-board total is 17.0 kW; MB-1 does not include SB-2. The separate branches are visible in the retained board, schedule, and diagram screenshots under h0/red/. The diagram has no board-to-board feed edge.

Harness limits are recorded conservatively. The shared-source voltage fields added in item A made the older replay's positional selectors stale, so its voltage-drop input and result steps are not a valid numeric baseline. Its final new-context step waited for a result without recalculating after restore; the screenshot shows the form and saved values, but this run does not prove a result survives a new context. The replay logged three generic 404 console messages at each viewport. A focused diagnostic identified a development-server 404 at /api/auth/get-session; its failed-request list was empty, and the source of the other two replay messages was not confirmed. This review does not assert production browser status. Do not treat the development response as a board-feed result.

## Review outcome and limits

No register row is checked by this review. N-01, N-02 and N-03 remain partial; the verified count remains 57 of 375. The new work must use synthetic inputs only, add old-shape coverage for optional schema fields, and label typed diversity and power factor as user-supplied. It must not claim cable suitability, a standard, safety, compliance, source-drawing reconciliation, or qualified electrical review. No code or register change is made in this review commit.
