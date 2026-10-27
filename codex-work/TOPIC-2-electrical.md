# Topic 2: electrical, end to end (N-01 to N-14)

Why: Daniel's launch scope is "residential. commercial. architecture. engineering, electrical". An electrician is going to test this product, and the electrician page
(`showcase/electrician/index.html`) already shows what exists. The electrical worksheet today is a set of typed lists with CSV import and cross checks. This topic makes it
behave like a tool an electrician would keep open: phases and balance, a real diagram, sized cables from the electrician's own table, coordinated protection, routed containment,
and a handover pack. The register is honest about what is missing; keep it that way.

## The rows (register acceptance text, and what the register says is missing)

| Row | Acceptance | State | Missing, in the register's words (summarised) |
|---|---|---|---|
| N-01 Single-line and circuit diagrams | Circuit identity is consistent across drawings and schedules | partial | the diagram is drafted from typed and CSV-imported records; no source-drawing or CAD extraction and reconciliation, alias model, or qualified review |
| N-02 Electrical load schedules | Diversity and connected demand reconcile checked inputs | partial | loads and diversity factors import from CSV but are not read from a checked calculation or a diagram; no diversity rule applied |
| N-03 Cable sizing and voltage drop | Selected assumptions reproduce a checked calculation | partial | no cable is selected or sized; the cable figure is typed; no table is encoded |
| N-04 Protection and fault coordination | Device curves and fault assumptions are version-bound | gap in the register, STALE | `protectionCheck.ts` exists (commit e028f180, 2026-10-22). Review it and re-state the row |
| N-05 Lighting layout and calculations | Fixture data and measured illuminance match reference cases | partial | lumen method on typed figures; no fixture library, no layout, no reference case |
| N-06 Earthing and lightning protection | Conductors and test points link to reviewed design criteria | partial | criteria are typed with a source reference; no test point model; no lightning protection |
| N-07 Panel and switchboard schedules | Ways, phases and equipment reconcile connected circuits | partial | phases are not modelled so balance is not checked; equipment on a way is not recorded |
| N-08 Cable tray and containment routes | Lengths, fill and clearances follow actual routing | partial | lengths and circuits per route import from CSV; routes are not drawn on a plan, so nothing follows actual routing |
| N-09 Controls, PLC and I/O schedules | Each tag maps consistently to device, terminal and channel | gap | nothing exists |
| N-10 Telecommunications and fibre | Ports, fibres, splices and loss budgets remain traceable | gap | nothing exists |
| N-11 Security, CCTV and access systems | Device coverage and restricted credentials stay separate | partial | A sourced typed schedule and fixed-header CSV import record supplied coverage notes; blank fields and duplicate ids are findings, and a separate boolean records only whether a restricted record exists elsewhere. No plan/image-derived coverage, camera-view or access-rule evaluation, security-effectiveness check, standards validation, installed-device review or qualified review. |
| N-12 Solar, batteries and EV charging | Equipment, demand and connection assumptions are explicit | partial | every figure typed; no libraries; no connection rule |
| N-13 Instrumentation and loop diagrams | Tag and loop changes propagate through affected documents | partial | bounded supplied tag, loop and typed document-line lists; rename preview propagates through app-owned records; drawing files, installed wiring and standards are not checked |
| N-14 Testing and electrical handover | Test results link to installed circuit and equipment revision | partial | results link to a circuit by exact text, not to an installed equipment revision |

## What exists (checked 2026-10-25; re-check in your review)

Module folder `src/studio/industries/electrical/`: `ElectricalDraftPanel.tsx`, `ElectricalDraftResult.tsx`, `CsvImportBox.tsx`, `LoadScheduleImportBox.tsx`, `TestResultImportBox.tsx`,
`circuitRegistry.ts`, `circuitBoardJoin.ts`, `boardSchedule.ts`, `boardImport.ts`, `loadSchedule.ts`, `loadScheduleImport.ts`, `mentionImport.ts`, `containmentRoute.ts`, `containmentImport.ts`,
`earthingCheck.ts`, `lightingCheck.ts`, `protectionCheck.ts`, `energySystemCheck.ts`, `voltageDrop.ts`, `testHandover.ts`, `testResultImport.ts`, `electricalForm.ts`, `electricalIssueText.ts`,
`csvTable.ts` (the shared bounded CSV reader), `electricalPolicy.ts` (the scope rule below), and a test file beside each. The host is `src/studio/industries/IndustryDraftHost.tsx`; sibling folders
`fire`, `hvac`, `plumbing`, `structural`, `construction` follow the same pattern. Earlier step records: `proof/growth/2026-10-24-n-rows-electrical/steps/N-*.md` and the `2026-10-22-n*` import packages.

Pattern to copy for every new engine: a strict zod schema where every number carries a `sourceReference`; a pure `*Check.ts` that returns findings in plain sentences with line numbers for
imports; an all-or-nothing CSV importer on `csvTable.ts` (named line errors, each value keeps its file and line as source); a form and result component; tests beside each file.

The scope rule that must stay in force (from `electricalPolicy.ts`): the label "Draft - not electrical engineering sign-off", and "checks compare supplied records only; they do not size
cables, select protection, or establish compliance with any wiring standard; a licensed electrical designer must review before issue". If you add arithmetic, the rule changes only to say
exactly what the arithmetic does, and it still never says a design is compliant, safe or permitted.

## The standards rule (important)

Do not type values from a standard or a manufacturer catalogue into the code (cable current ratings, derating factors, volt-drop mV/A/m figures, fault-level tables, device curves, luminaire data).
Instead the engine reads the electrician's own table (CSV, through `csvTable.ts`) whose header names its source and edition, and every result carries that source and edition. Tests use a clearly
labelled SYNTHETIC table (obviously fake numbers, header "SYNTHETIC TEST TABLE - not a standard"). A result is then "reproduces a calculation made with the table you supplied", which is
exactly what the acceptance text asks and exactly as far as it can honestly be claimed. A row whose acceptance names a checked calculation by a person stays partial until a person supplies one;
say so in the row's limits and in the electrician page.

## Waves (each wave = one branch, one delivery)

Wave 0, review (1 commit, no feature code). Review all 14 rows against the code and the register text. Re-state N-04 (and any other stale row) from `protectionCheck.ts` and its tests.
Record the review in `proof/growth/<date>-n-review/REVIEW.md` and fix the register text. Branch `feature/electrical-review`.

Wave 1, phases and boards (N-07, then N-02). Model phases on each circuit and each way; record the equipment on a way (device, rating, revision); check phase balance (largest imbalance as a
percentage of the heaviest phase, threshold typed by the user with a source); reconcile connected load per board per phase against `loadSchedule.ts`. Extend the CSV importers for the new columns
without breaking old files (an old file imports with phases marked "not stated", never guessed). Done when a browser journey imports a synthetic board, shows the phase table, and an unbalanced
case reports the exact way and phase in a sentence. Branch `feature/electrical-phases`.

Wave 2, the diagram (N-01). Generate a single-line diagram (SVG) from the circuit registry and the boards: source, boards, ways, circuits, loads, each node labelled with its circuit id.
Renaming a circuit in the registry changes the diagram and every schedule that names it (this is the acceptance text). Export the diagram as SVG and in the issue sheet PDF if the existing
issue path allows it. Done when a journey renames a circuit and the diagram, board schedule and load schedule all show the new id, and a stale mention in an imported CSV is reported. Branch `feature/electrical-diagram`.

Wave 3, cable sizing and volt drop (N-03, N-02 follow-up). Select the smallest cable in the supplied table that carries the design current under the typed installation factor and keeps volt drop
under the typed limit; show every figure, its source and edition, and the margin. Reuse `voltageDrop.ts`. Done when the synthetic table and a hand-computed expected answer (written in the test as plain
arithmetic) agree, a table with a missing column is refused with a named line error, and the browser shows the selection and its source. Row stays partial unless a person supplies a checked case.
Branch `feature/electrical-cable-sizing`.

Wave 4, protection, earthing, lighting (N-04, N-06, N-05). Version-bind device curves: a curve table has an id and a revision, a coordination result names the revision it used and goes stale
(is flagged) when the table changes. Earthing: add a test-point model (id, location text, linked conductor, expected value with source). Lighting: a fixture table supplied by the user, a
room-by-room lumen-method calculation that reads it, and the reference case is again a supplied one. Done per row as above. Branch `feature/electrical-protection`.

Wave 5, containment from a drawn route (N-08). Let the user draw a route on a plan sheet (or pick points through the existing plan tools), derive segment lengths from the sheet scale
(calibrated sheets only; an uncalibrated sheet is refused with the existing needs-scale wording), compute fill from the circuits assigned to the route using cable diameters from the
supplied table, and report clearance findings against typed clearances. Done when a journey draws a route on a synthetic calibrated plan and the lengths equal the drawn geometry within the stated tolerance. Branch `feature/electrical-containment`.

Wave 6, new schedule engines, same pattern as the existing ones (N-09, N-10, N-11, N-13, N-12). Each is a typed list plus CSV import plus cross checks, no more: N-09 each tag maps to exactly one
device, terminal and channel (duplicates and unmapped channels are findings); N-10 ports, fibres and splices with a loss budget computed from supplied per-splice and per-km figures; N-11 device
coverage kept apart from credentials (credentials are never stored in the file or the page, only a flag that a restricted record exists elsewhere); N-13 tags and loops, where renaming a tag lists
every document line that mentions it (and changes them in the typed lists that the app owns); N-12 equipment library from a user table, demand and connection assumptions listed explicitly. Each lands
partial at best until a person confirms the figures. Branches `feature/electrical-controls`, `-telecom`, `-security`, `-loops`, `-energy`.

Wave 7, handover (N-14). A result links to a circuit and to an installed equipment record with its revision; changing the equipment revision marks older results "tested against revision X"
rather than silently current. Export a handover pack (CSV and a PDF summary through the existing export path) listing circuits, equipment revisions and results with sources. Branch `feature/electrical-handover`.

Wave 8, the electrician page. For every wave that reaches a visible capability, add a section with real captures to `showcase/electrician/index.html` (claim it first; the page has its own test
suite, `171 tests` at the last count: run the page's tests as described in the file head, and keep the "what it cannot do yet" list honest and current). Branch `feature/electrical-page`.

## Browser proof that every wave needs

Desktop 1280x800 and tablet 834x1112, real pointer events, a synthetic project, a green run and an `--expect-red` run, every capture opened and looked at by you. Use the harness pattern in
`proof/growth/2026-10-25-trace-visibility/browser/trace-visibility.mjs`. Reload the page once in each journey to prove the data survives (the worksheets save per project).

## Exit checklist

- Every N row has a fresh review and an honest state; N-04's register text matches the code.
- Phases, diagram, sizing from a supplied table, version-bound protection curves, drawn containment and handover are each demonstrated in the browser at both sizes.
- No standard value is in the code; the synthetic table is labelled; the scope rule still stands in the UI.
- The electrician page lists what works, with captures, and what an electrician still has to supply or check.
- Rows that cannot honestly be verified stay partial with the boundary named (expect most N rows to).
