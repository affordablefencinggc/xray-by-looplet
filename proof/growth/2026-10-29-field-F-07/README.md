# F-07 Photos keep their camera's capture time, and phones and tablets can take them with the camera (w-field, 2026-10-29)

Requirement: **F-07 Photos, videos and geolocation** - Original media and capture context survive synchronization.

Before: partial (assessed 2026-09-10); remaining "there is no field capture path, and no geolocation, capture timestamp or original
media synchronisation." This package adds the field capture path on phones and tablets and keeps the capture time a photo carries.
Geolocation (the chief's call: later; it needs a new field in `src/studio/domain.ts`) and synchronisation (needs the account
service) are not done. The register status is the chief's call; nothing here claims verified, and Jev review is pending.

## What changed (code commits `84dbb135` and `7ee183d1`, branch `feature/field-f07-photo-capture`, on top of F-11 `a1cfb139`)

- `src/studio/evidence.ts`: `readJpegCaptureTime` reads a JPEG's EXIF block (APP1, either byte order) and returns DateTimeOriginal
  with OffsetTimeOriginal as an ISO time with that offset. A time without its offset is left unknown (the zone is never guessed), as
  are an impossible date, a malformed or truncated block and a photo with no EXIF; the photo still imports either way, and its
  bytes are never changed. `importPhotoFile` stores it as the photo's `capturedAt` (it was always empty before).
- `src/studio/PhotoEvidencePanel.tsx`: the card shows "Taken ..." on its own line when the time is known; the full SHA-256 line
  wraps inside the card (and in the photo viewer) instead of running past its edge (the defect seen in the F-05 captures); on a
  coarse pointer (phone, tablet) a "Take photo" button opens a picker of its own with `capture="environment"` (the rear camera),
  kept apart from choosing files; a mouse-driven desktop is not offered it.
- `7ee183d1`: the first browser run showed "Taken ..." running into the SHA summary on the same line; it now has its own line.
- Tests: 3 new in the existing `src/studio/evidence.test.ts` (14 in the file; a JPEG with an EXIF block is built byte by byte),
  2 new in the existing `src/studio/photoEvidencePanel.test.ts` (5 in the file). No new test file.
- Because F-04, F-05 and F-11 already use a stored photo's own capture time when none is typed, a photo taken on site now carries
  its time into those records.

## Tests first and red

- Written before the code: `unit/evidence-red-before-fix.txt` (1 fail) and `unit/photoEvidencePanel-red-before-fix.txt` (2 fail).
- Breaking the fix on purpose (the EXIF reader returning nothing): `unit/evidence-red-fix-broken.txt` (1 fail). Restored: 14 of 14
  and 5 of 5 (`unit/*-green.txt`).

## Browser journey (`browser/f07-photo-capture.mjs`)

Installed Chrome, headless, a fresh on-disk profile per run; desktop 1280x800 and tablet 834x1112 with a mouse, and a third run at
834x1112 with a touch screen. Dev server 127.0.0.1:8137 from this clone at `7ee183d1` (`srcChanges` empty). Fixture: a JPEG drawn by
the browser's own canvas (a plain synthetic image), with a synthetic EXIF block (2026:10:20 09:30:15, +10:00) inserted after its
start marker by the harness: 996 bytes, SHA-256 375c9422a245...

1. Mouse runs: Checks > Evidence & exports; no "Take photo" button is offered; the JPEG is added through "Choose site evidence
   photos". The stored photo's capture time is 2026-10-20T09:30:15+10:00 and its fingerprint is the SHA-256 of the bytes chosen; the
   card shows "Taken 2026-10-20T09:30:15+10:00" on its own line, and the SHA-256 line's right edge stays inside the card (measured).
2. Mouse runs: construction worksheet > Punch list, task T9 closed with Evidence 1 = the stored photo and no capture time typed
   (the field reads "optional: the photo's own time is used"). Calculate: "Task T9 was closed with stored photo
   Synthetic-door-exif.jpg (fingerprint 375c9422a245...), captured 2026-10-20T09:30:15+10:00."; no issues.
3. Touch run: the "Take photo" button shows beside the photo entry, and its picker carries `capture="environment"`. The camera itself
   cannot run in headless Chrome, so the same JPEG is handed to that picker: it is stored with the same capture time and fingerprint.

Result `browser/f07-photo-capture.json`: **PASS**, 2 checks at each of the three runs, 6 captures, 0 browser errors.

### Expected red

The same journey with the EXIF reader returning nothing (`browser/f07-photo-capture-expected-red.json`, captures under
`runs-f07-photo-capture-expected-red/`): **FAIL** at step 1 on desktop, as it should: the stored capture time was empty.

### Captures (all read)

- `runs/desktop-1280x800/02-photo-card.png`, `runs/tablet-834x1112/02-photo-card.png`, `runs/tablet-834x1112-touch/02-photo-card.png`:
  the card with "Taken 2026-10-20T09:30:15+10:00" on its own line and the full SHA-256 wrapped inside the card; the touch capture
  also shows "Add photos" and "Take photo".
- `runs/desktop-1280x800/03-worksheet-photo-time.png`, `runs/tablet-834x1112/03-worksheet-photo-time.png`: the punch list line with
  the photo's own time.
- `runs/tablet-834x1112-touch/01-touch-take-photo.png`: the empty Inspection photos panel with the "Take photo" button.
- The first run's capture showed "Taken ..." run into the SHA summary; fixed in `7ee183d1` and read again.

## Numbers checked by hand

- 2026:10:20 09:30:15 with +10:00 is 2026-10-20T09:30:15+10:00 (stored as written, not converted to UTC).
- 375c9422a245... is the first 12 hex digits of the SHA-256 of the 996 bytes the harness built, asserted equal to the stored value.

## Gates on `7ee183d1`

- `node scripts/run-src-tests.mjs`: 5183 tests, 5182 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register` (this clone's register, wave 5): 44 of 45 ticked rows current; the one expired is F-02,
  by the earlier construction branches in this stack, not by this one (its last re-pin is `9131a19c`; this branch changes none of
  F-02's files). The integration register at `e36bd114` was also searched: no ticked row lists `src/studio/evidence.ts`,
  `src/studio/PhotoEvidencePanel.tsx` or their tests, so this branch expires no ticked row.

## Limits (stated, not hidden)

- No geolocation is read or stored yet (it needs a new photo field in `src/studio/domain.ts`); no video is handled.
- Only a JPEG's EXIF capture time is read; PNG and WebP photos keep no capture time. A camera that records no offset gives no time.
- The camera picker is the browser's own (`capture="environment"`); it was shown and fed in headless Chrome, not run on a real
  device. Nothing synchronises photos between devices (no account service).
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **F-07 Photos, videos and geolocation** - Original media and capture context survive synchronization. State: partial
> (re-assessed 2026-10-29, w-field; Jev review pending). Photographs are kept as hash-bound originals linked to runs and gates
> (`bomContract.ts`, `PhotoEvidencePanel.tsx`). A JPEG's EXIF capture time (DateTimeOriginal with its offset) is kept with the photo
> at import and shown on its card, never guessed when the offset is missing; on phones and tablets a Take photo button opens the
> rear camera through its own picker; worksheet records that use a stored photo take its capture time. Proved at desktop 1280x800
> and tablet 834x1112 (mouse) and 834x1112 with a touch screen in headless Chrome, 0 browser errors, 6 captures read, with a green
> run and an expected-red run. Remaining: no geolocation or video; the camera was not run on a real device; nothing synchronises
> originals between devices (no account service). No standard is encoded, no qualified review has been done and Jev review is
> pending; no production, native or hardware claim. Code commit `7ee183d1`. Code: `src/studio/evidence.ts`;
> `src/studio/PhotoEvidencePanel.tsx`; `src/studio/evidence.test.ts`; `src/studio/photoEvidencePanel.test.ts`. Proof:
> `proof/growth/2026-10-29-field-F-07/README.md`.

## Review finding 8 (2026-10-29): a malformed EXIF offset leaves the time unknown, and the photo imports

Codex found that an offset such as +24:00 was kept, failed the photo record's own rule and made a valid photo be refused. This is
fixed in `3fe46217` on `feature/field-review-fixes`. An offset outside -12:00 to +14:00, or with minutes over 59, gives capturedAt
null, and the capture time is checked by the photo record's own rule before it is stored. The proof is in
`proof/growth/2026-10-29-field-review-fixes/README.md`. This journey was re-run unchanged on `3fe46217`: **PASS**, 0 browser errors
(`browser/f07-photo-capture-at-3fe46217.json`, captures under `runs-f07-photo-capture-at-3fe46217/`; desktop `02-photo-card.png` read:
"Taken 2026-10-20T09:30:15+10:00").

## Review finding 13 (2026-10-30): the whole offset is bounded

Codex found that the finding 8 fix bounded the offset's hour and its minutes separately, so +14:30 and -12:30 were still kept,
beyond the documented -12:00 to +14:00. Fixed in `1f08d79a` on `feature/takeoff-t02-axes`, folded into the T-02 and T-06 delivery
at the chief's request. The whole offset is bounded in minutes; +14:30, -12:30, +14:01, -12:01 and +14:59 leave the capture time
unknown and the photo still imports, while +05:45, +12:45, +13:45, -09:30, +09:30 and -03:30 are kept. Red, two breaks and green
are in `proof/growth/2026-10-29-t02-stretched-scans/finding13/`, described in that package's README. This journey was re-run
unchanged on `1f08d79a`: **PASS**, 2 checks at each of three sizes, 0 browser errors (`browser/f07-photo-capture-at-1f08d79a.json`,
captures under `runs-f07-photo-capture-at-1f08d79a/`; desktop `02-photo-card.png` read: "Taken 2026-10-20T09:30:15+10:00").
Proposed addition to the row: "an EXIF offset beyond -12:00 to +14:00 as a whole leaves the capture time unknown". Code commit
`1f08d79a`.
