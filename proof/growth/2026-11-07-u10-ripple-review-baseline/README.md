# Ripple baseline (U-10): the ORIGINAL review-findings journey on the panels as they were before the change

Run date: 2026-11-07 (local). Code under test: `feature/editor-u10-preview` (clone C:/repos/xray-engine-w-editor) at `545925f1b811370154e75594ef0f896a51d501b9`; `git status -- src` was empty while the harness ran. Headless Chromium on this clone's own dev server (port 8127), desktop 1280x800 and tablet 834x1112, TEMP in the session's scratch folder. Nothing here ticks a row or claims approval; Jev review is pending.

What: `browser/review.mjs` is the original, unchanged (compared with cmp against `proof/growth/2026-10-30-review-findings-15-17/browser/review.mjs`). It was run with `LayerPanel.tsx` and `BlocksSection.tsx` temporarily put back as they were at `0184cef2b`, then restored byte for byte (SHA-256 compared).
Result: **FAIL, 4 of 36 checks failed**, the same 4 as the copy with the click on the new code (`proof/growth/2026-11-07-u10-ripple-review/`; identical sets of failing checks, compared by script). So these 4 do not come from the U-10 change. Output `browser/review.out.txt`, evidence `browser/review.json`.
