# R-14 TICK-READY (wk-r3d, 2026-11-11)

Verdict: READY to tick on owner answer 48 ("pictures are enough; video later; remove the unused export code at the next change to those files").
Package: `proof/growth/2026-11-11-r14-tick/`. Ran on the integration tip `bcc4fc12c4d8732ba795169affd65caa6e1decb9` with no source change (H0 = that tip).
Package route: `node proof/growth/2026-11-11-r14-tick/browser/r14-tick.mjs <url>` writes `browser/r14-tick.json` (result PASS, source.commit = the tip,
source.changes empty, 94 screenshots, 0 browser errors). It needs `fixtures/render-noise-large.png`, which it generates itself (SHA-256 checked).

## 1. Register line (PROFESSIONAL-A-Z-CHECKLIST.md, the R-14 line)

Change the start of the line from `- [ ] **R-14 Image/video export and accessibility** - Output is legible and controls support keyboard operation. State: partial (assessed 2026-10-25; Jev review pending).`
to `- [x] **R-14 Image/video export and accessibility** - Output is legible and controls support keyboard operation. State: verified (2026-11-11, wk-r3d's tick-prep on the owner's answer 48, judged by the chief; Jev review pending).`
and append at the end of the line:

```
Update 2026-11-11 (wk-r3d, tick-prep; VERIFIED on owner answer 48: "pictures are enough; video later; remove the unused export code at the next change to those files"; Jev review pending): the row's newest journeys, copied unchanged (cmp-identical) from the 2026-11-06, 2026-11-07 and 2026-11-08 packages, were re-run on the integration tip bcc4fc12c with no source change, at desktop 1280x800 and tablet 834x1112 with real key presses in headless Chromium: the export and accessibility harness 213 of 213 per size (AI render Download image by Enter and Space in PNG, JPEG, WebP and a 6.7 MB PNG, bytes equal to the service's and named for the type; the three 3D PNGs read by an own PNG reader and by Pillow, canvas width, model where the canvas had it, footer text; blank and empty views refused in words; device scale 2 and 3; the sheet PNG 2381 x 1684 at about 144 dpi; the Looplet site preview by keyboard and its visualisation download), the keyboard walk of the three 3D canvases 63 of 63 (Tab, focus outline, name and keyboard description, arrows pan, Shift+arrows orbit, plus and minus zoom, Home fits, Plan, Fly, Escape), the Render page Discard by keyboard 12 of 12, and the recorded exports (Prepared reconstruction PNG, recorded-view PNG after a reload with its note, render brief JSON) 55 of 55: 343 of 343 per size, 0 browser errors, the same counts as before. Red without a source edit, served through a Playwright route that rewrites one module: arrows ignored (orbitKeyboard.ts) turns arrow-left-pans red; empty footer lines (modelExportFooter.ts) turn exactly the two authored-design footer-carries-text checks red (66 px footer, 0 text pixels); the render download always named .png (RenderStudio.tsx) turns exactly the JPEG and WebP file-name checks red; each at both sizes, the rewritten module served at each size, predictions written first. Not claimed: video export (none in the app; later, per the owner), a real screen reader (accessibility tree only), a real AI provider (synthetic route), the electrical SVG; still as before: a designed model's PNG is named '<name>-reconstruction.png', the sheet label 'Ground' is overprinted by a wall, a PNG does not say in words that parts were hidden (owner question 164), and the two unused export code paths (Studio.tsx Stage 'Save still', FloorConstructionStudio.tsx capture) stay until those files next change. Code: `src/studio/RenderStudio.tsx`; `src/studio/SiteImport.tsx`; `src/studio/siteVisualisationFile.ts`; `src/studio/siteVisualisationFile.test.ts`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/SourceModelViewer.tsx`; `src/studio/architect/Architect3D.tsx`; `src/studio/architect/designImage.ts`; `src/studio/architect/designImage.test.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/sheetImageExport.ts`; `src/studio/orbitKeyboard.ts`; `src/studio/orbitKeyboard.test.ts`; `src/studio/assistant/renderTool.ts`; `src/studio/canvasBlank.ts`; `src/studio/modelExportFooter.ts`; `src/studio/modelViewSnapshot.ts`; `src/studio/recordedViewPng.ts`. Proof: `proof/growth/2026-11-11-r14-tick/README.md`. Code commit `bcc4fc12`.
```

## 2. rows.mjs entry (proof/growth/2026-10-22-az-pricing-rows/rows.mjs, replace the whole "R-14" entry)

```js
  "R-14": {
      "title": "Image/video export and accessibility",
      "state": "verified",
      "date": "2026-11-11",
      "pkg": "proof/growth/2026-11-11-r14-tick",
      "harness": "r14-tick",
      "acceptance": "Output is legible and controls support keyboard operation.",
      "priorState": "partial",
      "reading": "Two checks on every image the app exports and on the controls around them: what a person exports is a usable image of what the app showed (decoded by two independent readers, the right size and name, the model where the canvas had it, footer text where one is drawn), and every 3D canvas and export control can be reached and operated from the keyboard with a visible focus mark and a name in the accessibility tree. The owner answered (question 48, 2026-11-10) that pictures are enough and video export is later work.",
      "summary": "Verified 2026-11-11 on owner answer 48 ('pictures are enough; video later; remove the unused export code at the next change to those files'). The row's newest journeys, copied unchanged from the 2026-11-06, 2026-11-07 and 2026-11-08 packages, re-run on the integration tip bcc4fc12c with no source change at desktop 1280x800 and tablet 834x1112 with real key presses: the export and accessibility harness (AI render download in four image types, the three 3D PNGs, the sheet PNG, the site visualisation, blank and empty refusals, device scale 2 and 3, reloads) 213 of 213 per size; the keyboard walk of the three 3D canvases 63 of 63; Discard on the Render page by keyboard 12 of 12; the Prepared reconstruction PNG, the recorded-view PNG after a reload and the render brief JSON 55 of 55. 343 of 343 per size, 0 browser errors, the same counts as before.",
      "changed": [
          "No source change for the tick. The behaviour was built earlier: the keyboard on the 3D canvases and the Design PNG (2026-10-25, orbitKeyboard.ts, designImage.ts, Architect3D.tsx, SourceModelViewer.tsx, SourceBuildingViewer.tsx), the blank-view refusal (canvasBlank.ts), the site preview keyboard and the typed site download name (2026-11-06, SiteImport.tsx, siteVisualisationFile.ts), and Discard's focus and status sentence (2026-11-07, RenderStudio.tsx)."
      ],
      "code": [
          "src/studio/RenderStudio.tsx",
          "src/studio/SiteImport.tsx",
          "src/studio/siteVisualisationFile.ts",
          "src/studio/siteVisualisationFile.test.ts",
          "src/studio/SourceBuildingViewer.tsx",
          "src/studio/SourceModelViewer.tsx",
          "src/studio/architect/Architect3D.tsx",
          "src/studio/architect/designImage.ts",
          "src/studio/architect/designImage.test.ts",
          "src/studio/architect/ArchitectSheets.tsx",
          "src/studio/architect/sheetImageExport.ts",
          "src/studio/orbitKeyboard.ts",
          "src/studio/orbitKeyboard.test.ts",
          "src/studio/assistant/renderTool.ts",
          "src/studio/canvasBlank.ts",
          "src/studio/modelExportFooter.ts",
          "src/studio/modelViewSnapshot.ts",
          "src/studio/recordedViewPng.ts"
      ],
      "suites": [
          {
              "name": "orbit keyboard",
              "log": "tests/orbit-keyboard-suite.log",
              "note": "orbitKeyboard.test.ts, designImage.test.ts"
          }
      ],
      "red": [
          "No source edit: each break is a rewrite of one module's transformed text served to the browser through a Playwright route (browser/route-break.mjs, browser/r14-red-runs.mjs), predictions written first (red/PREDICTIONS.md), the rewritten module counted as served at each size.",
          "arrows-do-nothing (src/studio/orbitKeyboard.ts, arrows return no action): the keyboard walk fails at arrow-left-pans on the traced plan at both sizes (red/arrows-do-nothing.json).",
          "footer-lines-empty (src/studio/modelExportFooter.ts, the footer lines come back empty): exactly authored-in-visualise:footer-carries-text and authored-in-visualise-after-fit:footer-carries-text fail at both sizes (66 px footer, 0 text pixels); the Design workspace footers stay green (red/footer-lines-empty.json).",
          "render-extension-always-png (src/studio/RenderStudio.tsx, the AI render download is always named .png): exactly jpeg: and webp:file-name-matches-the-image-type fail at both sizes (red/render-extension-always-png.json).",
          "Earlier and still standing: eleven one-line source breaks in proof/growth/2026-11-06-r14-export-a11y and four in proof/growth/2026-11-08-r14-export-a11y-analysis, each red exactly as predicted and restored byte for byte."
      ],
      "browser": [
          "At 1280x800 and 834x1112, headless Chromium, real key presses and pointer clicks, own dev server; four journeys run by browser/r14-tick.mjs, each cmp-identical to its original.",
          "browser/r14-export-a11y.mjs: 213 of 213 per size (render 73, export3d 101, sheet 11, site 28).",
          "browser/r14-keyboard-walk.mjs: 63 of 63 per size (traced plan 20, Design workspace 22, authored design 21).",
          "browser/discard-journey.mjs: 12 of 12 per size; browser-new/r14-recorded-exports-journey.mjs: 55 of 55 per size.",
          "Opened: the focused Download image with its caption, the focused plan-trace canvas with its key line, the authored design PNG and its footer, the focused Export sheet PNG, the Render page after Discard, the restored reconstruction after a reload and its recorded-view PNG with the note."
      ],
      "limits": [
          "No video export (the app has none; owner answer 48: later work).",
          "No real screen reader; the accessibility tree the browser builds is read through the DevTools protocol.",
          "The AI provider is a synthetic route; the electrical SVG is not walked.",
          "A designed model's PNG is still named '<name>-reconstruction.png'; the sheet label 'Ground' is overprinted by a wall in the sheet export; an exported PNG does not say in words that parts were hidden (owner question 164).",
          "Two unused export code paths (Studio.tsx Stage 'Save still', FloorConstructionStudio.tsx capture) remain until those files next change (owner answer 48).",
          "Headless Chromium on a development server at desktop and tablet sizes; synthetic fixtures and the bundled Ruffles sample; no production, native or hardware claim; Jev review pending."
      ]
  },
```

## 3. Other files that name R-14 as partial (for the chief; I edited none)

- `PROFESSIONAL-A-Z-CHECKLIST.md`: line 410 (the row) and line 38 (the reconciliation counts: verified and partial).
- `proof/growth/2026-10-22-az-pricing-rows/rows.mjs`: the "R-14" entry (state "partial", pkg 2026-10-25-r14-3d-keyboard-export), above.
- `public/industry-coverage/catalogue.json` (line about 4876-4907, "State: partial ..."), `public/industry-coverage/requirements.csv` (line 255), `public/industry-coverage/index.html`: regenerated by `node planning/professional-coverage/generate.mjs`.
- `FINISH-LINE.md` line 574 (the open-row list).
- `codex-work/TOPIC-3-3d-review.md` line 25 (state column "partial").
- `CLAUDE.md` countdown block (refresh with `node scripts/build-countdown.mjs --write`).
- Historical, not to be edited: `CHANGES-2026-10-22-TO-24.md`, `HANDOVER-89.md`, `NEXT-CHAT-HANDOVER.md` line 10, `walkthrough.md`, `codex-work/deliveries/*.md`.
