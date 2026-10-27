# Q-10 Review and professional sign-off: the second slice (2026-10-27, worker w-quality)

Branch `feature/quality-signoff` in `C:\repos\xray-engine-w-quality`. It is STACKED on `feature/quality-consistency` (the Q-07 slice edits the same files, `ExportLogPanel.tsx`, `exportLog.ts`, `exportLog.css` and `exportLog.test.ts`), so merging this branch brings the Q-07 commits with it. Q-10 code commits: `4987f404`, `e700a9c9`, `375f8b7a`, `d10e19d4`, `0f1fcb72`. Evidence is committed after them.
Nothing here is ticked and the register was not edited. Jev review is pending and no approval is claimed. Development browser only: no production, native or hardware claim.

## The named remaining boundary (from the register row)

1. "The checker name is typed by the person issuing and is not an authenticated identity (there are no accounts). Every place it appears says so, but anyone can type any name."
2. "Only drawing issues carry it. Quotes, takeoff manifests and exports from other screens do not have a declared checker or limitations from this change; takeoff evidence approval keeps its own named-person stamp."

## What is NOT closed, plainly

- (1) cannot be closed without accounts (dependency-blocked, an owner decision). The new sign-off says "typed, not verified" everywhere it appears, as the drawing issue does. Anyone can still type any name.
- The sign-off is NOT written inside the exported files (a CSV, DXF or JSON keeps its format). It is recorded in the project export list with each export, and the entry SHA-256 ties the entry to the exact bytes. The evidence manifest could carry it inside the file, but that edit is in `src/studio/Studio.tsx`, which `w-storage` has claimed on the board; I left it.
- Quote PDFs and handover packages are not in the export list (their export sites are in `PriceBookPanel.tsx`, which I must not touch), so this sign-off does not reach them. A SEALED quote already prints `Approved by <name> on <day>. Basis: ...` and its exclusions (`src/studio/pricing/quotePdf.ts` lines 174 to 175, E-13); I read that code, I did not run it. An unsealed quote prints neither.
- Takeoff evidence approval keeps its own named-person stamp, unchanged.

## What changed (src/studio/exportSignOff.ts, exportLog.ts, ExportLogPanel.tsx, exportLog.css, exportLog.test.ts)

- A per-project sign-off in Checks > Evidence & exports: **Checked by** and **Declared limitations**, both or neither (the same rules as the drawing issue: blank clears, a name alone or limitations alone is refused in words, 120 and 500 characters), typed and not verified.
- Every export logged through `logExport` (takeoff summary and evidence CSVs, the evidence manifest, sheet PDFs, the priced worksheet CSV, DXF, DWG, IFC, the electrical summaries) now freezes the sign-off in force when it was made, with the revisions it was typed against. A later change never rewrites earlier entries. An export made with none says "No professional sign-off recorded for this export."
- If the source an export was made from has moved on since the sign-off was typed, the entry says so: "signed ... at architectural design revision 2, but this export was made from revision 3: the sign-off may not cover the changes since."
- It is stored inside the existing export log record, not under a key of its own. My first version used a new key family; the standing adversarial-store suite (`adversarialStores.test.ts`, another worker suite) failed it in the full run, which is why it moved (see `gates/gates.txt`). Any new `xray:` key family needs an adapter in that suite.

## What was wrong

Before this slice nothing recorded who checked a takeoff CSV, the evidence manifest, a sheet PDF, the priced worksheet or a DXF/IFC export, or what that check did not cover. Only a drawing issue carried it.

## Evidence

- Unit: `gates/unit-exportlog.log` (25/25; nine new tests: the rules match `normaliseSignOff` over a table of inputs, saved and read back per project, hostile and foreign bytes read as none, an unreadable log is kept aside before a sign-off replaces it, a full store never throws, an export freezes the sign-off in force and later changes do not rewrite it, a malformed record is not trusted, the status wording, one storage key only, unreadable revisions are left out). Break-on-purpose: `gates/mutations.json`, 17 edits to `exportSignOff.ts` and `exportLog.ts`, each turned at least one test red; the one that survived the first time (unreadable revisions stored as numbers) got a test and was rerun red.
- Browser, headless Chromium, real clicks and real downloads, fresh profile per size, desktop 1280x800 and tablet 834x1112: `browser/signoff.mjs`; green result `browser/signoff.json` (PASS, 28 checks, 16 captures, 0 browser errors, source commit 0f1fcb72, `source.changes` empty). Exports are real downloads (Export DXF in the architectural workspace, and Export current manifest); the listed SHA-256 prefix equals the hash of each downloaded file.
  1. Demonstration design, Export DXF with no sign-off set: "No professional sign-off recorded for this export." (`01-unsigned-export.png`, whole panel: the form says none is set and that the name is typed, not a verified identity, and is not written inside the file).
  2. A name alone is refused ("State what this check does not cover, or clear the checker name."), then limitations alone ("Name who checked, or clear the declared limitations."); nothing is saved (`02-one-half-refused.png`).
  3. Both saved; Export DXF and the manifest: "Checked by A. Synthetic Checker (typed, not verified), signed <day> at architectural design revision 2. Declared limitations: Geometry and quantities only; not structural, not code compliance" on the new DXF entry and "... at project record revision 1 ..." on the manifest entry; the earlier DXF entry still says it was recorded unsigned (`03a`, `03b`, `03c`).
  4. The design is renamed (revision 2 to 3) and exported: "... signed ... at architectural design revision 2, but this export was made from revision 3: the sign-off may not cover the changes since." (`04-signed-before-the-change.png`).
  5. A second checker and other limitations are saved, a DXF exported, the page reloaded: the newest entry carries the second checker (`05a`), the three earlier signed entries keep the first checker, the oldest entry stays unsigned (`05b`); the header counts "1 without a professional sign-off."
  Captures are element crops (the form panel for 01 and 02, one list entry for 03 to 05b) because the list is taller than the visible part of the scroll area and the fixed bars would cover it; I read the captures of the final run and each shows the text the harness asserts.
- Red runs (expected to fail, each failed at both viewports; `runs-red-*/*/99*.png`, read): `browser/signoff-red-not-frozen.json` (the entry no longer freezes the sign-off: every entry says unsigned although one was saved), `browser/signoff-red-name-alone-accepted.json` (a name alone is accepted: "Sign-off saved." with no limitations), `browser/signoff-red-later-source-not-noticed.json` (an export made from revision 3 says "signed at revision 2" with no caveat).
- Gates: `gates/gates.txt`.

## Limits

- Typed, not verified; a project-level declaration, not one per export. The comparison "source moved on" uses the export own basis revision, and only revisions that could be read when the sign-off was typed are stored (an unreadable one is left out and the entry says the covered revision was not recorded).
- Only exports that go through `logExport` are listed. Browser coverage drove the DXF and the evidence manifest; the other kinds share the same code path and are covered by the unit tests, not by a browser export here.
- Entries made before this change have no sign-off and read as unsigned.

## OWNER-QUESTION (default applied)

Should the sign-off clear itself when the project changes? Default applied: no. It stays and each later export says it may not cover the changes, with both revisions.

## Proposed register wording (the chief decides)

Q-10, state stays **partial**. Add to the description: "Checks > Evidence & exports now has a Sign-off for exports form (Checked by, Declared limitations; both or neither; typed, not verified). Each export recorded in the export list freezes the sign-off in force when it was made, with the revisions it was typed against: takeoff CSVs, the evidence manifest, sheet PDFs, the priced worksheet, DXF, DWG, IFC and the electrical summaries. An export made from a source that moved on after the sign-off says the sign-off may not cover it; one made with none says so." Code commits `4987f404`, `d10e19d4` (and `e700a9c9`, `375f8b7a`, `0f1fcb72`); proof `proof/growth/2026-10-27-quality-signoff/README.md`. Replace the Remaining text with: "Partial: the checker name is typed and is not an authenticated identity (there are no accounts). The sign-off for exports is recorded in the export list with each export, not written inside the exported file, and quote PDFs and handover packages, backups, QS cost-plan packages and assistant-made files are not in that list; a sealed quote prints its own approver and exclusions; takeoff evidence approval keeps its own named-person stamp."
