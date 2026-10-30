# Restore review, engine error words and CSV import lines through safeErrorText (Z-08, on screen, part 2)

w-assistant for the chief, 30 Oct 2026. Branch `feature/assistant-restore-review-redaction` in `C:\repos\xray-engine-w-assistant`, branched from
wave 32 `9d7f6deb4`. Jev review is pending: nothing here is approved, and no row is claimed verified.

Commits: `BackupRestoreReview` fix (`checkpoint: restore-review-h0`), six engine clients (`engine-errors-h0`), three CSV import boxes
(`csv-boxes-h0`), this proof package. Disk was 99 percent full: all browser runs and the suite ran with TEMP and TMP set to
`node_modules/.cache/w-tmp` inside the clone; that folder is emptied and removed at the end.

## 1. BackupRestoreReview.tsx

The restore review printed `failure.message`, each blocking issue, each impact row's message and each compatibility note raw. The conflict
sentences quote drawing and photo names: `Current original plan "<name>" is missing; a complete before-restore backup cannot yet be made.`
All four now go through `safeErrorText`. The review's own labels for stored records (`Original plan: <name>`) and the project names stay as stored.

- `src/studio/backupRestoreReviewRedaction.test.ts` (new, 2 tests): the real conflict sentence with a key-shaped name is cleaned and stays
  readable (an ordinary name is untouched); the four render sites use `safeErrorText` and none prints raw. Red first, green, red again with the file put back.
- Browser, `browser/restore-review-redaction.mjs` (headless, fresh profile per size, TEMP in the clone), 1280x800 and 834x1112: a valid synthetic SVG named
  `Quokka plans api_key=PlantedFileKey0123456789abcdef.svg` is opened; Project > Backups saves a backup (its original is present); the drawing's stored
  original is then removed from the browser's plan store (the device "lost" it); Inspect > Review restore impact reports the real conflict. The
  conflict line reads `Current original plan "Quokka plans api_key=[redacted]" is missing; a complete before-restore backup cannot yet be made.` and
  the key is not in its text or markup. `browser/restore-review-redaction.json`: PASS, 8 checks (4 per size), 2 captures.
  `browser/restore-review-redaction-red-conflict-raw.json`: the conflict list printing raw is red at both sizes (the line shows the key).
  Both green captures were opened: the conflict line is redacted; at tablet the "Referenced files" panel above shows the stored name
  `Quokka plans api_key=PlantedFileKey...svg` as stored (stored names are not cleaned, by design). The red run fails before its capture, so it has none.

## 2. Sweep: raw text from a file name, a provider or the network

Searched the render sites and the clients I had not checked: every `fetch` whose response body becomes an error, every message that interpolates
a file name, and every panel that sets a state from `failure.message`.

Fixed (the same way, test first, each red with the old code):
- **Local engine and route error words**, at the six places the client turns a response into an `Error`, so every screen that shows them is clean
  (the viewers and notices I wrapped last time already were; the other displays were not): `assistant/renderTool.ts` (render route `error`),
  `assistant/sourceGeometry.ts`, `cadView.ts` (the error and the `takeoffError` note), `liveWireframe.ts`, `planTrace.ts`, `wallFraming.ts`. A test in each
  client's own suite: an engine reply `{ error: "... api_key=PlantedEngineKey..." }` surfaces as `... api_key=[redacted]`. All six were red before and are red with the old file.
  The chat, layout, material-review, pricing-research and MCP clients were already clean (X-10/Z-08); `voiceTransport.ts`, `standardsLibrary.ts` and
  `McpConnectionButton.tsx` print fixed words only.
- **Electrical CSV import boxes** (`CsvImportBox.tsx`, `LoadScheduleImportBox.tsx`, `TestResultImportBox.tsx`): their result lines echo the chosen
  file's name (`importSourceName` strips the path and control characters, not credentials) and the text of rows. `src/studio/electricalImportRedaction.test.ts`
  (new, 4 tests): red first, green, each file red when put back. No browser run (I did not drive the electrical panels); covered by the unit and source tests.

Not changed, with the reason:
- `pricing/PriceBookPanel.tsx`: `parseError`, the "Import blocked until these lines are corrected" list and `session.error` print the thrown text, which
  can quote a price-sheet's file name and cell text. This is a real echo of file content, but a change to this file expires 14 ticked rows
  (see the earlier note on re-proving them), so I left it for your call. It is three one-line wraps.
- The industry draft panels under `industries/electrical`, `construction`, `quantity-surveying`, `hvac`, `plumbing`, `fire`, `structural` and `residential-building`
  (about 40 `setError(failure.message)` sites): messages are composed by the app from its own schemas, and from stored names; none reads a network
  body. Electrical ones sit in codex-b's files. They pass through the notices I wrapped only where they use `IntegrityNotice`.
- `ProjectLibrary.tsx`, `ProjectDetails.tsx`, `ProjectPlanSwitcher.tsx`, `ModelReviewControls.tsx`, `ModelFederationControls.tsx`, `SourceDrawingRegister.tsx` and
  `DocumentPreview.tsx`: messages quote the project, drawing or issue names the person stored, or thrown app text; shown as stored.
- The desktop (Tauri) routes: native evidence is needed, left as you said.
- Stored names (project, drawing, photo, backup, issue) wherever they are shown as the thing itself, such as headings, lists and the Referenced files panel.

## Gates (branch tip at the CSV commit; the proof commit adds only this folder)

- `node scripts/run-src-tests.mjs` with `backupRestoreReviewRedaction.test.ts` and `electricalImportRedaction.test.ts` added to a local copy of the manifest,
  restored byte for byte (SHA-256 `043180d293b883d2...` before and after): 5692 tests, 5691 pass, 0 fail, 1 skipped. Register those two files.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0. Planning suites: 34 of 34.
- `node scripts/proof-expiry.mjs`: 20 verified rows, 19 current, 1 expired (R-08). `--register`: 54 of 55 current; expired: **R-08 and B-10**, both because
  `src/studio/BackupRestoreReview.tsx` changed. The engine-client and CSV-box edits expire nothing. Not re-run (your call).

## Limits

- Redaction is by credential shape; stored names are shown as stored; an engine error that quotes a file's content without a credential shape is unchanged.
- The CSV boxes and the six engine clients are covered by unit and source tests, not a browser run.
- No production, native or customer-data claim.

## PROPOSED register wording

**Z-08** (stays partial; amend the earlier "remaining"): "The restore review's error, conflict, row and compatibility text, the words a local engine
or route returns in an error (render, source geometry, CAD view, live wireframe, plan trace, wall framing) and the electrical CSV import boxes' result lines
now replace credential shapes with [redacted]; browser run at 1280x800 and 834x1112 with a key in a drawing's name shows the restore conflict redacted, red when
it prints raw. Remaining: price-sheet import errors (PriceBookPanel) print the thrown text; stored names are shown as stored; as before."
