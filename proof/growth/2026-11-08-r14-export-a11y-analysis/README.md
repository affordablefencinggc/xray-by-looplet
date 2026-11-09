# R-14 Image/video export and accessibility: "Output is legible and controls support keyboard operation." Drift run and a new journey on the outputs not walked before (wk-r14, 2026-11-08)

PROOF AND ANALYSIS ONLY. No source, register, manifest, package.json or older harness was edited; every temporary source break was restored byte for byte (blob hashes in `new-journey/breaks-run.txt`) and never committed.
Branch `feature/proof-r04-r14-1108`, my clone `C:/repos/xray-engine-w-services`. Dev server 127.0.0.1:8121, headless Chromium, desktop 1280x800 and tablet 834x1112, real key presses (phone 390x844 as a look only), one browser job at a time.
No file of R-14's Code list changed during these runs: the last commit that touched any of them is `4ce0b418e` (the framing restore fix).

## 1. Short answer

- The row stays **partial**, and nothing I ran contradicts its sentence. The older proofs still hold on the tip (section 2), and a new journey walks the three outputs the 2026-11-06 package listed as "not walked": the Prepared reconstruction's PNG, the recorded-view PNG variant of it after a RELOAD, and the render brief JSON (section 3). All by keyboard, 55 of 55 checks per size.
- What keeps it partial is what the register already says and I did not change: no video export (the owner's reading of the title), no real screen reader (accessibility tree only), the electrical SVG not walked, a designed model's PNG still named `<name>-reconstruction.png`, the sheet label overprinted by a wall, two dead export code paths. No source change is needed by anything I found; none is proposed here.

## 2. Drift: the unchanged older harnesses on the tip (said plainly)

`browser/` holds the 2026-11-06 package's harness (`r14-export-a11y.mjs` with its four journeys and helpers), codex-b's keyboard walk (`r14-keyboard-walk.mjs`) and the 2026-11-07 Discard journey, all `cmp` identical to the originals; `fixtures/` the three committed render fixtures.
- **A missing generated file, not drift of the app.** The first run of `r14-export-a11y.mjs` stopped at once (`drift/export-a11y-attempt1-missing-fixture.log`): `ENOENT ... fixtures/render-noise-large.png`. That 6.7 MB noise PNG is made by `browser/make-png-fixture.mjs` and was never kept (the 2026-11-06 README says so). I ran the generator: SHA-256 `deb5abb2cf760638f9c8f091a1faa0a9d4d6a8af9afcbfa7bebde9d8615f6545`, the hash the 2026-11-06 README recorded, and `render-fixture.png` came out identical to the committed one. After that: **426 of 426 checks, 0 failed (213 per size)**, the same count as 2026-11-06 (`drift/r14-green.json`, `drift/export-a11y.log`).
- Keyboard walk of the three 3D canvases: **126 of 126** (63 per size), PASS, unchanged count. Discard journey (the Render page's Discard by keyboard, focus and status sentence): **24 of 24**.
- I did not re-run the 2026-11-06 package's eleven expected-red runs; the harness is unchanged and no listed file changed since.
- The 6.7 MB downloads of the noise case are not kept in this folder (deleted after the run, as in the original package).

## 3. The new journey: the outputs not walked before, by keyboard, with a reload between recording and restoring

`browser-new/r14-recorded-exports-journey.mjs`, the bundled Ruffles Prepared reconstruction. Every control is reached by Tab or Shift+Tab and pressed with Enter; the PNGs are read by the package's own reader (every chunk CRC, no shared code with the app) and by Pillow 12.3.0 (already installed, nothing installed); the brief is parsed and compared with the view recorded.
- **A** the canvas by Tab (role application, a name, a keyboard description); Download model PNG reached by Tab from the canvas (12 presses), focus indicator, Enter: `residential-ruffles-seeka-reconstruction.png`, 620x426, the canvas width, the model where the canvas had it (box equal), not blank (7.6 percent of the canvas), a 66 px footer with 4,083 text pixels and no recorded note.
- **B** the canvas orbited and zoomed by keys; the "Show or hide parts" row opened and the Column chip pressed from the keyboard ("hidden: 1 kind"); on the Render page the Snapshot note reached by Tab (26 presses), a note typed, Record camera reached by Tab and pressed with Enter: the record holds the note and the hidden set, and a status line says "Model camera recorded".
- **C** Download local brief reached by Tab (2 presses), focus indicator, Enter: `xray-render-brief-sheet-1.json`, 3,554 bytes, 155 lines, indented, valid JSON, ASCII only: `kind` `xray-local-render-brief`, `renderStatus` `unavailable`, `provider` null, the sentence "contains no generated image and makes no geometry-verification claim", the source SHA-256 (equal to the recorded view's), the camera equal to the recorded camera, the note and the hidden set (`["kind:column"]`) inside `modelView`.
- **D** a RELOAD; Restore camera in Model reached by Tab (27 presses from the top of the Render page), offered, focus indicator, Enter: the Column chip is hidden again ("hidden: 1 kind"); Download model PNG by keys: `...-recorded-view.png`, 620x458, the canvas width, the model where the canvas had it, a 98 px footer with 5,044 text pixels whose text carries the recorded note; **D2** the brief again after the reload: the same checks and `modelView` equal to the brief before the reload.
- **E** the accessibility tree (read through the DevTools protocol): Record camera, Restore camera in Model and Download local brief are named, focusable buttons, Snapshot note a named textbox.
- Result: **PASS, 55 of 55 per size at 1280x800 and 834x1112**, 0 browser errors; phone 390x844 look only: 55 observations, 0 notes (`new-journey/`).
- **Expected red** (`browser-new/run-breaks.sh`; predictions written and committed BEFORE any red run: `browser-new/predictions-r14-recorded-exports.md`), one line each, both sizes, each restored byte for byte:

| Break (file, line) | The one change | Red | Against the predictions |
|---|---|---|---|
| brief-camera-dropped (`RenderStudio.tsx` 79) | the brief's `camera` is null | C and D2 `brief-camera-is-the-recorded-camera` (2) | exact |
| brief-set-dropped (`RenderStudio.tsx` 80) | the brief's view says nothing is hidden | C and D2 `brief-carries-the-note-and-the-set` (2) | exact |
| recorded-png-keeps-the-plain-name (`SourceBuildingViewer.tsx` 729) | the recorded-view PNG is named `-reconstruction.png` | D `file-is-named-for-what-it-is` (1) | exact; the note check stayed green as predicted |
| brief-not-tabbable (`RenderStudio.tsx` 147) | `tabIndex={-1}` on Download local brief | 6: C and D2 `download-local-brief-is-reached-by-tab` and `...-shows-a-focus-indicator`, C `stage-completed`, D `stage-completed` | 4 predicted, all red; two more red that I had not listed (the focus-indicator checks that follow the failed Tab step); the "either" `E:ax-button-download-local-brief` stayed GREEN |

  The last row's "either" is a finding: the accessibility tree still reports a button with `tabindex="-1"` as focusable (it can take focus from a pointer or a script), so the tree alone cannot show that a control is skipped by Tab; the Tab walk is what shows it. Both are in the journey.
  A harness defect, fixed before any run that mattered: the first trial read the recorded view through a bare `import()` of the app's module, which after the dev server's hot updates can be a second instance with no state (five checks red with "undefined" in their text); the journey now asks every URL the page loaded for it (`fromAppModule`), as in the R-04 journey.

## 4. Observations (none fixed)

1. The exported PNG's footer names the source, the "not for construction" line and (after a restore) the note, but does not say that any parts were hidden; the brief JSON does carry the set (`modelView.visibility.hidden`) but as a machine key, not a sentence. A reader of the PNG cannot tell a hidden set from a model without those parts. Owner question below.
2. The note in a recorded-view PNG reads "Recorded view note: <the note>"; mine began with "R-14 recorded view note:", hence the doubled wording in the capture (my text, not the app's).
3. The accessibility tree's `focusable` is true for a tab-skipped button (above).
4. Still as the register says and not re-tested here: no video export; no real screen reader; the electrical single-line SVG (reachable only inside the electrical panel, a topic of the N rows) not walked; a designed model's PNG downloads as `<name>-reconstruction.png`; the sheet label "Ground" is overprinted by a wall in the sheet export; the two dead export code paths (Studio.tsx "Save still", FloorConstructionStudio capture).

## 5. What I opened and what I relied on

Opened (images): `new-journey/exports/green/desktop-1280x800-A.png` (the reconstruction export: the model, a footer with the file name, the "Curated approximate reconstruction / ... / not for construction" line and the source SHA-256, all legible); `new-journey/exports/green/tablet-834x1112-D.png` (the recorded-view export after the reload: the restored camera and the footer with the note); `new-journey/runs/green/tablet-834x1112-E-render-page.png` (the Render page after the brief download: "Camera brief Recorded", the status line "Local camera/reference brief downloaded.", the buttons and the note in the record card); `new-journey/runs/green/desktop-1280x800-D-restored-after-reload.png` (the viewer after the restore). The brief JSON itself I read through the journey's checks and the first lines of the check output, not as a file in an editor.
Not opened: the other captures and exports of the new journey, the break runs' captures, and the 2026-11-06 harness's 54-odd captures (`drift/runs`, `drift/exports`); they rest on the checks and on the byte readers. Captures are filed in the screenshot library under R/R-14/2026-11-08 (label `r14-recorded-exports`).

## 6. Source changes and the rows they would expire

None needed. If the owner asks for the designed model's PNG name to change, or for the footer or brief to say what is hidden: `SourceBuildingViewer.tsx` (rows.mjs R-01, R-02, R-07, R-08; register R-05 too; R-14 stale) and, for the brief, `RenderStudio.tsx` (R-07, R-08; R-14 stale); the map is `proof/growth/2026-11-08-r04-saved-views-analysis/expiry/code-list-rows.out.txt`. Expiry on the committed tip, both methods: 25 of 25 verified rows current and 75 of 75 ticked rows current (`.../expiry/proof-expiry-on-the-committed-tip.txt`); R-14 and Q-02 read stale as partial rows, as before.

## 7. Owner questions (unnumbered, for the chief to number)

1. Should an exported PNG or a render brief say, in words, that parts were hidden (the saved set), so that a reader of the file alone can tell?
2. Still open from the register: does R-14 need a video export; is the accessibility tree enough or should a person run a real screen reader on the Render page and a 3D canvas; should a designed model's PNG keep the name `<name>-reconstruction.png`; delete the two dead export code paths or leave them.

## 8. Limits

Development server, headless Chromium, desktop and tablet (phone look only), the bundled Ruffles sample and synthetic fixtures; "legible" is judged by structure (decodes, size, the model where the canvas had it, footer text pixels, the footer text) and by eye on the files opened, not by a typographic standard; no real screen reader; the provider routes of the 2026-11-06 package are synthetic; no production, native or hardware claim; Jev review is pending and this is not an approval.

Pin: Code commit `4ce0b418e60c96342938a3da31f8406f3eb11c00`. Code: `src/studio/RenderStudio.tsx`; `src/studio/SiteImport.tsx`; `src/studio/siteVisualisationFile.ts`; `src/studio/siteVisualisationFile.test.ts`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/SourceModelViewer.tsx`; `src/studio/architect/Architect3D.tsx`; `src/studio/architect/designImage.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/sheetImageExport.ts`; `src/studio/orbitKeyboard.ts`; `src/studio/assistant/renderTool.ts`; `src/studio/canvasBlank.ts`; `src/studio/modelExportFooter.ts`. Re-proof: proof/growth/2026-11-08-r14-export-a11y-analysis/README.md.
