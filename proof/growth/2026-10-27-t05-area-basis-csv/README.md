# T-05: the evidence CSV states what each area's quantity is (plan area, sloped roof surface, or not established)

Row: T-05 Volumes, slopes and elevations ("3D quantity basis distinguishes projected from actual surface"). It stays PARTIAL; nothing here ticks it. Jev review is
pending and nothing here claims approval. Fixture: the synthetic sheet `Synthetic-T08-Room.pdf` (from the 2026-10-22 T-08 proof) with a scale bar. Headless
Chromium at desktop 1280x800 and tablet 834x1112, real pointer events. No production, native or hardware claim.

Branch `feature/editor-roof-basis-takeoff` (clone `C:\repos\xray-engine-w-editor`), based on e6fe47a5. Code commit 26e8c5d1. Gates and every number below are in
`tests/gates.txt`.

## Corrections (2026-10-28, independent review)

The review found things in this note, and in the code it describes, that were wrong. Each is named here with where it is resolved. The code fix is in `proof/growth/2026-10-28-t05-fixes/README.md`
(branch `feature/editor-t05-fixes`). The text below is left as it was written except where it says "corrected".

- **"`areaBasis` on every area measurement" was false** (finding 40). When the active drawing is a sample, or no single drawing is active, `listTakeoffMeasurements` returns early and builds its area rows
  with a helper that never set `areaBasis`, so their four CSV basis cells were blank and the row looked like a run's. The same unmeasurable state on an imported drawing read "not established". Fixed in code:
  those rows now say "not established" too, with a test over all three ways an area can be unmeasured and one over the CSV.
- **The short label "not established" was never tested** (finding 41): removing its branch left every unit test green (measured: 45 of 45 pass on the previous code with the branch removed,
  `proof/growth/2026-10-28-t05-fixes/tests/prior-code-check.json`), and the journey could not see it because it exports no area on an uncalibrated sheet, so a room on an uncalibrated sheet could have been
  exported as "roof surface not established (the plan area is not the quantity)". It is tested now and has a deliberate break.
- **The counts in the Evidence table below are those of 2026-10-27**: 45 tests, 13 deliberate breaks, the green journey at 26e8c5d1. After the review fixes the suite is 47 tests, the runner
  `tests/red-mutations.mjs` carries 16 breaks (the 13 and 3 new; the result is `proof/growth/2026-10-28-t05-fixes/tests/red-mutations.json`, this folder's `tests/red-mutations.json` is the original 13),
  and `browser/t05-area-basis.json` and the saved exports under `runs/` are from a re-run on the fixed code at f9c4ec8d7 (20 checks at each viewport, 0 browser errors). In that re-run the stored quantities
  and CSV columns are the same as before (25.066, 21.102 m2, no quantity for the unpitched roof); only the random entity ids and the times differ. The red journey JSON is from 2026-10-27 and was not re-run.
- **Capture 01 shows a sentence the note left out** (finding 9). The area editor says "Unknown slope permits a projected footprint only. The true roof surface remains unverified." for every roof plane,
  also one with pitch evidence, directly above "True roof surface 21.10 m2" (desktop) or "11.46 m2" (tablet). The sentence is older than this branch (`SourceAreaEditor.tsx` line 66, unchanged from e6fe47a5)
  but it is in the capture the proof relies on, and it contradicts the figure beside it. Captures 01 and 02 below are of that editor and still show the sentence. This work did not change it; it was
  changed afterwards (2026-10-29, code commit 64ea469da): the editor now says it only while a roof plane has no checked pitch (`proof/growth/2026-10-29-roof-sentence/README.md`, which also names the
  verified rows that change expired, T-03 and T-04).
- **"Captures 01 to 03 below show it" cited new-code captures as proof of old behaviour** (finding 42). The red run produced only 01 and 02 (the same git blobs as the green ones: the editor is unchanged)
  and stopped at check 9, before the Takeoff items step, so there is no red capture 03 and no red check of the "Assigned but not counted" part. That part holds by reading the base code (at e6fe47a5
  `measureSourceArea` returned value null for a roof plane without pitch), and capture 03 was made on 26e8c5d1.
- **Capture 02's description named fields the desktop capture does not show** (finding 43): there the pitch and rise-direction fields are under the sticky toolbar. Corrected below.
- **The list of places that use the construction quantity functions was incomplete** (finding 44): `calculateQuantity`, `parseQuantityResult` and `validateQuantityAgainstJob` also appear in
  `proof/audit/IW-VERIFY-01/adversarial.test.mjs` and `proof/audit/IW-SC02/code-attempt-02.patch`, and `contracts/construction/generate.mjs` is a script, not a document. The conclusion that nothing in
  the app calls them holds.
- **The note did not say what the fixture is** (finding 45): the synthetic sheet is a room with two openings and a scale bar. It has no roof and no "Roof plan note 3". The three areas are rectangles placed to
  keep the taps apart, not traced over anything drawn (the "Room" lies over the title and scale-bar text, not over the drawn room), and the harness ticks "I checked the pitch and rise direction against this
  source sheet" for a reference that is not on the sheet; the app links the slope to the document hash and sheet, but the reference is free text that nothing checks. The mechanics the proof shows (export
  columns, ratios, reload) are not affected.

## The boundary this works on

The register says (Remaining): "Partial and deliberately narrow: only the architectural roof states projected versus actual. The row's wording points at the
construction takeoff (src/studio/construction/quantity.ts) and its 3D quantities, which this change does not touch, so area takeoff there and any slope or
elevation quantity in the measured takeoff still do not distinguish the two. Slabs are flat by construction here and walls are vertical, so neither states a
basis; ramps, sloped slabs and terrain are not modelled and have no basis."

## What I found, measured (at e6fe47a5)

1. **The measured takeoff already tells the two apart where a person measures.** Since commit a765a0b9 (2026-09-20, a month before the 2026-10-22 assessment)
   a source area is classified as a room area or a roof plane. A room area is its net plan area. A roof plane is counted at its plan area over the cosine of its
   pitch, and only with source-linked pitch evidence; without it the area is not counted and says "Record an explicit source-linked roof pitch and azimuth before
   using true surface area." The roof plane's outline is not exported as an edge length either ("A roof plane's edges slope, so its plan outline is not an edge
   length"). The area editor lists "Projected net area" and "True roof surface" ("Unverified" when there is none), and the Takeoff items list says "Assigned but not
   counted" and leaves the area out of the total. Proof that this is old behaviour: the red run (previous source) passes the three editor checks, 6 to 8
   (`browser/t05-area-basis.red.json`), and captures 01 and 02 below show the editor (they are the same git blobs in `runs-red/`; there is no red capture 03, and capture 03 was made on the new code,
   corrected 2026-10-28). So the register's sentence that the measured takeoff "still do[es] not distinguish the
   two" is out of date for areas.
2. **The gap is in what leaves the app.** The evidence CSV (the reconciliation export, "Download evidence CSV") gives one bare Quantity per area, and its "Entity type"
   says only "area": a reader of the file cannot tell a floor area from a sloped roof surface and never sees the pitch or the plan area. The old export has 32
   columns and none of them says it (`runs-red/<viewport>/takeoff-evidence.csv`).
3. **The construction library is not wired in.** `calculateQuantity`, `parseQuantityResult` and `validateQuantityAgainstJob` in `src/studio/construction/quantity.ts`
   have no caller in the app: they appear only in that module, its `index.ts` re-export, its own test, `contracts/` and `planning/`, and two files under `proof/audit/` (corrected 2026-10-28: an adversarial test and a patch; see the Corrections section). Its `area`
   measurement is a plan polygon with no pitch input. I did not change it (a change there would reach no screen and no file a person gets).

## What changed

- `sourceAreaMeasurement.ts`: `measureSourceArea` returns, besides the number, its basis (`plan`, `sloped-surface` or `not-established`) and the pitch it used. They
  come from the same branches of the same function that computes the quantity, so the label and the number cannot disagree.
- `takeoffItems.ts`: an area measurement carries `areaBasis` (basis, plan area, pitch, formula). The evidence CSV gets four columns after the existing 32, which have
  not moved: **Area basis**, **Plan (projected) area m2**, **Roof pitch degrees**, **Area formula**. The Area basis cell reads "plan area (this is the quantity)",
  "sloped roof surface (this is the quantity)", "roof surface not established (the plan area is not the quantity)", or "not established" when nothing could be
  measured (corrected 2026-10-28: on a sample drawing or with no single drawing active the cell was blank; see the Corrections section). The plan area is at full precision, like the quantity. Every other
  kind of row leaves the four cells blank. No quantity, total or other column changes.
- Real rows from the saved desktop CSV (`runs/desktop-1280x800/takeoff-evidence.csv`):

  | Measurement | Quantity | Area basis | Plan area | Pitch | Formula |
  |---|---|---|---|---|---|
  | Room | 25.066 | plan area (this is the quantity) | 25.066 | | (outer 40105.97 - holes 0) x 0.025^2 |
  | Roof 22.5 | 21.102 | sloped roof surface (this is the quantity) | 19.496 | 22.5 | (outer 31193.53 - holes 0) x 0.025^2 / cos(22.5 deg) |
  | Roof no pitch | (blank) | roof surface not established (the plan area is not the quantity) | 55.703 | | (blank); reason: Record an explicit source-linked roof pitch ... |
  | Roof 22.5 perimeter | (blank) | | | | reason: A roof plane's edges slope, so its plan outline is not an edge length. |

  21.102 / 19.496 = 1.08239 = 1 / cos(22.5 deg). The tablet run's numbers differ (a smaller preview gives the same taps a smaller area in page units); the checks are
  on ratios and on the stored corners, not on these figures.

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `src/studio/takeoffItems.test.ts` | 45 pass (42 before, 3 new "T-05:"); the 32-column test now asserts 36 |
| Deliberate breaks | `tests/red-mutations.mjs` / `.json` | 13 of 13 turn at least one of the 4 tests red; restored 45/45 |
| Browser journey, green | `browser/t05-area-basis.mjs` / `t05-area-basis.json` | 20 checks pass at each viewport, 0 browser errors, commit 26e8c5d1 |
| Browser journey, red | `browser/t05-area-basis.red.json` | previous source: 8 pass, then both fail "the evidence CSV has four area basis columns" |
| Saved exports | `runs/<viewport>/takeoff-evidence.csv`, `summary.csv`, `takeoff-evidence-after-reload.csv`; `runs-red/<viewport>/takeoff-evidence.csv` | the new 36-column file and the old 32-column one |

The browser journey, in order: open the synthetic sheet; take a scale from its bar (two real taps) and lock it; add an area item "Roofing"; draw three areas with real
taps (a room, a roof plane, a second roof plane); classify each in the area editor; give the first roof plane pitch 22.5, rise direction 90, the reference "Roof
plan note 3" and tick "I checked the pitch and rise direction against this source sheet" (the sheet has no roof and no such note: see the Corrections section); leave the second roof plane without pitch. Then, by arithmetic on the
stored corners (shoelace formula) and on the entered pitch, never on the app's area code: the editor shows the room's plan area as its quantity; shows the pitched
roof's true surface larger than its plan area in the ratio 1 / cos(22.5 deg); shows the unpitched roof's plan area with "Unverified" and what to record. Assign all
three to the item and download the evidence CSV: four basis columns after the existing ones; no ragged row; the room is a plan area equal to its quantity; the
pitched roof is a sloped surface whose quantity over its plan area is 1 / cos(22.5 deg) to 1e-9, with pitch 22.5 and a formula containing cos(22.5 deg); the unpitched
roof has no quantity, shows its plan area as "not the quantity" and says what to record; the roof outlines are not exported as lengths and say why; no row but an
area states a basis; the CSV and the editor agree to the cent. Download the summary CSV: the item total is the room plus the sloped surface, and the unpitched roof is
one uncounted measurement (not counted at its plan area). Reload: the same basis, plan area, pitch and formula for every area.

### Captures, opened and what I saw (`runs/<viewport>/`)

- `01-roof-with-pitch-editor.png`: the area editor for the pitched roof. Desktop: the pitch and rise direction fields are under the plan's sticky toolbar, the reference
  "Roof plan note 3" and the ticked "I checked the pitch and rise direction against this source sheet" are visible, then "Apply area basis", and below them "Projected net area 19.50 m2",
  "True roof surface 21.10 m2", the source and "Quantity is derived from the current polygon. QS bindings still require explicit review." Tablet: the whole form is
  visible (Roof plane, pitch 22.5, rise direction 90, the reference, the ticked box) over "Projected net area 10.59 m2" and "True roof surface 11.46 m2". In both captures the sentence "Unknown slope
  permits a projected footprint only. The true roof surface remains unverified." is visible to the left of "Apply area basis" (desktop) or under "Rise direction 90" (tablet), directly above the true roof surface
  figure: it is shown for every roof plane, with or without pitch evidence (corrected 2026-10-28).
- `02-roof-without-pitch-editor.png`: the same editor for the second roof plane. Tablet: empty pitch, rise direction and reference and the box not ticked. Desktop: the pitch and rise-direction fields are under
  the sticky toolbar, so only the empty reference box and the unticked box show (corrected 2026-10-28). Both: "Projected net area
  55.70 m2" (desktop) or "30.26 m2" (tablet), "True roof surface Unverified" and "Record an explicit source-linked roof pitch and azimuth before using true surface area."
- `03-roofing-item-total.png`: the Takeoff items row for Roofing: "Sheet 1: 46.17 m2" (desktop) or "25.08 m2" (tablet), "1 not counted yet (see below)"; the notice
  "Assigned but not counted: Roof no pitch: Record an explicit source-linked roof pitch and azimuth before using true surface area."; the first row of "Measurements on
  this drawing", Room 25.07 m2 (desktop) or 13.62 m2 (tablet). The desktop total is 25.07 + 21.10 = 46.17.
- `runs-red/*/red-state.png`: where the page was when the red run stopped: the foot of the Takeoff items card, "3 measurements are not assigned to an item yet" (the
  three outline lengths) and the buttons "Download summary CSV" and "Download evidence CSV", with blank white space above them. They do not show the failure, which
  is in the CSV (32 columns) and in `browser/t05-area-basis.red.json`.

## Limits (what this does not show)

- The on-screen takeoff does not print the basis next to a counted area. The area editor does, and an area that is not counted says why, but the Takeoff items row and the
  "Measurements on this drawing" list show the bare figure (captured: "Room 25.07 m2"), and the Markups list in `Studio.tsx` is written the same way (read from the code,
  not captured). Those files are held by w-storage (`TakeoffItemsView.tsx`, `TakeoffItemsPanel.tsx`, `Studio.tsx`), so I did not touch them; the data is there now
  (`areaBasis` on every area measurement) for a one-line addition in each place when they are released.
- An item that mixes bases is not flagged. The journey's Roofing item totals a room's plan area and a roof's sloped surface on purpose (46.17 m2); nothing says the
  total adds unlike things. The summary CSV is unchanged.
- The construction library `quantity.ts` is untouched (see above). The architect's Assembly breakdown roof line already states both areas (T-05's first step) and is untouched.
  Slabs and walls state no basis (flat and vertical by construction here). Volumes, elevations, ramps, sloped slabs and terrain are not modelled, so there is nothing to
  state; this does not cover them.
- A roof's pitch is typed by a person and ticked as checked against the sheet; the app does not read it from the drawing.
- One synthetic sheet, two window sizes, headless Chromium. Plan areas are checked to within 2 percent of the arithmetic because the scale comes from two taps on the bar
  at whole pixels; the ratio of the sloped to the plan area is checked to 1e-9 and the CSV against the editor to the cent. The CSV was not opened in a spreadsheet. The saved
  evidence copies are plain ASCII (the app's byte order mark, superscript two, minus and degree signs are replaced); the real file is UTF-8 with a byte order mark.

## Found outside my slice

- **The register's T-05 text is stale in one place** (point 1 above): the measured takeoff has told plan area from sloped surface since a765a0b9. Suggested: replace
  "any slope or elevation quantity in the measured takeoff still do not distinguish the two" by what the proposed wording below says.
- **`src/studio/takeoffItems.ts` holds one raw NUL byte**, the separator in `const key = ...` on line 517. `git ls-files --eol` reports the file as `-text`, and grep and ripgrep
  read it as binary ("Binary file matches", no lines). Writing the separator as an escape (`\u0000` in the template) would make it a plain text file again; I left it because
  T-08 edits the same file. (Correction, 2026-10-28: this bullet first said that a plain `git diff` prints "Binary files differ" and that review tools may skip the file. That was
  wrong: git's own diff and merge treat the file as text, because the byte sits at offset 24,648, past the first 8000 bytes git inspects. See `proof/growth/2026-10-28-nul-key/`.)
- A `git merge-tree` trial shows this branch merges cleanly with T-08, D-12 and C-13 (T-08 also edits `takeoffItems.ts`, in other places). The combined tree was not built.

## Proposed register wording (T-05, not applied; the row stays partial)

State: partial (T-05 area basis export, 2026-10-27; Jev review pending). The measured takeoff states which basis an area's quantity rests on. A room area is its net plan
area. A roof plane is its plan area over the cosine of a typed, source-linked pitch; without that evidence it is not counted, its plan area is shown but is not the
quantity, and its outline is not exported as an edge length. The area editor shows "Projected net area" and "True roof surface" (or "Unverified"). The evidence CSV
("Download evidence CSV") now carries four columns after the existing 32: Area basis ("plan area", "sloped roof surface" or "roof surface not established", each with
"(this is the quantity)" or "(the plan area is not the quantity)"), Plan (projected) area m2, Roof pitch degrees and Area formula; other rows leave them blank. In the
browser at both viewports (20 checks each) a room, a pitched roof plane and an unpitched roof plane were drawn with real taps on a synthetic sheet that has no roof and the export read back against
arithmetic on the stored corners: the sloped quantity over the plan area is 1 / cos(22.5 deg) to 1e-9, the unpitched roof has no quantity, the CSV and the editor agree to
the cent, and the same file comes out after a reload; 13 deliberate breaks each turn a test red. Code commit 26e8c5d1 (replace with the merge commit). Proof:
`proof/growth/2026-10-27-t05-area-basis-csv/README.md`.
Remaining: Partial: the area editor says "The true roof surface remains unverified" beside a true roof surface that has pitch evidence (the sentence is shown for every roof plane); the on-screen Takeoff items row and measurement lists do not print the basis next to a counted area (the area editor does); an item that mixes plan areas
and sloped surfaces is not flagged; `src/studio/construction/quantity.ts` has no caller in the app and its area is a plan polygon without a pitch input, so it was not
changed; slabs and walls state no basis (flat and vertical by construction); volumes, elevations, ramps, sloped slabs and terrain are not modelled and have no basis; the
architect's roof line states both areas as before.

## Reproduce

From the clone, with its dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`):

    node --experimental-strip-types --test src/studio/takeoffItems.test.ts
    node proof/growth/2026-10-27-t05-area-basis-csv/browser/t05-area-basis.mjs http://127.0.0.1:8127/
    node proof/growth/2026-10-27-t05-area-basis-csv/tests/red-mutations.mjs

The red browser run is `--expect-red` with the previous `takeoffItems.ts` and `sourceAreaMeasurement.ts` put back (`git show e6fe47a5:<path>`) and restored afterwards.
