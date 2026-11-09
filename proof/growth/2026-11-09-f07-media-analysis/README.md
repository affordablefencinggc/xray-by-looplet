# F-07 Photos, videos and geolocation: five photographs through a backup and a field copy, what survives and what the app never keeps (wk-ph01, 2026-11-10)

Requirement: **F-07 Photos, videos and geolocation** - "Original media and capture context survive synchronization."

The 2026-10-29 package (`proof/growth/2026-10-29-field-F-07/`) proved one JPEG: its EXIF capture time kept with its offset, shown on its card, used by a worksheet record, and the rear-camera button on a touch screen. This package does not repeat it.
It takes five photographs of different kinds (and two files that are not photographs) through the only two ways the app moves a project to another device, and says what each way carries. No application source was changed: `git diff -- src`
is empty before every run and after it (recorded in each evidence JSON as `source.changes` and `source.changesAfterRun`).

## Analysis first: which words of the row are demonstrated, and why (decided before anything was run)

1. **"Original media".** A photograph is stored byte for byte (IndexedDB) with its SHA-256 in the project record. Accepted: JPEG, PNG, WebP, up to 25 MiB; each is checked against its own signature. **Videos are not supported**: a video file is
   refused in words ("must be a JPEG, PNG, or WebP image"), as is HEIC (the default format of an iPhone camera). The file chooser's `accept` filter hides both from a person choosing files, so the refusal is reached by drag and drop or a mislabelled file
   (by code reading; I reached it with the chooser input, which does not enforce `accept`). So "media" in the row means photographs.
2. **"capture context".** What the record keeps beside the bytes: the capture time (EXIF DateTimeOriginal with OffsetTimeOriginal, JPEG only, never guessed: no offset, no time), the name, a typed caption, links to runs and gates, source, order. What it does not keep:
   **geolocation** (no field in the photo record; the EXIF GPS block is not read, and the card shows nothing of it) and anything else a camera records (make, orientation). A photograph with no capture time is shown on its card with no line at all (it is not said to be unknown); a worksheet record that
   uses it asks for a time to be typed.
3. **"synchronization".** There is no account service and no live sync. A project moves between devices in exactly two ways: a **project backup file** (the records and every referenced original, each checked against its SHA-256 when it is restored) and a
   **worksheet field copy** (the worksheet's 13 sections only). Whether media and capture context "survive synchronization" is therefore two questions: do they survive a backup restored on another device; and what does a field copy do with a photograph a worksheet record points at.
4. **Decision: proof only.** Nothing is false in what the app implements; the row's "Remaining" already says there is no geolocation and no video. The package measures what survives and what the app never keeps, and asks the owner about geolocation, video and the card's silence
   (OWNER-QUESTIONS).

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, branch `feature/proof-f07-analysis-1109` from integration `4f9f074b9` (merged with `fd17080d9`, no rebase). Dev server `vite dev` on 127.0.0.1:8122 started and stopped by me (chain 74528 > 82668 > 94568, created 2026-11-09 23:08:23 to 23:08:25; stopped after an identity check).
Installed Chrome headless, Playwright, one browser per run and one browser context per device (separate storage): the office, a fresh device and a tablet. Desktop 1280x800 and tablet 834x1112 (the viewport of every device in that run). Real locator clicks, typing, native
select choice, the real file chooser input and real downloads; files saved by one device are carried to another by the script, standing in for a person. Nothing installed. Synthetic images only (drawn by the browser's canvas), synthetic EXIF written by the script, no customer photograph.
This journey reads no keyboard focus, so the dev server is sufficient (wave 135's method rule on focus after a dialog closes does not apply).

`browser/f07-media-sync.mjs` (SHA-256 `00897099815b3b809bc7ef1a573c6112e0c364bb749c3d033f78041be27a529e`, recorded in every evidence JSON; the green run and all four red runs use that one file).

The journey, per size:
1. The office types a device name (a real save), and a backup is saved and downloaded **before any photograph exists** (the "early backup").
2. Five photographs are built in the script and chosen in one go through the real photo chooser: `Synthetic-door-exif.jpg` (EXIF 2026:10:20 09:30:15, offset +10:00); `Synthetic-no-offset.jpg` (EXIF date and time, **no offset tag**); `Synthetic-tagged.jpg` (EXIF 2026:10:21 14:05:00, offset -05:00, **and a GPS block**:
   10 N, 20 E, a place of no customer); `Synthetic-detail.png`; `Synthetic-view.webp`. Then, one at a time, a video (`Synthetic-clip.mp4`, video/mp4) and a HEIC image (`Synthetic-shot.heic`, image/heic). A caption is typed on the first photograph.
3. The worksheet: task T8 is closed with the photograph that has no capture time as its evidence (Calculate asks for a time), the time is typed; task T9 is closed with the first photograph and no time typed (its own time is used).
4. A **final backup** (photographs and worksheet) is saved and downloaded; the worksheet's **field copy** is saved and downloaded.
5. A **fresh device** restores the final backup: its records, the original bytes read back through the app's own photo store and fingerprinted, its cards and its worksheet are read.
6. A **tablet** restores the early backup (no photographs), opens the field copy, and calculates the worksheet.

Expected values are literals computed in the file from the bytes it built and the EXIF strings it typed (SHA-256 and size of each photograph, the capture time each EXIF string must give); nothing is read back from the app for an expectation. A dependency table (`DEPENDS`: which check depends on which layer: the EXIF
reader, the stored drafts, the field copy's photo reference) wrote the predictions (`browser/predict.txt`, committed before any run); each break names its layer, and a check is predicted red when they meet.

12 checks per size: the five records (name, type, size, SHA-256, capture time, caption) from what was imported; the two refusals' exact sentences and that five photographs are stored; the cards (a "Taken" line only where the time is known); an observation that no location is kept or shown (the record's 14 keys, none about a place; no location word on the cards); an observation that a photograph with no
capture time makes Calculate ask for one; the worksheet's own-time sentences; on the fresh device the same records, the same original bytes (size and SHA-256 of each), the same cards, the same worksheet sentences; the field copy carries the photo references and no photograph; the tablet says the photographs are not there.

## Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Outcome |
|---|---|---|---|---|
| Green `browser/green.json` | **12/12** | **12/12** | 0 | PASS; `changesAfterRun` "" |

**Four one-line breaks, each confirmed red exactly as predicted, identical at both sizes**, source restored byte for byte (SHA-256 and git blob equal to HEAD), `git diff --stat -- src` empty afterwards, 0 browser errors:

| Variant | The one-line break (file) | Predicted = observed, both sizes | Checks red |
|---|---|---|---|
| `exif-reader-reads-nothing` | the EXIF reader returns no capture time for any photograph (evidence.ts) | CONFIRMED | fresh-cards, fresh-records, fresh-worksheet, cards, import, worksheet (6 of 12) |
| `offset-ignored` | the EXIF offset is replaced by +00:00 when the capture time is built (evidence.ts) | CONFIRMED | fresh-cards, fresh-records, fresh-worksheet, cards, import, worksheet (6 of 12) |
| `backup-drops-drafts` | a project backup no longer captures the industry drafts (projectBackupStorage.ts) | CONFIRMED | fresh-worksheet (1 of 12) |
| `field-copy-drops-the-photo-reference` | a saved field copy writes every photo reference blank (fieldCopies.ts) | CONFIRMED | copy-reference, tablet-says-so (2 of 12) |

Check names are shortened (`fresh-records` is `backup-then-fresh-device-same-records`, `copy-reference` is `field-copy-carries-the-reference-not-the-photograph`, and so on; the full ids are in each JSON).
One check is red under no break, by design: `backup-then-fresh-device-same-original-bytes` (no break reaches the bytes; by code reading the backup builder and the restore both verify every photograph against its SHA-256, so a break that corrupted an original would stop the backup or the restore before this check; not tried). It is a positive check that failed nowhere, not a break-tested one.

## The figures (from the inputs)

| Photograph | Bytes | Capture time the camera recorded | What the app stores and shows |
|---|---|---|---|
| Synthetic-door-exif.jpg | 989 | 2026:10:20 09:30:15, offset +10:00 | 2026-10-20T09:30:15+10:00, "Taken ..." on the card |
| Synthetic-no-offset.jpg | 1,021 | 2026:10:21 08:00:00, no offset | none (never guessed); no line on the card |
| Synthetic-tagged.jpg | 1,168 | 2026:10:21 14:05:00, offset -05:00, GPS 10 N 20 E | 2026-10-21T14:05:00-05:00, "Taken ..."; no location anywhere |
| Synthetic-detail.png | 271 | none (PNG) | none |
| Synthetic-view.webp | 606 | none (WebP) | none |

The SHA-256 of each (in `browser/green.json`, `runs[].found.fixtures`) is asserted equal to the stored record's on the office and on the fresh device, and equal to the SHA-256 of the bytes read back from the device's own photo store (size and hash, five of five on the fresh device). The field copy is 4,634 bytes: the check asserts it carries the two photo ids, no key named bytes, base64 or data, and no 80-character slice of the first photograph's base64. Photographs that the app refuses: the video and the HEIC image, each with "NAME must be a JPEG, PNG, or WebP image." and nothing stored (five photographs after both).

## Observations (not fixed)

1. **A backup carries the photographs and their capture time; a field copy carries neither.** Restored on a fresh device the five originals are byte-identical (SHA-256) and the records are equal, so media and capture time survive a backup. A field copy writes only the worksheet: a punch task's evidence row holds the photo's id (and, in a worksheet where it was typed, a capture time), so
   the tablet that restored the early backup opened the copy and said, for each task, "Task T9's evidence photo Synthetic-door-exif.jpg is no longer in the project, so it is not counted as evidence." and "Task T9 is marked closed, but none of its evidence counts, so it is counted as open." The reference arrives and the photograph does not. To get the photographs the tablet needs a project backup restored on it.
2. **Geolocation is never kept as a field.** The GPS block of `Synthetic-tagged.jpg` is inside the original bytes (the fixture contains the GPS IFD pointer; the bytes are SHA-256-identical after the restore), so it survives as bytes, but the app never reads it, stores it as a field, shows it, links it to a drawing position or carries it in a field copy. The record has 14 keys and none of them is a place.
3. **A photograph with no capture time is shown with no line.** The card says nothing; there is no "capture time unknown". The worksheet is the place that says: a task closed with such a photograph makes Calculate refuse ("Evidence 1 capture time: enter the date and time with its time zone, like 2026-10-20T09:30:00+10:00."), the evidence field's label changes (it loses "optional: the photo's own time is used"), and only a typed time lets the record count. The time is never guessed from the file, the clock or the offset.
   One of the five photographs carries an EXIF time that the app discards: the JPEG with a time and no offset (an old or simple camera).
4. **The capture time exists for JPEG only.** A PNG or WebP photograph has no time on its card even if a camera wrote one (the reader is `readJpegCaptureTime`). iOS and Android cameras write JPEG or HEIC; HEIC is refused (the first sentence of the analysis); whether a phone's picker converts HEIC to JPEG for this chooser was not tested.
5. The "Photo evidence needs attention" notice from a refusal stayed above the cards while a caption was typed (seen in the first capture: the HEIC message above five stored photographs); when it clears was not tested.

## Which captures I opened, and which I only relied on

Final runs, **opened**: green tablet `02-office-photo-cards` (five cards; "Taken" lines on the first and third only; the HEIC notice above them), green desktop `05-tablet-says-the-photographs-are-not-here` (the four sentences), and the red `runs-expect-red-exif-reader-reads-nothing` desktop `04-fresh-device-photo-cards` (the fresh device's first card with no "Taken" line).
**Not opened:** every other capture (green desktop 02 and 04, tablet 04 and 05, the other red captures); for them the checks in the JSON are the evidence. Captures are kept lean: green 3 per size, red 2 per variant (desktop only); the package is about 1.8 MB.

## What went wrong on the way (kept, not hidden)

- The first desktop debug pass failed two checks, both my harness's: the location check matched the word GPS in my own fixture's file name (`Synthetic-with-gps.jpg`, now `Synthetic-tagged.jpg`), and I had written the expected sentences in a different order from the one the page lists them in. My first attempt to fix both did not apply (a patch script that threw), and the full loop ran once on the unfixed harness: it passed 10 of 12 and its four break runs were "not confirmed" only on those two checks (the other predictions matched). Those runs were deleted and are not evidence; the harness was fixed by hand, committed, and the whole loop re-run. The evidence above is from that re-run only.
- Nothing else: the other ten checks and the four breaks passed at the first run of the fixed harness. (As for F-14, "passed first time" is not "not checked": each of the expectations is a literal fixed before the run, and each break turns its predicted checks red.)

## Limits (not verified)

- Headless installed Chrome on a development server, three browser contexts in one browser; not a phone, not a camera, not two physical devices. Desktop 1280x800 and tablet 834x1112 only; **no phone-size look** (the multi-view device frame cannot host this app headless).
- The EXIF is mine (a small hand-built block); a real camera's EXIF (MakerNotes, thumbnails, maps of tags) was not read. The images are drawn by the canvas, 271 to 1,168 bytes; a 25 MiB photograph, many photographs, and the size of a backup were not tried.
- The video and HEIC refusals were reached with the chooser input (which does not enforce `accept`); a person's picker would not offer them. Whether a phone's picker converts HEIC to JPEG was not tested.
- Not driven: a photograph linked to runs and gates across a backup; removing a photograph; a photograph in a document workspace other than the active one; the desktop (Tauri) source; the DSR attachment and the F-11 observation closing photo (the same rule as the punch evidence, covered by the 2026-10-29 photo-bytes package).
- Jev review is pending; no standard is encoded; no production, native or hardware claim.

## Tests to register

None. No application source or test suite was added or changed.

## Rows that would expire

None: no source file was edited. For information (files the breaks touched temporarily, restored byte for byte): `src/studio/evidence.ts` is listed by B-13 and F-07 (both unticked); `projectBackupStorage.ts` by R-12 and R-08; `fieldCopies.ts` by F-14 (unticked). `proof-expiry --register` on the committed tip is in the delivery message.

## OWNER-QUESTIONS (for Daniel; the chief numbers them)

1. Geolocation: is a photograph's place wanted (read from the EXIF GPS block, shown on the card, kept in the record and carried in a backup)? Today the GPS block survives only as bytes inside the original and nothing reads it. If wanted, is it a privacy question (a card or an export would show where a photograph was taken)?
2. Video: is it wanted at all (the row says "videos")? It would need a size limit far above the 25 MiB a photograph is held to, a type check, and a decision about backups (a backup carries every original).
3. Should a photograph card say "capture time unknown" when there is none, rather than show nothing? (Today only the worksheet says it, and only when a record needs the time.)
4. A field copy carries a photograph's id but not the photograph, so a tablet without the project's photographs counts the task as open and says so. Is that the intended edge of "survive synchronization", or should a field copy bring the photographs a worksheet record points at (a size question)?
5. Does a PNG or WebP photograph need a capture time from its own metadata (EXIF in PNG or WebP), or is JPEG-only enough? And is HEIC (the iPhone default) to be accepted or converted?

## Proposed register wording (not applied; the chief edits the register)

State stays **partial**. Add after the 2026-10-29 sentences: "Second journey, 2026-11-10 (wk-ph01, `proof/growth/2026-11-09-f07-media-analysis/README.md`): five synthetic photographs (a JPEG with an EXIF time and offset, one with a time and no offset, one with a time, an offset and a GPS block, a PNG and a WebP) imported through the photo chooser, a video and a HEIC image refused in words, tasks closed with them in the worksheet (a photograph with no capture time makes the worksheet ask for one), then a project backup restored on a fresh device (every original byte-identical by SHA-256, the same records and capture times, the same worksheet result) and the worksheet's field copy opened on a tablet restored from a backup taken before the photographs (the copy carries the photo ids only; the tablet says the photographs are not in the project and counts the tasks as open); at 1280x800 and 834x1112 in headless Chrome, 0 browser errors, 12 checks per size, four one-line breaks each red as predicted. Remaining: there is no geolocation field (a GPS block survives only as bytes inside the original), no video, a capture time only for JPEG with an offset, a card with no capture time says nothing; a field copy brings no photographs; not a real camera or phone; Jev review pending."

Pin: Code commit `f19ef3122633efae6888dcf1e757ff35e108284d`. Code: `src/studio/evidence.ts`; `src/studio/PhotoEvidencePanel.tsx`; `src/studio/domain.ts`; `src/studio/projectBackup.ts`; `src/studio/workspaceRestoreStorage.ts`; `src/studio/projectBackupStorage.ts`; `src/studio/industries/construction/fieldCopies.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/constructionIssueText.ts`. Re-proof: proof/growth/2026-11-09-f07-media-analysis/README.md.
