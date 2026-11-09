# Q-07 analysis predictions, written BEFORE any measurement of this analysis (2026-11-10)

Row: Q-07 Drawing/model/quantity consistency: "Edit updates all linked outputs or marks them stale." State: partial. Tip 0bde4c672 (wave 148). Proof only: nothing under src is edited.

What exists (read from the code before predicting): (1) an export log (exportLog.ts) stamps each logged export with the revision of its source (project record, architectural design, price books, electrical worksheet) and the SHA-256 of its bytes, and Checks > Evidence & exports says Current or Out of date; (2) the priced worksheet keeps its own quantity per line and offers "Update to takeoff quantity" when the takeoff moved (PriceBookPanel, updateLineFromTakeoff); (3) consistency.ts compares an issued alteration set with the model.

Questions this analysis answers: what does an edit actually change downstream, what marks itself stale, what does NOT, and where do two screens give different answers about the same quantity.

Predictions:

- P1. The three cited Q-07 journeys (q07-export-staleness, q07-cad-exports, the q07 heading/consistency one) pass unchanged on the tip at 1280x800 and 834x1112. (Last green 2026-10-30 and 2026-11-08; no export-log file changed since.)
- P2. Census: far fewer files log exports than make downloads. Of the files in src that create a download, 6 call logExport (Studio.tsx, TakeoffItemsPanel.tsx, ArchitectCadExchange.tsx, ArchitectSheets.tsx, PriceBookPanel.tsx, ElectricalSummaryExport.tsx) and about 40 do not; the unlogged ones that carry quantities, design or handover content (QS cost plan package and report, material register, alteration issue sets, BCF, backups, the portable archive, assistant-made files) are exactly what the row's "Remaining" says, plus some it does not name.
- P3. A measured-run edit (a run moved or deleted) updates the takeoff quantity on screen at once (it is derived), marks a takeoff CSV / evidence CSV / manifest exported earlier Out of date (job revision moves), and the priced worksheet line made from that takeoff says the takeoff moved and offers the update.
- P4. The same edit leaves a priced worksheet CSV exported earlier marked CURRENT (its basis is the price-book revision, which has not moved), while the worksheet line on screen says it differs from the takeoff: two screens answering differently about the same file's quantity. (Design choice or gap: to be judged against the line's own wording.)
- P5. An edit that changes a logged export's bytes without moving the revision it is judged on exists. Candidates, in order of my confidence: a display-unit change (metric / imperial) changes the takeoff summary CSV's unit text but not the project revision (60%); a project rename (45%); a calibration re-lock on a sheet with no runs (30%).
- P6. A design edit marks DXF, IFC and sheet PDF Out of date and leaves the project exports Current (confirmed by the 2026-10-22 harness); the evidence manifest does not mention the design, so that is right.
- P7. Nothing that is only viewed (switching screens, opening Checks, opening an export list) changes any status (negative control).
- P8. At 834x1112 and 1280x800 the same statuses and the same wording appear; the Exports list is readable at both and at 390x844 (look only).
- P9. A candidate fix for the worst gap needs one of: a new basis in exportLog.ts (a priced worksheet judged by the takeoff revision it was built from as well), or a stamp of both revisions on a worksheet export. Files: exportLog.ts, exportLogBrowser.ts, PriceBookPanel.tsx. who-lists will say which ticked rows list them (Q-07 itself and E rows, to be read, not assumed).
