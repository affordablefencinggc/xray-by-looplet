# Q-12: a file that is not a backup, opened through Import backup, is refused in plain words

No register row is ticked by this work. Invented files only (a shopping list saved as .json, a JSON settings file, an empty file). Development server and headless Chromium only; no production, native or customer-data claim. Jev review is pending and no approval is claimed.

## What was wrong (measured)

w-storage's Q-12 re-assessment (2026-10-28, `proof/growth/2026-10-27-storage-proof/README.md`) left five named items. One of them was: "the backup import dialog shows the JSON parser's sentence for a non-backup (ProjectBackups.tsx claimed; patch ready)". This lane now holds `ProjectBackups.tsx`. Before this fix, a text file named `.json` gave `Unexpected token 'm', "milk, brea"... is not valid JSON` (the red run below shows it on screen).

## What changed

- `src/studio/projectBackup.ts`: `backupImportProblem(error)` turns the refusal into words:
  - Not JSON: "This file is not an X-Ray backup package (it is not a backup file). Nothing was imported and your backups are unchanged."
  - JSON that is not a backup: "This file is not an X-Ray backup package X-Ray can read (it does not match the backup format). Nothing was imported and your backups are unchanged."
  - A refusal that is already a plain sentence is kept, for example "Backup exceeds the 200 MB package limit." or the older-format sentences.
- `src/studio/ProjectBackups.tsx`: Import backup uses it.
- Tests (inside the existing `src/studio/projectBackup.test.ts`, no new test file): five tests cover a text file, a JSON non-backup, an empty file, a plain refusal kept as it is, and four hostile inputs that must never show the parser's words (`Unexpected`, `JSON`, `token`, `position`, `Zod`, `expected`). They failed before `backupImportProblem` existed.

## Evidence

`browser/q12-backup-import-refusal.mjs <base url> [--expect-red] [--viewport=desktop|tablet]`, headless Chromium, fresh profile, 1280x800 and 834x1112, real clicks and the real file chooser.

- First one real backup is saved ("Kept backup Q-12"), so the library has something in it. Then Import backup is used three times: `shopping-list.json` (text), `settings-export.json` (`{"hello":1,"theme":"dark"}`) and `empty.json`.
- At both sizes, each file is refused with exactly the sentence above, and no import review opens. The backup library holds 1 backup before and 1 after, read from the app's own backup database.
- Green at `2cd5f5a2`: `browser/q12-backup-import-refusal.json` (PASS, 2 viewports, 4 captures, 0 browser errors; the dev server was started directly with Vite, sign-in on, and its 404 session call is filtered as "Failed to load resource").
- Red (the old import path put back in `ProjectBackups.tsx`; the JSON's `source.changes` names it): `...-red-desktop.json` and `...-red-tablet.json`, each FAIL at "shopping-list.json is refused in plain words", with the screen showing `Unexpected token 'm', "milk, brea"... is not valid JSON`.
- Captures read (4 green, 2 red):
  - green 01: the text file refused, with Kept backup Q-12 still listed under Active (1);
  - green 02: the JSON non-backup refused;
  - red 01: the parser's sentence on screen.
  - All at both sizes.

## Limits

The other four items w-storage named stay open:
- a Stop pressed while an assistant edit tool is running has no Node test (assistant lane);
- the assistant's attachment import and the NCC library import store a file before validating it (assistant lane);
- a signature-only DWG, DXF or SVG is accepted as a drawing (owner question);
- the material scan and AI review cancel guards are pinned by source text.

The portable archive import (`ProjectPortableArchive.tsx`, not claimed here) was not changed.

## Proposed register wording (append to Q-12)

The backup import dialog's refusal of a file that is not a backup is now in plain words: "This file is not an X-Ray backup package (it is not a backup file). Nothing was imported and your backups are unchanged." (or "... X-Ray can read (it does not match the backup format) ..."). Before, it showed the JSON parser's sentence. In a real browser at both sizes, a text file, a JSON settings file and an empty file were each refused in those words, with the library's one backup kept; the red run with the old path shows `Unexpected token ...`. Code commit `2cd5f5a2`; proof `proof/growth/2026-10-29-q12-backup-import-refusal/README.md`. Remaining: the other four items of 2026-10-28 (assistant Stop test, assistant and NCC imports storing before validating, signature-only CAD files, cancel guards pinned by source text). Remains partial.

## Gates

As for B-09 at the same tip (`proof/growth/2026-10-29-b09-complete-restore/README.md`, Gates).
