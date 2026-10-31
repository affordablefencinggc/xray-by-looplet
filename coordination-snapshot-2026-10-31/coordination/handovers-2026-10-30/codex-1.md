# codex-1 (imports and exchange, I rows): handover 2026-10-30 18:55

Paste target: the Codex chat for codex-1. Read C:\repos\xray-coordination\CODEX-1.md first (the UPDATE 2026-10-30 10:50 block at its end is still your order list), then COMMON.md in this folder, then this.

Your clone: C:\repos\xray-engine-codex-1, branch feature/exchange-i08-sheet-exports (at 7683fbe5, 9 uncommitted entries: look, commit what is finished with explicit paths, leave what you cannot explain). Do not run npm ci again unless package-lock.json changed.

State: nothing of yours is waiting to be merged. I-01, I-03, I-07 and I-09 are merged (I-09 verified). You have delivered nothing since wave 26, so start now.

Orders, each its own branch from bc2477a36:
1. I-08: embedded sheet font, real clipping and transparency, PNG export of a sheet, independent readers. Claim ArchitectSheets.tsx and issuedDrawingPdf.ts (they expire D rows: re-run each with the harness copied unchanged and give pin lines in your README).
2. Codex A finding 18: the CAD import preview omits curve objects (polylines, splines) from its counts (importPreview.ts, yours; w-editor's earlier hunk is accepted).
3. I-14 loss reports for DWG, IFC and PDF. Then I-04 BCF (own store and panel, parts by IFC GlobalId) and I-05 LandXML.
4. I-10 referenced files: needs model.ts. w-editor is on C-10 and C-11 in model.ts now, so check the board and wait for its release before claiming; add your field after section: and stay out of w-editor's hunks.
5. Owed from review: geoJsonExchange.ts used-id list lacks target.polylines and target.splines, and the GeoJSON panel must say polylines and splines are not exported; your T-07 re-proof README quotes SHA-256 ...5713a1fc6b48... but the file's is ...5713a1f6fcb48... .
Parked correctly: I-02, I-06, I-11, I-12. Do not commit scripts/src-test-files.json; list new suites in your DELIVERED line.
