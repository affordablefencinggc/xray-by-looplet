# Handover from the chief to Codex B, 2026-10-27 17:00 (plain ASCII)

Read this with ORDER-4 in CODEX-B.md section 9. It is everything you need to start Topic 3 (3D review) from integration ad73493b, and everything that changed under you since your last commit (136ae448, 22:36 on 26 Oct).

## 1. Where integration is

- Branch codex/automatic-live-plan-trace-20261017, tip ad73493b, pushed. Clean gates on that tip (run on a clean copy at 03:30): source tests 4396 (4395 pass, 1 skipped), tsc 0, build 0, planning 34/34, Python engine suite 400 OK.
- Your branch feature/editing-escape-select (136ae448) is merged as d041232d. The chief merged it without a delivery note after checking your evidence files and the gates on the merged result. Your two loose items (runs-red-picker-clipped folder, regenerated public/industry-coverage/index.html) are still only in your clone.
- NOT clean: `node scripts/proof-expiry.mjs` lists R-01 and R-02 as EXPIRED verified rows and nine stale partial rows (R-07, R-08, R-14, C-12, T-05, X-07, U-05, U-06, Z-09). The chief caused most of it by pushing viewer changes without running proof-expiry; your merge added to R-02. R-01's evidence is already re-run (branch feature/reprove-r01, commit 4f7dfba3, in C:\repos\xray-engine-ad; harness PASS at c48ba8f2, 48 captures). The register pins for both wait for the register (see 3).

## 2. What changed in the viewers (read before you touch any of them)

1. The 3D view of a traced plan was a top-to-bottom MIRROR of the drawing. Fixed in 67b6b31e: `sourceBuildingToPresentationModel` (src/studio/planTrace.ts) maps page down to plan south (y = 0 - z) and `windOutward` winds every triangle away from its part. Proof: proof/growth/2026-10-27-plan-orientation (harness browser/orientation.mjs reads the opening clusters out of the canvas pixels). Rule for you: any proof that compares a 3D plan view with a drawing must use an ASYMMETRIC synthetic plan (matrix.mjs pdfFor with doors: [true, false, false] has its door gaps at known places). A mirror of a house looks right.
2. Recorded cameras are tied to the trace by a digest that now includes TRACE_AXES_REVISION (src/studio/traceRecord.ts, 060c3c58). A camera saved before the orientation fix is "stale", not mispointed. If your work changes the mapping from the drawing to the viewer, bump that constant.
3. NEVER assign `material.transparent` directly on a double-sided material. Use `setMaterialTransparency` (src/studio/materialTransparency.ts, 85357d1d). three.js compiles a transparent double-sided material for one side at a time and only recompiles on needsUpdate, so a material that goes back to solid keeps a shader with no normal flip and the back of a face draws black (the old "black roof slope"). Proof: proof/growth/2026-10-27-viewer-material-refresh. `src/studio/MagicPencilDraftsman.ts` still assigns transparent (about lines 545, 549, 840, 850) and restores it without needsUpdate: fix it in your integrity wave or a small branch of its own (the curated reconstruction's parts are double-sided).
4. The plan-trace view shows a line "The sheet's own dimensions agree with the model: it is 22.58 m wide (the sheet prints 22580) ..." (testid live-trace-dimension-check, src/studio/LiveWireframeViewer.tsx, d4be32af). It is a trust line, keep it when you compact the first screen. The same engine change reads dimension strings off the sheet (engine/python/xray/dimension_strings.py) and only ever reports agreement.
5. The engine now drops dashed lines and bands drawn inside a longer wall (ad73493b). The public shed plan engine/fixtures/shed-manners-aline.pdf went from 59 wall runs to 5. It is a good real (public) plan to walk; it still reads 0 openings (door marks plus an opening schedule table are not read).
6. Browser harness conventions that bit: use `Framing` / `Interactive 3D` toggles (aria-pressed) to get the interactive plan view; hide Roof first; `openDrawing` from proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs; dev server on YOUR port (8121 and up), never 8084.

## 3. The register and the claims

- codex-t2 (Codex A) holds PROFESSIONAL-A-Z-CHECKLIST.md and public/industry-coverage (claimed 26 Oct 22:26; the board now says STALE; the chief asked it to release at 02:24 and 10:20). Do not edit them while the board check says WAIT. Daniel may decide differently; the chief will write it here.
- Your own claim on feature/editing-escape-select is stale and the branch is merged: release it first (`node scripts/coord/board.mjs release --chat codex-b`).
- The pin recipe for a re-proved row is in the chief's notes: refresh-proof.mjs (proof/growth/2026-10-22-az-pricing-rows/tools) with --h0 <clean code commit> --rows <ID> --url <your server>; update the register row so it cites the code commit; node planning/professional-coverage/generate.mjs; commit the rewritten steps files; pin-verify.mjs --rows <ID> --h0 <code> --h1 <the commit that holds the register edit>; expect 11/11. R-07 and R-08 share one package (proof/growth/2026-10-25-r08-record-restore): pin both together.

## 4. Work, in order (the same as ORDER-4)

1. Housekeeping (about an hour): merge integration into a fresh feature branch; release your stale claim; re-run the R-02 harness (your package) and commit its evidence with "pin pending" if the register is still claimed; R-07, R-08, R-14 refresh together with wave 1 below.
2. TOPIC3-GO: waves from codex-work/TOPIC-3-3d-review.md in this order: wave 8 (the Visualise first screen, the most visible defect), wave 4 (measuring, R-09), wave 2 (visibility and saved views, R-04), wave 3 (sections, R-03), T7 (R-08(b) backup/restore of recorded views, R-07(b) export from a record), wave 5 (issues, R-10), wave 6 (integrity, R-05 remainder, R-06, plus the MagicPencil transparency fix), wave 7 (options, federation, presentation; expect partial). Wave 0 and 1 of the brief are covered by the proof-expiry work above and your R-02 re-run; skip the separate review document unless a row needs fresh register text.
3. Each wave: tests first and red; browser journey at 1280x800 and 834x1112 with real pointer and keyboard events; a green run and an --expect-red run; open and read every capture; `node scripts/proof-expiry.mjs` BEFORE every DELIVERED line, and re-prove any verified row your change expires in the same branch (Source*Viewer, Architect3D, LiveWireframeViewer, FirstPersonNavigation are all dependants of R-01, R-02, R-14, R-07, R-08).
4. Measuring (wave 4) must take its accuracy from the scale source and say so: an engine-verified printed scale, a locked Takeoff scale, or a calibration; a model with no scale refuses with the existing needs-scale wording. The new dimension check (above) is the evidence that a sheet's scale is right; reuse its wording style.

## 5. Things you might trip on

- Daniel's rules, unchanged: no worktrees, feature branches, claim files, ask before installing anything (npm ci in your clone included), synthetic plans only (never the owner's plan), headless Playwright only, ASCII proof text, no Jev approval claims, no production or native or hardware claims.
- Files in Daniel's Documents folder (invoices, a jobs export, photos) are not yours and not for this repository: customer details never go into a proof folder.
- Questions for Daniel are written as OWNER-QUESTION in your STATUS with a safe default, not asked in chat.
