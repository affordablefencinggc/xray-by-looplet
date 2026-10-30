# Failure and status text on screen goes through safeErrorText (Z-08, on screen)

w-assistant for the chief, 30 Oct 2026. Branch `feature/assistant-on-screen-redaction` in `C:\repos\xray-engine-w-assistant`, branched
from the wave 30 tip `b2ad468e9`. Jev review is pending: nothing here is approved, and no row is claimed verified.

- Code commit `8649b7593`: the fix at 14 render sites, and `src/studio/onScreenRedaction.test.ts` (new suite).
- Test commit `21373d727`: the two SSR harnesses that compile panels by hand, and a rendered-markup test for each.
- The browser runs below ran against `8649b7593` (the code is identical at `21373d727`; only two test files differ), clean code tree.

## What was wrong (measured)

The support-report run showed the "Plan source needs attention" banner on Drawings > Sheets & files printing a refused file's name as
given: `Quokka Ridge Residence plans api_key=PlantedFileKey0123456789abcdef.pdf`. The Diagnostics Status tab passed the same error through
`safeErrorText`; the banner did not. A sweep of every place that prints a store error, a thrown message or a status line found the same
gap at 14 render sites (list below). Names the app stored for the person (project, drawing, photo and backup names) are NOT touched:
they are shown as stored; only failure and status text is cleaned.

## What changed

Each site below now shows its text through `safeErrorText` (credential shapes replaced by `[redacted]`, the rest of the message intact):

- `Studio.tsx`: `IntegrityNotice`, so every notice (Plan source, Source, Calibration, Trace, Project storage, Quantity state) at once; and the photo line in the right rail.
- `SpecificationPanel.tsx` (run specification error), `PhotoEvidencePanel.tsx` (photo evidence error).
- `SourceBuildingViewer.tsx`: the header line and the error box (document errors).
- `assistant/ConversationView.tsx`: the chat's failure line and the retry notice. `LiveAssistant.tsx`: the status line ("Saving <file name>..."). `assistant/NccLibraryPanel.tsx`: status and error.
- `ProjectBackups.tsx` (notice and error), `persistence/ProjectPortableArchive.tsx` (notice and error), `ProjectRecoveryNotice.tsx` (three messages and the download error).
- `CadViewScaleAction.tsx`, `PrintedScaleAction.tsx`, `SourceAreaEditor.tsx`: their errors.

NOT changed: `BackupRestoreReview.tsx` (its restore-review error and message) because w-lifecycle holds that file on the coordination board.
It prints `failure.message` raw; one line to wrap with `safeErrorText` once w-lifecycle releases it. Also not wrapped: `ProjectDetails.tsx`
(rename messages, which quote the project's own name) and the stored names themselves.

## Evidence

- `src/studio/onScreenRedaction.test.ts` (15 tests): the behaviour on a refused file's name (key piece replaced, rest intact, an ordinary
  name untouched), and per site that the file imports `safeErrorText` and shows its text through it. Written first: 14 of 15 red (no site
  had the import), then green. `tests/break-fixes.mjs` and `tests/break-fixes.json`: each of the 13 render files put back to its form at the
  wave 30 base, one at a time; every one turns the suite red (`Studio.tsx` two tests), files restored from git after each.
- `photoEvidencePanel.test.ts` and `specificationPanel.test.ts` (existing suites) compile the panels by hand in a temporary folder; they
  failed with "Cannot find module '../lib/credentialShapes'" once the panels imported it. Each now compiles that module beside the panel and
  gains a rendered-markup test that a key-shaped piece in the error is replaced; each of those goes red when its panel prints the error raw.
- Browser, `browser/on-screen-redaction.mjs`, headless, a fresh profile per size, real clicks and typing, 1280x800 and 834x1112. Per size:
  1. Open drawing with a file named `Quokka plans api_key=PlantedFileKey0123456789abcdef.pdf` whose bytes are not a whole PDF: the banner
     reads `... Quokka plans api_key=[redacted]: The PDF has no complete end marker and cannot be counted safely.`; the key is not in the
     banner's text or markup. A second refused file named `Ground floor plan rev B.pdf` is shown as it is.
  2. Project > Backups: a backup named `Before changes token=PlantedBackupKey9876543210fedcba` is saved; the notice reads
     `"Before changes token=[redacted]" saved and verified on this device.` The backup's own row below keeps the name as stored.
  3. A chat message to a stand-in provider (page.route on `/api/minimax-ai`) that fails with 502 and echoes a bearer token and a key: the
     failure line reads `upstream failure using Authorization: Bearer [redacted] and api_key=[redacted]`.
  - `browser/on-screen-redaction.json`: PASS, 10 checks (5 per size), 6 captures, 0 browser errors.
  - `browser/on-screen-redaction-red-banner-raw.json`: `IntegrityNotice` put back to print `message` raw: red at both sizes on the banner
    check (the banner shows `api_key=PlantedFileKey0123456789abcdef.pdf`). It fails before its capture, so it has none.
  - `browser/on-screen-redaction-red-backup-notice-raw.json`: the backup notice put back to raw: red at both sizes on the backup check
    (the notice shows `token=PlantedBackupKey9876543210fedcba`). Its two captures are the banner screen, redacted, from before the failing check.
  - Every capture was opened and looked at (6 green, 2 red). In the green ones the banner, the backup notice and the assistant's failure line
    show `[redacted]` with the rest of each message readable; at tablet the Live assistant floats over the lower right as before.
- The assistant failure line was already clean before this change (the transport redacts, X-10/Z-08); check 3 confirms nothing regressed
  and the new wrapper in `ConversationView.tsx` covers a failure text that does not come through the transport.

## Gates (branch tip `21373d727`)

- `node scripts/run-src-tests.mjs` with `onScreenRedaction.test.ts` added to a local copy of the manifest, restored byte for byte
  (SHA-256 `be19f2e76bbe69f6...` before and after): 5647 tests, 5646 pass, 0 fail, 1 skipped. Register `src/studio/onScreenRedaction.test.ts`.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0. Planning suites: 34 of 34.
- `node scripts/proof-expiry.mjs`: 20 verified rows, 15 current, **5 expired**. `--register`: 55 ticked rows outside the package, 47 current,
  **8 expired**. NOT re-run (the chief's call; each is a one-file render change that touches no behaviour those rows prove):
  - `ProjectBackups.tsx`: B-10, R-08. `SourceBuildingViewer.tsx`: R-01, R-02, R-05, R-07, R-08. `Studio.tsx`: T-01, T-09, D-02.
  - `SourceAreaEditor.tsx`: T-03, T-04. `ProjectRecoveryNotice.tsx`: X-02. `assistant/ConversationView.tsx`: X-12.
  - 13 rows in all. Avoiding the expiry would have meant leaving the leak in place at those sites.

## Limits

- Redaction is by credential shape: a short, hex-only or unlabelled secret passes (as for Z-08 and X-10). A long random-looking identifier
  that is not a credential can be replaced (a false positive); the message stays readable.
- Sites not reached by a browser run (photo, run specification, viewer, recovery, calibration, area, archive, NCC): covered by the
  source test, and by rendered-markup tests for the photo and specification panels only.
- `BackupRestoreReview.tsx` is still raw (above). Stored names are shown as stored.
- No production, native or customer-data claim.

## PROPOSED register wording (the chief decides)

**Z-08** (stays partial; add): "Failure and status text shown on screen is now cleaned like the Diagnostics Status tab: the 'Plan source
needs attention' banner and every notice in Studio.tsx, the run-specification, photo, building-viewer, recovery, calibration and area
errors, the assistant's failure, retry and attachment lines, the NCC library, and Project > Backups and Archive messages replace
credential shapes with [redacted]. Browser run at 1280x800 and 834x1112 with a key in a refused file's name, in a backup's name and in a
provider's echo: none shown; red when the banner or the backup notice prints raw. Code: `8649b7593`; proof:
`proof/growth/2026-10-30-on-screen-redaction/README.md`. Remaining: BackupRestoreReview's messages (held by w-lifecycle); as before."
