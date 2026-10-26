# Chrome checklist results (evidence only)

Walked on 2026-10-24 17:06 local time against commit c2829585 on the dev server (http://127.0.0.1:8080/), installed Chrome, desktop 1280x800 and tablet 834x1112, synthetic data only. This is evidence only: no row is claimed verified or approved from it, and a qualified review and Jev's review are still pending.

UPDATE: E-01 and E-02 were retested on a freshly started dev server and pass at both sizes (the first-walk 504 on the xlsx dependency came from a stale dev server cache). The first-walk totals below predate that retest: add 2 PASS and remove 2 BLOCKED. Totals over 322 checks (161 rows x 2 sizes) at first walk: PASS 286, FAIL 4, BLOCKED 32.

## How it was walked (limits of this evidence)

- Six helper agents each walked a group of categories. Several rows reused the existing proof drivers against the live server (Playwright, real CDP pointer and keyboard events, fresh Chrome profile per run); rows without a recorded click path were found by name or marked BLOCKED.
- Not every screenshot was opened by a human-style review; a few second-size captures were judged from page text and DOM state read back.
- Stubbed: P-02, P-07, P-10 (search results simulated, no provider configured); U-08, X-07, X-08, X-11, X-12, X-13, Z-08 (AI or voice stubbed or the repo's fixture provider). Seeded storage: D-10, D-12, D-15, Q-12, T-09, R-05, R-07 (design mounted via the app's show_design_in_model tool function).
- Narrower than the checklist text: D-01 (4-page PDF only), D-04 (zero counts, nothing seeded), D-05 (order only), D-06 (no restart or export), D-07 (A3 only), D-08 (PDF not measured), D-13 (no stale review), C-13 (PDF content not compared), U-06 (Playwright touch emulation), Z-07 and V-03 (fresh profile, not a clean machine).
- Z-01, Z-03, Z-04 and Z-12 screenshots are the Settings > About this build panel used as stand-ins; the rows themselves are not browser-visible.

## Failures (4 checks, 3 rows)

- U-05 (desktop and tablet): a focused "Resize header" handle shows only a 1px black hairline; expected a 3px blue accent bar. adjustableTopRow.css line 77 overrides the 3px focus rule at line 76 (same specificity). Contrast part of the row not checked.
- H-08 (desktop only): the outlet result table Utilisation column and the over-capacity line are clipped by the right panel, so the utilisation percent is not visible; expected it visible at both sizes (tablet shows OUT-2 at 150%).
- H-11 (desktop only): the support table is clipped before the bare pipe, insulation and support-count columns; expected all visible (tablet shows all three).

## Blocked (14 rows after the E-01 and R-08 re-walks)

- A-10: desktop BLOCKED, tablet BLOCKED. Not found as an app-wide trail: looked in Ctrl+K (audit/history/journal no match), Settings>Administration, Checks>Evidence & exports (revision history 0, exports list) and Checks>Review issues, which has a Reviewer field but needs a traced takeoff run to approve; assistant work packets need a live model. Known limit: no app-wide audit trail.
- B-05: desktop BLOCKED, tablet BLOCKED. Offline in-session works (plan stays, tabs switch) but an offline reload gives ERR_INTERNET_DISCONNECTED and no service worker is registered; airplane-mode restart is a known limit.
- B-11: desktop BLOCKED, tablet BLOCKED. Forced process termination mid-write cannot be driven from the UI; only a saved-backup panel was captured. Recovery paths are fixture-injected (known limit).
- I-02: desktop BLOCKED, tablet BLOCKED. Export DWG is disabled in the browser (tooltip: DWG conversion is available in the Windows desktop app); Exchange coverage text discloses it; native DWG roundtrip not testable in Chrome.
- P-06: desktop BLOCKED, tablet BLOCKED. Pricing-unavailable per-line status (crmBridge) has no UI (only referenced by its unit test); related behaviour seen: price sheet rows with blank or POA rate are refused (Import blocked, no rates saved), not zeroed.
- Q-01: desktop BLOCKED, tablet BLOCKED. Not found by name: Ctrl+K has no match for checklist/traceability/requirement; the A-Z register and path-check tool are repo tooling, not an app screen; only a static line 'Professional A-Z delivery checklist - 375 requirements across 68 industry profiles' on Checks > Evidence & exports was found.
- Q-03: desktop BLOCKED, tablet BLOCKED. Not found by name: Ctrl+K has no match for screenshot/diff/proof beyond Evidence & exports; code-diff plus PNG proof is repo tooling, not an app screen.
- Q-11: desktop BLOCKED, tablet BLOCKED. Not found by name: reproducing a build from hashes is not an app feature (known limit). Only in-app hash evidence seen is SHA-256 of plan and each export on Evidence & exports (screenshot), so the release-stage claims could not be walked.
- Q-14: desktop BLOCKED, tablet BLOCKED. Not found by name: verified/partial/gap state badges live in the generated A-Z register page (planning/professional-coverage), which the app does not serve (planning/whats-left.html is 404); Ctrl+K has no match for status/coverage/A-Z.
- X-10: desktop BLOCKED, tablet BLOCKED. Protection only visible when a provider returns a key; dev server has no MINIMAX_API_KEY (GET /api/minimax-ai says not configured) and the proof harness needs its own server with a stub upstream and key. Screenshot is the assistant panel showing the not-configured error.
- Z-01: desktop BLOCKED, tablet BLOCKED. Release pipeline hashes, commit and drift checks are not browser-visible; only Settings > About this build shows 'Latest verified build 8e14ac427997'. Screenshot is that panel.
- Z-03: desktop BLOCKED, tablet BLOCKED. Offline cold start of the packaged/installed Windows app cannot be driven in Chrome; Settings > About this build states Installed application: Not verified. Screenshot is that panel.
- Z-04: desktop BLOCKED, tablet BLOCKED. Only the dev server is running; no built site to compare. Settings > About this build says Web app: Verified for the declared journeys only. Screenshot is that panel.
- Z-12: desktop BLOCKED, tablet BLOCKED. Proof expiry is the CLI npm run proof:expiry, not a browser screen; nothing to drive in Chrome. Screenshot is a placeholder (Settings > About this build).

## Other observations on rows marked PASS (not failures)

- E-01 blocked and E-02 only partly walked: the dev server returned 504 for /node_modules/.vite/deps/xlsx.js, so a valid .xlsx could not be read; probably a stale dev dependency cache, retest after a dev-server restart.
- E-03: the proof driver had drifted (ambiguous Estimate button, quote issue now needs an approver and exclusions); one review-text assertion did not match (wording drift). Issued quote stayed on revision 1, total 61.05, after revision 2 and reload.
- H-06, H-07, H-10, H-13: wide result tables clip on the right at desktop; raw issue codes and unrounded numbers shown.
- R-01, R-02, R-05, R-06: 3D area cramped (Visualise canvas about 160px tall at 1280x800; legend overlaps toolbar; on tablet the legend covers about half the canvas).
- T-03: items table cramped at desktop, Remove button clipped. Q-10: Issue purpose is prefilled, so typing gives "For constructionFor design review". C-14: Ctrl+Z only works with the Select tool and is ignored while the Exact entry field has focus.
- T-09: stored fixture markers 1 unit apart trip the T-08 overlap check, which blocks Compare quantities; on a superseded issue Takeoff pauses measuring so the overlaps cannot be resolved. R-08: Regenerate from current PDF returned HTTP 422 from /api/plan-trace.
- T-01 and Q-04: rotation after lock and the duplicate-wall, overlap and open-room cases not exercised. I-04: IFC export works; no BCF UI. X-14, Z-09, U-09: provider-up recovery, storage-full case and tax -5 form not exercised.
- A helper ran a pkill to stop its own Chrome (remote-debugging port 9355); nothing else was intended to be affected.

## Results table

| Row | Desktop | Tablet | What I saw (one line) | Desktop screenshot | Tablet screenshot |
|---|---|---|---|---|---|
| A-10 | BLOCKED | BLOCKED | Not found as an app-wide trail: looked in Ctrl+K (audit/history/journal no match), Settings>Administration, Checks>Evidence & exports (revision history 0, exports list) and Checks>Review issues, which has a Reviewer field but needs a traced takeoff run to approve; assistant work packets need a live model. Known limit: no app-wide audit trail. | `proof/growth/2026-10-24-chrome-checklist/screens/A-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/A-10-tablet.png` |
| A-12 | PASS | PASS | Estimate>Price books: imported book shows currency NZD, tax excluded, effective 2026-10-24 per book; Settings>Price sheets has currency list; design header says millimetres. No per-project regional editor (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/A-12-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/A-12-tablet.png` |
| B-01 | PASS | PASS | Project library created two projects both named Same Name with distinct job ids; both listed; Open on the other one switched to it. | `proof/growth/2026-10-24-chrome-checklist/screens/B-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-01-tablet.png` |
| B-02 | PASS | PASS | Price book save shows Saved to this device / library revision 1 / time UTC under Price books; with storage full (B-13 run) it shows Not confirmed saved with Retry save. | `proof/growth/2026-10-24-chrome-checklist/screens/B-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-02-tablet.png` |
| B-03 | PASS | PASS | Duplicate made New project copy with its own job id that opens with the same price book (Library 1); original still listed, unchanged (2 price-book keys). | `proof/growth/2026-10-24-chrome-checklist/screens/B-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-03-tablet.png` |
| B-04 | PASS | PASS | Closed Chrome and relaunched the same profile; project library lists the same project ids and open project, price book keys still stored. | `proof/growth/2026-10-24-chrome-checklist/screens/B-04-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-04-tablet.png` |
| B-05 | BLOCKED | BLOCKED | Offline in-session works (plan stays, tabs switch) but an offline reload gives ERR_INTERNET_DISCONNECTED and no service worker is registered; airplane-mode restart is a known limit. | `proof/growth/2026-10-24-chrome-checklist/screens/B-05-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-05-tablet.png` |
| B-07 | PASS | PASS | Archive (confirm step) moved the copy to Archived with message, kept id and revision; Restore returned it to Active. | `proof/growth/2026-10-24-chrome-checklist/screens/B-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-07-tablet.png` |
| B-08 | PASS | PASS | Move to bin put project in Recycle bin tab with Restore and Delete permanently; delete review needs project name typed (button disabled); Restore brought it back. | `proof/growth/2026-10-24-chrome-checklist/screens/B-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-08-tablet.png` |
| B-09 | PASS | PASS | Backup of a project with an SVG plan downloaded, imported in a fresh profile, reviewed and restored: project and plan.svg with same SHA-256 414c0313 appear. Clean-machine and full-context limits not tested. | `proof/growth/2026-10-24-chrome-checklist/screens/B-09-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-09-tablet.png` |
| B-10 | PASS | PASS | Package with one altered byte in the plan asset was refused at import: Original plan plan.svg failed metadata or SHA-256 verification; no restore button offered. | `proof/growth/2026-10-24-chrome-checklist/screens/B-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-10-tablet.png` |
| B-11 | BLOCKED | BLOCKED | Forced process termination mid-write cannot be driven from the UI; only a saved-backup panel was captured. Recovery paths are fixture-injected (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/B-11-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-11-tablet.png` |
| B-12 | PASS | PASS | Second window of same profile opened read-only with Project is currently open in another window and Take Over Session; after takeover the first window became read-only. | `proof/growth/2026-10-24-chrome-checklist/screens/B-12-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-12-tablet.png` |
| B-13 | PASS | PASS | With localStorage filled, price book save shows Not confirmed saved, storage is full in words, previous copy unchanged, Retry save; after freeing space Retry stored it (Library 1). | `proof/growth/2026-10-24-chrome-checklist/screens/B-13-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-13-tablet.png` |
| B-14 | PASS | PASS | Project library shows Project record upgrades: none yet. If an older project record is upgraded it is listed here, with a way to reverse it. | `proof/growth/2026-10-24-chrome-checklist/screens/B-14-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/B-14-tablet.png` |
| C-01 | PASS | PASS | Typed a line and drew a circle; DXF export has LINE and CIRCLE; Import DXF into a fresh session restored the same entity ids and exact coordinates. No polyline entity (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/C-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/C-01-tablet.png` |
| C-03 | PASS | PASS | Line tool near a line midpoint showed snap marker and status midpoint X 2000.0; clicking committed start exactly at [2000,0]. | `proof/growth/2026-10-24-chrome-checklist/screens/C-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/C-03-tablet.png` |
| C-04 | PASS | PASS | Wall tool: 0,0 then 4500<30 stored (0,0)-(3897.114,2250); @-800,600 made a 1000 mm wall; bad entry abc gave a what-to-type message. | `proof/growth/2026-10-24-chrome-checklist/screens/C-04-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/C-04-tablet.png` |
| C-09 | PASS | PASS | Extend ran the vertical line exactly to the boundary (1000,0); offset 500 created a parallel line; fillet radius 100000 refused with Radius is too large for these segments. | `proof/growth/2026-10-24-chrome-checklist/screens/C-09-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/C-09-tablet.png` |
| C-12 | PASS | PASS | Free dimension tool: two clicks on plan drew a dimension with extension lines, ticks and measured length (5810 mm desktop, 6627 mm tablet); inspector has an editable offset (650). | `proof/growth/2026-10-24-chrome-checklist/screens/C-12-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/C-12-tablet.png` |
| C-13 | PASS | PASS | Demonstration design: 8 distinct on-screen line widths/colours read; Drawing sheets > Export sheet as PDF downloaded a valid %PDF file. PDF content not rendered or compared here; no user plot-style control (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/C-13-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/C-13-tablet.png` |
| C-14 | PASS | PASS | Drew two walls; with Select tool active Ctrl+Z twice stepped walls 2,1,0 and Ctrl+Y restored one; undo and redo buttons enabled accordingly. Ctrl+Z is ignored while the Exact entry field has focus. | `proof/growth/2026-10-24-chrome-checklist/screens/C-14-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/C-14-tablet.png` |
| D-01 | PASS | PASS | Imported 4-page mixed-size PDF: project sheets list shows 01-04 Sheet N, page 1 of 4 shown (A3 landscape); did not re-walk each page or second file | `proof/growth/2026-10-24-chrome-checklist/screens/D-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-01-tablet.png` |
| D-02 | PASS | PASS | Edit sheet rename to 'Renamed ground plan' + discipline saved; register and sheet rail show new name, original page 2 kept | `proof/growth/2026-10-24-chrome-checklist/screens/D-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-02-tablet.png` |
| D-03 | PASS | PASS | Add drawing sheet then Duplicate sheet gave A-101, S-002, S-003; copy renamed to 'Copy renamed' and survived reload | `proof/growth/2026-10-24-chrome-checklist/screens/D-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-03-tablet.png` |
| D-04 | PASS | PASS | Archive review on Sheet 1 lists six retained-work counts (all 0, no work seeded), Cancel left 3 sheets, Confirm moved it to Archived (1) | `proof/growth/2026-10-24-chrome-checklist/screens/D-04-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-04-tablet.png` |
| D-05 | PASS | PASS | Archived Sheet 1 then Recover: back in Active (3) in original order 1,2,3; did not re-check measurements/saved view on recovered sheet | `proof/growth/2026-10-24-chrome-checklist/screens/D-05-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-05-tablet.png` |
| D-06 | PASS | PASS | Named 3 pages with disciplines; Group by discipline gave order 2,3,1 (Architecture, Civil, Electrical); Move up gave 2,1,3; did not re-test restart/export | `proof/growth/2026-10-24-chrome-checklist/screens/D-06-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-06-tablet.png` |
| D-07 | PASS | PASS | Very long design name on A3 title block fits without clipping beside sheet number A-101 / REV A / A3; A1 and PDF export not re-tested | `proof/growth/2026-10-24-chrome-checklist/screens/D-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-07-tablet.png` |
| D-08 | PASS | PASS | A1 sheet with 3 viewports labelled PLAN / Ground / 1:50, 1:100, 1:200 independently set; PDF measurement not re-tested | `proof/growth/2026-10-24-chrome-checklist/screens/D-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-08-tablet.png` |
| D-09 | PASS | PASS | Two synthetic SVGs registered as P1 then P2 revision, P2 set current: register shows P1 Superseded and P2 Current, P1 still listed with Review in Measure | `proof/growth/2026-10-24-chrome-checklist/screens/D-09-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-09-tablet.png` |
| D-10 | PASS | PASS | Revision overlay with seeded Rev A/Rev B: Changed elements only on, Earlier X typed -800 kept as -800, earlier layer shifts left | `proof/growth/2026-10-24-chrome-checklist/screens/D-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-10-tablet.png` |
| D-11 | PASS | PASS | Suggest names from page text: 2 pages show 'Suggested name ... (not confirmed)' with Accept/Edit first/Ignore, page without text says no text found, nothing renamed | `proof/growth/2026-10-24-chrome-checklist/screens/D-11-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-11-tablet.png` |
| D-12 | PASS | PASS | Cross-sheet reference to Rev A flagged 'Superseded target ... superseded by Rev B'; Open shows SUPERSEDED REVISION banner with Rev A drawing (callout symbol/PDF link are known limits) | `proof/growth/2026-10-24-chrome-checklist/screens/D-12-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-12-tablet.png` |
| D-13 | PASS | PASS | Issue a drawing set: ticked S-002 then A-101, purpose 'For tender'; review lists A-101 then S-002 in managed order with Export issue PDF / Cancel; stale-review and issued-set kept not re-tested | `proof/growth/2026-10-24-chrome-checklist/screens/D-13-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-13-tablet.png` |
| D-14 | PASS | PASS | Saved view 'Detail view' on page 1 at 125%, moved to page 2, Open returned to original page 1 | `proof/growth/2026-10-24-chrome-checklist/screens/D-14-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-14-tablet.png` |
| D-15 | PASS | PASS | Compare revisions Rev A vs Rev B with Revision clouds ticked: 3 clouds drawn round changed walls on overlay | `proof/growth/2026-10-24-chrome-checklist/screens/D-15-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/D-15-tablet.png` |
| E-01 | PASS | PASS | Retest on a fresh dev server: valid.xlsx reads, worksheet and header row chosen, preview shows 2 valid rates (QA-1 kg 12.345, QA-2 m3 15.50), formulas never calculated; .xlsm and oversize refused with reasons (repo harness, 0 browser errors) | `proof/growth/2026-10-24-chrome-checklist/screens/E-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-01-tablet.png` |
| E-02 | PASS | PASS | Retest on a fresh dev server: invalid rows block the import with named lines (Line 3 unit required, Lines 4 and 5 rate), column matching shown, nothing saved; the valid workbook previews 2 valid rates and saves after review (repo harness, 5 captures per size) | `proof/growth/2026-10-24-chrome-checklist/screens/E-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-02-tablet.png` |
| E-03 | PASS | PASS | Library shows QA supplier rates with Price book revision select at Revision 2 plus Browse 2 rates; driver confirmed old issued quote still on revision 1 (rate 18.50, total 61.05) after revision 2 and reload; one driver text assertion about review wording had drifted (SOFTFAIL, not a feature failure) | `proof/growth/2026-10-24-chrome-checklist/screens/E-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-03-tablet.png` |
| E-04 | PASS | PASS | Currency conversion section with reviewed USD to AUD 1.5 rate, AUD 68.50 total (37.00 + 31.50), source/date/reviewer shown, Remove button; separated again after removal | `proof/growth/2026-10-24-chrome-checklist/screens/E-04-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-04-tablet.png` |
| E-05 | PASS | PASS | Priced lines show dimensional basis: 16 lm to 16 m rail AUD 134.40 and 13 ea to 2.6 pack rounded up to 3 pack AUD 360.00 | `proof/growth/2026-10-24-chrome-checklist/screens/E-05-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-05-tablet.png` |
| E-06 | PASS | PASS | Apply a price book revision section with Undo last apply; line now on revision 2 AUD 48.00 and other line notes newer pricing available; driver confirmed preview, apply and exact undo | `proof/growth/2026-10-24-chrome-checklist/screens/E-06-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-06-tablet.png` |
| E-07 | PASS | PASS | Supplier A 473.00 vs Supplier B 352.00 payable / 489.50 adjusted with exclusions listed and message these quotes are NOT like for like | `proof/growth/2026-10-24-chrome-checklist/screens/E-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-07-tablet.png` |
| E-08 | PASS | PASS | Base tender and accepted total AUD 373.24: material 57.75, labour 100.00, plant 125.00, markup 56.55, net 339.30, GST 33.94, with pinned supplier lines and Save immutable cost revision | `proof/growth/2026-10-24-chrome-checklist/screens/E-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-08-tablet.png` |
| E-09 | PASS | PASS | Rate form shows supplier units used per measured unit 1.05, labour hours 0.5, plant hours 0.25 as separate inputs beside labour/plant supplier pins | `proof/growth/2026-10-24-chrome-checklist/screens/E-09-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-09-tablet.png` |
| E-10 | PASS | PASS | Discount 7.5 / contingency 5 / margin 12 gives AUD 1087.80 with working line by line: 1000.00 - 75.00 + 46.25 + 116.55; refusal of 101 confirmed by driver | `proof/growth/2026-10-24-chrome-checklist/screens/E-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-10-tablet.png` |
| E-11 | PASS | PASS | Tender alternates: Base 1100.00, Extra run option 1650.00 and Smaller run alternate 330.00 compared, Accept/Reject buttons, accepted total shown | `proof/growth/2026-10-24-chrome-checklist/screens/E-11-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-11-tablet.png` |
| E-12 | PASS | PASS | Escalation: 1000.00 -> 1040.00 (4%) -> 1071.20 (3%) compounding, each with source, effective date and reviewer; two reviewed escalations listed with Remove | `proof/growth/2026-10-24-chrome-checklist/screens/E-12-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-12-tablet.png` |
| E-13 | PASS | PASS | Issued quote shows composed breakdown total AUD 1574.06, order applied, exclusions, Approved by QA approver, SHA-256 hash and Seal verified; tamper detection confirmed by driver | `proof/growth/2026-10-24-chrome-checklist/screens/E-13-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-13-tablet.png` |
| E-14 | PASS | PASS | Variations and cost to complete: original budget 1100.00 + approved 200.00 = 1300.00, cost to date 450.00, cost to complete 850.00, quote hash shown; known forecast limit not counted | `proof/growth/2026-10-24-chrome-checklist/screens/E-14-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-14-tablet.png` |
| E-15 | PASS | PASS | Preliminaries: Site establishment AUD 500.00 fixed and Site supervision 3000.00 (1200 x 2.5 weeks) with source and not-already-in-measured-rate confirmation; double-count refusal confirmed by driver | `proof/growth/2026-10-24-chrome-checklist/screens/E-15-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/E-15-tablet.png` |
| F-01 | PASS | PASS | Offline field package result: 3 required, 3 bundled; reports A-101 wrong revision, A-102 missing, CL-1 fingerprint mismatch, EXTRA-1 extra; states it compares typed lists only | `proof/growth/2026-10-24-chrome-checklist/screens/F-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-01-tablet.png` |
| F-02 | PASS | PASS | RFI register: as of 2026-10-20 1 open, 1 answered; RFI-1 on superseded revision B (current C) and 10 days overdue | `proof/growth/2026-10-24-chrome-checklist/screens/F-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-02-tablet.png` |
| F-03 | PASS | PASS | Submittal register: SUB-1 2 submissions In review; unchanged fingerprint, early review, reviewer off route and 10 days overdue all reported | `proof/growth/2026-10-24-chrome-checklist/screens/F-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-03-tablet.png` |
| F-04 | PASS | PASS | Daily site reports: DSR-1 21.5 labour h, weather Unknown, DSR-2 2.5 lost; attachment on wrong date, empty report and duplicate site/date reported | `proof/growth/2026-10-24-chrome-checklist/screens/F-04-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-04-tablet.png` |
| F-05 | PASS | PASS | Punch list: 1 open, 1 in progress, 1 closed; T1 10 days overdue and T2 unassigned reported; closure-needs-evidence rule stated | `proof/growth/2026-10-24-chrome-checklist/screens/F-05-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-05-tablet.png` |
| F-06 | PASS | PASS | Inspection test plan ITP-1: hold H1 dated released before completion and S2 done while hold unreleased are reported; work after hold blocked | `proof/growth/2026-10-24-chrome-checklist/screens/F-06-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-06-tablet.png` |
| F-07 | PASS | PASS | Checks > Evidence & exports > Inspection photos: added synthetic PNG shows name, Rev 1, SHA-256, caption, run/gate links, reorder/remove; no geolocation or capture time (known limit) | `proof/growth/2026-10-24-chrome-checklist/screens/F-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-07-tablet.png` |
| F-08 | PASS | PASS | As-built redlines: 4 redlines, 2 linked; R3 on superseded revision, R4 object not in drawing, R1/R2 conflict on wall-1 reported not merged | `proof/growth/2026-10-24-chrome-checklist/screens/F-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-08-tablet.png` |
| F-09 | PASS | PASS | Delivery receiving: TIMBER-90 ordered 100 delivered 105 rejected 5 accepted 100 Complete; NAIL-60 Short; unit mismatches reported not converted | `proof/growth/2026-10-24-chrome-checklist/screens/F-09-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-09-tablet.png` |
| F-10 | PASS | PASS | Crew timesheets: 36.75 h total, FRAME 35.25 h 1.135 per hour, PAINT Unknown; duplicate entry, 28 h day and GHOST code reported | `proof/growth/2026-10-24-chrome-checklist/screens/F-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-10-tablet.png` |
| F-11 | PASS | PASS | Site safety: P1 unacknowledged condition, W1 cannot rely on permit, W2 no covering permit, O1 10 days overdue, O2 high severity open reported | `proof/growth/2026-10-24-chrome-checklist/screens/F-11-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-11-tablet.png` |
| F-14 | PASS | PASS | Offline synchronisation: 5 pushes classified (not applied x2, conflict, stale nothing lost, rejected); both versions kept, no merge | `proof/growth/2026-10-24-chrome-checklist/screens/F-14-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/F-14-tablet.png` |
| H-06 | PASS | PASS | Plumbing worksheet result: copper 22 mm 10.01 m run ordered as 11 m, fall 0.5 m at 1 in 60 within minimum, Unknown for unsupplied fittings/insulation. Note: result tables overflow their card and are clipped at the right edge on desktop; raw issue codes (e.g. fluid-mismatch (...)) and unrounded numbers shown instead of sentences. | `proof/growth/2026-10-24-chrome-checklist/screens/H-06-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/H-06-tablet.png` |
| H-07 | PASS | PASS | Reference case RC-1 shows computed vs published flow, 16.67% flow difference and 99.9% head difference reported as outside 1% tolerance. Note: result tables overflow their card and are clipped at the right edge on desktop; raw issue codes (e.g. fluid-mismatch (...)) and unrounded numbers shown instead of sentences. | `proof/growth/2026-10-24-chrome-checklist/screens/H-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/H-07-tablet.png` |
| H-08 | FAIL | PASS | Desktop: outlet table Utilisation column and the outlet-over-capacity line are clipped by the right panel so the utilisation percent is not visible (tablet shows OUT-2 flow 1.5 vs capacity 1, 150%); expected the utilisation visible at both sizes. | `proof/growth/2026-10-24-chrome-checklist/screens/H-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/H-08-tablet.png` |
| H-10 | PASS | PASS | Process service: consumer CN-1 needs chilled water vs service heating water shown as Matches service No plus fluid-mismatch issue; design pressure/temperature columns partly clipped. Note: result tables overflow their card and are clipped at the right edge on desktop; raw issue codes (e.g. fluid-mismatch (...)) and unrounded numbers shown instead of sentences. | `proof/growth/2026-10-24-chrome-checklist/screens/H-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/H-10-tablet.png` |
| H-11 | FAIL | PASS | Desktop: support table clipped at Within maximum so bare pipe (30), insulation (12) and support count (10) columns are not visible; tablet shows all three separate plus support-count-disagrees (computed 10, designed 11). | `proof/growth/2026-10-24-chrome-checklist/screens/H-11-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/H-11-tablet.png` |
| H-13 | PASS | PASS | Riser R1 vs fixtures/runs/schematic table with run-diameter-disagrees (PR-1 riser 22 mm vs run 15 mm) and Overall: The representations disagree. Note: result tables overflow their card and are clipped at the right edge on desktop; raw issue codes (e.g. fluid-mismatch (...)) and unrounded numbers shown instead of sentences. | `proof/growth/2026-10-24-chrome-checklist/screens/H-13-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/H-13-tablet.png` |
| I-01 | PASS | PASS | Design > Architectural workspace > Load demonstration: CAD exchange bar shows Export DXF/Import DXF/Export IFC; DXF and IFC both downloaded (30 KB, 42 KB), buttons clear of assistant bar at tablet. | `proof/growth/2026-10-24-chrome-checklist/screens/I-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/I-01-tablet.png` |
| I-02 | BLOCKED | BLOCKED | Export DWG is disabled in the browser (tooltip: DWG conversion is available in the Windows desktop app); Exchange coverage text discloses it; native DWG roundtrip not testable in Chrome. | `proof/growth/2026-10-24-chrome-checklist/screens/I-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/I-02-tablet.png` |
| I-03 | PASS | PASS | Exported DXF has INSUNITS, LTYPE and LAYER tables, LINE/LWPOLYLINE/CIRCLE/ARC/TEXT entities and embedded XRAY_MODEL chunks; plain DXF without units is refused with a clear error. | `proof/growth/2026-10-24-chrome-checklist/screens/I-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/I-03-tablet.png` |
| I-04 | PASS | PASS | Exported IFC4 has project/site/building/storey, 3 IFCRELVOIDSELEMENT + 3 IFCRELFILLSELEMENT and 5 material layer set usages; no BCF in the UI (not reachable), IFC import absent as stated. | `proof/growth/2026-10-24-chrome-checklist/screens/I-04-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/I-04-tablet.png` |
| I-08 | PASS | PASS | Drawing sheets > Export sheet as PDF downloads A-101.pdf (A3 landscape, 1 page, 225 vector paths, title text; opened with PyMuPDF); fonts not embedded is a known limit. | `proof/growth/2026-10-24-chrome-checklist/screens/I-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/I-08-tablet.png` |
| I-09 | PASS | PASS | Door and window schedule CSV export: level name =SUM(1,1) is written as '=SUM(1,1) (formula neutralised); column typing not declared is a known limit. | `proof/growth/2026-10-24-chrome-checklist/screens/I-09-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/I-09-tablet.png` |
| I-10 | PASS | PASS | Project > Backups > Import backup of a backup with a tampered original plan reports: Original plan plan.svg failed metadata or SHA-256 verification; a backup missing the original says it must include every referenced original; nothing imported. | `proof/growth/2026-10-24-chrome-checklist/screens/I-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/I-10-tablet.png` |
| I-13 | PASS | PASS | Importing a DXF with no units shows Error: DXF must declare ... ($INSUNITS) and the design is unchanged; a valid import first shows Review design change with Cancel change, and cancelling leaves the design unchanged. | `proof/growth/2026-10-24-chrome-checklist/screens/I-13-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/I-13-tablet.png` |
| I-14 | PASS | PASS | DXF import review dialog reports 246 lines, 4 circles, 2 arcs, TEXT entities skipped and that vectors are references not inferred walls; Exchange coverage note present; no equivalent for DWG/IFC/PDF (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/I-14-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/I-14-tablet.png` |
| N-01 | PASS | PASS | Circuit identity section: 2 circuits listed, E-01 puts L2 on DB-2 vs DB-1, S-01 mentions unlisted L9, L2 on no schedule, each in a sentence. | `proof/growth/2026-10-24-chrome-checklist/screens/N-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/N-01-tablet.png` |
| N-02 | PASS | PASS | Load schedule: DB-1 C1,C2 connected 14 kW, demand Unknown (not zero) because C2 has no diversity factor. | `proof/growth/2026-10-24-chrome-checklist/screens/N-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/N-02-tablet.png` |
| N-03 | PASS | PASS | Voltage drop: C1 4 V 1.739% within 5% Yes; C2 40 V 17.391% No; disclaimer that within limit is not compliance. | `proof/growth/2026-10-24-chrome-checklist/screens/N-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/N-03-tablet.png` |
| N-05 | PASS | PASS | Lighting: R1 384 lux vs 300 Yes, R2 Unknown (utilisation not entered), R3 384 vs 400 No, each with a sentence. | `proof/growth/2026-10-24-chrome-checklist/screens/N-05-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/N-05-tablet.png` |
| N-06 | PASS | PASS | Earthing: conductor 1.5 mm2 below 2.5 minimum, electrode 12 ohm above 10, bond name gas vs Gas mismatch, each in a sentence. | `proof/growth/2026-10-24-chrome-checklist/screens/N-06-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/N-06-tablet.png` |
| N-07 | PASS | PASS | Board ways: DB-1 6 total, 1 used, 5 spare (2-6) and Board DB-1 way 1 is used by C1 and C2. | `proof/growth/2026-10-24-chrome-checklist/screens/N-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/N-07-tablet.png` |
| N-08 | PASS | PASS | Containment: R1 15.5 m + 2 m allowance = 17.5 m, R2 5 m, C1 22.5 m order 23 m, C2 17.5 m order 18 m. | `proof/growth/2026-10-24-chrome-checklist/screens/N-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/N-08-tablet.png` |
| N-12 | PASS | PASS | Solar/battery/EV: 630 V above 600 V inverter limit, DC:AC 1.12 shown not judged, battery 12.15 kWh usable, chargers 7.4 kW above 6 kW supply. | `proof/growth/2026-10-24-chrome-checklist/screens/N-12-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/N-12-tablet.png` |
| N-14 | PASS | PASS | Test records: Handover not complete, 0 of 2 required tests, 0.5 not at least 1, instrument due 2026-10-19 before the 2026-10-20 test, loop test has no result. | `proof/growth/2026-10-24-chrome-checklist/screens/N-14-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/N-14-tablet.png` |
| P-02 | PASS | PASS | Supplier research panel has Country and Supplier domain filters; with the search API intercepted (provider not configured, simulated result) the result header shows AU, supplier filter and search timestamp. | `proof/growth/2026-10-24-chrome-checklist/screens/P-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/P-02-tablet.png` |
| P-05 | PASS | PASS | Price book import review shows QA Supplier Pty, AUD, tax excluded, effective 2026-10-01 and source reference; pack size/stock/delivery not modelled (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/P-05-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/P-05-tablet.png` |
| P-06 | BLOCKED | BLOCKED | Pricing-unavailable per-line status (crmBridge) has no UI (only referenced by its unit test); related behaviour seen: price sheet rows with blank or POA rate are refused (Import blocked, no rates saved), not zeroed. | `proof/growth/2026-10-24-chrome-checklist/screens/P-06-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/P-06-tablet.png` |
| P-07 | PASS | PASS | With the API intercepted (simulated result) the result shows searched timestamp, country, supplier filter, request/provider job, source URLs and credits not reported; no live retrieval possible (not configured). | `proof/growth/2026-10-24-chrome-checklist/screens/P-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/P-07-tablet.png` |
| P-08 | PASS | PASS | Real search with no provider returns not-configured failure; panel says results are links only and Existing price books are unchanged; Library (1) and Priced worksheet (0) unchanged after all searches; no apply control exists. | `proof/growth/2026-10-24-chrome-checklist/screens/P-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/P-08-tablet.png` |
| P-09 | PASS | PASS | Real POST returns HTTP 503 not-configured with no key material in body or UI; status says set FIRECRAWL_API_KEY on the server; nominal credit estimate shown separately from reported usage. | `proof/growth/2026-10-24-chrome-checklist/screens/P-09-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/P-09-tablet.png` |
| P-10 | PASS | PASS | Simulated slow search then Cancel search shows Cancelled (cancelled), Existing price books are unchanged; a simulated 429 shows Rate limited, retry only by clicking Try again; seeded price book storage hash identical before/after. | `proof/growth/2026-10-24-chrome-checklist/screens/P-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/P-10-tablet.png` |
| PH-01 | PASS | PASS | Alteration schedule: assigned Demolished/New/Existing with references; counts update (7/1/1/1) and 2D plan and 3D show lifecycle colours with legend | `proof/growth/2026-10-24-chrome-checklist/screens/PH-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/PH-01-tablet.png` |
| Q-01 | BLOCKED | BLOCKED | Not found by name: Ctrl+K has no match for checklist/traceability/requirement; the A-Z register and path-check tool are repo tooling, not an app screen; only a static line 'Professional A-Z delivery checklist - 375 requirements across 68 industry profiles' on Checks > Evidence & exports was found. | `proof/growth/2026-10-24-chrome-checklist/screens/Q-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Q-01-tablet.png` |
| Q-02 | PASS | PASS | Walked Drawings, Takeoff, Design, Visualise, Estimate, Checks and their sub-tabs at both sizes in a fresh empty project with 0 console/page errors; npm run smoke:screens itself was not run. | `proof/growth/2026-10-24-chrome-checklist/screens/Q-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Q-02-tablet.png` |
| Q-03 | BLOCKED | BLOCKED | Not found by name: Ctrl+K has no match for screenshot/diff/proof beyond Evidence & exports; code-diff plus PNG proof is repo tooling, not an app screen. | `proof/growth/2026-10-24-chrome-checklist/screens/Q-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Q-03-tablet.png` |
| Q-04 | PASS | PASS | Checks > Review issues shows 'Design model check: No problems found in 5 walls and 2 rooms' for the demo design with the geometry-only disclaimer; problem cases (duplicate/overlap/open room) not exercised. | `proof/growth/2026-10-24-chrome-checklist/screens/Q-04-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Q-04-tablet.png` |
| Q-07 | PASS | PASS | Exported the evidence manifest then renamed the project: Evidence & exports listed it with SHA-256 and 'Out of date: made from project record revision 1; it is now revision 2'; later showed 5 exports all out of date after edits. | `proof/growth/2026-10-24-chrome-checklist/screens/Q-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Q-07-tablet.png` |
| Q-10 | PASS | PASS | Issue a drawing set with Checked by + Declared limitations: review states 'Checked by A. Checker (synthetic) (typed, not verified). Declared limitations: ...'; Issue purpose box was prefilled so typing gave 'For constructionFor design review' (cosmetic). | `proof/growth/2026-10-24-chrome-checklist/screens/Q-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Q-10-tablet.png` |
| Q-11 | BLOCKED | BLOCKED | Not found by name: reproducing a build from hashes is not an app feature (known limit). Only in-app hash evidence seen is SHA-256 of plan and each export on Evidence & exports (screenshot), so the release-stage claims could not be walked. | `proof/growth/2026-10-24-chrome-checklist/screens/Q-11-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Q-11-tablet.png` |
| Q-12 | PASS | PASS | Seeded hostile bytes into 10 xray:* stores of a fresh project and reloaded: Drawings, Takeoff, Design, Estimate, Checks all render with 0 errors; price books says 'Saved price books could not be read. They are preserved; saving is blocked.' and a recovery copy key exists. | `proof/growth/2026-10-24-chrome-checklist/screens/Q-12-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Q-12-tablet.png` |
| Q-14 | BLOCKED | BLOCKED | Not found by name: verified/partial/gap state badges live in the generated A-Z register page (planning/professional-coverage), which the app does not serve (planning/whats-left.html is 404); Ctrl+K has no match for status/coverage/A-Z. | `proof/growth/2026-10-24-chrome-checklist/screens/Q-14-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Q-14-tablet.png` |
| R-01 | PASS | PASS | Design > Architectural workspace live 3D: mouse-drag orbit and wheel zoom both change the view at both sizes; on tablet the Lifecycle legend covers the upper half of the small (~320px) 3D canvas. | `proof/growth/2026-10-24-chrome-checklist/screens/R-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/R-01-tablet.png` |
| R-02 | PASS | PASS | Walk-through opens 'Pick your walkthrough starting point' floor plan, Start walking here, then WASD and mouse-look move inside the building at both sizes; Fly toggles; on desktop the Lifecycle legend overlaps the mode toolbar so the third button (Capture mouse) is partly hidden. | `proof/growth/2026-10-24-chrome-checklist/screens/R-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/R-02-tablet.png` |
| R-04 | PASS | PASS | Saved view stored at 156% zoom, zoomed out to 33%, Open restored 156% (Takeoff > Measure > Saved views); no discipline/phase visibility control exists (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/R-04-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/R-04-tablet.png` |
| R-05 | PASS | PASS | Visualise > 3D viewer > Authored design (mounted with the app tool function show_design_in_model, no UI button): clicking the roof opens Drawing evidence 'Main roof - roof - inferred', 'Designed in the X-Ray Architectural workspace; no source drawing', Authored design unverified; opening a source page region is not available (known limit); at 1280x800 the 3D canvas is only ~160px tall. | `proof/growth/2026-10-24-chrome-checklist/screens/R-05-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/R-05-tablet.png` |
| R-06 | PASS | PASS | Demo design 3D shows a hip roof with eaves overhang, fascia and gutter and walls with no floating faces or double surfaces from the orbit angles tried; on tablet the legend covers part of the roof. | `proof/growth/2026-10-24-chrome-checklist/screens/R-06-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/R-06-tablet.png` |
| R-07 | PASS | PASS | Visual settings: Terracotta palette and Sunset background were chosen, page reloaded, design remounted and both persisted (#BD6950, sunset) in the 3D view; render export matching the camera not exercised (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/R-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/R-07-tablet.png` |
| R-08 | PASS for the locked-scale route, see Re-walk 3 | PASS for the locked-scale route, see Re-walk 3 | Re-walked after ea6ccbe2: a scale locked in Takeoff now reaches the tracer and the model builds (see Re-walk 3). The first-walk BLOCKED reason (HTTP 422, no verified drawing scale) no longer applies to a plan with a locked scale. Record camera and note recording were not re-walked. |
| R-14 | PASS | PASS | Renders surface: keyboard Tab focus shows a 2px solid outline, DOM audit found 0 unlabeled buttons/inputs/selects, text legible at both sizes; image/video export not exercised (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/R-14-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/R-14-tablet.png` |
| S-01 | PASS | PASS | Estimate > Costs & pricing > Industry worksheets > Structural: model connectivity reports '4 nodes, 3 members, 1 connected part. Total member length: 12', M1 3, M2 4, M3 5, 'Model member M4 names node ZZ ... left out', 'Node D is not used by any member'. | `proof/growth/2026-10-24-chrome-checklist/screens/S-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/S-01-tablet.png` |
| S-02 | PASS | PASS | Member schedule: UC 3 members 7.5 m order 8 m 175.5 kg, PFC 1 member 4 m order 4 m mass Unknown, total mass Unknown, 'No issues reported by this check'. | `proof/growth/2026-10-24-chrome-checklist/screens/S-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/S-02-tablet.png` |
| S-03 | PASS | PASS | Load combinations: C1 = 1.2x10 + 1.5x(-3) = 7.5 kN, C2 Unknown because it names ZZ, and 'Load case LL is not used by any combination'. | `proof/growth/2026-10-24-chrome-checklist/screens/S-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/S-03-tablet.png` |
| S-13 | PASS | PASS | Bar schedule: 12 mm 13 bars 27.3 m order 28 m 24.242 kg, 16 mm 2 bars 6 m mass Unknown, total Unknown, 'Bar B3 is 16 mm, which has no mass per metre'. | `proof/growth/2026-10-24-chrome-checklist/screens/S-13-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/S-13-tablet.png` |
| SO-01 | PASS | PASS | Fence run (Colorbond/Good Neighbour) in Estimate shows Fencing bay layout with Full bays + terminal cut / Equal bays selector; both options switch (needs estimator name) | `proof/growth/2026-10-24-chrome-checklist/screens/SO-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/SO-01-tablet.png` |
| T-01 | PASS | PASS | Three-sheet synthetic PDF: scale bar locked per sheet (1 unit = 0.025 m, 0.05 m on sheet 3); after reload sheet 3 still shows LOCKED 1 unit = 0.05 m; rotate buttons are disabled once locked, so rotation-then-reload was not walked. | `proof/growth/2026-10-24-chrome-checklist/screens/T-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-01-tablet.png` |
| T-02 | PASS | PASS | Picking the same point twice for the scale gives 'Calibration needs attention: Calibration points must be distinct in document space.' and the sheet stays uncalibrated; anisotropic scans not representable (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/T-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-02-tablet.png` |
| T-03 | PASS | PASS | Calibrated each sheet from its printed bar and measured with real mouse clicks: Boundary fence 32.50+25.00+47.50 = 105.00 m, Floor slab 62.50+37.50 = 100.00 m2, Slab edge 57.50 m, Posts 9 ea, matching the fixture geometry and the summary CSV; on desktop the items table is cramped and its Remove button is clipped at the right edge. | `proof/growth/2026-10-24-chrome-checklist/screens/T-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-03-tablet.png` |
| T-04 | PASS | PASS | Add deduction (opening) on the 62.50 m2 room area: net area drops to 58.13 m2 (62.50 - 4.375), 1 deduction; a second opening overlapping the first is refused with 'Holes must not overlap, touch, or contain one another; deduct each opening once.' | `proof/growth/2026-10-24-chrome-checklist/screens/T-04-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-04-tablet.png` |
| T-05 | PASS | PASS | Area classified Roof plane with pitch 30 deg, rise direction and source reference shows Projected net area 58.13 m2 and True roof surface 67.12 m2 (58.13/cos30); unknown slope gives projected only; volume basis not separately exercised. | `proof/growth/2026-10-24-chrome-checklist/screens/T-05-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-05-tablet.png` |
| T-07 | PASS | PASS | Design > Architectural workspace > Materials & cost > Assembly breakdown lists 7 elements, 9 material lines, 19 unresolved; Wall 1 expands to Brickwork 110 mm, net 21.075 m2, volume 2.318 m3, assumptions and Unresolved lines (no density, no rate). | `proof/growth/2026-10-24-chrome-checklist/screens/T-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-07-tablet.png` |
| T-08 | PASS | PASS | Two count markers placed 1 px apart on an item give 'Overlap and duplicate review: Mark 11 and Mark 10 ... almost exactly the same spot (within about 2 mm)' with Both are distinct / Exclude either; unresolved markers stay out of the total. | `proof/growth/2026-10-24-chrome-checklist/screens/T-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-08-tablet.png` |
| T-09 | PASS | PASS | Source drawing register Compare quantities (P1 vs P2, both coverage-confirmed) lists added, removed, changed and unchanged items with signed differences and both SHA-256s; NOTE the stored fixture markers 1 unit apart tripped the T-08 overlap gate ('Resolve every overlapping measurement before comparing') which cannot be resolved for superseded issue P1 from Takeoff (measurement paused), so I spread the fixture markers (seeded synthetic storage) to complete it. | `proof/growth/2026-10-24-chrome-checklist/screens/T-09-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-09-tablet.png` |
| T-10 | PASS | PASS | Open region on a measurement opens its page, selects and highlights the geometry (Run 01 on page 1 on desktop; marker 9 on page 3 with a red ring on tablet) with status 'Showing source region on page 3 - current revision verified.' | `proof/growth/2026-10-24-chrome-checklist/screens/T-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-10-tablet.png` |
| T-11 | PASS | PASS | Boundary fence with waste 10% and pack 6 m: net 105.00 m, with waste 115.50 m, line 'Buy 20 x 6.00 m = 120.00 m (4.50 m left over)'; summary CSV has PackSize 6, PacksToBuy 20, PurchasedQuantity 120, SurplusQuantity 4.5. | `proof/growth/2026-10-24-chrome-checklist/screens/T-11-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-11-tablet.png` |
| T-12 | PASS | PASS | Assembly breakdown line states 'Origin: Model-derived from authored geometry, design revision 2 - Not in the material register yet'; header shows 'Register: 9 not synced - 0 out of date - 0 review pending - 0 reviewed' with Refresh register status; Sync button present but not pressed. | `proof/growth/2026-10-24-chrome-checklist/screens/T-12-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-12-tablet.png` |
| T-13 | PASS | PASS | Downloaded both CSVs: per-sheet rows (32.5, 25, 47.5) sum to the item total 105 with waste 10 and order 115.5, evidence CSV declares 'Totals round to 0.001 after aggregation'; the screenshot shows only the download buttons (file contents were checked separately). | `proof/growth/2026-10-24-chrome-checklist/screens/T-13-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/T-13-tablet.png` |
| U-01 | PASS | PASS | Settings > Layout shows Everyone/Architect/Estimator with sentences; choosing Estimator then reload opens Estimate > Costs & pricing (verified at both sizes). | `proof/growth/2026-10-24-chrome-checklist/screens/U-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/U-01-tablet.png` |
| U-02 | PASS | PASS | Ctrl+K opens Commands list; typing price shows Estimate: Costs & pricing; Keyboard shortcuts list (Ctrl+K, 1-9, L, A...) opens. | `proof/growth/2026-10-24-chrome-checklist/screens/U-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/U-02-tablet.png` |
| U-03 | PASS | PASS | Left 440/right 600 saved on 1920 wide then restored at 1280: drawing column 560 px, no horizontal overflow; 440 rail returns at 1920 (tablet stacks single column, no overflow). | `proof/growth/2026-10-24-chrome-checklist/screens/U-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/U-03-tablet.png` |
| U-04 | PASS | PASS | Synthetic 13-page PDF opens in Takeoff; Next Page x12 took 278-410 ms (desktop) and 323-494 ms (tablet) each; page 13 of 13 reached. | `proof/growth/2026-10-24-chrome-checklist/screens/U-04-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/U-04-tablet.png` |
| U-05 | FAIL | FAIL | Every Tab stop had a focus ring, but a focused Resize header handle shows only a 1px black hairline (computed ::after height 1px #000, outline none), expected a 3px blue accent bar; CSS rule at adjustableTopRow.css line 77 overrides line 76 (same specificity). | `proof/growth/2026-10-24-chrome-checklist/screens/U-05-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/U-05-tablet.png` |
| U-06 | PASS | PASS | Touch taps: Open drawing, Estimate, Design > Architectural workspace; no horizontal overflow or clipped controls; Live 3D, Roof, All levels toggles are 24 px tall. Playwright touch emulation only. | `proof/growth/2026-10-24-chrome-checklist/screens/U-06-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/U-06-tablet.png` |
| U-08 | PASS | PASS | AI layout Generate shows Cancel; Cancel gives 'AI layout cancelled. Your design is unchanged.' and Generate re-enabled. Provider endpoint was stubbed (slow response) because no key is configured. | `proof/growth/2026-10-24-chrome-checklist/screens/U-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/U-08-tablet.png` |
| U-09 | PASS | PASS | Takeoff Add item with name and pack size 0 shows 'Not changed - A stock length or pack size must be greater than 0.' and keeps the typed name and 0 in the form. Price-sheet tax -5 form not walked. | `proof/growth/2026-10-24-chrome-checklist/screens/U-09-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/U-09-tablet.png` |
| U-11 | PASS | PASS | Calibrated synthetic SVG (0.1 m/unit), traced run 20.00 m; changed theme to Charcoal, menu widths, opened Measurement, reloaded: runs, locked scale and job revision identical. | `proof/growth/2026-10-24-chrome-checklist/screens/U-11-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/U-11-tablet.png` |
| U-13 | PASS | PASS | New project opens on Drawings with 'How a job goes in X-Ray' card: 'This project starts empty. Nothing you see is an example', five steps with Go there buttons (a Go there click lands on Checks). | `proof/growth/2026-10-24-chrome-checklist/screens/U-13-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/U-13-tablet.png` |
| V-01 | PASS | PASS | Project > Backups: saved named backup 'Milestone one' at job revision 2 (revision rose from 1 after opening a drawing), verified contents listed with Review restoration; no browsable history (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/V-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/V-01-tablet.png` |
| V-03 | PASS | PASS | Downloaded backup package, in a fresh browser profile imported it, Review restore impact lists per-record replace/add/preserve incl. original plan syn.svg and recovery copy note; restore button present. Named-recipient acceptance not tested (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/V-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/V-03-tablet.png` |
| V-10 | PASS | PASS | Second window shows 'Project is currently open in another window (Read-Only Mode)' with Take Over Session; after takeover the first window flips to read-only. No live collaboration (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/V-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/V-10-tablet.png` |
| X-02 | PASS | PASS | Stored project record set to schemaVersion 99 then reload: 'Your saved project has been preserved ... Unsupported project schema version 99; expected 2.' editing paused, stored bytes unchanged. | `proof/growth/2026-10-24-chrome-checklist/screens/X-02-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/X-02-tablet.png` |
| X-06 | PASS | PASS | Takeoff > Quantities & components > Project material takeoff shows 'AI review needs a PDF registered under Source documents: open a drawing, then Register active drawing.' above the Materials/AI review tabs. | `proof/growth/2026-10-24-chrome-checklist/screens/X-06-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/X-06-tablet.png` |
| X-07 | PASS | PASS | AI layout Generate shows 'Review before applying' with 'Current design, unchanged - 5 walls' beside 'Proposed replacement for this level', assumptions, Apply and Discard. Layout service stubbed with a synthetic layout. | `proof/growth/2026-10-24-chrome-checklist/screens/X-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/X-07-tablet.png` |
| X-08 | PASS | PASS | Assistant settings > Speak instructions / Stop recording: transcript 'Draw one wall at 3000 mm' appears in the composer with 'Speech added to your instructions. Review them...'; 0 messages sent. Fake mic and stubbed transcription service; undo/receipt not re-walked. | `proof/growth/2026-10-24-chrome-checklist/screens/X-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/X-08-tablet.png` |
| X-10 | BLOCKED | BLOCKED | Protection only visible when a provider returns a key; dev server has no MINIMAX_API_KEY (GET /api/minimax-ai says not configured) and the proof harness needs its own server with a stub upstream and key. Screenshot is the assistant panel showing the not-configured error. | `proof/growth/2026-10-24-chrome-checklist/screens/X-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/X-10-tablet.png` |
| X-11 | PASS | PASS | Assistant settings > Cost reporting: AUD, 10 per million, source 'Synthetic test rate' saved; task shows '3,702 tokens reported by the provider / AUD 0.0371 at AUD 10 per million tokens (Synthetic test rate)'; with no rate it shows tokens only. Provider was a fixture. | `proof/growth/2026-10-24-chrome-checklist/screens/X-11-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/X-11-tablet.png` |
| X-12 | PASS | PASS | Assistant 'Draw design elements' prompt shows Allow once, Allow for this chat and Deny all inside the viewport at both sizes; Deny leaves the stored design byte-identical. Provider was a fixture. | `proof/growth/2026-10-24-chrome-checklist/screens/X-12-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/X-12-tablet.png` |
| X-13 | PASS | PASS | After a message, Work packet shows 'Instructions in force: operating manual fc69a8b3f4a5 - xray.internal-draft/1 - xray.workflow/1 - minimax' and an Export task record button (provider was a fixture; its generic reply left the packet 'blocked'). | `proof/growth/2026-10-24-chrome-checklist/screens/X-13-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/X-13-tablet.png` |
| X-14 | PASS | PASS | Assistant settings > Provider connection > Refresh connection: 'MiniMax is not configured...' status Connection needed; sending a message shows the failure in chat. Recovery path (provider up) not walked on the real server. | `proof/growth/2026-10-24-chrome-checklist/screens/X-14-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/X-14-tablet.png` |
| Z-01 | BLOCKED | BLOCKED | Release pipeline hashes, commit and drift checks are not browser-visible; only Settings > About this build shows 'Latest verified build 8e14ac427997'. Screenshot is that panel. | `proof/growth/2026-10-24-chrome-checklist/screens/Z-01-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Z-01-tablet.png` |
| Z-03 | BLOCKED | BLOCKED | Offline cold start of the packaged/installed Windows app cannot be driven in Chrome; Settings > About this build states Installed application: Not verified. Screenshot is that panel. | `proof/growth/2026-10-24-chrome-checklist/screens/Z-03-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Z-03-tablet.png` |
| Z-04 | BLOCKED | BLOCKED | Only the dev server is running; no built site to compare. Settings > About this build says Web app: Verified for the declared journeys only. Screenshot is that panel. | `proof/growth/2026-10-24-chrome-checklist/screens/Z-04-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Z-04-tablet.png` |
| Z-07 | PASS | PASS | Imported the backup into a fresh Chrome profile, Review restore impact, Restore this snapshot and reload, Open workspace: syn.svg drawing and job revision 2 restored with source binary. A fresh profile is not a clean machine (known limit). | `proof/growth/2026-10-24-chrome-checklist/screens/Z-07-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Z-07-tablet.png` |
| Z-08 | PASS | PASS | Hostile provider error echoing Bearer token, sk- key and api_key: assistant error and AI layout error show [redacted] for each credential, prompt text kept; no credential in page text, storage or URL. Provider endpoints stubbed. | `proof/growth/2026-10-24-chrome-checklist/screens/Z-08-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Z-08-tablet.png` |
| Z-09 | PASS | PASS | A 101 MiB .pdf is refused: 'big.pdf is larger than the 100 MB plan limit'; text file named bad.pdf refused: 'has a .pdf extension but has unrecognised file contents'; no document added, page responsive. Storage-full case not re-run. | `proof/growth/2026-10-24-chrome-checklist/screens/Z-09-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Z-09-tablet.png` |
| Z-10 | PASS | PASS | Schema-1 record with localStorage filled: 'The migration audit could not be recorded, so the legacy project was not upgraded. This browser storage is full...' header 'Save needs attention'; original v1 bytes untouched, no v2 record. Edit triggered via store, not typing. | `proof/growth/2026-10-24-chrome-checklist/screens/Z-10-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Z-10-tablet.png` |
| Z-12 | BLOCKED | BLOCKED | Proof expiry is the CLI npm run proof:expiry, not a browser screen; nothing to drive in Chrome. Screenshot is a placeholder (Settings > About this build). | `proof/growth/2026-10-24-chrome-checklist/screens/Z-12-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Z-12-tablet.png` |
| Z-13 | PASS | PASS | Settings > About this build shows 'Latest verified build 8e14ac427997', What it delivers, platform table (Windows packaged exe Verified, Web app declared journeys only, Installed application Not verified, macOS and Linux Not tested) and Known limits. | `proof/growth/2026-10-24-chrome-checklist/screens/Z-13-desktop.png` | `proof/growth/2026-10-24-chrome-checklist/screens/Z-13-tablet.png` |

## Re-walk after fixes (fresh dev server on port 8097, commit 3b02cc83, evidence only)

Re-walked in installed Chrome with a fresh profile per run, real keyboard, mouse and wheel input. No source was changed.

| Row | Desktop | Tablet | What I saw | Captures |
|---|---|---|---|---|
| U-05 | PASS | PASS | Tab reaches "Resize header"; its ::after is now 3px tall, colour rgb(11, 95, 134) (#0b5f86), 1px from the top, full width: a blue accent bar, not the 1px black hairline. Contrast part of the row still not checked. | `proof/growth/2026-10-24-chrome-checklist/screens/U-05-rewalk-desktop.png`, `proof/growth/2026-10-24-chrome-checklist/screens/U-05-rewalk-tablet.png` (zoomed: `U-05-rewalk-desktop-zoom.png`, `U-05-rewalk-tablet-zoom.png`) |
| Q-10 | PASS | PASS | Issue purpose starts as "For construction"; clicking it and typing "For tender" gives exactly "For tender" (replaced, no doubling), 0 page errors. | `proof/growth/2026-10-24-chrome-checklist/screens/Q-10-rewalk-desktop.png`, `proof/growth/2026-10-24-chrome-checklist/screens/Q-10-rewalk-tablet.png` |
| H-08 | PASS | not re-walked | Outlet table now fits the column: OUT-2 flow 1.5, capacity 1, utilisation 150, within capacity No, "1 over capacity" and the outlet-over-capacity line all visible without scrolling. | `proof/growth/2026-10-24-chrome-checklist/screens/H-08-rewalk-desktop.png` |
| H-11 | PASS with note | not re-walked | The support table now sits in a horizontal scroller (scrollWidth 795 in a 496px box, overflow-x auto). First screen shows Run to Within maximum only; after a real mouse-wheel scroll the Bare pipe 30, Insulation 12, Support count 10, Designed count 11 and Counts agree No columns are reachable. Note: nothing on screen hints that the table scrolls. | `proof/growth/2026-10-24-chrome-checklist/screens/H-11-rewalk-desktop.png`, `proof/growth/2026-10-24-chrome-checklist/screens/H-11-rewalk-desktop-scrolled.png` |

The first-walk results above for these four rows are kept as the record of what was seen before the fixes (14c9fbc4/99e1128f, d087bd09, 2ed496a1).

## Re-walk 2 (fresh dev server on port 8096, commit efa5ea45, evidence only)

Installed Chrome, fresh profile per run, real keyboard, mouse and wheel input (U-06 uses Playwright touch emulation). No source was changed.

| Row | Desktop | Tablet | What I saw | Captures |
|---|---|---|---|---|
| C-14 | PASS | PASS | Two walls drawn; Exact entry field emptied and focused: Ctrl+Z took the design from 2 walls to 1 with the field still focused, Ctrl+Y restored 2. With "1234" typed in the field, Ctrl+Z reverted the typed text (field back to empty) and left the walls at 2, so typed text keeps its own undo. 0 page errors. | `proof/growth/2026-10-24-chrome-checklist/screens/C-14-rewalk-undo-from-empty-desktop.png`, `proof/growth/2026-10-24-chrome-checklist/screens/C-14-rewalk-undo-from-empty-tablet.png`, `proof/growth/2026-10-24-chrome-checklist/screens/C-14-rewalk-desktop.png`, `proof/growth/2026-10-24-chrome-checklist/screens/C-14-rewalk-tablet.png` |
| R-01 | PASS | PASS with note | Orbit: the Lifecycle legend is a strip along the bottom of the 3D canvas and no longer overlaps the Orbit/Fly/Walk-through toolbar (measured: no rectangle overlap at either size; legend about 19 percent of canvas height on desktop, 24 percent on tablet). Orbit and wheel zoom work. Tablet note: at this page scroll the legend's counts row sits under the fixed Live assistant bar. | `proof/growth/2026-10-24-chrome-checklist/screens/R-01-rewalk-orbit-desktop.png`, `proof/growth/2026-10-24-chrome-checklist/screens/R-01-rewalk-orbit-tablet.png` |
| R-02 | PASS | PASS with note | Walk-through (pick a start point in the Studio, Start walking here, W key): toolbar including Capture mouse is fully visible and clear of the legend; hint strip and legend sit at the bottom. Tablet note as for R-01 (legend counts row under the fixed Live assistant bar). | `proof/growth/2026-10-24-chrome-checklist/screens/R-02-rewalk-walk-desktop.png`, `proof/growth/2026-10-24-chrome-checklist/screens/R-02-rewalk-walk-tablet.png` |
| R-06 | PASS | PASS | Orbit view of the demonstration design shows the hip roof, eaves and walls clear of the toolbar; the legend no longer covers the roof. | `proof/growth/2026-10-24-chrome-checklist/screens/R-06-rewalk-orbit-desktop.png`, `proof/growth/2026-10-24-chrome-checklist/screens/R-06-rewalk-orbit-tablet.png` |
| U-06 | PASS | PASS | Tap-only: Open drawing, Estimate, Design > Architectural workspace: no horizontal overflow and no clipped controls at either size; Live 3D, Roof and All levels toggles 24 px tall (checklist expects at least 24). Playwright touch emulation only. | `proof/growth/2026-10-24-chrome-checklist/screens/U-06-rewalk-design-desktop.png`, `proof/growth/2026-10-24-chrome-checklist/screens/U-06-rewalk-design-tablet.png` |
| H-11 | (see re-walk 1) | PASS with note | The support table is in a horizontal scroller (scrollWidth 795 in a 726 px box): the Designed count header is cut off at the right edge and Counts agree is reachable only by scrolling. After a wheel scroll all columns show. No visible scroll cue. | `proof/growth/2026-10-24-chrome-checklist/screens/H-11-rewalk-tablet.png`, `proof/growth/2026-10-24-chrome-checklist/screens/H-11-rewalk-tablet-scrolled.png` |
| T-03 | PASS with note | PASS | Three-sheet synthetic PDF, scale bar locked per sheet, measured with mouse clicks: Boundary fence 105.00 m (32.50 + 25.00 + 47.50), Floor slab 100.00 m2, Slab edge 57.50 m, Posts 9 ea. Desktop: the items table now scrolls inside its column (780 px table in a 564 px box); Remove is reachable after a wheel scroll but is off screen at first and nothing signals the scroll. Tablet: the table fits and Remove is visible. 0 page errors. | `proof/growth/2026-10-24-chrome-checklist/screens/T-03-rewalk-desktop.png`, `proof/growth/2026-10-24-chrome-checklist/screens/T-03-rewalk-desktop-scrolled.png`, `proof/growth/2026-10-24-chrome-checklist/screens/T-03-rewalk-tablet.png`, `proof/growth/2026-10-24-chrome-checklist/screens/T-03-rewalk-tablet-scrolled.png` |

## Re-walk 3: plan trace uses the scale locked in Takeoff (commit 784884a8, existing dev server on port 8080, evidence only)

Fresh Chrome profile per run, real mouse clicks, desktop 1280x800 and tablet 834x1112. No dev server started; the running one serves the current tree. Network requests to /api/plan-trace were recorded.

| Case | Desktop | Tablet | What the screen said | Captures |
|---|---|---|---|---|
| A. Synthetic-Unscaled-Plan.pdf, scale 10 m locked on the bar near the top, then Visualise | PASS | PASS | Request carried scales [{page 1, mmPerPt about 25.0, "locked in Takeoff"}]; tracer answered 200 with 8 wall runs, 3 openings, 12 source-linked objects. Viewer showed the wireframe building and "locked in Takeoff verified calibration". The notice says "that scale was locked by you in Takeoff, not detected or verified by the X-Ray engine". Wall framing reported "No wall in this trace could be framed" (known, separate). | screens/R-08-rewalk-A-unscaled-desktop-1-locked.png, screens/R-08-rewalk-A-unscaled-desktop-2-visualise.png, screens/R-08-rewalk-A-unscaled-tablet-2-visualise.png |
| B. Synthetic-T03-Sheet-Set.pdf, scale locked (25 mm per point sent), then Visualise | PASS (honest geometry message) | PASS (honest geometry message) | Request carried the locked scale; tracer answered HTTP 422 "No calibrated plan sheet produced traceable wall geometry. The 2D source drawing remains available." The viewer shows that message and the 2D source lines, not the scale refusal. Note: the line above it still reads "To build one, lock this sheet's scale under Takeoff, then press Regenerate from current PDF" although the scale is already locked, which is misleading. | screens/R-08-rewalk-B-t03-locked-desktop-2-visualise.png, screens/R-08-rewalk-B-t03-locked-tablet-2-visualise.png |
| C. engine/fixtures/residential-ruffles-seeka.pdf, no lock | NOT CONFIRMED | NOT CONFIRMED | No request to /api/plan-trace was made at all (0 requests, also after visiting Takeoff and after pressing Regenerate from current PDF). The viewer showed "No automatic 3D plan model is available yet. Set and verify the scale in Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed." The page 1 Takeoff text read "This sheet has no vector lines to snap to (it may be a scan)". The request gate (planTraceGate.ts, unchanged by ea6ccbe2) only sends a trace once a scale is locked or a printed scale candidate has been detected, and none was detected on the sheets I opened (page 1; I could not select sheet 6 by a sheet-list button). So I could not show this PDF building without locking through the UI; I did not establish whether it ever did before. | screens/R-08-rewalk-C-engine-scaled-desktop-2-visualise.png, screens/R-08-rewalk-C-engine-scaled-tablet-2-visualise.png |

## Re-walk 4: T-09 overlap route and electrical CSV imports (commit c7bc6dff, existing dev server on port 8080, evidence only)

Fresh Chrome profile per run, real mouse clicks and a real file chooser, desktop 1280x800 and tablet 834x1112. Files are synthetic CSVs I wrote (in the scratchpad, not the repo).

| Row | Desktop | Tablet | What I saw | Captures |
|---|---|---|---|---|
| T-09 | PASS | PASS | On the earlier issue P1 the refusal reads: "Coverage review unavailable: This earlier issue has overlapping measurements that still need review, and Takeoff is paused while it is not the current issue. Set it as the current issue in the register, review the overlaps in Takeoff, then set the right issue current again." It is readable at both sizes (about 280 px wide column on tablet, full sentences, not one character per line). The route works with real clicks: Set as current issue on P1, Review in Measure, 4 overlap pairs reviewed as distinct, then P2 set current and 2 pairs reviewed; Compare quantities then runs and lists added, removed, changed and unchanged items (New divider +3 m, Boundary fence +2 m, New fixtures +2 ea, Removed return -4 m, Removed fixtures -3 ea, Yard area +4 m2, Yard perimeter +2 m). Takeoff on P1 while it is not current still offers no overlap review, which is the dead end the message now explains. | screens/T-09-rewalk-01-refusal-desktop.png, screens/T-09-rewalk-01-refusal-tablet.png, screens/T-09-rewalk-02-p1-reviewed-desktop.png, screens/T-09-rewalk-02-p1-reviewed-tablet.png, screens/T-09-rewalk-03-comparison-desktop.png, screens/T-09-rewalk-03-comparison-tablet.png |
| N-01 mentions CSV | PASS | PASS | Bad file (blank circuit on line 3, blank board on line 4): refused with the two lines named and "Nothing was imported, so a partly read file cannot be mistaken for a whole one." Good file: "Imported 3 mentions from mentions-good.csv. Each keeps its file and line as its source...". Repeat import of the same file: refused line by line as already imported, nothing added. | screens/csv-rewalk-N-01-mentions-<size>-1-bad.png, -2-good.png, -3-repeat.png |
| N-02 and N-07 load schedule CSV | PASS | PASS | Bad file (blank load on line 3, way Unknown on line 4): refused with both lines named, "A blank is not taken as zero". Good file: "Imported 2 circuit loads and ways from loads-good.csv". Repeat: refused as already imported. | screens/csv-rewalk-N-02-loads-<size>-1-bad.png, -2-good.png, -3-repeat.png |
| N-07 boards CSV | PASS | PASS | Bad file (blank ways, Unknown ways): refused, lines 3 and 4 named. Good: "Imported 2 boards from boards-good.csv". Repeat: refused as already imported. | screens/csv-rewalk-N-07-boards-<size>-1-bad.png, -2-good.png, -3-repeat.png |
| N-08 containment CSV | PASS | PASS | Bad file (blank length, Unknown length): refused, lines 3 and 4 named, "Unknown is never turned into zero". Good: "Imported 2 routes and 2 segments from containment-good.csv". Repeat: refused, routes R1 and R2 already in the list. Note: my first good file had an allowance of 0 and the app refused it ("neither blank nor a plain number greater than zero"); a blank allowance means none supplied. | screens/csv-rewalk-N-08-containment-<size>-1-bad.png, -2-good.png, -3-repeat.png |
| N-14 test results CSV | PASS | PASS | Bad file (blank value, value Unknown): refused, lines 2 and 3 named, "Unknown is never turned into zero". Good: "Imported 2 test results from tests-good.csv". Repeat: refused, results named tests-good:line 2 and 3 already in the list. | screens/csv-rewalk-N-14-tests-<size>-1-bad.png, -2-good.png, -3-repeat.png |

Not done: after the imports I pressed Calculate electrical draft and the app answered "Test records: enter at least one required test before listing results or instruments." I did not add a required test, so I did not walk the calculated sections on the imported data in this pass. The import behaviour itself (refuse bad, import good, refuse repeat) passed for all five files at both sizes.

## Re-walk 5: U-13, T-03 scroll cue, tablet 3D legend, Q-07 CAD exports, electrical imports calculated (commit 0a52aa6f, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profiles, real mouse, keyboard, wheel and file chooser input. U-13 and Q-07 were run by copying the rows' own browser harnesses (U-13 dismiss, Q-07 CAD exports) into the scratchpad and running them against the live server with outputs redirected, so their asserts ran on the current tree; the other three were driven by my own scripts.

| Row | Desktop | Tablet | What I saw | Captures |
|---|---|---|---|---|
| U-13 | PASS | PASS | Getting started card on a first visit with Hide this card (nothing stored). Hide: replaced by the one-line note "The getting started card is hidden on this browser. Show getting started again" and the choice stored. Reload: still hidden. Show getting started again: card back, nothing stored, shown after a reload. A damaged stored value ("true" instead of "1") shows the card. When the browser cannot save the choice the note says it holds for this visit only. 0 page errors. | screens/U-13-rewalk-01-card-with-hide-<size>.png, U-13-rewalk-02-hidden-note-<size>.png, U-13-rewalk-03-not-saved-<size>.png |
| T-03 scroll cue | PASS | PASS with note | Desktop: the items table (780 px) scrolls inside a 564 px column; the text "More columns to the right. Scroll sideways to see them." and an edge shadow show, and the cue is gone after scrolling right; Remove is reachable. Tablet: the table (780 px) is 2 px wider than its 778 px box, all columns including Remove are fully visible, yet the cue shows (shadow plus text), so it appears when nothing is really hidden. Cue gone after scrolling right at both sizes. | screens/T-03-cue-desktop.png, T-03-cue-desktop-scrolled.png, T-03-cue-tablet.png, T-03-cue-tablet-scrolled.png |
| R-01, R-02, R-06 tablet legend clearance | PASS | PASS | Tablet, Walk-through: the Lifecycle legend with its counts row (Unassigned 10, Existing 0, Demolished 0, New 0, Repaired 0) now sits above the Live assistant bar (legend y 820 to 895, bar from y 1043), no overlap; legend clear of the Orbit/Fly/Walk-through/Capture mouse toolbar in Orbit and Walk-through at both sizes (rectangles measured). | screens/R-01-legend-orbit-desktop.png, R-01-legend-orbit-tablet.png, R-02-legend-walk-desktop.png, R-02-legend-walk-tablet.png, R-06-legend-orbit-desktop.png, R-06-legend-orbit-tablet.png |
| Q-07 CAD exports | PASS | PASS | Empty state names DXF, DWG and IFC; the Export DWG button is disabled in the web build ("DWG conversion is available in the Windows desktop app. Use DXF on the web."), as expected. After Export DXF and Export IFC, Checks > Evidence & exports lists both with the design revision (2) and SHA-256 prefixes equal to the downloaded bytes; after one design edit both read "Out of date: made from architectural design revision 2; it is now revision 3. Export again to get a current copy."; exporting again gives a current DXF while the earlier files stay out of date; the list survives a reload. | screens/Q-07-rewalk-01-cad-exchange-footer-<size>.png, Q-07-rewalk-02-cad-exports-current-<size>.png, Q-07-rewalk-03-cad-exports-out-of-date-<size>.png |
| Electrical imports judged by Calculate (N-01, N-02, N-07, N-08, N-14) | PASS | PASS | All five good CSVs imported, then I listed two circuits (C1, C2 on DB-1), a drawing E-01 and a schedule S-01, two required tests (C1 insulation resistance at least 1 MOhm; C2 earth loop impedance at most 0.4 ohm), and an instrument INS-1 due 2026-10-19, and pressed Calculate electrical draft. The IMPORTED rows were judged: load schedule DB-1 connected 14 kW, demand 9.6 kW (6 x 0.8 + 8 x 0.6); board schedule DB-1 6 ways, 2 used, 4 spare (3 to 6), DB-2 12 spare; containment R1 17.5 m, R2 5 m, order lengths C1 18 m, C2 5 m; circuit identity "Circuit C1 does not appear on any schedule" (from the imported mentions); handover "0 of 2 required tests are recorded, inside your limit, in your unit and with an in-date instrument". The issue text names the file and line: "Test result tests-good:line 3: 0.5 is not at most your limit of 0.4", "tests-good:line 2: instrument INS-1 was due for calibration on 2026-10-19, before the test on 2026-10-20", and the list "tests-good:line 2: Imported from tests-good.csv, line 2". 0 page errors. | screens/csv-rewalk-calc-test-handover-<size>.png, csv-rewalk-calc-load-schedule-<size>.png, csv-rewalk-calc-board-schedule-<size>.png, csv-rewalk-calc-containment-<size>.png, csv-rewalk-calc-circuit-identity-<size>.png, csv-rewalk-calc-circuit-board-join-<size>.png |

## Re-walk 6: plan trace asks once per PDF (commit 214fcd0b, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile per run, real clicks and file chooser, network and console recorded. Captures of the first case are not committed (that PDF is not a synthetic fixture); it is described in words.

| Case | Desktop | Tablet | What the screen said | Captures |
|---|---|---|---|---|
| 1. residential-ruffles-seeka.pdf, no lock (local only, no captures kept) | PASS with note | PASS with note | On opening Visualise > 3D viewer the app made exactly one /api/plan-trace request for the open sheet (page 1, no scales), answered HTTP 200 with a needs-scale message (not an error); no console error from it. The viewer showed "No automatic 3D plan model is available yet. Set and verify the scale in Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed." for page 1 (a cover sheet of the 24 pages). Choosing Source page 6 and Regenerate from current PDF built the model with no lock: 58 wall runs, 22 openings, 81 source-linked objects, 1:200 verified calibration; page 9 also built (54 wall runs, 14 openings, 69 objects, 1:100 verified). So it builds without locking once a plan sheet is selected; it does not build on the cover sheet page 1, which the app asks for first. Note: the page showed repeated browser console errors, all HTTP 422 from POST /api/wall-framing (7 in one page-6 run), a different endpoint from the plan trace. | none committed |
| 2. Synthetic-Printed-Scale-Plan.pdf, no lock | PASS | PASS | One request, no scales sent, answered 200 with a scene: 8 wall runs, 3 openings, 12 source-linked objects, "1:100 verified calibration"; the notice says "Sheet 1 uses 1:100; calibration is verified by the deterministic X-Ray engine." The 3D wireframe shows. 0 console errors. | screens/R-08-ask-2-printed-scale-nolock-desktop-2-visualise.png, screens/R-08-ask-2-printed-scale-nolock-tablet-2-visualise.png |
| 3. Synthetic-T11-Room.pdf, no lock | PASS | PASS | Guidance shown: "No automatic 3D plan model is available yet. Set and verify the scale in Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed." with the 2D source lines below. One request, answered 200 (needs scale). 0 console errors at both sizes. | screens/R-08-ask-3-t11-room-nolock-desktop-2-visualise.png, screens/R-08-ask-3-t11-room-nolock-tablet-2-visualise.png |
| 4. Synthetic-T03-Sheet-Set.pdf, scale locked first | PASS | PASS | The request carried the locked scale (25 mm per point); the tracer answered 422 "No calibrated plan sheet produced traceable wall geometry. The 2D source drawing remains available." The status line now reads "No automatic 3D plan model is available yet. The reason is shown below; the 2D source lines remain available." It no longer tells the person to lock the scale. The one console error is that 422 itself (a genuine geometry refusal, not the scale one). | screens/R-08-ask-4-t03-locked-desktop-1-locked.png, screens/R-08-ask-4-t03-locked-tablet-1-locked.png, screens/R-08-ask-4-t03-locked-desktop-2-visualise.png, screens/R-08-ask-4-t03-locked-tablet-2-visualise.png |

## Re-walk 7: automatic plan-sheet discovery (commit ffea6148, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile per run, real clicks and file chooser, network recorded. No lock and no sheet choice in either case.

| Case | Desktop | Tablet | What the screen said | Captures |
|---|---|---|---|---|
| residential-ruffles-seeka.pdf (24 pages, local only, no captures kept) | PASS with note | PASS with note | One /api/plan-trace request with no page and no scales, answered 200 with a scene; the viewer opened on Plan sheet 16 of 24, 722 wall runs, 46 openings, 769 source-linked objects, "1:100 verified calibration", "automatically selected from 20 calibrated sheets". No console error. Note: the same line shows "Wall framing could not be generated: Those inputs cannot be used: Too big: expected array to have <= ...", so sheet 16 (722 wall runs) is over the framing size limit and is not framed; sheets 6 and 9, chosen by hand earlier, are framed. Whether sheet 16 is the right plan sheet to prefer is not something I can judge. | none committed |
| Synthetic-Cover-Then-Plan.pdf (cover page 1, plan page 2) | PASS | PASS | One request, no page, answered 200: the viewer opened on Plan sheet 2 of 2, 8 wall runs, 3 openings, 12 source-linked objects, "1:100 verified calibration", "automatically selected from 1 calibrated sheets". 0 console errors. | screens/R-08-discovery-cover-then-plan-desktop.png, screens/R-08-discovery-cover-then-plan-tablet.png |

A three-sheet case was not constructed: the synthetic T-03 three-sheet set has no scale the engine can read (its scale is set by locking in Takeoff), so it cannot show automatic discovery; the cover-then-plan fixture covers the cover-sheet case.

The read-only diagnosis of the repeated HTTP 422 from POST /api/wall-framing is in wall-framing-422.md in this folder.

## Re-walk 8: wall framing after the KeyError fix, and the sheet 16 message (commit f559910a, existing dev server on port 8080, evidence only)

Desktop 1280x800 (sheet 16 also at tablet 834x1112), fresh Chrome profile per run, real clicks, requests counted in the browser. The 24-page plan is not a synthetic fixture: nothing from it is committed, results are in words and numbers (details in wall-framing-422.md, addendum).

| Check | Result | What I saw |
|---|---|---|
| Source page 6, wall framing | PASS | 56 framing requests, 0 KeyError (was 8 of 64); the 6 remaining 422s are designed junction refusals; "Framing - 2373 parts" (was 2342). |
| Source page 9, wall framing | PASS | 100 requests, 0 KeyError; 12 designed 422s (6 opening does not fit, 6 junction); "Framing - 1939 parts" (was 1921). |
| Walls with openings keep their openings | NOT DIRECTLY CONFIRMED | Part counts rose at both pages, which fits the openings being kept, but the viewer never shows the framing warnings (FramingOutcome.notes is not rendered), so I could not see the warning go away. |
| Sheet 16 (722 wall runs) at desktop and tablet | FAIL (message unreadable) | No framing request is sent; the alert reads "Wall framing could not be generated: Those inputs cannot be used: Too big: expected array to have <=500 items.. The source-linked plan model remains available." with a Retry button that cannot help. Raw schema wording, no mention of walls or the limit, doubled full stop. The 3D plan model shows. |

## Re-walk 9: framing messages (commit d78121f5, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile per run, real clicks and file chooser. The 24-page plan is not a synthetic fixture: its screenshots are not committed and it is described in words.

| Case | Desktop | Tablet | What the screen said | Captures |
|---|---|---|---|---|
| 24-page plan, sheet 16 (picked automatically) | PASS with note | PASS with note | Alert: "Wall framing could not be generated: This sheet has 536 wall runs of one stud size and wall framing handles at most 500 at a time, so it was not framed. The 3D plan model is not affected. Choose a source page with fewer walls to frame it. The source-linked plan model remains available." No Retry anywhere (0 in the alert, 0 in the header); the framing button reads "Sheet too large to frame" and is disabled; 0 console errors. Note: the plan line just above says 722 wall runs while this alert says 536 (framing counts runs of one stud size, not all runs), so the two numbers differ on the same screen with no explanation. | none committed |
| 24-page plan, sheet 6 | PASS | PASS | "Framing - 2373 parts" and a Framing notes (12) list, open by default, titled "some walls were framed differently from the drawing or not at all": ten lines like "Opening opening-5 was not framed: it does not sit in or between wall pieces on one line, so there is no wall to put it in.", one "Opening opening-8 was not framed: it overlaps another opening in the same wall.", and two "Wall run 1 - 18.44 m - wall-h-9 + 1 more: the framing rules refused it as drawn, so it was framed without its junctions." It reads clearly at both sizes and fits without clipping. Weaknesses: it names things by internal ids (opening-5, wall-h-9, "+ 1 more") that a person cannot find on the drawing, and it is plain unstyled lines. 6 console errors (the designed junction 422s). | none committed |
| 24-page plan, sheet 9 | PASS | PASS | "Framing - 1939 parts" and Framing notes (8): two "Wall wall-h-14 / wall-h-15 was not framed: 231 mm thick: thicker than a framed wall.", two overlapping openings, one opening with no wall, and three walls "framed without its openings and junctions" or "without its junctions" (for example "Wall run 21 - 9.286 m - wall-h-25 + 3 more: the framing rules refused it as drawn, so it was framed without its openings and junctions."). Clear at both sizes. 6 console errors (designed 422s). | none committed |
| Synthetic-Many-Walls.pdf | PASS | PASS | Matches the proof README case A: "Wall framing could not be generated: This sheet has 600 wall runs of one stud size and wall framing handles at most 500 at a time, so it was not framed. The 3D plan model is not affected. Choose a source page with fewer walls to frame it. ..."; no Retry; button "Sheet too large to frame", disabled; the 3D model shows (plan line: 600 wall runs, 0 openings, 1:100 verified). 0 console errors. | screens/R-framing-many-walls-desktop.png, screens/R-framing-many-walls-tablet.png |
| Synthetic-Printed-Scale-Plan.pdf | PASS with note | PASS with note | Matches README case B: "Wall framing could not be generated: No wall in this trace could be framed. Wall wall-h-1 was not framed: 212 mm thick: thicker than a framed wall. Wall wall-h-2 ... Wall wall-h-3 ... (and 8 more). The source-linked plan model remains available." with no doubled full stop. Note: a Retry button is shown, and the header button reads "Retry wall framing"; retrying cannot help because the same walls are refused each time. 0 console errors. | screens/R-framing-printed-scale-desktop.png, screens/R-framing-printed-scale-tablet.png |

## Re-walk 10: Drawings > Sheets & files resize bars (commit 73919cf1, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile, real mouse drags, keyboard and double-click; a 13-sheet synthetic PDF (proof/growth/2026-10-22-u04-heavy-plan-budget/fixtures/synthetic-heavy-13-page.pdf). Sizes are read from the bars' aria-valuenow and from element rectangles.

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| Plan larger by default | PASS | PASS | Default plan box 640 px tall, sheet list box 300 px (list shows all 13 sheets on desktop). The plan image is 777 x 549 on desktop and 766 x 541 on tablet (the earlier thumbnail was about 465 x 329). The "Drag to resize" bar and hint show under the plan without scrolling on desktop. |
| Mouse drag of each bar | PASS | PASS | Dragging the plan bar 200 px down moved it from 640 to 840, exactly; dragging the sheet-list bar 100 px up moved it from 300 to 200, exactly. No page overflow at either size. |
| Keyboard on a focused bar | PASS | PASS | Plan bar: ArrowDown 640 to 864 (from 840, +24), Shift+ArrowDown 960 (+96), ArrowUp 936 (-24), Home 240, End 2400. Sheet-list bar: ArrowDown 224, Shift+ArrowDown 320, Home 96, End 1200. Down makes the box larger, up smaller. |
| Double-click reset | PASS | PASS | Plan bar back to 640, sheet-list bar back to 300. |
| Reload keeps the size | PASS | PASS | Stored value {"listHeight":300,"planHeight":760}; after a reload the bars read 300 and 760 and the boxes measure the same. |
| Damaged stored value | PASS | PASS | xray:sheets-layout:v1 set to non-JSON text: defaults (300, 640) after reload, 0 page errors. A JSON value with listHeight "a" and planHeight 99999 gave list 300 (default) and plan 2400 (clamped to the maximum), not the defaults. |
| Does a taller box make the plan bigger? | Yes | No (width-limited) | Desktop: raising the plan box from 640 to 840 grew the plan image from 777 x 549 to 964 x 681. Tablet: the same change moved it only from 766 x 541 to 778 x 550, because the column is about 810 px wide. At the maximum (2400 px) the image does not grow at either size, so the extra height is blank. |

Things that feel hard to use: End on the plan bar gives a 2400 px box, which is mostly blank space and pushes the rest of the page far down; a stored plan height of 99999 does the same because it clamps to 2400 rather than falling back. On tablet the extra plan height does nothing, so the bar suggests more room than the plan will use. On tablet the bars sit below the fold and need a scroll to find (on desktop the plan bar shows at once). With the sheet-list bar dragged to its smallest the register list shows only a couple of sheets.

Captures: screens/resize-1-default-<size>.png, resize-2-plan-dragged-<size>.png, resize-3-list-dragged-<size>.png, resize-4-plan-end-<size>.png (the 2400 px blank box), resize-5-junk-defaults-<size>.png.

## Re-walk 11: Drawings resize limits and Sheet controls (commit 2bb7dbfd, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile, real mouse drags, keys, wheel and file chooser, the 13-sheet synthetic PDF used in re-walk 10. Sizes read from the bar's aria-valuenow/min/max and element rectangles.

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| End on the plan bar stops at a limit, not 2400 | PASS | PASS | Desktop: bar max 776, End gives 776 (box 806 tall, plan image 964 x 681 fills it). Tablet: bar max 653, End gives 653 (box 693, image 778 x 550). The limit follows the plan's width. |
| Stored 99999 | PASS | PASS | After setting xray:sheets-layout:v1 planHeight to 99999 and reloading, the bar reads 776 on desktop and 653 on tablet (clamped to the limit). |
| A floor: can the box still be made smaller | PASS | PASS | Home gives 240 on both; ArrowUp at 240 stays 240; a 300 px drag up from 640 gives 340. At the floor the plan image is very small (211 x 149 desktop, 200 x 141 tablet) but still shows. Dragging 900 px down stops at the limit (776 / 653). |
| Keyboard and double-click | PASS | PASS | From the floor ArrowDown +24 then Shift+ArrowDown +96 gives 360; double-click resets to 640. |
| Reload keeps sizes | PASS | PASS | Home then two ArrowDown (288) was stored as {"listHeight":300,"planHeight":288} and read 288 after a reload. |
| Plan and its bar reachable without scrolling past the register | WORSE on desktop | PASS | Desktop: the plan now starts under a short heading (image top at y 321) and, at the default 640 px, the bar is at y 890 in an 800 px high window, so it is off screen and needs a scroll; in re-walk 10 the bar was at about y 678 and visible at once. Tablet: the bar is at y 890 in a 1112 px window, visible without scrolling, where before it needed a scroll. The register (Manage sheets) now sits below the plan on both. |
| Sheet controls one tap to the register | PASS | PASS | One tap on Sheet controls (top right of the heading) opens Manage sheets at the top of the pane (top y 180) with focus on its summary; 13 sheets listed. |
| Rename a sheet | PASS | PASS | Rename Sheet 2 opens the form, typing "Renamed by walk" and saving shows "Sheet organisation saved." and the new name in the list. |
| Remove (archive) a sheet | PASS with note | PASS with note | Archive Sheet 3 shows an impact preview ("Archive Sheet 3?"); Confirm archive gives Active (12), Archived (1). Note: the preview opens inside the register's own 300 px list box, so on tablet only its first line and heading show until the person scrolls inside that box (limits-6 capture); the Confirm button is below the clip. |
| Add a second drawing | PASS on desktop; not reached on tablet | not reached | Desktop: Open plans with the 2-page Synthetic-D01-Second-File.pdf makes the sheet list show 2 sheets and the register show "Active (2)"; the register has a Source drawing selector, so the first file is a choice there (I did not switch back to confirm it kept its 13 sheets). Tablet: the Open plans button was not found on screen after the register opened, so I did not add a file. |

Anything worse than before the layout change: (1) desktop default hides the plan bar below the fold; (2) at the floor the plan is a thumbnail, and nothing explains the 240 px minimum; (3) the archive preview is clipped inside the list box on tablet. Better than before: the tablet bar is on screen at default, the 2400 px blank box is gone, and the sheet register is one tap away.

Captures: screens/limits-1-default-<size>.png, limits-2-end-<size>.png, limits-3-floor-<size>.png, limits-4-sheet-controls-<size>.png, limits-5-renamed-<size>.png, limits-6-archive-preview-<size>.png, limits-7-added-desktop.png.

## Re-walk 12: sticky resize bar, bar hints, archive review, adding a second file (commit f26eed78, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile, 13-sheet synthetic PDF, real mouse wheel, keys, clicks and file choosers.

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| Plan bar on the first screen at the default size | PASS | PASS | Desktop: bar at y 733 to 755 in the 800 px window, just above the Diagnostics strip (it was at y 890, off screen, in re-walk 11); the hint "Drag to resize" is visible under the plan. Tablet: bar at y 886 to 918 in 1112 px. |
| After a scroll | PASS | PASS | A 350 px scroll over the plan moves the bar up with the plan (desktop y 536, tablet y 536) and it stays on screen; after a very long scroll (2850 px) it leaves the desktop screen (y -139, normal: the plan has scrolled away) and is still on screen on tablet (y 135). So it stays in view for small scrolls rather than being pinned for good. |
| Home and End hints | PASS | PASS | Home (240): the bar reads "Drag to resize - smallest size". End (776 desktop, 653 tablet): "Drag to resize - largest the plan can use". Double-click returns to 640 and the plain "Drag to resize". |
| Archive Sheet 3, review on screen | PASS | PASS | Sheet controls, then Archive Sheet 3: the review (heading, "This removes original page 3 from active sheet navigation...", six retained counts, "Estimates and evidence totals are unchanged") fits on screen and Confirm archive and Cancel are both fully visible (desktop y 694 to 738, tablet y 1006 to 1050, above the footer at 1067). It is no longer clipped inside a list box. |
| Cancel and Confirm | PASS | PASS | Cancel leaves Active (13); Archive Sheet 3 then Confirm archive gives Active (12) Archived (1). |
| Add the 2-page second PDF via Open plans | PASS | PASS via Ctrl+K only | Desktop: Open plans (left list, y 211) opens a file chooser; after adding, the register shows Active (2) and the Source drawing selector lists synthetic-heavy-13-page.pdf and Synthetic-D01-Second-File.pdf. Tablet: there is no Open plans or Open drawing button on the page once a drawing is open (the left sheet list with that button is not shown); Ctrl+K then clicking "Open a drawing" opens the chooser, and after adding, Active (2) and both files are listed in Source drawing. |
| First file's sheets still selectable | PASS | not checked | Desktop: choosing synthetic-heavy-13-page.pdf in Source drawing again shows Active (12) Archived (1) (13 sheets in all, one archived earlier) and the left list reads PROJECT SHEETS 12. Tablet: both files are listed, but I did not switch back. |

Anything worse than before: on tablet there is no on-screen way to add a second drawing once one is open, only Ctrl+K (not discoverable). Nothing else is worse; the three re-walk 11 problems are fixed.

Captures: screens/sticky-1-first-screen-<size>.png, sticky-2-after-scroll-<size>.png, sticky-2b-far-scroll-<size>.png, sticky-3-home-<size>.png, sticky-4-end-<size>.png, archive-1-review-<size>.png, archive-2-after-confirm-<size>.png, add-0-open-plans-<size>.png, add-1-second-file-<size>.png, add-2-first-file-again-desktop.png, add-3-tablet-via-palette.png.

## Re-walk 13: the Add drawing button (commit 7623d358, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile, 13-sheet synthetic PDF, then Synthetic-D01-Second-File.pdf (2 pages), real clicks and file choosers.

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| Add drawing button on the first screen | PASS | PASS | "Add drawing" sits in the Drawings heading row beside "Sheet controls" (desktop x 1010, y 180; tablet x 564, y 180), fully on the first screen at both sizes. On tablet it is the first on-screen way to add a file. |
| Real file chooser adds the second PDF | PASS | PASS | Clicking it opens a file chooser; choosing the 2-page file loads it (heading and plan update). |
| Sheet controls lists both files | PASS | PASS | In the register, Source drawing lists synthetic-heavy-13-page.pdf and Synthetic-D01-Second-File.pdf; the register reads Active (2) Archived (0) for the new file. |
| Switch back to the first file | PASS | PASS | Selecting synthetic-heavy-13-page.pdf again shows Active (13) Archived (0), 13 View page buttons, down to Sheet 13; View page 13 opens it (heading "Sheet 13"). Selecting the second file again shows Active (2). Done on tablet too, which re-walk 12 did not. |
| Old Ctrl+K route | PASS | PASS | Ctrl+K, typing "open" and choosing "Open a drawing" still opens the file chooser at both sizes. |

Anything worse: no. 0 page errors.

Captures: screens/adddrawing-1-first-screen-<size>.png, adddrawing-2-after-add-<size>.png, adddrawing-3-sheet-controls-<size>.png, adddrawing-4-back-to-first-<size>.png.

## Re-walk 14: Visualise 3D viewer, canvas room (commit 7d2d5e27, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile per run, real mouse, wheel and clicks. Cases: Synthetic-Printed-Scale-Plan.pdf (captures committed) and the 24-page plan set, sheet 16 chosen automatically and sheet 6 with framing on (local only, in words; no captures committed). The proof README's earlier numbers were: canvas at y 552, 320 px tall at both sizes.

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| Canvas size now | PASS | PASS | Desktop: canvas top y 506, 480 px tall (60 percent of the window). Tablet: top y 559, 667 px tall. The four-line description is no longer above the canvas; it is the first paragraph inside "How this model was generated" (closed by default). |
| How much canvas is on the first screen | PASS with note | PASS | Desktop printed-scale plan: 249 px of the 480 px canvas (52 percent) are above the Diagnostics strip (it was about 203 px of 320 before). Tablet: 508 px of 667 (76 percent). |
| Can the rest be reached by scrolling | WORSE for the model on desktop | PASS | Desktop: the pane cannot scroll (the central content is overflow hidden); only the model panel scrolls, by 53 px, so about 178 px of the 480 px canvas stay under the Diagnostics and Live assistant bars. The traced model is centred in the whole canvas, so on the desktop first screen the wireframe is cut in half at the bottom edge (see the capture), where before (320 px canvas) most of it showed. Tablet: the canvas is almost fully visible; only about 160 px reach under the footer. |
| Overlap with Live assistant bar and Diagnostics | PASS with note | PASS with note | Nothing is drawn over the canvas, but at both sizes the fixed bars cover its bottom edge (desktop from y 755, tablet from y 1067). Orbit, zoom and the buttons that are above the footer stay clickable. |
| Orbit, wheel zoom, Fit, Plan, PNG | PASS | PASS | Each changed the canvas (pixel hash changed) after a real drag, wheel, Fit, Plan clicks; PNG gave a download "Synthetic-Printed-Scale-Plan-pdf-source-model.png". Same on the 24-page plan. |
| "How this model was generated" | PASS | PASS | Closed by default; one click opens it. It reads: the description first ("Automatic, source-linked 3D from the drawing's own vector plan marks. Python scans calibrated sheets ... Estimated geometry is presentation-only ..."), then "automatic vector linework trace: ...", the source SHA-256 and "Sheet 1 uses 1:100; calibration is verified by the deterministic X-Ray engine ...". On desktop it sits just under the footer line at first, so the person has to scroll the model panel to see it. |
| Framing view on (24-page plan, sheet 6, Framing notes open) | WORSE | PASS with note | Desktop: the summary, the 12-line Framing notes list and the Generated wall framing panel push the canvas top to y 768, below the footer line (755): 0 px of the canvas on the first screen and about 40 px after the 53 px inner scroll. Tablet: canvas top y 863, 204 px (31 percent) visible. With the notes list collapsed: desktop 196 px visible, tablet 412 px. With the Framing button toggled off (plain trace): desktop 323 px, tablet 573 px. |
| Sheet 16 (framing refused as too large) | PASS | PASS | Canvas top y 506 and 480 px tall like the plan without framing; 249 px visible on desktop, 491 px on tablet. |

Not worse than before in absolute terms (the canvas is bigger and higher on both sizes, and more of it shows on the first screen), but two things still hurt on desktop 1280x800: the model is cut in half at the footer edge, and with framing on the canvas is not on the first screen at all unless the notes list is collapsed. Tablet is clearly better.

Captures (printed-scale plan only): screens/R-canvas-printed-scale-<size>-1-first.png, -2-after-controls.png, -3-how.png, -4-wheel-end.png.

## Re-walk 15: Visualise viewer scrolls, framing notes collapsed (commit 1233fc1d, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile per run, real wheel, drags and clicks. Printed-scale plan: captures committed. The 24-page plan (sheet 6, framing on): local only, in words.

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| The whole viewer scrolls | PASS | PASS | The viewer section now scrolls as one (desktop: 886 px of content in a 481 px box, 405 px of scroll; tablet: 1126 in 793, 333 px of scroll); before, only the model panel scrolled, by 53 px. Page itself does not scroll (scrollY 0), so there is one scrollbar, no doubled bars, no horizontal overflow. |
| Whole canvas above the Diagnostics and Live assistant bars | PASS with note | PASS | Tablet: scrolled down 200 px the whole 667 px canvas sits above the footer (canvas y 359 to 1026, footer 1067). Desktop: the canvas (480 px) exactly fills the viewer area (y 275 to 755) when the section is scrolled to 231 px, so the whole model shows above the footer with the toolbar and heading scrolled away (R-scroll-printed-scale-desktop-5-canvas-whole.png); scrolling all the way (405 px) moves the canvas top to y 101, its top 174 px clipped above the viewer edge. By wheel, it only gets to about 306 px canvas top (31 px of the canvas bottom still under the footer), see below. |
| Does scrolling feel natural | WORSE in one respect | WORSE in one respect | Once the canvas comes under the mouse pointer, further wheel turns zoom the model instead of scrolling: on desktop the canvas stops at y 306 (printed-scale) or 303 (sheet 6) for every extra wheel step; on tablet the same wheel steps shrank the model to a speck (capture R-scroll-printed-scale-tablet-2-scroll-end.png). The canvas fills the full width, so there is no margin to scroll by wheel once it is under the pointer; the person has to put the pointer above it (heading or toolbar row) or use the scrollbar. No jump or flicker otherwise: 100 px of wheel moved the canvas exactly 100 px. |
| Orbit, wheel zoom, Fit, Plan, PNG | PASS | PASS | Each changed the canvas (pixel hash), PNG downloaded Synthetic-Printed-Scale-Plan-pdf-source-model.png, also on the 24-page plan. Wheel over the canvas zooms and does not move the page (zoomMovedPage was false on tablet). |
| 24-page plan, sheet 6, framing on: Framing notes collapsed by default | PASS | PASS | "Framing notes (12): some walls were framed differently from the drawing or not at all" starts collapsed (open false). Opened, it lists the 12 plain lines ("Opening opening-1 was not framed: it does not sit in or between wall pieces on one line, so there is no wall to put it in." etc.), readable. |
| Canvas on the first screen with framing on | BETTER | BETTER | Desktop: canvas top y 603, 152 px visible (was 0 px with the notes open); tablet: canvas top y 655, 412 px visible (was 204 px). Reachable by scrolling like the plain plan. Opening the notes pushes the canvas down again (desktop top y 785, below the footer, until scrolled). |
| 2D source lines | PASS | PASS | Laid out inside the viewer with no horizontal overflow: desktop 1278 x 240 px (y 535 to 775, 20 px under the footer until scrolled; fully above it after scrolling), tablet 832 x 432 px (y 604 to 1037). |
| Compare original | PASS with note | PASS | Two panels side by side, each 638 x 240 px on desktop (y 487 to 727 once scrolled, above the footer) and 832 x 240 on tablet (y 604 to 844). The 2D drawings are small on desktop: 240 px tall in a 1278 px wide box. |

Anything worse than before: the wheel turning into zoom when the canvas is under the pointer makes scrolling the viewer by wheel awkward (it never gets the canvas fully above the footer on desktop by wheel alone, and on tablet it shrinks the model). Otherwise better than before: the whole canvas can now be reached, the framing notes no longer bury the canvas, and the 2D modes still lay out.

Captures: screens/R-scroll-printed-scale-<size>-1-first.png, -2-scroll-end.png, -3-controls.png (for -1b/-2b/-2c/-3b variants of desktop), -5-2d-lines.png, -6-compare.png, -7-compare-end.png, and R-scroll-printed-scale-desktop-5-canvas-whole.png.

## Re-walk 16: Ctrl + wheel to zoom in the plan trace 3D view (commit 9dd85e0e, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile, Synthetic-Printed-Scale-Plan.pdf, real wheel, Ctrl+wheel, drags and clicks. Model change is judged by canvas pixel hashes taken at the same scroll position.

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| Plain wheel over the canvas scrolls the viewer and the model does not change | PASS | PASS | Desktop: eight 150 px wheel steps moved the canvas top from y 275 to y 101 (the viewer's end) with the pointer over the canvas, and the canvas pixels were the same. Tablet: y 400 to 226, no zoom. After 25 plain wheel steps down and 25 back up (pointer above the canvas), the canvas pixels equal the starting ones at both sizes, so nothing was zoomed. The speck problem from re-walk 15 is gone. |
| Ctrl + wheel zooms | PASS | PASS | Ctrl held with wheel up changes the canvas and the page does not move; Ctrl with wheel down changes it back. |
| Drag to orbit | PASS | PASS | A real drag changes the view. |
| Click to select | PASS | PASS | Clicking the model fills the Traced object panel: "Estimated hip roof - 5:12 (22.6 deg) - roof - page-1:roof-estimated-main". |
| Hint and aria-label | PASS | PASS | Hint on the canvas: "Drag to orbit - Ctrl + scroll to zoom - select a traced object to inspect its source". aria-label: "Interactive automatic plan trace. Drag to orbit, Ctrl and scroll to zoom, and select an object to inspect its drawing source." Read correctly at both sizes. |
| The other 3D view (Source-linked components) | PASS on desktop | PASS with note | The synthetic printed-scale PDF has no placed CAD components, so that tab says "No placed CAD components to show" and has no canvas. I used the Authored design model of the same area instead (a synthetic SVG source, the demonstration design mounted with the app's show_design_in_model tool, then Visualise > Authored design; aria-label "Interactive source building model"; no zoom hint is shown). Desktop: a plain wheel zooms in and out (canvas pixels change both ways) and the page does not move. Tablet: wheel up gave no visible change (probably already at the nearest zoom), the first wheel down zoomed out and also scrolled the pane by 266 px (canvas top y 528 to 262), later wheel steps only zoomed. I could not tell whether that one scroll is new. |

Anything worse than before: no new problem in the plan trace view. In the other view the missing zoom hint is unchanged from before as far as I can tell; on tablet the first wheel step scrolled the pane as well as zooming.

Captures: screens/ctrlzoom-1-plain-wheel-<size>.png, ctrlzoom-2-after-many-wheels-<size>.png, ctrlzoom-3-ctrl-wheel-<size>.png, ctrlzoom-4-after-orbit-select-<size>.png, ctrlzoom-6-back-at-top-<size>.png, ctrlzoom-7-authored-design-<size>.png.

## Re-walk 17: Takeoff > Measure taller plan box (commit 5d924c4a, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile, Synthetic-T03-Sheet-Set.pdf (sheet 1: scale bar, a rectangle, three posts), real pointer events (mouse down/up at the computed screen point), real wheel and middle-button drag. Fixture-derived expectations: scale 0.025 m per unit, run 32.50 m, area 62.50 m2, 3 posts.

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| Plan box size | PASS | PASS | Box 528 px tall on desktop (66 percent of 800) and 640 px on tablet (the maximum; 66 percent of 1112 would be 734). The plan image fills 95 percent of the plan viewport's width (564 of 596 px desktop, 765 of 810 tablet, a 16 to 22 px inset each side). |
| Plan visible on the first screen | NOTE | PASS | Desktop: the box starts at y 545 under the printed-scale row, the tool row, two notices and Saved views, so only about 210 px of it are above the footer (y 755) until the person scrolls it into view; once scrolled the whole box (y 161 to 689) fits above the footer. Tablet: the box starts at y 545 and about 500 px of it show before scrolling. After scrolling the plan into view the tool row is above the window on desktop, so tools and plan are not on screen together (keyboard shortcuts L, A, K, R are shown on the buttons). |
| Pick two points and Lock scale | PASS | PASS | Two real clicks on the 400 point bar with 10 m typed: locked scale 1 unit = 0.025 m, error 0.000 percent against the fixture. |
| Run, Area, Marker | PASS | PASS | After Run round the rectangle: 32.50 m; Area on the same corners: 62.50 m2 (matches the fixture exactly), three markers placed. Exact values mean clicks land where the pointer is, with no offset at either size. |
| Rectangle tool | PASS | PASS | Two diagonal clicks draw a rectangle (desktop Measurements 5 to 6; on tablet the job record grows and the list shows a new "Rectangle - sheet 1 - perimeter 10.50 m" row, red corner handles drawn). |
| Snap on and off | PASS | PASS | The button reads Snap ON, toggles to Snap OFF and back. |
| Zoom, Fit, pan | PASS | PASS | Zoom In twice 1 to 1.563, Zoom Out 1.25, wheel over the plan 1.375, middle-button drag moved the pan by (60, 30), Reset View back to 1 and (0, 0); Fit sheet on desktop also 1 and (0, 0). The plan stays inside its box at every step. (I did not test a plain left-button drag as pan.) |
| Scope loupe | PASS | PASS | Scope opens a control row (Place scope, Zoom 4.00x, hint "Place scope, then draw inside the lens. Wheel changes magnification."); Place scope then a click puts the lens centred on that point (desktop (451,331) then (689,445); tablet (255,470) then (579,613)); the lens shows the magnified linework with the crosshair and "4x SCOPE". The lens stays where it was placed and does not follow the mouse pointer. |
| Right panel and Saved views | PASS | PASS | Desktop right panel (Calibration, then the Trace details, Run specification cards) lays out beside the plan with no overlap. Saved views (0) is a collapsed row above the plan on both sizes. |
| Overlap with Live assistant bar and Diagnostics | PASS | PASS | With the plan scrolled into view nothing is drawn over it: desktop box bottom 689 against the footer at 755; tablet bottom 927 against the Live assistant bar at 1043. No horizontal overflow. 0 page errors. |
| Quantities & components | PASS | PASS | Opens with the component inventory and the bolt-count trial link, no horizontal overflow, unaffected. |

Anything worse than before the taller box: on desktop 1280x800 the plan is further down the column (y 545) so little of it shows until the person scrolls, and once it is in view the tool row (Run, Area, Marker and so on) is scrolled out of the window. Not a defect in the tools themselves, but tools and plan cannot be seen together on desktop. Nothing else is worse.

Captures: screens/measure-1-first-<size>.png, measure-2-plan-in-view-<size>.png, measure-3-scale-locked-<size>.png, measure-4-run-area-marker-<size>.png, measure-5-rectangle-<size>.png and measure-5b-rectangle-<size>.png, measure-6-zoomed-<size>.png, measure-7 to 7c and measure-9 scope captures, measure-8-quantities-<size>.png.

## Re-walk 18: the sticky Takeoff tool row (commit 7d302d62, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile, Synthetic-T03-Sheet-Set.pdf, real pointer events. The tools are disabled until the scale is locked, so the scale was locked first (two clicks on the bar, 0.025 m per unit).

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| Tool row stays visible above the plan | PASS | PASS | The row (Run, Area, Gate, Marker, Rectangle, Circle, Arc, Angle, Snap, Angle free, Finish trace, Cancel) is position sticky. With the plan scrolled into view it is on screen above it: desktop row y 180 to 254 above the plan at y 234 to 689; tablet row y 168 to 242 above the plan at y 287 to 927. After a further 70 px scroll it is still on screen (desktop y 118 to 192, tablet y 84 to 158). |
| Switch tools by clicking while the plan is in view | PASS | PASS | Run, Area, Marker, Rectangle, Gate each became the active tool (store tool: length, area, marker, rect, count) with one click, and the plan did not jump (plan viewport y unchanged across the five clicks: 172 desktop, 269 tablet). |
| Run, Area, Marker with real clicks, no offset | PASS | PASS | Run 32.50 m, Area 62.50 m2 (both exact to the fixture), markers placed, with the row sticky over the top of the scroll area. I checked what is under every click point (elementFromPoint): none of the 12 clicks was over the row, none was outside the window. |
| Row does not cover the plan's floating controls or its top | PASS with note | PASS | The Scope button and the Snap / zoom toolbar are not under the row (the element at their centres is the button itself; the Scope button sits 1 px below the row's bottom edge on desktop). Desktop: the row covers the top of the plan viewport box by about 20 px (viewport top y 234, row bottom y 254) but that part is only margin above the page image (image top y 262), so no linework is hidden. Tablet: the row ends well above the plan (242 against 353). |
| File-info strip sliding under the row | NOTE | PASS | Desktop: the strip with the Rotate left and Rotate right buttons scrolls up behind the row but about 18 px of it shows above the row, so for a moment there are slices of the two Rotate buttons cut off at the top edge, a small untidy look (captures sticky-row-1 and sticky-row-5, desktop). Tablet: the strip stays below the row and does not look cut. |
| Plain left-button drag as pan | PASS | PASS | With no tool active and zoomed in to 195 percent, a left-button drag of (-80, -40) moved the pan by exactly (-80, -40) at both sizes. |
| Right panel | PASS | PASS | The right panel (Calibration, Locked scale, Geometry editor cards) sits beside the plan on desktop with no overlap with the row; on tablet the right panel content is below. |

Anything worse than before: only the 18 px sliver of the Rotate buttons above the row on desktop. Otherwise better: tools and plan are on screen together, which was the problem in re-walk 17.

Captures: screens/sticky-row-1-in-view-<size>.png, sticky-row-2-tool-switched-<size>.png, sticky-row-3-run-area-marker-<size>.png, sticky-row-4-pan-<size>.png, sticky-row-5-strip-under-row-<size>.png.

## Re-walk 19: sticky row flush at the top, then a broad pass over the whole app (commit 18657c84, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile each, Synthetic-T03-Sheet-Set.pdf for the sticky row check and Synthetic-Printed-Scale-Plan.pdf for the broad pass. Every screen was opened by clicking its tabs; each capture was looked at, and an automated check recorded horizontal overflow, controls running off the window edge and page errors.

### Sticky tool row after the gap fix

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| Nothing above the tool row | PASS | n/a | The row now sits flush at the top of the scrolling column (row y 168 to 254, 86 px tall; it was y 180 with an 18 px sliver of the Rotate buttons above it). The captures show the row with nothing above it, also after scrolling (sticky2-row-1 and sticky2-row-5). |
| Run, Area, Marker with real clicks | PASS | PASS | Run 32.50 m and Area 62.50 m2, both exact; none of the click points was under the row or outside the window; tool switches (Run, Area, Marker, Rectangle, Gate) one click each, plan did not jump; left-drag pan (-80, -40) still exact. |
| Does not cover the Scope button or the plan toolbar | PASS | PASS | The element at the centre of the Scope button and the Snap button is the button itself on both sizes. The row covers the top about 20 px of the desktop plan box (blank margin only). |
| Anything else moved | PASS | PASS | Tablet is unchanged (row y 168 to 242 above a plan at y 353, same as re-walk 18). Nothing else moved. |

### Broad pass, one line per screen (no new regression found)

| Screen | Desktop | Tablet |
|---|---|---|
| Drawings > Sheets & files | Fine: Add drawing and Sheet controls in the heading, plan with Drag to resize bar on the first screen. | Fine: plan fills the width, bar and Manage sheets under it, nothing under the bottom bars. |
| Takeoff > Measure | Fine: scale panel, tools, notices, Saved views, plan below; the plan is lower on the page until the scale is locked (known from re-walk 17). | Fine: same stack, plan 640 px, reachable by scrolling. |
| Takeoff > Quantities & components | Fine: component inventory, inspector on the right. | Fine. |
| Design > Sketch & redesign | Fine: opens on Source annotations with its notices; Architectural workspace is one pill away (walked in earlier re-walks). | Fine. |
| Visualise > 3D viewer (Existing building visualisation) | Fine: canvas at y 506, bigger than before, scrolls as one; model cut at the footer until scrolled (as re-walk 15). | Fine: canvas and all controls above the Live assistant bar. |
| Visualise > Renders | Fine: Looplet site, Render brief cards, no overlap. | Fine. |
| Visualise > Source-linked components | Fine (empty state for this PDF: No placed CAD components). | Fine. |
| Estimate > Costs & pricing | Fine; the right-panel 2D measured plan is cramped, a small plan sliver behind its toolbar, the same look as the 22 Oct capture (screens/../2026-10-22-u06-touch-no-clipping/runs/desktop-1280x800/02-estimate-after-touch-import.png), so not a regression. | Fine. |
| Checks > Review issues | Fine: design model check, blockers, decisions. | Fine, but the sub tab reads "Evidence & expor" cut off (also in the first walk's tablet captures, not new). |
| Checks > Evidence & exports | Fine: Proof manifest, Exports from this project, artifact and photo cards. | Fine. |

No horizontal overflow and no controls running off the window on any of the 22 screens, and no page errors in either run.

Captures: screens/sticky2-row-*-<size>.png and screens/broad-<screen>-<size>.png (22 files).

## Re-walk 20: Show on the plan from a picked 3D object, register row R-05 (commit 3093ea87, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile per run, real mouse clicks, Synthetic-Printed-Scale-Plan.pdf (captures committed) and the 24-page plan set (sheets 6 and 9; described in words, no captures committed). Objects were picked by clicking the 3D canvas and, where that was not practical, with Find a source element.

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| Button appears on a pick | PASS | PASS | Every pick offered "Show on the plan - sheet N" under the Traced object panel: roof, walls and openings on the printed-scale plan (sheet 1), walls, openings and the roof on sheets 6 and 9 of the 24-page set, and a framing stud ("Stud s1") on sheet 6 in the framing view. |
| Highlight on the right linework | PASS on the printed-scale plan, not confirmed by eye on the 24-page sheets | PASS on the printed-scale plan, not confirmed by eye on the 24-page sheets | Compared with the drawing: wall-h-2 (16933 mm, right piece of the top wall) highlights exactly that piece, wall-h-1 (2822 mm) the short left piece, opening-1 (2822 mm) the gap between them, the roof the whole footprint. Sheets 6 and 9 (24-page set): I confirmed by measurement only, not by eye, that each pick produced a highlight rectangle (a 5607 mm and a 12124 mm wall and a 950 mm opening on sheet 9, a 16921 mm wall and a framing stud on sheet 6) with a plausible size and position inside the 2D outline; I did not compare those captures against the drawing linework, so for those sheets "on the right linework" is not confirmed. The printed-scale plan was checked by eye as described above. The highlight is a blue rectangle 2 to 6 px thick for a wall or opening and a filled box for the roof, thin but easy to find in the 2D view. |
| Visible without hunting | PASS with note | PASS | Pressing the button opens 2D source lines already scrolled so the highlight is on screen (highlight inside the window in every case). Desktop note below: the view's button row is left half cut under the Active job row. |
| Back to the 3D model keeps the pick | PASS | PASS | After Back the Traced object panel shows the same object and the line "Wall/opening heights and any estimated roof form or pitch are display assumptions." is still there. |
| Clear | PASS | PASS | Clear removes the note and the highlight and stays in 2D view. |
| After Zoom +, Zoom - and Fit | PASS | PASS | The highlight keeps its place on the drawing: its centre stays at the same fraction of the page (for example 0.501 across and 0.182 down for wall-h-2) through Zoom +, Zoom - and Fit; after Zoom + it grows with the plan. After Zoom + on desktop the roof highlight can end up at the very bottom of the window (bottom 742 against the footer at 755) and need a scroll. |
| Sheet other than 1 | PASS | PASS | Sheets 6 and 9 of the 24-page set: the button reads "Show on the plan - sheet 6" or "sheet 9" and the note names that sheet. |
| Framing view | PASS | PASS | Clicking the roof in the framing view offers the button (highlight a filled box over the footprint); a timber stud found with Find a source framing part ("stud") also offers it and highlights the wall line it sits on (desktop 70 x 2 px, tablet 101 x 3 px). I did not hit a timber part by clicking the canvas in the 800 px window (the roof covered what I clicked). |

Things that were harder or confusing:
- Openings are very hard to pick by clicking the canvas: in 870 clicks over the visible canvas on desktop I hit the roof and walls but never an opening on either plan; on tablet I hit it once on the printed-scale plan. Through Find a source element they are one click (type "opening", pick the first result) and the walk above uses that. The result list reads just "opening - opening" for each entry, so a person cannot tell which opening is which before picking.
- The roof is picked first by most clicks over the model, so wall picks need a click on a visible wall face.

Cosmetic issue, exact steps (reproduced three ways):
1. Desktop 1280x800, Synthetic-Printed-Scale-Plan.pdf, no lock, Visualise > 3D viewer > Existing building visualisation; wait for the model.
2. Scroll the viewer so the Find a source element box is on screen: the viewer section (section.live-wireframe, top edge at y 275) reaches scrollTop 405. Pick a wall (type "wall", click the first result; or click a wall on the canvas after scrolling the canvas into view, scrollTop 231).
3. Press "Show on the plan - sheet 1". The viewer scrolls to the highlight: scrollTop goes from 405 to 88 and the row with Source page, Interactive 3D, 2D source lines, Regenerate, Zoom +, Zoom -, Fit and Compare original sits at y 254 to 298 while the viewer's top edge is y 275, so the top 21 px of each button (and its label) are cut off. Before pressing, the row was at y 287 to 331 (scrollTop 0) or off screen above (scrollTop 405).
4. Reproduced with scrollTop 405 after a search pick (captures cosmetic-A-no-prescroll-search-pick-0-before.png and -1-after.png) and again with a pre-scroll of 231 then a search pick (case C, same numbers: scrollTop 88, row y 254 to 298). It does not occur on tablet (the whole page scrolls there). It looked like the row was fully in view when the button was pressed straight after load because then the row is at y 287 to 331 before the jump; the cut only happens after the scroll-to-highlight moves it by 88.

Captures: screens/R05-printed-<size>-roof-*.png, R05b-printed-<size>-wall-*.png and -opening-*.png, R05d-printed-find-opening-<size>-1-on-plan.png, cosmetic-*.png.

## Re-walk 21: plan-trace Show toggles (c0658e1a), plan centring, and the Live assistant overlay (commit a441ea21, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile per run, Synthetic-Printed-Scale-Plan.pdf, real clicks. No new dev server was started: the one on port 8080 serves the current tree, which contains c0658e1a.

### Show toggles (Walls / Openings / Roof)

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| SHOW row with three buttons | PASS | PASS | The row "Show: Walls, Openings, Roof" appears in the model header, one line, 48 px tall (desktop y 503 to 551, tablet y 556 to 604), all three pressed. |
| Parts line changes | PASS | PASS | Roof hidden: "12 PARTS, opening 3, roof 1, wall 8" becomes "11 PARTS, opening 3, wall 8"; walls and roof hidden: "3 PARTS, opening 3"; all shown again: back to 12. |
| Click a wall with the roof hidden | PASS | PASS | A 4 percent grid scan over the canvas picked a wall after 273 clicks (desktop) and 248 (tablet): "2822 mm wall - page-1:wall-h-1". |
| Click an opening with walls and roof hidden | PASS if you aim, not by scanning | PASS if you aim, not by scanning | The same 4 percent grid scan (484 clicks) hit no opening: the three openings are small boxes about 25 by 8 px. Aiming at the visible boxes works: my pixel search located the three box clusters and clicking its estimates picked "2822 mm opening - page-1:opening-1" after 14 clicks on desktop and 27 on tablet (the misses were my own estimates a few pixels off the thin box; a person who sees the boxes and clicks one has no scan). Before the toggles it could not be done at all. |
| Find a source element, Show on the plan, Back | PASS | PASS | With everything shown again, searching "opening" and picking the first result gives the Traced object panel and "Show on the plan - sheet 1"; the highlight is in the window; Back to the 3D model returns with the same object picked and the three toggles still all pressed. |
| SHOW row layout | PASS with note | PASS | No wrapping at either width (single row, no horizontal overflow). It adds about 56 px above the canvas: canvas top y 562 on desktop (was 506), so about 193 px of the canvas show on the first screen (was 249); tablet canvas top y 615 (was 559), about 428 px visible. Show on the plan still scrolls so the whole button row is in view (row at y 342 to 386, section top y 275, scrollTop 0 in this path). |

### Is the plan centred by default?

Yes, horizontally. Drawings > Sheets & files: the plan sits in the middle of its box at every width I tried: window 2434 x 1636 (your screen size): box 272 to 2422, plan 959 to 1736, margins 687 and 687 px; window 1280: plan centred with 16 px each side; 834: 22 px each side. The plan is vertically fitted to the box (640 px tall at the default), so in a very wide window it stays about 777 px wide with empty space either side. I did not change anything. Capture: screens/centre-wide-2434x1636.png.

### Live assistant overlay (reported by Daniel: it glitches when opened)

- Desktop: opening the Live assistant puts a 400 px panel over the right of the window (x 880 to 1280, y 168 to 800). The page behind does not reflow, so the right part of the screen is covered. Controls under the panel on each screen: Drawings: Add drawing and Sheet controls; Takeoff: the unit selector and 3 others; Design: Printed scale denominator, Apply printed scale, Open Measure to calibrate, Review drawing register, Drawing scope; Visualise: 2D source lines, Regenerate from current PDF, Isometric, Plan, Solid, Fit, PNG; Estimate: the rotate buttons and Drawing scope; Checks: nothing important. The plan itself is cut off at the panel edge.
- Tablet: it opens as a floating 360 x 520 panel at the lower right (x 458 to 818, y 524 to 1044) with the Live assistant pill under it; it covers the plan's rotate and scope controls and, on Visualise, the Isometric / Plan / Solid / Fit / PNG row.
- No layout jump in the first 1.2 seconds (the panel rectangle is identical at 60, 200, 500 and 1200 ms), no page errors, no horizontal overflow. On desktop, pressing the Live assistant bar again does not close it (the minimise button in the panel does). I could not see a flicker in screenshots; what I can show is that the open panel hides working controls and does not make room for them.
- Captures: screens/assistant-<screen>-t60-<size>.png and assistant2-<screen>-open-<size>.png.

Captures for the toggles: screens/kinds-1-initial to kinds-9-direct-click, both sizes.

## Re-walk 22: Live assistant makes room on desktop (1288e202; commit 1288e202, existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile, Synthetic-Printed-Scale-Plan.pdf, real clicks and mouse drags.

| Check | Result | Measured |
|---|---|---|
| Drawings, Design, Visualise with the assistant open (desktop) | PASS | The content now ends where the panel starts: layout right edge 880, panel x 880 to 1280, right margin 400 px, gap 0, no horizontal overflow (page width 1280). Closed, the content is 1280 wide again. |
| Named controls clickable | PASS | Add drawing, Sheet controls, Review drawing register, Apply printed scale, 2D source lines and Regenerate from current PDF: the element at each centre is the control, not the panel. |
| Drag the seam wider and narrower | PASS | Seam (separator "Resize right menu") dragged four times: panel 450 px (content right edge 830, margin 450), 413 (867), 376 (904), 391 (889): the margin equals the panel width every time, gap or overlap 0. The width is capped at about 450 and 376 at the ends. |
| Undock and Dock (desktop) | PASS | Undock from the right menu: content full width again (right edge 1280, margin 0), panel floats at x 904, 360 wide. Dock into the right menu: docked again, 430 px (the width it had), content right edge 850. |
| Collapse the right menu with the assistant open | PASS | The panel goes away with the rail and the content is 1280 wide; expanding brings the panel back docked at 430 with content at 850. |
| Reload with it open | PASS | After a reload it is still open, docked at 430, content right edge 850. Minimise closes it and returns the content to 1280. |
| Switch tabs while open | PASS | Drawings, Design, Visualise shrink the content (margin 400); Takeoff, Estimate, Checks do not (margin 0, they have their own inspector column). |
| Takeoff, Estimate, Checks (inspector hidden by design) | NOTE | Controls hidden under the panel: Takeoff the unit selector (m cm mm ft in) in the Calibration card; Estimate the plan's rotate buttons and Drawing scope; Checks nothing. The unit selector is the one that bites: with the assistant open on Takeoff you cannot change the unit of the known distance without closing it. |
| Tablet unchanged | PASS | Floating panel at x 458 to 818 as before, content width 834, no overflow; still covers Isometric / Plan / Solid / Fit / PNG on Visualise, Rotate clockwise and Drawing scope on Design and Takeoff, and the page number row on Estimate; nothing new covered. |
| Errors | none | No page errors in either run. |

Captures: screens/reflow-<screen>-open-<size>.png, reflow2-seam-1..4-desktop.png, reflow-undocked-desktop.png, reflow-redocked-desktop.png, reflow-collapsed-desktop.png, reflow-reload-desktop.png, reflow-closed-desktop.png.

## Re-walk 23: Visualise first screen, roof-note-sheet plan, pick assist (0e4d995c plus merged f0868b6a, 6fd73a9d, 9feba247; existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile each run, real pointer events. Fixtures are synthetic: Synthetic-Printed-Scale-Plan.pdf, Synthetic-D01-Mixed-Sizes.pdf, Synthetic-Plan-With-Roof-Note-Sheet.pdf and r05-source.svg. No register row ticked; no approval claimed.

### A. Visualise first screen

| Check | Result | Measured |
|---|---|---|
| Canvas share of the first screen | PARTIAL | Desktop: canvas y 407 to 887, footer bar from y 755, so 348 of 480 px (72 percent) is visible without scrolling and the model sits low in it. Tablet: canvas y 460 to 1127, footer from 1067, 607 of 667 px (91 percent) visible. |
| Controls reachable | PASS | Interactive 3D, 2D source lines and Regenerate from current PDF are in view at y 218 (desktop) and y 273 (tablet); the Isometric / Plan / Solid / Fit / PNG row and the Show group (Walls, Openings, Roof) are in view at y 352 (desktop) and y 405 (tablet). No horizontal overflow. |
| 2D source lines, then Show on the plan | PASS | The Show on the plan button changes the view to the plan with the object boxed in blue; the button row stays whole (row y 273, section top 206, scrollTop 0) on both sizes. |
| Back to the 3D model, then Regenerate from current PDF | PASS | After each the first screen is identical to the first capture (canvas y 407 desktop and y 460 tablet, Show group in the same place). |
| Active job bar | PASS | Not shown with a plain PDF (no job, no pills). With an authored design present (SVG source) it appears above the model: "Active job: New project, Live model generation needs a matching PDF up to 30 MB in the local preview" plus the pill "Authored design - not measured from PDF". |
| Two sheets (Synthetic-D01-Mixed-Sizes.pdf, 4 sheets) | NOTE | No scale locked, so there is no 3D model: the text says to set and verify the scale in Takeoff and the 2D source lines are shown. No active job bar. |
| SHOW row on a narrow window (560 px wide) | PASS | The Show row wraps under the Isometric row on its own line (Walls y 636, Isometric row y 584); nothing is cut off, no horizontal overflow. But the canvas starts at y 691, so only 164 of 540 px (30 percent) of it is on the first screen. |
| Odd scrolling | none seen | scrollTop stayed 0 after Show on the plan, Back and Regenerate; the page height grows by about 100 px after Back (summary line moved 1003 to 1103 on desktop). |

Captures: screens/first-1-first-screen-desktop.png and -tablet.png, first-2-2d-lines-*, first-3-show-on-plan-*, first-4-back-*, first-5-regenerated-*, first-6-two-sheets-desktop.png, first-7-authored-design-present-desktop.png, first-8-narrow-560.png. Inspected by eye: first-1 (both), first-3 desktop, first-6, first-7, first-8; the other desktop/tablet pairs are covered by the measured numbers above and were not each opened.

### B. Roof-note-sheet plan (Synthetic-Plan-With-Roof-Note-Sheet.pdf, 2 sheets)

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| Model builds | PASS | PASS | /api/plan-trace answered 200 once (page 1, 8 wall runs); status automatic-approximate; "Plan sheet 1 - 8 wall runs - 3 openings - 12 source-linked objects - 1:100 verified calibration"; no page errors; the 3D model is drawn (roofnote-1). |
| Roof says where the pitch came from | PASS | PASS | Picking the roof via Find a source element shows "Estimated hip roof, 15.0 degrees" and "15.0 degrees pitch read from source sheet 2", with "Sheet 2: roof pitch 15 degrees" and "Sheet 2: hip roof" quoted (roofnote-2). Roof joins, overhangs and framing are stated as not surveyed; presentation only. |
| "How this model was generated" | NOT OPENED | NOT OPENED | The heading is in the page text under the summary line, but my script did not find it as a summary element, so I did not open it or read what it says. |

Captures: screens/roofnote-1-model-desktop.png, -tablet.png, roofnote-2-roof-picked-desktop.png, -tablet.png (all four opened).

### C. Pick assist (9feba247), Synthetic-Printed-Scale-Plan.pdf

How measured: a click only counts as a pick if the selection changes from a known reset opening, which I reselect with a real click before every test click; a click that picks nothing leaves the reset opening selected. Opening boxes were located by diffing screenshots of opening-1, opening-2 and opening-3 selected.

| Check | Desktop | Tablet | Detail |
|---|---|---|---|
| Roof hidden, 4 percent grid scan (24 x 24 = 576 clicks over the visible canvas, row by row from the top left) | 31 walls (5.4 percent), first wall at click 396 | 68 walls (11.8 percent), first wall at click 276 | No roof picks, no changed view (Isometric stays on). Not comparable click-for-click with the earlier 273 / 248, which used a different grid. A hand ladder over the model (earlier walk, same fixture) reached the first wall at click 114 desktop and 101 tablet. |
| Walls and roof hidden, aim at each opening by eye | 3 of 3 on the first click | 3 of 3 on the first click | Box sizes 22x17, 24x15, 26x19 px desktop; 30x22, 34x20, 36x26 px tablet. Earlier result was 14 / 27 clicks. |
| Near-miss reach (straight below / beside the box centre) | picks to 14-16 px below and 16-20 px beside; not at 20 below, 30 beside | picks to 16 px below and 20 px beside; not at 20 below, 30 beside | Below the box edge that is about 6 to 8 px past the outline. A click 12 px past the outline (about 20 px below centre) does not pick. |
| Far click (30 px or more from any opening, five points across the canvas) | nothing selected, 5 of 5 | nothing selected, 5 of 5 | Nearest of those points was 181 px (desktop) and 269 px (tablet) from an opening. |
| Everything shown, orbit drag does not select | FAIL, 1 of 4 | FAIL, 1 of 4 | Drags that start on empty background (3 of 4 per size) leave the selection alone. A drag that starts on a wall orbits AND selects that wall when the button is released: desktop opening-1 became wall-h-3, tablet opening-1 became wall-v-8 (screens/pick3-2-everything-tablet.png shows the rotated model with the wall in blue). Cause: SourceModelViewer.tsx line 451 listens for "click" with no drag-distance check, and the browser still fires click after a short drag on the same canvas. |
| Everything shown, a direct click on a wall picks a wall, not a neighbouring opening | PARTIAL | PARTIAL | Six clicks on pixels of the wall highlights: desktop 6 of 6 walls (wall-h-1 once, wall-h-2 five times), none an opening; tablet 4 walls, 1 roof, 1 unchanged (opening-1 stayed selected). The points were taken from the pixels that differ between the wall-h-1 and wall-h-2 highlights, so a pick of the other wall counts as a wall here; this is weaker than a click aimed at one named wall. |

Captures: screens/pick3-1-openings-only-desktop.png and -tablet.png, pick3-2-everything-desktop.png and -tablet.png, pick4-2-roof-hidden-grid-desktop.png and -tablet.png.

Not covered: a grid scan with the roof shown; a click exactly on a wall line that is next to an opening, aimed at one named wall; the two-sheet and authored-design first screens on tablet; opening the "How this model was generated" disclosure.

## Re-walk 24: orbit drag guard (81ffb58c), "How this model was generated", roof-shown grid (existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile, Synthetic-Printed-Scale-Plan.pdf, everything shown (Walls, Openings, Roof all on), real pointer events. The press travels 90 px by 30 px in 10 steps. "Camera orbited" means more than 1500 canvas pixels changed between a screenshot before and after the drag. Start points were found by diffing screenshots of each object selected through search, then trying highlight pixels with plain clicks.

| Check | Desktop | Tablet | What I saw |
|---|---|---|---|
| Drag that starts on a wall | PASS | PASS | Selection stayed opening-1 (the reset object); camera orbited (13,909 and 55,778 pixels changed). The start point was proven to pick wall-h-1 with a plain click, but only with the roof hidden (the roof sits in front of the walls in this view); the drag itself was done with everything shown. |
| Drag that starts on an opening | PASS | PASS | Selection stayed wall-h-1; camera orbited (15,860 and 56,356). The start point picks opening-1 with a plain click with everything shown. |
| Drag that starts on the roof | PASS | PASS | Selection stayed opening-1; camera orbited (17,068 and 55,080). The start is a roof highlight pixel and a plain click there picks roof-estimated-main. |
| Drag that starts on empty background | PASS | PASS | Selection stayed opening-1; camera orbited (14,751 and 58,104). |
| Slow small click (press, wobble of 2 px then 3 px over about a second, release 3.6 px from the press) still picks | NOT SHOWN | PASS | Tablet: wall-h-1 picked from opening-1 (roof hidden for this check). Desktop: the point that picked the wall in the search step did not pick it in the wobble run or in the plain click run, so I have no valid desktop result for this. |
| Press that travels 7.8 px does not pick | PASS | PASS | Selection stayed at the reset object on both sizes (done at a point that picks a wall). |
| Plain click on a wall still picks a wall | PASS | PASS | Desktop and tablet: the start-point search found a point whose plain click picks wall-h-1 (20 and 7 candidates tried). The tablet re-run click at the same point picked wall-v-5, a neighbouring wall. |
| "How this model was generated" | PASS | PASS | The disclosure opens under the summary line. It says: automatic vector linework trace of one sheet; closed axis-aligned wall bands (filled dark poche) plus collinear gap detection and short window gaps; the source PDF's SHA-256 hash; scale 1:100 (35.2778 mm per PDF point) reported by the X-Ray engine and recorded as verified; this is NOT a coordinated CAD/BIM model and NOT a quantity schedule; a wall band is a closed rectangle with measured thickness 60 to 400 mm; curved walls and diagonal geometry are not recovered. I read the first 1,400 characters. |
| Roof shown, 24 x 24 grid (576 clicks, row by row from the top left) | NOT RUN | 32 walls (5.6 percent), 73 roof (12.7 percent), first wall at click 199 | Tablet only. 471 clicks left the reset opening selected (a miss, or the opening itself). No view changes. Desktop: no point proved to pick any object with everything shown at the start camera, so no valid reset object and no grid. |

Captures (all opened for the drag set): screens/drag-1-from-wall-desktop.png and -tablet.png, drag-2-from-roof-*, drag-3-from-opening-*, drag-4-from-empty-*, how-generated-desktop.png and -tablet.png, grid-roof-shown2-tablet.png. Opened by eye: drag-1 tablet (model rotated, opening-1 still selected), drag-2 roof desktop, how-generated desktop; the rest are covered by the measured numbers.

Not covered: the desktop wobble click; the desktop roof-shown grid; a wall start proven with the roof shown (the roof is in front of the walls in this view).

## Re-walk 25: electrical worksheet, phases and boards (N-07, N-02), independent check of 0c85c878 (existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile, real clicks, typing, file uploads and a reload. My own synthetic data, none of Codex's fixture files: boards MSB-A (12 ways) and SUB-B (6 ways), circuits A1 to A4 and B1 to B3. Read first: proof/growth/2026-10-25-n-phases/steps/N-07.md and N-02.md. The worksheet is not under Design: it is Estimate (Costs and pricing) > Industry worksheets > Industry worksheet = electrical.

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| Per-phase sums by hand | PASS | PASS | MSB-A: A1 7.5 kW L1, A2 4.5 kW L1, A3 5.0 kW L2, A4 2.0 kW L3. Page shows L1 12, L2 5, L3 2, connected 19. By hand 7.5+4.5 = 12 and 5 and 2, total 19. SUB-B (B1 3 kW L2, B2 9 kW 3-phase, B3 1.5 kW L3): page shows L1 3, L2 6, L3 4.5, connected 13.5. By hand B2 splits 3 per phase, so L1 3, L2 3+3 = 6, L3 3+1.5 = 4.5. Totals row L1 15, L2 11, L3 6.5, connected 32.5; by hand 12+3, 5+6, 2+4.5 and 19+13.5. |
| Imbalance and finding | PASS | PASS | MSB-A shows 83.3 percent (L1 to L3); by hand (12 - 2) / 12 = 83.3. SUB-B shows 50 percent (L2 to L1); by hand (6 - 3) / 6 = 50. I set a 25 percent limit with my own source text on MSB-A only; the sentence is "Board MSB-A: the connected-load imbalance is 83.3%, with L1 heaviest and L3 lightest, above your 25% threshold from my own synthetic limit, not a standard; check MSB-A way 1 (circuit A1) and MSB-A way 4 (circuit A2)." It names the board, both ways on the heaviest phase with their circuits, and both phases. SUB-B has no limit and shows Not supplied and Not judged. |
| Missing diversity stays Unknown | PASS | PASS | A4 had a blank diversity: MSB-A demand shows Unknown, and so does the grand total demand. SUB-B (all three factors given, 0.5, 1, 0.9) shows 11.85; by hand 1.5 + 9 + 1.35. |
| CSV with the new phase and equipment columns | PASS | PASS | 4 rows imported (pasted); the way table shows phase L1, L1, L2, L3, device DEV-X1, rating 32 with the source text I typed, revision R1, and "Imported from pasted CSV, line N" on every row. |
| OLD CSV without the new columns | PASS | PASS | 3 rows (circuit, board, way, load kw, diversity only) imported from an uploaded file. The way table shows phase "not stated" for all three; the phase table shows SUB-B L1, L2, L3 and imbalance as Unknown, the grand-total phase columns also Unknown, demand 11.85 still worked out. Setting each circuit phase by hand afterwards gave the numbers above. |
| Bad rows refused, nothing imported | PASS | PASS | A 4-row file with a bad way "x", phase "L4", load 0 and a device with no rating gave: "Line 3: the way x is not a whole number of 1 or more. Line 3: the circuit phase L4 is not one of L1, L2, L3, 3-phase, not stated. Line 4: the load 0 is not a plain number greater than zero ... Line 5: the device, rating, rating source and revision must either all be filled or all be blank. Nothing was imported". The good first row (C9) was not imported either: circuit loads stayed 7 and ways 7 before and after. An unknown column ("phase") is refused by name, line 1. Re-importing a file with the same name is refused line by line. |
| Reload | PASS | PASS | Draft saved flag true before reload. After reload: 7 circuit loads, 7 ways, 2 boards, threshold 25 and its source text, circuit 5 phase L2. The old result was still shown, and pressing Calculate gave identical tables and the same finding. |
| Cut-off, collapsing or badly scrolling tables | PARTIAL | PARTIAL | No page-wide overflow (document width 1280 and 834). Each result table sits in a keyboard-focusable scroller with a "Scroll sideways" note. Desktop: the worksheet column is only 496 px wide (the pricing and measured-geometry panels take the sides), so the 1120 px phase table shows about six columns at a time: Largest imbalance, Your threshold and Within threshold are off screen until you scroll sideways (elec-3 left and right). The way table is 760 px, the board table 520 px, both scroll. Tablet: scroller 726 px, phase table needs 1120 so Your threshold is cut at the edge, the board table fits, the way table scrolls. When scrolled right the table caption scrolls away with the table (elec-5-waytable-right-tablet.png). No clipped buttons or labels found by a script on either size. |
| Wording that claims compliance, safety or sign-off | PASS | PASS | Every hit is a denial: "Draft - not electrical engineering sign-off", "Not a cable selection, a protection design, or a compliance statement", "do not ... establish compliance with a wiring standard; a licensed electrical designer must review before issue", "not a certificate", "does not prove actual phase loading or compliance". No sentence says compliant, safe, passed or approved. Test-results text uses "pass limit" for the limit the user enters. |
| Browser errors | none | none | No page errors and no console errors on either size. |

Things that would confuse an electrician or look like gaps:
1. Two pasted CSVs collide. Both are called "pasted CSV", so the second paste (different circuits) is refused as "already imported": "Line 2: a load from Imported from pasted CSV, line 2 is already in the list, so this file looks already imported. Remove those loads first, or rename the file." A pasted table has no file name to change. Uploading the second one as a file with a different name works. Seen on both sizes (screens/elec-10-second-paste-refused-desktop.png).
2. Unknown way phases are not said in the circuit-against-ways result. With circuits B1 and B2 on ways whose phase is "not stated" (and, in a second case, B2 typed as 3-phase), the section reads "The load schedule and the board schedule name the same circuits on the same boards" with no issues, and nothing says the phases could not be checked. The code computes phaseReconciled as null for this case (circuitBoardJoin.ts) but the result panel (ElectricalDraftResult.tsx) only prints "consistent". The way table does show "not stated" explicitly (screens/elec-11-three-phase-way-not-stated-tablet.png), so the gap is the headline, not the data.
3. A 3-phase circuit on a single way with the way phase not stated raises no finding; the 3-phase "missing phase way" check only fires when the way phases are stated.
4. The phase table's important columns (imbalance, threshold, within threshold) are the last ones, off screen on desktop. The sentence under the table repeats the finding, which softens this.
5. "Within threshold: No" and "Your threshold" columns read clearly; the grand total demand is Unknown whenever any one board is Unknown, which is stated in the note.

What I could not verify: that the 3-phase even split is right for a real load (it is stated as an estimate); any unseen layout at widths other than the two; the Design tab path Chief named (the worksheet is under Estimate); behaviour with more than a handful of rows (limits of 500 loads, 2000 ways were not tried).

Captures (opened): screens/elec-3-loadtable-left-desktop.png, elec-3-loadtable-right-desktop.png, elec-3-loadtable-left-tablet.png, elec-5-waytable-right-tablet.png, elec-8-bad-rows-refused-tablet.png, elec-9-after-reload-desktop.png, elec-10-second-paste-refused-desktop.png, elec-11-three-phase-way-not-stated-tablet.png. The other captures from these runs were not opened by me and are not committed; the numbers above come from reading the page tables.

## Re-walk 26: chat 89's three first-screen changes, checked independently (Takeoff, Design, Estimate; existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile per run, real clicks, wheel, key presses, file uploads and reloads. Read first: the three steps notes (takeoff-first-screen/steps/TAKEOFF-FIRST-SCREEN.md, design-first-screen/steps/DESIGN-FIRST-SCREEN.md, estimate-first-screen/steps/ESTIMATE-FIRST-SCREEN.md). My fixtures: the synthetic printed-scale plan for Takeoff (89 used a different synthetic plan, so tablet numbers differ by a few px), the labelled demonstration design for Design, and my own three-rate CSV for Estimate. "Visible" means pixels of the box inside the window above the 45 px footer bar, measured as 89 measured them.

### 1. Takeoff > Measure

| Claim by 89 | My number, desktop | My number, tablet | Verdict |
|---|---|---|---|
| Scale unset: plan top y 467, 288 px visible, 299 px above (desktop); y 442, all visible (tablet) | y 467, 288 px of 454, 299 px above | y 450, all 566 px visible, 282 above | SAME on desktop; tablet 8 px lower with my plan (566 px tall, not 573) |
| One merged notice, role alert, steps first, lineage text kept, Review drawing register kept | one notice, 90 px, role alert, text "Set the scale to start measuring ... Drawing lineage needs attention: Lock a calibration tied to the active source drawing and sheet.", 1 Review drawing register button | one notice, 72 px, same text, same button | SAME |
| Printed-ratio card moved to the Calibration column | card at y 783 to 907 on the right, not on the first screen (window 800 px) | card at y 2122 to 2194, about two screens below the plan | SAME, but see note 1 |
| Tool row collapsed (28 px bar) while the scale is unset | collapsed, 28 px | collapsed, 28 px | SAME |
| Expand by click, state survives reload; collapse survives reload | expanded survives, collapsed survives | same | SAME |
| Apply printed scale (typed 100) locks the scale and the tool row opens by itself; Scale set card; Measure a run selects Run | locked (store flag true), row opened by itself, "Scale set: 1:100 - Sheet 1 ... Measure a run", Run pressed | same | SAME |
| Locked state: plan y 496, 259 px visible | y 495, 260 px visible | y 471, all visible | SAME (1 px) |
| A shortcut with the row collapsed | A selects Area, L selects Run, with the row collapsed | same | SAME |
| Run works (89: Run selected) | two real clicks on the plan and Finish trace made a run: Measurements 0 to 1, "Run 01" in Trace details, orange line drawn | not repeated on tablet | PASS desktop |

Extra checks: the scale stayed locked after a reload and the tool row stayed expanded. Browser errors: none.

Differences and things to know:
1. The only way to apply the printed scale is now a card under the Calibration panel. The notice above the plan says "(or apply the scale printed on the PDF)", but on desktop the card is below the fold of the right column and on tablet it is more than 2000 px down the page, under the plan. Someone following the notice has to scroll to find it (tk-1 desktop and tablet captures). 89 states this in its limits.
2. "Tools disabled until the scale is locked" is only a look. With the scale unset the tool buttons are greyed (opacity 0.45) but are not disabled and have no aria-disabled. Pressing L while the row is collapsed selects Run (pressed true), and clicking the greyed Run button also selects it. I did not draw a run with no scale. Probably the same as before this change; I could not tell from the tree.
3. Review drawing register is still there and works, but it does not open a register: it navigates to Project > Project overview (sheet count, measured runs cards, the plan), where no register is visible on the first screen (tk-8 capture). The alert role and the button are intact, so the lineage warning was not lost.
4. The expanded row is 86 px (desktop) and 74 px (tablet) tall and pushes the plan 58 px down on desktop (y 467 to 525, visible 288 to 230).

Captures (opened): screens/tk-1-first-screen-scale-unset-desktop.png, tk-1-first-screen-scale-unset-tablet.png, tk-2-tools-expanded-scale-unset-desktop.png, tk-5-run-drawn-desktop.png, tk-8-review-register-desktop.png.

### 2. Design > Architectural workspace

| Claim by 89 | My number, desktop | My number, tablet | Verdict |
|---|---|---|---|
| As it opens: plan and 3D at y 542, 213 px visible, 362 above (desktop) | y 542, 213 px of 400, 362 above (plan and 3D side by side, same top) | plan y 590 (360 px, all visible); 3D y 951, 116 px visible | SAME as 89 on both |
| Header collapsed: desktop y 510, 246 px; tablet 3D visible 162 px | y 510, 246 px | 3D 162 px | SAME |
| Both collapsed: desktop y 440, 316 px visible; tablet plan y 440, 3D visible 267 px | y 440, 316 px | plan y 440, 3D 267 px | SAME |
| Both rows are collapsible by click | yes (Design header, Drawing tools bars) | yes | PASS |
| Collapsed state remembered after a reload | header alone collapsed survives; both collapsed survive | same | PASS |
| Shortcuts still work collapsed | after focusing the plan, W selects Wall with both rows collapsed | same | PASS |
| Expanding both again returns the layout | plan top 531 (default was 542) | 590 (default 590) | SAME within 11 px (89 allows 14 px; the header status line reads "Saved design workspace" after a reload) |

What hides when collapsed (desktop, buttons visible from 34 to 15): Load demonstration, Backup, Restore, Select, Wall, Door, Window, Slab, Roof, Line and the rest of the drawing tool buttons. The tabs (Drawing studio, Door and window schedule, Materials and cost, Drawing sheets, AI layout), the level selector, Orbit, Fly, Walk-through, Colors, Export DXF and Export DWG stay visible. Nothing disappeared for good: each hidden control returns when its bar is expanded.

Not verified: "remembered per project". The Project dialog's New button opened its own dialog and did not create a second project in my run (title stayed on the renamed project), so I could not compare two projects. I did not try Project library. The tablet capture shows the header and tool rows expanded with the 3D model only partly visible under the plan (dg-1-first-screen-tablet.png).

Captures (opened): screens/dg-1-first-screen-tablet.png, dg-3-both-collapsed-desktop.png, dg-5-project-menu-desktop.png (the Project dialog).

### 3. Estimate > Priced worksheet

Own CSV: WX-1 bracket 4.25, WX-2 cover plate 2.10, WX-3 cable clip 0.35 (ea), tax exclusive 10 percent, quantities 2, 5, 10.

| Claim by 89 | My number, desktop | My number, tablet | Verdict |
|---|---|---|---|
| No lines: card at y 434, 161 px visible (desktop); y 422, 143 px (tablet) | y 434, 161 of 161 | y 422, 143 of 143 | SAME |
| Review form after Use rate: y 468, all 276 px visible (desktop); y 456, 276 px (tablet) | y 468, 276 of 276 | y 456, 276 of 276 | SAME |
| Three lines: first line y 536, 202 px visible (desktop); y 524, 202 px (tablet) | y 536, 202 of 202 | y 524, 202 of 202 | SAME |
| Priced lines first in the tab, then Go to row | lines region y 536; Go to row y 1344; Draft quote, Preliminaries and the rest below | Go to row y 1314 | PASS for order; the Go to row is not on the first screen with three lines |
| Subtotals are with the lines | by hand 8.50 + 10.50 + 3.50 = 22.50: page "AUD 22.50 - tax excluded (10%) - 3 lines"; after removing the last line 8.50 + 10.50 = 19.00: page "AUD 19.00 ... 2 lines" | same figures | PASS arithmetic |
| Line amounts | 2 x 4.25 = 8.50, 5 x 2.10 = 10.50, 10 x 0.35 = 3.50 | same | PASS |
| Go to row reaches every section | all six buttons (Draft quote, Preliminaries, Scenarios, Supplier comparison, Escalation, Discount and margin) bring their section to the top of the scroll area, each time | same | PASS |
| Export CSV | file project-priced-worksheet.csv, 3 data rows with description, code, quantity, unit, rate, line amount (8.50, 10.50), currency AUD, tax basis exclusive, supplier, source file wx-rates.csv, source line and hash | same | PASS |
| Remove a line, reload | 3 lines to 2 lines, subtotal to 19.00; after reload 2 lines, first at y 434 (no lower than before) | 2 lines, y 422 | PASS |

Differences: with three lines the subtotals sit at y 1186 (desktop) and y 1174 (tablet), so they are first in the tab in order but 0 px visible on the first screen; the "Reviewed rate applied" notice and the save line stay above the first line after each save (the first line is 100 px lower than after a reload, 536 against 434 on desktop). The tablet capture shows the third line cut at the bottom edge of the window (es-3-three-lines-tablet.png), which is just scrolling. Browser errors: none on any of the three walks.

Captures (opened): screens/es-3-three-lines-desktop.png, es-3-three-lines-tablet.png.

### 4. Anything cut off, lost or confusing

- Nothing cut off or overlapping on either size in the screens I opened; no page-wide horizontal overflow was seen.
- Lost or moved: the printed-ratio card (now deep under Calibration; see Takeoff note 1); the Design header buttons (Load demonstration, Backup, Restore) and tool buttons while their bars are collapsed; the Estimate Go to row and subtotals are no longer near the top once there are lines. All can be reached.
- The lineage warning is not lost: it is the same alert with Review drawing register, but that button opens Project overview, not a register (Takeoff note 3).
- Not verified: second-project behaviour of the collapse state, the Run tool when the scale is unset, the tablet Run draw, and any width other than the two.

## Re-walk 27: electrical single-line diagram and circuit rename (N-01), independent check of 3941be4c (existing dev server on port 8080, evidence only)

Desktop 1280x800 and tablet 834x1112, fresh Chrome profile, real clicks, typing, uploads, a download and a reload. My own data, none of Codex's fixtures. Read first: proof/growth/2026-10-25-n-diagram/steps/N-01.md and the diagram and rename source. Where it lives: Estimate > Costs & pricing > Industry worksheets > electrical. The diagram appears under the result after Calculate electrical draft. Important: it is built from the "Circuit identity" list (Listed circuit rows), not from the load schedule. Nothing appears until at least one circuit is listed there.

My data: boards MB-1 (8 ways) and SB-2 (6 ways); listed circuits KIT-1 (MB-1, "Kitchen power"), LGT-2 (MB-1), PMP-3 (SB-2) and SPR-4 (SB-2, no way, no load); loads and ways by CSV (KIT-1 6 kW way 1 L1, LGT-2 1.5 kW way 2 L2, PMP-3 3.2 kW SB-2 way 1 L3, X-9 0.8 kW SB-2 way 5 L1); a typed second way for LGT-2 (MB-1 way 3, L2); one drawing DWG-1 with a typed mention of KIT-1.

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| 1. Diagram matches what I entered | PARTIAL | PARTIAL | 5 rows (KIT-1 1, LGT-2 2 because it has two ways, PMP-3 1, SPR-4 1), 25 nodes (5 each of source, board, way, circuit, load), 20 arrows, svg 1100 x 514 (34 + 5 x 96 = 514). Each listed circuit id is there; each row labelled with its id: "Way 1 on MB-1 - KIT-1", "6 kW on MB-1 - KIT-1", "Way 2 on MB-1 - LGT-2", "Way 3 on MB-1 - LGT-2", "3.2 kW on SB-2 - PMP-3". SPR-4 reads "Way not assigned" and "Load not supplied", nothing invented. Load kW on the diagram match the load schedule for the listed circuits (6, 1.5, 3.2). BUT: (a) X-9 (0.8 kW, SB-2 way 5, in my load schedule and way list) is not on the diagram and nothing says so, because it is not in the Listed circuit list; (b) each board is repeated once per circuit row, not shown once (MB-1 three times, SB-2 twice), and a board with no listed circuit would not appear at all; (c) LGT-2 with two ways shows its 1.5 kW load on both rows, so adding the kW labels gives 12.2 kW where the load schedule says 10.7 kW for those circuits (6 + 1.5 + 3.2) - a reader summing the diagram double counts; (d) only the first load of a circuit is shown. |
| Own numbers against the load schedule | PASS | PASS | Load schedule: MB-1 KIT-1 and LGT-2 7.5 kW (6 + 1.5), SB-2 PMP-3 and X-9 4.0 kW (3.2 + 0.8), total 11.5. The board count on the diagram, 8 ways and 6 ways, matches the boards I imported. |
| 2a. Rename KIT-1 to OVEN-7 (typed in the Listed circuit box, leave the box) | PASS | PASS | Diagram: all five KIT-1 nodes now read OVEN-7, no KIT-1 label left, 25 nodes. Board way table: way MB-1/1 now OVEN-7. Load schedule: board MB-1 circuits "OVEN-7, LGT-2". The typed mention of KIT-1 on DWG-1 became OVEN-7. Total still 11.5. |
| 2b. Rename to an id that already exists (LGT-2 to PMP-3) | FAIL | FAIL | Not refused: no message and the form changed. LGT-2's load and both of its ways were rewritten to PMP-3. Result: "Circuit PMP-3 is listed more than once. Only the first entry is used." and the load schedule total fell from 11.5 to 8.3 kW (PMP-3 on SB-2, 3.2 kW, is dropped as the duplicate; SB-2 now shows only X-9). The diagram grew to 8 rows / 40 nodes with a "Way 3 on MB-1 - PMP-3; registry board SB-2" row. Nothing says that 3.2 kW left the schedule. |
| 2c. Rename to an empty id | FAIL | FAIL | Not refused: the registry row, the load LGT-2 and both LGT-2 ways all became blank. Calculate then shows one error and no results or diagram at all: "Circuit 2 id: enter the identifier." in one run and "Load 2 circuit: enter the identifier." in another with the same steps. Typing LGT-2 back into the registry row does not restore the load and way ids; they stay blank and must be retyped by hand. |
| 3. Stale mention in an imported CSV | PASS | PASS | Imported mention DWG-1, KIT-1, MB-1 from dwg-mentions.csv. After the rename to OVEN-7 the check says: "DWG-1 mentions circuit KIT-1, which is not in the circuit list. Source: Imported from dwg-mentions.csv, line 2." The old id also stays in the imported mention row, as the page says it will. |
| 4. SVG export | PASS | PASS | Button "Export diagram SVG" downloads electrical-single-line.svg (13,841 bytes, 25 node groups, title "Electrical single-line view from entered records", description "This is a draft view..."). Opened as a file in a new tab it is the same diagram at 1100 x 514, legible, nothing cut at the default ids. Source reference text is shortened with "..." in the file itself ("8 ways; Imported from pas...", "L1; Imported from my-load..."); the full text is only in a hover title. |
| 5. Reload | PASS | PASS | After the rename and reload: every form value identical (checked as one string), 4 listed circuits, same ids, 25 nodes, same SVG size. |
| 6. Layout | PARTIAL | PARTIAL | No page-wide overflow (1280 and 834). The diagram sits in a keyboard-focusable scroller (role region, tabindex 0): 494 px wide on desktop, 724 px on tablet, content 1100 px. Shift + mouse wheel scrolls it sideways (500 px desktop, 376 px tablet). At tablet width the Circuit column is cut at the edge and the Load column is out of view until you scroll; unlike the tables nearby, the diagram has no "Scroll sideways" note. The Export button is not cut off. |
| Text cut inside the diagram | FAIL for long ids | FAIL for long ids | With ids up to 5 characters, no text exceeds its box. A 37-character circuit id (KITCHEN-RANGE-OVEN-CIRCUIT-LONG-ID-01) makes all five of its labels run past their boxes (label widths 304 to 377 px in boxes of 155 to 220 px) and over the next box; the screen capture shows "Source - KITCHEN-RANGE-OVEN-CIR" running into the board node. |
| 7. Wording | PASS | PASS | Banner "Draft - not electrical engineering sign-off"; the section says "This is a draft view of supplied records; it does not read or verify a drawing." No compliance, safety, passed or approved claim anywhere in the worksheet text. |

What would confuse an electrician:
1. The "Source - KIT-1" box is the text you typed as the source reference of the listed circuit ("my register line 1"), not a supply or incomer. Read as a single-line diagram it looks like the supply.
2. "Board MB-1 - KIT-1" repeats the board once per circuit, so the picture shows MB-1 three times with no link between them.
3. The way box shows phase and source text ("L1; Imported from my-load...") but not the device, rating or revision that the way table next to it holds.
4. The identity checks next to the diagram list "does not appear on any drawing / any schedule" for most circuits when only a few mentions were entered; that is correct for my data but long.

What the diagram cannot do that an electrician would expect (plainly):
- It is a list of circuit chains, not a single-line diagram in the usual sense: there is no incoming supply, no main switchboard feeding sub-boards, no busbar, no board hierarchy; boards are not connected to each other.
- No protective device, rating, cable type or size, phase colours or symbols on the picture; the device, rating and revision are only in the way table.
- It draws only circuits that are in the Listed circuit list. A circuit that is only in the load schedule or way list (my X-9, 0.8 kW) is missing from the diagram with no warning, and so is a board with no listed circuit.
- A circuit with two ways is drawn as two full rows and its load shows twice.
- A 3-phase circuit is not drawn across three phases (I did not test this case).
- Only the first load of a circuit is shown; no diversity or demand.
- It cannot be edited or laid out by hand, only regenerated; SVG export only (no PDF, PNG or print layout); 300 circuit-way rows at most.
- It does not read a drawing; every box comes from typed or CSV rows.
- Rename is safe only for a fresh id: a duplicate or empty id is accepted and changes other schedules (see 2b and 2c).

What I could not verify: a 3-phase circuit on the diagram; a very large board set (the 300-row limit); the rename when the old id is also used in containment routes, protection or test records (the code changes those; I did not enter any); how it looks at widths other than the two; any qualified electrical review.

Captures (opened): screens/dia-1-diagram-tablet.png, dia-2-exported-svg-desktop.png, dia-4-rename-to-existing-tablet.png, dia-6-long-id-desktop.png.

## Re-walk 28: Codex's fixes for the four findings of re-walk 25 (merged dc01f05b; headless Playwright only; existing dev server on port 8080; evidence only)

Desktop 1280x800 and tablet 834x1112, fresh profile, real clicks, typing and uploads, a reload. My own boards MSB-A (12 ways) and SUB-B (6 ways) and circuits A1 to A4 and B1 to B3, as in re-walk 25. Read first: proof/growth/2026-10-26-n-phase-audit-fixes/steps/N-02.md and N-07.md. The result tables are now cards (one card per board, one per way, one for all boards).

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| Hand checks, no regression | PASS | PASS | MSB-A card: connected 19 kW, L1 12, L2 5, L3 2, largest imbalance 83.3% (L1 to L3) (by hand (12 - 2) / 12), threshold 25% with my source text, within threshold No, demand Unknown (A4 has a blank diversity). The finding sentence still names board MSB-A, way 1 (A1), way 4 (A2). After typing B1 L2, B2 3-phase, B3 L3: SUB-B card connected 13.5, demand 11.85, L1 3, L2 6, L3 4.5, imbalance 50% (L2 to L1); all-boards card 32.5 kW, L1 15, L2 11, L3 6.5, demand Unknown. All identical to re-walk 25. |
| 1. Way phases not stated: text no longer calls it consistent | PASS | PASS | With the old-format file (no phase columns): "The load schedule and the board schedule name the same circuits on the same boards, but phase agreement could not be checked because one or more circuit or way phases are not stated." followed by one line per row, "Phase comparison for circuit B1 at board SUB-B way 1 could not be checked: circuit phase not stated, way phase not stated." (also B2, B3). With all four MSB-A phases stated the line reads "... and the stated circuit and way phases agree." (read from the page text; the ph-2 tablet capture shows the could-not-be-checked case). |
| 2. 3-phase circuit on one way with way phase not stated | PASS | PASS | Now reported: "Phase comparison for circuit B2 at board SUB-B way 2 could not be checked: circuit phase 3-phase, way phase not stated." It says could not be checked, not that it is wrong, and gives no suggestion of three ways or a 3-pole device. |
| 3. Two different pasted load CSVs, one after the other | PASS | PASS | The second paste imports ("Imported 3 circuit loads and ways from pasted CSV 2", the first was "pasted CSV 1"). Way cards show "Imported from pasted CSV 1, line 2 to 5" for A1 to A4 and "Imported from pasted CSV 2, line 2 to 4" for B1 to B3, and they are the same after a reload and after renaming A1 and B1. |
| 3b. The same for the other import boxes | FAIL | FAIL | Still refused: a second different pasted boards CSV ("Line 2: a board from Imported from pasted CSV, line 2 is already in the list, so this file looks already imported ... rename the file", nothing imported) and a second different pasted mentions CSV (same wording). Only the circuit-loads box got the numbered names. Uploading the second file with its own name works (boards: second-boards.csv imported; mentions: sch-mentions.csv imported). I did not test the containment and test-result import boxes. |
| 3c. Identity check reads each mention's source | PASS | PASS | One pasted and one uploaded mentions batch, then renaming A1 to A1X and B1 to B1X: "DWG-1 mentions circuit A1, which is not in the circuit list. Source: Imported from pasted CSV, line 2." and "SCH-1 mentions circuit B1, which is not in the circuit list. Source: Imported from sch-mentions.csv, line 2." Each source is correct. |
| 4. Phase cards readable | PASS | PASS | Desktop: each board card is 496 px wide, two columns of label and value; Largest imbalance, Your threshold, Threshold source and Within threshold are all on the card with no sideways scrolling (card regions scroll width equals client width, 496 and 726 px). Tablet: cards 726 px wide, same two columns; no value cut off; no page overflow (1280 and 834). The previous 1120 px table and its scroller are gone, and so is the caption that scrolled away: each card carries its board name as a heading. Each board card is 291 px tall. |
| Reload | PASS | PASS | After a reload the cards, the way sources and the phase-unknown lines are unchanged. |
| Wording | PASS | PASS | Same denials as before ("Draft - not electrical engineering sign-off", "compliance statement" denied); no claim of compliance, safety or sign-off. |
| Browser errors | none | none | No page or console errors. |

Still wrong or open:
1. The second-different-paste fix covers circuit loads only; the boards and mentions boxes still show the "already imported ... rename the file" refusal for a different second paste (3b).
2. A 3-phase circuit on a single way is only "could not be checked"; nothing says a 3-phase circuit normally needs a way for each phase or a 3-pole device. I am not claiming that is wrong, only that an electrician reading it gets no guidance.
3. Not re-tested this time: the single-line diagram rename failures from re-walk 27 (duplicate and empty id) are a different change and were not part of this delivery.

Captures (opened): screens/ph-2-join-phase-unknown-tablet.png, ph-3-after-typed-phases-desktop.png, ph-3-after-typed-phases-tablet.png. The other captures from these runs were not opened and are not committed.

## Re-walk 29: the tracer's new no-wall refusal (merged c3e5e4f2), independent check (headless Playwright only; own clone at c008d8a3, own dev server on port 8121; evidence only)

Desktop 1280x800 and tablet 834x1112. Each file got a fresh headless Chromium context, real clicks and a real file upload, plus one Regenerate and one reload. Read first: proof/growth/2026-10-26-trace-no-wall-message/steps/TRACE-NO-WALL-MESSAGE.md and `describe_no_walls` in engine/python/xray/plan_trace_protocol.py. Path: Open drawing, then Visualise > 3D viewer > Existing building visualisation. Files: the six plan-styles PDFs (proof/growth/2026-10-26-plan-styles/fixture/: one plan, 8 walls, 3 openings, printed "SCALE 1:100 @ A3"), plus four synthetic PDFs of my own that reach the message's other branches (walk-29/make-edge-cases.mjs, same plan and note):
- X1: black filled walls, 12 pt (about 420 mm).
- X2: 0.3 grey filled walls, 12 pt.
- X3: no vector shapes, just one embedded picture of the plan (standing in for a scan) and the printed note.
- X4: the printed note only.

The harness is walk-29/walk.mjs and its result walk-29/walk-29.json (20 loads, 2 journeys). The Takeoff tools and the Design architectural workspace came from walk-29/probe-tools.mjs (desktop only), with its result in walk-29/tools.json. Page text below is quoted with the middle dot and the times sign written as "-" and "x".

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| A, B and C still build | PASS | PASS | Each shows "Plan sheet 1 - 8 wall runs - 3 openings - 12 source-linked objects - 1:100 verified calibration" with the 3D canvas; /api/plan-trace returned 200 with 8 walls each time. |
| D, E and G: new message, no model | PASS | PASS | /api/plan-trace returned 422 each time, with no canvas and exactly one alert. D and E say "The sheet checked (page 1) has 8 stroked-line shapes, 0 dark filled shapes and 0 pale or tinted filled shapes, and none of them reads as a wall". G says "0 stroked-line shapes, 0 dark filled shapes and 8 pale or tinted filled shapes". Each message also says which drawings are read ("dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart") and what to do ("You can trace the walls by hand in Takeoff or draw them in Design"). |
| Old wording gone | PASS | PASS | "No calibrated plan sheet produced traceable wall geometry" is nowhere in the page text in any of the 20 loads, the 2 Regenerates or the 2 reloads. |
| Counts agree with the 2D view | PASS | PASS | D and E: 8 shapes in the message, and "8 paths - 16 source segments" under the 2D lines. G, X1 and X2: 8 shapes, and "8 paths - 40 source segments". |
| 2D lines still show (D, E, G, X1, X2) | PASS | PASS | The page switches itself to "2D source lines" and draws 8 of 8 paths. The drawing box is 1278x240 px on desktop and 832x420 px on tablet. No sideways page overflow anywhere (scrollWidth minus clientWidth = 0 in all 20 loads). The thick walls of D show as hairlines there, as before (the outline view draws every path at one thin width). |
| Message on the first screen | PASS | PASS | The alert sits at 371-435 px of 800 on desktop and 476-557 of 1112 on tablet, so no scrolling is needed. Above it the page still shows the success description "Automatic, source-linked 3D ... traces wall bands and openings, then builds the roof ... 5:12 (22.6 deg) hip-roof estimate". |
| Interactive 3D after a refusal | PARTIAL | PARTIAL | Pressing Interactive 3D shows "No source-linked model to show" with the whole 108-word message in the panel, and the same message again in the alert above it: twice on one screen (screens/nw-D-3d-desktop.png). |
| Regenerate, then reload (D) | PASS | PASS | Regenerate ran (status went to running, then error) and left one alert with identical text. After a reload the drawing was still in the project and the same message came back, once. There were 3 trace requests, all 422. |
| "Takeoff" and "Design" exist under those names | PASS | PASS | The main navigation has buttons named exactly "Takeoff" and "Design". |
| Following "trace the walls by hand in Takeoff" | FAIL | FAIL | Takeoff > Measure opens with "UNCALIBRATED", "No scale evidence yet" and "Set the scale to start measuring ... Run and Area will become available", although the message just said "The drawing scale was read". On desktop the printed-scale box is empty: the 1:100 the tracer read is not carried over. The tools are Run, Area, Gate and Marker. None is a wall: a traced Run gives a length, not a 3D wall, and the message does not say what tracing there produces. |
| Following "draw them in Design" | FAIL | FAIL | Design > Sketch & redesign opens on "Source annotations", with "Calibrate this source before drawing" and "Sketching paused - drawing lineage needs attention". The Wall tool is behind the other button, "Architectural workspace", which opens a blank "Untitled architectural design - 0 walls" sketch with no PDF behind it (desktop probe). The message names neither button. |
| X3 (scan) and X4 (text only) | FAIL | FAIL | The branch wording is right: "looks like a scanned picture: it has no drawing lines to read" and "has no drawing lines or shapes to read". But the message ("the 2D source lines stay available") and the status line above it ("the 2D source lines remain available") both promise 2D lines, directly above "0 paths - 0 source segments" and "No supported vector paths were found on this page." There are no 2D lines (screens/nw-X3-scan-desktop.png). |
| X1 (black, 420 mm) | PARTIAL | PARTIAL | "0 stroked-line shapes, 8 dark filled shapes and 0 pale or tinted filled shapes, and none of them reads as a wall." That is true, but it does not say the walls are too thick. The person has to guess from the generic sentence at the end. |
| X2 (0.3 grey, 420 mm) | FAIL | FAIL | Wrong cause. The message says "8 pale or tinted filled shapes" and "pale fills ... are not read yet". But the engine reads 0.3 grey walls of normal thickness: proof/growth/2026-10-26-plan-styles/fixture/engine-sweep.mjs at c008d8a3 gives "grey 0.3 fill: walls 8, openings 3, poche". The real cause here is thickness. The message counts any fill at luminance 0.2 or above as "pale", but the engine still reads 0.3 and only stops by 0.5. |
| Browser errors | none | none | 0 page errors. Each refusal logs one console line, "Failed to load resource: the server responded with a status of 422 ()". That is the browser's own record of the refusal response, not a script error. |

How it reads to a non-expert: the D, E and G message is 108 words in 7 sentences (the longest has 28 words). The 13-word status line above it already says "the 2D source lines remain available". The first sentence is plain and the closing instruction is concrete. The hard part is the middle, which names PDF drawing objects ("stroked-line shapes", "dark filled shapes", "pale or tinted filled shapes"). A person cannot check those against their own drawing in a PDF viewer.

Misleading, or would confuse a non-expert:
1. D (thick stroke) contradicts what the person sees. On the sheet, and in the Takeoff and Design captures, D's walls look exactly like dark filled bands about 212 mm thick, which is what the message says is read. The message calls them "stroked-line shapes" and says "Single lines ... are not read yet", and nothing connects the two. Someone checking their drawing against the rule will decide the tool is wrong. Plainer: "your walls are drawn as lines (even where the lines are thick), not as filled shapes".
2. "The drawing scale was read", yet Takeoff and Design both open by asking for a scale (see the Takeoff and Design rows). The first step of the suggested way out is a calibration the message never mentions.
3. X3 and X4: "the 2D source lines stay available" when there are none.
4. X2: the message blames the shade when the cause is thickness.
5. "draw them in Design" does not say "Architectural workspace". Design opens on another view, and the architectural sketch is blank, so drawing there means redrawing the plan from its dimensions.
6. "trace the walls by hand in Takeoff" gives lengths and areas, not a 3D model. The message sits where the model would have been, so a reader expects that tracing gets them one.
7. In the failure state, the first paragraph still describes a successful trace and roof.
8. In Interactive 3D the message appears twice.
9. A side observation, not part of c3e5e4f2. On A, B and C the model builds, but the first line under the toolbar is an alert: "Wall framing could not be generated: No wall in this trace could be framed. Wall wall-h-1 was not framed: 212 mm thick: thicker than a framed wall ... (and 8 more). The source-linked plan model remains available." It shows internal ids (wall-h-1), and it counts 11 walls (3 named and 8 more) against the 8 wall runs in the status line, probably because the walls are split at the 3 openings, but the page does not say so. Someone who just got a model reads a failure first (screens/nw-A-built-desktop.png).

What I could not verify:
- A refusal for another reason (a limit, a bad roof note) keeping the old wording: none of my files reached that branch.
- A multi-sheet set (which sheet gets described).
- A real scan with no text layer: X3 carries a text note, so its scale was read. A real scan would stop earlier, at the needs-scale message.
- Whether tracing in Takeoff, or drawing in Architectural workspace, then gives a 3D model of this plan: I did not walk either end to end.
- The Architectural workspace at tablet size: the probe was desktop only.
- A screen reader reading the alert: role="alert" is present, but I did not hear it.
- Other widths, and real customer drawings (none used).
- Jev review is pending; no approval is claimed.

Captures (opened): screens/nw-D-2d-tablet.png, nw-D-3d-desktop.png, nw-X3-scan-desktop.png, nw-A-built-desktop.png, nw-D-takeoff-tablet.png, nw-D-design-tablet.png, nw-D-design-architectural-desktop.png. The other captures from these runs are not committed.

## Re-walk 30: R-01 orbit, pan, zoom and fit (ticked verified by chat 89, merged c008d8a3), independent check (headless Playwright only; own clone and dev server on port 8121; evidence only)

Desktop 1280x800 and tablet 834x1112. Each model got a fresh headless Chromium context and real pointer, wheel and keyboard events; at the tablet size I also used synthetic touch. Read first: proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/steps/R-01.md and its harness.

The three models:
- PT: the traced synthetic plan (Visualise > Existing building visualisation, Synthetic-Printed-Scale-Plan.pdf).
- DW: the demonstration design (Design > Architectural workspace > Load demonstration).
- AV: the same design as Authored design in Visualise.

Navigation to each model reuses the R-01 walk's open helpers; everything after that is my own harness. The pointer and keyboard walk is walk-30/r01-walk.mjs (result walk-30/r01-walk.json) and the touch follow-up is walk-30/touch.mjs (walk-30/touch.json).

My model probe differs from R-01's in three ways:
- The background is the most common canvas colour, not the four corners.
- I record the size of the model box against the opening view, not only its centre.
- I record how much of the model box a person can actually see: sampled with elementFromPoint, a point counts only if it is in the window and not under a toolbar.

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| 1. Lose the model three ways, recover with Fit and with Home | PASS | PASS | 36 recoveries (3 losses x 2 ways back x 3 models x 2 sizes). Four right-drags of 500 px take the model off every canvas (0 model pixels). Twelve wheel steps of 900 out leave PT at 0.08 x its opening width and AV at 0.3, and leave DW with nothing (no far limit). Twelve steps in overfill PT and AV (box cut by the canvas edge) and leave DW with nothing. Every Fit and every Home brought the model back inside the canvas at 1.00 to 1.01 x the opening box size. Centre offset from the opening was 0 to 1 px everywhere except PT after a pan: 6.5 px (Fit) and 6 px (Home) on desktop, 3.5 and 6 px on tablet. |
| 2a. Pointer | PASS | PASS | A left drag of (-150, 60) changed the image on all three. A 160 px right drag moved the model 150 / 124 / 160 px (desktop PT / DW / AV) and 145 / 150 / 164 (tablet). Three wheel steps in grew the box 1.98 / 1.45 / 1.46 x (tablet 1.47 / 1.12 / 1.30); six steps out shrank it to 0.21 / 0.37 / 0.28 (tablet 0.29 / 0.38 / 0.30). PT zooms only with Ctrl and the wheel, and a visible line on the canvas says so ("Drag to orbit - Ctrl + scroll to zoom - select a traced object to inspect its source"). |
| 2b. Keyboard | PASS | PASS | With the canvas focused, six ArrowLeft presses moved the model right by 177 / 109 / 141 px (desktop PT / DW / AV) and 161 / 140 / 146 (tablet). Six ArrowUp presses moved it down by 117 / 94 / 77 (tablet 138 / 72 / 82). Shift+Left and Shift+Up changed the image (orbit) on all three. Four presses each of "=", "+" and NumpadAdd grew the box 2.8 to 3.4 x; four of "-" and of NumpadSubtract shrank it to 0.19 to 0.23. "0" and Home each returned the exact opening view (offset 0, size 1.00). Focus stayed on the canvas throughout. |
| 3. Tab to the canvas: focus outline and name | PARTIAL | PARTIAL | Tab from the top of the page reaches the canvas in 37 presses (PT), 61 desktop / 60 tablet (DW) and 34 (AV). Focus is shown only by the browser's default ring (outline auto, 1 px, rgb 16,16,16): a thin dark line round the canvas edge, visible in screens/r01-PT-tab-focus-desktop.png. Names: PT has no role and the label "Interactive automatic plan trace. Drag to orbit, Ctrl and scroll to zoom, and select an object to inspect its drawing source."; DW has role application and "Live architectural 3D model"; AV has role img and "Interactive source building model". The key list exists only in aria-description and no screen shows it, so a sighted keyboard user is never told the keys. AV takes focus and keys while announcing itself as an image. |
| 4. Change the window with a model open, then Fit | PASS | PASS | After an orbit and a pan, switching to the other size left the model cut by the canvas edge in 4 of the 6 switches. Fit then framed it exactly as a fresh open at the new size: relative centre and box size equal that size's opening view at two decimals in all 6 (for example PT moving to tablet: box 0.63 of the canvas width; a fresh open at tablet: 0.63). |
| 5a. Keys typed in a text field outside the canvas | PASS | PASS | I focused the canvas first, then clicked into the PT parts search box and the DW "Design name" field and typed "Wall 0=+-", followed by Left, Left, Shift+Left, Home, End, Up, Down. Both fields hold exactly "Wall 0=+-", the canvas image is identical (same pixel hash) and the canvas lost focus. AV has no text field on its screen, so this was not tested there. |
| 5b. Hold a key | PASS | PASS | ArrowLeft held about 1 s (30 auto-repeats) moved PT 552 px on desktop; in every other case the model went off the canvas. Nothing moved after the key was released (same image 1.5 s later), and Home brought it back exactly. Holding "=" overfilled PT and AV and put DW's camera inside the model (0 model pixels); Home brought each one back exactly. |
| 5c. Very small canvas | PASS (DW only) | not verified | Dragging DW's "Resize plan and 3D view" splitter as far right as it goes left a 246 x 400 px 3D canvas, and Fit and Home framed the model inside it at 0.69 of the width. AV's left-menu splitter only narrowed its canvas to 560 px. At 834x1112 neither splitter exists (DW stacks the plan above the 3D view). |
| 5d. Two views on one screen | PASS | PASS | DW is the only screen with two views: the 2D plan is an SVG and the 3D view is the canvas. Keys on the 3D canvas moved the 3D view and left the plan unchanged. The other direction was not tested. No screen had two 3D canvases. |
| How much of the model is on screen, not just in the canvas | PARTIAL | PARTIAL | R-01 measures the canvas after scrolling it into view. As opened, without scrolling, the share of the model box a person can see is: desktop PT 83%, DW 42%, AV 33%; tablet PT 100%, DW 8%, AV 91%. Clicking Fit scrolls the page up to the Fit button, so in DW at 834x1112 the fitted model is again only 8% on screen: the 3D view sits under the plan, starting 951 px down, about 480 px below the Fit button (screens/r01-DW-as-opened-tablet.png, r01-DW-resized-to-tablet-fit.png). In AV on desktop the canvas starts 535 px down and the view toolbars sit over it (screens/r01-AV-as-opened-desktop.png). The model can be reached by scrolling every time. |
| Touch (not part of R-01; synthetic Chrome touch events, not a finger) | not run | PASS, with a note | At 834x1112 with touch enabled, a one-finger drag orbits all three without scrolling the page. A two-finger spread to twice the finger distance grows the box 2.89 / 2.96 / 2.55 x (PT / DW / AV); a pinch to a quarter shrinks it to 0.05 / 0.06 / 0.09; a two-finger pan moves it 161 / 140 / 145 px. A tap on Fit restored the opening view exactly after every gesture. A spread to four times the distance put DW's and AV's camera inside the model (the canvas turns one flat colour), and a tap on Fit brought it back (screens/r01-AV-touch-spread-4x-tablet.png, r01-AV-touch-spread-4x-then-fit-tablet.png, r01-DW-touch-spread-tablet.png). |
| Browser errors | none | none | No page or console errors in any run. |

Is anything in R-01.md untrue or overstated?
1. "Verified" for "Model remains reachable at different scales and aspect ratios" holds for what the note names. Everything it claims about Fit, Home, the keys and the window change reproduced, and Fit is more exact than its 14 px check (the size returns to 1.00 to 1.01 as well as the centre). Its touch limit is honest: my synthetic touch now shows touch working on all three, but nobody has yet tried a real finger on a real tablet.
2. "Four loaded models were walked with real pointer and keyboard events": the Authored design is put into Visualise by calling the app's own show_design_in_model tool through the dev server's modules (the helper says "there is no button for it"). R-01.md does not say that a person cannot reach this view by a button.
3. "The designed canvas role is application instead of img" is true for the Design workspace canvas only. The Authored design canvas in Visualise, which also takes the keys, still has role img.
4. The note names code commit 2f215381 as the one verified. That commit changes only the recorded-view writer (R-08); the R-01 code is 4564e40c, which is in its history. Not wrong, but someone looking for the R-01 diff at the named commit will not find it.
5. Not stated in R-01.md: the keys are announced only to screen readers (aria-description), and the model is often partly below the fold (see the table). Neither makes a claim untrue, but both limit "reachable" for a sighted keyboard user and on a tablet.
6. The arrow keys move the camera, not the model: ArrowLeft moves the model to the right on screen. The code says so; a person may expect the opposite.

What I could not verify:
- Real touch on a real tablet (mine is synthetic DevTools touch in a tablet-sized window).
- A very small canvas at 834x1112, or one narrower than 246 px.
- Keys pressed on the DW plan moving the 3D view (only the 3D-to-plan direction was tested).
- Typing in a field on the AV screen (there is none).
- A screen reader announcing the canvases.
- The Ruffles reconstruction and the large catalogued models (not asked for; not walked).
- Other widths, and production or native builds.
- Jev review is pending; no approval is claimed.

Captures (opened): screens/r01-PT-tab-focus-desktop.png, r01-DW-as-opened-tablet.png, r01-AV-as-opened-desktop.png, r01-DW-small-canvas-desktop.png, r01-DW-resized-to-tablet-fit.png, r01-AV-touch-spread-4x-tablet.png, r01-AV-touch-spread-4x-then-fit-tablet.png, r01-DW-touch-spread-tablet.png. The other captures from these runs are not committed.

## Re-walk 31: R-08 recorded view and R-07 export after Restore (both partial, merged in c008d8a3), independent check (headless Playwright only; own clone at f96b1f6a, own dev server on port 8121, stopped afterwards; evidence only)

Desktop 1280x800 and tablet 834x1112, a fresh headless Chromium context per scenario, real clicks, drags, wheel, typing, uploads, downloads and reloads. Read first: proof/growth/2026-10-25-r08-record-restore/steps/R-08.md and R-07.md. The model is the bundled Ruffles sample reconstruction (Drawings > Open drawing with public/models/ruffles/source.pdf, Visualise > Prepared reconstruction), opened with the R-01 walk's openRuffles helper. Record and Restore are on Visualise > Renders.

The canvas telemetry (data-camera-position, data-camera-target, data-camera-zoom, data-selected-part, data-display-mode, data-roof, data-cutaway) is read, never set. Pictures are compared sample by sample: every 4th pixel in both directions, 13,950 samples on desktop and 25,080 on tablet.

Harnesses and results, all in walk-31/:
- r08-walk.mjs, result r08-walk.json, four scenarios per size:
  - A: record, change, export, reload, restore, export, switch drawing.
  - B: a project with no record.
  - C: notes.
  - D: backup and restore.
- project-switch.mjs, results project-switch-1280.json and project-switch-834.json.
- switch-model.mjs, results switch-model-1280.json and switch-model-834.json.

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| 1. Record with a selected part, display options and a note; change everything; reload; Restore | PASS | PASS | Recorded: part roof-main-east, wireframe, roof off, wall cutaway on, an orbited and zoomed camera, and the note "North corner: check flashing at gutter". After changing all of these, reloading, and pressing Restore camera in Model: camera position within 1.8e-14 (desktop) and 7.1e-15 (tablet), target and zoom exact, the same part, wireframe, roof off and cutaway on. 0.00% of picture samples differ from record time, both before and after the reload. After the reload the Render page shows "Selected part: roof-main-east - Note: North corner: check flashing at gutter". Record camera is off after a reload until the Model is visited again ("Open this source in Model first"). |
| 2. A project that never recorded a view | PASS | PASS | No record key in storage. The Render page shows no record, Restore is off and the note field is empty; no error, no dialog. |
| 3a. Record, then make another drawing active (Drawings > Add drawing), then go back to the first | FAIL | FAIL | With the second drawing active, nothing from the record is shown and Record and Restore are off: correct. But the record is deleted from storage, so after going back to source.pdf with Project > Current plan, the Render page says "Camera brief: Not recorded" (screens/r08-back-to-first-drawing-record-gone-desktop.png). A view recorded on a drawing that is still in the project is lost because another drawing was looked at. |
| 3b. Record, then start a new project, then reopen the first | FAIL | FAIL | Right after "Save and start new project" no record key is left in storage. Reopening project one from Project library (same project id) shows no record, with Restore off. The Render page had said "saved with this project on this device". |
| 3c. Record, then show the same source as "Current drawing - automatic 3D trace" | PARTIAL | PARTIAL | The trace builds (722 wall runs, 46 openings, sheet 16). The Render page still shows the reconstruction's record, which is the same source, so nothing foreign is shown. But Record camera stays on, and pressing it replaced the record with the reconstruction's last camera (position 41.19, 24.50, 47.01, scene ruffles) and the new note "Pressed while the trace was showing", not the trace view on screen. Restore then switched the viewer back to Prepared reconstruction. Nothing tells the person that the trace cannot be recorded. |
| 4. Hostile and edge notes | PASS, with a note | PASS, with a note | Angle brackets, a script tag, quotes and an ampersand (91 characters) are stored exactly and shown as plain text: no img, b or script element appears and no script ran (screens/r08-angle-bracket-note-tablet.png). Spaces only shows "No note". Emoji, including a skin-tone modifier, come back exactly, also after a reload. The note: 400 typed characters stop at 300 in the field and 300 are stored, with no message; the code comment says an over-long note is "refused rather than cut", but in the page it is cut silently. 150 house emoji plus "x" keeps the 150 emoji (300 code units) and drops the "x". "a" plus 150 emoji keeps 299 units: the last emoji is dropped whole, not split. |
| 5a. Backup taken with a recorded view, restored in the same profile | PASS, with a note | PASS, with a note | The backup is 7.1 MB (7,396,646 bytes) and does not contain the record, as the note says. I recorded "Before backup", saved the backup, recorded "After backup", then restored it: the review said "Integrity review complete. Workspace unchanged.", and after "Restore this snapshot and reload" the app stops on "Restore project - Restored project and original files verified. Open the workspace to continue." with Open workspace, Retry, Download requested backup and Download recovery copy. After Open workspace the Render page shows the "After backup" record, so the restored project keeps a view recorded after its backup was taken. No error. |
| 5b. Same backup imported and restored in a clean profile | PASS | PASS | Import, review ("Integrity review complete", no conflicts), restore, Open workspace: the project opens with source.pdf. The Render page shows "Camera brief: Not recorded", the snapshot card "UNAVAILABLE", and Record, Restore and Download local brief all off. No error. Nothing says a recorded view existed and was not carried (screens/r08-clean-profile-after-restore-desktop.png). |
| 6. PNG export after Restore | PASS | PASS | The PNG (signature 89504e47) is 620x426 on desktop for a 620x360 canvas, and 834x546 on tablet for 834x480: below the picture is a 66 px caption with the file name, "Curated approximate reconstruction ... not for construction" and the source SHA-256. Its picture area equals the recorded picture (0.00% of samples differ) and differs from the changed live view in 57.6%. The same export made before Restore equals the live canvas (0.00%) and differs from the recorded picture in 57.6%. The PNG does not carry the recorded note or the record time. |
| Material after recording (stated limit) | confirmed | confirmed | After a Visual settings preset change, Restore puts the camera back exactly, but 100% of samples differ (the background colour changes). |
| Browser errors | none | none | No page or console errors and no dialogs in any scenario. |

Untrue or overstated in the R-08 and R-07 notes:
1. "Saved per project on this device" (and the Render page's "saved with this project on this device") does not survive moving to another project: starting a new project deletes the first project's record (3b).
2. "A different source drawing ... drops the stored record" is stated. The harness calls this a "stale record", but it is not stale: the drawing it belongs to is still in the project, and going back to it does not bring the view back (3a).
3. "The plan trace ... have no Record camera": the button is there and enabled while the trace is shown. It records the reconstruction's camera instead, and replaces the existing record without warning (3c).
4. The 300-character note limit is enforced by silently cutting the typed text, not by refusing it (4).
5. Backups: "not carried by a project backup" is accurate. Not stated: in the same profile, restoring an older backup leaves the newer record in place, and in a clean profile nothing tells the person a view was left behind (5a, 5b).
6. R-07's export claim holds, and holds more strictly than its own model-box check: every sample of the picture area matches.

What I could not verify:
- A project saved before this feature existed: mine are fresh projects with no record key, which is what such a project looks like in storage.
- Fly and walk modes, and explode or level options in a record.
- The Download local brief file contents.
- More than one record per project (the note says one).
- Production or native builds, and other widths.
- Jev review is pending; no approval is claimed.

Captures (opened): screens/r08-back-to-first-drawing-record-gone-desktop.png, r08-angle-bracket-note-tablet.png, r08-clean-profile-after-restore-desktop.png. I also opened the restored-model capture (it shows the bundled sample's source sheet with a title block) and the exported PNG (the sample's reconstruction). Neither is synthetic, so I did not commit them. The numbers above are from walk-31/r08-walk.json.

## Re-walk 32: Codex's N-01 fixes for the re-walk 27 diagram findings (merged b6aeb821), independent check (headless Playwright only; own clone at b6aeb821, own dev server on port 8121, stopped afterwards; evidence only)

Desktop 1280x800 and tablet 834x1112, a fresh headless Chromium context per scenario, real clicks, typing (character by character), pastes, a file upload and reloads. Read first: proof/growth/2026-10-26-n01-ambiguous-rename-followup/steps/N-01.md and proof/growth/2026-10-25-n01-edge-case-followup/steps/N-01.md (the folder named 2026-10-26-n01-diagram-edge-cases does not exist). Where: Estimate > Costs & pricing > Industry worksheets > electrical.

My data is re-walk 27's, entered by hand, none of Codex's files:
- Boards: MB-1 (8 ways) and SB-2 (6 ways) by a pasted boards CSV, plus a board DB-9 (4 ways) that has no listed circuit.
- Listed circuits: KIT-1, LGT-2, PMP-3 and SPR-4, typed.
- Loads and ways by a pasted CSV: KIT-1 6 kW way 1 L1, LGT-2 1.5 kW way 2 L2, PMP-3 3.2 kW SB-2 way 1 L3, and X-9 0.8 kW SB-2 way 5 L1. X-9 is in the schedules only.
- A typed second way for LGT-2 (MB-1 way 3, L2).
- Drawing DWG-1 with a typed mention of KIT-1, and dwg-mentions.csv uploaded.

Scenarios:
- S2 adds, for KIT-1, a protected circuit, a device, an earthed circuit, a required test, a test result, a voltage-drop run and a containment route "KIT-1, PMP-3, KIT-10".
- S5 adds MTR-5, 9 kW, 3-phase, on SB-2 way 2 (way phase not stated).

The harness is walk-32/n01-walk.mjs. Results are in walk-32/, one file per run: run1 (S1 to S4), run2 (S2, S4, S5), run3 (S5 load lines) and run4 (S1, S3 with the message hit test).

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| 1. Rename LGT-2 to an existing id (PMP-3) | PARTIAL | PARTIAL | Refused. The message reads "Circuit id PMP-3 already exists. The previous id and linked records were kept.", the box goes back to LGT-2, and the registry, the 4 load rows and the 5 way rows are unchanged. After Calculate the totals are unchanged (11.5 and 11.5). Enter instead of leaving the box gives the same refusal. BUT when the rename is committed by leaving the box (Tab or a click elsewhere), the message is not seen: it sits at the top of the Circuit identity section, 340 px (desktop) and 499 px (tablet) above the field, under the sticky header. A hit test at its centre finds the header, not the message (screens/n01-refused-rename-message-hidden-desktop.png, n01-refused-rename-message-hidden-tablet.png). So the person sees the typed id snap back with no visible reason. With Enter the message was seen at both sizes. |
| 2. Rename to an empty id, and to spaces only | PARTIAL | PARTIAL | Refused with "Circuit id cannot be empty. The previous id and linked records were kept."; nothing blanked, all linked ids unchanged. Same visibility problem as row 1. |
| 3. A circuit on two ways: load drawn once; kW labels against the schedule | PASS | PASS | LGT-2 has one load node, "1.5 kW on MB-1 - LGT-2", and one way node, "Ways MB-1 2, MB-1 3 - LGT-2". The load labels sum to 11.5 kW (KIT-1 6, LGT-2 1.5, PMP-3 3.2, X-9 0.8; the listed circuits alone are 10.7). The diagram says "Diagram load total 11.5 kW; load schedule total 11.5 kW. Totals match." Each board is drawn once (MB-1, SB-2, DB-9: 3 board nodes, 24 nodes in all). |
| 4. X-9 (schedules only) and DB-9 (no listed circuit) said in words | PASS | PASS | Notes: "1 schedule circuit is not in the circuit list: X-9. Each available load is drawn once; registry descriptions and source references are unavailable." and "Board DB-9 has no listed circuit; its board record is shown once without a circuit branch." X-9 is drawn as "Source not listed - X-9", "Circuit X-9 (unlisted) / Not in the circuit list" and "0.8 kW on SB-2 - X-9"; DB-9 as "Board DB-9" leading to "No listed circuit / Board record only". |
| 5. A 37-character id (KITCHEN-RANGE-OVEN-CIRCUIT-LONG-ID-01) | PARTIAL | PARTIAL | Labels now end in "..." ("Source - KITCHEN-RANGE-OV...", "Way 1 on MB-1 - KITCHEN-R...", "Circuit KITCHEN-RANGE-OVE...", "6 kW on MB-1 - KITCHEN-RA..."), and every node's hover title has the full id. Re-walk 27's labels ran 84 to 157 px past their boxes; now the label's right edge passes its box by 12 px (way), 6 px (circuit) and 2 px (source), and the load label fits. The ordinary label "Ways MB-1 2, MB-1 3 - LGT-2" also passes its box by 5 px (screens/n01-long-id-and-scroll-note-tablet.png). After a reload the long id is still in the registry, loads and ways, and the diagram is the same 24 nodes. |
| 6. Width | PASS | PASS | The diagram is 1100 px wide in a scroller of 494 px (desktop) and 724 px (tablet), with "Scroll sideways inside this diagram to see every node." above it at both sizes. No page-wide sideways overflow (0 px). The summary notes are SVG text inside the scroller, so at 834 px the X-9 note is cut at the scroller's edge rather than ending in "..." (its hover title has the full text). |
| 7. Two registry rows with the same id | PARTIAL | PARTIAL | The page does not let you make one: a new row typed KIT-1 is refused ("Circuit id KIT-1 already exists...") and the row goes back to empty, but the message is 1,111 px (desktop) and 1,747 px (tablet) above the field, out of the window. To test old data I edited the saved worksheet JSON so that rows 2 and 3 are both PMP-3 (as an older build could leave it) and reloaded. It loads without error. The check says "Circuit PMP-3 is listed more than once. Only the first entry is used.", the diagram says "Duplicate circuit registry records were not drawn twice: PMP-3.", and LGT-2's records show as unlisted. Renaming either row is refused: "Circuit id PMP-3 appears more than once, so it cannot be renamed without ambiguity." That is correct, but the message does not say what to do (remove one of the rows), and it was not seen at either size (above the field or under the header). |
| 7b. Case-only difference (rename LGT-2 to pmp-3 while PMP-3 exists) | note | note | Accepted with no message. pmp-3 takes LGT-2's load and both ways, and the diagram draws pmp-3 and PMP-3 as two separate circuits. Nothing flags two ids that differ only in letter case. |
| 8a. Rename an id used everywhere (KIT-1 to OVEN-7) | PASS | PASS | The load, the way, the protected circuit, the device's "Protects circuit", the earthed circuit, the required test, the test result, the voltage-drop run and the typed mention all became OVEN-7. The route "KIT-1, PMP-3, KIT-10" became "OVEN-7, PMP-3, KIT-10", so KIT-10 is untouched. The mention imported from dwg-mentions.csv keeps KIT-1, as the page says it will. Calculate was then refused only because my voltage-drop run had no voltage: "Voltage drop run 1 nominal voltage: enter the value." That run is the second Run box on screen (legend "Run 2"; Run 1 is the empty default row, which S1 calculates with), so the number in the message does not match the legend. I did not check this further. |
| 8b. A 3-phase circuit drawn | PASS, with a note | PASS, with a note | MTR-5 is drawn as one branch: way "Way 2 on SB-2 - MTR-5 / Phase not stated ...", load "9 kW on SB-2 - MTR-5 / Phase 3-phase; Imported f...". Totals 20.5 and 20.5 match (screens/n01-three-phase-load-column-tablet.png). It is not drawn across three phases, and nothing on the diagram mentions a 3-phase circuit sitting on one way with no stated phase. |
| 9. Typing the new id character by character | PASS | PASS | LGT-2 to KIT-10, one key at a time, read after each key: K, KI, KIT, KIT- and KIT-1 (an existing id) left the 4 load rows and 5 way rows unchanged; only the box showed the draft. On leaving the box KIT-10 was taken, and KIT-1's records were untouched. Typing "PMP-" (the way to PMP-3) also changed nothing until the box was left. Nothing is renamed mid-typing. |
| 10. Rename onto an id that exists only in the schedules (LGT-2 to X-9) | FAIL | FAIL | Accepted with no message, although X-9 already has its own load (0.8 kW on SB-2) and way (SB-2 way 5). LGT-2's load and two ways are merged into X-9: one node "2.3 kW on MB-1, SB-2 - X-9", "Circuit X-9 has 3 way records", "Circuit X-9 has 2 load schedule records; their values are summed once in its single load node", and the check says "Circuit X-9 is listed more than once" (screens/n01-renamed-onto-schedule-only-X-9-tablet.png). Totals still match (11.5), so nothing looks wrong at a glance. Renaming back to LGT-2 does not undo it: all X-9 records become LGT-2, including the original X-9 load and way ("2.3 kW on MB-1, SB-2 - LGT-2"), and X-9 is gone. The duplicate check looks only at the circuit list, not at ids already used in the load and way schedules. |
| Browser errors | none | none | No page or console errors and no dialogs in any scenario. |

Still wrong:
1. A refused rename is effectively silent on screen when the box is left with Tab or a click: the message is above the field, under the sticky header or out of the window (7 of 7 such refusals at both sizes). Only Enter showed it.
2. Renaming onto an id that already exists in the load or way schedule (but not in the circuit list) merges two circuits on different boards without a word, and renaming back cannot separate them (row 10).
3. Long labels still pass their boxes by up to 12 px, and an ordinary two-way label by 5 px.
4. The ambiguity refusal does not say how to get out of it (remove one of the duplicate rows).
5. Ids that differ only in letter case are accepted as different circuits without a note.
6. A 3-phase circuit on one way with no way phase is drawn without comment (the same point as re-walk 28).

Fixed since re-walk 27, as claimed:
- duplicate, empty and spaces-only renames are refused and nothing changes;
- each load is drawn once and each board once;
- the diagram and schedule totals are compared in words;
- unlisted circuits and boards without a listed circuit are named;
- long ids are cut with "..." and keep the full id in the title;
- the sideways-scroll note is shown;
- every linked record follows a rename;
- the source boxes are explained ("Source nodes show each circuit source reference").

What I could not verify:
- A duplicate registry made by a real older build: mine was made by editing the saved JSON.
- The Export diagram SVG file.
- Renames reaching rows imported through the containment and test-result CSV boxes (mine were typed).
- A screen reader announcing the refusal (the message has role status and aria-live polite).
- More than 6 circuits, other widths, and qualified electrical review.
- Jev review is pending; no approval is claimed.

Captures (opened): screens/n01-refused-rename-message-hidden-desktop.png, n01-refused-rename-message-hidden-tablet.png, n01-long-id-and-scroll-note-tablet.png, n01-three-phase-load-column-tablet.png, n01-renamed-onto-schedule-only-X-9-tablet.png. The other captures from these runs are not committed.

## Re-walk 33: Codex t2 N-01 round 3, register edges (code at 53f10c61 on feature/electrical-n01-register-edges, fetched read-only from xray-engine-codex-t2 and served from my own clone on port 8121, stopped afterwards; headless Playwright only; evidence only)

Desktop 1280x800 and tablet 834x1112, a fresh headless Chromium context per scenario, real clicks, typing one key at a time, pastes, an upload and reloads. Read first: proof/growth/2026-10-26-n01-register-edges/steps/N-01.md at 53f10c61 and the change to electricalCircuitRename.ts. 53f10c61 is the H1 commit; the branch tip 477bf232 adds only pinned evidence, and the source is identical at both.

My data, as in re-walks 27 and 32, plus three ids that each live in only one kind of record:
- Boards MB-1, SB-2 and DB-9.
- Listed circuits KIT-1, LGT-2, PMP-3 and SPR-4.
- Loads and ways by CSV, including the schedule-only X-9.
- A typed second way for LGT-2.
- DWG-1 with a typed mention of KIT-1, and a typed mention of MEN-8 (found nowhere else).
- dwg-mentions.csv with KIT-1 and IMP-9 (found nowhere else).
- Containment route R-01 "KIT-1, KIT-10" with a 12 m segment (KIT-10 found nowhere else).

The harness is walk-33/n01-round3.mjs, which takes the base URL and the scenarios as arguments. R5, the adoption case, runs alone with "node n01-round3.mjs <url> <out> 5". Results:
- walk-33/n01-round3-run1-R1-R5.json
- walk-33/n01-round3-run2-R2-second-click.json
- walk-33/n01-round3-run3-R6-saved-case-duplicate.json

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| 1. Rename LGT-2 onto any existing id, refused beside the field | PASS | PASS | Refused, by typing and then leaving the box: listed PMP-3, schedule-only X-9, x-9 (other case of the schedule-only id), pmp-3 (other case of the listed id), typed-mention-only MEN-8, containment-only KIT-10, empty, and spaces only. The message is a role=alert paragraph 6 px under the field, the field is marked aria-invalid and points to it, and a hit test at the message's centre finds the message itself: seen without scrolling, at both sizes (screens/r3-refusal-beside-field-tablet.png). Example wording: "Circuit id X-9 already appears in another record (circuit ids are compared without case). Remove or rename one of the rows before saving." |
| 1b. Id found only in a CSV-imported mention (IMP-9) | note | note | Accepted, by design (imported mentions are left out of the guard, so an external id can be adopted). Renaming back to LGT-2 worked. |
| 2. A refused rename leaves everything unchanged; retyping the old id works | PASS | PASS | After each of the 8 refusals, the registry, the 4 load rows, the 5 way rows, the 4 mentions and the route text equal the starting state, and the box shows LGT-2 again. Retyping LGT-2 afterwards gives no message and no change. After all of them, Calculate gives the same totals (11.5 and 11.5) and the same 5 diagram notes as before. |
| 3. Case-only duplicates | PASS | PASS | pmp-3 is refused while PMP-3 is listed, and x-9 while X-9 is in the schedule. In a worksheet saved with rows pmp-3 and PMP-3 (made by editing the saved JSON), renaming PMP-3 is refused beside the field: "Circuit id PMP-3 appears more than once in the circuit list (ids ignore case), so it cannot be renamed without ambiguity. Remove or rename one of the rows first." It now says what to do. Not possible: changing the case of a circuit's own id (LGT-2 to lgt-2). It silently goes back to LGT-2 with no message. |
| 4. Long ids and descriptions stay inside each SVG node | PASS, with a note | PASS, with a note | Tested with KIT-1 renamed to KITCHEN-RANGE-OVEN-CIRCUIT-LONG-ID-01 with an 84-character description, and SUB-MAIN-FEED-TO-WORKSHOP-OUTBUILDING-07 with long text. All 56 text lines in the diagram carry a clip path whose rectangle lies inside the node, so nothing is drawn outside a box. Page overflow is 0. But the clip now cuts the end of the label, including the "..." that marked the cut: "Source - KITCHEN-RANGE-OV", "Way 1 on MB-1 - KITCHEN-", "Way not assigned - SUB-M". The ordinary two-way label "Ways MB-1 2, MB-1 3 - LGT-2" now reads "Ways MB-1 2, MB-1 3 - LGT", which looks like a circuit called LGT (screens/r3-long-labels-clipped-tablet.png). Five labels are affected, by 2 to 12 px. The full ids are still in each node's hover title. |
| 5. The voltage-drop error matches the visible label | FAIL | FAIL | With the default Run 1 left blank and Run 2 (legend "Run 2") given only a circuit, Calculate says "Run 1 nominal voltage: enter the value." Blank runs are dropped before the runs are numbered, so the number counts filled runs, not the boxes on screen. The wording changed ("Run" instead of "Voltage drop run") but not the number. |
| 6. Calculate with a refused rename pending | PARTIAL | PARTIAL | With PMP-3 typed into LGT-2's box, clicking Calculate first leaves the box: the refusal appears beside the field and is seen, the box goes back to LGT-2, and nothing is calculated. Clicking Calculate again while the refusal is still shown does nothing: no result, no message near the button, and the page does not move back to the message (both are out of view from the button). Calculate works again only after the field is focused and left (screens/r3-second-calculate-click-no-result-desktop.png). Pressing Enter in the box with PMP-3 typed: refused beside the field, the rename is not made, and the earlier result stays as it was. |
| Known defect (confirming, not hunted): a new blank row cannot take an id from the load schedule | confirmed | confirmed | The diagram notice says "1 schedule circuit is not in the circuit list: X-9. ..." But Add listed circuit followed by typing X-9 is refused ("Circuit id X-9 already appears in another record ... Remove or rename one of the rows before saving."), and the new row is left empty (screens/r3-new-row-cannot-adopt-X-9-desktop.png). The same happens to a row that already has records: in the saved case-duplicate worksheet, renaming the pmp-3 row back to LGT-2 (the id its own load and ways carry) is refused as "already appears in another record". |
| Regression from re-walk 32 | PASS | PASS | LGT-2's load drawn once; totals 11.5 and 11.5 "Totals match"; X-9 and DB-9 named in words. |
| Browser errors | none | none | No page or console errors and no dialogs. |

Codex Self-walk claims I could not reproduce:
1. "The Run 2 error matches the visible field label": not when Run 1 is blank (row 5). I did not try a filled Run 1.
2. "Long diagram text stays inside each SVG node": true, but it does so by clipping, which also cuts off the "..." and, on an ordinary label, the end of the circuit id (row 4).

Reproduced:
- duplicate refusals visible beside the edited field, including the saved-JSON duplicate;
- no horizontal page overflow at either size.

Still wrong or open:
1. The adoption dead end (known, with Codex).
2. Run numbering in the voltage-drop errors.
3. Clipped labels lose their "..." and the end of short ids.
4. A second Calculate click while a refusal is showing is a silent no-op.
5. A circuit's own id cannot be re-cased, and nothing says so.

What I could not verify:
- The adoption flow on a fixed branch (none yet).
- A duplicate made by a real old build: mine was made by editing the saved JSON.
- The Export diagram SVG.
- A screen reader announcing the alert.
- Other widths and qualified electrical review.
- Jev review is pending; no approval is claimed.

Captures (opened): screens/r3-refusal-beside-field-tablet.png, r3-long-labels-clipped-tablet.png, r3-second-calculate-click-no-result-desktop.png, r3-new-row-cannot-adopt-X-9-desktop.png. The other captures from these runs are not committed.

## Re-walk 34: chat 89's batch on integration 0fc35230 (merged 7d04c53d), independent check: R-08 records per drawing, R-01 canvas follow-ups, Takeoff and Estimate notices, collapsed bars (headless Playwright only; own clone, own dev server on port 8121, stopped afterwards; evidence only)

Desktop 1280x800 and tablet 834x1112, a fresh headless Chromium context per scenario, real clicks, keys, wheel, uploads and reloads. There are no steps notes in the batch folders, so the claims are taken from the commit messages:
- b16f6efa: Takeoff notice;
- bbc990fc: Estimate;
- adca04fd: collapsed bars;
- a50776eb and 0af40d69: R-01 follow-ups;
- 9a85603b and bafc597c: R-08;
- dcdf0b79: key hint in Fly and Walk.

My data:
- the bundled Ruffles sample, for the R-08 record only (no picture of it is committed);
- the synthetic printed-scale plan, as drawing B and for Takeoff;
- the Design demonstration;
- my own price sheet, walk-34/my-price-sheet.csv (three items: 14.75, 9.80 and 61.20 per ea).

The harness is walk-34/batch.mjs; the result is walk-34/batch-run.json.

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| (a1) Recorded view kept per drawing and project | PASS | PASS | Recorded on source.pdf with the note "View A, north corner". Then: opened drawing B (no record shown for it, as expected), went back to source.pdf, started a new project (no record shown there), and reopened project 1 from Project library. One record key stayed in storage the whole time and the record was on the Render page each time it should be. Restore put the camera back exactly as the page records it (desktop 24.75, 49.76, -12.17; tablet 39.90, 45.20, -8.98, equal to 2 decimals), and both restores gave the identical camera (difference 0). |
| (a2) Record camera off, with a reason | PASS | PASS | With nothing open, with only the plan trace open, and with Ruffles shown as "Current drawing - automatic 3D trace", Record camera is off and the page says: "No model that can record a camera is open in Model. Only the Prepared reconstruction can (the automatic plan trace and the source-linked components cannot record a camera). Open Existing building visualisation > Prepared reconstruction, adjust the view, then come back to record it." In a brand-new project the reason is only in the button's hover title ("Open this source in Model first"), not on the page. Note: for any drawing other than the bundled sample, that advice can never be followed (only a prepared reconstruction can record). |
| (a3) Note counter and over-length note | PASS, with a note | PASS, with a note | The counter shows n / 300. 300 characters: recorded and stored whole. 301, 400 typed and 400 pasted: the field keeps all of it, the counter shows 301 / 300 or 400 / 300, Record is off, and the page says "The note is 1 characters over the 300 limit. Shorten it: nothing is cut for you." (100 characters for the 400 cases). Wording: "1 characters". Emoji are counted as two each: 150 house emoji show 300 / 300, and "a" plus 150 emoji (151 symbols) is refused as "1 characters over". |
| (a4) Old records | PARTIAL | PARTIAL | A record moved by me under the earlier per-project key (xray:model-view-record:v1:project) is read after a reload, shown with its note, Restore works, and it is moved to the new per-drawing key. A damaged old record (cut-off JSON under the old key) shows only "Camera brief: Not recorded". Nothing says a saved view could not be read, and the damaged entry stays in storage. |
| (b1) Canvas role, name and focus | PASS | PASS | Plan trace, Design and Authored canvases all have role application, a name and tabindex 0. Tab reaches them in 37, 61/60 and 34 presses. A click on the canvas gives it focus. (On the tablet Design view, one click point landed on the lifecycle legend over the canvas, which is not the canvas.) |
| (b2) Key hint on focus, hidden in Fly and Walk | PASS | PASS | On focus the line "Arrows pan - Shift + arrows orbit - + and - zoom - Home fits" appears over the canvas, and it hides when focus moves on. In Design and Authored, after choosing Fly or Walk-through and focusing the canvas, the hint stays hidden; the viewer's own strip ("WASD move - mouse look ...") shows in Fly. Back in Orbit the hint shows again on focus. |
| (b3) Fit brings the canvas into view | PASS | PASS | From the top of the page, the share of the model on screen before and after Fit was: desktop plan trace 83 to 100%, Design 46 to 92%, Authored 49 to 83% (the view toolbars sit over part of it); tablet plan trace 100 to 100%, Design 17 to 75%, Authored 85 to 91%. In re-walk 30 Design on tablet stayed at 8% after Fit. |
| (b4) Design zoom limits | PARTIAL | PARTIAL | Far limit: after 40 wheel steps out, the model is still on the canvas (about 1,000 model pixels, all visible), where before it was lost. Near limit: after 40 steps in, the camera ends inside the building, and the 3D view shows only a wall and floor face with no model outline (screens/b34-design-far-in-camera-inside-desktop.png). Fit brings it back. |
| (c1) Takeoff notice links | PASS, with a note | PASS, with a note | The notice "Set the scale to start measuring ..." now has Apply printed scale and Review drawing register. Apply printed scale scrolls to the "Use the scale printed on this PDF" card and puts the cursor in its "Scale 1:" field, on screen. It does not apply anything: the field is empty, although the sheet prints SCALE 1:100 (screens/b34-takeoff-apply-printed-scale-desktop.png). Review drawing register opens the Project dialog with its "Source drawing register" heading on screen. |
| (c2) Greyed tools and shortcuts | PASS | PASS | While the scale is unset, the measuring tools bar's hover title says "Set the scale first: Run, Area and the other measuring tools need a locked scale for this sheet." Pressing L, A, C and K picks no tool. The reason is in a hover title only, not on the page. |
| (c3) Estimate: priced lines first, summary strip | PASS | PASS | With my three lines (2 x 14.75, 3 x 9.80 and 4 x 61.20), the strip "3 priced lines - AUD 303.70 - tax excluded - Go to sections" sits directly above the first line (434-466 px desktop, 422-454 tablet). My hand sum is 29.50 + 29.40 + 244.80 = 303.70. "Reviewed rate applied to the priced worksheet." is below the last line. After a reload the first line is at the same height (466 and 454 px). Go to sections brings the "Go to: Draft quote, Preliminaries, ..." row to 179 px from the top (screens/b34-estimate-summary-strip-tablet.png). |
| (c4) Collapsed bars name their contents | PASS | PASS | "Design header - Load demonstration, Backup, Restore", "Drawing tools - Select, Wall, Door, ...", "Measurement tools - Run, Area, Gate, Marker, ...". At 834 px the Drawing tools list ends in "..." ("... Grid, U..."), with the full list as the expand button's description (screens/b34-collapsed-bars-tablet.png). |
| Browser errors | none | none | No page or console errors and no dialogs. |

Seen on the way (not part of this batch): on Takeoff > Measure, the synthetic printed-scale plan, a vector PDF whose walls are filled shapes, is described as "This sheet has no vector lines to snap to (it may be a scan). Snapping uses your own points only."

Still wrong or open:
1. A damaged old record is ignored without a word and left in storage (a4).
2. The Design near zoom limit still lets the camera into the building (b4).
3. Apply printed scale in the notice only moves the cursor to the field; it does not read the printed 1:100 (c1).
4. Reasons for greyed Record camera (new project) and greyed tools are hover titles only.
5. The note counter counts emoji as two, and says "1 characters".

What I could not verify:
- A record written by a real older build (I moved a current record to the old key).
- Walk-through's own strip (Walk needs its start step; I checked only that the orbit hint is hidden).
- Touch.
- Other widths, and production or native builds.
- Jev review is pending; no approval is claimed.

Captures (opened): screens/b34-design-far-in-camera-inside-desktop.png, b34-takeoff-apply-printed-scale-desktop.png, b34-estimate-summary-strip-tablet.png, b34-collapsed-bars-tablet.png. The other captures from these runs are not committed (several show the bundled sample).

## Re-walk 35: walk-33 re-run against Codex t2's fix tip cb3171a0 (feature/electrical-n01-register-edges, "adopt schedule ids and retain visible validation"), headless Playwright only; fetched read-only and served from my own clone on port 8121, stopped afterwards; evidence only

Desktop 1280x800 and tablet 834x1112, the same data and steps as re-walk 33 (all six scenarios, including R5 adoption), plus measures for what the fix claims (review/REVIEW-adoption.md at f9968a2b):
- what follows a blank-row adoption;
- the "Not calculated" status near the button;
- the previous-result notice;
- the visible label text after shortening.

The harness is walk-35/n01-round3-fixtip.mjs. Results: walk-35/n01-fixtip-run1-R1-R6.json and walk-35/n01-fixtip-run2-R5-adoption.json (R5 again, with the adopted row given a source reference, which Calculate requires).

| Re-walk 33 item | Desktop | Tablet | Measured on cb3171a0 |
|---|---|---|---|
| Renames onto existing ids refused beside the field, records and totals unchanged | PASS | PASS | Same as re-walk 33 for all 8 refusals: 6 px under the field, seen, records unchanged, and retyping LGT-2 works. When a calculated result is on screen, the message now begins "The previous result is still shown; the rename was refused." |
| Re-casing a circuit's own id (LGT-2 to lgt-2) | PASS | PASS | Now accepted, and the loads follow (registry and loads read lgt-2). It no longer silently reverts. |
| Second Calculate click with a refusal showing | PASS | PASS | Shows "Not calculated: Circuit id PMP-3 already exists in the circuit list (circuit ids are compared without case). Remove or rename one of the rows before saving." as a status 12 px under the button. It is seen and focused (screens/w35-not-calculated-near-button-desktop.png). After the field is focused and left, Calculate works. |
| Enter with a duplicate typed, earlier result on screen | PASS | PASS | Refused beside the field with "The previous result is still shown; the rename was refused. ...". The earlier result stays, and the page says so. |
| Voltage-drop run number | PASS | PASS | With Run 1 blank and Run 2 incomplete: "Run 2 nominal voltage: enter the value." |
| SVG labels | PARTIAL | PARTIAL | Nothing is clipped any more: 56 text lines, none longer than its box even before the clip, with the "..." drawn and short ids kept whole ("Ways M... - LGT-2", "Source - LGT-2"). But labels that used to fit are now shortened too, losing information that has room (screens/w35-labels-shortened-tablet.png). Examples, re-walk 32's wording on the left: "Way 1 on SB-2 - PMP-3" is now "Way 1 ... - PMP-3"; "Way not assigned - SPR-4" is now "Way no... - SPR-4"; "Way 5 on SB-2 - X-9" is now "Way 5 on... - X-9"; "Ways MB-1 2, MB-1 3 - LGT-2" is now "Ways M... - LGT-2"; "Source not listed - X-9" is now "Source not... - X-9". The board and way numbers are now only in the hover title. |
| R5 adoption: a new blank row takes an id from the load schedule | PASS | PASS | Add listed circuit, then type X-9: accepted with no message, and X-9's load and way rows are unchanged. With a board, description and source reference filled in, Calculate gives totals 11.5 and 11.5 "Totals match". The note "1 schedule circuit is not in the circuit list: X-9" is gone, and X-9 is drawn as a listed circuit ("Circuit X-9 / Garden lights", "Source - X-9 / my register line 5"). Renaming the adopted row to GDN-9 then carries X-9's load and way with it. Blank rows can also adopt MEN-8 (typed mention only) and KIT-10 (containment route only). A blank row typed PMP-3 (already listed) is still refused, beside the field. |
| R6 saved case-duplicate recovery | PASS | PASS | In a worksheet saved with rows pmp-3 and PMP-3 (JSON edit), the pmp-3 row can be renamed back to LGT-2, the id its own MB-1 load and ways carry, with no message. PMP-3 is then unique and renames normally (to PMP-9). |
| Imported-mention-only id (IMP-9) | note | note | Still accepted, by design. |
| Browser errors | none | none | No page or console errors. |

What is still wrong: label shortening now drops board names and way numbers from labels that fitted before. Otherwise every re-walk 33 finding is fixed on cb3171a0.

What I could not verify:
- A duplicate written by a real older build (JSON edit as before).
- The SVG export.
- A screen reader.
- Other widths, and qualified review.
- Jev review is pending; no approval is claimed.

Captures (opened): screens/w35-not-calculated-near-button-desktop.png, w35-labels-shortened-tablet.png.

## Re-walk 36: R-02 walk and fly (ticked verified by chat 89) and R-14(b) Design PNG, independent check on integration 33a8f43c (headless Playwright only; own clone and dev server on port 8121, stopped afterwards; evidence only)

Desktop 1280x800 and tablet 834x1112, a fresh headless Chromium context per scenario, real clicks, held keys, drags and downloads. The controller's telemetry on the canvas (data-navigation, data-walk-feet, data-navigation-blocked, data-walk-door-open) is read, never set. Read first: proof/growth/2026-10-25-r02-fly-walk/steps/R-02.md and its harness (used for the screens only).

My fixture, built in the page:
- the demonstration design renamed "Checker walk 36 house";
- a Level 1 added with the Level button, then its FFL changed from the default 3000 to 3200 mm in "Level FFL mm";
- a Level 1 slab of my own outline (x 2 to 7 m, z 1 to 4 m), drawn with the Slab tool and Finish boundary.

My own starts and approaches:
- outside the slab, east of the building on desktop and south of it on tablet;
- inside the west wall;
- the north window from x 2.5 m;
- the internal door D02 from both sides, the workshop side being the side the R-02 note did not walk.

Harnesses walk-36/r02-walk.mjs and walk-36/door-probe.mjs; results walk-36/r02-walk-run.json and walk-36/door-probe-run.json.

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| (1) Second level: Level button, FFL, Slab tool | PASS | PASS | The level control reads "Level 1 - FFL 3.000" when added and "Level 1 - FFL 3.200" after my change. With only Level 1 in the 3D view the picker offers one floor, "1. Level 1 Elevation 3.20 m", and says "Ground is not in the 3D view. Turn on All levels in 3D to walk it." (screens/w36-picker-level-1-only-tablet.png). Walking Level 1 at (4.5, 2.5) puts the feet at y 3.200. Walking north, the feet stop on the slab at z 1.27 (edge at z 1.0), still at 3.200, blocked for 8 identical samples. |
| (1b) All levels in 3D | PASS, with a note | PASS, with a note | The picker offers both floors, "1. Ground Elevation 0.00 m" and "2. Level 1 Elevation 3.20 m". With the roof hidden, Ground walks at y 0.000 and Level 1 at y 3.200, each on its own floor. With the roof shown (as the page comes), a Level 1 start on the slab is refused with "This walking start has no clear, supported landing. Choose another start.". That is the limit the note states (the Ground roof passes through Level 1), but the sentence does not say the roof is the cause or that hiding it would help. |
| (2) Refused starts are on screen, not under the legend | PASS | PASS | Outside the slab (desktop x 9.7 m east; tablet x 7.5, z 6.35 south) and inside the west wall: "This walking start has no clear, supported landing. Choose another start.", the view stays in orbit, overlap with the lifecycle legend 0 px2. Desktop: at the top of the 3D view (y 302). Tablet: at the top of the 3D view, which sits under the plan, at y 1014-1043, just above the Live assistant bar (screens/w36-refusal-outside-slab-desktop.png, w36-refusal-outside-slab-tablet.png). |
| (3) Window blocks; closed door blocks; E opens; walk through | PASS | PASS | North window: from z 1.99, W stops the feet at z 0.348 (wall on z 0), 8 identical blocked samples. Door D02 from the studio side (walking east): blocked at x 5.71, prompt "Open door ... Approach and press E", E opens it, and the feet reach x 8.70. Door D02 from the workshop side (walking west, which the note had not walked): blocked at x 6.29 with the prompt "Step back to open the door.". E does nothing against the door. After stepping back about 0.8 m (to x 7.1) the prompt changes to "Approach and press E", E opens it, and the feet reach x 2.43 in the studio. Stepping back further, 1.25 m in one hold, removes the prompt altogether, so a person who backs off too far is left with no prompt. |
| (4) The walk strip names the floor; the elevation line is legible | PASS | PASS | "Walking on Level 1 - floor at 3.200 m" and "Walking on Ground - floor at 0.000 m". The selected floor's "Elevation 3.20 m" reads at a contrast of 5.18 to 1 on its button. |
| (5) Visualise: Authored design flies and walks; Ruffles flies, walk refused | PASS | PASS | Authored design: Fly starts and W moves the camera; Escape returns to orbit; the picker lists "1. Ground Elevation 0.00 m"; Start walking puts the feet at y 0; W walks (feet moved about 1.4 m). Ruffles: Fly starts and moves. The walk picker says "This model has no supported floor elevations for walking. Use orbit navigation to inspect it.", Start walking here is off, and the view stays in orbit. |
| (6) R-14(b) Design 3D PNG | PASS, with a note | PASS, with a note | Download design PNG gives "Checker-walk-36-house-3d-view.png": 472x462 on desktop (canvas 472x400 plus a 62 px footer) and 583x381 on tablet (canvas 583x319). Footer: "Checker walk 36 house / drawing revision A", "Ground (FFL 0.000 m) / 5 walls, 3 openings / roof shown", "Authored design / inferred geometry / not for construction or verified quantities" (screens/w36-design-png-ground-desktop.png). The picture matches the live canvas: 24 sampled colours in both at opening, 31 after Fit. Note: after leaving a walk with Escape, the 3D view is left at the walk position and shows one flat colour until Fit. A PNG taken then is a blank sky and ground with a correct footer (screens/w36-design-png-after-walk-blank-desktop.png), and nothing warns that the picture is empty. |
| (7) Orbit key hint not behind the fly and walk strip | PASS | PASS | In Fly and Walk, in Design and in Visualise, with the canvas focused, the orbit key hint is hidden. The viewer's own strip shows ("WASD move - mouse look - ..."). |
| Browser errors | none | none | No page or console errors in the final runs. In one desktop debug run Ruffles logged "Failed to load resource: net::ERR_NO_BUFFER_SPACE" once, which did not recur. |

Claims in R-02.md I could not reproduce: none. Every check I ran on my own fixture matched. I add the workshop-side door, which the note lists as not walked: it works, but only after stepping back about 0.8 m as the prompt says.

Should R-02 stay verified? Yes. Movement, collision and floor level match the visible controls on my own two-level fixture at both sizes, and the refusals and limits are stated in words. Still worth fixing, none of which makes the acceptance untrue:
1. The roof-shown Level 1 refusal does not name the roof.
2. Backing off too far from a door that swings toward you removes the prompt.
3. The 3D view after leaving a walk is blank until Fit, so a PNG taken then is blank without warning.

What I did not re-verify:
- A and D strafing and drag-look direction (the R-02 harness's own checks; my walks used W, S and E).
- Stairs between levels (none built; the note says so).
- Touch, and pointer lock (not available headless).
- Other widths, and production or native builds.
- Jev review is pending; no approval is claimed.

Captures (opened): screens/w36-picker-level-1-only-tablet.png, w36-refusal-outside-slab-desktop.png, w36-refusal-outside-slab-tablet.png, w36-design-png-ground-desktop.png, w36-design-png-after-walk-blank-desktop.png.

## Walk 37: a fresh owner with only a PDF plan (integration 090ca0b4; headless Playwright only; own clone and dev server on port 8121, stopped afterwards; evidence only)

The task: a builder who has never seen the app and has only a PDF plan must:
- (a) get the plan in;
- (b) see it in 3D;
- (c) get wall quantities and a price;
- (d) save and come back the next day;
- (e) get something to give a client.

Plan: Synthetic-Printed-Scale-Plan.pdf, with Plan-Style-A-Solid-Fill.pdf opened as a second plan at the end. Fresh browser profile, nothing fixed or defended.

How it was walked:
- **Desktop 1280x800, first time.** walk-37/driver.mjs keeps one headless page open, and each next action was chosen only from what the previous screen showed (visible controls, headings, messages and a capture), never from the source. Record: walk-37/journey-desktop.json, 32 actions.
- **Tablet 834x1112, a replay.** The same route was replayed in a fresh profile (walk-37/replay.mjs), knowing the way, to measure layout and steps. Record: walk-37/replay-tablet.json (desktop replay for comparison: walk-37/replay-desktop.json).
- **"How long I looked".** I am an automated walker, so this is reported as screens read before finding the control, not seconds.
- **The next day.** A reload, then a new browser context given only the stored data of the first.

| Goal | Clicks (desktop, first time) | Screens read | Expected | What happened |
|---|---|---|---|---|
| (a) Plan in | 1, plus choosing the file | 1 | A big "Open drawing" | Exactly that; the plan shows at once. Then the guide card is gone and nothing says what to do next. |
| (b) 3D | 1 (Visualise) | 1 | A 3D view somewhere | Visualise opens on "Existing building visualisation" with a 3D model ("8 wall runs, 3 openings, 1:100 verified calibration"). The guide never mentions 3D; I guessed Visualise. The first line under the toolbar is a failure message (see S1). |
| (c1) Wall quantities | 10 clicks, 2 clicks on the plan and 1 typed field, for ONE wall of eight | 6 | The 8 walls in the 3D model listed with lengths | Two dead ends (Quantities & components; Project material takeoff), then setting the scale a second time, then tracing one wall by hand (Measure a run, two clicks, Finish trace), creating an item "Walls" and assigning the run: "Walls 22.13 m". The other 7 walls would each need about 4 more actions. |
| (c2) A price | 13 clicks and 7 typed fields, plus a price CSV I had to write outside the app | 6 | Type a rate per metre | Blocked without a supplier price sheet (B1). With my own one-line CSV: import, save, Use rate, retype 22.13 (L2), Add line gives "1 priced line, AUD 1881.05, tax excluded", matching 22.13 x 85.00. |
| (d) Save, come back next day | 0 to save (automatic); 2 to give the job a name (Project, Rename project) | 2 | A Save button | No Save button; the only sign is "Project record saved on this device". After a reload, and in a new browser context with the same storage, "Smith job", its plan, "Walls 22.13 m" and the AUD 1881.05 line all came back. It reopened on Drawings, not where I left off. |
| (e) Something for the client | 4 clicks and 5 typed fields for a draft PDF; 3 more clicks and 3 fields to issue it | 3 | "Make a quote" | Go to sections, then Draft quote, then open the closed "Prepare a draft quote PDF". The draft PDF (1 page A4) says "For review - not sent to the customer". After Review quote for issue, Approved by, Revision label, Exclusions and Mark quote as issued, "Download issued quote PDF" gives an issued quote (see S4). |

In all, about 40 clicks and 20 typed fields, plus one CSV made outside the app, to get one traced wall of eight priced and quoted.

Ranked confusions (the first-time desktop run; the tablet replay showed the same points):

Blocked (could not continue):
- **B1. No price without a supplier price sheet file.** The Priced worksheet says "No priced lines yet. Open a price book in the library and choose Use rate." Settings > Price sheets has a "Reference price sheet", but it says "These reference rates are not automatically applied to takeoff quantities or quotes". I found nowhere to type a rate for a line. The first-screen guide also says "import a supplier price sheet", which a builder holding only a PDF may not have. I continued only by writing a CSV myself (screens/w37-blocked-price-needs-supplier-sheet-desktop.png, w37-blocked-reference-rates-not-applied-desktop.png).

Lost (found only by trying everything):
- **L1. Wall quantities exist but are not offered.** The 3D model already reads "8 wall runs" and knows each length: they appear only inside the "Model part for Run 01" dropdown, from 2822 mm to 16933 mm, about 82.2 m in all. No screen offers them as quantities. Takeoff > Quantities & components opens on "Open bolt-count trial", Unresolved RFIs and Connection and Fastener filters (screens/w37-lost-quantities-components-desktop.png). Project material takeoff says "Register the active drawing in Source documents to start entering materials" and lists a public "Thornton Fire Station 8 - 1,260 pages". The only way I found was to trace each wall by hand and assign it to an item.
- **L2. The traced quantity does not reach the price.** Use rate opens an empty "Quantity (m)" box; my "Walls 22.13 m" is not offered, so I retyped it (screens/w37-lost-quantity-not-carried-desktop.png). Beside it the page says "General runs 1 / Approved runs 0 / Assembly quantities: Require reviewed rules", with no way to approve named.
- **L3. Setting the scale twice.** The 3D step showed "1:100 verified calibration", but Takeoff opens "UNCALIBRATED" with "Set the scale to start measuring". The notice's "Apply printed scale" only puts the cursor in an empty "Scale 1:" box; the sheet's printed "SCALE 1:100" is not read, and the card's own "Apply printed scale" stays off until the number is typed (screens/w37-lost-apply-printed-scale-empty-desktop.png). This is the same as re-walk 34 (c1).

Slowed (found, but late or after doubt):
- **S1. 3D opens on a failure.** The 3D screen leads with "Wall framing could not be generated: No wall in this trace could be framed. Wall wall-h-1 was not framed: 212 mm thick: thicker than a framed wall ... (and 8 more)." The model itself is fine (screens/w37-slowed-3d-opens-with-framing-failure-desktop.png).
- **S2. No next step after the plan opens.** The guide disappears, and it never mentions 3D.
- **S3. No visible save.** The job stays "New project" until renamed in Project > Rename project, and the header's "New project" button reads like an action that makes a new project.
- **S4. The quote is hard to reach and odd for a client.**
  - It is 3 clicks deep, and the draft is marked "For review - not sent to the customer".
  - The issued PDF shows an Issue ID, UTC timestamps ("2026-10-25T17:37:16.926Z" on the local 26th), a 64-character content hash, and "Order applied: escalation, then conversion, then discount, then contingency, then margin, then tax".
  - Its "Prepared" date (2026-10-25) is a day before the rate's effective date (2026-10-26) and the local date; the default reference "Q-20261025" uses the same UTC date.
  - The draft says both "All quantities entered by the estimator" and "Quantities come from drawing takeoff".
- **S5. A long import form and a server message.** Importing one rate asks for 7 things: book name, supplier, currency, decimal places, tax basis, effective date and source reference. The Estimate page also shows the builder a server setup message: "Firecrawl: Supplier research provider not configured. Set FIRECRAWL_API_KEY and XRAY_PRICING_RESEARCH_WEB_ENABLED=true on the server".
- **S6. A wrong sheet description.** Takeoff says this vector plan "has no vector lines to snap to (it may be a scan)".
- **S7. Navigation jumps.** The next day the app reopens on Drawings, not Estimate; after "Mark quote as issued" the page jumped to an unrelated "Explicit sheet coverage inputs" section.

Words I had to guess: MCP, Checks, Source-linked components, Existing building visualisation, Interactive 3D versus 2D source lines, Regenerate from current PDF, Isometric, framed and framing, Drawing lineage, Unregistered source, Evidence layers, calibration candidate, declared (scale), Scope, Run, Gate, Marker, Quantity origins, Model-linked, General runs versus Approved runs, "Assembly quantities: Require reviewed rules", Price book revision, Tax basis, Source reference, Preliminaries, Escalation, Contingency, seal and content hash, handover package (".json (schema xray.quote-handover/v1)").

Messages that did not tell me what to do:
- "Wall framing could not be generated ..." (it needs nothing from the builder).
- "This sheet has no vector lines to snap to (it may be a scan)" (wrong for this plan, and gives no action).
- "Drawing lineage needs attention: Lock a calibration tied to the active source drawing and sheet."
- "Approved runs 0" and "Require reviewed rules" (how?).
- The Firecrawl server message.

Top-level controls on screen (buttons, tabs, links, selects and summaries in the window and not covered), desktop first-time run:

| Point in the journey | Controls |
|---|---|
| First screen | 21 |
| Guide read | 25 |
| Plan open | 22 |
| Visualise 3D | 35 |
| Takeoff | 34 |
| Scale set | 46 |
| Quantities & components | 35 |
| Project material takeoff | 29 |
| Measure a run | 45 |
| Item added | 42 |
| Estimate | 40 |
| Priced worksheet | 43 |
| Settings, Price sheets | 44 |
| Import form | 40 |
| Use rate | 38 |
| Priced line | 40 |
| Project dialog | 6 |
| After reload | 25 |
| Quote section | 36 |
| Quote review | 34 |

Tablet replay, at the same steps:

| Step | Controls |
|---|---|
| First screen | 25 |
| Plan open | 23 |
| 3D | 35 |
| Takeoff | 33 |
| Scale | 25 |
| Quantities & components | 30 |
| Measure | 44 |
| Estimate | 26 |
| Import | 27 |
| Priced line | 30 |
| Quote | 24 |
| After reload | 23 |
| Second plan in 3D | 35 |

Tablet (replay, knowing the way): the same 14 steps worked in a fresh profile, with the same messages and the same AUD 1881.05; the 3D view starts 460 px down with 652 px of it on screen; the quote form fits the width. No new blocked or lost point.

What I could not verify or did not try:
- A real person's looking time ("screens read" stands in).
- The Live assistant as a way out (a lost builder might ask it).
- The Checks tab ("Check and export" in the guide).
- The handover ZIP and the email buttons.
- DXF and SVG plans; Plan-Style-A was only opened at the end (8 walls, 3 openings).
- A screen reader.
- Jev review is pending; no approval is claimed.

Captures (opened): screens/w37-blocked-price-needs-supplier-sheet-desktop.png, w37-blocked-reference-rates-not-applied-desktop.png, w37-lost-quantities-components-desktop.png, w37-lost-quantity-not-carried-desktop.png, w37-lost-apply-printed-scale-empty-desktop.png, w37-slowed-3d-opens-with-framing-failure-desktop.png.

## Walk 38: N-01 diagram labels fitted by estimated glyph width (Codex label fix, integration 819f7955), independent check (headless Playwright only; own clone and dev server on port 8121, stopped afterwards; evidence only)

Desktop 1280x800 and tablet 834x1112. Two runs:
- Walk-35's scenario R3 re-run unchanged (walk-35/n01-round3-fixtip.mjs; result walk-38/walk35-R3-rerun.json).
- A new stress set (walk-38/labels.mjs; result walk-38/labels-run.json): the re-walk 27/32 data plus capital-heavy and wide ids and descriptions:
  - KITCHEN-RANGE-OVEN-MAIN, described "MAIN KITCHEN RANGE AND WALL OVEN SUPPLY";
  - WWWWWWWW-MMMM, described "WWWWWWWWWWWW MMMMMMMMMMMM WWWWWW";
  - 0000000000, described with 26 zeros;
  - MMMMMMMM-1, described with 28 Ms, on a board named WWWWWWWWWW.

For every text line in every node I measured the drawn text's getBBox against the node rect (overrun in px past the rect's right edge, before the clip), whether a clip path applies, the "..." and the id suffix, and whether the node title holds the full id. The results are identical at both sizes: the SVG is the same width.

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| Walk-35 R3 (my KITCHEN-RANGE-OVEN-CIRCUIT-LONG-ID-01 and SUB-MAIN-FEED-TO-WORKSHOP-OUTBUILDING-07 set) | PASS | PASS | 56 text lines; none passes its node even before the clip; page overflow 0. "Ways MB-1 2, MB-1 3 - LGT-2" is now whole, and shortened labels keep more of their text ("Way not assigned - SUB-M...", "6 kW on MB-1 - KITCHEN-RANGE..."). |
| (a) The four strings from walk 35 | PASS | PASS | "Way 1 on SB-2 - PMP-3", "Way not assigned - SPR-4", "Way 5 on SB-2 - X-9" and "Ways MB-1 2, MB-1 3 - LGT-2" are all drawn whole. |
| (b) Capital-heavy and wide strings stay inside the node | FAIL | FAIL | 11 of 82 text lines are wider than their node; all 11 are clipped at the node edge, so the end is cut off mid-letter and, where there was one, the "..." is cut too. The 11 lines and their overruns in px: circuit detail "WWWWWWWWWWWW MMMMMMMMMMMM W..." +69.2; circuit detail "MMMMMMMMMMMMMMMMMMMMMMMMMMMM" +66.3 (not shortened at all: the estimate thought it fitted); way "Way 3 on... - WWWWWWWW-MMMM" +25.3; load "0.6 kW on WWWWW... - MMMMMMMM-1" +24.6; load "2 kW on SB-2 - WWWWWWWW-MMMM" +19.7; board "Board WWWWWWWWWW" +14.9; circuit "Circuit WWWWWWWW-MMMM" +8.7; way "Way 1 on WW... - MMMMMMMM-1" +6.9; source "Source - WWWWWWWW-MMMM" +5.7; circuit detail "MAIN KITCHEN RANGE AND WALL..." +4.5; load "7.... - KITCHEN-RANGE-OVEN-MAIN" +2.0. Digits fit: every 0000000000 line has 21 to 62 px to spare. On screen the clipped ids read "WWWWWWWW-MMMI", "...WWWWWWWW-MM" and "MMMMMMMM-", so the final "1" of MMMMMMMM-1 is cut and that circuit could not be told from a MMMMMMMM-2 (screens/w38-wide-labels-cut-tablet.png, w38-wide-labels-cut-desktop.png). |
| (b) Ends in "..." when shortened | PASS, with a note | PASS, with a note | Every label the code shortened has "..." in it. But in the 11 lines above the clip removes the end, including a trailing "...", and the uncut over-wide lines (for example "Board WWWWWWWWWW") show no sign that anything is missing. |
| (b) The id after the last " - " is kept whole when it fits | PASS, with a note | PASS, with a note | Kept whole in 25 of 27 labels with an id suffix (every short id, 0000000000, WWWWWWWW-MMMM and MMMMMMMM-1 in the text). In the two 190 and 170 px nodes the 23-character KITCHEN-RANGE-OVEN-MAIN does not fit, so it is cut ("Source - KITCHEN-RANGE-O...", "Way 4 on MB-1 - KITCHEN-..."). Where the id is kept, the part before it is cut instead, and on the load node that cuts the number: "7.5 kW on MB-1 - KITCHEN-RANGE-OVEN-MAIN" is drawn as "7.... - KITCHEN-RANGE-OVEN-MAIN", which reads like 7 kW. "Way 3 on... - WWWWWWWW-MMMM" loses the board name the same way. |
| (c) The full text is in the node title | PASS | PASS | Every node's title holds its full id and description. |
| Browser errors | none | none | No page or console errors. |

What overruns: wide capitals (W and M), because the estimate assumes 0.53 em per glyph; W and M are close to twice that in this font. Up to 69.2 px on detail lines and up to 25.3 px on labels. Ordinary ids, digits and the R3 set fit. Separately, keeping the id whole can cut the kW figure on a load label down to "7....".

What I could not verify:
- Fonts other than the headless Chromium default.
- Ids in other scripts (accents, CJK).
- The Export diagram SVG opened in another viewer.
- A screen reader.
- Jev review is pending; no approval is claimed.

Captures (opened): screens/w38-wide-labels-cut-tablet.png, w38-wide-labels-cut-desktop.png.

## Walk 39: an electrician with a small job and no plans (integration 6c09fea4; headless Playwright only; own clone and dev server on port 8121, stopped afterwards; evidence only)

The person: an electrician who has never seen the app and has no plans. The job is a house with:
- a main switchboard MB-1 and a sub-board SB-2, with a 3-phase supply to SB-2;
- 6 circuits: lighting LT1 and LT2 and power PW1 on MB-1; power PW2, a 3-phase range RG1 (7.2 kW, ways 2 to 4) and a hot water unit HW1 (3.6 kW) on SB-2.

All names and figures are synthetic and typed by me.

The tasks:
- (a) find the electrical worksheet;
- (b) list the boards and circuits;
- (c) enter the loads and see the totals and phase balance;
- (d) get the single-line diagram and understand what it shows and leaves out;
- (e) check a voltage drop on the longest run with my own cable figures;
- (f) come back the next day and find the work;
- (g) get something to give the customer or the inspector.

How it was walked: the same method as Walk 37.
- **Desktop 1280x800, first time.** walk-39/driver.mjs keeps one headless page open, and I chose each action only from what the previous screen showed. Record: walk-39/journey-desktop.json, 39 actions. Actions #018, #029 and #031 were slow because of my own harness (each note says why), not the app.
- **Tablet 834x1112, a replay** of the found route in a fresh profile (walk-39/replay.mjs). Record: walk-39/replay-tablet.json.
- **"Screens read"** stands in for looking time.
- **The next day** is a reload, then a new browser context given only the stored data of the first.

Each finding is labelled **wording** (the feature is there; the words, order or placement lose the person) or **missing feature** (the job cannot be done without new work). This is for Codex's electrical queue.

| Goal | Clicks and typed fields (desktop, first time) | Screens read | Expected | What happened |
|---|---|---|---|---|
| (a) Find the worksheet | 3 clicks, after 2 dead ends | 5 | "Electrical" on the first screen or in Commands | Commands "electrical" gives "No command matches"; Design never mentions it. It is at Estimate > Costs & pricing > the closed "Industry worksheets", whose select opens on "Roofing areas" and lists Electrical 9th of 9 (L1). |
| (b) Boards and circuits | 16 clicks, 62 typed fields | 3 | One list: circuit, board, way, phase, load | Each circuit is typed in three sections: Circuit identity (6 rows x 4 fields), Load schedule (below) and Board ways (8 rows x 4 fields; the range takes 3 ways). The boards take 2 rows x 3 fields. A board cannot be fed from another board (L2). |
| (c) Loads, totals, phase balance | 7 clicks, 30 typed fields | 2 | Totals per board and phase | **Correct against my hand sums.** MB-1 3.8 kW: L1 0.8, L2 0.6, L3 2.4, imbalance 75%. SB-2 13.2 kW: L1 4.8, L2 6.0, L3 2.4, imbalance 60%. All boards 17 kW: L1 5.6, L2 6.6, L3 4.8. The 3-phase range is split 2.4 kW per phase. Spare ways are right (MB-1 4 to 12, SB-2 6 to 12), and "Circuits against board ways: No issues". Demand stays "Unknown" without a diversity factor per circuit; the threshold shows "Not supplied / Not judged" without a limit and source per board. Both are said on screen. |
| (d) Single-line diagram | 0 (it comes with the result), then sideways scrolling | 2 | Supply, main board, submain, sub-board, circuits | 26 boxes: 2 boards, 6 "Source - <circuit>" boxes, 6 ways, 6 circuits and 6 loads, with "Diagram load total 17 kW; load schedule total 17 kW. Totals match." The two boards are drawn side by side and not connected. Desktop shows 494 of the 1100 px diagram; tablet shows 724 (S3, L2). |
| (e) Voltage drop on the longest run | 3 clicks (Calculate x3), 11 typed fields | 3 | Type length, current and cable figure, get V and % | Refused until every one of the 5 values has a source reference, one field named per refusal; each refusal removes the totals and diagram already shown (B2). Then **correct**: RG1 1.664 V, 0.416% of 400 V (5.0 x 10.4 x 32 / 1000). I worked out the current myself (7.2 kW / (1.732 x 400 V) = 10.4 A). A second run for the MB-1 to SB-2 submain is listed separately (1.25 V) and not added to RG1's drop (S2). |
| (f) Come back the next day | 3 clicks | 3 | Reopen the job where I left it | After a reload and in a new browser context everything came back: 2 boards, 6 listed circuits, 6 loads, 8 ways, 2 voltage-drop runs, the result, the diagram, 17 kW. But the app reopens on Drawings, "Open a drawing" / "This project starts empty", with Industry worksheets closed and set to Roofing areas (L4). |
| (g) Something for the customer or inspector | about 10 clicks tried; nothing usable | 7 | A printable board and circuit schedule or a handover pack | Blocked (B1). |

The main route (find the worksheet, enter the job, see the totals, diagram and one voltage drop) took 29 clicks and 103 typed fields. I did not use the CSV boxes, because I had no file.

### Ranked confusions (desktop first time; the tablet replay showed the same points)

**Blocked (could not continue):**
- **B1. Nothing to hand over (missing feature).**
  - The "Test records and handover" section only takes input (Add required test, Add test result, Import test results, Add instrument); it makes no handover.
  - Commands "handover", "print", "report", "test" and "certificate" find nothing. "export" goes to Checks: Evidence & exports, whose "Export current manifest" gives xray-evidence.json (2,105 bytes) with nothing electrical in it (no MB-1, no RG1, no "electric").
  - Estimate offers no quote without a priced line.
  - "Export diagram SVG" gives electrical-single-line.svg (1100 x 676). It has no job name, no date, no phase totals and no voltage drop, and it is not listed under "Exports from this project", which still says "1 recorded" (the manifest) and "Job revision 1".
  - The browser's print (A4) gives 1 page: the app header and the top of the Voltage drop form, cut at "Route length (m)". No totals, phase balance or diagram (walk-39/print-desktop.pdf).
  - Captures: screens/w39-blocked-exports-carry-no-electrical-desktop.png and walk-39/print-desktop.pdf.
- **B2. One missing source reference stops the voltage drop and hides everything (wording and behaviour, not a missing feature).**
  - "Run 1 nominal voltage: enter the source reference for this value." appears beside Calculate, at the bottom of a 5,821 px form, far below the field. It names one field per refusal (I saw two in turn: nominal voltage, then load current), so following the messages literally can take up to 5 refused Calculates.
  - Each refusal removes the totals and diagram that were on screen.
  - An electrician typing their own figures has no "reference" for 400 V; I typed "supply authority", "my calc", "paced on site", "my cable data sheet" and "my allowance" to get past it.
  - Captures: screens/w39-blocked-vd-source-refs-result-gone-desktop.png and w39-blocked-vd-source-refs-result-gone-tablet.png.

**Lost (found only by trying everything):**
- **L1. The worksheet is hard to find (wording and placement).**
  - Commands "electrical" says "No command matches "electrical". Try a tab name such as Takeoff, Estimate or Checks."
  - The first screen and Design never mention electrical.
  - The worksheet sits under Estimate > Costs & pricing, inside a closed "Industry worksheets". Its select opens on "Roofing areas", and Electrical is last, after long labels such as "Residential building - site, survey, excavation and underground services (RBL.TOP.002 / ...)".
  - Captures: screens/w39-lost-commands-no-electrical-desktop.png and w39-lost-worksheet-defaults-to-roofing-desktop.png.
- **L2. No supply, no main/sub relationship and no submain (missing feature).**
  - A Board row has Board, Total ways, a source and an imbalance limit; nothing says SB-2 is fed from MB-1, what the supply is, or what the submain cable is.
  - As a result:
    - MB-1's card shows 3.8 kW and a 75% imbalance. Counting the SB-2 load it carries, MB-1 would be 17 kW at L1 5.6 / L2 6.6 / L3 4.8, a 27% imbalance (my hand figure).
    - The diagram has no supply and two unconnected boards.
    - The voltage drop cannot add the submain.
  - Captures: screens/w39-missing-board-has-no-fed-from-desktop.png, w39-lost-diagram-no-supply-or-submain-desktop.png and w39-lost-diagram-no-supply-or-submain-tablet.png.
- **L3. The identity check says every circuit is missing (wording).**
  - It reports "6 circuits in the list. The drawings, schedules and circuit list do not all agree." and then 12 lines: "Circuit LT1 does not appear on any drawing." and "Circuit LT1 does not appear on any schedule." for each circuit. I had just entered all six in the Load schedule and Board ways.
  - "Schedule" here means a document added with "Add drawing or schedule" in Circuit identity. For a job with no plans it should say that this check needs such a document, not report every circuit.
  - Capture: screens/w39-lost-identity-says-not-on-any-schedule-desktop.png.
- **L4. The next day looks empty (wording and navigation).**
  - After a reload the app opens on Drawings with "Open a drawing" and "This project starts empty. Nothing you see is an example". The header still reads "New project".
  - Nothing points to the electrical work, although it is all there 3 clicks away.
  - Capture: screens/w39-lost-next-day-opens-empty-first-screen-desktop.png.
- **L5. Checks says BLOCKED for plan steps (wording).**
  - Checks opens on "Canonical readiness, 3 blockers, BLOCKED": "Import or select a source document", "Confirm and lock the drawing scale for sheet 1", "Trace at least one takeoff run".
  - None of these applies to a job with no plans, and nothing in Checks mentions the electrical worksheet.
  - Capture: screens/w39-lost-checks-blocked-on-plan-items-desktop.png.

**Slowed (found, but late or after doubt):**
- **S1. Each circuit is typed three times (missing feature: one circuit entry that feeds the others).**
  - 6 circuits needed 20 rows in three sections far apart: Load schedule is section 2 of 15, Board ways section 4 and Circuit identity section 12.
  - The loads-and-ways CSV would cover two of the three, but only for someone who already has a CSV.
- **S2. The voltage drop needs hand work (missing features).**
  - The load current is not taken from the load schedule, although RG1's 7.2 kW 3-phase load is there.
  - There is no single-phase or 3-phase choice; I had to know to type 400 V and a 3-phase mV/A/m figure.
  - Drops along the submain are not added. RG1 from MB-1 would be 1.664 + 1.25 = 2.914 V (0.729%), and that figure appears nowhere.
  - A run for a circuit that is not in the list (my SUB-SB2) is accepted without a note.
  - Capture: screens/w39-slowed-vd-drops-not-added-desktop.png.
- **S3. The diagram is narrow and its words mislead (wording).**
  - On desktop it shows 494 of 1100 px between the Project sheets and Project pricing panels, so it must be scrolled sideways; on tablet it shows 724.
  - "Source - LT1" boxes with arrows into "Board MB-1" read as if the circuits supply the board. In a single-line diagram "source" means the supply; here it means the circuit's source reference.
  - "Ways SB-2 2, SB-2... - RG1" is cut where "Ways 2, 3, 4" would fit.
- **S4. A long form with unrelated panels (wording and layout).**
  - The worksheet has 15 sections (5,821 px on desktop, 5,893 px on tablet). Voltage drop comes first; Lighting, Protection, Earthing and bonding, Solar, battery and EV charging, and Containment routes sit between the parts I needed.
  - The right column shows "Project pricing", "Plan preview unavailable" and a 3D measured model the whole time.

### Wording or missing feature, for Codex's queue

| Item | Kind | Point |
|---|---|---|
| Commands finds the electrical worksheet; Electrical is easier to choose in the select | wording | L1 |
| Voltage-drop refusal names every missing reference at once, next to the run, and keeps the last result | wording and behaviour | B2 |
| The identity check explains the no-plan case instead of reporting 12 misses | wording | L3 |
| Diagram: rename the "Source" boxes; shorter way labels | wording | S3 |
| Reopen the job where it was left, or show its worksheets on the first screen | wording and navigation | L4 |
| Checks for a no-plan job, and the electrical worksheet in Checks | wording | L5 |
| A board fed from another board (supply, submain, main/sub), carried into totals, phase balance, diagram and voltage drop | missing feature | L2, S2 |
| One circuit entry feeding identity, loads and ways | missing feature | S1 |
| Voltage drop: current from the load, phase choice, cumulative drop from the supply | missing feature | S2 |
| Something to hand over: a printable or PDF board and circuit schedule with job name and date, totals, phase balance, voltage drops and the diagram; a print layout; electrical work in the manifest; the diagram export listed under Exports | missing feature | B1 |

Words I had to guess: Industry worksheets, Listed circuit, Circuit identity, mention, Board ways and spares, Way phase versus Circuit phase, Way equipment device, Equipment revision, Row source "Typed entry", source reference (asked for every value), Diversity factor, Largest connected-phase imbalance limit, Not judged, Containment routes, "Source" (diagram box), Evidence & exports, Proof manifest, Canonical readiness, MCP.

Messages that did not tell me what to do:
- "Run 1 nominal voltage: enter the source reference for this value." (one field at a time, far from the field, and the result disappears).
- "Circuit LT1 does not appear on any schedule." and "... on any drawing." (12 lines for a job with no drawings).
- "No command matches "electrical". Try a tab name such as Takeoff, Estimate or Checks." (Estimate is right, but nothing says it is there).
- "Canonical readiness, 3 blockers, BLOCKED" (plan steps on a job with no plans).
- "This project starts empty. Nothing you see is an example" (on the next day, with the work saved).
- "Plan preview unavailable. Import a PDF, DXF or SVG plan to view its source here." (beside the worksheet the whole time).

Top-level controls on screen (buttons, tabs, links, selects and summaries in the window and not covered), desktop first-time run:

| Point in the journey | Controls |
|---|---|
| First screen | 21 |
| Commands open | 1 |
| Design | 30 |
| Estimate | 38 |
| Industry worksheets open | 34 |
| Electrical chosen | 34 |
| Boards added | 33 |
| Listed circuits added | 37 |
| Loads added | 34 |
| Ways added | 36 |
| Result | 32 |
| Diagram | 32 |
| Voltage drop refused | 39 |
| Voltage drop result | 32 |
| After reload | 21 |
| Back on the worksheet | 32 |
| New browser context | 34 |
| Test records and handover | 35 |
| Checks | 28 |
| Evidence & exports | 27 |

Tablet replay at the same steps:

| Step | Controls |
|---|---|
| First screen | 25 |
| Electrical worksheet open | 20 |
| Boards | 19 |
| Listed circuits | 20 |
| Loads | 21 |
| Ways | 22 |
| Result | 18 |
| Diagram | 18 |
| Voltage drop refused | 25 |
| Voltage drop result | 18 |
| Export SVG | 19 |
| Print | 19 |
| After reload | 20 |
| New browser context | 20 |

Tablet (replay, knowing the way): all 14 steps worked in a fresh profile. The totals, the voltage drop and the refusal message were the same. The worksheet is 752 px wide and 5,893 px tall, the diagram shows 724 of 1100 px, and print also gives 1 page. No new blocked or lost point.

No page or console errors at either size.

What I could not verify or did not try:
- A real person's looking time ("screens read" stands in).
- The Live assistant as a way out.
- The CSV imports as a shorter route.
- The Lighting, Protection, Earthing and bonding, and Solar, battery and EV charging sections.
- The device and rating fields on a way, and the test-record path.
- How the SVG looks in another viewer.
- A screen reader.
- Jev review is pending; no approval is claimed.

Evidence: walk-39/journey-desktop.json (39 actions), walk-39/replay-tablet.json, walk-39/replay.mjs, walk-39/driver.mjs, walk-39/act.mjs, walk-39/electrical-single-line.svg (the exported diagram), walk-39/print-desktop.pdf (the 1-page print).

Captures (opened):
- screens/w39-blocked-exports-carry-no-electrical-desktop.png
- w39-blocked-vd-source-refs-result-gone-desktop.png
- w39-blocked-vd-source-refs-result-gone-tablet.png
- w39-lost-commands-no-electrical-desktop.png
- w39-lost-worksheet-defaults-to-roofing-desktop.png
- w39-missing-board-has-no-fed-from-desktop.png
- w39-lost-diagram-no-supply-or-submain-desktop.png
- w39-lost-diagram-no-supply-or-submain-tablet.png
- w39-lost-identity-says-not-on-any-schedule-desktop.png
- w39-lost-next-day-opens-empty-first-screen-desktop.png
- w39-lost-checks-blocked-on-plan-items-desktop.png
- w39-slowed-vd-drops-not-added-desktop.png

## Walk 40: "Price a line with your own rate", independent check (integration 10a302c4; headless Playwright only; own clone and dev server on port 8121, stopped afterwards; evidence only)

This checks the typed-rate path merged for B1 of Walk 37 (no price without a supplier price sheet). Plan: Synthetic-Printed-Scale-Plan.pdf only; every rate and name is synthetic; a fresh profile for each run.

How it was walked:
- **Desktop 1280x800, first time.** walk-40/driver.mjs, choosing each action from the screen. Record: walk-40/journey-desktop.json, 18 actions. Action #014 failed because of my own harness, as its note says.
- **Break attempts and downstream checks at both sizes.** walk-40/break.mjs runs three fresh projects per size:
  - A: 35 entries, valid and invalid;
  - B: repeats, then the line cards, subtotals, CSV export, library, Settings, the draft quote PDF, a real CSV import and a reload;
  - C: the Enter key, a double-click, a reload with a half-filled form, and two tabs.

  Records: walk-40/break-desktop.json and break-tablet.json. **The results are the same at both sizes.**
- **The route replayed at both sizes** for controls and field sizes (walk-40/replay.mjs, replay-desktop.json, replay-tablet.json).
- **Layout with long text** (walk-40/overflow.mjs, overflow-desktop.json, overflow-tablet.json).

### (1) Pricing without a price sheet: walk 37 B1 is closed

| | Walk 37 (090ca0b4) | Walk 40 (10a302c4) |
|---|---|---|
| Clicks from the open plan to a priced line | 13 | 3 (Estimate, Priced worksheet, Add priced line) |
| Typed fields | 7 | 4 (what it is, quantity, unit, rate; tax left at "Not stated") |
| A file written outside the app | a CSV | none |
| Result | AUD 1881.05 | AUD 1881.05 (22.13 x 85 = 1881.05) |

- **The route.** The Estimate tab opens on "Library (0)", whose text only mentions importing supplier sheets. One more click, on "Priced worksheet (0)", shows "Price a line with your own rate" open at the top. Screens read: 3.
- **Form layout.** All six controls are 44 px high and fit the width at both sizes; the page never scrolls sideways with ordinary text.
- **After adding**, the line card reads:
  - "22.13 m x 85.00 = AUD 1881.05, tax unspecified";
  - "Typed rate: Walls, revision 1, source line 2, Typed by you, effective 2026-10-26";
  - "Typed in X-Ray on 2026-10-26; not from a supplier price sheet".

  The message says "The rate is marked as typed by you, not from a supplier sheet." The effective date is the local day.

### (2) Trying to break it (35 entries; desktop and tablet identical)

**Refused: 24 entries.** Each refusal is a sentence beside the button (role alert, 8 px below it), and nothing is added:
- **Empty form, and a description of spaces only:** "Type what the line is, for example Walls."
- **No unit, or a unit of spaces only:** "Type the unit the rate is for, for example m, m2, each or hour."
  - With only a description, or a description and quantity, the unit is the field named, not the quantity.
- **No rate:** "Type your rate for one unit, for example 85.50."
- **No quantity:** "Type the quantity, for example 22.13."
- **Rate entries:** 1,250; 85,5; abc; 85abc; -85; 85.1234567 (7 decimals); "85 AUD"; 85$. Each gives "The rate must be a plain number such as 85.50, with no thousands separator or letters." For -85 and for 7 decimals this does not say what is wrong.
- **Quantity entries:** 1e3; 1,000; -5; "22.13 m". Each gives "The quantity must be a plain number such as 22.13 (up to 6 decimal places)."
- **Quantity 1000000001:** "The quantity is too large." It does not give the limit.
- **Tax percent 101, abc or -10:** "The tax percent must be a number from 0 to 100, for example 10."

The four fields sit together, so naming one field per refusal costs no hunting (unlike walk 39 B2).

**Accepted: 11 entries.** Amounts checked by hand:
- **Normalised input:**
  - "$85" became 85 (the dollar sign is dropped, as the steps file says).
  - "  85  " became 85.
- **Correct arithmetic:** 3 x 85.123456 = AUD 255.37 (255.370368 rounded).
- **Zero lines accepted without a word:**
  - Quantity 0 gives "0 m x 85.00 = AUD 0.00".
  - Rate 0 gives "10 m x 0.00 = AUD 0.00".
- **A very large quantity:** 1000000000 m at 1 gives "AUD 1000000000.00". The subtotal then reads "AUD 1000005355.37"; there are no thousands separators anywhere.
- **Silent truncation:**
  - A 320-character description is cut to 300 characters by the field.
  - A 41-character unit is cut to 40.
- **Punctuation:** quotes, commas and a line break became 'Wall "A", north side, 2.7 m high'. The browser turns the line break into a space; the quotes and commas are kept.
- **Tax choices:**
  - "Tax not included" with 10% shows "tax excluded", and the subtotal shows "tax excluded (10%)".
  - "Tax included" with no percent shows "tax included".
- 12 lines made 11 books, one per description.

**Repeats (one project, 8 lines):**
- **The same line five times:** 5 lines (AUD 9405.25) and 1 book, "Typed rate: Walls", revision 1. Nothing mentions the duplicates.
- **A changed rate** (10 m at 90): revision 2 of the same book. The five earlier lines say "Newer pricing is available. This applied line retains its original rate." This is correct.
- **The same description in m2** (5 m2 at 40, tax not included 10%): this becomes **revision 3 of the same "Walls" book**, not a separate rate (L1).
- **"Walls" and "walls":** two separate books; nothing suggests they may be one item.
- **Totals:** 8 lines in 2 books. The subtotals read "AUD 10560.25, tax unspecified, 7 lines" and "AUD 200.00, tax excluded (10%), 1 lines". Both match my hand sums: 5 x 1881.05 + 900.00 + 255.00 = 10560.25, and 5 x 40 = 200.00.

**Interaction:**
- **Enter** in the rate field adds the line.
- **A double-click on Add** adds one line, not two.
- **A reload with a half-filled form** adds nothing and reopens on Estimate. The typed values are gone, although the page shows "Inputs will be saved on this device for this project."
- **Two tabs:**
  - The second tab opens on "Project is currently open in another window (Read-Only Mode). Editing tools stay closed in this window while 94274cca-a2b9-4862-884e-1cbcb2c5242d holds the session.", with "Take Over Session" and "Retry".
  - After Take Over Session, the second tab adds a line, and the first tab switches at once to the same card; its open form is gone.
  - Taking it back shows both lines. After a reload all 4 lines are there.
  - **Safe: nothing was lost or doubled.**

### (3) Downstream

- **Export priced worksheet CSV** (walk-40/priced-worksheet-desktop.csv, 24 columns): every column the chief named is filled.
  - Supplier "Typed by you"; Source reference "Typed in X-Ray on 2026-10-26; not from a supplier price sheet"; Source file "Typed in X-Ray - Walls"; Source SHA-256 (64 hex characters); Source line 2; Header row 1; Quantity source "entered".
  - "Newer revision available" is yes or no as on screen, and the m2 row has tax basis "exclusive" and 10.
  - Quotes and commas are escaped correctly ('"Wall ""A"", north side; ..."').
  - "Added at" is UTC ("2026-10-25T18:46:49.999Z"), the day before the row's "Effective date" 2026-10-26.
  - The file starts with a UTF-8 byte-order mark.
- **Draft quote PDF:** it gets the total wrong (B1, walk-40/draft-quote-mixed-tax-desktop.pdf and draft-quote-all-tax-not-stated-desktop.pdf).
  - **Who set the rate:** the "Basis of this draft" lists "Price library revision: 8", then "Typed rate: Walls revision 1, Typed by you, effective 2026-10-26, Typed in X-Ray - Walls SHA-256 cbc4cb86cf94d18f..." for each revision. A customer reads "Typed by you" and a hash.
  - **"All quantities entered by the estimator."** This is right for typed quantities. But the next sentence still says "Quantities come from drawing takeoff and require site verification."
  - Each row has an unexplained "entered" under it.
  - "Prepared: 2026-10-25" (the UTC day) sits above rates "effective 2026-10-26". This is walk 37 S4, still there.
- **The library listing:**
  - Each description is a book, "Typed rate: <description>", with "Typed by you, AUD, <tax>, effective <date>", a revision list, Export revision CSV, Archive, Rename and "Browse 1 rates and source details".
  - 8 lines gave 2 books; in section A, 12 lines gave 11 books.
- **Settings > Price sheets** shows only the separate, empty "Reference price sheet" ("These reference rates are not automatically applied to takeoff quantities or quotes"). The typed rates are not there (L2).
- **Import after typed books exist:** walk-37/my-rates.csv imports as a third book, "Real supplier sheet" (Library 3), with "Price book revision saved. Choose a rate in the library to price a line." All 8 typed lines are unchanged. After a reload everything is back, and the subtotals are the same.

### Ranked findings

**Blocked:**
- **B1. The quote total is missing or wrong unless every line states its tax (behaviour and wording).**
  - The tax choice defaults to "Not stated" and goes back to "Not stated" after every line.
  - With every line left there, the quote has **no Total**; it ends at "Subtotal (tax basis not stated) AUD 1886.05".
  - With one line at "Tax not included 10%" and seven at "Not stated", the quote shows "Subtotal (tax basis not stated) AUD 10560.25 / Subtotal (plus tax 10%) AUD 200.00 / Tax AUD 20.00 / **Total AUD 220.00**". The bold Total a customer reads is AUD 220.00 for lines adding up to AUD 10,760.25 before tax.
  - The worksheet itself keeps the two subtotals apart correctly; the problem is the quote's Total.
  - Evidence: walk-40/draft-quote-mixed-tax-desktop.pdf and draft-quote-all-tax-not-stated-desktop.pdf (both opened), screens/w40-subtotals-split-by-tax-tablet.png.

**Lost:**
- **L1. The same description in another unit becomes a "newer" revision of one rate (behaviour).**
  - "Walls" per m and "Walls" per m2 share one book. Lines priced per m then say "Newer pricing is available", although the newer revision is a rate per m2.
  - The book's card shows only the latest revision's tax ("tax excluded"), although 6 of its 7 lines were typed with the tax not stated.
  - Captures: screens/w40-newer-pricing-from-another-unit-desktop.png and w40-one-book-three-revisions-m-and-m2-desktop.png.
- **L2. Typed rates are not where "price sheet" points (wording).**
  - The worksheet says "Your existing reference sheet remains available in Settings", and Settings > Price sheets shows an empty "Reference price sheet" that is not applied to quotes.
  - The typed rates live only in Estimate > Library, as books named "Typed rate: ...".
  - Capture: screens/w40-settings-price-sheets-no-typed-books-desktop.png.

**Slowed:**
- **S1. The way in still says "import a supplier price sheet" (wording).**
  - The first-screen guide reads "Price it: Estimate > Costs & pricing: import a supplier price sheet, then add priced lines."
  - Estimate opens on Library (0), where nothing mentions typing a rate; the form is one more click away.
  - Capture: screens/w40-slowed-estimate-opens-on-library-desktop.png.
- **S2. Silent acceptance (behaviour):**
  - quantity 0 and rate 0 give AUD 0.00 lines;
  - the same line five times gives five lines;
  - descriptions over 300 and units over 40 characters are cut without a word;
  - "The quantity is too large." does not give the limit.
- **S3. A half-typed line is lost on reload,** although the page says "Inputs will be saved on this device for this project." (wording or behaviour).
- **S4. A long unbroken description widens the worksheet (layout).**
  - A 300-character description with no spaces (a pasted link or part string would do the same) makes the worksheet column 3121 px wide, against 596 px visible on desktop and 810 on tablet.
  - Every section below is then cut at the right edge until the column is scrolled sideways.
  - Captures: screens/w40-slowed-long-description-widens-worksheet-desktop.png and -tablet.png.
- **S5. Two tabs: safe, but the words are not a builder's (wording).**
  - The card says "Read-Only Mode", although nothing is shown to read.
  - It names a 36-character session id and offers "Take Over Session".
  - Captures: screens/w40-two-tabs-second-tab-lock-card-tablet.png and w40-two-tabs-first-tab-locked-desktop.png.

### (4) Words a builder would not understand

| Shown | Where | Kind |
|---|---|---|
| "Tax on that rate: Not stated", and "tax unspecified" on every card, strip and subtotal | form, worksheet | wording; B1 |
| "Tax not included" in the form becomes "tax excluded" on the card and "(plus tax 10%)" on the quote | form, worksheet, quote | wording |
| "Typed rate: Walls, revision 1, source line 2" | line card | wording ("source line 2" is the line in a generated CSV) |
| "Typed by you" | quote, read by the customer | wording |
| "SHA-256 cbc4cb86...", "Price library revision: 8" | quote | wording |
| "entered" under every quote row | quote | wording |
| "Quantities come from drawing takeoff" next to "All quantities entered by the estimator" | quote | wording (contradiction) |
| "1 lines", "Browse 1 rates" | subtotals, library | wording (plural) |
| "Saved to this device, library revision 1, 18:35:43 UTC"; "Added at 2026-10-25T18:46:49.999Z"; "Prepared: 2026-10-25" | worksheet, CSV, quote | wording (UTC, a day behind the local date) |
| "Newer pricing is available" for a rate in another unit | line card | behaviour; L1 |
| "Read-Only Mode", the session id, "Take Over Session" | second tab | wording; S5 |
| "AUD 1000005355.37" | subtotals | wording (no thousands separators) |

### What I could not reproduce from proof/growth/2026-10-26-typed-rate/steps/TYPED-RATE.md

- **"A non-three-letter currency is refused."** The form has no currency field (the rate label says AUD), so I could not type one.
- **"A description with a line break survives the CSV round trip."** The browser turns a line break into a space in a one-line field before the app sees it, so no line break ever reached the app. Quotes, commas and a semicolon did survive.
- **"The form clears for the next line."** Only partly: the description, quantity and rate clear; the unit stays ("m") and the tax goes back to "Not stated".
- **"A typed line saves through the same lock and revision check."** From two tabs the second cannot edit without taking over, so the revision check was never reached that way. The lock itself worked.
- **The red run against 819f7955:** not repeated.

Everything else in the steps file reproduced at both sizes:
- the form on the first visit, open with no book;
- refusals that say what to type, beside the button;
- 22.13 x 85 = AUD 1881.05;
- reuse of a book for an identical line;
- a new revision for a changed rate, with older lines marked;
- the local effective date;
- the empty-state text naming both routes;
- 44 px controls;
- no overflow with ordinary text;
- lines kept after a reload;
- the import route still working.

Top-level controls on screen, from the route replays:

| Step | Desktop | Tablet |
|---|---|---|
| First screen | 21 | 25 |
| Plan open | 26 | 23 |
| Estimate (Library) | 40 | 26 |
| Priced worksheet with the form | 41 | 27 |
| After the first line | 42 | 33 |
| Draft quote section | 40 | 24 |

No page or console errors in any run.

What I did not try:
- Use rate on the imported book after typed books existed (I only saved the import).
- Issuing the quote (Review quote for issue, Mark quote as issued), the handover ZIP and the email buttons, with typed rates.
- A second currency.
- 50 revisions.
- A 40-character unit on its own in the overflow check (it shared the page with the long description).
- A screen reader.
- Jev review is pending; no approval is claimed.

Evidence:
- walk-40/journey-desktop.json
- walk-40/break-desktop.json and break-tablet.json
- walk-40/replay-desktop.json and replay-tablet.json
- walk-40/overflow-desktop.json and overflow-tablet.json
- walk-40/priced-worksheet-desktop.csv
- walk-40/draft-quote-mixed-tax-desktop.pdf and draft-quote-all-tax-not-stated-desktop.pdf
- the scripts: walk-40/break.mjs, replay.mjs, overflow.mjs, driver.mjs and act.mjs

Captures (opened):
- screens/w40-typed-line-priced-desktop.png
- w40-form-on-priced-worksheet-tablet.png
- w40-slowed-estimate-opens-on-library-desktop.png
- w40-subtotals-split-by-tax-tablet.png
- w40-newer-pricing-from-another-unit-desktop.png
- w40-one-book-three-revisions-m-and-m2-desktop.png
- w40-settings-price-sheets-no-typed-books-desktop.png
- w40-slowed-long-description-widens-worksheet-desktop.png
- w40-slowed-long-description-widens-worksheet-tablet.png
- w40-two-tabs-second-tab-lock-card-tablet.png
- w40-two-tabs-first-tab-locked-desktop.png

## Walk 41: a designer with no plan file drawing a small extension (integration e1f9ec5a; headless Playwright only; own clone and dev server on port 8121, stopped afterwards; evidence only)

The person: an architect or home designer who has never seen the app and has no plan file. They draw a 6 m x 4 m extension from scratch, with:
- one external door and two windows;
- a pitched roof;
- a floor plan sheet and a 3D view to show a client, with wall lengths and areas.

Every name and figure is synthetic.

How it was walked:
- **Desktop 1280x800, first time.** walk-41/driver.mjs, choosing each action from the screen. Record: walk-41/journey-desktop.json, 45 actions. Actions #025 and #029 were slowed by my own harness, as their notes say.
- **The route replayed at both sizes** in fresh profiles (walk-41/replay.mjs; replay-desktop.json and replay-tablet.json). The replays cover walls, door, windows, roof, orbit, schedules, quantities, the sheet PDF and a reload; the thickness edits are not repeated there.
- **The next day:** a reload, then a new browser context given only the stored data.

| Goal | Clicks and typed fields (desktop, first time) | Screens read | Expected | What happened |
|---|---|---|---|---|
| (a) Find where to draw | 2 (Design, Architectural workspace) | 3 | "Draw a new building" on the first screen | The first screen and its guide only offer "Open a drawing". Design opens on "Source annotations" with "Calibrate this source before drawing"; the "Architectural workspace" button beside it opens the drawing tools (S1). |
| (b) Four walls, then a thickness | Walls: 6 clicks and 4 typed lengths. Thickness: 5 clicks and 8 typed fields | 4 | Click four corners; set a thickness | Clicks don't land on round figures (my first click landed at X 66.5, Y 30.6 mm) and there is no grid or scale. Typing a length straight into the plan does nothing; the "Exact entry mm" field next to it does: aim with the pointer, type 6000, press Enter. A closed room appears: "ROOM 1, 21.47 m2, P 18.96 m". There is no thickness field: each wall is a 4-layer 260 mm assembly, changed layer by layer, wall by wall (S3). The Wall tool stays on after Esc (L1). |
| (c) Door and two windows | 5 clicks | 1 | Click a wall | "Click a host wall". D01 is 900 x 2100; W01 and W02 are 1800 x 1200 with a 900 sill. All are editable and show at once in the plan and in 3D. |
| (d) Pitched roof | 7 clicks (Roof, 4 corners, Finish boundary, Gable) | 1 | Pick a roof type | The roof appears as a hip roof (22.5 degrees, 450 mm eaves); Gable makes the two 4 m ends gables. The plan view does not draw the roof. |
| (e) 3D and orbit | 0 clicks; one drag | 1 | A 3D view | Live 3D beside the plan (below it on tablet). A drag orbits it, and a hint gives keyboard pan, orbit and zoom. "PNG" saves a 3D picture with the caption "Authored design / inferred geometry / not for construction or verified quantities". **The Visualise tab cannot show the design** (L4). |
| (f) Wall lengths, areas, quantities | 2 clicks (Materials & cost; Door & window schedule) | 2 | A list of walls with lengths and areas | **Yes, without tracing anything** (this answers the walk 37 L1 question for this path). Materials & cost lists 15 rows: net m2 per wall layer with openings taken out, and the roof covering (36.596 m2). The room schedule gives floor area 22.620 m2 and perimeter 19.440 m; the door and window schedule lists D01, W01 and W02. "Sync to project material register" sent 15 rows on to Components > Project material takeoff. **No list of wall lengths** (S4). |
| (g) A floor plan sheet | 2 clicks (Drawing sheets, Export sheet as PDF); dimensions 4 more clicks and 2 typed offsets; title 2 typed fields | 2 | A sheet with scale, north point, title block and dimensions | A-101, A3 at 1:50, one page. It has the plan, a scale bar, a north arrow and a title block. **Dimensions only appear if drawn by hand**, and there is no date, designer or client (S5, L2). |
| (h) Come back the next day | 1 click | 2 | Reopen the design | After a reload, and in a new browser context, everything came back: 4 walls, 3 openings, the roof, the name, room, dimensions and undo history. But Design reopens on "Source annotations", and after the material-register sync it asks to calibrate a "source" (L3). |
| (i) Undo, redo, delete a wall by mistake | 1 key to delete, 1 key to undo | 1 | Recoverable | **Yes.** The Delete key removed Wall 1 together with its two windows, both of its dimensions and the room, without asking. Ctrl+Z restored all of it, and Ctrl+Shift+Z redid the delete. After a reload the delete was still there and Undo still restored it. |

Hand checks (all match):
- **Room with 260 mm walls:** 5.74 x 3.74 = 21.47 m2, perimeter 18.96 m.
- **Room with 140 mm walls:** 5.86 x 3.86 = 22.62 m2, perimeter 19.44 m.
- **Wall 1 brickwork:** 6.12 x 2.7 - 2 x 1.8 x 1.2 = 12.204 m2.
- **Wall 3 brickwork:** 6.12 x 2.7 - 0.9 x 2.1 = 14.634 m2.
- **Roof:** (6.9 x 4.9) / cos 22.5 = 36.596 m2.
- **Sheet scale bar:** 5 m measured 99.4 mm on the A3 page (100 mm expected at 1:50).

### Ranked confusions (desktop first time; the tablet replay showed the same points)

**Blocked:** none. Every task could be finished.

**Lost (found only by trying everything):**
- **L1. Esc leaves the Wall tool on, so clicking a wall to select it draws a new wall (behaviour and wording).**
  - After the four walls I pressed Esc and clicked each wall to set its thickness. Each click instead started or ended a new wall: three diagonal walls appeared ("7 walls", "3 closed rooms"), and my thickness edits went onto them.
  - Getting back took 9 Undo clicks. Undo does not say what it will undo, and every undo adds a revision ("revision 17, 18, ...").
  - The only sign of the active tool is the highlighted toolbar button and "Wall" in the status bar.
  - Capture: screens/w41-lost-click-to-select-draws-walls-desktop.png.
- **L2. A dimension cannot be selected again (missing feature and behaviour).**
  - The Dimension tool makes a wall-length dimension on every click on a wall. My CAD habit of clicking start, end and offset made two "6000" dimensions.
  - Each lands inside the room (offset 650 mm) until its offset is changed to -650 while it is still selected.
  - Once deselected, a dimension cannot be selected again: five clicks on its line and text did nothing, and dimensions are not in "Design objects". The inspector says "Select a wall, opening, roof or room to edit its dimensions."
  - The stray inside "6000" stays on the exported sheet (walk-41/A-101-with-dimensions.pdf).
  - Capture: screens/w41-lost-dimension-cannot-be-selected-desktop.png.
- **L3. The next day the design looks like an uncalibrated plan (wording and behaviour).**
  - "Sync to project material register" ("Add 15, update 0, retire 0 rows to zero. A source PDF snapshot will be saved.") saved the design as a source drawing, "Authored design revision 42.pdf", which shows as Project sheets 3.
  - After a reload, Design reopens on "Source annotations" with:
    - "Use the scale printed on this PDF ... Scale text found on this sheet: 1:50";
    - "Calibrate this source before drawing";
    - "Sketching paused - drawing lineage needs attention: Lock a calibration tied to the active source drawing and sheet."
  - The design itself is one click away, under Architectural workspace. In the clean replays, with no sync, Design also reopens on "Source annotations".
  - Capture: screens/w41-lost-next-day-design-turned-into-source-plan-desktop.png.
- **L4. Visualise cannot show the design (missing feature).**
  - Visualise > 3D viewer opens on "New project / Authored design revision 42.pdf, Sheet 1 of 3".
  - It says "No automatic 3D plan model is available yet ... A 1:50 scale was read, but no walls were found ... or draw the building in Design > Architectural workspace, which shows it in 3D." The browser console shows a 422 from the server.
  - The only 3D of the design is the live view inside the Architectural workspace.
  - Capture: screens/w41-lost-visualise-cannot-show-the-design-desktop.png.

**Slowed (found, but late or after doubt):**
- **S1. The way in is about plans (wording and navigation).**
  - The first screen offers "Open a drawing" only; nothing mentions drawing from scratch.
  - Design opens on "Source annotations", with "Calibrate this source before drawing" and "Plan preview unavailable. Import a PDF, DXF or SVG plan".
  - It reopens there the next day too.
  - Capture: screens/w41-slowed-design-opens-on-source-annotations-desktop.png.
- **S2. Exact lengths only through the "Exact entry" field (wording).**
  - Clicks don't snap to round figures, and there is no grid, ruler or scale on the plan.
  - Typing a number while drawing does nothing until the field is clicked.
  - The help sits at the far right of the tool row: "Pick the next point or type an entry, then Enter. Esc finishes". The field's tooltip explains "4500 follows the aim; 4500<30 ...; @4000,0 ...".
- **S3. No wall thickness setting (missing feature).**
  - Walls start as a 260 mm brick-veneer assembly (Brickwork 110, Cavity 50, Stud assembly 90, Plasterboard 10). The inspector shows "260 mm assembly" and "Wall layers & supplier rates".
  - A thickness is set by changing layer thicknesses, one wall at a time. There is no default for new walls and no way to change all walls at once.
- **S4. No list of wall lengths, and the quantities page leads with volume and weight (missing feature and wording).**
  - Each wall's length shows only in the inspector when that wall is selected (6000, 4000).
  - Materials & cost opens on "Known material volume 1.517 m3", "Known weight 0.0 kg" and "Priced subtotal 0.00". The useful table of areas is below the fold.
  - The quantities CSV has long floating-point numbers ("0.24408000000000002", "11.799000000000001").
  - The alteration CSV lists ids and statuses, not lengths.
  - Capture: screens/w41-slowed-quantities-lead-with-volume-and-zero-weight-desktop.png.
- **S5. The sheet is a start, not a client drawing (missing features).**
  - Checked in walk-41/A-101.pdf, A-101-with-dimensions.pdf and A-101-named.pdf. It has:
    - the plan, with hatched walls, the door swing, window tags, room area and perimeter;
    - section marker A-A;
    - "PLAN / Ground / 1:50", a scale bar "0 ... 5 m / 1:50" and a north arrow (a line with "N");
    - a title block with the design name, address, "DESIGN REVIEW / not for construction", "A-101 | REV A | A3" and "Model revision N | print at 100%".
  - It is missing:
    - dimensions, unless drawn by hand;
    - any note that the hand dimensions run between wall centrelines (6000), not outside faces (6140);
    - a date, a designer or company, and a client;
    - an elevation or section, although the A-A marker is drawn and points to nothing;
    - the roof outline, the door and window schedule, and a 3D view.
  - The DXF (walk-41/architect-design.dxf, mm) puts everything on one layer, "LEVEL_Ground" (216 lines, 28 polylines, 1 arc, 8 texts). It has no dimension entities and writes "m2" with a non-ASCII superscript.
- **S6. Three names for one job (wording).**
  - The header says "Untitled project".
  - The design and the title block use "Design name" from Design settings ("Untitled architectural design" until changed).
  - Visualise shows "New project".
- **S7. Tablet: the 3D view sits under the plan and under overlays (layout).**
  - At 834x1112 the plan (583 x 360) and the 3D view (583 x 319) are stacked. The 3D view starts 951 px down the page.
  - The Orbit/Fly/Walk-through/PNG buttons, the keyboard hint and the "Lifecycle by element" legend cover about a third of it.
  - Captures: screens/w41-workspace-stacked-tablet.png and w41-3d-under-overlays-tablet.png.

### Wording or missing feature

| Item | Kind | Point |
|---|---|---|
| Offer "Draw a new building" on the first screen; open Design on the Architectural workspace when there is no source plan | wording and navigation | S1, L3 |
| Return to Select after Esc, or make the active tool unmistakable; label what Undo will undo | behaviour and wording | L1 |
| Select, move and delete a dimension; put a new dimension outside the wall; say whether it measures centrelines or faces | missing feature and behaviour | L2, S5 |
| Do not turn the authored design into a source plan that asks to be calibrated | behaviour | L3 |
| Visualise and Renders show the authored design | missing feature | L4 |
| Help for Exact entry where the pointer is; a grid or snap to round figures | wording, small feature | S2 |
| A wall thickness (or type) setting, with a default for new walls and a change for all walls | missing feature | S3 |
| A list of walls with lengths; areas first; rounded CSV numbers | missing feature and wording | S4 |
| Automatic overall dimensions; date, designer and client in the title block; elevations or a section for the A-A marker; the 3D view and the schedules on a sheet; DXF layers and dimensions | missing feature | S5 |
| One project name | wording | S6 |
| The 3D view clear of overlays on tablet | layout | S7 |

Words I had to guess:
- **Drawing tools:** Source annotations, Manual layer, Commit trace, Architectural workspace, Exact entry, Tracking, Ortho 90 / Polar, Object snaps, Precision modify (offset / trim / extend / mirror / fillet).
- **Model and inspector:** Alteration schedule, Lifecycle by element (Unassigned / Existing / Demolished / New / Repaired), Before / proposed preview, Parametric inspector, "stable ID", "assembly", Wall layers & supplier rates, Layer calculation (Continuous material / Assembly contents unresolved / Cavity), FFL, "CL 2.700 m".
- **Roof:** Roof bearing above level, Eave overhang, Fascia & gutters / authored profiles, "authored" design.
- **Quantities and sync:** Sync to project material register, "retire ... rows to zero", Order m2, Known weight.
- **Export and sheets:** Exchange coverage, IFC, Load demonstration, AI layout, Cross-sheet references, Issue a drawing set.

Messages that did not tell me what to do:
- "Calibrate this source before drawing. Sketch points use the original page coordinates and its locked scale." (a designer has no source).
- "Plan preview unavailable. Import a PDF, DXF or SVG plan to view its source here."
- "Sketching paused - drawing lineage needs attention. Lock a calibration tied to the active source drawing and sheet."
- "Use the scale printed on this PDF ... Scale text found on this sheet: 1:50" (about the app's own snapshot of the design).
- "Select a wall, opening, roof or room to edit its dimensions." (dimension lines themselves cannot be selected).
- "No automatic 3D plan model is available yet ... no walls were found" (in Visualise, for a design that has walls).
- "Sync authored design quantities? Add 15, update 0, retire 0 rows to zero. A source PDF snapshot will be saved."
- Status text inside the closed "Before / proposed preview", with internal ids: "Volume comparison unavailable job-0aebbc0f-...: Review a referenced geometry basis ... Unassigned lifecycle prevents a complete before/proposed model." I did not open that section, so I did not see it on screen.

Top-level controls on screen, desktop first-time run:

| Point in the journey | Controls |
|---|---|
| First screen | 21 |
| Design (Source annotations) | 30 |
| Architectural workspace | 58 |
| Wall tool, plan in view | 33 |
| Four walls drawn | 32 |
| Wall layers open | 33 to 38 |
| Door, windows | 39 |
| Roof tool | 60 |
| Roof finished | 35 |
| Materials & cost | 34 |
| Door & window schedule | 33 |
| Drawing sheets | 39 |
| Review design change dialog | 3 |
| After reload (Source annotations) | 36 |
| Architectural workspace after reload | 58 |
| Visualise | 31 |

Route replay at both sizes:

| Step | Desktop | Tablet |
|---|---|---|
| First screen | 21 | 26 |
| Design | 30 | 34 |
| Architectural workspace | 58 | 57 |
| Four walls | 59 | 50 |
| Door | 35 | 50 |
| Two windows | 36 | 50 |
| Gable roof | 37 | 51 |
| Orbit | 37 | 50 |
| Schedules | 33 | 37 |
| Quantities | 34 | 34 |
| Sheet PDF | 39 | 44 |
| Reload, then workspace | 58 | 57 |

Tablet (replay, knowing the way): the same 12 steps worked in a fresh profile, with the same room (21.47 m2 with the default walls), schedules, 15 quantity rows and a one-page A3 sheet. There is no page overflow, and the 3D view orbits. No new blocked or lost point. Only the replays ran without browser errors; the desktop journey's Visualise step logged the server 422.

What I could not verify or did not try:
- Visualise before the material-register sync.
- Slab, Room tag, Section, Grid, AI layout and Load demonstration.
- The IFC export, and the DXF or PDF opened in other programs or printed on paper.
- Reviewing the 15 synced rows in Takeoff or Estimate.
- Wall thickness on tablet.
- A screen reader.
- Jev review is pending; no approval is claimed.

Evidence:
- walk-41/journey-desktop.json (45 actions), replay-desktop.json and replay-tablet.json
- walk-41/A-101.pdf, A-101-with-dimensions.pdf and A-101-named.pdf
- walk-41/architect-design.dxf
- walk-41/design-materials.csv and alteration-schedule-job-0aebbc0f-89b9-4a52-96db-44065e23311d-r53.csv
- walk-41/design-3d-Untitled-architectural-design-3d-view.png
- the scripts: walk-41/driver.mjs, act.mjs and replay.mjs

Captures (opened):
- screens/w41-slowed-design-opens-on-source-annotations-desktop.png
- w41-lost-click-to-select-draws-walls-desktop.png
- w41-door-and-windows-desktop.png
- w41-roof-and-3d-desktop.png
- w41-slowed-quantities-lead-with-volume-and-zero-weight-desktop.png
- w41-lost-dimension-cannot-be-selected-desktop.png
- w41-lost-next-day-design-turned-into-source-plan-desktop.png
- w41-lost-visualise-cannot-show-the-design-desktop.png
- w41-workspace-stacked-tablet.png
- w41-3d-under-overlays-tablet.png

## Walk 42: a fencer quoting a 38 m pool fence from a sketch (integration 7ac84f09, which contains 21b55e02; headless Playwright only; own clone and dev server on port 8121, stopped afterwards; evidence only)

The person: a fencer (the audience the app was first built for) quoting a customer for a 1.2 m aluminium pool fence along a rectangular back yard. They hold only a sketch.

The sketch is walk-42/fixture/Synthetic-Backyard-Fence-Sketch.pdf, made by walk-42/fixture/make-sketch.mjs. It shows:
- a 14 x 12 m yard drawn at 1:100 on A4;
- the fence on three sides, 12 + 14 + 12 = 38 m, with the house on the fourth;
- two 1.0 m gates (gate 1 self-closing) and an existing corner post at the back-left corner;
- posts at 2.4 m maximum spacing.

Everything is synthetic.

How it was walked:
- **Desktop 1280x800, first time.** walk-42/driver.mjs, choosing each action from the screen. Record: walk-42/journey-desktop.json, 55 actions.
  - My first sketch was drawn 0.5% small, and the app measured exactly what was drawn (37.82 m, which is 38 x 0.995). I fixed the sketch and repeated the route in a fresh profile from action #010. That error was mine, not the app's.
  - Actions #009, #017 and #021 failed because of my harness, as their notes say.
- **The route replayed at both sizes** in fresh profiles (walk-42/replay.mjs; replay-desktop.json and replay-tablet.json): open the sketch, scale, trace, Fencing settings, two gates, two items, two typed rates, the quote, a reload and the 3 m change.

### Do the counts follow round-up and the spacing rule?

**There are no counts to check.** On this path the app produces no post, rail, pailing, panel, gate-kit, concrete or fixing quantities at all. That holds even with:
- the run set to Takeoff type "Fencing", Pool barrier, 1.2 m high and "Bay width (m) 2.4";
- both gates fully described;
- the run and gates approved in Checks (0 blockers, READY).

"Project material takeoff" stays at "Material lines 0". Estimate's "BOM readiness" stays at "Ruleset: Not run / Quantity state: Not built", with no button to run or build it.

So the round-up rule cannot be confirmed or broken here; a fencer would still count every post by hand. The 2.4 m bay width is stored on the run, but no screen I found uses it.

My hand count for this job (the owner's rule, round up, spacings are maximums):

| Part | 38 m job | 41 m job |
|---|---|---|
| Posts, one continuous run: ceil(L / 2.4) + 1 | ceil(15.83) + 1 = **17** | ceil(17.08) + 1 = **19** |
| Posts, side by side (12 m, 14 m, 12 m) | 6 + 7 + 6 = 19, less 2 shared corners = **17** | depends where the 3 m goes |
| New posts, with the existing corner post reused | **16** | **18** |
| Bays at 2.4 m maximum | 5 + 6 + 5 = **16** | 18 as one run |
| Gate posts, hinge and latch for two 1.0 m gates | not in the 17 above; up to 4 more, depending on where the gates fall | same |

What the app does give:
- the measured length (38.00 m);
- the gate deduction (2 x 1.0 m = -2.00 m, so a net run of 36.00 m);
- a hand-made item list (Pool fence 36.00 m, Pool gates 2 ea).

| Goal | Clicks and typed fields (desktop, first time) | Screens read | Expected | What happened |
|---|---|---|---|---|
| (a) Find the fencing job | 4 clicks (Open drawing, Measure it, Apply printed scale twice), then 1 choice after tracing | 4 | "Fencing" or "New fence quote" on the first screen | Nothing on the first screen mentions fencing. Commands "fence", "fencing" and "pool" find nothing; "gate" gives "Takeoff: Measure". Fencing appears only after tracing a run: its "Takeoff type" starts at "General construction" ("General takeoffs do not generate fencing materials"). The new card "Your drawing is in. What next?" and a scale field filled from "1:100" on the sketch both helped. |
| (b) Run, spacing, gates | Run: 6 clicks. Settings: 6 choices and 3 typed fields. Gates: 1 click each plus 9 fields each | 4 | Trace, type spacing, place gates | The run measured **38.00 m**. Pool barrier has no defaults; product, height and bay width are typed. Each click with the Gate tool makes one whole gate: my two-click guess made two gates on the back fence (S1). There is no "self-closing" choice; I wrote it into Latch and Gate notes. A gate cannot be selected again once deselected (L2). |
| (c) Materials list | 9 screens tried, 3 approvals | 9 | Posts, rails, pailings, gates, concrete, fixings | **Blocked (B1).** |
| (d) Price | 6 clicks, 12 typed fields and 7 choices (two items and their 3 assignments, then two typed rates) | 3 | A fencing price list, or per-metre and per-gate rates | No fencing price list is built in (Library 0). Typed rates work: 36 m x 165.00 = AUD 5940.00 and 2 ea x 590.00 = AUD 1180.00, subtotal AUD 7120.00 tax excluded (10%). The item quantities (36.00 m, 2 ea) are **not offered** to the rate form; I retyped them. |
| (e) Customer quote | 3 clicks, 5 fields | 1 | A quote to send | One page: two lines, "Subtotal (plus tax 10%) AUD 7120.00 / Tax AUD 712.00 / Total AUD 7832.00", correct by hand. It still shows "Prepared: 2026-10-25" (the UTC day) under rates effective 2026-10-26, "Typed by you" with hashes, and "Quantities come from drawing takeoff". |
| (f) Come back the next day | 0 | 1 | Reopen where I was | **It reopened on Estimate, where I left it**, with the priced lines, run, gates, items and run settings all back. |
| (g) Change to 41 m | 4 clicks and a drag | 2 | Type 41, see everything update | There is no length or vertex field; I dragged the end vertex 3 m and got **40.99 m** gross. The items updated at once (fence 38.99 m), but **the priced line and quote stay at 36 m and AUD 5940.00 with no warning** (L1). |

### Ranked findings

**Blocked:**
- **B1. No fencing materials are generated (missing feature).** This is the point that affects real quotes.
  - Where I looked:
    - Takeoff > Quantities & components, which opens on "Components & source trials" (bolts) with "Open bolt-count trial";
    - Project material takeoff ("Material lines 0", and the unrelated public "Thornton Fire Station 8 - 1,260 pages");
    - the whole Measure page;
    - Visualise, which looks for building walls;
    - Estimate ("BOM readiness: Ruleset Not run, Quantity state Not built");
    - Commands ("BOM", "ruleset", "post", "build" find nothing; "material" gives Quantities & components);
    - Checks, where I cleared all 5 blockers.
  - Nothing produced a single post, rail, pailing, panel, concrete bag or fixing.
  - The only quantity tool is the general "Takeoff items" (name, Length/Area/Count, waste %, stock length).
  - Captures: screens/w42-blocked-no-fence-materials-desktop.png, w42-lost-bom-not-built-no-way-to-build-desktop.png, w42-lost-quantities-opens-on-bolt-components-desktop.png, w42-lost-material-takeoff-empty-desktop.png and w42-checks-blockers-approve-to-build-desktop.png.

**Lost (found only by trying everything):**
- **L1. A changed length does not reach the price or the quote (missing feature).**
  - After the run grew to 40.99 m (net 38.99 m), the fence item updated, but the priced line still reads "36 m x 165.00 = AUD 5940.00". Nothing says the measurement changed. The typed rate keeps its own typed quantity.
  - The quote would go out at 36 m.
  - Captures: screens/w42-length-by-drag-40-99-desktop.png and w42-lost-price-stays-36-m-after-length-change-desktop.png.
- **L2. A gate cannot be selected again (missing feature and behaviour).**
  - Once a gate is deselected:
    - clicking its dot on the plan selects the run;
    - its row in the measurement list is not clickable;
    - Cancel then a click does the same.
  - The only ways back are the Checks issue links ("Gate 02 needs hardware, post size") or removing and re-placing the gate.
  - Removing uses a browser confirm ("Remove Gate 02 from sheet 1? Its measurement and any linked gate or review decision go with it.").
  - The re-placed gate was named **"Gate 02" again, next to the existing "Gate 02"**. Checks then lists two "Gate 02" entries.
  - Captures: screens/w42-lost-gate-cannot-be-reselected-desktop.png and w42-checks-blockers-approve-to-build-desktop.png.
- **L3. Fencing is hidden (wording and placement).**
  - It is not on the first screen, in the guide or in Commands.
  - It appears only as a "Takeoff type" choice on a run after the run is traced, and that choice starts at "General construction".

**Slowed (found, but late or after doubt):**
- **S1. One click makes a gate (wording).** The Gate tool gives no hint. I expected to click both ends of the opening, as for a run, and made two gates on the same side.
  - Each gate deducts its clear width (default 1 m) from the run, which is right: 38.00 - 2.00 = 36.00 m.
  - Capture: screens/w42-slowed-each-gate-click-is-a-gate-desktop.png.
- **S2. Gate details are not a fencer's (missing feature and wording).**
  - There is no "self-closing" choice for a pool gate; Hardware, Latch, Gate post size and Finish are free text.
  - Checks blocks until "hardware, post size" are filled.
  - The gate fields have no linked labels, so a screen reader would not name them.
- **S3. Nothing marks the existing corner post (missing feature).** "Post overrides" per corner takes size, length, embedment and notes, but has no "existing, do not supply". "Corner treatments" offers Standard, Boxed, Mitred, End and Custom.
- **S4. Approval before quantities (wording).**
  - Checks says "Canonical readiness, 5 blockers, BLOCKED" and needs a Reviewer name and an Approve per run and gate.
  - Approving changed nothing downstream (B1).
  - Every field edit makes a new revision (the run reached revision 18), so the approved revision goes stale with the next edit.
- **S5. No exact length (missing feature).** There is no length or vertex field; 1 screen pixel is about 5 cm at 1:100, so I could reach 40.99 m but not 41.00 m.
- **S6. No fencing price list (missing feature).** Library is 0, and Settings > Price sheets is the separate empty "Reference price sheet" (see walk 40). Typed rates fill the gap, but the item quantities are retyped.

Words I had to guess:
- **Takeoff:** Takeoff type, General construction, Assembly / system, Profile / product, Bay width (does it mean post spacing?), Ground, Sleepers, Existing structure / element removal, Retaining, Corner treatments, Post overrides, embedment.
- **Gates:** Gate deduction, Associated run, Ground clearance.
- **Review and records:** Merge runs, Quantity origins, Model-linked, Link a model part, Drawing lineage, Canonical readiness, Entity decisions, Reviewer.
- **Quantities:** BOM readiness, Ruleset, Quantity state, Commercial boundary, Components & source trials.
- **Tool names with shortcut letters:** "Run L", "Gate C", "Marker K".

Messages that did not tell me what to do:
- "General takeoffs do not generate fencing materials." (Fencing ones generated none either.)
- "BOM readiness: Ruleset Not run, Quantity state Not built." (No way to run or build.)
- "Gate 02 needs hardware, post size." (Shown twice for two gates with the same name.)
- "No command matches "fence". Try a tab name such as Takeoff, Estimate or Checks."
- "Drawing lineage needs attention: Lock a calibration tied to the active source drawing and sheet." (Shown before the scale was set.)
- Visualise: "A 1:100 scale was read, but no walls were found ... measure with Run (that prices the work but makes no 3D model)".

### Wording or missing feature

| Item | Kind | Point |
|---|---|---|
| A fence materials list from run length, bay width, height, gates and corners: posts by ceil(L / spacing) + 1 per run, rails, pailings or panels, gate kits and gate posts, concrete, fixings, existing posts excluded | missing feature | B1, S3 |
| A typed rate or priced line linked to its takeoff item, updated or flagged when the measurement changes | missing feature | L1 |
| Select a gate again; unique gate names; an in-app confirm | missing feature and behaviour | L2 |
| Fencing on the first screen, in the guide and in Commands; Fencing as the default takeoff type for a fencing job | wording and placement | L3 |
| Gate tool hint ("click the fence where the gate goes") | wording | S1 |
| Pool gate choices (self-closing, self-latching); labelled gate fields | missing feature and wording | S2 |
| Approval that leads somewhere, or no approval needed before quantities | wording and behaviour | S4 |
| Type a run or side length | missing feature | S5 |
| A built-in or importable fencing price list | missing feature | S6 |

Top-level controls on screen, desktop first-time run:

| Point in the journey | Controls |
|---|---|
| First screen | 21 |
| Sketch open ("What next?") | 30 |
| Measure | 34 |
| Scale applied | 46 |
| Run traced | 57 |
| Fencing settings | 57 |
| Gate placed | 55 |
| Quantities & components | 35 |
| Project material takeoff | 29 |
| Visualise | 31 |
| Estimate | 32 |
| Checks (blocked) | 39 |
| Checks (approved) | 34 |
| Takeoff items | 42 |
| Priced worksheet | 32 |
| Quote section | 32 |
| After reload | 35 |
| Vertex dragged | 52 |

Route replay at both sizes:

| Step | Desktop | Tablet |
|---|---|---|
| First screen | 21 | 26 |
| Sketch open | 30 | 26 |
| Measure it, scale | 46 | 25 |
| Run traced | 57 | 44 |
| Fencing settings | 59 | 36 |
| Two gates | 55 | 45 |
| Takeoff items | 47 | 39 |
| Typed rates | 30 | 27 |
| Draft quote | 32 | 24 |
| After reload | 35 | 32 |
| 3 m longer | 34 | 33 |

Tablet (replay, knowing the way): every step worked, with the same numbers (38.00 m traced, 36.00 m net, AUD 7120.00 and 7832.00, 40.99 m after the drag, the priced line still at 36 m) and no page overflow. No new blocked or lost point.

The replays logged no browser errors. Visualise logged a server 422 in the desktop journey, as in walk 41.

What I could not verify or did not try:
- A timber paling or Colorbond run, and whether those systems generate materials.
- Corner treatments' effect.
- The Live assistant.
- Issuing the quote, the handover ZIP and the email buttons.
- Splitting the run per side.
- A screen reader.
- The legacy fencing engine pack (not reachable from this screen).
- Jev review is pending; no approval is claimed.

Evidence:
- walk-42/journey-desktop.json, replay-desktop.json and replay-tablet.json
- walk-42/draft-quote-38m.pdf and draft-quote-38m-tablet.pdf
- walk-42/fixture/Synthetic-Backyard-Fence-Sketch.pdf and make-sketch.mjs
- the scripts: walk-42/replay.mjs, driver.mjs and act.mjs

Captures (opened):
- screens/w42-blocked-no-fence-materials-desktop.png
- w42-lost-bom-not-built-no-way-to-build-desktop.png
- w42-lost-quantities-opens-on-bolt-components-desktop.png
- w42-lost-material-takeoff-empty-desktop.png
- w42-checks-blockers-approve-to-build-desktop.png
- w42-lost-gate-cannot-be-reselected-desktop.png
- w42-slowed-each-gate-click-is-a-gate-desktop.png
- w42-length-by-drag-40-99-desktop.png
- w42-lost-price-stays-36-m-after-length-change-desktop.png
- w42-next-day-reopens-on-estimate-desktop.png
- w42-run-specification-tablet.png
- w42-run-and-gates-tablet.png

## Walk 43: the typed-rate second pass, independent re-check (integration 244ad7fe; headless Playwright only; own clone and dev server on port 8121, stopped afterwards; evidence only)

This re-runs my walk-40 break list, plus the chief's list, against the second pass described in proof/growth/2026-10-26-typed-rate-2/steps/TYPED-RATE-2.md. Plan: Synthetic-Printed-Scale-Plan.pdf only; every rate and name is synthetic.

How it was walked:
- **Desktop first look.** walk-43/driver.mjs (walk-43/journey-desktop.json, 12 actions): open the plan, Estimate, two lines, a draft PDF, review, issue, the issued PDF, and 50 revisions plus a 51st.
- **Six parts at both sizes, each in a fresh browser context** (walk-43/break2.mjs; walk-43/break2-desktop.json and break2-tablet.json):
  - A: refusals and limits;
  - B: books, case and spaces, a changed rate, 50 revisions;
  - C: Enter, a double-click, a half-typed line across a reload and a second tab;
  - D: a 300-character word in the worksheet, the issued summary and both PDFs;
  - E: a quote of only "Not sure" lines, and a mixed quote, each as a draft and as issued;
  - F: a 30-line quote as a draft and as issued.
- **Desktop and tablet gave identical results** on every check below.
- **The quote PDFs were read as text with positions** (pdfjs), and the key ones were also opened.

### The nine checks

| # | Check | Desktop | Tablet | What I saw |
|---|---|---|---|---|
| 1 | Estimate opens on the Priced worksheet with no price book | PASS | PASS | "Priced worksheet (0)" is the selected tab on the first visit, with the form open. The guide now says "type your own rate for a line (no price sheet needed), or import a supplier price sheet". |
| 2 | Zero and over-long entries refused with a sentence, not cut | PASS | PASS | Quantity 0 and 0.000: "The quantity is 0, which would price nothing. Type how much there is, for example 22.13." Rate 0: "The rate is 0, which would price this line at nothing ...". 301 characters: "The description is 301 characters; the most is 300. Shorten it." 41: "The unit is 41 characters; the most is 40. Shorten it." The fields keep all 301 and 41 characters; nothing is cut. |
| 3 | Unit and tax stay; what, quantity and rate clear | PASS | PASS | After a line, the fields read "", "", "m", "", "No, tax is extra", "10". The next line keeps its own unit and tax ("item", "Not sure"). |
| 4 | A half-typed line survives a reload and a second tab | PASS | PASS | "Half typed", 7, "m" came back after a reload. In a second tab, after the tab-lock card and Take Over Session, the same half-typed line was there. |
| 5 | Another unit is another book; case and spaces reuse the rate | PASS | PASS | "Walls" per m and "Walls" per m2 are two books, "Typed rate: Walls (m)" and "Typed rate: Walls (m2)", and no line is marked "Newer pricing". "walls", "  walls  " and "WALLS / M" each added a line to the same rate (books +0). A real rate change (85 to 90 per m) marks the 4 older m lines "Newer pricing is available", which is right. |
| 6 | A 300-character word does not widen the worksheet; it wraps on the issued summary and the PDF | **PARTLY** | **PARTLY** | The line card wraps inside its column, the issued summary cells do not overflow, and both PDFs break the word inside the page (right edge 546 of 595 pt). **But the worksheet column still scrolls to 3297 px** (596 visible on desktop, 810 on tablet). The section that grows is "Tender alternates and scenarios" (3260 px): its "Choose a rate" list and "Omit base lines" carry the long description, so that section's text and fields are cut at the right (S1). |
| 7 | Quote PDFs: no bare Total, groups labelled, quantity sentence, local day, nothing for the estimator, record details last; a "Not sure"-only quote ends "Total (tax basis not stated)" | **PASS for mixed; FAIL for the issued "Not sure"-only quote** | same | See below. |
| 8 | After "Mark quote as issued" the issued quote is in view | PASS | PASS | "Issued Q-20261026" at y 331 of 800 (desktop) and 331 of 1112 (tablet), every time (4 issues per size). |
| 9 | Wording: "tax not stated", "1 line", no "source line 2" | PASS | PASS | No "tax unspecified", "1 lines", "source line" or "Typed by you" anywhere on the worksheet. The supplier now reads "Entered by the estimator". |

**Check 7 in detail.** All the quote PDFs are in walk-43/:

| Quote | Totals as printed | Verdict |
|---|---|---|
| Draft, mixed: extra 10% (22.13 m at 85), not sure (1 item at 250), included 10% (2 sets at 44) | "Totals by tax treatment. These groups are not added together because the lines are taxed differently." / "Subtotal (plus tax 10%) AUD 1881.05 / Tax AUD 188.11 / Total with tax (these lines) AUD 2069.16" / "Subtotal (tax basis not stated) AUD 250.00" / "Subtotal (tax included (10%)) AUD 88.00" | PASS. Hand: 22.13 x 85 = 1881.05, +10% = 2069.16; 2 x 44 = 88.00. |
| Issued, mixed | "Total AUD (plus tax 10%) AUD 2069.16", "Total AUD (tax basis not stated) AUD 250.00", "Total AUD (tax included (10%)) AUD 88.00", under "These groups are not added together" | PASS |
| Draft, "Not sure" lines only (1 item at 250, 2 ea at 380.50) | "Total (tax basis not stated) AUD 1011.00" | PASS. Hand: 250 + 761 = 1011.00. |
| **Issued, "Not sure" lines only** | "Subtotal AUD AUD 1011.00 ... **Total AUD AUD 1011.00**". The totals block says nothing about tax | **FAIL (B1)** |
| Draft and issued, 30 lines, one group (extra 10%) | "Total AUD 6393.75" (draft) and "Total AUD AUD 6393.75" (issued) | PASS for a single taxed group. Hand: 12.5 x (1 + ... + 30) = 5812.50, +10% = 6393.75. The issued label repeats AUD. |

For every quote, at both sizes:
- "Prepared:" and "Issued:" show the local day, 2026-10-26.
- There is no "Typed by you" and no hash before "Record details".
- "Record details (for your files; not needed to read the quote)" is the last block.
- The quantity sentence reads "Quantities were entered by the estimator and require site verification". It still follows the line "All quantities entered by the estimator.", which says the same thing twice.

### The extra tries

- **Limits.**
  - Accepted: a rate of 999999999.99, quantity 1000000000 (as the steps note says), 6 decimals on the rate (3 x 85.123456 = AUD 255.37) and on the quantity (1.123456 x 10 = AUD 11.23), and "$85".
  - Refused: rate 1000000000000 ("The rate is too large."), quantity 1000000001 ("The quantity is too large."), 7 decimals, -85, "1,250" and tax 101%.
  - The refusals for -85 and 7 decimals still say only "must be a plain number such as 85.50", not what was wrong. "Too large" still does not say the limit.
  - Subtotals show no thousands separators ("AUD 2000000626.59").
- **50 revisions.** Rates 1 to 50 for one description made revisions 1 to 50 of one book. The 51st was not added, and the app does say why: "This typed rate has been changed 50 times. Use a differently worded description for the new rate." But **that sentence appears 12,060 px below the Add button**, in the page's status line after all the line cards. Beside the button nothing happens (S2).
- **Enter** in the rate field adds the line. **A double-click on Add** adds one line, not two.
- **A 30-line quote.**
  - The draft runs to 2 pages and the issued quote to 3. The table header "Description Qty Unit Rate Amount" repeats at the top of page 2.
  - No total, subtotal or tax line is left at the top of a page.
  - Each total's label and amount sit on one line, on the same page as the block they close.
- **Long description book name.** A 300-character description's book is named "Typed rate: EEEE...EEE... #cce844 (m)". A shortened name with a code fragment is shown on the card and in the library (S3).

### Ranked findings

**Blocked:**
- **B1. An issued quote of only "Not sure" lines does not say the tax basis (behaviour).**
  - The draft of the same lines ends "Total (tax basis not stated) AUD 1011.00".
  - The issued PDF ends "Total AUD AUD 1011.00". Its block (Subtotal, Escalation, Discount, Contingency, Margin, Total) never mentions tax, so a customer cannot tell whether tax is in or out.
  - Mixed issued quotes do label each total, so this case only.
  - Evidence: walk-43/not-stated-issued-desktop.pdf, with not-stated-draft-desktop.pdf to compare.

**Slowed:**
- **S1. The scenarios section still widens the worksheet (layout).** The fixed card wraps, but "Tender alternates and scenarios" grows to 3260 px with a 300-character word; its text, the Source field and the "Choose a rate" list are cut at the right until the column is scrolled sideways. Capture: screens/w43-slowed-scenarios-section-widened-by-long-word-desktop.png.
- **S2. The 51st-revision refusal is out of sight (wording and placement).** The sentence is right, but it shows 12,060 px from the button, outside the form, while the form still holds the typed values. Capture: screens/w43-lost-51st-revision-refusal-12000-px-away-desktop.png.
- **S3. Customer-facing leftovers (wording):**
  - **Draft PDF:**
    - "entered" under every row;
    - "Typed rate: Walls (m) revision 1" in the basis;
    - "Subtotal (tax included (10%))" (double brackets);
    - the quantity said twice.
  - **Issued PDF:**
    - "Subtotal AUD AUD 1881.05" and "Total AUD AUD 6393.75" (AUD twice);
    - zero rows (Escalation +0.00, Discount 0%, Contingency 0%, Margin 0%) printed for the customer.
  - **On screen:**
    - In the quote review and on the issued quote, the breakdown tables are two identical "Estimate breakdown (AUD)" tables, each ending in a bare "Total AUD". The summary line above them does label the groups correctly. Captures: screens/w43-review-sealed-breakdown-two-totals-desktop.png and w43-issued-quote-in-view-desktop.png.
    - The long-description book name carries "#cce844".
    - The card still says "tax excluded" where the form says "No, tax is extra".
- **S4. A React warning in the console (behaviour).** "Encountered two children with the same key" was logged 6 times per size. It first appeared right after "Mark quote as issued" (desktop driver, actions #007 and #008), and it is consistent with the two breakdown groups sharing one key. No visible effect was seen.

### What I could not reproduce from TYPED-RATE-2.md

- **"The section's column can no longer grow past the section" (S4 of walk 40).** True for the priced-line card, not for the column as a whole: the scenarios section in the same column still grows to 3260 px (S1 above).
- **"The sealed (issued) quote labels each total with its tax treatment."** True when the groups differ; not true for a single "Not sure" group, which prints "Total AUD" with no treatment (B1). A single taxed group also prints "Total AUD" without the treatment; that is less harmful because its subtotal and tax rows say "Tax 10%".
- **"The on-screen summary says the same."** The summary line does. The breakdown tables beneath it show two unlabelled "Total AUD" rows.

Everything else in the note reproduced at both sizes:
- the worksheet opens first;
- zero and over-long entries are refused with their length;
- the unit and tax stay between lines;
- the draft is kept across a reload;
- one book per description and unit, ignoring case and spaces;
- the local day on the reference and on Prepared and Issued;
- nothing meant for the estimator on the customer pages;
- record details last;
- the issued quote in view after issuing;
- the plain words;
- a 300-character word broken inside the PDF column;
- quantity 1,000,000,000 still accepted, as its limits say.

Top-level controls on screen, desktop first look:

| Point | Controls |
|---|---|
| Estimate, first visit | 40 |
| After two lines | 38 |
| Quote section | 40 |
| Review | 34 to 36 |
| Issued | 36 |

What I did not try:
- Issuing with currencies other than AUD.
- The handover ZIP and the email buttons.
- Printing the PDFs on paper.
- A screen reader.
- The tab-lock card's words (walk 40 S5, not in this change).
- Jev review is pending; no approval is claimed.

Evidence:
- walk-43/break2-desktop.json and break2-tablet.json
- walk-43/journey-desktop.json
- the quote PDFs in walk-43/: draft-quote-mixed-tax.pdf, issued-quote-mixed-tax.pdf, mixed-draft/issued, not-stated-draft/issued, thirty-draft/issued and long-word-draft/issued, each -desktop.pdf
- the scripts: walk-43/break2.mjs, driver.mjs and act.mjs

Captures (opened):
- screens/w43-zero-rate-refused-tablet.png
- w43-301-characters-refused-desktop.png
- w43-library-walls-m-and-m2-two-books-desktop.png
- w43-half-typed-line-after-reload-tablet.png
- w43-300-character-word-card-wraps-desktop.png
- w43-slowed-scenarios-section-widened-by-long-word-desktop.png
- w43-lost-51st-revision-refusal-12000-px-away-desktop.png
- w43-review-sealed-breakdown-two-totals-desktop.png
- w43-issued-quote-in-view-desktop.png
## Walk 44: N-01 label fit round 2, independent check (integration 42509239; headless Playwright only; own clone and dev server on port 8121, stopped afterwards; evidence only)

Three harnesses ran at desktop 1280x800 and tablet 834x1112 against the same server:
- **My walk-38 harness, unchanged** (walk-38/labels.mjs; result walk-44/walk38-harness-run.json).
- **Codex's copy of it** (proof/growth/2026-10-26-n01-label-fit-2/walk-38/labels.mjs; result walk-44/codex-harness-run.json). It differs from mine in three ways:
  - it measures against a text area 20 px narrower than the node instead of the node's right edge;
  - it reads the node rectangle by class;
  - it adds checks for the 7.5 kW number, the way number, and 82 lines.
- **An extended copy** (walk-44/labels2.mjs; result walk-44/labels2.json). It reports:
  - both measures;
  - each line's natural width, measured on a clone without textLength, and so how much any line is squeezed, since the round-2 change can clamp text with textLength and lengthAdjust="spacingAndGlyphs";
  - a second data set that adds MMMMMMMM-2 (way 2, 0.7 kW, a 28-character description ending in 2) beside MMMMMMMM-1 on board WWWWWWWWWW.

| Check | Desktop | Tablet | Measured |
|---|---|---|---|
| Every text line inside its node | PASS | PASS | 82 lines (90 with the M pair). **0 past the node edge and 0 outside Codex's text area**; walk 38 had 11 of 82 overrunning. No page, console or HTTP errors. |
| Squeezed to fit | none | none | No line carries textLength in either data set. Middle shortening alone made everything fit, so nothing is compressed. |
| The four walk-35 strings whole | PASS | PASS | "Way 1 on SB-2 - PMP-3", "Way not assigned - SPR-4", "Way 5 on SB-2 - X-9" and "Ways MB-1 2, MB-1 3 - LGT-2". |
| WWWWWWWW-MMMM | PASS | PASS | Shortened in the middle, keeping head and tail: "Source - WWWWW...W-MMMM", "Way 3 - WWWWW...W-MMMM", "Circuit WWWWW...W-MMMM"; the load is whole: "2 kW - WWWWWWWW-MMMM". |
| MMMMMMMM-1 and MMMMMMMM-2 stay different | PASS | PASS | Whole in every node: "Circuit MMMMMMMM-1" and "Circuit MMMMMMMM-2", "0.6 kW - MMMMMMMM-1" and "0.7 kW - MMMMMMMM-2", "Way 1 - ..." and "Way 2 - ...", "Source - ..." and "Source - ...". Their 28-character descriptions are both drawn as "MMMMMMMMMMMMMMMMMM...", so the description line alone cannot tell them apart; the label line above it can. |
| KITCHEN-RANGE-OVEN-MAIN; the load keeps its number | PASS | PASS | The load is "7.5 kW - KITCHEN-R...OVEN-MAIN"; walk 38 drew "7.... - KITCHEN-RANGE-OVEN-MAIN". |
| The wide way keeps its way number | PASS | PASS | "Way 3 - WWWWW...W-MMMM"; walk 38 drew "Way 3 on... - WWWWWWWW-MMMM". No label starts "7...." or "Way no...". |
| Titles hold the full text | PASS | PASS | For example: "Load for circuit KITCHEN-RANGE-OVEN-MAIN: 7.5 kW on MB-1; phase L3; source Imported from pasted CSV 1, line 6." and "Way 3 on SB-2 - WWWWWWWW-MMMM. Phase L2; ...". Every node's title holds its full id. |

**Codex's numbers against mine: they agree.**
- All three harnesses read the same 82 lines, with identical text, at both sizes.
- Drawn widths from my extended copy and Codex's copy differ by 0.00 px on every line.
- Overruns: 0 by my walk-38 measure, 0 by Codex's text-area measure (its verdict "green"), and 0 by the extended copy.
- The only difference is the reported tightest gap: 4.6 px in my walk-38 harness, which measures against the first rect in the node, and 12.6 px in Codex's, which uses rect.node-shape. That is a difference in what is measured, not a fault.
- Codex's steps note says 82 lines and 0 overruns at both sizes, plus no squeezing needed on this data; I reproduced all of it.

Notes on how the labels read now (wording, not overruns):
- **The board name is dropped when a long id needs the room.** Eight labels lose it: "7.5 kW - KITCHEN-R...OVEN-MAIN" (was "on MB-1"), "Way 3 - WWWWW...W-MMMM" (was "on SB-2"), "Way 1 - MMMMMMMM-1", "Way 2 - MMMMMMMM-2", "0.6 kW - MMMMMMMM-1", "0.7 kW - MMMMMMMM-2", "2 kW - WWWWWWWW-MMMM" and "Way 4 - KITCHEN-...VEN-MAIN". Short ids keep it ("Way 4 on SB-2 - 0000000000"). The board is still shown by the branch the node hangs from, and the title has it.
- **One id is shortened four different ways in its four nodes:** "Source - KITCHEN-...EN-MAIN", "Way 4 - KITCHEN-...VEN-MAIN", "Circuit KITCHEN-...EN-MAIN" and "7.5 kW - KITCHEN-R...OVEN-MAIN". Each is right for its node width, but the same circuit looks slightly different along its row.
- **The board name is shortened to "Board WWW...WWW".**

What I could not verify:
- Fonts other than the headless Chromium default.
- Ids in other scripts.
- A data set long enough to trigger the textLength clamp; none of these lines needed it, so the squeeze was not exercised in the browser.
- The exported SVG in another viewer.
- A screen reader.
- Jev review is pending; no approval is claimed.

Captures (opened): screens/w44-labels-pair-left-desktop.png and w44-labels-pair-right-tablet.png.

## Walk 45: the walk 37 benchmark re-run (a fresh owner with only a PDF; integration dff2675b; headless Playwright only; own clone and dev server on port 8121, stopped afterwards; evidence only)

This repeats Walk 37 exactly:
- the same plan, Synthetic-Printed-Scale-Plan.pdf;
- the same five tasks: (a) plan in, (b) 3D, (c) wall quantities and a price, (d) save and come back, (e) something for a client;
- a fresh profile, choosing each action on desktop only from the screen;
- then a tablet replay.

**The pointer-lock guard was on for every browser context**, including the next-day context: requestPointerLock refused before any page script ran (owner's rule of 2026-10-26). Every step checked it (pointerLockGuard true in walk-45/replay-*.json). The walk never entered Fly or Walk.

Records:
- walk-45/journey-desktop.json (17 actions);
- walk-45/replay-desktop.json and replay-tablet.json (11 steps each, fresh profiles);
- the quote PDFs: walk-45/draft-quote.pdf, issued-quote.pdf and issued-quote-tablet.pdf.

### The number: walk 37 against walk 45 (desktop, first time)

| Goal | Walk 37 (090ca0b4) | Walk 45 (dff2675b) |
|---|---|---|
| (a) Plan in | 1 click and the file | 1 click and the file; then "Your drawing is in. What next?" with See it in 3D / Measure it / Price it |
| (b) 3D | 1 click (Visualise, guessed) | 1 click ("See it in 3D" on the card) |
| (c1) One wall's quantity | 10 clicks, 2 clicks on the plan, 1 typed field (scale typed by hand) | **5 clicks and 2 clicks on the plan, 0 typed** (Takeoff, Apply printed scale twice, Run, Finish trace). The scale is filled from the sheet's 1:100. I also re-checked walk 37's two dead ends for L1 (+3 clicks); they are still dead ends. |
| (c2) A price | 13 clicks, 7 typed fields and **a CSV written outside the app** | **2 clicks** (Estimate, Add priced line), **5 typed fields** and 1 tax choice, **no file**. 22.35 m x 85.00 = AUD 1899.75. |
| (d) Save, come back | 0 to save; 2 clicks to name the job | 0 to save ("Saved on this device" in the header); 2 clicks and 1 field to name it from the header. **Reopens where I left it** (Estimate), with the name, plan, run and priced line. |
| (e) For the client | Draft: 4 clicks and 5 fields; issue: 3 clicks and 3 fields | Draft: **3 clicks and 3 fields** (the reference defaults to Q-20261026, the local day). Issue: 3 clicks and 3 fields. The issued quote is in view after issuing. |
| **In all** | Its table sums to **34 clicks, 2 clicks on the plan, 16 typed fields and a CSV** (the text rounded this to "about 40 clicks and 20 fields") | **17 clicks, 2 clicks on the plan, 12 typed fields and 1 choice; no file** |
| Screens read | 19 | 9 on the shortest route (11 with my re-check of the L1 dead ends) |

The totals check by hand: 22.35 x 85 = 1899.75; tax 189.975 rounds to 189.98; total AUD 2089.73. The tablet traced 22.36 m by hand: 22.36 x 85 = AUD 1900.60.

**Top-level controls on screen** (desktop, same points as walk 37):

| Point | Walk 37 | Walk 45 |
|---|---|---|
| First screen | 21 | 22 |
| Plan open | 22 | 30 (the "What next?" card) |
| 3D | 35 | 35 |
| Takeoff | 34 | 34 |
| Scale set | 46 | 46 to 50 |
| Measuring, run traced | 45 | 57 |
| Estimate | 40 | 40 |
| Priced line | 40 | 43 |
| Project dialog | 6 | 6 |
| After reload | 25 (Drawings) | 43 (Estimate, where I left it) |
| Quote section | 36 | 40 |
| Issued | 34 | 36 |

**Tablet:**

| Point | Walk 37 | Walk 45 |
|---|---|---|
| First screen | 25 | 27 |
| Plan open | 23 | 26 |
| 3D | 35 | 35 |
| Takeoff | 33 | 33 |
| Scale | 25 | 25 |
| Measure | 44 | 44 |
| Priced line | 30 | 32 |
| Quote | 24 | 24 |
| After reload | 23 | 36 |

The tablet 3D view starts 421 px down with 667 px of it on screen (walk 37: 460 and 652). There is no page overflow at either size, and no page or console errors in either replay.

### Each walk 37 finding

| Walk 37 | Now | What I saw |
|---|---|---|
| **B1** No price without a supplier price sheet | **FIXED** | "Price a line with your own rate" is the first thing on Estimate: 2 clicks, 5 fields, no file. |
| **L1** The 3D model knows the 8 walls, but no screen offers them as quantities | **STILL THERE** | The 3D view still reads "8 wall runs" with no lengths. Takeoff > Quantities & components still opens on "Components & source trials" (the bolt-count trial). Project material takeoff shows "Material lines 0" and still lists the public "Thornton Fire Station 8". The only way to a wall length is still to trace it by hand. Capture: screens/w45-still-no-wall-quantities-desktop.png. |
| **L2** The traced quantity does not reach the price | **STILL THERE** | Estimate does not offer Run 01's 22.35 m anywhere; the Quantity field shows "For example: 22.13", and I retyped 22.35. Beside it, "Quantity scope: General runs 1, Approved runs 0, Assembly quantities: Require reviewed rules" is unchanged. (The board shows a price-from-takeoff branch in progress; it is not on dff2675b.) Capture: screens/w45-still-traced-length-not-offered-desktop.png. |
| **L3** The scale is set twice | **PARTLY** | Takeoff still says "Set the scale to start measuring" right after the 3D view said "1:100 verified calibration". But "Apply printed scale" now fills the field from the sheet ("Scale text found on this sheet: 1:100. It is in the field"), so it is 2 clicks and no typing. Capture: screens/w45-still-scale-asked-again-desktop.png. |
| **S1** 3D opens on a failure message | **PARTLY** | The banner is gone; the model is what you see first. A greyed chip "No wall could be framed" remains in the toolbar. A plain note below the model explains it: "8 walls are thicker than the framing rules allow (212 mm against a limit of 200 mm) ... The 3D plan model above is not affected." Captures: screens/w45-3d-opens-with-model-desktop.png and w45-3d-tablet.png. |
| **S2** No next step after the plan opens | **FIXED** | "Your drawing is in. What next?" (See it in 3D / Measure it / Price it); the guide now names 3D and the typed rate. |
| **S3** No visible save; the job stays "New project" | **FIXED** | The header shows the name with a pencil and "Saved on this device"; one click renames it. One leftover: the rename box opened with "New project" while the header said "Untitled project" (two default names). |
| **S4** The quote is hard to reach and odd for a client | **MOSTLY FIXED** | 3 clicks to the draft. "Prepared" and "Issued" are the local day. The Issue ID, the UTC instant, the factor order and the hash are under "Record details (for your files; not needed to read the quote)" at the end. The contradictory quantity sentence is gone. Still on the issued PDF: zero rows ("Escalation AUD +0.00", "Discount 0%", "Contingency 0%", "Margin 0%"), "Subtotal AUD AUD 1899.75" and "Total AUD AUD 2089.73" (the chief reports the fix is on a branch not yet merged), plus "entered" under each row. Evidence: walk-45/issued-quote.pdf. |
| **S5** A long import form and a server message | **PARTLY** | No import form is needed now. The server message is still on Estimate: "Firecrawl: Supplier research provider not configured. Set FIRECRAWL_API_KEY and XRAY_PRICING_RESEARCH_WEB_ENABLED=true on the server ...". Capture: screens/w45-still-server-message-on-estimate-desktop.png. |
| **S6** A wrong sheet description | **FIXED** (wording) | It now reads "This sheet has no stroked vector lines to snap to (its walls may be drawn as filled shapes, or it may be a scan). Snapping uses your own points only.", which fits this plan's filled walls. |
| **S7** Navigation jumps | **FIXED** | The next day reopens where I left it. After "Mark quote as issued", "Issued Q-20261026" is in view (y 331 of 800 on desktop, 331 of 1112 on tablet). |

In short: of walk 37's 11 findings, **5 are fixed** (B1, S2, S3, S6, S7), **1 mostly fixed** (S4), **3 partly** (L3, S1, S5) and **2 still there** (L1, L2). Both of those are about quantities: the model's walls are not offered as quantities, and a traced quantity does not reach the price.

### Ranked confusions now

**Blocked:** none. Every task was finished without a file from outside the app.

**Lost:**
- **L1** (still there): wall quantities from the 3D model are not offered.
- **L2** (still there): the traced length must be retyped into the price.

**Slowed:**
- **L3** (partly): the scale is asked for again, though now in two clicks.
- **S1** (partly): the "No wall could be framed" chip.
- **S4** (mostly fixed): issued-PDF leftovers.
- **S5** (partly): the Firecrawl server message on Estimate.

New:
- **The rename box shows "New project" while the header shows "Untitled project".** Wording.
- **The price status line still gives UTC.** "Saved to this device | library revision 1 | 21:45:39 UTC" (local 07:45). Wording.

Nothing new blocks or loses.

Words I had to guess on this route (about 20; walk 37 had about 25):
- **3D view:** Existing building visualisation, Source-linked components, framed ("No wall could be framed"), Interactive 3D versus 2D source lines, Regenerate from current PDF, Isometric.
- **Takeoff:** Drawing lineage, Review drawing register, Unregistered source, Evidence layers, Calibration and "declared", Snap / Vectors / Manual, "Run L" / "Gate C" (shortcut letters), Gate deduction and Net run, Quantity scope with General runs / Approved runs / "Require reviewed rules".
- **Quote:** "Typed rate: Walls (m) revision 1", "entered" on the quote, Frozen issue record, Approved estimate, Escalation / Contingency / Margin, Content hash and seal, Handover package, MCP.

No longer needed: Tax basis, Source reference, Price book revision, Preliminaries, and the import form's words.

Messages that did not tell me what to do:
- "No wall could be framed" (a greyed chip; nothing to do).
- "Drawing lineage needs attention: Lock a calibration tied to the active source drawing and sheet." (shown before the scale is set).
- "Approved runs 0" / "Require reviewed rules".
- The Firecrawl server message.

What I could not verify or did not try:
- A real person's looking time ("screens read" stands in).
- The Live assistant.
- Checks and the handover ZIP.
- The other plan styles.
- Fly and Walk (deliberately not entered).
- A screen reader.
- Jev review is pending; no approval is claimed.

Captures (opened):
- screens/w45-3d-opens-with-model-desktop.png
- w45-3d-tablet.png
- w45-still-scale-asked-again-desktop.png
- w45-still-no-wall-quantities-desktop.png
- w45-still-traced-length-not-offered-desktop.png
- w45-still-server-message-on-estimate-desktop.png
- w45-issued-quote-section-desktop.png (after the issued PDF download)

## Walk 46: one row per circuit, independent walk (code under test d0730aa37ea3665c6197b65ab6db431755f320d9; headless Playwright; fresh desktop and tablet contexts; evidence only)

### Person and task

I started with a new project that had no plan. The task was to enter one synthetic circuit in the Electrical worksheet, set its way and phase, save it, return after reload, and confirm that the same values appeared in the existing load schedule. I also checked the existing voltage-drop starting-current suggestion using the saved load.

The application code under test was d0730aa37ea3665c6197b65ab6db431755f320d9. The commits on this branch add only walk records and captures; no application source changed.

The pointer-lock guard was verified before the first desktop navigation. The tablet replay used a fresh context and verified the guard before navigation and in all 11 recorded steps. I did not enter Fly or Walk. No application source files changed.

### How I walked

At desktop 1280x800 I chose each step from the visible UI. The main row task took 4 clicks, 5 typed fields, 2 choices, and 0 plan clicks. The driver recorded 36 action results and screenshots, including harness locator recovery. The tablet replay at 834x1112 recorded 11 steps; it used the same 4 clicks, 5 typed fields and 2 choices. No package changes were made during the walk.

I used the visible Estimate tab, expanded Industry worksheets, selected Electrical, then used Add circuit row. The row values were TST-1, MB-1, 1.25 kW, source Synthetic load schedule, way 3 and phase L1. I scrolled horizontally as the table instructed.

### Results

| Goal | Result | Evidence |
| --- | --- | --- |
| Enter one circuit from a blank project | PASS. The empty table says there are no rows and shows Add circuit row. The form accepts the circuit id, board, load and source. | screens/w46-desktop-empty-circuit-table.png; screens/w46-tablet-empty-circuit-table.png |
| Set way and phase, then save | PASS. Way 3 and phase L1 were saved on desktop and tablet. | screens/w46-tablet-saved-way-and-phase.png |
| Return after reload and a new desktop context | PASS. The row persisted after reload and after restoring saved browser storage in a new context. | screens/w46-desktop-row-restored-new-context.png; screens/w46-tablet-row-persisted-after-reload.png |
| Keep the load schedule aligned | PASS. The schedule showed TST-1, MB-1, phase L1, 1.25 kW and Synthetic load schedule. | screens/w46-desktop-load-schedule.png; screens/w46-tablet-load-schedule.png |
| Use the saved load for a voltage-drop starting current | PASS. With 1.25 kW, 230 V and power factor 1, the screen displayed 5.435 A. Clicking Use calculated starting current filled the editable current field with 5.435. | screens/w46-desktop-calculated-starting-current.png |

Hand check: 1.25 kW x 1000 / (230 V x 1) = 5.4347826 A, which rounds to 5.435 A.

### Layout and visible controls

There was no horizontal page overflow at either viewport. The circuit table itself is wider than its visible panel and requires horizontal scrolling to reach the right columns. Its content width was 1120 px; its client width was 496 px on desktop and 726 px on tablet, so the hidden table width was 624 px and 394 px respectively. The table says, "Scroll sideways in this table to see every circuit column." I could reach the way and phase fields at both sizes.

| State | Desktop controls on screen | Tablet controls on screen |
| --- | ---: | ---: |
| Empty circuit table | 33 | 21 |
| Row saved, right columns visible | 35 | 23 |
| Persisted row after reload or new context | 33 | 22 |
| Existing load schedule | 35 | 22 |

These are the helper's visible buttons, tabs, links, selects and summaries; text inputs are not included in the count.

### Ranked findings

**Blocked:** none.

**Lost:** none.

**Slowed:** phase, way and optional voltage-drop columns require horizontal scrolling even at desktop width. The on-screen scroll instruction explains how to reach them, so I completed the task. This is a usability cost, not a dead end.

**Words guessed:** none on this route. The controls and worksheet explanation named the circuit id, board, load source, way and phase.

**Messages that did not tell me what to do:** none in the tested task. When the starting current was unavailable because the power-factor source was missing, the message named that field.

### Harness notes

The desktop harness first found two Estimate buttons, timed out twice on a text-only Industry worksheets locator, matched 11 selects with a generic selector, and timed out on Circuit id before I used the visible summary and exact field labels. One malformed CSS selector in the harness was corrected before any app action. The first tablet script used a static option label that had been altered by ASCII encoding; it did not change app data. The corrected replay selected the Electrical option from the visible choices and completed all 11 steps. The desktop driver and final tablet replay recorded zero console errors and zero uncaught page errors.

### What I could not verify

- Multiple circuits, duplicate ids, or saved drafts with repeated or conflicting legacy rows.
- The optional voltage-drop-run checkbox in the summary row.
- Imports, a source drawing, a real electrical schedule or real-world engineering acceptance.
- Real tablet hardware, phones, screen readers, or Fly and Walk.

The retained browser data is synthetic. The starting-current check confirms only the displayed arithmetic and editable field; it does not select a cable, size protection or certify a design.

Detailed records: walk-46/journey-desktop.json, walk-46/replay-tablet.json, walk-46/replay-tablet.mjs, walk-46/dev-server-process.json, walk-46/driver-process.json, walk-46/server-stop.json and walk-46/captures.json.

Captures (opened):

- screens/w46-desktop-empty-circuit-table.png
- screens/w46-desktop-row-restored-new-context.png
- screens/w46-desktop-load-schedule.png
- screens/w46-desktop-calculated-starting-current.png
- screens/w46-tablet-empty-circuit-table.png
- screens/w46-tablet-saved-way-and-phase.png
- screens/w46-tablet-row-persisted-after-reload.png
- screens/w46-tablet-load-schedule.png

Jev review receipt: walk-46/review/jev-walk46-receipt-r2.json. This is a review of the report content and evidence fit, not product acceptance.

## Walk 47: fed boards and schedule-derived starting current, independent walk (application code under test 726554655a4a8598a95d08d18a9ec6085b550a99; evidence only; headless Playwright at desktop 1280x800 and tablet 834x1112)

At the browser runs, the checked-out branch was at 4302efdfe262ff22eef34f650841a894247aa2f2. The two commits after application code tip 72655465 only update package-install instructions; no application source changed. The run therefore exercises the application tree at 726554655a4a8598a95d08d18a9ec6085b550a99.

### Person and task

I started with a blank project and no drawing. I opened Estimate, expanded Industry worksheets and selected Electrical. Using synthetic entries, I created circuit C1 (MB-1, 3.8 kW, L1, way 1) and circuit RG1 (SB-2, 13.2 kW, 3-phase, way 3). MB-1 was fed from supply; SB-2 was fed from MB-1. I entered the circuit diversity factors and sources, the SB-2 feed factor and submain-drop source, then made a voltage-drop run for RG1.

The worksheet said that it was not tied to a drawing and that the entered values were the ones used. No drawing or customer data was supplied. I used the offered current of 21.17 A, then changed it to a separate synthetic hand-checked value of 10.4 A, entered a 32 m route, 5 mV/A/m cable figure and a 5% limit, and calculated the draft. I also reloaded the project and checked the values in a new desktop context restored from saved browser storage.

The pointer-lock guard was verified before navigation in both headless runs. No Fly or Walk view was entered. No application source or package files changed in this walk.

### How I walked

At each viewport I chose the actions from the visible page. The primary route used 10 clicks, 35 typed fields, 6 choices and 0 plan clicks at each viewport. This count excludes the additional desktop missing-factor check. The desktop driver wrote 72 command records and 71 screenshots; seven locator or helper errors were corrected and the route recovered. The fresh tablet replay completed 28 recorded steps and screenshots without a locator error.

All 71 desktop and 28 tablet captures were inspected in contact sheets. Nine selected captures were also opened at full size, byte-compared with their committed copies, hashed and listed in `walk-47/captures.json`. The tablet replay measured document width 834 px, equal to its viewport; no page overflow was visible in the desktop captures.

The visible-control counts below are the helper's buttons, tabs, links, selects and summaries. Text inputs are not included.

| State | Desktop controls | Tablet controls |
|---|---:|---:|
| Blank project | 22 | 27 |
| Electrical worksheet selected | 34 | 21 |
| Circuit entry visible | 35 | 24 |
| Schedule-derived starting current visible | 33 | 19 |
| Calculated result visible | 32 | 21 |
| Worksheet after reload | 34 | 22 |

### Results

| Goal | Result | Evidence |
|---|---|---|
| Enter circuits and assign them to the board schedule | PASS. C1 and RG1 retained their typed loads, sources, way numbers and circuit phases on MB-1 and SB-2. The separate board-way check did not have a way phase for RG1, as noted below. The one-row-per-circuit table explains that its columns require sideways scrolling. | `screens/w47-tablet-row-way-phase.png`; `screens/w47-tablet-persisted-circuits.png` |
| Follow a board feed from the supply through a parent board | PASS. MB-1 was fed from the stated supply; SB-2 was fed from MB-1. The entered 0.5 feed factor and 1.25 V submain drop retained their synthetic source references. | `screens/w47-desktop-parent-board-rollup.png`; `screens/w47-desktop-subboard-rollup.png`; `screens/w47-tablet-subboard-feed-and-source.png` |
| Use the load schedule to suggest starting current | PASS. For RG1 the worksheet offered 21.17 A as a calculated, not measured, starting value. The current field remained editable and accepted 10.4 A. | `screens/w47-desktop-current-offer.png`; `screens/w47-tablet-current-offer.png` |
| Calculate the stated circuit and upstream voltage drop | PASS. The result showed 1.664 V on the run, 1.25 V on SB-2's upstream submain, 2.914 V total and 0.7285% of 400 V against the entered 5% limit. The page says this is not compliance with a wiring standard. | `screens/w47-desktop-voltage-drop-result.png`; `screens/w47-tablet-full-result.png` |
| Roll the board schedule up without double-counting the fed circuit | PASS. MB-1 showed 17 kW including its child board and 8.5 kW demand. SB-2 showed its 13.2 kW direct load and 10.56 kW demand. The all-boards total counted the scheduled circuits once. | `screens/w47-desktop-parent-board-rollup.png`; `screens/w47-desktop-subboard-rollup.png`; `screens/w47-tablet-full-result.png` |
| Preserve values after reload | PASS. Circuit ids, boards, loads and ways were visible after tablet reload. A new desktop context restored the electrical worksheet, both board feed selections and parent, diversity/source values, voltage-drop values and the edited 10.4 A current. | `screens/w47-tablet-persisted-circuits.png`; `walk-47/desktop-journey.json`; `walk-47/replay-tablet.json` |

Hand checks:

- 13.2 kW x 1000 / (sqrt(3) x 400 V x 0.9) = 21.17 A (rounded).
- 5 mV/A/m x 10.4 A x 32 m / 1000 = 1.664 V.
- 1.664 V + 1.25 V = 2.914 V; 2.914 V / 400 V x 100 = 0.7285%.
- C1 demand is 3.8 kW x 0.5 = 1.9 kW. RG1 demand at SB-2 is 13.2 kW x 0.8 = 10.56 kW. The supplied SB-2 feed factor gives 13.2 kW x 0.5 = 6.6 kW at MB-1, so parent demand is 1.9 + 6.6 = 8.5 kW. Connected load is 3.8 + 13.2 = 17 kW.
- The three-phase RG1 load is split into 4.4 kW per phase; C1 adds 3.8 kW to L1, yielding L1 8.2 kW and L2/L3 4.4 kW.

I cleared C1's diversity factor and source on desktop and recalculated. The parent demand changed to `Unknown`, not zero. Restoring the factor and source returned the demand to 8.5 kW.

### Ranked findings

**Blocked:** none.

**Lost:** none.

**Slowed:** the one-row-per-circuit table needs sideways scrolling to reach its way and phase columns at both viewports. On desktop the voltage-drop result also asks the person to scroll sideways to read every result column; the tablet result fit all columns in the captured view. The board-way result also said phase agreement for RG1 at SB-2 way 3 could not be checked because the way phase was not stated. I found no visible way-phase input in this route, so I make no phase-agreement claim. I could complete the main task; the page had no visible overflow and the tablet run measured 0 px of horizontal overflow.

**Words guessed:** none in the tested route. The worksheet names the fields, says that values must retain their source references, and labels the suggested current as calculated and editable.

**Message with an incomplete next step:** the board-way note named the missing way phase, but did not show where to enter it. The draft result also states that it is not a cable selection, protection design or compliance statement.

### Harness notes

- The first direct Vite entrypoint launch failed with `spawn EFTYPE`; the app server then started successfully through `scripts/with-app-env.mjs`.
- The desktop helper first evaluated `Element` in Node before navigation. It then hit an ambiguous Estimate locator, a text-only Industry worksheets locator, an unassociated Circuit id label, a broad diversity-field locator, an old load-schedule selector and a closed-page getter. Each was corrected using visible UI or the live page state. The final next-day context confirmed the saved inputs. No app data was lost.
- Two `Error: aborted` SSR messages with status 500 were logged during the desktop `Invoke-WebRequest` readiness probes; those requests were deliberately aborted by the probe. The tablet browser run logged two `/api/pricing-research` requests ending `net::ERR_ABORTED`. It logged no HTTP response at or above 400, no console errors and no page errors. Vite also logged `THREE.WebGLShadowMap` deprecation warnings, and the server wrapper logged Node `DEP0190`.
- Both Vite processes and the desktop driver were stopped by verified process identity. Port 8121 was free afterwards. Process records and raw-output relocation are listed below.

### What I could not verify

- More than one level of child boards, a feed cycle, a voltage-drop limit breach, or a missing child-board feed factor.
- A supplied cable table, cable selection, current-carrying capacity, protection design or electrical engineering acceptance.
- Real electrical plans, real customer data, real tablet hardware, a screen reader, or Fly and Walk.

The synthetic inputs only reproduce arithmetic from supplied values. They do not establish a standard or design compliance.

Detailed records: `walk-47/desktop-journey.json`, `walk-47/replay-tablet.json`, `walk-47/replay-tablet.mjs`, `walk-47/desktop-driver-process.json`, `walk-47/desktop-server-process.json`, `walk-47/tablet-server-process.json`, `walk-47/server-stop.json`, `walk-47/captures.json` and `walk-47/scratch-relocation.json`. The full command-by-command captures remain in the local archive named in `scratch-relocation.json`; only the nine selected captures are committed.

Captures (opened):

- `screens/w47-desktop-current-offer.png`
- `screens/w47-desktop-parent-board-rollup.png`
- `screens/w47-desktop-subboard-rollup.png`
- `screens/w47-desktop-voltage-drop-result.png`
- `screens/w47-tablet-current-offer.png`
- `screens/w47-tablet-full-result.png`
- `screens/w47-tablet-persisted-circuits.png`
- `screens/w47-tablet-row-way-phase.png`
- `screens/w47-tablet-subboard-feed-and-source.png`

Jev review receipt: `walk-47/review/jev-walk47-final-receipt.json`. This reviews report content and evidence fit; it is not product acceptance.

## Walk 48: electrical summary exports and evidence register, independent walk (application code under test 1c2fc94b937917986c6330e1692d22c5b52abe2e; evidence only; headless Playwright at desktop 1280x800 and tablet 834x1112)

The final browser replays served the merged branch tip `1c2fc94b937917986c6330e1692d22c5b52abe2e`. The integration merge added a supplied cable-sizing section, which was visible on the tablet but was not entered or assessed here. The earlier first-time desktop exploration was at `0887f1c9c79c9f7b84411dd6ec04edfec384508b`; it is kept separate from the current-tip results below. This was an evidence-only walk: no application source, dependency manifest, checklist row or acceptance status changed.

### Person and task

I started from a blank project with no source drawing or customer data. From Estimate, I opened the Electrical worksheet and entered a synthetic C1 load of 2.4 kW on MB-1, a 0.5 diversity factor, and synthetic source text. I used a 230 V nominal voltage, power factor 1, the worksheet's calculated 10.435 A starting current, a 21 m route, a 10 mV/A/m cable figure and a 5% limit, all attributed to synthetic schedules. I calculated the draft, opened its summary, downloaded JSON, CSV and HTML, and exported the evidence manifest.

The browser intercepted the Print button (`window.print` was called once) so that no native print dialog opened. I also reloaded the project and restored the saved browser storage in a fresh context at each viewport. The pointer-lock guard was active before navigation. No Fly or Walk view was entered.

### How I walked

Each current-tip replay recorded 29 named steps and 30 screenshots, including a fresh-context capture. The tablet and desktop runs each used 17 clicks, 19 typed fields, 3 choices, 8 vertical scrolls and 1 horizontal scroll. The horizontal scroll reached the circuit table's way and phase fields. The worksheet explicitly says the table scrolls sideways. The page and body widths matched each viewport (834 px and 1280 px), with no horizontal page overflow.

The four summary controls fit in one row on tablet and wrapped into two rows on desktop. The draft result showed all seven voltage-drop columns at tablet width. Eight selected captures were opened and checked; their viewport, description and SHA-256 are in `walk-48/captures.json`. The reload and fresh-context captures show the restored summary and export register.

### Results

| Goal | Result | Evidence |
|---|---|---|
| Enter a synthetic load and calculate its draft | PASS. C1 retained 2.4 kW and the entered 0.5 diversity factor. Connected load was 2.4 kW and demand was 1.2 kW. The worksheet labels the result draft and says it does not select cable, size protection or certify a design. | `screens/w48-tablet-draft-result.png`; `screens/w48-tablet-summary.png` |
| Calculate the entered voltage-drop figures | PASS for the supplied arithmetic only. The summary JSON reports 10.435 A, 2.1913500000000004 V, 0.9527608695652174%, and `withinSuppliedLimit: true` against the typed 5% limit. It retains synthetic source references and says it records worksheet figures, not a design or compliance check. | `screens/w48-tablet-draft-result.png`; `screens/w48-desktop-summary.png` |
| Export the summary and manifest | PASS. JSON was `draft-unverified`, at worksheet revision 19. The CSV had 11 lines and retained the full-precision drop and limits statement. The 4,130-byte HTML used A4 landscape CSS and showed the rounded 2.1914 V result and limits statement. The manifest check found revision 19, the limits statement and SHA-256 fields. | `walk-48/replay-tablet.json`; `walk-48/replay-desktop-1280x800.json` |
| Confirm current export status and persistence | PASS. The UI listed five current records: the electrical summary embedded in the manifest, the generic manifest, and the HTML, CSV and JSON summaries. The worksheet exports all referenced revision 19; the generic manifest referenced project revision 1. Reload and a fresh context restored the summary and export register. | `screens/w48-tablet-manifest-current.png`; `screens/w48-tablet-reload.png`; `screens/w48-tablet-new-context.png`; `screens/w48-desktop-manifest-current.png` |
| Reach the summary controls at both sizes | PASS. All four controls were visible at both viewports without page overflow. Tablet placed them on one row; desktop used two rows. Print activation was intercepted and does not prove physical printing. | `screens/w48-tablet-summary.png`; `screens/w48-desktop-summary.png` |

Hand checks:

- 2.4 kW x 0.5 = 1.2 kW demand.
- 2.4 kW x 1000 / (230 V x power factor 1) = 10.43478 A, displayed as 10.435 A.
- 10 mV/A/m x 10.435 A x 21 m / 1000 = 2.19135 V.
- 2.19135 V / 230 V x 100 = 0.95276087%, below the entered 5% limit. This is not a standards or compliance check.

### Ranked findings

**Blocked:** none for the summary and export task.

**Lost:** none. The entered worksheet values and export register remained available after reload and fresh-context restore.

**Slowed:** the circuit entry table needs one horizontal scroll to reach its way and phase fields. The desktop summary controls occupy two rows; tablet fits them on one. Neither prevented completion.

**Words guessed:** none in the tested summary route. The worksheet and export controls named the fields and outputs.

**Message without a next step:** the manifest said, "No electrical diagram was generated from the entered records." It did not show what action or inputs would create a diagram. Diagram generation was not part of this walk. The manifest also showed project readiness blockers because there was no verified source plan; I do not treat these as a failure of the summary export.

### Harness notes and limits

The earlier exploratory desktop pass at `0887f1c9` recorded 112 screens and seven recoverable harness locator/helper errors. It briefly created linked Run 2 while the default Run 1 remained, then removed Run 1 before calculation. That exploration is not the current-tip replay. The final current-tip runs recorded no page errors, console errors or HTTP failures. Each logged one canceled request to `/api/pricing-research` with `net::ERR_ABORTED` and no HTTP error response.

The manifest artifact check's generic first-match lookup for a `status` key returned `draft`; that lookup is not used here to infer the status of the embedded electrical summary. The standalone summary JSON status is `draft-unverified`.

Not verified: native or hardware printing; sending the files to another person or receiving an external handoff receipt; cable-table import or cable selection; electrical diagram generation; multi-level boards, feed cycles, a limit breach or missing diversity; source plans, customer data, real tablet hardware or engineering acceptance. N-14 remains partial/unchecked; no register row was changed. No product tests or build were run because this was an evidence-only walk.

Detailed records: `walk-48/desktop-journey.json`, `walk-48/replay-tablet.json`, `walk-48/replay-desktop-1280x800.json`, `walk-48/replay-tablet.mjs`, `walk-48/server-process.json` and `walk-48/captures.json`. The unselected exploratory captures were not opened or committed. All eight selected captures are listed under `Captures (opened)`.

Captures (opened):

- `screens/w48-desktop-summary.png`
- `screens/w48-desktop-manifest-current.png`
- `screens/w48-tablet-cable-table-section.png`
- `screens/w48-tablet-draft-result.png`
- `screens/w48-tablet-summary.png`
- `screens/w48-tablet-manifest-current.png`
- `screens/w48-tablet-reload.png`
- `screens/w48-tablet-new-context.png`

Jev review receipt: `walk-48/review/jev-walk48-final-receipt.json`. This reviews report content and evidence fit; it is not product acceptance.
