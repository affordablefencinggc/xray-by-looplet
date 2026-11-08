# U-13 Onboarding and sample isolation: the older harnesses re-run (one drift), then a second journey over what the 2026-11-07 journey did not walk (wk-b12, 2026-11-08)

Requirement: **U-13 Onboarding and sample isolation** - "Sample work cannot be mistaken for the user's source project."

Branch `feature/proof-u11-u13-1108` in my own clone `C:\repos\xray-engine-w-reprove`, started from integration `fdddc307e` (wave 103, merged first, no rebase); the chief's later tips were merged before the final runs, no rebase (`213239c91`, then `38132d620` (wave 119), then `79c416509` (wave 123)). Those merges brought only the register, the coverage pages, `src/studio/architect/` (conversion report, parameters, transforms), `src/studio/industries/electrical/` (circuit rename, single-line diagram, result panel), `src/studio/industries/construction/` (inspection test plan, hold order) and their tests: none of them is a file my harnesses read, said here because the chief asked. The final green runs were made with `38132d620` merged; the last merge (`79c416509`) came after them. Proof only: no source file is changed or committed (every expected-red break is a one-line edit in place, restored byte for byte, never committed). The register is not edited; notes and proposed wording are at the end. Synthetic data only. Development server (port 8128) and headless Chromium 151 only, a fresh browser context per part: desktop 1280x800 and tablet 834x1112 with real clicks and real typing; 390x844 and 820x1180 as look-only. No production, native or hardware claim. Jev review is pending and nothing here is an approval.

## Result in one paragraph

The older harnesses were re-run unchanged: the Getting started card (isolation, dismiss) and the first-screen layout still pass; my own 2026-11-07 journey fails one check at both sizes because Move to bin now also writes the new record `xray:assistant-project-tabs:binned:v1` (the B-08 delivery of wave 100): drift, not a regression, and a derived copy with a one-line diff passes 40 of 40 with the same four gaps (g1, g1b, g2, g3). The second journey (`browser/u13-sample-journey.mjs`) covers four things the first did not, with the SHA-256 of every IndexedDB and localStorage record around each step: (A) the card's Hide choice, a per-browser choice, writes only its own key, survives a reload, is read by a second window, shows the card for a damaged value and says "hidden for this visit only" when the browser cannot save it; (B) kind 4 of the sample inventory, the labelled sample network in Estimate > Industry worksheets > HVAC, is labelled "SAMPLE" in its reference, "Sample - not project data" in its evidence and "Sample network | unverified | not eligible for a verified quote" in its result, opening it writes nothing, starting it writes one record of this project, typing a reference over it keeps the label, adding a sample run puts the sample evidence back even after the person declared it, a reload keeps it, and a new project beside it has no sample network and leaves the first project's draft untouched; (C) roofing Sample cuts and Manual cuts (which start with 12 sample cuts and say so) write nothing; (D) NEW GAP: Load demonstration over a saved design that holds a slab and a room tag but no wall and no line replaces the design WITHOUT asking (the question is asked only for a design with a wall or a line); Undo brings the person's design back in the same session. 24 checks per size pass (final green on the merged tip, source tree clean at `abe7906b7`), 1 GAP per size, 3 observations, 0 browser errors. The row's sentence is better demonstrated than before and is still not demonstrated for the bundled catalogue buildings (kind 3), for the second-tab race of the Hide choice beyond a read, or for the assistant's own Load tools.

## What the row's words demonstrate

| Words in the row | Demonstrated here | Not demonstrated here |
|---|---|---|
| "Sample work" | the four kinds the 2026-11-07 package listed: (1) the placeholder document and (2) the demonstration design were walked there and re-run here unchanged (derived copy); (4) the labelled HVAC network and the roofing sample cuts are walked here | (3) the three bundled catalogue buildings (real customer plans, not opened in public proof); the assistant's own Load tools |
| "cannot be mistaken for" | the HVAC sample says SAMPLE in three places and keeps saying it through typing, declaring and a reload; the roofing cuts say "Demonstration data" and "starts with 12 editable sample cuts" | the Drawings card still says "Nothing you see is an example" in a project that holds the demonstration (g1), Checks does not name it (g1b), a rename removes the marker (g2), the library lists it as "New project" (g3); the roofing "Manual input" note is the same words whether the 12 cuts are the sample or typed (observation) |
| "the user's source project" | opening a sample writes nothing; starting one writes one record keyed to the open project; a new project has none of it; the first project's records are untouched by the new one | Load demonstration over a design with only a slab (a gap: no question asked) |

## Unchanged harnesses first (copies `cmp` identical)

| Harness (copy in `browser/`) | Original package | Result |
|---|---|---|
| `u13-onboarding-sample-isolation.mjs` | `proof/growth/2026-10-22-u13-onboarding-sample-isolation` | PASS at both sizes (6 findings per size) |
| `u13-onboarding-dismiss.mjs` | `proof/growth/2026-10-22-u13-onboarding-dismiss` | PASS at both sizes (6 findings per size) |
| `first-screen.mjs` | `proof/growth/2026-10-29-ux-first-screen` | PASS, 4 checks per size (six steps above the fold, page keys, bottom row, assistant) |
| `u13-journey.mjs` (+ `storage-lib.mjs`) | `proof/growth/2026-11-07-u13-onboarding-sample` (mine, wave 91) | FAIL at both sizes, one check: `g1a-move-to-bin-touches-only-the-registry-and-the-assistant-tabs` (the diff is `added: xray:assistant-project-tabs:binned:v1`, `changed: xray:assistant-project-tabs:v1 and xray:projects:v1`); 39 of 40 pass. Result `browser/u13-journey.json` |
| the same, derived copy `proof/growth/2026-11-08-u13-onboarding-sample-2-derived/browser/u13-journey.mjs` (diff `DIFF-u13-journey-from-unchanged.txt`, one line) | | PASS, 40 of 40 per size, 4 gaps (g1b, g1, g2, g3), 0 browser errors; the delivery that wrote the new record is B-08 (wave 100, `projectBinTabs.ts`), which remembers the assistant's tab of a binned project so Restore puts it back |

Class: the one failure is drift from an intended change (an added record), said plainly: the derived copy is "not unchanged", and its only edit is the allowed key in the Move to bin check.

## The second journey (`browser/u13-sample-journey.mjs`, result `browser/u13-sample-journey.json`)

Storage is measured with the Z-09 and I-13 technique (`browser/storage-lib.mjs`, a verbatim copy of the library). Navigation memory is left out of the diffs: the last pane, the panel layouts, and `xray:industry-worksheet:v1` (which worksheet was looked at last; the first run flagged it as a write and I classified it as navigation memory, like the last pane). Statuses: check = must hold; GAP = recorded and never counted as a pass; observation = a recorded fact.

| Part | What is done | What is checked |
|---|---|---|
| A the Hide choice | a first visit; Hide this card; a reload; a second page in the same profile; Show getting started again; the stored value set to `true`; a context in which the browser refuses to save the key | a first visit shows the card and stores nothing; hiding adds exactly `xray:onboarding-dismissed` (value 1) and nothing else; the reload keeps it hidden and writes nothing; the second window reads the same stored 1; showing it again removes exactly that key; a damaged value shows the card and is left as found, nothing else written; a browser that cannot save says "The getting started card is hidden for this visit only: this browser could not save the choice." and writes nothing (8 checks) |
| B the labelled sample network (HVAC) | Estimate > Industry worksheets > HVAC duct material; Start with labelled sample network; type "Job 42 duct run" over the reference; declare the evidence; Add sample run; a reload; Project > New | opening the worksheet writes nothing; the empty project offers the labelled sample; after Start the reference reads "SAMPLE - replace with your drawing reference", the evidence "Sample - not project data" and the result (after Review network and schedules) "Sample network, unverified, not eligible for a verified quote (the app separates the parts with middle dots)"; exactly one record was added, `xray.industry-drafts.v1` for this project; typing a reference keeps all three labels; declaring the evidence changes the result to "Declared network"; Add sample run puts the evidence back to sample; a reload keeps reference and labels; a new project offers the sample again and the first project's draft is untouched (9 checks) |
| C roofing | Roofing areas; Sample cuts; Manual list | Sample cuts says "Demonstration data"; the Manual cuts box says "starts with 12 editable sample cuts"; switching between them writes nothing (3 checks) |
| D Load demonstration | a saved design that holds a slab and a room tag and no wall and no line (seeded into the project's stored design, said so), then Load demonstration, then Undo | the seeded design is shown as the person's own; the GAP and the Undo check below (3 checks, 1 gap) |

### Gap and observations (recorded, never counted as passes)

- GAP `d-load-demonstration-replaces-a-slab-only-design-without-asking`: no question is asked (a dialog count of 0); the stored design changes from "My own slab design" to "Courtyard studio / demonstration" and a history record is added. The workspace asks only when `p.walls.length || p.lines.length`. The header then says "Demonstration design loaded - not your PDF" (capture 05), which is a good label; Undo ("Undo: replace design") is enabled and brings the person's design back in the same session (check `d-undo-brings-the-slab-design-back-in-this-session` passes). Not tested: whether Undo still works after a reload.
- Observation `b-start-with-sample-records`: starting the sample adds exactly one localStorage record, `xray.industry-drafts.v1:<project>`.
- Observation `c-manual-cuts-source-note`: in Manual list the panel's note reads "Manual input | verify against drawings | Not issued" and the schedule above it shows "Net material estimate $1,308.82" for the 12 sample cuts (tablet capture `04-roofing-manual-cuts.png`): the figure is computed from the sample cuts and only the legend of the cut box says they are sample.
- Observation `d-undo-after-the-replacement`: Undo enabled; the stored name after Undo is "My own slab design".

## Expected-red runs

Each break is a one-line edit of the source file in place, run at both sizes, then restored byte for byte (the result JSON records restored: true; `git status --short -- src` was empty after each run). The predictions are in the `BREAKS` table of `browser/u13-sample-journey.mjs` and were committed before any red run (`7f2e108e7`). All four came out RED AS EXPECTED with exactly the predicted checks at both sizes; no prediction missed.

| Break (file) | Prediction | Result |
|---|---|---|
| `any-stored-value-hides-the-card`: any stored value, not only 1, hides the card (onboardingDismiss.ts) | `a-damaged-value-shows-the-card` | RED AS EXPECTED, exactly that check (the stored `true` hides the card) |
| `sample-network-says-declared`: the HVAC result line says Declared network for a sample (HvacCoordinationPanel.tsx) | `b-start-with-sample-labels-it-in-every-place`, `b-typing-a-reference-keeps-the-sample-label`, `b-reload-keeps-the-sample-label` | RED AS EXPECTED, exactly those three (result "Declared network, unverified, ..." with reference SAMPLE and evidence sample) |
| `added-run-keeps-the-evidence`: Add sample run no longer sets the evidence to sample (HvacCoordinationPanel.tsx) | `b-adding-a-run-marks-the-network-sample-again`, `b-reload-keeps-the-sample-label` (the second named before any run, from reading that the declared evidence then survives the reload) | RED AS EXPECTED, exactly those two (evidence stays declared) |
| `manual-cuts-not-labelled`: the Manual cuts legend loses "starts with 12 editable sample cuts" (CuttingListPanel.tsx) | `c-manual-cuts-start-with-12-sample-cuts-and-say-so` | RED AS EXPECTED, exactly that check |

The journey's two capture lines (HVAC and roofing) were edited after these red runs so the captures show the labels they claim to show (captures are not taken in red mode, and the first captures had shown the duct draft panel and the roof planes); the checks are unchanged. The part A to C checks were shown capable of failing; part D is a recorded gap and has no red.

## Look-only at 390x844 and 820x1180 (`browser/phone-look.mjs`, `browser/phone-look.json`)

Plain viewports, not the multi-view-audit device frame: that frame cannot host this app headless (the `$_TSR` error recorded in my notes), so this is said as what it is. Look-only, synthetic data, a fresh context per size, nothing asserted, 0 browser errors, no sideways scroll at either size.

- The Getting started card: the statement "This project starts empty. Nothing you see is an example: ..." and the first two steps are inside the window at 390x844; the "Hide this card" link is below the window (top 1,234 px of 844), so a phone user must scroll the whole card to find it; at 820x1180 the whole card including Hide is inside the window. After Hide, the one-line note is inside the window at both sizes. `runs/phone-390x844/06-card-first-visit.png` and `runs/tablet-820x1180/06-card-first-visit.png` opened.
- The labelled HVAC sample network: the reference "SAMPLE - replace with your drawing reference" and the evidence "Sample - not project data" are inside the window at both sizes (390x844: tops 589 and 669 px). `07-hvac-sample-network.png` opened at both sizes.

## Captures

Opened and read in this session, every one cited: desktop and tablet (834x1112) `01-card-first-visit`, `02-hide-not-saved`, `03-hvac-sample-network`, `04-roofing-manual-cuts`, `05-demonstration-over-slab-design` (10 captures), and the `06` and `07` pairs at 390x844 and 820x1180 listed above. What I saw: 01 the card with its six steps and Hide this card; 02 the note "The getting started card is hidden for this visit only: this browser could not save the choice." with Show getting started again; 03 the Network schedule with "SAMPLE - replace with your drawing reference" and "Sample - not project data" (the result line needs the Review button and is read by the journey, not shown); 04 (desktop) the Manual cuts box "starts with 12 editable sample cuts", (tablet) the Manual list with "Net material estimate $1,308.82"; 05 the Design screen after the replacement: "Design: Courtyard studio / demonstration", "Demonstration design loaded - not your PDF" and "Undo: replace design". (The unchanged older harnesses wrote their own captures into `runs/`; I did not open those.)

## What I relied on without opening

- The unchanged isolation, dismiss and first-screen harnesses' own captures, and the 40-check wave 91 journey's captures (their JSON and exit status only).
- The HVAC result line, which the journey reads by pressing "Review network and schedules" (it is not in the capture of the sample network).

## What I could not verify

- Kind 3 (the three bundled catalogue buildings): real customer plans, not opened in public proof.
- The second-tab race of the Hide choice beyond a read: the second window opens read-only and reads the same stored value; I did not look at whether the first window's card updates live when the second window shows it again.
- The assistant's own Load tools; the HVAC network's calculations; any export of the sample network.
- Anything on a real phone or native build, the multi-view-audit device frame (cannot host this app headless, said above), a screen reader.

## Register notes for the chief (not edited here)

- The 2026-11-07 package's U-13 clause names four gaps (g1, g1b, g2, g3); this package adds a fifth (`d-load-demonstration-replaces-a-slab-only-design-without-asking`) and re-shows the four unchanged on the tip.
- Proposed wording, U-13 stays partial: "Re-assessed 2026-11-08 (Jev review pending). Unchanged harnesses re-pass (isolation, dismiss, first-screen); the 2026-11-07 journey re-passes 40 of 40 after one allowed key (B-08's `assistant-project-tabs:binned:v1`). A second journey at 1280x800 and 834x1112 (24 checks per size, SHA-256 of every record around each step): the Hide choice writes only its key and survives a reload, a damaged value shows the card, a browser that cannot save says so; the labelled HVAC sample network says SAMPLE in its reference, evidence and result, opening it writes nothing, starting it writes one record of this project, a new project has none of it; roofing sample and manual cuts write nothing and say they are sample. Gaps: Load demonstration replaces a saved design that has a slab and a room tag but no wall or line without asking (Undo brings it back in the session); g1, g1b, g2, g3 unchanged. Remaining: the bundled catalogue buildings, the assistant's Load tools, a second-tab race."

## Source fix I would ask a GO for (not made)

1. The replace guard: `src/studio/architect/ArchitectWorkspace.tsx` asks only when `p.walls.length || p.lines.length`. Ticked rows that list the file in their last `Code:` list: C-03, C-04, C-05, C-06, C-07, C-09, C-14, I-10, R-03, T-07, T-12 (eleven; not ticked: C-12, Z-09, PH-01). The test I would write first: a unit test of a new pure module (a new file lists no ticked row) `designHoldsWork(project)` that is true for a design with any wall, opening, slab, roof, line, circle, arc, grid, room tag, dimension, polyline, spline, placed note or block instance; the hook-in in the workspace is one line and is what expires the eleven rows.

## Owner questions (numbered by the chief on relay; I decide none)

1. Should Load demonstration ask before replacing a saved design of any kind (a slab, a room tag, a dimension, a note), or is Undo in the session enough? (Today it asks only for a wall or a line.)
2. The roofing cuts panel says "Manual input | verify against drawings | Not issued" whether the 12 cuts are the editable sample cuts it starts with or the person's own; its legend says "starts with 12 editable sample cuts". Should the note say "sample" until the person has changed or added a cut?
3. The HVAC "Add sample run" button puts the whole network back to "Sample - not project data" even after the person declared the evidence (the button says "sample run"). Is that the intended reading?

## Expiry

`node scripts/proof-expiry.mjs --register` and `node scripts/proof-expiry.mjs` on the committed tip `78a8b38c6` (the integration tip `79c416509` merged in; `git diff --name-only 79c416509 HEAD` lists only my three proof folders, never a src file): both report "25 verified rows: 25 current, 0 expired, 0 unpinned. 33 partial rows with a pinned proof: 2 fresh, 31 stale"; `--register` also reports "75 ticked rows outside the pricing-rows package: 75 current, 0 expired". Full output: `proof/growth/2026-11-08-u11-units-preferences/logs/proof-expiry-register-after.log` and `proof-expiry-default-after.log`. Expiring rows: NONE.

Pin: Code commit `fdddc307e44bab8ec019219dc195118fd1c72e81`. Code: `src/studio/onboardingDismiss.ts`; `src/studio/GettingStarted.tsx`; `src/studio/industries/hvac/HvacCoordinationPanel.tsx`; `src/studio/industries/roofing/CuttingListPanel.tsx`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/projectBinTabs.ts`. Re-proof: proof/growth/2026-11-08-u13-onboarding-sample-2/README.md.
