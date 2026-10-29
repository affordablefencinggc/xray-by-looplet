# F-14 Field edits that conflict are reviewed, and neither copy is lost (w-field, 2026-10-29)

Requirement: **F-14 Offline synchronization conflicts** - Conflicting field edits require review without losing either copy.

Before: partial (assessed 2026-10-24). Remaining: "It classifies typed versions and fingerprints: there is no real
synchronisation, storage of both copies, or resolution screen, so 'without losing either copy' is stated by the check and not
enforced by a store."

This package adds a real round trip between two devices, using a file, for the construction worksheet. A field copy of the
worksheet is saved as a file and opened on another device. Its return is saved there and brought back. Each worksheet section is
compared three ways. A section changed differently on both devices is shown side by side, and both versions are stored on the
device until a person chooses one; the version not chosen stays stored.

**Limit, said plainly:** there is no live sync and no team storage. Copies travel as files a person moves between devices. This
was the chief's approved default (OWNER-QUESTION answered 2026-10-29). The register status is the chief's call; nothing here
claims verified, and Jev review is pending.

## Branch

`feature/field-f01-f14-offline`, on top of F-01 (`a93dc9ca`). It therefore also depends on B-05 through that branch; F-14 itself
does not need the service worker.

Code commits:
- `e74c17ac`: the feature.
- `5dccf8ff`: a wording fix found by this package's browser run.
- `334d1641`: a hardening fix found by the gates. The new file chooser had to be in the file-entry register, and hostile or
  oversized files are now refused in words.

## What changed

- `src/studio/industries/construction/fieldSections.ts` (new): the worksheet's 13 sections as they travel (RFI register,
  submittal register, inspection test plan, as-built redlines, delivery receiving, crew timesheets, permits and safety, progress
  claims, temporary works, offline package, offline synchronisation, daily site reports, punch list), and the fields that stay on
  this device: its name, what its storage holds (F-01), its field-copy state and its kept copies. A test holds that every
  worksheet field is in exactly one section or stays on the device, so a new field cannot be left out silently.
- `src/studio/industries/construction/fieldCopies.ts` (new):
  - `saveFieldCopy`. On a device that has not opened a field copy, it writes a field copy: every section plus each section's
    SHA-256, computed over stable JSON with sorted keys. On a device holding a field copy, it writes a return that carries the
    same base the copy was taken from.
  - `parseFieldCopyFile`. It refuses another project's copy, naming that project. It also refuses an unreadable file, a file
    whose sections are not this worksheet's, and a file whose values are not valid.
  - `openFieldCopy`. The copy's sections replace this worksheet's. Each of this device's own differing, non-empty sections is
    kept first.
  - `bringBackFieldCopy`. For each section:
    - the same on both;
    - changed only in the field (this device still holds the base, or a version already brought back from the same copy):
      taken;
    - changed only here: kept;
    - changed differently on both: this device's version stays in place, and the field copy's version is stored beside it as
      awaiting review.
  - `resolveFieldConflict`. Either choice keeps the other version, marked "not chosen". A conflict cannot be chosen twice.
  - `fieldSectionDifferences`. It lists what differs, field by field, in the worksheet's own words (for example "Task 1
    assignee").
- `constructionForm.ts`: this device's name, field-copy state, kept copies and exchange log. All have defaults, so older drafts
  open. Calculate reports each section waiting for a choice (`fieldCopies` in the result).
- `ConstructionDraftPanel.tsx`: at the top of Offline synchronisation:
  - the device's name;
  - Save a field copy, or Save the field copy to return it;
  - Open a copy from another device;
  - a sentence for each exchange;
  - for each conflict, a table with three columns (Where, This device, Field copy) and the buttons "Keep this device's version
    of ..." and "Use the field copy's version of ...";
  - the list of kept copies.

  The typed check stays below, as before.
- `ConstructionDraftResult.tsx`, `constructionIssueText.ts`, `constructionDrafts.css`: the result's Field copies section and
  sentence, and styles. The file picker reads as a button.
- `5dccf8ff`: the kept copies list said ", chosen <time>" for a version not chosen. It now says ", decided <time>". The browser
  run caught this; see "Defect found" below.
- `334d1641`: `node scripts/run-src-tests.mjs` failed at `e74c17ac`/`5dccf8ff`. The census in
  `src/studio/persistence/adversarialCancelFiles.test.ts` requires every file chooser to be registered with its parser and its
  hostile-file cover, and the new chooser was not.
  - The register now names `ConstructionDraftPanel.tsx`, which opens a field copy or its return, with parser `parseFieldCopyFile`
    and cover `constructionSyncForm.test.ts`. That file was claimed on the board, changed by one line, and released.
  - The parser refuses a file over 4,000,000 characters (`FIELD_COPY_MAX_BYTES`), and the panel checks the file's size before
    reading it.
- Tests: 8 new in the existing `src/studio/industries/construction/constructionSyncForm.test.ts` (15 in the file).
  - The eighth feeds this set of files and requires each refusal to be an Error in words, never in the parser's voice, with
    nothing polluted: empty, an open brace, null, an empty array, a number, a string, NUL bytes, a prototype-pollution attempt,
    wrong field types, a copy cut in half, and one byte over the size limit.
  - The existing empty-worksheet test in `constructionForm.test.ts` now expects `fieldCopies: null`.
  - No new test file.

## Tests first and red

- Written before the code: `unit/constructionSyncForm-red-before-fix.txt` (the file fails: `fieldSections.ts` did not exist).
- With the fix broken on purpose, so a return always takes the field copy's section (last write wins):
  `unit/constructionSyncForm-red-fix-broken.txt`. Three tests fail: the three-way outcome, choosing keeps the other, and the
  second return.
- The hostile-file test, written before the size limit existed: `unit/constructionSyncForm-hostile-red-before-fix.txt` (the file
  fails: `FIELD_COPY_MAX_BYTES` did not exist).
- Restored and complete: 15 of 15 (`unit/constructionSyncForm-green.txt`).

## Browser journey (`browser/f14-field-copies.mjs`)

Setup:
- Headless Chromium, desktop 1280x800 and tablet 834x1112.
- The two devices are two separate browser contexts in one browser: separate localStorage, IndexedDB and cookies, nothing shared.
- Input is Playwright locator clicks (trusted mouse events), typing, native select choices, the real download and the file
  input.
- Dev server 127.0.0.1:8137 from this clone at `334d1641` (`srcChanges` empty).
- Synthetic data typed in the run: RFI-1 "Slab edge detail" on drawing A-101 P2, punch task T1 "Patch wall", report DSR-1.

The journey:

1. Office:
   - The device is named "Office laptop". RFI-1 and punch task T1 (assigned to "Lee") are typed.
   - The project is handed to the tablet as a downloaded backup: Project > Backups > Save project backup > Download (3,544
     bytes).
   - Save a field copy downloads `field-copy.xray-field-copy.json`. Its 13 sections each carry their SHA-256.
2. Office, meanwhile: RFI-1's due date is set to 2026-11-05, and T1 is reassigned to "Lee (office)".
3. Site tablet (a fresh context):
   - Backups > Import backup > Review restore impact > Restore this snapshot and reload > Open workspace. The tablet holds the
     same project id.
   - Named "Site tablet". Open a copy from another device opens the field copy: "Taken from it: none. Already the same: 13
     sections." The backup carried the same worksheet.
4. Site tablet:
   - T1 is reassigned to "Sam (site)", and report DSR-1 is added with a work record.
   - Save the field copy to return it downloads `field-return.xray-field-copy.json`. Its base is the copy's base, byte for byte.
5. Office: Open a copy from another device, with the return. The office shows:
   - "Taken from the field copy: Daily site reports. Kept from this device: RFI register. Changed on both, both versions kept for
     your choice: Punch list. The same on both: 10 sections."
   - The punch list conflict shows one row: Task 1 assignee | Lee (office) | Sam (site).
   - The office's T1 still reads "Lee (office)". DSR-1 has arrived, and RFI-1 keeps 2026-11-05.
   - The office's stored draft holds the field copy's version ("Sam (site)") as awaiting review.
6. Office, Calculate: "1 section is waiting for your choice. 1 kept copy on this device." and "Punch list was changed differently
   on this device and in the field copy from Site tablet; both versions are kept until you choose one."
7. Office: "Use the field copy's version of Punch list". T1 now reads "Sam (site)". The kept copies list shows the field copy's
   version (chosen) and the office's own (not chosen), and the stored draft still holds "Lee (office)".
8. Office, after a reload: both kept copies are still listed and stored ("Lee (office)" and "Sam (site)"). Calculate: "No
   section is waiting for a choice. 2 kept copies on this device."

Result `browser/f14-field-copies.json`: **PASS**, 7 checks at each size, 16 captures, 0 browser errors. The two exchanged files
are kept in each run folder.

### Expected red

The same journey was run with the return always taking the field copy's section (last write wins), at `334d1641` with only that
line changed (`browser/f14-field-copies-expected-red.json`, captures under `runs-f14-field-copies-expected-red/`). It FAILS at step
5 on desktop, as it should. The broken build took "RFI register, Daily site reports, Punch list" from the field copy, showed no
conflict, and overwrote the office's RFI edit; `04a-office-brought-back-message.png` shows it. Source restored (`git status`
clean under `src/`).

### Defect found and fixed

The first green run's kept copies list said "a version not chosen, ..., chosen <time>". The harness was tightened first: it must
say "decided" and never "chosen" for a version not chosen. That run went red at `e74c17ac`
(`browser/f14-field-copies-before-decided-fix.json`). It was fixed in `5dccf8ff` and has been green since.

### Captures (all read)

- `runs/*/01-office-field-copy-saved.png`: the Offline synchronisation section with the device name, the two actions and "Field
  copy saved as a file from Office laptop."
- `runs/*/02-tablet-field-copy-opened.png`: the tablet, with "This worksheet is a field copy from Office laptop, taken at ..."
- `runs/*/03-tablet-return-saved.png`: "Return saved as a file from Site tablet. Bring it back on Office laptop ..."
- `runs/*/04a-office-brought-back-message.png` and `04-office-brought-back.png`: the exchange sentence and the side-by-side
  table.
- `runs/*/05-office-result.png`: the Field copies result, with 1 section waiting.
- `runs/*/06-office-chosen-kept.png`: the kept copies, chosen and not chosen, "decided ..." on both.
- `runs/*/07-office-after-reload.png`: after the reload, nothing waiting and 2 kept copies.

## Numbers checked by hand

An independent node script re-implemented the sorted-key JSON and the SHA-256 over the saved desktop files:
- All 13 sections of `field-copy.xray-field-copy.json` match their recorded base prints (punch list `150d39d517f7...`).
- The return's base equals the copy's.
- The sections the return changed from the base are exactly daily-site-reports and punch-list.
- The office changed rfi-register and punch-list. So the three-way outcome is: daily site reports taken, RFI register kept,
  punch list in conflict, and the other 10 the same. This is what the app showed.
- Both files are ASCII.

## Gates on `334d1641`

- `node scripts/run-src-tests.mjs`: 5248 tests, 5247 pass, 0 fail, 1 skipped. At `5dccf8ff` it had 1 fail, the file-entry census,
  which led to the `334d1641` fix.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 15 of 15 verified rows are current. Of 45 ticked rows outside the pricing package,
  44 are current and 1 is expired: F-02, by this branch's construction files. No ticked row lists
  `adversarialCancelFiles.test.ts`.

F-02 is expired again by this branch's construction files. Its journey was re-run on `5dccf8ff` and again on `334d1641`: PASS at both
sizes each time. The re-pin text is in `proof/growth/2026-10-29-field-F-02/README.md`.

## Limits (stated, not hidden)

- No live sync and no team storage. Copies are files that a person carries (download, then open on the other device). Nothing
  sends or receives them.
- Sections are compared whole. Two people editing different rows of the same section is a conflict for a person to resolve, not
  a merge. Their versions are both kept.
- Only the construction worksheet travels this way. The project itself moved to the tablet as a backup (Backups); the drawings,
  takeoff and other records are not compared.
- Device names are typed. A device that does not set one is "Unnamed device".
- Proved with two browser contexts in one headless Chromium, not two physical devices.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **F-14 Offline synchronization conflicts** - Conflicting field edits require review without losing either copy. State:
> partial (re-assessed 2026-10-29, w-field; Jev review pending). The construction worksheet travels between devices as a file. A
> field copy carries every section and its SHA-256; the other device opens it, works on it, and saves a return carrying the same
> base. Bringing the return back compares each section three ways. A section changed only in the field is taken, a section
> changed only here is kept, and a section changed differently on both is shown side by side (where, this device, field copy).
> Both versions are stored on the device until a person chooses; the version not chosen stays in the kept copies, after a reload
> too. Calculate says which sections wait for a choice. Proved with two separate browser contexts (office and site tablet, the
> project handed over as a backup) at desktop 1280x800 and tablet 834x1112 in headless Chromium with real events, 0 browser
> errors, 16 captures read, with a green run and an expected-red run (last write wins). The typed classification check remains.
> Remaining: no live sync and no team storage, so copies are files a person moves; sections are compared whole, not merged row
> by row; only the worksheet travels this way; not run on two physical devices. No standard is encoded, no qualified review has
> been done and Jev review is pending; no production, native or hardware claim. Code commit `334d1641`. Code:
> `src/studio/industries/construction/fieldCopies.ts`; `src/studio/industries/construction/fieldSections.ts`;
> `src/studio/industries/construction/syncConflicts.ts`; `src/studio/industries/construction/constructionForm.ts`;
> `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
> `src/studio/industries/construction/constructionSyncForm.test.ts`. Proof: `proof/growth/2026-10-29-field-F-14/README.md`.

## Review finding 11 (2026-10-29): the return's base is not trusted

Codex found that a return file's base hashes were trusted, so editing them could make the field's version win silently. This is
fixed in `d527f4f6` on `feature/field-review-fixes`. The issuing device records the base it gave out, and bringing a return back
compares each section with that record, never with the file's base. A mismatch is named, and with no record nothing is taken on
the file's word. The proof is in `proof/growth/2026-10-29-field-review-fixes/README.md`, which also has a forged-return browser
journey and its expected red on bdf0a98c. This journey was re-run unchanged on `3fe46217`: **PASS**, 7 checks at each size, 0 browser
errors (`browser/f14-field-copies-at-3fe46217.json`, captures under `runs-f14-field-copies-at-3fe46217/`; tablet
`04-office-brought-back.png` read).
