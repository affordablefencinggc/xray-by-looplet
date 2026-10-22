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

## Rows that are hard to reach, and what could make them easier

- Every Estimate row below the import needs about ten clicks to get a priced line first. The new Go to row makes the sections
  one click each once you are there; a shortcut that loads a clearly labelled sample price book would remove the ten clicks
  but puts sample rates in a project, so it has not been added.
- E-05 cannot be reached in the web build without a material register, which needs the desktop engine.
- E-04 and E-06 appear only when the project has two currencies or a newer price book revision.
- E-08 and E-09 are inside "Industry worksheets" at the very top of Estimate, collapsed, and stay disabled until a drawing is
  open, calibrated and measured. Suggested: name the section in the Estimate sub-tab row.
- B-14 shows only after an upgrade, by design.
- X-06 needs a registered PDF before AI review does anything; the screen says so only when you open it.
- X-10 has nothing to open by design.
- On a tablet-sized window the floating assistant now opens 520px tall; before it was 400px, which left about 50px for the
  conversation.
