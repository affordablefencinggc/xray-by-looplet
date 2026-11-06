# R-14 Image/video export and accessibility: analysis first, then proof (wk-r14, 2026-11-06)

Acceptance sentence, read on its own: "Output is legible and controls support keyboard operation."
Row title: "Image/video export and accessibility".
Branch feature/proof-r14-q02-1106, from integration b16dee271. Dev server 127.0.0.1:8121, started and stopped by this worker.
Code commit (H0) 9cb3cd86c254056acdb4eeac13e5f9cc706c3312: the only source change of this work (see section 4).

## 1. Analysis (written before any harness was built)

### What the shipped app can export as an image or video (code search of src/, 2026-11-06)

| # | Export | Code | Reachable by a person | Walked for R-14 before today |
|---|---|---|---|---|
| 1 | 3D PNG of a traced plan ("PNG", `<name>-source-model.png`, `-recorded-view.png`) | SourceModelViewer.tsx | Visualise > Existing building visualisation | yes (2026-10-25, re-run 2026-10-29) |
| 2 | 3D PNG of a model with footer ("Download model PNG", `-reconstruction.png`, `-recorded-view.png`) | SourceBuildingViewer.tsx | Visualise > Authored design / Prepared reconstruction | yes, Authored design only |
| 3 | Design 3D view PNG ("Download design PNG") | Architect3D.tsx | Design > Architectural workspace | yes |
| 4 | Sheet PNG ("Export sheet PNG") | ArchitectSheets.tsx, sheetImageExport.ts | Design > Architectural workspace > Drawing sheets | legibility by I-08 (Pillow read); the Tab path was not shown |
| 5 | AI render image ("Download image", `xray-ai-render-sheet-N.png/jpg/webp`) | RenderStudio.tsx | Visualise > Renders, after the assistant ran generate_render_visualisation | NO (the row says "not walked") |
| 6 | AI site visualisation ("Download visualisation") | SiteImport.tsx | Visualise > Renders, after a 3D site is imported | NO |
| 7 | Render brief JSON ("Download local brief") | RenderStudio.tsx | Visualise > Renders | not an image |
| 8 | Electrical single-line SVG | ElectricalDraftResult.tsx | Electrical | vector, not R-14 |
| - | "Save still" (`xray-sheet-N.png`) | Studio.tsx function Stage | NOT rendered anywhere (`<Stage` has no use) | dead code |
| - | One-floor capture (`one-floor-construction.png`) | FloorConstructionStudio.tsx | NOT imported anywhere; /floor-lab renders ProjectFloorLab, which has no export | dead code |
| - | Video | none: MediaRecorder appears only in voice audio (LiveAssistantVoice.tsx, __root.tsx) | no | n/a |

### Decision

The acceptance sentence was NOT yet shown to be met by evidence. It is proof work, and the proof found three real defects of its own (section 3):

- Clause 1 (output is legible): exports 1 to 4 had been read; exports 5 and 6 (the two AI images) had never been exported and read. Their pixels come from a provider,
  so what the app owes is: save exactly the bytes the provider returned, with the right extension for the image type, show the picture with a text alternative and its
  provenance, and say plainly it is an illustration.
- Clause 2 (controls support keyboard operation): the 3D canvases and their on-canvas buttons were proven; the Render page's Download image and Discard buttons, the sheet PNG
  button, and the 3D preview of an imported site were not shown to be operated by keys. "No screen reader was run" is stated in the row; a screen reader cannot be run here
  (no install is allowed), but the accessibility tree the browser builds (what a screen reader is given) can be read through the DevTools protocol, which is a stronger read than DOM attributes.
- **Video**: the app has NO video export. The acceptance sentence does not name video; the row title does. This proof covers the SENTENCE only. Whether the row needs a product video export is an owner
  decision (owner question 48 on the chief's ROAD list, OWNER-QUESTIONS below); it would be a feature to build (browser MediaRecorder on a canvas stream needs no install, but it is new code and a format choice),
  not proof, and I did not build it or decide it.

### Readers used (stated, as asked)

- Own PNG reader, `browser/png-tools.mjs`: node:zlib only; checks the signature, the CRC of every chunk, the IHDR, the zlib stream and all five scanline filters; no code shared with the app or the browser's decoder.
  Self-test: `tests/png-tools.selftest.mjs` (reads a PNG it wrote back exactly, refuses a flipped byte and a truncated file, and agrees with Pillow).
- Pillow 12.3.0 on Python 3.12.10 (`python -I browser/read_image.py`): ALREADY installed on this machine. Nothing was installed for this proof (no pip, npm, browser or codec install). Pillow read the PNG, JPEG and WebP files.
- Chromium's accessibility tree through the DevTools protocol (`Accessibility.getFullAXTree`, `browser/ax.mjs`): role, computed name, description and focusable flag of the canvases, buttons and links. No screen reader (NVDA, JAWS, Narrator, VoiceOver) was run.

## 2. Proof

Headless Chromium (Playwright), real pointer and keyboard events, desktop 1280x800 and tablet 834x1112 only, dev server 127.0.0.1:8121. Synthetic fixtures only: a synthetic drawing, the demonstration design,
a synthetic printed-scale plan, a synthetic 3D site built in `site-journey.mjs`, and synthetic provider images in `fixtures/` (a drawn house on a gradient, 640x480; a JPEG and a WebP of the same; a 6.7 MB noise PNG).
The two provider routes are stood in for (`/api/assistant-ai` scripted to call the app's own tools, `/api/render-ai` answering with the fixture images, both through Playwright routes); the app runs its own conversation
loop, permission card (Allow once, clicked), tools, store and pages. Gemini was chosen in the composer by two real clicks because the render tool is offered only with Gemini selected.

Harness: `browser/r14-export-a11y.mjs` (journeys `render-journey.mjs`, `export3d-journey.mjs`, `sheet-journey.mjs`, `site-journey.mjs`; helpers `common.mjs`, `ax.mjs`, `png-tools.mjs`, `read_image.py`). Every named check is collected; none stops the run.
`browser/r14-keyboard-walk.mjs` is codex-b's keyboard walk of the three 3D canvases copied unchanged (output names only), re-run on the current tip.

### 2.1 Green run (the code commit's tree, both sizes)

Final run `browser/r14-green.json` (log `tests/green-run-final.log`, summary `tests/green-summary.txt`): at the code commit 9cb3cd86c254056acdb4eeac13e5f9cc706c3312 with a clean tree for every source path the harness lists (`source.changes` empty), against the dev server started at 18:34 on this branch (no branch switch or merge since; the one source commit was picked up by Vite), started 2026-11-06T09:47:17Z and finished 09:56:14Z (9 minutes): **PASS, 426 checks, 0 failed, 0 browser console or page errors, 54 captures** (213 checks per size). An earlier full run of the same journeys at the same commit (`tests/green-run.log`; before one harness-only tweak, the site zoom checks)
also passed 426 of 426; the final run is the one cited.

| Journey | desktop 1280x800 | tablet 834x1112 |
|---|---|---|
| A: Renders page (AI render download by keys in PNG, JPEG, WebP and 6.7 MB noise PNG; refused and failed service answers; accessibility tree; Discard by keys; reload) | 73 checks, 0 failed | 73 checks, 0 failed |
| B: three 3D PNG exports read by two readers; blank-view refusals; scale 2 and 3; reload; empty scenes | 101 checks, 0 failed | 101 checks, 0 failed |
| D: sheet PNG by keyboard | 11 checks, 0 failed | 11 checks, 0 failed |
| E: Looplet site (preview keyboard, AI visualisation download) | 28 checks, 0 failed | 28 checks, 0 failed |
| Codex-b keyboard walk of the three 3D canvases, re-run unchanged (`browser/r14-keyboard-walk-green-*.json`, earlier in the session at the same commit) | 63 checks, PASS | 63 checks, PASS |

Three observations are recorded by the green run but are not pass or fail checks: `D:status-after-discard = NOT announced`, `D:focus-after-discard = BODY` (finding D1) and the empty-design sentence (an observation below).

What the checks establish, with the evidence file for each:

- **AI render image (export 5), `tests/green-summary.txt`, `browser/r14-green.json`**: with a synthetic render in session memory the Renders page shows it with a text alternative ("AI-generated visualisation of the captured 3D view"),
  the provenance sentence, "AI VISUALISATION" and "session memory only", with no horizontal overflow at either size. Download image is reached by Tab (28 presses from the top of the page), shows a focus indicator,
  and Enter (Space for the WebP) downloads a file named for the image type (`xray-ai-render-sheet-1.png`, `.jpg`, `.webp`) whose SHA-256 equals the bytes the service returned (PNG, JPEG, WebP, and a 6.7 MB
  noise PNG). My PNG reader accepts the PNG and the noise PNG (every chunk CRC valid); Pillow reads all three formats at the sizes expected. After a refused answer (a response over the app's size limit) and a
  failed answer (HTTP 500) the tool reports an error, nothing is stored and no Download image button exists. Discard is reached by Tab and removes the render by Space; after a reload nothing stale is left (session memory only).
- **Accessibility tree (screen-reader data), same file**: on the Renders page Download image and Discard are named, focusable buttons (Download image also carries the description "Download the AI render image; it is an
  illustration, not evidence"), the render picture has the name above, the region is named "Latest AI render", and the 22 controls on the page all have a name. Each 3D canvas has role application, a name, a keyboard description
  ("Keyboard: arrow keys pan, Shift and arrow keys orbit, plus and minus zoom, Home or 0 fits the model.") and is focusable; each export button is a named focusable button.
- **The three 3D PNG exports (exports 1 to 3)**: reached from the canvas by Tab or Shift+Tab and pressed with Enter; the file read by my reader and by Pillow has the canvas's width, the model where the canvas had it (box within 2 px),
  is not blank, the two exports with a footer have 3231 (Design) and 4318 to 4393 (Authored design) text pixels in it, and the Design export keeps its size after a reload and after Fit. Ugly cases: after 90 ArrowLeft presses the view is blank and the same key press saves
  NO file and shows "The 3D view is blank, so there is nothing to save..." (all three canvases); Home or Fit brings the export back. A design with nothing drawn saves no file and says so; Visualise with no drawing shows
  "Select a saved plan or import your drawing into this project" and offers no PNG. At device scale 2 and 3 the canvas is capped at 2 times the css size (desktop: 945x800 for 473x400 css pixels, the same canvas at 3; tablet: 1166x762) and the export is that canvas plus its footer, read
  correctly by both readers (0.27 and 0.26 MB).
- **Sheet PNG (export 4)**: Export sheet PNG is reached by Tab (55 presses), shows a focus indicator, Enter downloads `xray-A-101.png`, 2381x1684 (A3 landscape at 144 dpi), Pillow reports 143.99 dpi, ink spans 2291x1412 px, and the paper is opaque.
- **Looplet site (export 6 and its 3D preview)**: the preview canvas was not reachable by Tab and had no name (finding D2, fixed). Now it takes Tab, shows a focus indicator and the key hint, has role application with a name and a keyboard
  description, arrows pan, Shift+arrows orbit, Home returns to the opening view exactly (same image hash), plus and minus zoom, Tab leaves it (no keyboard trap), and a real mouse drag still orbits. The visualisation download is reached by Tab,
  has the link name "Download visualisation", and its bytes equal what the service returned; a JPEG answer was named `.png` (finding D3, fixed: now `.jpg`).
- **Codex-b's keyboard walk of the three 3D canvases, re-run unchanged on this tip**: `browser/r14-keyboard-walk-green-desktop-1280x800.json` and `...-tablet-834x1112.json`: PASS, 3 walks and 63 checks at each size (126 in all),
  12 captures each (Tab to canvas, arrows pan, Shift+arrows orbit, plus and minus zoom, Home fits and brings back a model lost by 90 key presses, Plan by Space, Fly by Enter and Escape back to orbit, PNG export compared with the live canvas).

### 2.2 Expected-red runs (one deliberate one-line break per layer; predictions written first in `tests/red-runs.mjs`)

Each break was applied to the real file, the harness run against it at both sizes (only the relevant journey), the file then restored from its saved bytes. "Exact" means the failing checks were exactly the predicted ones at both sizes, the blob
hash after restoring equals the hash before, and `git status --porcelain -- src` was empty. Per-break results: `tests/red-<id>.json`; the runs: `tests/red-runs-first-pass.log` (all 11) and `tests/red-runs-second.log` (the four breaks the changed site harness touches).

| Break (layer) | File | What it does | Checks that went red at each size (all predicted first) | Exact at both sizes | Restored byte for byte |
|---|---|---|---|---|---|
| design-blank-guard | `src/studio/architect/Architect3D.tsx` | the Design export saves a blank picture instead of refusing | 2: `design-workspace:blank-view-saves-no-file-and-says-why`, `empty:design-with-nothing-drawn-saves-no-file-and-says-so` | yes | yes (blob 60dfe4085b, `git status -- src` empty: true) |
| design-footer-text | `src/studio/architect/designImage.ts` | the Design PNG footer text is never drawn | 5: `design-workspace:footer-carries-text`, `design-workspace-after-fit:footer-carries-text`, `design-workspace-after-reload:footer-carries-text`, `design-workspace-dpr2:footer-carries-text`, `design-workspace-dpr3:footer-carries-text` | yes | yes (blob c985f3be90, `git status -- src` empty: true) |
| orbit-home-key | `src/studio/orbitKeyboard.ts` | Home no longer fits the view on any 3D canvas | 4: `B-plan-trace:aborted`, `B-design-workspace:aborted`, `B-authored-in-visualise:aborted`, `E:site-home-returns-to-the-opening-view` | yes | yes (blob 27ae4842a9, `git status -- src` empty: true) |
| render-download-extension | `src/studio/RenderStudio.tsx` | the Render page names a JPEG download .png | 1: `jpeg:file-name-matches-the-image-type` | yes | yes (blob a7be7e7b17, `git status -- src` empty: true) |
| render-download-not-tabbable | `src/studio/RenderStudio.tsx` | Download image is taken out of the Tab order | 8: `png:download-is-reached-by-tab`, `A-png:aborted`, `jpeg:download-is-reached-by-tab`, `A-jpeg:aborted`, `webp:download-is-reached-by-tab`, `A-webp:aborted`, `large:download-is-reached-by-tab`, `A-large:aborted` | yes | yes (blob a7be7e7b17, `git status -- src` empty: true) |
| render-mime-lost | `src/studio/assistant/renderTool.ts` | the stored render forgets its image type (service layer) | 2: `jpeg:file-name-matches-the-image-type`, `webp:file-name-matches-the-image-type` | yes | yes (blob aaf022d3b9, `git status -- src` empty: true) |
| render-picture-alt | `src/studio/RenderStudio.tsx` | the AI render picture loses its text alternative | 5: `png:picture-has-a-text-alternative`, `jpeg:picture-has-a-text-alternative`, `webp:picture-has-a-text-alternative`, `large:picture-has-a-text-alternative`, `C:render-picture-has-an-accessible-name` | yes | yes (blob a7be7e7b17, `git status -- src` empty: true) |
| sheet-dpi | `src/studio/architect/sheetImageExport.ts` | the sheet PNG is rendered at half the resolution | 2: `sheet:sheet-size-is-A3-at-about-144-dpi`, `sheet:pillow-agrees-on-size-and-dpi` | yes | yes (blob f29c369ff7, `git status -- src` empty: true) |
| site-canvas-name | `src/studio/SiteImport.tsx` | the site preview canvas loses its accessible name | 1: `E:ax-site-preview-has-role-name-and-keyboard-description` | yes | yes (blob 0cb56c83c2, `git status -- src` empty: true) |
| site-download-name | `src/studio/SiteImport.tsx` | the site visualisation is named .png whatever the image type (the new hook-in) | 1: `E:jpeg:file-name-matches-the-image-type` | yes | yes (blob 0cb56c83c2, `git status -- src` empty: true) |
| site-keyboard-detached | `src/studio/SiteImport.tsx` | the site preview no longer takes the orbit keyboard (the new hook-in) | 1: `E:site-preview-canvas-is-reached-by-tab` | yes | yes (blob 0cb56c83c2, `git status -- src` empty: true) |

11 breaks, 11 exact at both sizes, every file restored byte for byte. Layers: provider service result (render-mime-lost), page markup and handlers (render-download-extension, render-download-not-tabbable, render-picture-alt),
the shared orbit keyboard (orbit-home-key), the three exports (design-footer-text, design-blank-guard, sheet-dpi), and the two new SiteImport.tsx hook-ins (site-keyboard-detached, site-download-name, plus site-canvas-name for the canvas name).

**The one prediction miss, kept and re-derived (orbit-home-key).** First pass (`tests/red-runs-first-pass.log`, `tests/red-orbit-home-key-first-attempt.json`, `browser/first-attempt-r14-red-orbit-home-key-*.json`): I predicted five red checks per size, the three
export groups aborting plus `E:site-home-returns-to-the-opening-view` and `E:site-minus-zooms-out`. At both sizes five checks went red, but `E:site-plus-zooms-in` went red (not predicted) and `E:site-minus-zooms-out` stayed green (predicted).
Re-derived from the green run's own order of checks (`browser/r14-green.json`, site journey): the two zoom checks were measured against the OPENING view and sat in a sequence that pressed Home between steps, so they depended on Home as a
precondition; my first prediction guessed which way they would fall instead of reading that dependency off the oracle. The harness now measures each zoom against the view just before it (`browser/site-journey.mjs`), the Home consumers read off the oracle are
exactly the three export groups (each presses Home before and after its blank-view test) and `E:site-home-returns-to-the-opening-view`, the prediction was set to those four, and all four site-affecting breaks were re-run on the changed harness
(`tests/red-runs-second.log`): orbit-home-key exact at both sizes, with the other three site breaks still exact. The final green run below uses the same harness. Both runs are kept.


### 2.3 Unit tests (the new module), test first

`src/studio/siteVisualisationFile.test.ts` (4 tests, new, to be registered). `tests/site-file-red-before-code.log`: red with the module missing. `tests/site-file-red-before-hook-in.log`: 3 pass, the source test red before SiteImport.tsx
used the module. `tests/site-file-green.log`: 25 of 25 with siteFile, adversarialCancelFiles and orbitKeyboard suites. Breaking the fix on purpose: `tests/site-file-red-fix-broken-extension.log` (JPEG mapped to png: the name test red) and
`tests/site-file-red-fix-broken-detach.log` (detachKeys() removed from the cleanup: the source test red); both files restored byte for byte (blob hashes equal). `tests/typecheck.log`: `tsc --noEmit` clean.

## 3. Findings

- **D1, not fixed (RenderStudio.tsx is named by ticked rows): Discard on the Render page is silent and drops keyboard focus.** After Discard by keyboard, focus is on BODY (the keyboard user is sent back to the top of the page) and no
  role=status text is drawn: the app sets "AI render discarded from session memory." but RenderStudio.tsx line 144 draws the status span only while `captured || latestRender !== null`, and after Discard with no recorded camera both are
  false (observations `D:focus-after-discard = BODY`, `D:status-after-discard = NOT announced` in `browser/r14-green.json`; capture `runs/desktop-1280x800/render-render-discarded.png` shows the page change with no confirmation).
  Proposed smallest fix, for the next batched RenderStudio change: draw the status span whenever `statusMsg` is set, and after Discard move focus to the empty-state panel (tabIndex -1, ref, focus in the click handler).
  Test for it: flip the two observations to checks. RenderStudio.tsx is in the code lists of R-07 and R-08 (both verified; `rows.mjs` lines 1505 and 1584 and their register text), so the change expires both until re-proved.
- **D2, fixed: the Looplet site preview was mouse only.** Not reachable by Tab, no role or name, so a keyboard user could not orbit, pan, zoom or fit the view that "Generate AI visualisation" captures. Fixed in `src/studio/SiteImport.tsx` with the
  shared `attachOrbitKeyboard` (the same one the other three 3D canvases use) and the name "Interactive 3D site preview" (new module `src/studio/siteVisualisationFile.ts`).
- **D3, fixed: the site visualisation download was always named `.png`.** A JPEG or WebP answer was saved with a `.png` name (the Render page's own download already mapped the type). Fixed with `siteVisualisationFileName()` in the same module.
- Observation, not changed: the exported sheet PNG prints the level tag "Ground..." over the top-left wall (visible in `exports/desktop-1280x800/sheet/sheet.png` at about x 548, y 277 of the 2000 px view, and in the Design plan view); a label collision, cosmetic.
- Observation, not changed: the sentence shown for an empty design ("the camera is inside the model or looking away from it. Press Fit and try again") is the blank-view sentence; for a design with nothing drawn, Fit does not help.
- Observation, not changed (chief's decision of 2026-10-29): a designed model's PNG still downloads as `<name>-reconstruction.png` ("Designed model (no source drawing)-reconstruction.png"); fixing it needs SourceBuildingViewer.tsx, which is named by many ticked rows.
- Observation, not changed: two export code paths are unreachable and unused: `Stage` "Save still" in Studio.tsx (never rendered) and `capture()` in FloorConstructionStudio.tsx (the file is imported nowhere). Not edited.
- Observation: the plan-trace PNG is a wireframe that fills 0.6 percent of a wide 1278x480 canvas; it passes the existing "not blank" thresholds and reads clearly by eye (opened: `exports/tablet-834x1112/export3d/plan-trace.png`), but it is small in the frame.

## 4. Code change (H0 9cb3cd86c254056acdb4eeac13e5f9cc706c3312)

`src/studio/SiteImport.tsx` (hook-in: shared orbit keyboard on the site preview, its name, download name by image type), `src/studio/siteVisualisationFile.ts` (new), `src/studio/siteVisualisationFile.test.ts` (new). Nothing else in src changed.
Before the hook-in I checked both expiry methods and the package code lists: no ticked register row and no `rows.mjs` code list names SiteImport.tsx; `tests/proof-expiry-after-h0.txt` (run after H0): 24 verified rows current, 0 expired; 74 ticked rows outside the package
current, 0 expired. SourceBuildingViewer.tsx and SourceModelViewer.tsx were not edited.

## 5. What was opened and what was not

Read as images by this worker (the final run's files, 2026-11-06): `runs/tablet-834x1112/site-site-visualisation-jpeg.png`, `runs/tablet-834x1112/export3d-empty-visualise.png`, `runs/desktop-1280x800/export3d-plan-trace-blank-refused.png`,
`exports/desktop-1280x800/export3d/design-workspace.png` (Design export: model plus three footer lines), `exports/tablet-834x1112/export3d/authored-in-visualise.png` (Authored design export: model plus three footer lines including the model revision).
Read as images from the first full green run at the same commit (same harness apart from the one tweak above; the files are re-written by each run with the same names, and were not re-opened from the final run): the desktop and tablet Render page captures
(`render-render-download-focused-png`, `render-render-refused`, `render-render-discarded`), `site-site-preview-focused` (desktop and tablet), `sheet-export-focused` (tablet), `export3d-design-workspace-blank-refused` (tablet), `export3d-design-workspace-dpr2` (desktop),
and the exported files `exports/tablet-834x1112/export3d/plan-trace.png`, `design-workspace.png`, `authored-in-visualise.png` and `exports/desktop-1280x800/sheet/sheet.png` (A3 sheet: plan, dimensions, title block, scale bar, north arrow; the "Ground..." tag over the top-left wall is finding O1).
From the codex-b keyboard walk: `authored-in-visualise-04-plan-view-by-keyboard` (desktop) and `design-workspace-04-fly-by-keyboard` (tablet).
**Not opened** (relied on the checks only): the other 40 or so captures, including the JPEG and WebP Render page captures, the large-image captures, `export3d-*` captures for the plan trace and authored design at tablet, the device-scale-3 capture, and most of the 24 keyboard-walk captures; the downloaded
JPEG and WebP files and the site visualisation files (read by Pillow, compared by SHA-256, not looked at); the sheet PNG at tablet size (its ink counts equal the desktop run's; not looked at).
Not kept: the 6.7 MB noise PNG fixture and its two downloads (they equal each other and the fixture byte for byte, SHA-256 `deb5abb2cf760638f9c8f091a1faa0a9d4d6a8af9afcbfa7bebde9d8615f6545`, checked in each run); `browser/make-png-fixture.mjs` writes the fixture again deterministically. The small PNG download shares its file name with the large one
and was overwritten in `exports/`; its bytes equal `fixtures/render-fixture.png` (SHA-256 `0bcb6b1b42057a6d58e00e9bc62566a77e20958cc519ba64ab0c75d0d0e1c991`, checked in each run). The JPEG and WebP downloads are kept.

## 6. New test suites to register (the chief owns `scripts/src-test-files.json`)

- `src/studio/siteVisualisationFile.test.ts` (4 tests). Until it is registered `node scripts/run-src-tests.mjs` refuses on this branch.

## 7. Rows that would expire

- By this branch's code change: none (section 4).
- By the proposed D1 fix (RenderStudio.tsx), by both methods: R-07 and R-08 (the `rows.mjs` code lists at lines 1584 and 1505, and the Code lists in their register text; R-04 also names the file but is partial). A later edit of any file R-14 would name
  (the Code list below) expires R-14 if it is ticked.

## 8. Limits (what this does NOT show)

- Video: nothing about video is proven, because the app has none. The acceptance sentence does not name video and the row title does; this proof covers the sentence only.
- No screen reader was run. The accessibility tree is read, which is the data a screen reader consumes, not what one says.
- "Legible" is judged by structure (the file decodes, has the size asked, the model or scene is where it should be, the footer carries text, the picture has a text alternative) and by eye on the files opened (section 5), not by a typographic standard.
  The AI image's own pixels come from a provider and were synthetic here: what is proven is that the app saves exactly what it was given, under the right name and type.
- The provider routes are fixtures: no real Gemini or MiniMax call was made, so nothing here says anything about real render quality, cost caps or the services.
- Development browser only (headless Chromium, 1280x800 and 834x1112, real pointer and keyboard events); no production-built, native, hardware or Jev-reviewed claim. The multi-view-audit device frame was not used (it cannot host this app headless); the tablet size is the plain 834x1112 viewport.
- Not walked: the electrical SVG export, the render brief JSON, recorded-view PNG variants, Prepared reconstruction exports, the Looplet site import from the mapping app, and export from the native shell.

## 9. OWNER-QUESTIONS (for the chief; none decided here)

1. Video (the chief's owner question 48): does R-14 need a product video export (for example a recorded orbit or walkthrough as WebM from a canvas stream, no install needed but a new feature and a format choice), or is the sentence (which does not name video) the row? If not needed, the row title could drop "video".
2. D1 (silent, focus-dropping Discard): approve a batched RenderStudio.tsx change, accepting that R-07 and R-08 must then be re-proved?
3. Dead export code (Stage "Save still", FloorConstructionStudio capture): remove it so the register's export inventory is true, or leave it?
4. Screen reader: is the accessibility-tree read enough, or should Daniel run Narrator or NVDA for ten minutes on the Render page and a 3D canvas (a person on his machine; nothing here can do it)?

## 10. Pin

Pin: Code commit `9cb3cd86c254056acdb4eeac13e5f9cc706c3312`. Code: `src/studio/RenderStudio.tsx`; `src/studio/SiteImport.tsx`; `src/studio/siteVisualisationFile.ts`; `src/studio/siteVisualisationFile.test.ts`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/SourceModelViewer.tsx`; `src/studio/architect/Architect3D.tsx`; `src/studio/architect/designImage.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/sheetImageExport.ts`; `src/studio/orbitKeyboard.ts`; `src/studio/assistant/renderTool.ts`; `src/studio/canvasBlank.ts`; `src/studio/modelExportFooter.ts`. Re-proof: proof/growth/2026-11-06-r14-export-a11y/README.md.
