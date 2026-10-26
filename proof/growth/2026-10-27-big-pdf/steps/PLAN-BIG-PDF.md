# A PDF over 30 MB is told its size, the limit and what to do

No register row is ticked by this package. Civil and site drawing sets are routinely over the 30 MB that automatic 3D tracing and the 2D source lines read (the public civil sample in this repository, `public/sources/thornton-materials/thornton-civil.pdf`, is 71 MB with 35 sheets). The app opens such a PDF without complaint (all 35 sheets are listed in Drawings and can be measured in Takeoff), but Visualise said only "Automatic 3D plan tracing supports PDFs up to 30 MB.", then "The 2D source lines could not be generated either: Live source wireframe currently supports PDFs up to 30 MB; this format is not connected." (a PDF is not an unconnected format), and the same words twice more.

## What changed

- **One set of words** (`pdfTooBigForTracingText` and `pdfTooBigForOutlineText` in `src/studio/liveWireframe.ts`): "This PDF is 71 MB, and automatic 3D tracing reads PDFs up to 30 MB. To see it in 3D, print or export just the plan sheets you need as a smaller PDF and open that one. The drawing itself still opens in Drawings and can be measured in Takeoff." and, for the 2D lines, the short "This PDF is 71 MB, and the 2D source lines read PDFs up to 30 MB too." A file that is not a PDF is told "Automatic 3D plan tracing reads PDF drawings only." / "The 2D source lines read PDF drawings only." (it was told it was too big or "not connected").
- Used where the limit was worded: `generatePlanTrace` (`planTrace.ts`), `generateLiveWireframe`, Floor Lab (`floorLabSource.ts`, with its own sentence kept after it), and the line above the Visualise view (`SourceBuildingViewer.tsx`, two places), which gives the size when that is the reason and keeps its general words otherwise.

## Proof

- **TypeScript:** `liveWireframe.test.ts` (the words for 71 MB and for just over 30 MB, a big source refused before any request, a non-PDF told so, the viewer's two places pinned), `planTrace.test.ts` (a source over 30 MB refused before anything is sent with exactly those words; a non-PDF told so; no request made), `floorLabSource.test.ts` (the message). `node scripts/run-src-tests.mjs` and `npx tsc --noEmit` clean (counts in the merge line).
- **Red runs:** 8 rules undone alone: the size left out, the advice left out, "the drawing still opens" left out, the outline words back to the old format message, a non-PDF told it is too big, the plan trace refusal in the old words, Floor Lab without the size, the viewer's second place keeping the general words. Seven fail 1 or 2 tests each; the last is a source pin and its count did not change (the text is still present), so the unit tests do not catch it and no browser step reaches that second place: it is covered by the pin only.
- **Browser:** `browser/big-pdf.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(); 5 checks at each size pass with the real 71 MB civil sample opened by path: Drawings lists its 35 sheets; Visualise says the words above in full, the 2D source lines say the short version, nothing says the format is not connected or promises the 2D source lines, and the line above the view gives the size. Evidence `browser/big-pdf.json` (source commit 78beca1e, clean tree). Red run (`browser/big-pdf-red-no-size.json`): with the size left out of the words ("This PDF is too big, ...") the second check fails.
- Both captures were opened and read (`runs/`).

## Self-walk (edge cases tried)

- 71 MB (the sample), 30 MB plus one byte (words), a source that is not a PDF, a zero-byte source, Floor Lab's own message.
- Not tried: a PDF between 30 and 100 MB that the app cannot open at all (the import limit is 100 MB, refused earlier in words); the words in a narrow tablet height with many sheets listed.

## Limits

- **This is wording only.** A 71 MB set still cannot be traced and its 2D source lines cannot be drawn. The way to read one is to print or export the plan sheets needed as a smaller PDF, which the words say. Reading a big set in place (sending only the chosen sheet to the engine while keeping the original's identity for the source links) was not done: the results are tied to the active PDF's hash and page numbers, so it needs a change to that contract.
- The refusal appears three times on the 2D view (the header line, the alert and the outline pane); that repetition was there before.
- No Jev review, and no production, native or hardware claim.
