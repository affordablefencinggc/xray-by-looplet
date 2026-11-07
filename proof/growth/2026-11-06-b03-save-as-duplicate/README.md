# B-03 Save As and duplicate: "Copy gets new identity without sharing mutable records" (wk-b02, 2026-11-06)

Synthetic fixtures only (the public synthetic PDF, two invented 1x1 PNGs, invented rates and names). Headless Chromium on a development server, own clone `C:\repos\xray-engine-w-plan`, branch `feature/proof-b02-b03-1106`, port 8124. Jev review is pending and no approval is claimed. No production, native or hardware claim.

## 1. Decision (written before the journey was built)

Read on its own, the acceptance sentence has two parts: the copy gets a new identity, and it shares no mutable record with the source. It does not say that the copy carries everything the source has. The register's Remaining text ("other module workspaces ... are still not copied") and the 2026-10-27 package's "Still open" list (sheet references, recorded 3D views, component location notes, building appearance, the capabilities checklist, screen positions, issued quotes, conversations, saved backups, ...) are about completeness: what the copy lacks. A record the copy does not carry is not a record the copy shares; it stays with the source, and the Save a copy review names every such family before the copy is made. So the acceptance sentence is already met if the shipped app gives the copy a new identity and keeps every stored record apart. Nothing earlier proved the second half for everything stored: the earlier journeys looked at the families they had set up (13 localStorage keys, one sheet rename, one price line).

This package therefore proves the sentence with an independent reader that does not ask the app what it copied: a dump of everything the browser stores for the origin (every localStorage key and value; every IndexedDB database, store and record with its bytes hashed), classified by which project id each record's key or text mentions. Section 3 is what it showed.

**Whether the row is ticked, and whether the "not carried" families belong in this row or in a row of their own, is the chief's and the owner's call** (OWNER-QUESTIONS 1 and 2).

## 2. What was run

`browser/b03-copy-isolation.mjs <base url> [--tag=<label>] [--expect-red=<variant>] [--look=<folder> --sizes=390x844,820x1180]`. Headless Chromium, a fresh context per size, desktop 1280x800 and tablet 834x1112 side by side, real clicks and typed keys. `page.evaluate` only reads (the dump) and fills storage for the full-browser case.

The reader (`dumpAll`, `records`, `mentions`, `untouched`): everything the browser stores for the origin, as records: every localStorage key and value, and every IndexedDB database, object store and record (key and value, ArrayBuffers, typed arrays and Blobs hashed with SHA-256). A record "mentions" a project when its key or its text contains the project's id (raw or URL-encoded). Records that legitimately change when the open project changes are set apart and named: the project registry, the active slot (`xray:fencing-job:v2`), the recovery journal pair and screen preferences (`last-pane`, `top-row`, `design-mode`, rail and panel positions); a project that is not open has its project record on the shelf (`xray:project-shelf:v1:<id>`), compared separately.

One case, `isolation`, in order:

1. The source ("Isolation source") gets real work through the screen: renamed, the public synthetic PDF opened, its sheet renamed, an evidence photo added, the demonstration design loaded, workspace colour Charcoal, a supplier price book imported with one priced line, a takeoff item. The reader checks it holds the design, price book and settings families and IndexedDB drawing and photo records.
2. The review: starts as "<name> copy"; an empty and a blank name leave Create copy disabled; Cancel creates nothing; a page reload with the review open creates nothing (registry ids and every record of the source unchanged).
3. Real full storage (localStorage filled until the browser refuses a write): Create copy is refused in words, the source stays open, and no record anywhere (localStorage or IndexedDB) was added, removed or changed. Storage freed.
4. Create copy with a double click: exactly one new registry entry, a new id, the typed name. Gates: every record of the source as before; the source's shelf record equals the record it had as the open project; no record names both ids; no key is held by both; no record names the copy only in its text; every localStorage family the source has (except the families the review lists as not carried) exists for the copy; the copy has the same number of IndexedDB drawing and photo records; the copy's drawing and photo originals are `ready`; the copy's project record names the copy and its history says it was duplicated from the source (by name).
5. Six edits of the copy through the screen (rename, takeoff item, sheet name, second priced line, second photo, colour), each followed by a dump: the source's records are untouched, and the edit landed in the copy's own record.
6. The same six edits of the source (reopened from the library), each followed by a dump: the copy's records are untouched.
7. A second copy named exactly like the source (two library rows with the same name, told apart by id; a marker typed in the second copy appears only in it), then a copy of that copy with a 250-character name (stored name 200 characters, the marker travelled, four distinct ids, the others untouched).
8. Permanent delete (move to bin, type the name) of the first copy: the source, the second copy and the copy of a copy are untouched, nothing names the deleted copy any more, the open project's drawing and photos are ready. Then permanent delete of the source: the two remaining copies are untouched, their drawing and photo records are still in IndexedDB, and the second copy opens with its own drawing, photos and item.

`--look` runs only the Save a copy review at 390x844 and 820x1180 (look only).

A second case, `refusal`: the page is given `projectRegistry.ts` without the line that restarts the kept workspaces' histories (a route override in that browser context only; no file is touched and the committed fix is not weakened), a project is renamed and then given a drawing, and Create copy is pressed. The copy fails its record checks (a ZodError) exactly as it did before commit 256dcb98c, and the screen must say one plain sentence, never the raw JSON, and write nothing.

## 3. Two real defects the journey found first (own commits, test first)

1. **Duplicate failed for an ordinary worked project.** The first run of this journey could not make a copy: the Project library showed `[{"code":"custom","path":["documentWorkspaces","doc-sample","revisionHistory",0],"message":"Revision events require unique IDs and sequences no newer than the job revision."}]`. Cause: `planProjectDuplicate` (`src/studio/projectRegistry.ts`) restarts the copy at revision 1 and resets the top-level history (the 2026-10-27 fix), but `captureDocumentWorkspace` keeps the events inside every document workspace snapshot, and `refineFencingJob` checks each snapshot against the copy's revision (the only place any copy-dependent check reads `job.revision`). Any project that was edited (a rename counts) before its first drawing was opened has such a snapshot. The earlier B-03 journeys never renamed the project first. Fix, commit **256dcb98c04736a6813492a35603a1f681384bcf**: `workspace.revisionHistory = []` in the existing workspace loop. Three tests in `src/studio/projectRegistry.test.ts` (a kept workspace; a second and a third document; a source at revision 40) are red on the old source and red again with only that line commented out (`duplicate-fix-break-on-purpose.log`); 20 of 20 green with it.
2. **A refused copy or open showed the raw zod JSON.** `ProjectLibrary.tsx` put `failure.message` on the screen. Fix, commit **dc9b014c436dbd88426e7ec58766f2f034955610**: a new `src/studio/projectFailureText.ts` maps a ZodError, or any message that is a JSON array of issues, to one plain sentence that says what did not happen and that nothing was written or changed (for a copy: "The copy was not made. This project's saved record did not pass its checks, so nothing was written and the original is unchanged."); every sentence the app wrote itself passes through unchanged; a failure that is not an Error uses the fallback sentence. Hooked into the seven failure displays of `ProjectLibrary.tsx` (Open, Duplicate, recycle bin, delete review count, permanent delete, purge, archive; `failure.message` no longer appears in the file). New suite `src/studio/projectFailureText.test.ts`, 5 tests, red before the module existed and red with the detection disabled (`failure-text-break-on-purpose.log`).

Gates on the tree with both fixes: `node scripts/run-src-tests.mjs` 15 batches, 6151 tests, 0 fail, 1 skipped, exit 0, with the new suite registered in `scripts/src-test-files.json` locally for the run only (`src-tests-with-display-fix.log`; the manifest edit was not committed, it is the chief's file: **add `"src/studio/projectFailureText.test.ts"` to it**); `npx tsc --noEmit` exit 0. Rows expired by the two fixes, both methods on the committed tree: register method B-01, B-04, B-07 only (`ProjectLibrary.tsx` and `projectRegistry.ts`); package method none. They were re-proved on the final commit (section 7).

## 4. Result of the journey (green)

`browser/green.json`: **PASS**, harness sha256 `80df64ab8cd4b249522e5495b6a00534dac10361e46ad2832a92b91dbee29d74`, run on commit `b25f6f6d9bae3baf01ed1be4306d6deb89939a90` with no changes in the source tree (`source.codeChanges` empty, `changesAfterRun` empty). Desktop 1280x800: 68 checks, 0 red. Tablet 834x1112: 68 checks, 0 red (62 in `isolation`, 6 in `refusal`). 0 browser errors. The driver logs are `browser/final-runs-driver*.log`; the first attempt that failed on a wait that also matched the archive limits list is kept as `browser/green-FIRST-ATTEMPT-list-race.json`.

Per half of the acceptance sentence, what was read (every figure is from the dump of the browser's own storage, not from the app's account of what it copied):

**"Copy gets new identity"**
- The copy's project id is a new `job-<uuid>`; the typed name is its name; its record names the copy's own id and its history says it was duplicated from the source (by name). A second copy named exactly like the source gets a third id and the library lists the two apart by id (a marker typed into the second copy appears only in it). A copy of a copy with a 250-character name gets a fourth id and a 200-character stored name; the marker travelled; the other three are untouched.
- No stored record anywhere (localStorage or IndexedDB) names both the source's id and the copy's id; no key is held by both; no record names the copy only inside its text.

**"without sharing mutable records"**
- Right after the duplicate (double click gives exactly one copy), every record of the source is byte for byte what it was, and the source's shelf record equals the record it had as the open project.
- The copy has every localStorage family the source has (except the families the review lists as not carried) and the same number of IndexedDB drawing and photo records, as its own records; its drawing and photo originals are `ready`.
- Six edits of the copy through the screen (rename, takeoff item, sheet name, a second priced line, a second photo, workspace colour), each followed by a dump: the source's records did not change once, and each edit landed in the copy's own record. The same six edits of the source (reopened from the library): the copy's records did not change once.
- Permanent delete of the first copy: the source, the second copy and the copy of a copy are untouched and nothing names the deleted copy any more. Permanent delete of the source: the two remaining copies are untouched, their drawing and photo records are still in IndexedDB, and the second copy opens with its own drawing, photos and item.
- Ugly cases: an empty and a blank name leave Create copy disabled; Cancel creates nothing; a reload with the review open creates nothing; real full localStorage refuses Create copy with a reason (the browser's own words, see owner question 3), leaves the source open and adds, removes and changes no record (including IndexedDB); a double click makes one copy.

`refusal` (see section 2): the screen's only text is the plain sentence, 0 JSON characters and no issue words, nothing written, the source still open. The raw JSON no longer reaches the screen, and the fix of 256dcb98c is not weakened (the page was served the old registry module by a route override in that browser context only; no file was touched).

## 5. Expected-red runs (one-line break per layer, restored byte for byte)

Declared first in `browser/predicted-red.json` (committed before the red runs), then run on both sizes. Each break is one line; the file is restored by the harness and its SHA-256 is compared before and after, and `git diff` after the restore is empty. All six: `EXPECTED-RED-CONFIRMED`, restored true.

| Variant | One-line break | Check(s) that went red | Result file |
|---|---|---|---|
| `copy-writes-source` | `projectDuplicateModules.ts`: every copied record is also written under the source's key | `src-untouched-after-duplicate` (stopped there) | `browser/expect-red-copy-writes-source.json` |
| `module-identity-kept` | `projectDuplicateModules.ts`: the rewritten record keeps the source's identity field | `src-untouched-after-duplicate` | `browser/expect-red-module-identity-kept.json` |
| `identity-fixed` | `ProjectLibrary.tsx`: every copy gets the same project id | `second-copy-new-identity` (stopped there) | `browser/expect-red-identity-fixed.json` |
| `undo-off` | `ProjectLibrary.tsx`: a refused copy is not undone | `full-nothing-left-behind` | `browser/expect-red-undo-off.json` |
| `display-raw` | `projectFailureText.ts`: a record check failure shows its raw message again | `refusal-plain-sentence` and `refusal-no-raw-json` | `browser/expect-red-display-raw.json` |
| `registry-history-fix-removed` | `projectRegistry.ts`: the kept workspaces' histories are not restarted | `copy-new-identity` and `full-refused-with-a-reason` (stopped at `copy-new-identity`) | `browser/expect-red-registry-history-fix-removed.json` |

Declarations that were wrong, kept and amended (first attempts kept):
- `module-identity-kept` was declared to turn red at `copy-has-each-carried-family` (commit 626d05ba9). It turned red earlier, at `src-untouched-after-duplicate`: a rewritten record that keeps the source's identity names the source, and the gate that the source's records are unchanged fires first (`browser/expect-red-module-identity-kept-FIRST-ATTEMPT.json`). The declaration was amended and the run confirmed.
- The first `undo-off` runs (both sizes) and the first `display-raw` run (tablet) also went red at `library-lists-same-names-apart`, a wait that also matched the archive limits `<li>` items (a harness race, not the break); the wait was narrowed to `ul.project-library-list > li` and the runs repeated (`browser/expect-red-display-raw-FIRST-ATTEMPT-list-race.json`, `browser/expect-red-undo-off-FIRST-ATTEMPT-list-race.json`, `browser/green-FIRST-ATTEMPT-list-race.json`).
- `registry-history-fix-removed` once crashed (the route fixture threw because the break had already removed the line) and left the registry break in the working tree; it was restored with `git checkout -- src/studio/projectRegistry.ts` and the fixture and restore handlers were made non-throwing (uncaughtException and unhandledRejection restore the files). The final run is clean: SHA before equals SHA after.

## 6. Look at the phone and small-tablet sizes (look only)

Look only: Create copy and Create project were never pressed. `browser/b03-copy-isolation.mjs --look` (`browser/look.json`, PASS) and `browser/b03-look-phone.mjs` (`runs-look-phone/look-phone.json`, with the measurements), run at 390x844 and 820x1180. Captures: `runs-look-phone/<size>/01-save-a-copy-review.png` and `02-library-row.png`.

- **820x1180**: the Save a copy review, its two paragraphs (carried and not carried) and the Create copy and Cancel buttons all fit inside the dialog, no horizontal scroll, and the library row reads normally (name, "Open now - Revision 1", the id, four buttons).
- **390x844**: the Save a copy review fits and reads (the name field, both paragraphs, Create copy 88x44 and Cancel 61x44), no horizontal scroll inside the dialog. **But the library rows are broken at this width** (observation 4 below): the name and id column is 13 px wide and 1070 px tall, so the project name, "Open now - Revision 1" and the id print one or two characters per line; the four buttons keep their width.

## 7. Re-proofs on the final commit

B-01, B-04 and B-07 (the only rows the two fix commits expired by the register method; none by the package method) were re-proved on `dc9b014c4` with unchanged harnesses: `proof/growth/2026-11-07-reprove-B-01/`, `-B-04/` and `-B-07/`, all PASS at desktop and tablet (B-04: its own restart harness), each with its own Pin line. Nothing under `src/` changed after `dc9b014c4`.

## 8. New suite to register (chief's file, not edited here)

`src/studio/projectFailureText.test.ts` (5 tests) must be added to `scripts/src-test-files.json`. `src/studio/projectRegistry.test.ts` is already registered (it gained 3 tests).

## 9. OWNER-QUESTIONS for the chief

1. **Is B-03 ticked?** The acceptance sentence is met on the reading in section 1 (identity, plus no shared mutable record, proved with an independent reader of the browser's whole storage, desktop and tablet, 6 red breaks, 2 real defects fixed). The strict reading, "the copy carries everything the source has", is not met and is not this row's sentence. Your call and the owner's.
2. **Do the "not carried" families belong in this row or in rows of their own?** They are on the screen before the copy is made. Two stored families the screen does not name verbatim: `xray.model-section/v1:<ID>:<rev>` and `xray.model-visibility/v1:<ID>:<rev>` (keyed by the project's revision; "saved site models" may be meant to cover them).
3. **Should a duplicate refused by a full browser say a plain sentence?** Under real full localStorage the screen shows the browser's raw exception ("Failed to execute 'setItem' on 'Storage' ... exceeded the quota."), the same family as B-13 D2. `projectFailureText` could map a quota failure to one sentence ("The copy was not made. This browser has no room left ... nothing was written"). I did not widen it; one more mapping in the module I added, with a test, is a small change, but it changes what the owner sees.
4. **The Project library rows at 390 px wide.** `src/studio/projectLibrary.css` (`.project-library-list li { display: flex; justify-content: space-between }`, the actions group does not wrap) leaves the name and id column 13 px wide. The css is not named in any register row's Code list, so a fix would expire nothing. Unchanged by this work and not fixed; the owner decides whether it is a row of its own (U or X).

## 10. Observations not fixed

- The phone layout of the library rows (owner question 4).
- The raw browser exception under full storage (owner question 3).
- Not covered by the journey: assistant conversations, tasks, files, the export log and scale recovery notes were empty, so there was nothing there to share or not to share; the not-carried list says they stay with the source. IndexedDB under a real browser quota (not only localStorage) is B-13's, not repeated here.

## 11. What I opened

Opened and read: `runs-green/tablet-834x1112/08-refused-copy-plain-sentence.png`, `runs-green/desktop-1280x800/03-copy-open.png`, `runs-green/desktop-1280x800/02-full-refused.png`, `runs-green/desktop-1280x800/06-same-name-library.png`, and the phone and small-tablet looks (`runs-look-phone/390x844/01` and `02`, `runs-look-phone/820x1180/02`; the earlier `--look` capture at 390x844 and 820x1180). Not opened: the other captures in `runs-green/` and the `runs-expect-red-*/` folders; the recorded checks carry them.

## 12. Limits

Headless Chromium on a development server, own clone, port 8124. Synthetic fixtures only. Not a native, installed-app or production claim. Jev review is pending and nothing here claims approval.

Pin: Code commit `dc9b014c436dbd88426e7ec58766f2f034955610`. Code: `src/studio/ProjectLibrary.tsx`; `src/studio/projectDuplicateModules.ts`; `src/studio/projectRegistry.ts`; `src/studio/pricing/projectDuplicatePriceBooks.ts`; `src/studio/projectFailureText.ts`; `src/studio/projectRecycleBin.ts`; `src/studio/projectData.ts`; `src/studio/projectDataBrowser.ts`. Re-proof: proof/growth/2026-11-06-b03-save-as-duplicate/README.md.
