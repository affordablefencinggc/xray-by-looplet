# V-01: named project versions: a saved milestone reopens the exact drawing, sources and commercial state, in either direction

No register row is ticked by this work. Synthetic fixtures only (the public synthetic plan and the synthetic B-03 rates CSV). Development server and headless Chromium only; no production, native or customer-data claim. Jev review is pending and no approval is claimed. Proof only: no application code changed for this row.

## What was wrong (measured)

V-01's named boundary, from the 2026-09-10 assessment: "there is no browsable version history to restore from". Since then the app has gained a Backups library. Its entries are named snapshots of the project and its original files. The library can be searched, entries archived and renamed, and any entry restored after a per-record review. Nothing had run it as a version history: two named versions, each restored in turn and compared byte for byte.

## Evidence

`browser/v01-named-versions.mjs <base url> [--expect-red] [--viewport=desktop|tablet]`, headless Chromium, fresh profile, 1280x800 and 834x1112, real clicks, typing and the real file chooser.

- Version 1, "Issued for quote", made through the screen:
  - the synthetic plan opened through Open drawing;
  - sheet 1 renamed "Issued plan";
  - a supplier price book imported from the rates CSV and reviewed;
  - one priced line of 2 ea x 18.50 = AUD 37.00;
  - the project renamed "Garden studio - issued" (revision 3);
  - then Backups > Save project backup "Issued for quote".
- Version 2, "Revised after site visit":
  - the sheet renamed "Revised plan";
  - a second priced line of 5 ea x 18.50 = AUD 92.50, making 2 lines and AUD 129.50, hand-checked;
  - the project renamed "Garden studio - revised" (revision 4);
  - saved as "Revised after site visit".
- Backups lists both versions (Active (2), with name, project name, revision, size and save time).
- Restore "Issued for quote" (Inspect > Review restore impact > Restore this snapshot and reload). The review lists "Active editing project: replace" and "Supplier price books and worksheet: replace", and the rest "unchanged". The start screen says "Restored project and original files verified."; then Open workspace.
- Asserted at both sizes: the project record, the supplier price books with the priced worksheet, and the sheet organisation are byte for byte version 1's. The drawing's original SHA-256 is the same (`c895f828...c5198`). The screen shows "Garden studio - issued", sheet "01 Issued plan", and 1 priced line, AUD 37.00.
- Then restore "Revised after site visit": byte for byte version 2's records; the screen shows "Garden studio - revised", "01 Revised plan", 2 priced lines, AUD 129.50.
- Green at `082a4049` (source tree as at `2cd5f5a2`): `browser/v01-named-versions.json` (PASS, 2 viewports, 8 captures in `runs/`, 0 browser errors; dev server started directly with Vite, sign-in on, its 404 session call filtered).
- Red (the restore planner made to skip the supplier price books in `src/studio/workspaceRestorePlan.ts`; the JSON's `source.changes` names it): `browser/v01-named-versions-red-desktop.json` and `...-red-tablet.json`, each FAIL at "the supplier price books and priced worksheet are byte for byte version 1's". The red capture 02 shows the mismatch a person would see: the project says "Garden studio - issued" and "Issued plan" but the worksheet still has the revised 2 lines and AUD 129.50.
- Captures read (8 green, 6 red), at both sizes:
  - 00: the two named versions listed;
  - 01: the restore review of "Issued for quote" against the open revised version;
  - 02: version 1 open in Estimate (1 priced line, AUD 37.00, "Issued plan"; red: 2 lines, AUD 129.50);
  - 03 (green only): version 2 open (2 priced lines, AUD 129.50, "Revised plan").

## Limits

- The versions live on this device (the Backups library, IndexedDB); downloading one is how it leaves the device. There is no shared or server-side version history.
- On screen they are called "backups", not "versions"; the person names each one. There is no automatic version on each save and no side-by-side compare of two versions (the restore review lists which records would change, not how).
- What a version does not carry is listed under "Not included" (B-09, 29 Oct): for example framing defaults and the workspace colour. Project reference rates are restored only when chosen in the review.
- Development server only.

## Proposed register wording

V-01: the boundary "there is no browsable version history to restore from" is closed by the Backups library, used as named versions. In a real browser at desktop and tablet:
- Two named versions of a project were saved ("Issued for quote": one priced line, AUD 37.00, sheet "Issued plan"; "Revised after site visit": two lines, AUD 129.50, sheet "Revised plan").
- Both are listed, and each was restored in turn after its per-record review.
- Each restore gave back byte for byte that version's project record, supplier price books with the priced worksheet, and sheet organisation, with the drawing's original SHA-256 unchanged.
- With the price books left out of the restore, the run fails: the project reads "issued" while its worksheet still holds the revised lines.

Proof only (no code change); proof `proof/growth/2026-10-29-v01-named-versions/README.md`. Still open: versions are on this device only, with no automatic version per save and no compare view; what a backup leaves out is named on screen. Remains partial.

## Gates

No application code changed for this row; the gates are those of `2cd5f5a2` (`proof/growth/2026-10-29-b09-complete-restore/README.md`, Gates).
