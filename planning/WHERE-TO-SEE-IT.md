# Where to see it: the pricing, save and assistant work in the running app

Written 2026-10-22 for Daniel. Every click path below was walked in the running development app at 1280x800 with a synthetic
project (a one-rate supplier CSV; nothing real). "First screen" means the app as it opens: the Drawings tab with Sheets & files.
Names in quotes are the button and tab names as the app shows them. Each entry ends with one capture from the proof folder
(path from the repository root) showing the finished result at 1280x800.

Two small helpers were added so long screens can be navigated (commit 5a9d7935):

- Estimate > Priced worksheet now opens with a "Go to:" row of buttons (Draft quote, Preliminaries, Scenarios, Supplier
  comparison, Escalation, Discount and margin, and more as they appear). One click reaches the section.
- The assistant settings drawer opens with a "Go to:" row (Execution limits, Cost reporting, Provider connection, Voice).

## A. Estimate (Estimate tab > Costs & pricing, the default sub-tab)

Getting a priced line to work with takes ten clicks, and every Estimate row below except the import rows needs one:
Estimate, Import price sheet, Choose CSV or Excel workbook (pick a file), fill the book name, supplier, currency, tax, date and
source, Review import, Save reviewed price book, Library, "Browse 1 rates and source details", Use rate, type a quantity, "Add
reviewed priced line", then Priced worksheet. After that, the "Go to:" row at the top of Priced worksheet reaches each section.

| Row | Click path from the first screen | What you should see | Capture |
|---|---|---|---|
| E-01 Pricing workbook import | Estimate > Import price sheet > Choose CSV or Excel workbook (3 clicks), pick an .xlsx | The worksheet picker and the first rows with their row numbers; a formula cell in a rate column is blocked with its cell address; an .xlsm, a legacy .xls or a file over 2 MB is refused with the reason | proof/growth/2026-10-22-e01-e02-workbook-import/runs/desktop-1280x800/02-mapped-formula-blocked.png |
| E-02 Column and worksheet mapping | Same as E-01, then choose the worksheet and the header row | "Match your columns" (SKU, description, unit, rate) and, for bad rows, "Import blocked until these lines are corrected" listing Line 3, Line 4 | proof/growth/2026-10-22-e01-e02-workbook-import/runs/desktop-1280x800/03-row-errors-named.png |
| B-02 Automatic save feedback | Same import, then Save reviewed price book | Under the Price books heading: "Saved to this device, library revision N, time". If the browser refuses the write it says "Not confirmed saved" with a Retry button | proof/growth/2026-10-22-b02-price-book-save-feedback/runs/desktop-1280x800/02-saved-after-retry.png |
| E-15 Preliminaries and site allowances | Ten clicks to a priced line, then Priced worksheet > Go to: Preliminaries | "Preliminaries and site allowances": fixed or weekly-rate items you type, each with a source and a "not already in a measured rate" tick | proof/growth/2026-10-22-e15-preliminaries/runs/desktop-1280x800/01-preliminaries-added.png |
| E-11 Tender alternates and scenarios | Same, then Go to: Scenarios | "Tender alternates and scenarios": each option or alternate against the base, Accept and Reject buttons, and the accepted total | proof/growth/2026-10-22-e11-scenarios/runs/desktop-1280x800/02-accepted-and-rejected.png |
| E-07 Supplier quote comparison | Same, then Go to: Supplier comparison | "Supplier quote comparison": landed cost per supplier, exclusions flagged "NOT like for like", unlike quotes listed as not comparable | proof/growth/2026-10-22-e07-supplier-comparison/runs/desktop-1280x800/01-landed-cost-and-exclusions.png |
| E-12 Escalation | Same, then Go to: Escalation | "Escalation": a percentage with its source, effective date and reviewer; the line total rises and the factors compound | proof/growth/2026-10-22-e12-escalation/runs/desktop-1280x800/02-compounded.png |
| E-10 Discount, margin and contingency | Same, then Go to: Discount and margin | "Discount, contingency and margin": three percentages you type and the working shown line by line | proof/growth/2026-10-22-e10-adjustments/runs/desktop-1280x800/02-adjusted-total.png |
| E-04 Currency, tax and dates | Import a second book in another currency and add a line from it, then Priced worksheet. The "Currency conversion" button appears in the Go to: row | Subtotals in each currency kept apart, "No reviewed conversion"; after you add a reviewed rate with source, date and reviewer they combine | proof/growth/2026-10-22-e04-reviewed-conversion/runs/desktop-1280x800/02-converted-after-reload.png |
| E-06 Apply and remove a price book revision | Import again with "Save as: New revision of ..." so a book has a newer revision, then Priced worksheet > Go to: Apply a revision | "Apply a price book revision": a preview of what will change, what cannot be applied and what you keep, then Apply and Undo | proof/growth/2026-10-22-e06-apply-price-book/runs/desktop-1280x800/01-preview.png |
| E-13 Quote approval and issue | Ten clicks to a priced line, Priced worksheet > Go to: Draft quote > "Prepare a draft quote PDF", fill the quote fields, Review quote for issue, fill Approved by and the exclusions, Mark quote as issued | "Sealed approval": approver, exclusions, the order the percentages were applied in, a SHA-256 and "Seal verified" | proof/growth/2026-10-22-e13-sealed-quote/runs/desktop-1280x800/02-sealed-issued-quote.png |
| E-14 Cost to complete and variations | An issued quote first (E-13), then Priced worksheet > Go to: Variations and cost | "Variations and cost to complete": propose a variation, Approve or Reject it, record a cost; approved total and cost to complete update | proof/growth/2026-10-22-e14-cost-control/runs/desktop-1280x800/01-approved-variation-and-cost.png |
| E-05 Unit and pack normalization | Needs a material register. In the desktop build: Design > Architectural workspace > Materials & cost, generate the bill of materials, then Estimate > Priced worksheet > "Price from material register" (at the top) | Each material mapped to a rate with its basis ("per metre", pack size) and the round-up shown | proof/growth/2026-10-22-e05-unit-pack-normalization/runs/desktop-1280x800/01-pack-basis-before-save.png |
| E-08 Build-ups and E-09 yield and productivity | Estimate > Industry worksheets (open it) > Worksheet list: "Quantity classification" > "Quantity cost pricing" (3 clicks). It stays disabled until a drawing is open, calibrated and a run is measured (Takeoff > Measure) | A rate with material, labour and plant lines and the yield and wastage assumptions beside the measured quantity | proof/growth/2026-10-22-e08-e09-build-up/runs/desktop-1280x800/02-priced-with-plant.png |
| Electrical worksheet (N-02, N-03, N-07 draft screen) | Estimate (main workflow bar) > Costs & pricing > Industry worksheets (collapsed near the top) > Worksheet list > "Electrical - voltage drop, load schedule, board ways and spares" | Three sections and a Calculate electrical draft button at the bottom; a drop of 4 V inside a 5 percent limit and 40 V reading No; board demand reading Unknown when a diversity factor is blank; a way used twice named in words | proof/growth/2026-10-22-electrical-worksheet/runs/desktop-1280x800/03-result.png and 03b-board-ways.png |

## B. Projects (the "Project" button, top left)

| Row | Click path | What you should see | Capture |
|---|---|---|---|
| B-03 Save As and duplicate | Project > Project library > Duplicate (3 clicks) | A second project "New project copy" with the same price books, and the original unchanged | proof/growth/2026-10-22-b03-duplicate-price-books/runs/desktop-1280x800/01-duplicate-created.png |
| B-08 Recycle bin | Project > Project library, create or open a second project (the open project cannot be binned), then "Move to bin" on the other one, then the "Recycle bin" tab (about 5 clicks) | The project in the bin with Restore, and permanent delete only after you type its name | proof/growth/2026-10-22-b08-recycle-bin/runs/desktop-1280x800/03-delete-needs-typed-name.png |
| B-14 Migration and retention | Project (1). The "Project record upgrades" panel appears in that dialog only after an older project record has actually been upgraded | The upgrade with the original file's SHA-256, and "Reverse latest upgrade" | proof/growth/2026-10-22-b14-migration-audit/runs/desktop-1280x800/01-upgrade-recorded.png |

## C. The Live assistant (bottom right, "Live assistant")

The assistant opens from the "Live assistant" bar at the bottom right (1 click).

| Row | Click path | What you should see | Capture |
|---|---|---|---|
| X-12 Human review and rejection | Live assistant, ask it to draw something, then answer the prompt "The assistant wants to: Draw design elements". Deny, Escape and closing the panel all decline | Allow once, Allow for this chat and Deny, always fully on screen; a declined request changes nothing | proof/growth/2026-10-22-x12-permission-reachability/runs/desktop-1280x800/02-draw-prompt-reachable.png |
| X-13 Automation provenance | Live assistant > send any message > "Work packet" (the line under the header) | "Instructions in force: operating manual (hash), policy, workflow, provider", and Export task record for the full journal | proof/growth/2026-10-22-x13-automation-provenance/runs/desktop-1280x800/01-instructions-in-force-on-the-task-record.png |
| X-11 Usage limits and cost | Live assistant > Assistant settings (the sliders icon) > Go to: Cost reporting; then send a message and open Work packet | Type a currency, a price per million tokens and its source; each task then shows "N tokens reported by the provider, AUD x at your rate". With no rate it shows tokens only | proof/growth/2026-10-22-x11-usage-cost/runs/desktop-1280x800/03a-history-cost-operation-a.png |
| X-14 Integration health and retries | Live assistant > Assistant settings > Go to: Provider connection > Refresh connection | "AI provider": the provider and model when it is up, "Provider status is unavailable" when it is not; a failed request shows in the chat and a retry cannot repeat an edit that already happened | proof/growth/2026-10-22-x14-integration-health/runs/desktop-1280x800/01-provider-down-is-visible.png |
| X-08 Voice and natural-language actions | Live assistant > Assistant settings > Go to: Voice > Speak instructions, then Stop recording | Your words appear in the message box for you to read; nothing is sent until you press send. An edit is described in plain words and undone with Undo | proof/growth/2026-10-22-x08-understandable-reversible/runs/desktop-1280x800/00-speech-is-words-to-review.png |
| X-10 Tool permission and secret boundaries | Nothing to open: it is protection. If a provider reply contains a key the assistant says the response failed validation, and a provider error shows with the key replaced by [redacted] | The refusal message in the chat | proof/growth/2026-10-22-x10-secret-boundary/runs/desktop-1280x800/02-echo-status-redacted.png |

## D. Takeoff and Design

| Row | Click path | What you should see | Capture |
|---|---|---|---|
| X-07 AI layout proposals | Design > Architectural workspace > AI layout (3 clicks), then Generate AI proposal | "Review before applying": your current level and the proposal side by side, the assumptions, and Apply or Discard. Nothing changes until Apply | proof/growth/2026-10-22-x07-layout-proposal-review/runs/desktop-1280x800/01-proposal-previewed-design-unchanged.png |
| X-06 AI extraction from source plans | Takeoff > Quantities & components > Project material takeoff > AI review (4 clicks). A PDF must first be opened (Drawings > Open drawing) and registered under Source documents > Register active drawing | Each suggested item with its quote, its confidence labelled "uncalibrated" or "No confidence estimate", and View drawing region, which draws a box on the original page | proof/growth/2026-10-22-x06-source-region-uncertainty/runs/desktop-1280x800/02-region-1-on-the-source-page.png |

## E. Drawing sheets, takeoff, materials and exchange (rows D, C, T and I)

Written 2026-10-22. Click paths come from the proof harnesses that drove the running app with real clicks at 1280x800 and 834x1112; the
entry points were re-walked in the live app on the same day. Sheets that are not architect sheets (D-01 and D-04 to D-06) live under
Drawings > Sheets & files; their "Manage sheets" controls open by themselves when the drawing has more than one page, and
for a one-page drawing the heading says what is inside and opens with one click.

| Row | Click path from the first screen | What you should see | Capture |
|---|---|---|---|
| D-01 Multi-file and multi-page import | Drawings > Open drawing, choose a multi-page PDF (or several PDFs). Then Takeoff > Measure | The project sheets list on the left has one entry per page ("01 Sheet 1", "02 Sheet 2" ...), each page keeping its own size and orientation; switch pages with the sheet list or Next Page | proof/growth/2026-10-22-d01-multipage-import/runs/desktop-1280x800/01-mixed-p1.png |
| D-03 Add and duplicate drawing sheets | Design > Architectural workspace > Load demonstration > Drawing sheets (tab), then Add drawing sheet or Duplicate sheet | A second sheet appears in "Active drawing sheet" with a new number; name, paper size and scale are editable and survive a reload | proof/growth/2026-10-22-d03-add-duplicate-sheets/runs/desktop-1280x800/03-duplicated.png |
| D-04 Remove with impact preview | Drawings > Sheets & files, with a drawing that has more than one page open: "Manage sheets: rename, archive, recover, group" is already open; click Archive on a sheet | A preview lists what the sheet holds (measured runs, saved views) before anything happens; Cancel changes nothing, Confirm archive moves it to the Archived list | proof/growth/2026-10-22-d04-remove-impact-preview/runs/desktop-1280x800/02-preview-page-1.png |
| D-05 Restore removed sheets | Drawings > Sheets & files > Manage sheets (open by itself for a multi-page drawing) > the Archived (n) tab > Recover | The sheet returns to Active with its measurements and saved view, in the position it had | proof/growth/2026-10-22-d05-restore-removed-sheets/runs/desktop-1280x800/03-page-1-recovered.png |
| D-06 Reorder and group sheets | Drawings > Sheets & files > Manage sheets (open by itself for a multi-page drawing): Edit sheet to rename and set the discipline, the Discipline picker, Group by discipline, Move up and Move down, and the discipline filter | Sheets grouped under their discipline in your order; the order and groups survive closing and reopening the browser | proof/growth/2026-10-22-d06-reorder-group-sheets/runs/desktop-1280x800/02-grouped.png |
| D-07 Title blocks and templates | Design > Architectural workspace > Load demonstration > Drawing sheets; change the project name and the Paper size (A3, A1) | The title block text fits its box at A3 and A1 with a very long project name; Export vector PDF carries the same title block | proof/growth/2026-10-22-d07-title-blocks/runs/desktop-1280x800/02-long-values-a3.png |
| D-08 Viewports and per-view scale | Drawing sheets > Add viewport (three times), then each viewport's "Viewport scale" | Each viewport on the paper has its own scale and label; changing one leaves the others alone | proof/growth/2026-10-22-d08-viewport-scales/runs/desktop-1280x800/01-three-viewports.png |
| D-10 Revision overlay and slip-sheeting | Drawing sheets > "Compare revisions (Revision Delta)", pick two revisions | The earlier revision laid over the later one with added, removed and changed elements coloured; "Changed elements only"; Earlier x/y and rotation to align an earlier sheet | proof/growth/2026-10-22-d10-revision-overlay/runs/desktop-1280x800/01-added-removed-changed.png |
| D-13 Batch printing and issue sets | Drawing sheets > "Issue a drawing set (n of m selected)" > choose sheets and the Issue purpose > Review issue | A review of exactly what will be issued, in the order you set; a changed sheet makes the review stale; the issued set is kept | proof/growth/2026-10-22-d13-batch-issue-sets/runs/desktop-1280x800/02-review.png |
| D-15 Visual and vector revision delta | Drawing sheets > Compare revisions, tick "Revision clouds" | Revision clouds drawn round what changed, on the aligned overlay | proof/growth/2026-10-22-d15-revision-delta/runs/desktop-1280x800/03-overlay-clouds-aligned.png |
| C-04 Numeric and relative entry | Design > Architectural workspace, Wall tool, then the "Exact entry mm / °" field above the plan: type 0,0 Enter, then 4500<30 Enter | A wall exactly 4500 mm long at 30 degrees; @-800,600 draws a relative offset; a bad entry says what to type and draws nothing | proof/growth/2026-10-22-c04-typed-entry/runs/desktop-1280x800/01-length-and-angle.png |
| T-03 Lengths, perimeters and counts | Drawings > Open drawing (a PDF with a printed scale), Takeoff > Measure: type the bar length, Pick two points, Lock scale; then Run, Area and Marker, Add item, and pick each measurement's item | Per-item totals by sheet and the downloaded summary CSV, equal to what was drawn; areas show two decimals | proof/growth/2026-10-22-t03-sheet-set-totals/runs/desktop-1280x800/04-item-totals.png |
| T-04 Areas, holes and net deductions | Takeoff > Measure: Area, trace a room, classify it as a room area, then "Add deduction (opening)" and draw inside it | The net area drops by each opening once; an opening that overlaps another, crosses the edge or lies outside is refused with its reason | proof/growth/2026-10-22-t04-area-deductions/runs/desktop-1280x800/03-both-openings.png |
| T-07 Assembly breakdowns | Design > Architectural workspace > Load demonstration > Materials & cost, scroll to "Assembly breakdown" | Every wall, slab and roof with its material lines, the assumptions behind each quantity and an Unresolved list for what is missing | proof/growth/2026-10-22-t07-deterministic-walls/runs/desktop-1280x800/02-breakdown-after-declaring.png |
| T-08 Duplicate detection (count markers; row still partial) | Takeoff > Measure: Marker, place two markers a pixel apart, Add item (count) and assign both | "Overlap and duplicate review" above the items table: Both are distinct, or Exclude either; the total is withheld until you decide | proof/growth/2026-10-22-t08-marker-duplicates/runs/desktop-1280x800/01-held-pair.png |
| T-11 Stock lengths, packs and wastage | Takeoff > Measure: the Add item row has "Stock length / pack (optional)"; each item row has its own pack field next to the waste % | A line such as "Buy 7 x 6.00 m = 42.00 m (3.50 m left over)" under the order quantity, and four more columns in both CSVs | proof/growth/2026-10-22-t11-stock-lengths-packs/runs/desktop-1280x800/01-purchase-lines.png |
| T-12 Quantity origin and review status | Design > Architectural workspace > Materials & cost > Assembly breakdown; "Sync to project material register" at the top of that tab | "Origin: Model-derived from authored geometry, design revision N" and a register status on every line (not synced, out of date, review pending, reviewed); Refresh register status | proof/growth/2026-10-22-t12-model-origin/runs/desktop-1280x800/03-out-of-date.png |
| I-01 DXF and I-03 IFC export (rows partial) | Design > Architectural workspace > Load demonstration; the "CAD exchange" bar at the very bottom: Export DXF, Export IFC | Two files download and open in other software; the independent readers' checks are in the steps file. On a narrow screen the buttons are now clear of the assistant bar | proof/growth/2026-10-22-i01-i03-independent-readers/runs/desktop-1280x800/01-cad-exchange-buttons.png |
| I-08 Vector PDF export (row partial) | Design > Architectural workspace > Load demonstration > Drawing sheets: "Export sheet as PDF" is in the first block beside Add drawing sheet (no scrolling); "Export vector PDF" is still above the paper preview | A real vector PDF at A3 1:50 with the title block; the capture is that PDF rendered by a separate PDF engine | proof/growth/2026-10-22-i08-pdf-reference-renderer/runs/desktop-1280x800/reference-render.png |
| Visualise on a PDF (fix) | Drawings > Open drawing (a PDF), then Visualise | It opens on "Existing building visualisation", the building traced from the plan, instead of the CAD-only empty page. If it says no model, lock the sheet's scale under Takeoff and press Regenerate from current PDF | proof/growth/2026-10-22-ui-visualise-and-logo/after-visualise-pdf-opens-building.png |
| Z-13 Release notes and capability contract | Settings (top right) > About this build (last section) | The verified build id, what it delivers, a platform table (Windows desktop Verified; the installed application Not verified; macOS and Linux Not tested) and the known limits | proof/growth/2026-10-22-z13-capability-contract/runs/desktop-1280x800/02-known-limits.png |
| Spinning logo (fix) | Nothing to click: reload the app, or Visualise a PDF | The Looplet mark at the top left is sharp and turns while the project restores, a drawing is read, or the plan trace is running, and stops when idle | proof/growth/2026-10-22-ui-visualise-and-logo/logo-busy-2x.png |


## F. Everyday use (category U, usability)

| Row | Click path | What you should see | Capture |
|---|---|---|---|
| U-09 Validation and empty states | Takeoff > Measure > Takeoff items: type a name, put 0 in Stock length / pack, Add item (3 clicks). Also Estimate > Costs & pricing > Import price sheet with a tax of -5, and the priced-line quantity box | A plain message next to the form, and everything you typed still in place so you can fix just the bad value | proof/growth/2026-10-22-u09-validation-empty-states/runs/desktop-1280x800/takeoff-item-refused-add.png |
| U-13 Onboarding and sample isolation | Open the app on a new project (0 clicks: Drawings is first). Or Project > New > Save and start new project | The "How a job goes in X-Ray" card under Open a drawing: the project starts empty, nothing is an example, five steps with Go there buttons. It disappears once a drawing is open | proof/growth/2026-10-22-u13-onboarding-sample-isolation/runs/desktop-1280x800/02-getting-started-steps.png |
| U-05 Focus, contrast and labels | Press Tab from the top of any screen (0 clicks): each stop shows a ring; Tab to a "Resize ..." bar under the top rows. Design > Architectural workspace for the darkened small text | A visible ring on every stop, a 3px blue bar on a focused resize handle, readable field labels and notes | proof/growth/2026-10-22-u05-focus-contrast-labels/runs/desktop-1280x800/01-keyboard-focus-takeoff.png |
| U-08 Cancel on long operations | Design > Architectural workspace > AI layout > Generate AI proposal, then Cancel (about 4 clicks); or the Live assistant, send a message, then the Stop button | "AI layout cancelled. Your design is unchanged." and Generate is available again; a late answer changes nothing | proof/growth/2026-10-22-u08-cancel-and-progress/runs/tablet-834x1112/02-ai-layout-cancelled.png |
| U-02 Command list and shortcuts | Press Ctrl+K on any screen, or the Commands button in the header (1 click). Type price, scale or export; Enter goes there. Choose "Show keyboard shortcuts" for the keys | A searchable list of screens and actions, and a list of the keys the studio answers to | proof/growth/2026-10-22-u02-command-palette/runs/desktop-1280x800/02-typed-price.png |

## Rows that are hard to reach, and what could make them easier

- Every Estimate row below the import needs about ten clicks to get a priced line first. The new Go to row makes the sections
  one click each once you are there; a shortcut that loads a clearly labelled sample price book would remove the ten clicks
  but puts sample rates in a project, so it has not been added.
- E-05, E-04, E-06, E-08, E-09, B-14 and X-06 are conditional. Each now says so in one plain line where it would be (see
  "When a feature is not visible yet" below).
- X-10 has nothing to open by design.
- On a tablet-sized window the floating assistant now opens 520px tall; before it was 400px, which left about 50px for the
  conversation.
- D-04, D-05 and D-06: "Manage sheets" now opens by itself for a multi-page drawing (2026-10-22); a one-page drawing keeps it collapsed so the drawing stays in view, and the heading names what is inside.
- I-08: a second "Export sheet as PDF" button now sits at the top of the Drawing sheets tab (2026-10-22); the original Export vector PDF button above the paper preview is unchanged.
- T-08 appears only when two markers on one count item are within about 2 mm of each other on the drawing.
- T-12 shows the register status only after a sync; before it every line reads "Not in the material register yet".

## When a feature is not visible yet

Added 2026-10-22 (commit 858d97f6). Each line is checked at 1280x800 and 834x1112 with a capture in
proof/growth/2026-10-22-where-to-see-it/runs/. None of these adds sample data.

| Row | Where the line is | What it says | Capture |
|---|---|---|---|
| E-05 | Estimate > Priced worksheet, at the top | "Material register pricing appears when this project has a material register, made from a design in Design > Architectural workspace > Materials & cost (desktop app)." | proof/growth/2026-10-22-where-to-see-it/runs/desktop-1280x800/05-e05-material-register-line.png |
| E-04 | Estimate > Priced worksheet, above the line items | "Currency conversion appears when your price books use two currencies." Once a second currency is priced the line is replaced by the Currency conversion section | proof/growth/2026-10-22-where-to-see-it/runs/desktop-1280x800/04-e04-e06-lines-on-the-priced-worksheet.png |
| E-06 | Estimate > Priced worksheet, under the E-04 line | "Applying a newer revision appears when a price book you have priced from has a newer revision. Import the sheet again and choose "New revision of" that book." | proof/growth/2026-10-22-where-to-see-it/runs/desktop-1280x800/04-e04-e06-lines-on-the-priced-worksheet.png |
| E-08 and E-09 | Estimate > Industry worksheets > Quantity classification, above "Measured cost plan" | "Cost changes are off until a drawing is open, calibrated and measured: open one in Drawings, set the scale and measure in Takeoff > Measure." (It used to say "Checking source geometry", which sounded like loading.) | proof/growth/2026-10-22-where-to-see-it/runs/desktop-1280x800/03-e08-cost-pricing-says-what-is-missing.png |
| B-14 | Project > Project library, under the archive box | "Project record upgrades: none yet. If an older project record is upgraded it is listed here, with a way to reverse it." | proof/growth/2026-10-22-where-to-see-it/runs/desktop-1280x800/01-b14-project-record-upgrades-line.png |
| X-06 | Takeoff > Quantities & components > Project material takeoff, above the Materials / AI review tabs, until a PDF is registered | "AI review needs a PDF registered under Source documents: open a drawing, then Register active drawing." | proof/growth/2026-10-22-where-to-see-it/runs/desktop-1280x800/02-x06-ai-review-needs-a-pdf.png |
